import React, { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import {
  Download,
  ExternalLink,
  Eye,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  Loader2,
  Paperclip,
  Trash2,
  UploadCloud,
  X,
  AlertCircle,
} from "lucide-react";
import axios from "../../api/axiosInstance";
import ThreeDViewport from "./ThreeDViewport";
import { getStudentToken, isAssignmentPastDue } from "./activitySync";

const ACCEPTED_DOCUMENT_EXTENSIONS =
  ".pdf,.doc,.docx,.txt,.md,.csv,.xlsx,.xls,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.gif,.json,.ipynb,.py,.zip,.stl,.step,.stp,.iges,.igs,.fcstd,.scad";

const BLOCKED_EXTENSIONS = new Set([
  "exe",
  "bat",
  "cmd",
  "com",
  "msi",
  "vbs",
  "ps1",
  "scr",
  "pif",
  "sh",
  "html",
  "htm",
  "svg",
]);

const MAX_DOC_BYTES = 25 * 1024 * 1024; // 25 MB

const PDF_EXTS = new Set(["pdf"]);
const IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "webp", "gif"]);
const TEXT_EXTS = new Set(["txt", "md", "csv", "json", "ipynb", "py", "scad"]);
const CAD_3D_EXTS = new Set(["stl", "step", "stp", "iges", "igs"]);

export const getFileExt = (name = "", url = "") => {
  const source = String(name || url || "").split("?")[0];
  const parts = source.split(".");
  return parts.length > 1 ? parts.pop().toLowerCase() : "";
};

export const formatFileSize = (bytes = 0) => {
  const n = Number(bytes) || 0;
  if (!n) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
};

const readStoredAuthToken = (key) => {
  const raw = localStorage.getItem(key) || sessionStorage.getItem(key);
  if (!raw) return "";
  try {
    const parsed = JSON.parse(raw);
    return parsed?.token || raw;
  } catch {
    return raw;
  }
};

export const getWorkspaceAuthToken = (role = "student") => {
  if (role === "school-admin") {
    return readStoredAuthToken("schoolAdminToken") || readStoredAuthToken("adminToken");
  }
  if (role === "admin") {
    return readStoredAuthToken("adminToken") || readStoredAuthToken("partnerToken");
  }
  if (role === "partner") {
    return readStoredAuthToken("partnerToken") || readStoredAuthToken("token");
  }
  return getStudentToken();
};

export const collectSubmissionFiles = (submission, activeVersion = null) => {
  const seen = new Set();
  const list = [];

  const pushEntry = (entry) => {
    if (!entry || !entry.fileUrl) return;
    const cleanUrl = String(entry.fileUrl).split("?")[0];
    if (seen.has(cleanUrl)) return;
    seen.add(cleanUrl);
    const fileName =
      entry.fileName ||
      decodeURIComponent(cleanUrl.split("/").pop() || "document");
    list.push({
      _id: entry._id || cleanUrl,
      rawId: entry._id || "",
      fileName,
      fileUrl: entry.fileUrl,
      fileFormat: entry.fileFormat || getFileExt(fileName, entry.fileUrl),
      mimeType: entry.mimeType || "",
      fileSize: Number(entry.fileSize) || 0,
      uploadedAt: entry.uploadedAt || null,
    });
  };

  if (activeVersion) {
    (Array.isArray(activeVersion.documents) ? activeVersion.documents : []).forEach(pushEntry);
    if (activeVersion.nativeUrl) {
      pushEntry({ fileName: activeVersion.nativeUrl.split("/").pop(), fileUrl: activeVersion.nativeUrl });
    }
    if (activeVersion.stlUrl) {
      pushEntry({ fileName: activeVersion.stlUrl.split("/").pop(), fileUrl: activeVersion.stlUrl });
    }
    if (activeVersion.stepUrl) {
      pushEntry({ fileName: activeVersion.stepUrl.split("/").pop(), fileUrl: activeVersion.stepUrl });
    }
  }

  if (submission) {
    (Array.isArray(submission.documents) ? submission.documents : []).forEach(pushEntry);
    (Array.isArray(submission.currentFiles) ? submission.currentFiles : []).forEach(pushEntry);
    if (submission.nativeUrl) {
      pushEntry({ fileName: submission.nativeUrl.split("/").pop(), fileUrl: submission.nativeUrl });
    }
    if (submission.stlUrl) {
      pushEntry({ fileName: submission.stlUrl.split("/").pop(), fileUrl: submission.stlUrl });
    }
    if (submission.stepUrl) {
      pushEntry({ fileName: submission.stepUrl.split("/").pop(), fileUrl: submission.stepUrl });
    }
  }

  return list;
};

async function extractBlobErrorMessage(err, fallback = "Unable to open document.") {
  const data = err?.response?.data;
  if (data instanceof Blob) {
    try {
      const text = await data.text();
      const parsed = JSON.parse(text);
      if (parsed?.message) return parsed.message;
    } catch {}
  }
  return err?.response?.data?.message || err?.message || fallback;
}

export async function fetchWorkspaceFileBlob({
  assignmentId,
  file,
  isStarter = false,
  submissionId = "",
  role = "student",
  download = false,
}) {
  if (!assignmentId || !file?.fileUrl) {
    throw new Error("Missing task or file reference.");
  }

  const token = getWorkspaceAuthToken(role);
  if (!token) {
    throw new Error("Session expired. Please sign in again to access this document.");
  }

  const params = {
    url: file.fileUrl,
  };
  if (isStarter && file._id) params.starterId = file._id;
  if (!isStarter && file.rawId) params.docId = file.rawId;
  if (!isStarter && submissionId && !String(submissionId).startsWith("pending-")) {
    params.submissionId = submissionId;
  }
  if (download) params.download = "1";

  try {
    const res = await axios.get(`/api/daily-work/assignments/${assignmentId}/files/access`, {
      params,
      headers: { Authorization: `Bearer ${token}` },
      responseType: "blob",
    });

    const contentType = res.headers?.["content-type"] || file.mimeType || "application/octet-stream";
    const blob =
      res.data instanceof Blob
        ? new Blob([res.data], { type: contentType })
        : new Blob([res.data], { type: contentType });
    return {
      blob,
      blobUrl: URL.createObjectURL(blob),
      contentType,
    };
  } catch (err) {
    const msg = await extractBlobErrorMessage(err, "Unable to access this document.");
    throw new Error(msg);
  }
}

const renderFileTypeIcon = (ext = "") => {
  if (PDF_EXTS.has(ext)) return <FileText className="h-4 w-4 text-rose-600" />;
  if (IMAGE_EXTS.has(ext)) return <FileImage className="h-4 w-4 text-sky-600" />;
  if (["csv", "xls", "xlsx"].includes(ext)) {
    return <FileSpreadsheet className="h-4 w-4 text-emerald-600" />;
  }
  if (["json", "ipynb", "py", "md", "scad", "stl", "step", "stp", "iges", "igs"].includes(ext)) {
    return <FileCode2 className="h-4 w-4 text-indigo-600" />;
  }
  return <FileText className="h-4 w-4 text-slate-600" />;
};

export const WorkspaceFilePreviewModal = ({
  previewItem,
  assignmentId,
  submissionId = "",
  role = "student",
  onClose,
}) => {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [blobUrl, setBlobUrl] = useState("");
  const [textContent, setTextContent] = useState("");
  const [downloading, setDownloading] = useState(false);
  const activeUrlRef = useRef("");

  const ext = useMemo(
    () => (previewItem ? getFileExt(previewItem.file?.fileName, previewItem.file?.fileUrl) : ""),
    [previewItem]
  );

  const loadPreview = async () => {
    if (!previewItem?.file || !assignmentId) return;
    setLoading(true);
    setErrorMsg("");
    setTextContent("");
    if (activeUrlRef.current) {
      URL.revokeObjectURL(activeUrlRef.current);
      activeUrlRef.current = "";
      setBlobUrl("");
    }

    try {
      const result = await fetchWorkspaceFileBlob({
        assignmentId,
        file: previewItem.file,
        isStarter: Boolean(previewItem.isStarter),
        submissionId,
        role,
        download: false,
      });
      activeUrlRef.current = result.blobUrl;
      setBlobUrl(result.blobUrl);

      if (TEXT_EXTS.has(ext)) {
        const rawText = await result.blob.text();
        if (ext === "ipynb") {
          try {
            const nb = JSON.parse(rawText);
            if (Array.isArray(nb.cells)) {
              const formatted = nb.cells
                .map((c, idx) => {
                  const src = Array.isArray(c.source) ? c.source.join("") : String(c.source || "");
                  return `# [${c.cell_type || "cell"} ${idx + 1}]\n${src}`;
                })
                .join("\n\n---\n\n");
              setTextContent(formatted);
            } else {
              setTextContent(JSON.stringify(nb, null, 2));
            }
          } catch {
            setTextContent(rawText);
          }
        } else if (ext === "json") {
          try {
            setTextContent(JSON.stringify(JSON.parse(rawText), null, 2));
          } catch {
            setTextContent(rawText);
          }
        } else {
          setTextContent(rawText);
        }
      }
    } catch (err) {
      setErrorMsg(err?.message || "Failed to load document preview.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPreview();
    return () => {
      if (activeUrlRef.current) {
        URL.revokeObjectURL(activeUrlRef.current);
        activeUrlRef.current = "";
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewItem, assignmentId, submissionId, role]);

  if (!previewItem) return null;

  const fileName = previewItem.file?.fileName || "Document";

  const handleDownloadClick = async () => {
    try {
      setDownloading(true);
      const res = await fetchWorkspaceFileBlob({
        assignmentId,
        file: previewItem.file,
        isStarter: Boolean(previewItem.isStarter),
        submissionId,
        role,
        download: true,
      });
      const a = document.createElement("a");
      a.href = res.blobUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(res.blobUrl), 5000);
    } catch (err) {
      toast.error(err?.message || "Download failed");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {renderFileTypeIcon(ext)}
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 truncate">{fileName}</h3>
              <p className="text-[11px] text-slate-500">
                {ext ? ext.toUpperCase() : "FILE"}
                {previewItem.file?.fileSize ? ` · ${formatFileSize(previewItem.file.fileSize)}` : ""}
                {previewItem.isStarter ? " · Task Reference File" : " · Student Submission Document"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {blobUrl && (
              <a
                href={blobUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Open</span>
              </a>
            )}
            <button
              type="button"
              onClick={handleDownloadClick}
              disabled={downloading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 transition cursor-pointer"
            >
              {downloading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              <span>{downloading ? "Downloading..." : "Download"}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              aria-label="Close preview"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-slate-100/70 p-4">
          {loading ? (
            <div className="flex h-72 flex-col items-center justify-center gap-2 text-slate-600">
              <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
              <p className="text-xs font-medium">Loading document securely...</p>
            </div>
          ) : errorMsg ? (
            <div className="flex h-72 flex-col items-center justify-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-6 text-center">
              <AlertCircle className="h-8 w-8 text-rose-500" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-rose-900">Could not load document</p>
                <p className="text-xs text-rose-700 max-w-md">{errorMsg}</p>
              </div>
              <button
                type="button"
                onClick={loadPreview}
                className="rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 transition cursor-pointer"
              >
                Try Again
              </button>
            </div>
          ) : !blobUrl ? null : PDF_EXTS.has(ext) ? (
            <iframe
              title={fileName}
              src={blobUrl}
              className="h-[68vh] w-full rounded-xl border border-slate-200 bg-white"
            />
          ) : IMAGE_EXTS.has(ext) ? (
            <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white p-3">
              <img
                src={blobUrl}
                alt={fileName}
                className="max-h-[68vh] max-w-full rounded-lg object-contain"
              />
            </div>
          ) : TEXT_EXTS.has(ext) ? (
            <pre className="max-h-[68vh] overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100 whitespace-pre-wrap">
              {textContent || "(Empty file)"}
            </pre>
          ) : CAD_3D_EXTS.has(ext) ? (
            <ThreeDViewport fileUrl={blobUrl} fileName={fileName} className="h-[460px]" />
          ) : (
            <div className="flex h-64 flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white p-6 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                <FileText className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-slate-900">{fileName}</h4>
                <p className="text-xs text-slate-500 max-w-md">
                  Inline browser preview is not supported for .{ext || "binary"} files. Use Download to open it on your device.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadClick}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download {fileName}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default function TaskDocumentsSection({
  assignment,
  submission,
  activeVersion = null,
  role = "student", // "student" | "partner" | "school-admin" | "admin"
  onSubmissionUpdated,
}) {
  const fileInputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [actionBusyKey, setActionBusyKey] = useState("");
  const [previewItem, setPreviewItem] = useState(null);
  const [uploadError, setUploadError] = useState("");

  const starterFiles = useMemo(
    () => (Array.isArray(assignment?.starterFiles) ? assignment.starterFiles : []),
    [assignment?.starterFiles]
  );

  const studentFiles = useMemo(
    () => collectSubmissionFiles(submission, activeVersion),
    [submission, activeVersion]
  );

  const isStudent = role === "student";
  const pastDue = isAssignmentPastDue(assignment);
  const isGraded = submission?.status === "graded";
  const canUpload = Boolean(isStudent && assignment?._id && !pastDue && !isGraded);

  const handleUploadFiles = async (fileList) => {
    const selected = Array.from(fileList || []);
    if (!selected.length || !assignment?._id) return;

    setUploadError("");
    for (const f of selected) {
      const ext = getFileExt(f.name);
      if (!ext || BLOCKED_EXTENSIONS.has(ext)) {
        const msg = `File "${f.name}" is not allowed for security reasons.`;
        setUploadError(msg);
        toast.error(msg);
        return;
      }
      if (f.size === 0) {
        const msg = `File "${f.name}" is empty.`;
        setUploadError(msg);
        toast.error(msg);
        return;
      }
      if (f.size > MAX_DOC_BYTES) {
        const msg = `File "${f.name}" exceeds the 25 MB limit.`;
        setUploadError(msg);
        toast.error(msg);
        return;
      }
    }

    const token = getWorkspaceAuthToken("student");
    if (!token) {
      toast.error("Please sign in to upload task documents.");
      return;
    }

    try {
      setUploading(true);
      const fd = new FormData();
      selected.forEach((f) => fd.append("documents", f));

      const res = await axios.post(`/api/daily-work/submissions/${assignment._id}/documents`, fd, {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "multipart/form-data",
        },
      });

      if (res.data?.submission) {
        onSubmissionUpdated?.(res.data.submission);
      }
      toast.success(
        selected.length === 1
          ? `Uploaded "${selected[0].name}"`
          : `Uploaded ${selected.length} documents`
      );
    } catch (err) {
      const msg = err?.response?.data?.message || "Failed to upload document.";
      setUploadError(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDeleteDoc = async (doc) => {
    if (!assignment?._id || !doc || deletingId) return;
    const token = getWorkspaceAuthToken("student");
    if (!token) {
      toast.error("Please sign in to modify documents.");
      return;
    }
    const targetId = doc.rawId || doc.fileUrl;
    try {
      setDeletingId(doc._id);
      const res = await axios.delete(
        `/api/daily-work/submissions/${assignment._id}/documents/${encodeURIComponent(targetId)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.data?.submission) {
        onSubmissionUpdated?.(res.data.submission);
      }
      toast.success(`Removed "${doc.fileName}"`);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to remove document");
    } finally {
      setDeletingId("");
    }
  };

  const handleOpenOrDownload = async (file, isStarter, download = false) => {
    if (!assignment?._id) return;
    const busyKey = `${download ? "dl" : "open"}-${file._id || file.fileUrl}`;
    try {
      setActionBusyKey(busyKey);
      const res = await fetchWorkspaceFileBlob({
        assignmentId: assignment._id,
        file,
        isStarter,
        submissionId: submission?._id || "",
        role,
        download,
      });

      if (download) {
        const a = document.createElement("a");
        a.href = res.blobUrl;
        a.download = file.fileName || "document";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(res.blobUrl), 5000);
      } else {
        const win = window.open(res.blobUrl, "_blank", "noopener,noreferrer");
        if (!win) {
          // Fallback to built-in modal preview if popup blocker blocks new tab
          URL.revokeObjectURL(res.blobUrl);
          setPreviewItem({ file, isStarter });
        } else {
          setTimeout(() => URL.revokeObjectURL(res.blobUrl), 60000);
        }
      }
    } catch (err) {
      toast.error(err?.message || "Unable to open document.");
    } finally {
      setActionBusyKey("");
    }
  };

  if (!assignment?._id) return null;

  const renderDocRow = (file, isStarter) => {
    const ext = getFileExt(file.fileName, file.fileUrl);
    const openBusy = actionBusyKey === `open-${file._id || file.fileUrl}`;
    const dlBusy = actionBusyKey === `dl-${file._id || file.fileUrl}`;
    const canDelete = !isStarter && isStudent && !isGraded && !pastDue && file.rawId;

    return (
      <div
        key={file._id || file.fileUrl}
        className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-2xs hover:border-indigo-200 transition"
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 border border-slate-200/80">
            {renderFileTypeIcon(ext)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-slate-900 truncate" title={file.fileName}>
              {file.fileName}
            </p>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 mt-0.5">
              <span className="rounded bg-slate-100 px-1.5 py-0.2 font-semibold uppercase text-slate-600 text-[10px]">
                {ext || "FILE"}
              </span>
              {file.fileSize ? <span>{formatFileSize(file.fileSize)}</span> : null}
              {file.uploadedAt ? (
                <span>{new Date(file.uploadedAt).toLocaleString()}</span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setPreviewItem({ file, isStarter })}
            className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 transition cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Preview</span>
          </button>
          <button
            type="button"
            disabled={openBusy}
            onClick={() => handleOpenOrDownload(file, isStarter, false)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition cursor-pointer"
          >
            {openBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ExternalLink className="h-3.5 w-3.5" />}
            <span>Open</span>
          </button>
          <button
            type="button"
            disabled={dlBusy}
            onClick={() => handleOpenOrDownload(file, isStarter, true)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-60 transition cursor-pointer"
          >
            {dlBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            <span>Download</span>
          </button>
          {canDelete && (
            <button
              type="button"
              disabled={deletingId === file._id}
              onClick={() => handleDeleteDoc(file)}
              className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50/70 p-1.5 text-rose-600 hover:bg-rose-100 disabled:opacity-50 transition cursor-pointer"
              title="Remove uploaded document"
            >
              {deletingId === file._id ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5 space-y-4 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
            <Paperclip className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              {isStudent ? "Task Documents & Attachments" : "Uploaded Student Documents & Task Files"}
            </h3>
            <p className="text-[11px] text-slate-500">
              {isStudent
                ? "Upload PDF, Word, Excel, PowerPoint, CSV, Images, Code, or CAD deliverables and preview or download anytime."
                : "View, preview, and download all documents uploaded by the student along with task reference files."}
            </p>
          </div>
        </div>
        <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
          {studentFiles.length} {studentFiles.length === 1 ? "Document" : "Documents"}
        </span>
      </div>

      {/* Reference / Starter Files */}
      {starterFiles.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Task Reference Files ({starterFiles.length})
          </div>
          <div className="space-y-2">
            {starterFiles.map((sf) => renderDocRow(sf, true))}
          </div>
        </div>
      )}

      {/* Student Upload Dropzone */}
      {isStudent && (
        <div className="space-y-2">
          <div
            onDragOver={(e) => {
              if (!canUpload) return;
              e.preventDefault();
            }}
            onDrop={(e) => {
              if (!canUpload) return;
              e.preventDefault();
              handleUploadFiles(e.dataTransfer?.files);
            }}
            className={`rounded-xl border-2 border-dashed p-4 text-center transition ${
              canUpload
                ? "border-indigo-300 bg-white hover:border-indigo-500 hover:bg-indigo-50/30"
                : "border-slate-200 bg-slate-100/80 opacity-75"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={ACCEPTED_DOCUMENT_EXTENSIONS}
              disabled={!canUpload || uploading}
              onChange={(e) => handleUploadFiles(e.target.files)}
              className="hidden"
              id={`task-doc-upload-${assignment._id}`}
            />
            <label
              htmlFor={canUpload && !uploading ? `task-doc-upload-${assignment._id}` : undefined}
              className={`flex flex-col items-center gap-1.5 ${
                canUpload && !uploading ? "cursor-pointer" : "cursor-not-allowed"
              }`}
            >
              {uploading ? (
                <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
              ) : (
                <UploadCloud className="h-6 w-6 text-indigo-600" />
              )}
              <span className="text-xs font-bold text-slate-800">
                {uploading
                  ? "Uploading document..."
                  : isGraded
                    ? "Task is graded — uploads are locked"
                    : pastDue
                      ? "Submission deadline has passed"
                      : "Click to upload or drag & drop task documents"}
              </span>
              <span className="text-[11px] text-slate-500">
                Supports PDF, DOCX, XLSX, PPTX, TXT, MD, CSV, Images, IPYNB, ZIP, STL/STEP (up to 25 MB each)
              </span>
            </label>
          </div>
          {uploadError && (
            <div className="flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{uploadError}</span>
            </div>
          )}
        </div>
      )}

      {/* Student Submitted / Uploaded Documents List */}
      <div className="space-y-2">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          {isStudent ? "Your Uploaded Documents" : "Student Uploaded Documents"} ({studentFiles.length})
        </div>
        {studentFiles.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-white px-4 py-5 text-center text-xs text-slate-500">
            {isStudent
              ? "No documents uploaded yet. Upload your PDF, report, or project file above."
              : "Student has not uploaded any documents for this task yet."}
          </div>
        ) : (
          <div className="space-y-2">{studentFiles.map((df) => renderDocRow(df, false))}</div>
        )}
      </div>

      <WorkspaceFilePreviewModal
        previewItem={previewItem}
        assignmentId={assignment._id}
        submissionId={submission?._id || ""}
        role={role}
        onClose={() => setPreviewItem(null)}
      />
    </div>
  );
}
