//File: ScheduleForm.js

import React, { useState, useEffect, useRef } from 'react';
import { parseISO, isBefore, isToday } from 'date-fns';
import {
  FiCalendar,
  FiClock,
  FiLink,
  FiChevronRight,
  FiChevronDown,
  FiX,
  FiMapPin,
  FiDownload
} from 'react-icons/fi';
import axios from "../../../../api/axiosInstance";
import * as XLSX from "xlsx/xlsx.js";
import jsPDF from "jspdf";
import CreateMeetingLink from './CreateMeetingLink';
import ScheduleFormPaid from './ScheduleFormPaid';
import DatePicker from "react-datepicker";
import {
  toCalendarDateInput,
  formatCalendarDate,
  parseCalendarDateNoon,
} from "../../../../utils/dateUtils";
import {
  getMockInterviewErrorMessage,
  isExpectedFeatureNotice,
} from "../../../../utils/mockInterviewErrors";
import "react-datepicker/dist/react-datepicker.css";

const isPastDate = (dateString) => {
  const date = parseISO(dateString);
  return isBefore(date, new Date()) && !isToday(date);
};

// ✅ ADD THIS
const isFutureDate = (dateString) => {
  const date = parseISO(dateString);
  // Treat TODAY as editable (same as future) after first save
  return isToday(date) || !isBefore(date, new Date());
};

const allWeekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const normalizeInternshipMode = (mode = '') => {
  const value = String(mode).trim().toLowerCase();
  return ['online', 'offline', 'hybrid'].includes(value) ? value : 'online';
};

const detectPricingBucket = (internship = {}) => {
  if (!internship) return 'free';
  if (internship.isPaidInternship === true || internship.isPaid === true) return 'paid';

  const compType = String(internship?.compensationDetails?.type || '').trim().toLowerCase();
  if (compType.includes('paid')) return 'paid';
  if (compType.includes('stipend')) return 'stipend';

  const raw =
    internship.internshipType ||
    internship.pricingType ||
    internship.paymentType ||
    internship.compensationType ||
    internship.planType ||
    internship.plan ||
    '';

  const v = String(raw).toLowerCase();
  if (v.includes('paid')) return 'paid';
  if (v.includes('stipend')) return 'stipend';
  if (v.includes('free') || v.includes('unpaid')) return 'free';

  const compAmount = Number(internship?.compensationDetails?.amount ?? 0);
  if (!Number.isNaN(compAmount) && compAmount > 0) return 'paid';

  const paidAmount = Number(internship.amount ?? internship.price ?? internship.fee ?? internship.studentPays ?? 0);
  const stipendAmount = Number(internship.stipendAmount ?? internship.stipend ?? 0);

  if (!Number.isNaN(paidAmount) && paidAmount > 0) return 'paid';
  if (!Number.isNaN(stipendAmount) && stipendAmount > 0) return 'stipend';

  return 'free';
};

const renderLocationFields = (prefix, location = {}, handleChange) => (
  <div className="mt-4">
    <h4 className="text-md font-semibold text-gray-700 mb-3 flex items-center">
      <FiMapPin className="mr-2 text-indigo-600" />
      <span className="mr-1">Location Details</span>
      <span className="text-sm text-gray-400 font-normal">(Optional)</span>
    </h4>
    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Location Name</label>
        <input
          type="text"
          name={`${prefix}.name`}
          value={location?.name || ''}
          onChange={handleChange}
          placeholder="Building / Room Name"
          className="block w-full pl-3 pr-3 py-2 border border-gray-300 rounded-lg bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
        <input
          type="text"
          name={`${prefix}.address`}
          value={location?.address || ''}
          onChange={handleChange}
          placeholder="Full Address"
          className="block w-full pl-3 pr-3 py-2 border border-gray-300 rounded-lg bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Map Link</label>
        <input
          type="url"
          name={`${prefix}.mapLink`}
          value={location?.mapLink || ''}
          onChange={handleChange}
          placeholder="https://maps.example.com/your-location"
          className="block w-full pl-3 pr-3 py-2 border border-gray-300 rounded-lg bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
        />
      </div>
    </div>
  </div>
);

// ─── CustomTimePicker ────────────────────────────────────────────────────────
// Top box: stylish bordered input box with clock icon
// Down box: dropdown popup strictly matching the width of top box
const CustomTimePicker = ({
  value,
  onChange,
  name,
  disabled = false,
  required = false,
  className = "",
  wrapperClassName = "",
  placeholder = "HH:MM",
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  const [currHour, currMin] = (value || "").split(":");
  const selectedHour =
    currHour !== undefined && currHour !== "" ? currHour.padStart(2, "0") : "";
  const selectedMin =
    currMin !== undefined && currMin !== "" ? currMin.padStart(2, "0") : "";

  const hours = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
  const minutes = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleOutsideClick);
      document.addEventListener("touchstart", handleOutsideClick);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("touchstart", handleOutsideClick);
    };
  }, [isOpen]);

  const setHour = (h) => {
    const m = selectedMin || "00";
    onChange({ target: { name, value: `${h}:${m}` } });
  };

  const setMinute = (m) => {
    const h = selectedHour || "09";
    onChange({ target: { name, value: `${h}:${m}` } });
  };

  return (
    <div
      ref={containerRef}
      className={`relative ${wrapperClassName || "w-full"} ${isOpen ? "z-[80]" : "z-[1]"}`}
    >
      {/* Top Box: Clean bordered input field */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between text-left px-1.5 sm:px-2.5 py-1.5 border border-gray-300 rounded-lg bg-white shadow-sm text-xs sm:text-sm transition-all h-9 ${className} ${
          isOpen
            ? "ring-2 ring-indigo-500 border-indigo-500 shadow-sm"
            : "hover:border-gray-400"
        } ${
          disabled
            ? "opacity-60 cursor-not-allowed bg-gray-50 text-gray-400"
            : "cursor-pointer text-gray-900"
        }`}
      >
        <span className="flex items-center gap-1 sm:gap-1.5 min-w-0">
          <FiClock className="text-gray-400 flex-shrink-0 text-xs sm:text-sm" />
          <span
            className={
              value ? "text-gray-900 font-medium" : "text-gray-400 font-normal"
            }
          >
            {value || placeholder}
          </span>
        </span>
      </button>

      {/* Down Box (Dropdown Menu) - strictly w-full left-0 right-0 */}
      {isOpen && (
        <div
          className="absolute z-[90] left-0 right-0 w-full mt-1 bg-white border border-gray-200 rounded-xl shadow-2xl p-2"
          style={{ width: "100%", maxWidth: "100%", boxSizing: "border-box" }}
        >
          <div className="grid grid-cols-2 text-center text-[10px] uppercase tracking-wider font-semibold text-gray-400 pb-1 border-b mb-1">
            <span>Hour</span>
            <span>Min</span>
          </div>
          <div className="grid grid-cols-2 gap-1 h-44">
            {/* Hours */}
            <div className="overflow-y-auto pr-0.5 space-y-0.5">
              {hours.map((h) => {
                const isSelected = selectedHour === h;
                return (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setHour(h)}
                    className={`w-full py-1 text-xs text-center rounded transition-colors ${
                      isSelected
                        ? "bg-indigo-600 text-white font-semibold shadow-sm"
                        : "text-gray-700 hover:bg-indigo-50"
                    }`}
                  >
                    {h}
                  </button>
                );
              })}
            </div>
            {/* Minutes */}
            <div className="overflow-y-auto pr-0.5 space-y-0.5">
              {minutes.map((m) => {
                const isSelected = selectedMin === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMinute(m)}
                    className={`w-full py-1 text-xs text-center rounded transition-colors ${
                      isSelected
                        ? "bg-indigo-600 text-white font-semibold shadow-sm"
                        : "text-gray-700 hover:bg-indigo-50"
                    }`}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="w-full mt-2 py-1 text-xs font-semibold bg-indigo-50 text-indigo-600 hover:bg-indigo-100 rounded-lg transition-colors"
          >
            Done
          </button>
        </div>
      )}
    </div>
  );
};

// ─── CustomTypeDropdown ───────────────────────────────────────────────────────
// Dropdown for online/offline mode where down box strictly matches top box size
const CustomTypeDropdown = ({
  value = "online",
  onChange,
  disabled = false,
  className = "",
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleOutsideClick);
      document.addEventListener("touchstart", handleOutsideClick);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("touchstart", handleOutsideClick);
    };
  }, [isOpen]);

  const currentVal = value || "online";

  return (
    <div
      ref={containerRef}
      className={`relative ${className} ${isOpen ? "z-[80]" : "z-[1]"}`}
    >
      {/* Top Box: stylish bordered select box matching CustomTimePicker */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        className={`w-full h-9 flex items-center justify-between text-left px-1.5 sm:px-2.5 border border-gray-300 rounded-lg bg-white shadow-sm text-xs sm:text-sm font-medium transition-all ${
          isOpen
            ? "ring-2 ring-indigo-500 border-indigo-500 shadow-sm"
            : "hover:border-gray-400"
        } ${
          disabled
            ? "opacity-60 cursor-not-allowed bg-gray-50 text-gray-400"
            : "cursor-pointer text-gray-800"
        }`}
      >
        <span className="capitalize truncate">{currentVal}</span>
        <FiChevronDown
          className={`text-gray-400 text-xs shrink-0 transition-transform ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {/* Down Box: dropdown menu strictly matching top box width */}
      {isOpen && (
        <div
          className="absolute z-[90] left-0 right-0 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-xl overflow-hidden py-1"
          style={{ width: "100%", maxWidth: "100%", boxSizing: "border-box" }}
        >
          {["online", "offline"].map((opt) => {
            const isSelected = currentVal === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  onChange(opt);
                  setIsOpen(false);
                }}
                className={`w-full text-left px-2.5 py-1.5 text-xs capitalize transition-colors ${
                  isSelected
                    ? "bg-indigo-50 text-indigo-700 font-semibold"
                    : "text-gray-700 hover:bg-gray-50"
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

// ─── CustomDatePicker ────────────────────────────────────────────────────────

// ─── CustomSelectDropdown ─────────────────────────────────────────────────────
// Custom dropdown where the down box (options list) strictly matches top box width (never overflows)
const CustomSelectDropdown = ({
  value = "Technical",
  options = ["Technical", "HR", "AI Voice", "Coding", "Other"],
  onChange,
  disabled = false,
  className = "",
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleOutsideClick);
      document.addEventListener("touchstart", handleOutsideClick);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("touchstart", handleOutsideClick);
    };
  }, [isOpen]);

  const currentVal = value || options[0] || "";

  return (
    <div
      ref={containerRef}
      className={`relative w-full ${className} ${isOpen ? "z-[80]" : "z-[1]"}`}
    >
      {/* Top Box: stylish bordered select box matching other inputs */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        className={`w-full h-[38px] flex items-center justify-between text-left px-2.5 py-1.5 border border-gray-300 rounded bg-white shadow-sm text-sm transition-all ${
          isOpen
            ? "ring-2 ring-indigo-500 border-indigo-500"
            : "hover:border-gray-400"
        } ${
          disabled
            ? "opacity-60 cursor-not-allowed bg-gray-50 text-gray-400"
            : "cursor-pointer text-gray-800"
        }`}
      >
        <span className="truncate">{currentVal}</span>
        <FiChevronDown
          className={`text-gray-500 text-xs shrink-0 transition-transform ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {/* Down Box: dropdown menu strictly matching top box width */}
      {isOpen && (
        <div
          className="absolute z-[90] left-0 right-0 w-full mt-1 bg-white border border-gray-200 rounded-md shadow-xl overflow-hidden py-1 max-h-56 overflow-y-auto"
          style={{ width: "100%", maxWidth: "100%", boxSizing: "border-box" }}
        >
          {options.map((opt) => {
            const isSelected = currentVal === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  onChange(opt);
                  setIsOpen(false);
                }}
                className={`w-full text-left px-3 py-2 text-sm transition-colors ${
                  isSelected
                    ? "bg-[#1967d2] text-white font-medium"
                    : "text-gray-700 hover:bg-blue-50"
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

const CustomDatePicker = ({
  value,
  onChange,
  name,
  disabled = false,
  minDate,
  maxDate,
  className = "",
  placeholder = "DD-MM-YYYY",
}) => {
  const parsedDate = parseCalendarDateNoon(value);

  return (
    <div className="relative w-full">
      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400 z-10">
        <FiCalendar />
      </div>
      <DatePicker
        selected={parsedDate}
        onChange={(date) => {
          if (!date) {
            onChange({ target: { name, value: "" } });
          } else {
            const y = date.getFullYear();
            const m = String(date.getMonth() + 1).padStart(2, "0");
            const d = String(date.getDate()).padStart(2, "0");
            onChange({ target: { name, value: `${y}-${m}-${d}` } });
          }
        }}
        disabled={disabled}
        minDate={minDate}
        maxDate={maxDate}
        dateFormat="dd-MM-yyyy"
        placeholderText={placeholder}
        className={`block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm cursor-pointer ${className}`}
        wrapperClassName="w-full"
      />
    </div>
  );
};


const generateClientSmartSummary = ({ dayNumber, totalDays = 30, phasePrefix = 'Setup:', jobTitle = '', companyName = '', classification = 'Basic' }) => {
  const title = jobTitle || 'Internship Project';
  const comp = companyName ? ` at ${companyName}` : '';
  
  let phase = phasePrefix || 'Setup:';
  if (!phase.endsWith(':')) phase += ':';

  if (phase.startsWith('Setup')) {
    if (dayNumber === 1) {
      return `${phase} Welcome to ${companyName || title}. Meet the team, tour workspace, and review orientation guidelines.`;
    } else if (dayNumber === 2) {
      return `${phase} Environment configuration, development toolchain setup, and safety protocols briefing for ${title}.`;
    } else {
      return `${phase} Foundations of ${title}: review architecture standards, core workflows, and complete guided onboarding tasks.`;
    }
  } else if (phase.startsWith('Practice')) {
    const topics = [
      `${phase} Hands-on task execution, applied component design, and workflow implementation for ${title}.`,
      `${phase} Technical problem-solving, feature development sprint, and code/design verification for ${title}.`,
      `${phase} Collaborative module reviews, optimization experiments, and practical refinements for ${title}.`,
      `${phase} Intermediate sprint execution, defect tracking, and milestone feature testing for ${title}.`,
      `${phase} Advanced component assembly, system integration, and quality assurance checks for ${title}.`
    ];
    return topics[(dayNumber - 1) % topics.length];
  } else {
    // Outcome
    const outcomeTopics = [
      `${phase} Deliverable finalization, integration testing, and performance validation for ${title}.`,
      `${phase} Comprehensive documentation, technical review, and final presentation preparation for ${title}.`,
      `${phase} Final deliverable submission, peer review, and milestone completion wrap-up for ${title}${comp}.`
    ];
    return outcomeTopics[(dayNumber - 1) % outcomeTopics.length];
  }
};

const ScheduleForm = ({
  internshipId,
  onClose,
  initialInternshipMode = '',
  initialPricingBucket = null
}) => {
  // Form fields
  const [form, setForm] = useState({
    startDate: '',
    endDate: '',
    workHoursStart: '',
    workHoursEnd: '',
    defaultStartTimes: { online: '', offline: '', hybrid: '' },
    defaultEndTimes: { online: '', offline: '', hybrid: '' },
    defaultType: initialInternshipMode ? normalizeInternshipMode(initialInternshipMode) : '', // online / offline / hybrid
    selectedDays: allWeekdays.slice(),
    newDate: '',
    onlineEventLink: '',
    offlineLocation: { name: '', address: '', mapLink: '' },
    hybridEventLink: '',
    hybridLocation: { name: '', address: '', mapLink: '' },
    scheduleMode: 'manual', // ✅ manual | automated
    isClosed: false,
    attendanceSettings: {
      minAttendancePercent: 80,
      onlineMinDurationMins: 0,
      trackingEnabled: true
    }
  });

  const [error, setError] = useState(null);
  const [timetable, setTimetable] = useState([]);
  const [internshipData, setInternshipData] = useState(null);
  const [availableInstructors, setAvailableInstructors] = useState([]);

  useEffect(() => {
    axios.get('/api/instructors', {
      headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
    }).then(res => {
      const items = res.data?.items || [];
      setAvailableInstructors(items.map(i => ({ id: i._id, name: `${i.firstName || ''} ${i.lastName || ''}`.trim() })).filter(x => x.name));
    }).catch(() => {});
  }, []);

  const [previewed, setPreviewed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [excelData, setExcelData] = useState({});
  const [mockInterviews, setMockInterviews] = useState([]);
  const [mockInterviewNotice, setMockInterviewNotice] = useState("");
  const initialMockDatesRef = useRef({});
  const todayRef = useRef(null);
  const previewScrollRef = useRef(null);
  const hasAutoScrolledRef = useRef(false);
  const readOnly = !!form.isClosed;
  const [isPersisted, setIsPersisted] = useState(false); // false until load/save
  const [aiGenerating, setAiGenerating] = useState(false);
  const [pricingBucket, setPricingBucket] = useState(initialPricingBucket); // null | free | stipend | paid
  const [lockedInternshipType, setLockedInternshipType] = useState(initialInternshipMode ? normalizeInternshipMode(initialInternshipMode) : '');
  const [lockedClassification, setLockedClassification] = useState('');
  const visibleInternshipTypes = lockedInternshipType ? [lockedInternshipType] : [];

  // Default getters so preview toggles use the right source every time
  const getDefaultEventLinkForType = (type) => {
    if (type === 'online') {
      // If the form is set to hybrid, use the hybrid link; otherwise use online link
      return form.defaultType === 'hybrid' ? (form.hybridEventLink || '') : (form.onlineEventLink || '');
    }
    return ''; // offline doesn't use a link by default
  };

  const getDefaultLocationForType = (type) => {
    if (type === 'offline') {
      // If the form is set to hybrid, use the hybrid location; otherwise use offline location
      const loc = form.defaultType === 'hybrid' ? form.hybridLocation : form.offlineLocation;
      return loc && (loc.address || loc.name || loc.mapLink)
        ? loc
        : { name: '', address: '', mapLink: '' };
    }
    // for online we keep location empty
    return { name: '', address: '', mapLink: '' };
  };

  useEffect(() => {
    axios
      .get(`/api/interns/${internshipId}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      })
      .then(({ data }) => {
        setInternshipData(data);
        const resolvedType = normalizeInternshipMode(data.internshipMode); // ✅ read from DB

        const detected = detectPricingBucket(data);
        const finalBucket = initialPricingBucket === 'paid' ? 'paid' : detected;
        setPricingBucket(finalBucket);
        setLockedInternshipType(resolvedType);
        setLockedClassification(data.classification || '');

        const locName = data.defaultLocation?.name || data.companyName || '';
        const locAddr = data.defaultLocation?.address || (data.city ? [data.city, data.state, data.country].filter(Boolean).join(', ') : '') || data.location || '';
        const locMap = data.defaultLocation?.mapLink || '';

        setForm(f => ({
          ...f,
          startDate: new Date(data.startDate).toISOString().split('T')[0],
          endDate: new Date(data.endDateOrDuration).toISOString().split('T')[0],
          defaultType: resolvedType,
          onlineEventLink: f.onlineEventLink || data.defaultEventLink || '',
          hybridEventLink: f.hybridEventLink || data.defaultEventLink || '',
          offlineLocation: (f.offlineLocation?.name || f.offlineLocation?.address)
            ? f.offlineLocation
            : { name: locName, address: locAddr, mapLink: locMap },
          hybridLocation: (f.hybridLocation?.name || f.hybridLocation?.address)
            ? f.hybridLocation
            : { name: locName, address: locAddr, mapLink: locMap },
          defaultLocation: { name: locName, address: locAddr, mapLink: locMap },
          defaultEventLink: data.defaultEventLink || ''
        }));
      })
      .catch(err => {
        setError(err.message);

        if (initialPricingBucket === null) {
          setPricingBucket('free');
        }

        if (!initialInternshipMode) {
          setLockedInternshipType('online');
          setForm(f => ({
            ...f,
            defaultType: 'online'
          }));
        }
      });
  }, [initialInternshipMode, initialPricingBucket, internshipId]);

  useEffect(() => {
    // ✅ wait until we know free/stipend/paid
    if (pricingBucket === null) return;

    // ✅ PAID internships should be handled by ScheduleFormPaid.js
    if (pricingBucket === 'paid') return;

    const fetchSchedule = async () => {
      try {
        const response = await axios.get('/api/schedule/get-schedule', {
          params: { internshipId, partnerId: localStorage.getItem('partnerId') }
        });
        const data = response.data;

        // derive saved defaults for Section Timings
        const savedType = data.defaultType || data?.timetable?.[0]?.type || 'online';
        const savedStart = data.defaultStartTime || data?.timetable?.[0]?.startTime || '';
        const savedEnd = data.defaultEndTime || data?.timetable?.[0]?.endTime || '';

        setForm(f => {
          const effectiveType = f.defaultType || savedType; // ✅ keep type coming from internship post

            const workHoursParts = (data.workHours || '').replace(' Hours', '').split(' - ');
            const savedWHStart = workHoursParts[0]?.trim() || '';
            const savedWHEnd = workHoursParts[1]?.trim() || '';

            return {
              ...f,
              startDate: data.startDate.slice(0, 10),
              endDate: data.endDate.slice(0, 10),
              workHoursStart: savedWHStart,
              workHoursEnd: savedWHEnd,

            defaultType: effectiveType,
            defaultStartTimes: {
              ...f.defaultStartTimes,
              [effectiveType]: savedStart
            },
            defaultEndTimes: {
              ...f.defaultEndTimes,
              [effectiveType]: savedEnd
            },

            ...(effectiveType === 'online'
              ? { onlineEventLink: data.defaultEventLink || data?.timetable?.[0]?.eventLink || '' }
              : {}),
            ...(effectiveType === 'hybrid'
              ? { hybridEventLink: data.defaultEventLink || data?.timetable?.[0]?.eventLink || '' }
              : {}),

            ...(effectiveType === 'offline'
              ? {
                offlineLocation:
                  data.defaultLocation || data?.timetable?.[0]?.location || { name: '', address: '', mapLink: '' }
              }
              : {}),
            ...(effectiveType === 'hybrid'
              ? {
                hybridLocation:
                  data.defaultLocation || data?.timetable?.[0]?.location || { name: '', address: '', mapLink: '' }
              }
              : {}),

            defaultEventLink: data.timetable[0]?.eventLink || '',
            defaultLocation: data.timetable[0]?.location || {
              name: '',
              address: '',
              mapLink: ''
            },
            isClosed: !!data.isClosed,
            attendanceSettings: data.attendanceSettings || f.attendanceSettings
          };
        });

        setTimetable(
          (data.timetable || []).map(entry => ({
            date: entry.date.slice(0, 10),
            day: entry.day,
            selected: true,
            startTime: entry.startTime,
            endTime: entry.endTime,
            eventLink: entry.eventLink || '',
            type: (lockedInternshipType && lockedInternshipType !== 'hybrid') ? lockedInternshipType : (entry.type || 'online'),
            location: (entry.location && (entry.location.name || entry.location.address))
              ? entry.location
              : (data.defaultLocation && (data.defaultLocation.name || data.defaultLocation.address))
                ? data.defaultLocation
                : { name: '', address: '', mapLink: '' },
            sectionSummary: entry.sectionSummary || '',
            instructor: entry.instructor || '',
            assignment: entry.assignment || null,
            events: entry.events || []
          }))
        );

        try {
          const miResponse = await axios.get(`/api/mock-interviews/internship/${internshipId}`, {
            headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
          });
          const loadedMocks = miResponse.data || [];
          const dateMap = {};
          loadedMocks.forEach((m) => {
            if (m._id) dateMap[m._id] = toCalendarDateInput(m.date);
          });
          initialMockDatesRef.current = dateMap;
          setMockInterviews(loadedMocks);
          setMockInterviewNotice("");
        } catch (e) {
          if (!isExpectedFeatureNotice(e)) {
            console.error("Failed to load mock interviews", e);
          }
          setMockInterviewNotice(getMockInterviewErrorMessage(e, "load"));
        }

        // ✅ Always go straight to preview if schedule exists
        setPreviewed(true);
        setIsPersisted(true);
      } catch (err) {
        if (err.response?.status !== 404) {
          setError('Error loading schedule');
        }
      }
    };

    fetchSchedule();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [internshipId, pricingBucket]); // ✅ add pricingBucket

  const handleFormChange = e => {
    const { name, value } = e.target;

    // Handle nested default times (e.g., defaultStartTimes.online)
    if (name.startsWith('defaultStartTimes.') || name.startsWith('defaultEndTimes.')) {
      const [parent, type] = name.split('.');
      setForm(f => ({
        ...f,
        [parent]: {
          ...f[parent],
          [type]: value
        }
      }));
    }
    // Location fields
    else if (name.startsWith('offlineLocation.') || name.startsWith('hybridLocation.')) {
      const [prefix, field] = name.split('.');
      setForm(f => ({
        ...f,
        [prefix]: {
          ...f[prefix],
          [field]: value
        }
      }));
    } else {
      setForm(f => ({ ...f, [name]: value }));
    }
  };

  const toggleWeekday = day =>
    setForm(f => {
      const sel = new Set(f.selectedDays);
      sel.has(day) ? sel.delete(day) : sel.add(day);
      return { ...f, selectedDays: Array.from(sel) };
    });

  const applyAiSectionSummaries = async (days) => {
    // If schedule mode is manual, do nothing
    if (form.scheduleMode !== 'automated') return days;

    // If schedule is persisted, only generate for TODAY + future (past days must remain unchanged)
    const dayNumberByDate = {};
    days.forEach((d, idx) => { dayNumberByDate[d.date] = idx + 1; });

    const targetDays = isPersisted
      ? days.filter(d => isFutureDate(d.date))   // today + future
      : days;

    // If nothing to generate, return as-is
    if (!targetDays.length) return days;

    setAiGenerating(true);
    try {
      const { data } = await axios.post(
        '/api/schedule/ai-section-summaries',
        {
          internshipId,
          totalDays: days.length, // ✅ count how many scheduled days
          days: targetDays.map(d => ({
            date: d.date,
            dayNumber: dayNumberByDate[d.date],
            type: d.type || form.defaultType
          }))
        },
        { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } }
      );

      // Expected: data.summaries = [{ date:"YYYY-MM-DD", sectionSummary:"..." }, ...]
      const summaryMap = {};
      (data?.summaries || []).forEach(s => {
        if (s?.date) summaryMap[s.date] = s.sectionSummary || '';
      });

      // Merge: keep Excel/manual summary if already present, otherwise fill with AI
      const earlyEnd = Math.max(1, Math.round(days.length * 0.33));
      const middleEnd = Math.max(1, Math.round(days.length * 0.75));

      return days.map((d, dIdx) => {
        if (d.sectionSummary && d.sectionSummary.trim() !== '') return d;
        const dayNum = dIdx + 1;
        const phase = dayNum <= earlyEnd ? 'Setup:' : (dayNum <= middleEnd ? 'Practice:' : 'Outcome:');
        const aiText = summaryMap[d.date] || generateClientSmartSummary({
          dayNumber: dayNum,
          totalDays: days.length,
          phasePrefix: phase,
          jobTitle: internshipData?.jobTitle || internshipData?.internshipName || 'Internship Project',
          companyName: internshipData?.companyName || 'Edutechex Partner',
          classification: lockedClassification || internshipData?.classification || 'Basic'
        });
        return { ...d, sectionSummary: aiText };
      });
    } catch (err) {
      console.error('AI Section Summary generation fallback:', err);
      const earlyEnd = Math.max(1, Math.round(days.length * 0.33));
      const middleEnd = Math.max(1, Math.round(days.length * 0.75));

      return days.map((d, dIdx) => {
        if (d.sectionSummary && d.sectionSummary.trim() !== '') return d;
        const dayNum = dIdx + 1;
        const phase = dayNum <= earlyEnd ? 'Setup:' : (dayNum <= middleEnd ? 'Practice:' : 'Outcome:');
        const fallback = generateClientSmartSummary({
          dayNumber: dayNum,
          totalDays: days.length,
          phasePrefix: phase,
          jobTitle: internshipData?.jobTitle || internshipData?.internshipName || 'Internship Project',
          companyName: internshipData?.companyName || 'Edutechex Partner',
          classification: lockedClassification || internshipData?.classification || 'Basic'
        });
        return { ...d, sectionSummary: fallback };
      });
    } finally {
      setAiGenerating(false);
    }
  };

  const generatePreview = async () => {
    const {
      startDate,
      endDate,
      defaultType,
      selectedDays,
      workHoursStart,
      workHoursEnd
    } = form;

    const defaultStartTime = form.defaultStartTimes[defaultType];
    const defaultEndTime = form.defaultEndTimes[defaultType];

    const eventLink =
      defaultType === 'online'
        ? form.onlineEventLink
        : defaultType === 'hybrid'
          ? form.hybridEventLink
          : '';

    const location =
      defaultType === 'offline'
        ? form.offlineLocation
        : defaultType === 'hybrid'
          ? form.hybridLocation
          : { name: '', address: '', mapLink: '' };

    if (!startDate || !endDate) {
      return setError('Fill both start date and end date');
    }

    // 🔴 NEW VALIDATION: end date cannot be before start date
    if (endDate < startDate) {
      return setError('End date cannot be before start date');
    }

    if (!workHoursStart || !workHoursEnd) {
      return setError('Fill work hours before generating schedule');
    }

    if (!defaultStartTime || !defaultEndTime) {
      return setError('Fill default start time and default end time');
    }

    if (!selectedDays.length) {
      return setError('Select at least one day');
    }

    if (form.attendanceSettings?.trackingEnabled) {
      const pct = Number(form.attendanceSettings.minAttendancePercent);
      if (form.attendanceSettings.minAttendancePercent === '' || isNaN(pct) || pct < 1 || pct > 100) {
        return setError('Minimum attendance percentage must be between 1% and 100%');
      }
      const dur = Number(form.attendanceSettings.onlineMinDurationMins);
      if (isNaN(dur) || dur < 0 || dur > 720) {
        return setError('Online session minimum duration must be between 0 and 720 minutes');
      }
    }

    // If the schedule is already saved, keep a quick lookup to preserve past days
    const existingByDate = isPersisted
      ? Object.fromEntries(timetable.map(d => [d.date, d]))
      : {};

            const defaultInstructorName = availableInstructors[0]?.name
          || internshipData?.contactInfo?.name
          || (internshipData?.companyName ? `${internshipData.companyName} Lead Instructor` : 'Lead Instructor');

        const defaultLocName = location.name
          || form.offlineLocation?.name
          || internshipData?.defaultLocation?.name
          || internshipData?.companyName
          || '';

        const defaultLocAddr = location.address
          || form.offlineLocation?.address
          || internshipData?.defaultLocation?.address
          || (internshipData?.city ? [internshipData.city, internshipData.state, internshipData.country].filter(Boolean).join(', ') : '')
          || internshipData?.location
          || '';

        const defaultLocMap = location.mapLink
          || form.offlineLocation?.mapLink
          || internshipData?.defaultLocation?.mapLink
          || '';

        const defaultEventUrl = eventLink
          || form.onlineEventLink
          || internshipData?.defaultEventLink
          || '';
    const days = [];
    let dayCounter = 1;

    for (let d = new Date(startDate); d <= new Date(endDate); d.setDate(d.getDate() + 1)) {
      const dayName = d.toLocaleString('en-us', { weekday: 'long' });

      if (selectedDays.includes(dayName)) {
        const key = `Day - ${dayCounter}`;
        const isoDateKey = d.toISOString().split('T')[0];

        // ⛔ After first save: do NOT let Excel overwrite past dates
        if (isPersisted) {
          const existing = existingByDate[isoDateKey];
          if (existing && isPastDate(isoDateKey)) {
            days.push({ ...existing });
            dayCounter++;
            continue; // skip any Excel/default overrides for this past day
          }
        }

        const excelEntry = excelData[key] || excelData[isoDateKey] || {};
        const useExcelData = Object.keys(excelEntry).length > 0;
        const entryType = excelEntry.type || defaultType;

        const resolvedType =
          defaultType === 'hybrid'
            ? (entryType === 'online' || entryType === 'offline' ? entryType : 'online')
            : defaultType;

        days.push({
          date: d.toISOString().split('T')[0],
          day: dayName,
          selected: true,
          startTime: defaultStartTime,
          endTime: defaultEndTime,
          sectionSummary: useExcelData ? excelEntry.summary || '' : '',
          instructor: useExcelData ? (excelEntry.instructor || '') : defaultInstructorName,
          assignment: null,
          type: resolvedType,
          eventLink: resolvedType === 'online'
            ? (useExcelData ? (excelEntry.link || defaultEventUrl) : defaultEventUrl)
            : '',
          location: resolvedType === 'offline'
            ? {
              name: useExcelData ? (excelEntry.locationName || defaultLocName) : defaultLocName,
              address: useExcelData ? (excelEntry.address || defaultLocAddr) : defaultLocAddr,
              mapLink: useExcelData ? (excelEntry.mapLink || defaultLocMap) : defaultLocMap
            }
            : { name: '', address: '', mapLink: '' },
          events: []
        });

        dayCounter++;
      }
    }

    const finalDays = await applyAiSectionSummaries(days);

    setTimetable(finalDays);
    setPreviewed(true);
    setError(null);
  };

  // Auto-scroll to today's date ONLY after the schedule has been saved (isPersisted)
  useEffect(() => {
    // Do not autoscroll on Read-Only page
    if (!previewed || !isPersisted || readOnly || !todayRef.current || !previewScrollRef.current) return;
    if (hasAutoScrolledRef.current) return;

    const scrollToToday = () => {
      const container = previewScrollRef.current;
      const todayElement = todayRef.current;
      const containerRect = container.getBoundingClientRect();
      const todayRect = todayElement.getBoundingClientRect();
      const scrollOffset = todayRect.top - containerRect.top + container.scrollTop - 12;

      container.scrollTo({ top: scrollOffset, behavior: 'smooth' });
      hasAutoScrolledRef.current = true;
    };

    const timeout = setTimeout(scrollToToday, 250);
    return () => clearTimeout(timeout);
  }, [previewed, isPersisted, readOnly]); // ← added isPersisted

  // Reset auto-scroll flag whenever Preview is closed
  useEffect(() => {
    if (!previewed) {
      hasAutoScrolledRef.current = false;
    }
  }, [previewed]);

  const toggleDay = idx =>
    setTimetable(tt => {
      const copy = [...tt];
      copy[idx].selected = !copy[idx].selected;
      return copy;
    });

  const changeField = (idx, field, val) =>
    setTimetable(tt => {
      const copy = [...tt];
      copy[idx][field] = val;

      // Reset / auto-fill when type changes
      if (field === 'type') {
        if (val === 'online') {
          // Clear location, set meeting link from Hybrid/Online defaults
          copy[idx].location = getDefaultLocationForType('online'); // empty object
          copy[idx].eventLink = getDefaultEventLinkForType('online');
        } else if (val === 'offline') {
          // Clear link, set location from Hybrid/Offline defaults
          copy[idx].eventLink = '';
          copy[idx].location = getDefaultLocationForType('offline');
        }
      }

      return copy;
    });

  const changeLocationField = (idx, field, val) =>
    setTimetable(tt => {
      const copy = [...tt];
      copy[idx].location = {
        ...copy[idx].location,
        [field]: val
      };
      return copy;
    });

  const addNewDay = () => {
    const {
      newDate,
      defaultType,
      startDate,
      endDate
    } = form;

    const defaultStartTime = form.defaultStartTimes[defaultType];
    const defaultEndTime = form.defaultEndTimes[defaultType];

    const defaultEventLink =
      defaultType === 'online'
        ? form.onlineEventLink
        : defaultType === 'hybrid'
          ? form.hybridEventLink
          : null;

    const defaultLocation =
      defaultType === 'offline'
        ? form.offlineLocation
        : defaultType === 'hybrid'
          ? form.hybridLocation
          : { name: '', address: '', mapLink: '' };

    if (!newDate) {
      return setError('Pick a date');
    }
    if (newDate < startDate || newDate > endDate) {
      return setError(`Date must be between ${startDate} and ${endDate}`);
    }
    if (defaultType === 'offline' && !defaultLocation.address) {
      return setError('Location address is required for offline days');
    }

    const name = new Date(newDate).toLocaleString('en-us', { weekday: 'long' });

    const initialType = defaultType === 'hybrid' ? 'online' : (defaultType || 'online');

    const newDayEntry = {
      date: newDate,
      day: name,
      selected: true,
      startTime: defaultStartTime || '',
      endTime: defaultEndTime || '',
      type: initialType,
      eventLink: initialType === 'online' ? (defaultEventLink || '') : '',
      location: initialType === 'offline'
        ? (defaultLocation || { name: '', address: '', mapLink: '' })
        : { name: '', address: '', mapLink: '' },
      sectionSummary: '',
      instructor: '',
      assignment: null,
      events: []
    };

    setTimetable(prev => [...prev, newDayEntry]);
    setForm(f => ({ ...f, newDate: '' }));
    setError(null);
  };

  const sanitizePdfText = (text) => {
    if (!text) return '';
    return String(text)
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2013\u2014]/g, '-')
      .split('')
      .map((ch) => (ch.charCodeAt(0) > 127 ? ' ' : ch))
      .join('')
      .trim();
  };

  const downloadAllSummariesPDF = () => {
    const scheduledDays = timetable.filter(d => d.selected);
    if (scheduledDays.length === 0) {
      alert('No scheduled days to download.');
      return;
    }

    const title = sanitizePdfText(internshipData?.internshipName || internshipData?.jobTitle || 'Internship Schedule');
    const company = sanitizePdfText(internshipData?.companyName || 'Edutechex Partner');

    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    const pageWidth = 210;
    const pageHeight = 297;
    const margin = 14;
    const contentWidth = pageWidth - (margin * 2);
    let y = margin;

    const checkPageBreak = (neededHeight) => {
      if (y + neededHeight > pageHeight - margin - 10) {
        doc.addPage();
        y = margin;
        return true;
      }
      return false;
    };

    // Header Banner
    doc.setFillColor(79, 70, 229);
    doc.rect(margin, y, contentWidth, 22, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('INTERNSHIP SECTION SUMMARIES', margin + 6, y + 9);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(`${company} | ${title}`, margin + 6, y + 16);
    y += 28;

    // Metadata details
    doc.setTextColor(55, 65, 81);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(`Total Scheduled Days: ${scheduledDays.length}`, margin, y);
    doc.text(`Generated: ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}`, pageWidth - margin - 50, y);
    y += 6;

    doc.setDrawColor(229, 231, 235);
    doc.setLineWidth(0.5);
    doc.line(margin, y, pageWidth - margin, y);
    y += 6;

    // Loop through each day
    scheduledDays.forEach((d, index) => {
      const dayNum = index + 1;
      const dateStr = d.date || 'N/A';
      const dayName = d.day || '';
      const mode = (d.type || form.defaultType || 'online').toUpperCase();
      const timing = (d.startTime && d.endTime) ? `${d.startTime} - ${d.endTime}` : (form.workHoursStart && form.workHoursEnd ? `${form.workHoursStart} - ${form.workHoursEnd}` : 'Standard Timing');
      const instructor = sanitizePdfText(d.instructor || 'N/A');
      const summary = sanitizePdfText(d.sectionSummary || 'No section summary recorded.');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      const splitSummary = doc.splitTextToSize(summary, contentWidth - 8);
      const summaryHeight = splitSummary.length * 4.5;
      const cardHeight = 22 + summaryHeight + 6;

      checkPageBreak(cardHeight + 4);

      // Card Container
      doc.setFillColor(249, 250, 251);
      doc.setDrawColor(209, 213, 219);
      doc.roundedRect(margin, y, contentWidth, cardHeight, 2, 2, 'FD');

      // Card Header
      doc.setFillColor(238, 242, 255);
      doc.rect(margin, y, contentWidth, 7, 'F');
      doc.setTextColor(67, 56, 202);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text(`Day ${dayNum}  |  ${dateStr} (${dayName})  |  ${mode}  |  ${timing}`, margin + 4, y + 5);

      // Instructor row
      doc.setTextColor(75, 85, 99);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(`Instructor: ${instructor}`, margin + 4, y + 12);

      // Summary label & content
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(31, 41, 55);
      doc.text('Section Summary:', margin + 4, y + 17);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(55, 65, 81);
      doc.text(splitSummary, margin + 4, y + 22);

      y += cardHeight + 4;
    });

    const totalPages = doc.internal.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(156, 163, 175);
      doc.text(`Page ${p} of ${totalPages} - ${company}`, margin, pageHeight - 8);
      doc.text('Powered by Edutechex', pageWidth - margin - 35, pageHeight - 8);
    }

    const safeTitle = (internshipData?.internshipName || internshipData?.jobTitle || 'Schedule').replace(/[^a-zA-Z0-9-_]/g, '_');
    doc.save(`${safeTitle}_All_Summaries.pdf`);
  };

  const saveSchedule = async e => {
    e.preventDefault();

    if (form.attendanceSettings?.trackingEnabled) {
      const pct = Number(form.attendanceSettings.minAttendancePercent);
      if (form.attendanceSettings.minAttendancePercent === '' || !Number.isFinite(pct) || pct < 1 || pct > 100) {
        setError('Minimum attendance percentage must be between 1% and 100%.');
        return;
      }
      const dur = Number(form.attendanceSettings.onlineMinDurationMins);
      if (form.attendanceSettings.onlineMinDurationMins === '' || !Number.isFinite(dur) || dur < 0 || dur > 720) {
        setError('Online session minimum duration must be between 0 and 720 minutes.');
        return;
      }
    }

    const todayStr = toCalendarDateInput(new Date());
    for (let i = 0; i < mockInterviews.length; i++) {
      const mi = mockInterviews[i];
      const miDateStr = toCalendarDateInput(mi.date);
      if (!miDateStr) {
        setError(`Please select a valid date for Mock Interview ${i + 1}.`);
        return;
      }
      const isNewOrModified = !mi._id || initialMockDatesRef.current[mi._id] !== miDateStr;
      if (isNewOrModified && miDateStr < todayStr) {
        setError(`Mock Interview ${i + 1} date cannot be a previous date. Please select today or a future date.`);
        return;
      }
    }

    setLoading(true);
    setError(null);

    try {
      const payload = {
        internshipId,
        partnerId: localStorage.getItem('partnerId'),
        startDate: form.startDate,
        endDate: form.endDate,
        workHours: `${form.workHoursStart} - ${form.workHoursEnd} Hours`,
        defaultStartTime: form.defaultStartTimes[form.defaultType],
        defaultEndTime: form.defaultEndTimes[form.defaultType],
        defaultEventLink:
          form.defaultType === 'online'
            ? form.onlineEventLink
            : form.defaultType === 'hybrid'
              ? form.hybridEventLink
              : null,

        defaultLocation:
          form.defaultType === 'offline'
            ? form.offlineLocation
            : form.defaultType === 'hybrid'
              ? form.hybridLocation
              : null,
        defaultType: form.defaultType,
        selectedDays: form.selectedDays,
        timetable: timetable
          .filter(d => d.selected)
          .map(day => ({
            ...day,
            location: day.type === 'online' ? null : day.location,
            assignment: day.assignment?.name || null
          })),
        attendanceSettings: form.attendanceSettings
      };

      const resp = await axios.post('/api/schedule/create', payload, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });

      const shouldSyncMocks =
        mockInterviews.length > 0 || Object.keys(initialMockDatesRef.current).length > 0;
      if (shouldSyncMocks) {
        try {
          await axios.post('/api/mock-interviews', {
            internshipId,
            scheduleId: resp.data.scheduleId || null,
            partnerId: localStorage.getItem('partnerId'),
            mockInterviews
          }, {
            headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
          });
          setMockInterviewNotice("");
        } catch (miErr) {
          if (!isExpectedFeatureNotice(miErr)) {
            console.error("Failed to save mock interviews", miErr);
          }
          const msg = getMockInterviewErrorMessage(miErr, "update");
          setMockInterviewNotice(msg);
          setError(msg);
          return;
        }
      }

      setIsPersisted(true); // <— ADD THIS
      onClose();
    } catch (err) {
      setError(getMockInterviewErrorMessage(err, "update"));
    } finally {
      setLoading(false);
    }
  };

  // 2) Paid internships should use the separate component/file
  if (pricingBucket === 'paid') {
    return (
      <ScheduleFormPaid
        internshipId={internshipId}
        initialInternshipMode={initialInternshipMode || lockedInternshipType}
        onClose={onClose}
      />
    );
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-30 flex items-center justify-center p-2 sm:p-4 z-50">
      <form
        onSubmit={saveSchedule}
        className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-indigo-600 to-purple-600 px-4 sm:px-6 py-3 text-white">
          <div className="flex justify-between items-center">
            <div>
              <h2 className="text-2xl font-bold">Schedule Configuration</h2>
              <p className="text-indigo-100 opacity-90">
                {previewed
                  ? readOnly
                    ? 'View Schedule (Read - Only)'
                    : 'Review and edit schedule'
                  : 'Set up internship schedule'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-white hover:text-indigo-200 transition-colors p-1 rounded-full"
            >
              <FiX size={24} />
            </button>
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <div className="bg-red-50 border-l-4 border-red-500 p-4 mx-6 mt-4 rounded-r">
            <p className="text-red-700 font-medium">{error}</p>
          </div>
        )}

        {/* Content Area */}
        <div className="p-3 sm:p-6 overflow-y-auto flex-1">
          {!previewed ? (
            <div className="space-y-8">
              {/* Date Range Section */}
              <div className={`${!isPersisted ? 'bg-white' : 'bg-gray-50'} p-5 rounded-xl border border-gray-200`}>
                <h3 className="text-lg font-semibold text-gray-800 mb-4 flex items-center">
                  <FiCalendar className="mr-2 text-indigo-600" />
                  Date Range
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Start Date
                    </label>
                    <CustomDatePicker
                      name="startDate"
                      value={form.startDate}
                      onChange={handleFormChange}
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      End Date
                    </label>
                    <CustomDatePicker
                      name="endDate"
                      value={form.endDate}
                      onChange={handleFormChange}
                      required
                    />
                  </div>
                </div>
              </div>

              {/* Work Hours Section */}
              <div className="bg-gray-50 p-5 rounded-xl border border-gray-200">
                <h3 className="text-lg font-semibold text-gray-800 mb-4">Work Hours</h3>
                <div className="flex flex-col sm:flex-row items-center gap-3">
                  <div className="w-full">
                    <CustomTimePicker
                      name="workHoursStart"
                      value={form.workHoursStart}
                      onChange={handleFormChange}
                      required
                    />
                  </div>
                  <span className="text-gray-500 font-medium">to</span>
                  <div className="w-full">
                    <CustomTimePicker
                      name="workHoursEnd"
                      value={form.workHoursEnd}
                      onChange={handleFormChange}
                      required
                    />
                  </div>
                </div>
              </div>

              {/* Internship Type */}
              <div className="bg-gray-50 p-5 rounded-xl border border-gray-200 space-y-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold text-gray-800 mb-0">Internship Type</h3>

                  <div className="flex items-center gap-4 pr-3">
                    {lockedClassification && (
                      <div className="flex items-center">
                        <span
                          className={`px-2 py-1 rounded-full text-xs font-medium ${lockedClassification === "Basic"
                            ? "bg-slate-100 text-slate-800"
                            : lockedClassification === "Intermediate"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-rose-100 text-rose-800"
                            }`}
                        >
                          {lockedClassification}
                        </span>
                      </div>
                    )}

                    {visibleInternshipTypes.map(type => (
                      <div key={type} className="flex items-center">
                        <span
                          className={`px-2 py-1 rounded-full text-xs font-medium capitalize ${type === "online"
                            ? "bg-blue-100 text-blue-800"
                            : type === "offline"
                              ? "bg-green-100 text-green-800"
                              : "bg-purple-100 text-purple-800"
                            }`}
                        >
                          {type}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 2 + 3) Default Times + Default Meeting Link – combined only for online type */}
                {form.defaultType === 'online' && (
                  <div className="bg-white mt-6 p-5 rounded-xl border border-gray-300 space-y-6">
                    {/* Default Times Section */}
                    <h4 className="text-md font-semibold text-gray-700 mb-3 flex items-center">
                      <FiClock className="mr-2 text-indigo-600" />
                      <span className="mr-1">Section Timings</span>
                      <span className="text-sm text-gray-400 font-normal">(24 Hours Format)</span>
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Start Time</label>
                        <CustomTimePicker
                          name="defaultStartTimes.online"
                          value={form.defaultStartTimes.online}
                          onChange={handleFormChange}
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">End Time</label>
                        <CustomTimePicker
                          name="defaultEndTimes.online"
                          value={form.defaultEndTimes.online}
                          onChange={handleFormChange}
                          required
                        />
                      </div>
                    </div>

                    {/* Default Meeting Link Section with original font style and icon heading */}
                    <h4 className="text-md font-semibold text-gray-700 mb-3 flex items-center">
                      <FiLink className="mr-2 text-indigo-600" />
                      <span className="mr-1">Default Meeting Link</span>
                      <span className="text-sm text-gray-400 font-normal">(Optional)</span>
                    </h4>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                        <FiLink />
                      </div>
                      <input
                        type="url"
                        name="onlineEventLink"
                        value={form.onlineEventLink}
                        onChange={handleFormChange}
                        placeholder="https://meet.example.com/your-link"
                        className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                      />
                    </div>

                    <CreateMeetingLink
                      internshipId={internshipId}
                      meetingLink={form.onlineEventLink}
                      disabled={readOnly}
                      onMeetingLinkCreated={(meetingLink) => setForm((current) => ({
                        ...current,
                        onlineEventLink: meetingLink
                      }))}
                    />

                    {/* DOWNLOAD TEMPLATE BUTTON FOR ONLINE*/}
                    <div className="pt-2">
                      <a
                        href="/Online%20Internship%20Schedule%20Template.xlsx"
                        download
                        className="inline-block px-5 py-2 bg-blue-100 text-blue-700 text-sm font-semibold rounded-lg hover:bg-blue-200 transition"
                      >
                        Download Online Internship Schedule Template
                      </a>
                    </div>
                  </div>
                )}

                {/* Section Timings – only for offline */}
                {form.defaultType === 'offline' && (
                  <div className="bg-white mt-6 p-5 rounded-xl border border-gray-300 space-y-6">
                    {/* Section Timings */}
                    <h4 className="text-md font-semibold text-gray-700 mb-3 flex items-center">
                      <FiClock className="mr-2 text-indigo-600" />
                      <span className="mr-1">Section Timings</span>
                      <span className="text-sm text-gray-400 font-normal">(24 Hours Format)</span>
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Start Time</label>
                        <CustomTimePicker
                          name="defaultStartTimes.offline"
                          value={form.defaultStartTimes.offline}
                          onChange={handleFormChange}
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">End Time</label>
                        <CustomTimePicker
                          name="defaultEndTimes.offline"
                          value={form.defaultEndTimes.offline}
                          onChange={handleFormChange}
                          required
                        />
                      </div>
                    </div>

                    {/* Location Details */}
                    {renderLocationFields('offlineLocation', form.offlineLocation, handleFormChange)}

                    {/* DOWNLOAD TEMPLATE BUTTON FOR OFFLINE */}
                    <div className="pt-2">
                      <a
                        href="/Offline%20Internship%20Schedule%20Template.xlsx"
                        download
                        className="inline-block px-5 py-2 bg-blue-100 text-blue-700 text-sm font-semibold rounded-lg hover:bg-blue-200 transition"
                      >
                        Download Offline Internship Schedule Template
                      </a>
                    </div>
                  </div>
                )}

                {/* Section Timings – only for hybrid */}
                {form.defaultType === 'hybrid' && (
                  <div className="bg-white mt-6 p-5 rounded-xl border border-gray-300 space-y-6">
                    {/* Section Timings */}
                    <h4 className="text-md font-semibold text-gray-700 mb-3 flex items-center">
                      <FiClock className="mr-2 text-indigo-600" />
                      <span className="mr-1">Section Timings</span>
                      <span className="text-sm text-gray-400 font-normal">(24 Hours Format)</span>
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Start Time</label>
                        <CustomTimePicker
                          name="defaultStartTimes.hybrid"
                          value={form.defaultStartTimes.hybrid}
                          onChange={handleFormChange}
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">End Time</label>
                        <CustomTimePicker
                          name="defaultEndTimes.hybrid"
                          value={form.defaultEndTimes.hybrid}
                          onChange={handleFormChange}
                          required
                        />
                      </div>
                    </div>

                    {/* Default Meeting Link – Optional */}
                    <h4 className="text-md font-semibold text-gray-700 mb-3 flex items-center">
                      <FiLink className="mr-2 text-indigo-600" />
                      Default Meeting Link <span className="ml-2 text-sm text-gray-400 font-normal">(Optional)</span>
                    </h4>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                        <FiLink />
                      </div>
                      <input
                        type="url"
                        name="hybridEventLink"
                        value={form.hybridEventLink}
                        onChange={handleFormChange}
                        placeholder="https://meet.example.com/your-link"
                        className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                      />
                    </div>

                    <CreateMeetingLink
                      internshipId={internshipId}
                      meetingLink={form.hybridEventLink}
                      disabled={readOnly}
                      onMeetingLinkCreated={(meetingLink) => setForm((current) => ({
                        ...current,
                        hybridEventLink: meetingLink
                      }))}
                    />

                    {/* Default Location Details – Optional */}
                    {renderLocationFields('hybridLocation', form.hybridLocation, handleFormChange)}

                    {/* Download Template */}
                    <div className="pt-2">
                      <a
                        href="/Hybrid%20Internship%20Schedule%20Template.xlsx"
                        download
                        className="inline-block px-5 py-2 bg-blue-100 text-blue-700 text-sm font-semibold rounded-lg hover:bg-blue-200 transition"
                      >
                        Download Hybrid Internship Schedule Template
                      </a>
                    </div>
                  </div>
                )}

              </div>

              {/* Weekday Selection + Excel Upload */}
              <div className="bg-gray-50 p-5 rounded-xl border border-gray-200">
                <h3 className="text-lg font-semibold text-gray-800 mb-4">Working Days</h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-7 gap-3">
                  {allWeekdays.map(day => (
                    <div key={day} className="flex items-center">
                      <input
                        type="checkbox"
                        id={`day-${day}`}
                        checked={form.selectedDays.includes(day)}
                        onChange={() => toggleWeekday(day)}
                        className="h-5 w-5 text-indigo-600 rounded border-gray-300 focus:ring-indigo-500 -mt-1"
                      />
                      <label
                        htmlFor={`day-${day}`}
                        className={`ml-2 text-sm font-medium ${form.selectedDays.includes(day) ? 'text-gray-900' : 'text-gray-500'
                          }`}
                      >
                        {day.substring(0, 3)}
                      </label>
                    </div>
                  ))}
                </div>

                {/* Upload Excel file below the checkboxes */}
                {form.scheduleMode === 'manual' && (
                  <div className="mt-6">
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Upload Working Days (.xlsx):
                    </label>
                    <input
                      type="file"
                      accept=".xlsx"
                      onChange={e => {
                        const file = e.target.files[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onload = evt => {
                            const data = new Uint8Array(evt.target.result);
                            const workbook = XLSX.read(data, { type: 'array' });
                            const sheet = workbook.Sheets[workbook.SheetNames[0]];
                            const rows = XLSX.utils.sheet_to_json(sheet);

                            const formatted = {};
                            rows.forEach((row, index) => {
                              const rawDate = row['Date'];

                              if (rawDate) {
                                const dateKey =
                                  typeof rawDate === 'string'
                                    ? rawDate.trim()
                                    : rawDate instanceof Date
                                      ? rawDate.toISOString().split('T')[0]
                                      : typeof rawDate === 'number'
                                        ? XLSX.SSF.format('yyyy-mm-dd', rawDate)
                                        : String(rawDate).trim();

                                formatted[dateKey] = {
                                  summary: row['section summary'] || '',
                                  instructor: row['Instructor Name'] || '',
                                  type: (row['Section type'] || '').toLowerCase(),
                                  link: row['Meeting Link'] || '',
                                  locationName: row['Location Name'] || '',
                                  address: row['Address'] || '',
                                  mapLink: row['Map Link'] || ''
                                };
                              }
                            });

                            setExcelData(formatted);
                          };
                          reader.readAsArrayBuffer(file);
                        }
                      }}
                      className="block w-full text-sm text-gray-700 bg-white border border-gray-300 rounded-lg p-2 shadow-sm focus:ring-indigo-500 focus:border-indigo-500"
                    />
                  </div>
                )}
              </div>

              {/* ✅ Attendance Settings */}
              <div className="bg-gray-50 p-5 rounded-xl border border-gray-200 space-y-4">
                <div className="flex justify-between items-center mb-1 flex-wrap gap-2">
                  <h3 className="text-lg font-semibold text-gray-800">Attendance Settings</h3>
                  <div className="flex items-center">
                    <label htmlFor="trackingEnabledFree" className="mr-3 text-sm font-medium text-gray-700">
                      Enable Attendance Tracking
                    </label>
                    <button
                      type="button"
                      id="trackingEnabledFree"
                      onClick={() => setForm(f => ({ ...f, attendanceSettings: { ...f.attendanceSettings, trackingEnabled: !f.attendanceSettings.trackingEnabled } }))}
                      className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${form.attendanceSettings.trackingEnabled ? 'bg-indigo-600' : 'bg-gray-300'}`}
                    >
                      <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${form.attendanceSettings.trackingEnabled ? 'translate-x-5' : 'translate-x-0'}`} />
                    </button>
                  </div>
                </div>

                {form.attendanceSettings.trackingEnabled && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Minimum Attendance Required (%) *</label>
                      <input
                        type="number"
                        min="1"
                        max="100"
                        step="1"
                        value={form.attendanceSettings.minAttendancePercent}
                        onKeyDown={(e) => {
                          if (['e', 'E', '+', '-', '.'].includes(e.key)) e.preventDefault();
                        }}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/\D/g, '');
                          if (raw === '') {
                            setForm(f => ({ ...f, attendanceSettings: { ...f.attendanceSettings, minAttendancePercent: '' } }));
                          } else {
                            const val = Math.min(100, Math.max(0, Number(raw)));
                            setForm(f => ({ ...f, attendanceSettings: { ...f.attendanceSettings, minAttendancePercent: val } }));
                          }
                        }}
                        placeholder="e.g. 80"
                        className={`block w-full px-3 py-2 border rounded-lg bg-white shadow-sm focus:outline-none focus:ring-2 ${
                          form.attendanceSettings.minAttendancePercent === '' ||
                          Number(form.attendanceSettings.minAttendancePercent) < 1 ||
                          Number(form.attendanceSettings.minAttendancePercent) > 100
                            ? 'border-red-400 focus:ring-red-400'
                            : 'border-gray-300 focus:ring-indigo-500'
                        }`}
                      />
                      {form.attendanceSettings.minAttendancePercent === '' ||
                      Number(form.attendanceSettings.minAttendancePercent) < 1 ||
                      Number(form.attendanceSettings.minAttendancePercent) > 100 ? (
                        <p className="mt-1 text-xs text-red-600 font-medium">Minimum attendance must be between 1% and 100%.</p>
                      ) : (
                        <p className="mt-1 text-xs text-gray-500">Students must attend at least this % of sessions to receive a certificate (1 - 100%).</p>
                      )}
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Online Session Minimum Duration (minutes)</label>
                      <input
                        type="number"
                        min="0"
                        max="720"
                        step="1"
                        value={form.attendanceSettings.onlineMinDurationMins}
                        onKeyDown={(e) => {
                          if (['e', 'E', '+', '-', '.'].includes(e.key)) e.preventDefault();
                        }}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/\D/g, '');
                          if (raw === '') {
                            setForm(f => ({ ...f, attendanceSettings: { ...f.attendanceSettings, onlineMinDurationMins: '' } }));
                          } else {
                            const val = Math.min(720, Math.max(0, Number(raw)));
                            setForm(f => ({ ...f, attendanceSettings: { ...f.attendanceSettings, onlineMinDurationMins: val } }));
                          }
                        }}
                        placeholder="0"
                        className={`block w-full px-3 py-2 border rounded-lg bg-white shadow-sm focus:outline-none focus:ring-2 ${
                          form.attendanceSettings.onlineMinDurationMins === '' ||
                          Number(form.attendanceSettings.onlineMinDurationMins) < 0 ||
                          Number(form.attendanceSettings.onlineMinDurationMins) > 720
                            ? 'border-red-400 focus:ring-red-400'
                            : 'border-gray-300 focus:ring-indigo-500'
                        }`}
                      />
                      {form.attendanceSettings.onlineMinDurationMins === '' ||
                      Number(form.attendanceSettings.onlineMinDurationMins) < 0 ||
                      Number(form.attendanceSettings.onlineMinDurationMins) > 720 ? (
                        <p className="mt-1 text-xs text-red-600 font-medium">Duration must be between 0 and 720 minutes.</p>
                      ) : (
                        <p className="mt-1 text-xs text-gray-500">0 = any join counts. Set e.g. 30 to require 30 mins in Google Meet (max 720 mins).</p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Generate Preview Button */}
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={generatePreview}
                  disabled={aiGenerating}
                  className={`w-full sm:w-auto flex items-center justify-center px-6 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-medium rounded-lg shadow-md hover:from-indigo-700 hover:to-purple-700 transition-all transform hover:scale-105 ${aiGenerating ? 'opacity-60 cursor-not-allowed' : ''}`}
                >
                  {aiGenerating ? 'Generating with AI...' : 'Generate Preview'}
                  <FiChevronRight className="ml-2" />
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-8">
              {/* Schedule Preview */}
              <div className="bg-gray-50 p-2 sm:p-5 rounded-xl border border-gray-200">
                <div className="flex justify-between items-center mb-4 flex-wrap gap-2">
                  <h3 className="text-lg font-semibold text-gray-800">Schedule Preview</h3>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={downloadAllSummariesPDF}
                      className="inline-flex items-center text-xs font-semibold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-300 px-3 py-1.5 rounded-lg transition shadow-xs cursor-pointer active:scale-95"
                      title="Download schedule dates and section summaries as PDF with clean alignment"
                    >
                      <FiDownload className="mr-1.5 text-rose-600" />
                      Download Summaries
                    </button>
                  </div>
                </div>
                <div
                  ref={previewScrollRef}
                  className="space-y-3 max-h-96 overflow-y-auto pr-1 sm:pr-2"
                >
                  {timetable.map((day, idx) => {
                    const isPast = isPastDate(day.date);
                    const isFuture = isFutureDate(day.date);

                    // Rules:
                    // - Always lock if schedule is closed
                    // - If already saved (persisted), only allow editing future events
                    // - If not saved yet, allow editing everything
                    const ro = readOnly || (isPersisted && !isFuture);
                    const canEditDay = day.selected && !ro;

                    return (
                      <div
                        key={day.date}
                        ref={isPersisted && isToday(new Date(`${day.date}T00:00:00`)) ? todayRef : null}
                        className={`p-2.5 sm:p-4 rounded-lg transition-all ${readOnly
                          ? 'bg-white border border-indigo-100 shadow-sm'
                          : (!isPersisted
                            ? 'bg-white border border-indigo-100 shadow-sm'
                            : (day.selected
                              ? (isPast ? 'bg-gray-100 border border-gray-200 opacity-80'
                                : 'bg-white border border-indigo-100 shadow-sm')
                              : 'bg-gray-100 border border-gray-200'))
                          }`}
                      >
                        {/* HEADER Row: Checkbox, Day, Type Dropdown */}
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                          <div className="flex items-center space-x-3 sm:space-x-4">
                            {ro ? (
                              // When a row is blocked (readOnly OR saved schedule & past day), remove the checkbox
                              // but keep the same space so layout doesn’t shift.
                              <span className="inline-block h-5 w-5 shrink-0" aria-hidden />
                            ) : (
                              <input
                                type="checkbox"
                                checked={day.selected}
                                onChange={() => toggleDay(idx)}
                                className="h-5 w-5 text-indigo-600 rounded border-gray-300 focus:ring-indigo-500 shrink-0 cursor-pointer"
                              />
                            )}
                            <div>
                              <p className="font-semibold text-gray-900 leading-tight">
                                {new Date(day.date).toLocaleDateString('en-US', { weekday: 'long' })}
                              </p>
                              <p className="text-xs sm:text-sm text-gray-500">
                                {new Date(day.date).toLocaleDateString('en-US', {
                                  month: 'short',
                                  day: 'numeric',
                                  year: 'numeric',
                                })}
                              </p>
                              <span
                                className={`inline-block mt-1 px-2 py-0.5 text-xs font-medium rounded-full ${(form.defaultType === 'online')
                                  ? 'bg-blue-100 text-blue-800'
                                  : (form.defaultType === 'offline')
                                    ? 'bg-green-100 text-green-800'
                                    : 'bg-purple-100 text-purple-800'
                                  } capitalize`}
                              >
                                {form.defaultType}
                              </span>
                            </div>
                          </div>

                          {day.selected && (
                            <div className="flex items-center w-full sm:w-auto">
                              {canEditDay ? (
                                // Editable (future days / not closed)
                                <div className="flex items-center gap-1 sm:gap-2 w-full sm:w-auto justify-between sm:justify-end">
                                  <CustomTimePicker
                                    value={day.startTime || form.defaultStartTimes[form.defaultType] || ''}
                                    onChange={(e) => changeField(idx, 'startTime', e.target.value)}
                                    disabled={ro}
                                    wrapperClassName="flex-1 min-w-0 sm:flex-initial sm:w-[105px]"
                                    className="text-xs sm:text-sm rounded-lg border border-gray-300 focus:border-indigo-500 focus:ring-indigo-500 px-1.5 sm:px-2 py-1 h-9 justify-center sm:justify-between"
                                  />
                                  <span className="text-gray-500 font-medium shrink-0 text-xs sm:text-sm">-</span>
                                  <CustomTimePicker
                                    value={day.endTime || form.defaultEndTimes[form.defaultType] || ''}
                                    onChange={(e) => changeField(idx, 'endTime', e.target.value)}
                                    disabled={ro}
                                    wrapperClassName="flex-1 min-w-0 sm:flex-initial sm:w-[105px]"
                                    className="text-xs sm:text-sm rounded-lg border border-gray-300 focus:border-indigo-500 focus:ring-indigo-500 px-1.5 sm:px-2 py-1 h-9 justify-center sm:justify-between"
                                  />

                                  {form.defaultType === 'hybrid' ? (
                                    <CustomTypeDropdown
                                      value={day.type}
                                      onChange={(val) => changeField(idx, 'type', val)}
                                      disabled={ro}
                                      className="w-[74px] sm:w-[92px] shrink-0"
                                    />
                                  ) : (
                                    <span className="text-xs sm:text-sm font-medium px-1.5 sm:px-2 py-1 bg-white border border-gray-200 rounded-lg text-gray-700 capitalize shrink-0 h-9 flex items-center justify-center w-[74px] sm:w-[92px]">
                                      {day.type}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                // Read-only (saved past days / closed schedule) -> EXACT format requested
                                <div className="flex items-center text-xs sm:text-sm text-gray-800 gap-1 sm:gap-2 w-full sm:w-auto justify-between sm:justify-end">
                                  <span className="flex-1 min-w-0 sm:flex-initial sm:w-[105px] px-1.5 sm:px-2.5 py-1 bg-white border border-gray-300 rounded-lg shadow-sm h-9 flex items-center justify-center font-medium">
                                    {day.startTime || form.defaultStartTimes[form.defaultType] || ''}
                                  </span>
                                  <span className="text-gray-500 font-medium shrink-0 text-xs sm:text-sm">-</span>
                                  <span className="flex-1 min-w-0 sm:flex-initial sm:w-[105px] px-1.5 sm:px-2.5 py-1 bg-white border border-gray-300 rounded-lg shadow-sm h-9 flex items-center justify-center font-medium">
                                    {day.endTime || form.defaultEndTimes[form.defaultType] || ''}
                                  </span>
                                  <span className="w-[74px] sm:w-[92px] px-1.5 sm:px-2.5 py-1 bg-white border border-gray-300 rounded-lg shadow-sm capitalize h-9 flex items-center justify-center font-medium shrink-0">
                                    {day.type}
                                  </span>
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Editable Details Section */}
                        {day.selected && (
                          <div className="mt-4 ml-0 sm:ml-10 space-y-4">
                            {/* Online Meeting Link */}
                            {day.type === 'online' && (
                              <div>
                                <h4 className="text-md font-semibold text-gray-700 mb-1 flex items-center">
                                  <FiLink className="mr-2 text-indigo-600" />
                                  Meeting Link
                                </h4>
                                <input
                                  type="text"
                                  value={day.eventLink}
                                  onChange={(e) => !ro && changeField(idx, 'eventLink', e.target.value)}
                                  placeholder="Meeting link"
                                  className="block w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500"
                                  readOnly={ro}
                                />
                              </div>
                            )}

                            {/* Section Summary */}
                            <div>
                              <label className="text-md font-semibold text-gray-700 mb-1 flex items-center">
                                Section Summary
                              </label>
                              <textarea
                                value={day.sectionSummary || ''}
                                onChange={(e) => !ro && changeField(idx, 'sectionSummary', e.target.value)}
                                placeholder="Write a brief section summary here..."
                                rows={2}
                                className="block w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500"
                                readOnly={ro}
                              />
                            </div>

                            {/* Instructor */}
                            <div>
                              <label className="text-md font-semibold text-gray-700 mb-1 flex items-center">
                                Instructor Name
                              </label>
                              <textarea
                                value={day.instructor || ''}
                                onChange={(e) => !ro && changeField(idx, 'instructor', e.target.value)}
                                placeholder="Enter instructor name(s)..."
                                rows={1}
                                className="block w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500"
                                readOnly={ro}
                              />
                            </div>

                            {/* Assignment Upload */}
                            {!ro && (
                              <div>
                                <label className="text-md font-semibold text-gray-700 mb-1 flex items-center">
                                  Assignment
                                </label>
                                <input
                                  type="file"
                                  onChange={(e) => {
                                    const file = e.target.files[0];
                                    changeField(idx, 'assignment', file);
                                  }}
                                  className="block w-full text-sm text-gray-700 bg-white border border-gray-300 rounded-lg p-2 shadow-sm focus:ring-indigo-500 focus:border-indigo-500"
                                />
                              </div>
                            )}

                            {/* Location for Offline */}
                            {day.type === 'offline' && (
                              <div className="mt-4">
                                <h4 className="text-md font-semibold text-gray-700 mb-3 flex items-center">
                                  <FiMapPin className="mr-2 text-indigo-600" />
                                  Location Details
                                </h4>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                                  <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">
                                      Location Name
                                    </label>
                                    <input
                                      type="text"
                                      value={day.location.name || ''}
                                      onChange={(e) => !ro && changeLocationField(idx, 'name', e.target.value)}
                                      placeholder="Building / Room Name"
                                      className="block w-full pl-3 pr-3 py-2 border border-gray-300 rounded-lg bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                                      readOnly={ro}
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">
                                      Address
                                    </label>
                                    <input
                                      type="text"
                                      value={day.location.address || ''}
                                      onChange={(e) => !ro && changeLocationField(idx, 'address', e.target.value)}
                                      placeholder="Full Address"
                                      className="block w-full pl-3 pr-3 py-2 border border-gray-300 rounded-lg bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                                      readOnly={ro}
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">
                                      Map Link
                                    </label>
                                    <input
                                      type="url"
                                      value={day.location.mapLink || ''}
                                      onChange={(e) => !ro && changeLocationField(idx, 'mapLink', e.target.value)}
                                      placeholder="https://maps.example.com/your-location"
                                      className="block w-full pl-3 pr-3 py-2 border border-gray-300 rounded-lg bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                                      readOnly={ro}
                                    />
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Mock Interviews Section */}
              {(() => {
                const todayMidnight = new Date();
                todayMidnight.setHours(0, 0, 0, 0);
                const todayStr = toCalendarDateInput(todayMidnight);
                const startParsed = form.startDate ? parseCalendarDateNoon(form.startDate) : null;
                if (startParsed) startParsed.setHours(0, 0, 0, 0);
                const mockMinDate = startParsed && startParsed > todayMidnight ? startParsed : todayMidnight;
                const mockMinDateStr = toCalendarDateInput(mockMinDate);
                const endParsed = form.endDate ? parseCalendarDateNoon(form.endDate) : null;
                if (endParsed) endParsed.setHours(0, 0, 0, 0);
                const mockMaxDate = endParsed && endParsed >= mockMinDate ? endParsed : undefined;

                return (
              <div className="bg-indigo-50 p-5 rounded-xl border border-indigo-200 mt-6 mb-6">
                <h4 className="text-lg font-semibold text-indigo-900 mb-4 flex items-center">
                   🎯 Scheduled Mock Interviews
                </h4>
                {mockInterviewNotice && (
                  <div
                    role="alert"
                    className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700"
                  >
                    {mockInterviewNotice}
                  </div>
                )}
                {mockInterviews.length === 0 ? (
                   <p className="text-sm text-indigo-700">No mock interviews scheduled for this duration.</p>
                ) : (
                   <div className="space-y-4">
                     {mockInterviews.map((mi, idx) => {
                        // Safely parse date without UTC timezone shift
                        const dateInputValue = toCalendarDateInput(mi.date);
                        const displayDate = formatCalendarDate(mi.date) || mi.date;

                        return (
                        <div key={idx} className="p-4 bg-white rounded-lg shadow-sm border border-indigo-100 relative">
                           {!readOnly && (
                               <button
                                 type="button"
                                 onClick={() => {
                                    const updated = [...mockInterviews];
                                    updated.splice(idx, 1);
                                    setMockInterviews(updated);
                                 }}
                                 className="absolute top-3 right-3 text-red-400 hover:text-red-600 focus:outline-none"
                                 title="Remove Mock Interview"
                               >
                                 <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                               </button>
                           )}
                           <div className="flex flex-col md:flex-row md:justify-between md:items-center mb-4 pr-8">
                               <span className="font-bold text-indigo-900 text-base flex items-center">
                                   Mock Interview {idx + 1}
                                   <span className="text-gray-400 font-normal ml-2 mr-2">|</span> 
                                   <span className="text-indigo-600 font-medium">{displayDate}</span>
                               </span>
                               <span className="text-xs bg-indigo-100 text-indigo-800 px-3 py-1 rounded-full font-semibold mt-2 md:mt-0 self-start md:self-auto border border-indigo-200 tracking-wide uppercase">{mi.status}</span>
                           </div>
                           <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div>
                                 <label className="block text-xs font-semibold text-gray-600 mb-1">Title</label>
                                 <input
                                   type="text"
                                   value={mi.title}
                                   readOnly={readOnly}
                                   onChange={(e) => {
                                      const updated = [...mockInterviews];
                                      updated[idx].title = e.target.value;
                                      setMockInterviews(updated);
                                   }}
                                   className="block w-full px-2 py-1.5 border border-gray-300 rounded focus:ring-indigo-500 focus:border-indigo-500 text-sm"
                                 />
                              </div>
                              <div>
                                 <label className="block text-xs font-semibold text-gray-600 mb-1">Date</label>
                                 <CustomDatePicker
                                    value={dateInputValue}
                                    disabled={readOnly}
                                    minDate={mockMinDate}
                                    maxDate={mockMaxDate}
                                    onChange={(e) => {
                                       const picked = e.target.value;
                                       if (picked && picked < todayStr) {
                                          setError('Mock interview date cannot be a previous date. Please select today or a future date.');
                                          return;
                                       }
                                       setError(null);
                                       const updated = [...mockInterviews];
                                       updated[idx].date = picked;
                                       setMockInterviews(updated);
                                    }}
                                  />
                              </div>
                              <div>
                                 <label className="block text-xs font-semibold text-gray-600 mb-1">Type</label>
                                 <CustomSelectDropdown
                                    value={mi.interviewType}
                                    disabled={readOnly}
                                    options={["Technical", "HR", "AI Voice", "Coding", "Other"]}
                                    onChange={(val) => {
                                       const updated = [...mockInterviews];
                                       updated[idx].interviewType = val;
                                       setMockInterviews(updated);
                                    }}
                                  />
                              </div>
                              <div>
                                 <label className="block text-xs font-semibold text-gray-600 mb-1">Meeting Link (Live/External)</label>
                                 <input
                                   type="url"
                                   value={mi.meetingLink}
                                   readOnly={readOnly}
                                   onChange={(e) => {
                                      const updated = [...mockInterviews];
                                      updated[idx].meetingLink = e.target.value;
                                      setMockInterviews(updated);
                                   }}
                                   className="block w-full px-2 py-1.5 border border-gray-300 rounded focus:ring-indigo-500 focus:border-indigo-500 text-sm"
                                   placeholder="https://..."
                                 />
                              </div>
                              <div className="md:col-span-2">
                                 <label className="block text-xs font-semibold text-gray-600 mb-1">Interviewer (Optional)</label>
                                 <input
                                   type="text"
                                   value={mi.interviewer}
                                   readOnly={readOnly}
                                   onChange={(e) => {
                                      const updated = [...mockInterviews];
                                      updated[idx].interviewer = e.target.value;
                                      setMockInterviews(updated);
                                   }}
                                   className="block w-full px-2 py-1.5 border border-gray-300 rounded focus:ring-indigo-500 focus:border-indigo-500 text-sm"
                                 />
                              </div>
                           </div>
                           <div className="mt-4">
                              <label className="block text-xs font-semibold text-gray-600 mb-1">Instructions</label>
                              <textarea
                                value={mi.instructions}
                                readOnly={readOnly}
                                onChange={(e) => {
                                   const updated = [...mockInterviews];
                                   updated[idx].instructions = e.target.value;
                                   setMockInterviews(updated);
                                }}
                                className="block w-full px-2 py-1.5 border border-gray-300 rounded focus:ring-indigo-500 focus:border-indigo-500 text-sm"
                                rows={2}
                              />
                           </div>
                        </div>
                        );
                     })}
                   </div>
                )}
                 {!readOnly && (
                    <button
                      type="button"
                      onClick={() => {
                         const nextWeekNum = mockInterviews.length > 0 
                             ? Math.max(...mockInterviews.map(m => m.weekNumber || 0)) + 3 
                             : 2;
                         let defaultDate = mockMinDateStr;
                         if (mockInterviews.length > 0 && mockInterviews[mockInterviews.length - 1].date) {
                             const prevDateStr = toCalendarDateInput(mockInterviews[mockInterviews.length - 1].date);
                             if (prevDateStr) {
                                const [py, pm, pd] = prevDateStr.split('-').map(Number);
                                const nextDate = new Date(py, pm - 1, pd + 21, 12, 0, 0);
                                const candidateStr = toCalendarDateInput(nextDate);
                                defaultDate = candidateStr < mockMinDateStr ? mockMinDateStr : candidateStr;
                             }
                         }
                         if (form.endDate && defaultDate > form.endDate && form.endDate >= mockMinDateStr) {
                             defaultDate = form.endDate;
                         }

                         setMockInterviews([...mockInterviews, {
                            weekNumber: nextWeekNum,
                            title: `Mock Interview ${mockInterviews.length + 1}`,
                            interviewType: 'Technical',
                            date: defaultDate,
                            startTime: '09:00',
                            endTime: '10:00',
                            duration: 60,
                            interviewer: '',
                            meetingLink: '',
                            instructions: 'Please be prepared for a technical mock interview.',
                            status: 'Scheduled'
                         }]);
                      }}
                      className="mt-4 flex items-center justify-center w-full px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 border border-transparent font-medium"
                    >
                      <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4"></path></svg>
                      Add Mock Interview
                    </button>
                 )}
              </div>
                );
              })()}

              {/* Add Additional Day Section */}
              {!readOnly && (
                <div className="bg-gray-50 p-5 rounded-xl border border-gray-200">
                  <h4 className="text-lg font-semibold text-gray-800 mb-4">Add Additional Day</h4>
                  <div className="space-y-3">
                    <div className="flex space-x-2">
                      <div className="flex-1">
                        <CustomDatePicker name="newDate" value={form.newDate} onChange={handleFormChange} />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={addNewDay}
                      className="flex items-center justify-center w-full px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-2"
                    >
                      <FiChevronRight size={18} className="mr-2" />
                      Add Day
                    </button>
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              {readOnly ? (
                <div className="flex justify-end pt-4">
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-full sm:w-auto px-5 py-2.5 bg-indigo-600 text-white rounded-lg shadow hover:bg-indigo-700 font-medium"
                  >
                    Close
                  </button>
                </div>
              ) : (
                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => setPreviewed(false)}
                    className="w-full sm:w-auto px-4 sm:px-6 py-2.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 flex items-center justify-center transition-colors"
                  >
                    Back to Settings
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-full sm:w-auto px-4 sm:px-6 py-2.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 flex items-center justify-center transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full sm:w-auto px-4 sm:px-6 py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 flex items-center justify-center shadow-sm transition-colors"
                  >
                    {loading ? (
                      <>
                        <svg
                          className="animate-spin -ml-1 mr-2 h-4 w-4 text-white"
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                        >
                          <circle
                            className="opacity-25"
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeWidth="4"
                          ></circle>
                          <path
                            className="opacity-75"
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                          ></path>
                        </svg>
                        Saving...
                      </>
                    ) : (
                      'Save Schedule'
                    )}
                  </button>
                </div>
              )}

            </div>
          )}
        </div>
      </form>
    </div>
  );
};

export default ScheduleForm;
