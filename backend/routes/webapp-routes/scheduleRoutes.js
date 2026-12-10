//File: scheduleRoutes.js

const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const {
  updateInternshipSchedule,
  getInternshipSchedule,
  generateAiSectionSummaries,
  generateAiMockInterviewQuestions,
  submitMockInterview,
  getMockInterviewResults,
} = require('../../controllers/scheduleController');
const InternshipSchedule       = require('../../models/webapp-models/InternshipScheduleModel');
const CustomInternshipCertificate = require('../../models/webapp-models/customInternshipCertificateModel');
const OfferLetter              = require('../../models/webapp-models/offerLetterModel');
const Internship               = require('../../models/webapp-models/internshipPostModel');
const IssuedCertificate        = require('../../models/webapp-models/issuedCertificateModel');
const Attendance               = require('../../models/webapp-models/AttendanceModel');
const Notification             = require('../../models/webapp-models/NotificationModel');
const notifyUser               = require('../../utils/notifyUser');
const { generateAndUploadCertificate } = require('../../services/certificateGenerator');
const nodemailer = require('nodemailer');

const { authenticate } = require('../../middlewares/authMiddleware');
const { requirePlatformFeature } = require('../../middlewares/platformSettingsMiddleware');
const mockInterviewsEnabled = requirePlatformFeature('mockInterviews', 'Mock Interview Module');

// ── Create or update schedule ────────────────────────────────────────────────
router.post('/create', updateInternshipSchedule);

// ── Get schedule ─────────────────────────────────────────────────────────────
router.get('/get-schedule', getInternshipSchedule);

// ── AI: generate section summaries ──────────────────────────────────────────
router.post('/ai-section-summaries', generateAiSectionSummaries);

// ── AI: generate mock interview questions ─────────────────────────────────────
router.post('/ai-mock-interview', mockInterviewsEnabled, generateAiMockInterviewQuestions);

router.post('/submit-mock-interview', mockInterviewsEnabled, submitMockInterview);
router.get('/mock-interview-results', mockInterviewsEnabled, authenticate, getMockInterviewResults);

// ── Close schedule permanently ───────────────────────────────────────────────
router.put('/close', async (req, res) => {
  const { internshipId, partnerId, certificateTemplateId } = req.body;

  if (!internshipId || !partnerId) {
    return res.status(400).json({ error: 'Missing internshipId or partnerId' });
  }

  try {
    const schedule = await InternshipSchedule.findOne({ internshipId, partnerId });

    if (!schedule) {
      return res.status(404).json({ error: 'Schedule not found' });
    }

    if (schedule.isClosed) {
      return res.status(400).json({ error: 'Schedule is already closed' });
    }

    const hasTimetable = Array.isArray(schedule.timetable) && schedule.timetable.length > 0;
    const hasBatches   = Array.isArray(schedule.batches)   && schedule.batches.length   > 0;

    if (!hasTimetable && !hasBatches) {
      return res.status(400).json({
        error: 'First create the internship schedule, then only you can close the internship schedule.'
      });
    }

    // ── Resolve certificate template ────────────────────────────────────────
    let selectedCertificateTemplate = null;

    if (certificateTemplateId) {
      if (!mongoose.Types.ObjectId.isValid(certificateTemplateId)) {
        return res.status(400).json({ error: 'Invalid certificate template id' });
      }

      const template = await CustomInternshipCertificate.findOne({
        _id: certificateTemplateId,
        partnerId
      })
        .select('_id name fileName imageUrl textColor')
        .lean();

      if (!template) {
        return res.status(404).json({ error: 'Selected certificate template not found' });
      }

      selectedCertificateTemplate = {
        templateId: template._id,
        name:       template.name,
        fileName:   template.fileName  || '',
        imageUrl:   template.imageUrl,
        textColor:  template.textColor || '#1f2937'
      };
    }

    // ── Mark schedule as closed ─────────────────────────────────────────────
    schedule.isClosed = true;
    schedule.selectedCertificateTemplate = selectedCertificateTemplate;
    await schedule.save();

    // ── Background: attendance check → certificate generation ───────────────
    if (selectedCertificateTemplate && selectedCertificateTemplate.imageUrl) {
      setImmediate(async () => {
        try {
          const internship = await Internship.findById(internshipId);
          if (!internship) {
            console.error('[CertGen] Internship not found:', internshipId);
            return;
          }

          // ── Resolve active timetable (direct timetable OR flattened batches) ──
          const minPercent = schedule.attendanceSettings?.minAttendancePercent ?? 80;
          let activeTimetable = schedule.timetable || [];
          if (activeTimetable.length === 0 && Array.isArray(schedule.batches) && schedule.batches.length > 0) {
            activeTimetable = schedule.batches
              .flatMap(b => b.timetable || [])
              .sort((a, b) => new Date(a.date) - new Date(b.date));
          }
          const totalSessions = activeTimetable.length;

          console.log(`[CertGen] Internship: ${internshipId} | Partner: ${partnerId}`);
          console.log(`[CertGen] Total sessions: ${totalSessions} | Min attendance required: ${minPercent}%`);

          // ── Fetch all accepted students for THIS partner's internship ────
          const acceptedOffers = await OfferLetter.find({
            internshipId,
            status: 'Accepted'
          }).populate({
            path:   'studentId',
            model:  'Userwebapp',
            select: 'name email'
          });

          if (!acceptedOffers.length) {
            console.log('[CertGen] No accepted offers found.');
            return;
          }

          // ── Filter by attendance percentage ─────────────────────────────
          const eligibleOffers = [];

          for (const offer of acceptedOffers) {
            if (!offer.studentId) continue;

            // Resolve THIS student's timetable (their own batch if applicable)
            let studentTimetable = activeTimetable;
            const preferredSlot = offer.preferredTimeSlot || null;
            if (preferredSlot && Array.isArray(schedule.batches) && schedule.batches.length > 0) {
              const matchedBatch = schedule.batches.find(b => b.timeSlot === preferredSlot);
              if (matchedBatch && matchedBatch.timetable && matchedBatch.timetable.length > 0) {
                studentTimetable = matchedBatch.timetable;
              }
            }
            const studentTotalSessions = studentTimetable.length;

            const attendedCount = await Attendance.countDocuments({
              internshipId,
              partnerId,
              studentId: offer.studentId._id,
              isPresent: true
            });

            const attendancePercent = studentTotalSessions > 0
              ? Math.round((attendedCount / studentTotalSessions) * 100)
              : 0;

            console.log(
              `[CertGen] Student: ${offer.studentId.name} | ` +
              `Attended: ${attendedCount}/${studentTotalSessions} (${attendancePercent}%) | ` +
              `Eligible: ${attendancePercent >= minPercent}`
            );

            if (attendancePercent >= minPercent) {
              eligibleOffers.push(offer);
            }
          }

          console.log(`[CertGen] Eligible students: ${eligibleOffers.length} / ${acceptedOffers.length}`);

          // ── Generate certificates only for eligible students ─────────────
          for (const offer of eligibleOffers) {
            try {
              const student = offer.studentId;

              // Skip if certificate already issued
              const existingCert = await IssuedCertificate.findOne({
                studentId:    student._id,
                internshipId
              });
              if (existingCert) {
                console.log(`[CertGen] Already issued for ${student.email}, skipping.`);
                continue;
              }

              const certData = await generateAndUploadCertificate({
                studentName:         student.name              || 'Student Name',
                internshipTitle:     internship.jobTitle       || 'Internship',
                companyName:         internship.companyName    || 'Company',
                startDate:           internship.startDate,
                endDate:             internship.endDateOrDuration || internship.duration,
                backgroundImageUrl:  selectedCertificateTemplate.imageUrl,
                textColor:           selectedCertificateTemplate.textColor
              });

              // Save issued certificate record
              const issuedCert = new IssuedCertificate({
                studentId:             student._id,
                internshipId:          internship._id,
                partnerId,
                certificateId:         certData.certificateId,
                pdfUrl:                certData.pdfUrl,
                s3Key:                 certData.s3Key,
                certificateTemplateId: selectedCertificateTemplate.templateId,
                studentName:           student.name           || 'Student Name',
                internshipTitle:       internship.jobTitle    || 'Internship',
                companyName:           internship.companyName || 'Company',
                startDate:             internship.startDate,
                endDate:               internship.endDateOrDuration || internship.duration
              });

              await issuedCert.save();
              console.log(`[CertGen] ✅ Certificate saved for ${student.email}`);

              // ── Send email notification & in-app notification ─────────────
              try {
                const verifyUrl = `${process.env.FRONTEND_URL || 'https://www.edutechex.com'}/verify/${certData.certificateId}`;
                const subject = `Your Internship Certificate is Ready — ${internship.jobTitle || 'Internship'}`;
                const emailHtml = `
                  <div style="text-align: left; line-height: 1.6;">
                    <h2 style="color: #4f46e5; margin-top: 0; font-size: 20px;">🎉 Congratulations, ${student.name || 'Student'}!</h2>
                    <p style="margin: 12px 0; color: #374151; font-size: 15px;">
                      You have successfully completed your internship: <strong>${internship.jobTitle || 'Internship'}</strong> at <strong>${internship.companyName || 'Company'}</strong>.
                    </p>
                    <p style="margin: 12px 0; color: #374151; font-size: 15px;">
                      Your internship completion certificate has been officially issued and verified.
                    </p>
                    <div style="text-align: center; margin: 25px 0;">
                      <a href="${certData.pdfUrl}" target="_blank" style="background-color: #4f46e5; color: #ffffff; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-weight: 700; font-size: 15px; display: inline-block;">
                        Download Certificate (PDF)
                      </a>
                    </div>
                    <p style="margin: 12px 0; font-size: 13px; color: #6b7280;">
                      Verify Certificate: <a href="${verifyUrl}" style="color: #4f46e5; word-break: break-all;">${verifyUrl}</a>
                    </p>
                    <p style="margin: 12px 0 0; color: #4b5563; font-size: 14px;">
                      Best regards,<br/><strong>The Edutechex Team</strong>
                    </p>
                  </div>
                `;

                await notifyUser(student.email, subject, emailHtml);
                console.log(`[CertGen] 📧 Email sent to ${student.email}`);
              } catch (mailErr) {
                console.error(`[CertGen] Email failed for ${student.email}:`, mailErr.message);
              }

              try {
                await Notification.create({
                  studentId: student._id,
                  title: 'Certificate Issued!',
                  message: `Congratulations! Your certificate for "${internship.jobTitle || 'Internship'}" has been issued.`,
                  link: certData.pdfUrl,
                  type: 'certificate'
                });
              } catch (notifErr) {
                console.error(`[CertGen] Notification failed:`, notifErr.message);
              }

            } catch (err) {
              console.error(`[CertGen] Failed for student ${offer.studentId?.email}:`, err.message);
            }
          }

        } catch (err) {
          console.error('[CertGen] Background error:', err.message);
        }
      });
    }

    return res.status(200).json({
      message: 'Schedule closed permanently',
      selectedCertificateTemplate
    });

  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to close schedule' });
  }
});

// ── Re-issue certificates for an already-closed schedule ─────────────────────
// POST /api/schedule/reissue-certificates
// Body: { internshipId, partnerId }
router.post('/reissue-certificates', async (req, res) => {
  const { internshipId, partnerId } = req.body;
  if (!internshipId || !partnerId) {
    return res.status(400).json({ error: 'Missing internshipId or partnerId' });
  }

  try {
    const schedule = await InternshipSchedule.findOne({ internshipId, partnerId });
    if (!schedule) return res.status(404).json({ error: 'Schedule not found' });
    if (!schedule.isClosed) return res.status(400).json({ error: 'Schedule must be closed before certificates can be issued' });

    const template = schedule.selectedCertificateTemplate;
    if (!template || !template.imageUrl) {
      return res.status(400).json({ error: 'No certificate template associated with this schedule. Please re-close the schedule with a template selected.' });
    }

    // Resolve active timetable
    let activeTimetable = schedule.timetable || [];
    if (activeTimetable.length === 0 && Array.isArray(schedule.batches) && schedule.batches.length > 0) {
      activeTimetable = schedule.batches.flatMap(b => b.timetable || []);
    }

    const minPercent = schedule.attendanceSettings?.minAttendancePercent ?? 80;
    const internship = await Internship.findById(internshipId);
    if (!internship) return res.status(404).json({ error: 'Internship not found' });

    const acceptedOffers = await OfferLetter.find({ internshipId, status: 'Accepted' })
      .populate({ path: 'studentId', model: 'Userwebapp', select: 'name email' });

    if (!acceptedOffers.length) return res.status(200).json({ message: 'No accepted students found.', issued: 0 });

    // Run synchronously so we can report back
    let issued = 0;
    let skipped = 0;
    const results = [];

    for (const offer of acceptedOffers) {
      if (!offer.studentId) continue;

      // Per-student timetable
      let studentTimetable = activeTimetable;
      const preferredSlot = offer.preferredTimeSlot || null;
      if (preferredSlot && Array.isArray(schedule.batches) && schedule.batches.length > 0) {
        const matchedBatch = schedule.batches.find(b => b.timeSlot === preferredSlot);
        if (matchedBatch?.timetable?.length > 0) studentTimetable = matchedBatch.timetable;
      }
      const studentTotalSessions = studentTimetable.length;

      const attendedCount = await Attendance.countDocuments({
        internshipId, partnerId, studentId: offer.studentId._id, isPresent: true
      });

      const attendancePercent = studentTotalSessions > 0
        ? Math.round((attendedCount / studentTotalSessions) * 100)
        : 0;

      if (attendancePercent < minPercent) {
        results.push({ student: offer.studentId.email, status: 'ineligible', percent: attendancePercent });
        continue;
      }

      // Skip if already issued
      const existingCert = await IssuedCertificate.findOne({ studentId: offer.studentId._id, internshipId });
      if (existingCert) {
        skipped++;
        results.push({ student: offer.studentId.email, status: 'already_issued' });
        continue;
      }

      try {
        const certData = await generateAndUploadCertificate({
          studentName:        offer.studentId.name   || 'Student Name',
          internshipTitle:    internship.jobTitle    || 'Internship',
          companyName:        internship.companyName || 'Company',
          startDate:          internship.startDate,
          endDate:            internship.endDateOrDuration || internship.duration,
          backgroundImageUrl: template.imageUrl,
          textColor:          template.textColor || '#1f2937'
        });

        const issuedCert = new IssuedCertificate({
          studentId:             offer.studentId._id,
          internshipId:          internship._id,
          partnerId,
          certificateId:         certData.certificateId,
          pdfUrl:                certData.pdfUrl,
          s3Key:                 certData.s3Key,
          certificateTemplateId: template.templateId,
          studentName:           offer.studentId.name   || 'Student Name',
          internshipTitle:       internship.jobTitle    || 'Internship',
          companyName:           internship.companyName || 'Company',
          startDate:             internship.startDate,
          endDate:               internship.endDateOrDuration || internship.duration
        });
        await issuedCert.save();
        issued++;

        // ── Send email notification & in-app notification ─────────────
        try {
          const verifyUrl = `${process.env.FRONTEND_URL || 'https://www.edutechex.com'}/verify/${certData.certificateId}`;
          const subject = `Your Internship Certificate is Ready — ${internship.jobTitle || 'Internship'}`;
          const emailHtml = `
            <div style="text-align: left; line-height: 1.6;">
              <h2 style="color: #4f46e5; margin-top: 0; font-size: 20px;">🎉 Congratulations, ${offer.studentId.name || 'Student'}!</h2>
              <p style="margin: 12px 0; color: #374151; font-size: 15px;">
                You have successfully completed your internship: <strong>${internship.jobTitle || 'Internship'}</strong> at <strong>${internship.companyName || 'Company'}</strong>.
              </p>
              <p style="margin: 12px 0; color: #374151; font-size: 15px;">
                Your internship completion certificate has been officially issued and verified.
              </p>
              <div style="text-align: center; margin: 25px 0;">
                <a href="${certData.pdfUrl}" target="_blank" style="background-color: #4f46e5; color: #ffffff; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-weight: 700; font-size: 15px; display: inline-block;">
                  Download Certificate (PDF)
                </a>
              </div>
              <p style="margin: 12px 0; font-size: 13px; color: #6b7280;">
                Verify Certificate: <a href="${verifyUrl}" style="color: #4f46e5; word-break: break-all;">${verifyUrl}</a>
              </p>
              <p style="margin: 12px 0 0; color: #4b5563; font-size: 14px;">
                Best regards,<br/><strong>The Edutechex Team</strong>
              </p>
            </div>
          `;

          await notifyUser(offer.studentId.email, subject, emailHtml);
          console.log(`[CertGen] 📧 Email sent to ${offer.studentId.email}`);
        } catch (mailErr) {
          console.error(`[CertGen] Email failed for ${offer.studentId.email}:`, mailErr.message);
        }

        try {
          await Notification.create({
            studentId: offer.studentId._id,
            title: 'Certificate Issued!',
            message: `Congratulations! Your certificate for "${internship.jobTitle || 'Internship'}" has been issued.`,
            link: certData.pdfUrl,
            type: 'certificate'
          });
        } catch (notifErr) {
          console.error(`[CertGen] Notification failed:`, notifErr.message);
        }

        results.push({ student: offer.studentId.email, status: 'issued', percent: attendancePercent });
      } catch (err) {
        results.push({ student: offer.studentId.email, status: 'error', error: err.message });
      }
    }

    return res.status(200).json({ message: `Certificates processed. Issued: ${issued}, Already had: ${skipped}`, issued, skipped, results });

  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to reissue certificates' });
  }
});

module.exports = router;