// services/certificateGenerator.js
const { S3Client, PutObjectCommand, GetObjectCommand } = require("@aws-sdk/client-s3");
const crypto = require("crypto");

const AWS_REGION = process.env.AWS_REGION || "us-west-1";
const AWS_IMAGE_BUCKET = process.env.AWS_IMAGE_BUCKET || process.env.AWS_S3_BUCKET || "skillnaavres";

const s3 = new S3Client({
    region: AWS_REGION,
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
});

const getFrontendBaseUrl = () =>
    (
        process.env.FRONTEND_BASE_URL ||
        process.env.FRONTEND_URL ||
        process.env.WEBAPP_BASE_URL ||
        process.env.CLIENT_URL ||
        (process.env.NODE_ENV === "production"
            ? "https://www.edutechex.com"
            : "http://localhost:3000")
    ).replace(/\/+$/, "");

const getVerificationUrl = (certificateId) =>
    `${getFrontendBaseUrl()}/verify/${certificateId}`;

const buildCertificateEmailHtml = ({
    studentName,
    internshipTitle,
    companyName,
    pdfUrl,
    certificateId,
}) => {
    const verifyUrl = getVerificationUrl(certificateId);
    const safeTitle = internshipTitle || "Internship";
    const safeCompany = companyName || "Company";

    return `
      <div style="text-align: left; line-height: 1.6;">
        <h2 style="color: #4f46e5; margin-top: 0; font-size: 20px;">🎉 Congratulations, ${studentName || "Student"}!</h2>
        <p style="margin: 12px 0; color: #374151; font-size: 15px;">
          You have successfully completed your internship: <strong>${safeTitle}</strong> at <strong>${safeCompany}</strong>.
        </p>
        <p style="margin: 12px 0; color: #374151; font-size: 15px;">
          Your internship completion certificate has been officially issued and verified.
        </p>
        <div style="text-align: center; margin: 25px 0;">
          <a href="${pdfUrl}" target="_blank" style="background-color: #4f46e5; color: #ffffff; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-weight: 700; font-size: 15px; display: inline-block;">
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
};

/**
 * Generate a certificate PDF and upload to S3.
 */
async function generateAndUploadCertificate({
    studentName,
    internshipTitle,
    companyName,
    startDate,
    endDate,
    backgroundImageUrl = '',
    textColor = '#1f2937'
}) {
    const certificateId = crypto.randomUUID();
    const verificationUrl = getVerificationUrl(certificateId);
    
    // Format dates safely
    const formatDate = (dateInput) => {
        if (!dateInput) return "—";
        const d = new Date(dateInput);
        if (isNaN(d.getTime())) return "—";
        return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
    };
    
    const formattedStartDate = formatDate(startDate);
    const formattedEndDate = formatDate(endDate);
    const issuedAtStr = formatDate(new Date());

    let base64Image = "";
    if (backgroundImageUrl) {
        try {
            let buffer = null;
            let mimeType = "image/png";

            // If stored in S3, use GetObjectCommand directly for fast, reliable retrieval
            if (backgroundImageUrl.includes(AWS_IMAGE_BUCKET) || backgroundImageUrl.includes("s3.")) {
                try {
                    const parsedUrl = new URL(backgroundImageUrl);
                    const s3Key = decodeURIComponent(parsedUrl.pathname.replace(/^\//, ""));
                    const s3Res = await s3.send(new GetObjectCommand({
                        Bucket: AWS_IMAGE_BUCKET,
                        Key: s3Key,
                    }));
                    const bytes = await s3Res.Body.transformToByteArray();
                    buffer = Buffer.from(bytes);
                    mimeType = s3Res.ContentType || (s3Key.endsWith(".jpg") || s3Key.endsWith(".jpeg") ? "image/jpeg" : "image/png");
                } catch (s3Err) {
                    console.warn("Direct S3 getObject failed, falling back to fetch:", s3Err.message);
                }
            }

            if (!buffer) {
                const response = await globalThis.fetch(backgroundImageUrl, { signal: AbortSignal.timeout(8000) });
                if (response.ok) {
                    const arrayBuffer = await response.arrayBuffer();
                    buffer = Buffer.from(arrayBuffer);
                    mimeType = response.headers.get("content-type") || "image/png";
                } else {
                    console.warn("Failed to fetch certificate background image:", backgroundImageUrl);
                }
            }

            if (buffer) {
                base64Image = `data:${mimeType};base64,${buffer.toString("base64")}`;
            }
        } catch (err) {
            console.error("Error fetching background image for certificate:", err);
        }
    }

    const hasCustomBackground = Boolean(base64Image);

    // Build the HTML strictly matching the frontend CertificateTemplate.js styling
    const htmlContent = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Certificate</title>
        <!-- Load fonts non-blocking so offline/slow CDN never stalls PDF rendering -->
        <link href="https://fonts.googleapis.com/css2?family=Great+Vibes&family=Playfair+Display:ital,wght@0,500;0,700;1,500&family=Poppins:wght@300;400;500;600;700&display=swap" rel="stylesheet" media="print" onload="this.media='all'">
        <style>
            body {
                margin: 0;
                padding: 0;
                box-sizing: border-box;
                font-family: 'Poppins', sans-serif;
            }
            #certificate-content {
                width: 1120px;
                height: 792px;
                position: relative;
                overflow: hidden;
                border: ${hasCustomBackground ? 'none' : '10px solid #4f46e5'};
                border-radius: 12px;
                background-color: #fff;
            }
            .background-img {
                position: absolute;
                inset: 0;
                width: 100%;
                height: 100%;
                object-fit: fill;
                z-index: 1;
            }
            .content-layer {
                position: absolute;
                inset: 0;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                text-align: center;
                padding: ${hasCustomBackground ? '90px 100px' : '60px 80px'};
                color: ${textColor};
                text-shadow: ${hasCustomBackground ? '0 1px 3px rgba(255,255,255,0.9), 0 2px 10px rgba(255,255,255,0.7)' : 'none'};
                z-index: 2;
            }
            h1 {
                font-family: 'Playfair Display', serif;
                font-size: 3.2rem;
                font-weight: 700;
                letter-spacing: 2px;
                text-transform: uppercase;
                margin: 0 0 15px 0;
                color: ${textColor};
            }
            .certify-text {
                font-family: 'Great Vibes', cursive;
                font-size: 2.2rem;
                margin: 0 0 35px 0;
                color: ${textColor};
                opacity: 0.9;
            }
            h2 {
                font-family: 'Playfair Display', serif;
                font-size: 3rem;
                font-style: italic;
                font-weight: 700;
                margin: 0 0 45px 0;
                color: ${textColor};
                border-bottom: 2px solid ${textColor};
                padding-bottom: 5px;
                display: inline-block;
                min-width: 400px;
            }
            .completed-text {
                font-family: 'Poppins', sans-serif;
                font-size: 1.4rem;
                font-weight: 600;
                margin: 0;
                text-transform: uppercase;
                letter-spacing: 3px;
                color: ${textColor};
            }
            .details-text {
                font-family: 'Poppins', sans-serif;
                font-size: 1.25rem;
                margin: 15px 0 0 0;
                font-weight: 400;
                color: ${textColor};
                opacity: 0.9;
            }
            .dates-text {
                font-family: 'Poppins', sans-serif;
                font-size: 1.1rem;
                margin: 15px 0 0 0;
                font-weight: 500;
                color: ${textColor};
                opacity: 0.8;
            }
            .verification-box {
                position: absolute;
                bottom: 35px;
                left: 45px;
                text-align: left;
                font-size: 0.75rem;
                color: ${textColor};
                font-family: monospace;
                background: ${hasCustomBackground ? 'rgba(255,255,255,0.85)' : 'transparent'};
                padding: 12px;
                border-radius: 8px;
                box-shadow: ${hasCustomBackground ? '0 2px 8px rgba(0,0,0,0.05)' : 'none'};
                line-height: 1.6;
            }
        </style>
    </head>
    <body>
        <div id="certificate-content">
            ${hasCustomBackground ? `<img src="${base64Image}" class="background-img" alt="" />` : ''}
            
            <div class="content-layer">
                <h1>Certificate of Internship</h1>
                <p class="certify-text">This is to proudly certify that</p>
                <h2>${studentName || "Student Name"}</h2>
                <p class="completed-text">Internship Completed</p>
                
                <p class="details-text">${internshipTitle} at ${companyName}</p>
                <p class="dates-text">${formattedStartDate} — ${formattedEndDate}</p>

                <div class="verification-box">
                    Certificate ID: ${certificateId}<br/>
                    Verify at: ${verificationUrl}<br/>
                    Issued: ${issuedAtStr}
                </div>
            </div>
        </div>
    </body>
    </html>
    `;

    const puppeteerModule = await import("puppeteer");
    const puppeteer = puppeteerModule.default || puppeteerModule;

    const browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
    });

    let page = null;
    try {
        page = await browser.newPage();
        page.setDefaultNavigationTimeout(60000);
        page.setDefaultTimeout(60000);

        let allowFontRequests = true;
        await page.setRequestInterception(true);
        page.on('request', (req) => {
            const url = req.url();
            if (url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('about:')) {
                return req.continue();
            }
            if (allowFontRequests && (url.includes('fonts.googleapis.com') || url.includes('fonts.gstatic.com'))) {
                return req.continue();
            }
            return req.abort();
        });

        await page.setViewport({ width: 1120, height: 792, deviceScaleFactor: 2 });
        await page.setContent(htmlContent, { waitUntil: 'domcontentloaded', timeout: 60000 });

        // Wait briefly for fonts if available without blocking PDF generation
        await page.evaluate(() => {
            return Promise.race([
                document.fonts ? document.fonts.ready : Promise.resolve(),
                new Promise(resolve => setTimeout(resolve, 2000))
            ]);
        }).catch(() => {});

        allowFontRequests = false;

        const pdfBuffer = await page.pdf({
            width: '1120px',
            height: '792px',
            printBackground: true,
            pageRanges: '1',
            timeout: 60000,
        });

        // Use a permitted S3 prefix (based on existing IAM policies)
        const s3Key = `offer-templates/custom-internship-certificates/issued-${certificateId}.pdf`;
        
        const uploadParams = {
            Bucket: AWS_IMAGE_BUCKET,
            Key: s3Key,
            Body: pdfBuffer,
            ContentType: "application/pdf",
        };

        await s3.send(new PutObjectCommand(uploadParams));

        const pdfUrl = `https://${AWS_IMAGE_BUCKET}.s3.${AWS_REGION}.amazonaws.com/${s3Key}`;

        return {
            certificateId,
            pdfUrl,
            s3Key,
            verificationUrl,
        };
    } finally {
        if (page) {
            await page.close().catch(() => {});
        }
        await browser.close().catch(() => {});
    }
}

module.exports = {
    generateAndUploadCertificate,
    getFrontendBaseUrl,
    getVerificationUrl,
    buildCertificateEmailHtml,
};
