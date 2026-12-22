import React, { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Clock,
  Play,
  Activity,
  Copy,
  Check,
  Columns,
  Rows,
  Terminal,
  Code2,
  CheckCircle2,
  Sparkles,
  ExternalLink,
  Globe,
  FileText,
} from "lucide-react";
import axios from "../../api/axiosInstance";
import ThreeDViewport from "./ThreeDViewport";
import TaskDocumentsSection, { fetchWorkspaceFileBlob } from "./TaskDocumentsSection";
import { evaluateFeatureTree, evaluateJscadScript } from "./threeDGeometryEngine";
import { formatDurationSeconds, getLatestSnapshotNote } from "./activitySync";
import { getToolMeta } from "./toolCatalog";

const CAD_TOOL_TYPES = new Set([
  "builtin-cad",
  "jscad-studio",
  "freecad-wasm",
  "openscad-wasm",
  "solvespace-web",
  "freecad-container",
]);

const WhiteboardPreviewCanvas = ({ elements = [] }) => {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (const el of elements) {
      ctx.strokeStyle = el.color || "#1d4ed8";
      ctx.fillStyle = el.color || "#1d4ed8";
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";
      if (el.type === "pen" && Array.isArray(el.points) && el.points.length > 1) {
        ctx.beginPath();
        ctx.moveTo(el.points[0].x, el.points[0].y);
        for (let i = 1; i < el.points.length; i += 1) {
          ctx.lineTo(el.points[i].x, el.points[i].y);
        }
        ctx.stroke();
      } else if (el.type === "rect") {
        ctx.strokeRect(el.x, el.y, el.w, el.h);
      } else if (el.type === "circle") {
        ctx.beginPath();
        ctx.arc(el.x, el.y, Math.hypot(el.w || 0, el.h || 0), 0, Math.PI * 2);
        ctx.stroke();
      } else if (el.type === "line" || el.type === "arrow") {
        ctx.beginPath();
        ctx.moveTo(el.x, el.y);
        ctx.lineTo(el.x + (el.w || 0), el.y + (el.h || 0));
        ctx.stroke();
      } else if (el.type === "text" && el.text) {
        ctx.font = "600 15px Poppins, sans-serif";
        ctx.fillText(el.text, el.x, el.y);
      }
    }
  }, [elements]);

  return (
    <canvas
      ref={ref}
      width={1100}
      height={520}
      className="w-full h-[300px] rounded-xl border border-slate-200 bg-white object-contain"
    />
  );
};

const StudentWorkInspector = ({
  assignment,
  submission,
  activeVersion,
  inspectUrl,
  inspectName,
  inspectCode,
  inspectOutput,
  role = "partner",
  rubricHeaderCell,
  isRubricOpen = false,
  rubricPanel,
}) => {
  const [viewMode, setViewMode] = useState("stacked"); // "stacked" (default - full width) or "split" (side-by-side)
  const [copied, setCopied] = useState(false);
  const [resolvedCadBlobUrl, setResolvedCadBlobUrl] = useState("");

  const handleCopyCode = () => {
    if (!inspectCode) return;
    navigator.clipboard.writeText(inspectCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const toolType = assignment?.toolType || assignment?.workspaceMode || "builtin-cad";
  const toolMeta = getToolMeta(toolType);
  const isCadTool = CAD_TOOL_TYPES.has(toolType);
  const isIframeExternalTool =
    !isCadTool &&
    (toolMeta?.mode === "iframe" ||
      toolType === "custom-oss-tool" ||
      assignment?.workspaceMode === "iframe");
  const externalToolUrl = assignment?.externalToolUrl || toolMeta?.embedUrl || "";
  const sceneJson = activeVersion?.sceneJson || submission?.sceneJson || null;
  const liveData = submission?.liveData || null;
  const latestSnapshotNote =
    (typeof activeVersion?.note === "string" && activeVersion.note.trim()) ||
    getLatestSnapshotNote(submission);
  const partnerStudentNote =
    submission?.studentNotes || liveData?.studentNotes || activeVersion?.notes || "";
  const latestVersionNumber =
    activeVersion?.versionNumber ||
    (Array.isArray(submission?.versions) && submission.versions.length > 0
      ? submission.versions[submission.versions.length - 1]?.versionNumber || submission.versions.length
      : null);

  const [externalEmbedCheck, setExternalEmbedCheck] = useState({
    status: "idle", // "idle" | "checking" | "embeddable" | "blocked"
    hostname: "",
    reason: "",
  });

  useEffect(() => {
    if (!isIframeExternalTool || !externalToolUrl) {
      setExternalEmbedCheck({ status: "idle", hostname: "", reason: "" });
      return undefined;
    }
    let cancelled = false;
    let parsedHost = "";
    try {
      parsedHost = new URL(externalToolUrl).hostname;
    } catch {
      parsedHost = "";
    }
    setExternalEmbedCheck({ status: "checking", hostname: parsedHost, reason: "" });
    axios
      .get("/api/daily-work/check-embed", { params: { url: externalToolUrl } })
      .then((res) => {
        if (cancelled) return;
        const d = res.data || {};
        setExternalEmbedCheck({
          status: d.embeddable === false ? "blocked" : "embeddable",
          hostname: d.hostname || parsedHost,
          reason: d.reason || "",
        });
      })
      .catch(() => {
        if (!cancelled) {
          setExternalEmbedCheck({
            status: "embeddable",
            hostname: parsedHost,
            reason: "",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isIframeExternalTool, externalToolUrl]);

  // Resolve private S3 / backend CAD file via authenticated blob fetch so ThreeDViewport never hits 403
  useEffect(() => {
    if (!inspectUrl || !assignment?._id) {
      setResolvedCadBlobUrl("");
      return undefined;
    }
    let cancelled = false;
    let createdUrl = "";
    fetchWorkspaceFileBlob({
      assignmentId: assignment._id,
      file: { fileUrl: inspectUrl, fileName: inspectName || "model.stl" },
      isStarter: false,
      submissionId: submission?._id || "",
      role,
      download: false,
    })
      .then((res) => {
        if (cancelled) {
          URL.revokeObjectURL(res.blobUrl);
          return;
        }
        createdUrl = res.blobUrl;
        setResolvedCadBlobUrl(res.blobUrl);
      })
      .catch(() => {
        if (!cancelled) setResolvedCadBlobUrl("");
      });
    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [inspectUrl, inspectName, assignment?._id, submission?._id, role]);

  // Live 3D reconstruction ONLY for CAD tool types (never show default 3D CAD mesh for custom external tools)
  const liveGeometryObj = useMemo(() => {
    if (inspectUrl || !isCadTool) return null;
    if (toolType === "jscad-studio" && inspectCode) {
      try {
        return evaluateJscadScript(inspectCode);
      } catch {
        return null;
      }
    }
    if (sceneJson?.features?.length > 0) {
      try {
        return evaluateFeatureTree(sceneJson.features);
      } catch {
        return null;
      }
    }
    return null;
  }, [inspectUrl, isCadTool, toolType, inspectCode, sceneJson]);

  useEffect(() => {
    return () => {
      if (liveGeometryObj?.geometry) {
        liveGeometryObj.geometry.dispose();
      }
    };
  }, [liveGeometryObj]);

  const wbElements = useMemo(() => {
    if (toolType !== "whiteboard-lab") return [];
    if (Array.isArray(liveData?.elements)) return liveData.elements;
    try {
      const parsed = JSON.parse(inspectCode || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [toolType, liveData, inspectCode]);

  const renderUnifiedTopBar = () => (
    <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs min-h-[72px]">
      <div className="grid grid-cols-2 sm:grid-cols-3 2xl:flex 2xl:flex-row items-stretch gap-px bg-slate-100 h-full w-full">
        {/* Cell 1: Live Status */}
        <div className="bg-white p-3.5 flex flex-col justify-between gap-1.5 min-w-0 shrink-0 2xl:min-w-[125px]">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 leading-none">
            Live Status
          </span>
          <div className="flex items-center gap-1.5">
            {submission?.isOnlineNow ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Online
              </span>
            ) : submission?.status === "submitted" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700 border border-blue-200">
                <CheckCircle2 className="h-3 w-3" />
                Submitted
              </span>
            ) : submission?.status === "graded" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2 py-0.5 text-[11px] font-bold text-purple-700 border border-purple-200">
                🏅 Graded
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700 border border-amber-200">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                Draft Saved
              </span>
            )}
          </div>
        </div>

        {/* Cell 2: Active Lab Time */}
        <div className="bg-white p-3.5 flex flex-col justify-between gap-1.5 min-w-0 shrink-0 2xl:min-w-[125px]">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1 leading-none">
            <Clock className="h-3 w-3 text-slate-400" />
            Active Lab Time
          </span>
          <div className="text-sm font-extrabold text-slate-900 tracking-tight">
            {formatDurationSeconds(submission?.timeSpentSeconds || 0)}
          </div>
        </div>

        {/* Cell 3: Runs & Saves */}
        <div className="bg-white col-span-2 sm:col-span-1 p-3.5 flex flex-col justify-between gap-1.5 min-w-0 shrink-0 2xl:min-w-[130px]">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1 leading-none">
            <Play className="h-3 w-3 text-slate-400" />
            Runs &amp; Saves
          </span>
          <div className="text-xs font-bold text-slate-800">
            <span className="font-extrabold text-indigo-950">{submission?.runCount || 0}</span>{" "}
            <span className="text-slate-500 font-medium">runs</span> ·{" "}
            <span className="font-extrabold text-indigo-950">{submission?.versions?.length || 0}</span>{" "}
            <span className="text-slate-500 font-medium">saves</span>
          </div>
        </div>

        {/* Cell 4: Current Action */}
        <div className="bg-white col-span-2 sm:col-span-1 p-3.5 flex flex-col justify-between gap-1.5 flex-1 min-w-0 2xl:min-w-[145px]">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1 leading-none">
            <Activity className="h-3 w-3 text-slate-400 shrink-0" />
            Current Action
          </span>
          <div
            className="text-xs font-semibold text-slate-700 break-words"
            title={submission?.lastAction || "Workspace opened"}
          >
            {submission?.lastAction ? (
              <span className="inline-block rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-800 break-words max-w-full">
                {submission.lastAction}
              </span>
            ) : (
              <span className="text-slate-400">Workspace active</span>
            )}
          </div>
        </div>

        {/* Cell 5: Rubric Evaluation (In the exact SAME straight row on 2xl+, full-width bar on tablet/mobile) */}
        {rubricHeaderCell && (
          <div className="col-span-2 sm:col-span-3 2xl:col-span-1 p-3.5 flex items-center justify-between gap-3 shrink-0 min-w-0 2xl:min-w-[260px] bg-slate-50/90 hover:bg-slate-100/70 transition">
            {rubricHeaderCell}
          </div>
        )}
      </div>
    </div>
  );

  const renderWorkspaceBody = () => {
    if (!submission || submission.isNotStarted) {
      return (
        <div className="space-y-4">
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400 mb-3">
              <Clock className="h-6 w-6" />
            </div>
            <h4 className="text-sm font-bold text-slate-800">Student Has Not Started Yet</h4>
            <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
              Live code, terminal runs, 3D geometry, uploaded documents, and activity logs appear here automatically as soon as the student opens their workspace or uploads a file.
            </p>
          </div>
          {assignment?.starterFiles?.length > 0 && (
            <TaskDocumentsSection
              assignment={assignment}
              submission={null}
              activeVersion={null}
              role={role}
            />
          )}
        </div>
      );
    }

    return (
      <div className="space-y-4">

      {/* Tool-specific Live Preview */}
      {["web-sandbox", "html-css-js-studio"].includes(toolType) && inspectCode && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-800 bg-[#0d1117] p-4 shadow-md">
            <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
              <Code2 className="h-3.5 w-3.5 text-indigo-400" />
              Live HTML / CSS / JS Code
            </div>
            <pre className="sleek-dark-scroll max-h-80 overflow-auto font-mono text-xs text-slate-100 leading-relaxed whitespace-pre-wrap">
              {inspectCode}
            </pre>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] font-bold text-slate-700 flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
              Live Web Output Preview
            </div>
            <iframe
              title="Student Web Preview"
              sandbox="allow-scripts"
              srcDoc={inspectCode}
              className="h-80 w-full border-0 bg-white"
            />
          </div>
        </div>
      )}

      {[
        "cpp-compiler",
        "python-lab",
        "java-compiler",
        "go-rust-compiler",
        "typescript-compiler",
        "php-compiler",
        "ruby-compiler",
        "csharp-compiler",
        "bash-shell-lab",
      ].includes(toolType) && (
        <div className="space-y-3">
          {/* View Mode & Utility Control Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Live Code &amp; Execution Output
              </span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                {submission.codeLanguage ? submission.codeLanguage.toUpperCase() : "CODE"}
              </span>
            </div>

            {/* View layout toggle: Stacked vs Split */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setViewMode("stacked")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  viewMode === "stacked"
                    ? "bg-slate-900 text-white shadow-2xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
                title="Stacked layout (Full width code on top, terminal on bottom)"
              >
                <Rows className="h-3 w-3" />
                <span>Stacked (Wide)</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("split")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  viewMode === "split"
                    ? "bg-slate-900 text-white shadow-2xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
                title="Split layout (Code on left, terminal on right)"
              >
                <Columns className="h-3 w-3" />
                <span>Split (Side-by-Side)</span>
              </button>
            </div>
          </div>

          <div
            className={`grid gap-3 ${
              viewMode === "split" ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1"
            }`}
          >
            {/* Source Code Window with modern IDE header */}
            <div className="rounded-2xl border border-slate-800 bg-[#0d1117] shadow-md overflow-hidden flex flex-col">
              <div className="flex items-center justify-between px-4 py-2.5 bg-[#161b22] border-b border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#ff5f56]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#ffbd2e]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#27c93f]" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Code2 className="h-3.5 w-3.5 text-indigo-400" />
                    <span className="text-xs font-bold tracking-wider text-slate-200">
                      {submission.codeLanguage ? submission.codeLanguage.toUpperCase() : "SOURCE CODE"}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex items-center gap-1 rounded-md bg-slate-800/80 hover:bg-slate-700 px-2 py-0.5 text-[11px] font-medium text-slate-300 border border-slate-700 transition"
                    title="Copy student code to clipboard"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" />
                        <span className="text-emerald-400">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                    {submission.studentName || "Student"}
                  </span>
                </div>
              </div>

              {/* Code text area with smooth custom dark scrollbar */}
              <pre
                className={`sleek-dark-scroll p-4 overflow-auto font-mono text-[13px] text-slate-100 leading-relaxed whitespace-pre-wrap flex-1 ${
                  viewMode === "stacked" ? "min-h-[260px] max-h-[400px]" : "min-h-[320px] max-h-[460px]"
                }`}
              >
                {inspectCode || "(No code submitted yet)"}
              </pre>
            </div>

            {/* Console Output Window */}
            <div className="rounded-2xl border border-slate-800 bg-[#0a0d14] shadow-md overflow-hidden flex flex-col">
              <div className="flex items-center justify-between px-4 py-2.5 bg-[#131722] border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <Terminal className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-xs font-bold text-slate-200">Terminal / Output</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/70 border border-emerald-800/70 px-2 py-0.5 rounded">
                    Live Console
                  </span>
                </div>
              </div>

              {/* Terminal text area with smooth custom dark scrollbar */}
              <pre
                className={`sleek-dark-scroll p-4 overflow-auto font-mono text-xs text-emerald-300 leading-relaxed whitespace-pre-wrap flex-1 bg-black/40 ${
                  viewMode === "stacked" ? "min-h-[160px] max-h-[240px]" : "min-h-[320px] max-h-[460px]"
                }`}
              >
                {inspectOutput ? (
                  inspectOutput
                ) : (
                  <span className="text-slate-500 italic">
                    (No execution output yet - student has not clicked Run Code)
                  </span>
                )}
              </pre>
            </div>
          </div>
        </div>
      )}

      {toolType === "regex-json-lab" && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-700 bg-slate-950 p-3">
            <div className="mb-1 text-[11px] font-bold uppercase text-slate-400">Regex &amp; JSON State</div>
            <pre className="max-h-64 overflow-auto font-mono text-xs text-slate-100 whitespace-pre-wrap">
              {inspectCode || "(typing...)"}
            </pre>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="mb-1 text-[11px] font-bold uppercase text-slate-500">Validation Summary</div>
            <pre className="font-mono text-xs text-emerald-700 whitespace-pre-wrap">
              {inspectOutput || submission.workSummary || "(waiting for edits)"}
            </pre>
          </div>
        </div>
      )}

      {toolType === "sql-lab" && (
        <div className="space-y-3">
          <div className="rounded-xl border border-slate-700 bg-slate-950 p-3">
            <div className="mb-1 text-[11px] font-bold uppercase text-slate-400">Live SQL Script</div>
            <pre className="max-h-56 overflow-auto font-mono text-xs text-slate-100 whitespace-pre-wrap">
              {inspectCode || "(no SQL yet)"}
            </pre>
          </div>
          {Array.isArray(liveData?.results) && liveData.results.length > 0 && (
            <div className="rounded-xl border border-slate-200 overflow-x-auto">
              <div className="bg-slate-100 px-3 py-1.5 text-[11px] font-bold text-slate-700">
                Latest Query Output ({liveData.results[0].totalRows} row(s))
              </div>
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50">
                  <tr>
                    {liveData.results[0].columns?.map((c, idx) => (
                      <th key={`${c}-${idx}`} className="px-3 py-1.5 text-left font-semibold text-slate-700">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(liveData.results[0].values || []).slice(0, 12).map((row, rIdx) => (
                    <tr key={rIdx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-3 py-1 font-mono text-slate-700">
                          {cell === null ? "NULL" : String(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {toolType === "mermaid-studio" && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-700 bg-slate-950 p-3">
            <div className="mb-1 text-[11px] font-bold uppercase text-slate-400">Mermaid Code</div>
            <pre className="max-h-72 overflow-auto font-mono text-xs text-slate-100 whitespace-pre-wrap">
              {inspectCode}
            </pre>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 overflow-auto max-h-72">
            {liveData?.svgMarkup ? (
              <div dangerouslySetInnerHTML={{ __html: liveData.svgMarkup }} />
            ) : (
              <span className="text-xs text-slate-400">Diagram SVG appears as student edits.</span>
            )}
          </div>
        </div>
      )}

      {toolType === "whiteboard-lab" && (
        <div className="space-y-1">
          <div className="text-[11px] font-bold uppercase text-slate-500">
            Live Whiteboard Canvas ({wbElements.length} stroke/shape objects)
          </div>
          <WhiteboardPreviewCanvas elements={wbElements} />
        </div>
      )}

      {toolType === "diagram-studio" && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-800">Draw.io Synced XML Diagram</span>
            {inspectCode && (
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([inspectCode], { type: "application/xml" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `${submission.studentName || "student"}-diagram.drawio`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700"
              >
                Download .drawio
              </button>
            )}
          </div>
          <pre className="max-h-48 overflow-auto rounded bg-slate-900 p-3 font-mono text-[11px] text-slate-200">
            {inspectCode || "(No XML synced yet)"}
          </pre>
        </div>
      )}

      {toolType === "markdown-lab" && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 prose prose-sm max-w-none max-h-80 overflow-y-auto">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{inspectCode || ""}</ReactMarkdown>
        </div>
      )}

      {toolType === "data-lab" && (
        <div className="space-y-2">
          {Array.isArray(liveData?.numericStats) && liveData.numericStats.length > 0 && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs">
              {liveData.numericStats.map((st) => (
                <div key={st.column} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <div className="font-bold text-slate-800">{st.column}</div>
                  <div className="text-slate-600">
                    Avg: {st.avg} · Min: {st.min} · Max: {st.max}
                  </div>
                </div>
              ))}
            </div>
          )}
          <pre className="max-h-56 overflow-auto rounded-xl bg-slate-950 p-3 font-mono text-xs text-slate-100">
            {inspectCode || "(No CSV data yet)"}
          </pre>
        </div>
      )}

      {isIframeExternalTool && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-indigo-200/80 bg-white shadow-xs overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-indigo-50/80 via-white to-slate-50 px-4 py-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white">
                  <Globe className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">
                    {assignment?.title || toolMeta?.name || "Custom External Workspace"}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {toolMeta?.name || "Custom Open-Source Tool"}
                    {externalToolUrl ? ` · ${externalToolUrl}` : ""}
                  </div>
                </div>
              </div>

              {externalToolUrl && (
                <a
                  href={externalToolUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 transition shrink-0"
                >
                  <span>Open Tool in New Tab</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-12">
              {/* Left: Student Notes & Activity Details */}
              <div className="lg:col-span-5 space-y-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    <FileText className="h-3.5 w-3.5 text-indigo-600" />
                    Student Notes &amp; Progress
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-700 whitespace-pre-wrap min-h-[96px]">
                    {partnerStudentNote || "Student has not added submission notes yet."}
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-700">
                    <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      <span>Snapshot Note</span>
                      {latestVersionNumber && (
                        <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                          v{latestVersionNumber}
                        </span>
                      )}
                    </div>
                    <div className="whitespace-pre-wrap">
                      {latestSnapshotNote || "No snapshot note added yet."}
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span>
                      Summary:{" "}
                      <strong className="text-slate-700">
                        {submission.workSummary && !submission.workSummary.includes("Vol ")
                          ? submission.workSummary
                          : submission.lastAction || `Active in ${toolMeta?.shortLabel || "Custom Tool"}`}
                      </strong>
                    </span>
                    {submission.lastHeartbeatAt && (
                      <span>
                        Updated {new Date(submission.lastHeartbeatAt).toLocaleTimeString()}
                      </span>
                    )}
                  </div>
                </div>

                {assignment?.instructions && (
                  <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-3 text-xs text-slate-700">
                    <span className="font-semibold text-blue-900">Task Instructions: </span>
                    {assignment.instructions}
                  </div>
                )}
              </div>

              {/* Right: Live External Tool Embed or Compatible Launcher */}
              <div className="lg:col-span-7">
                {!externalToolUrl ? (
                  <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500">
                    No external tool URL was configured for this assignment.
                  </div>
                ) : externalEmbedCheck.status === "checking" ? (
                  <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-6 text-center">
                    <div className="h-6 w-6 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
                    <p className="mt-2 text-xs font-medium text-slate-600">
                      Checking live embed compatibility...
                    </p>
                  </div>
                ) : externalEmbedCheck.status === "blocked" ? (
                  <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-indigo-100 bg-gradient-to-br from-slate-50 to-indigo-50/60 p-6 text-center">
                    <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800">
                      External Frame Restriction
                    </span>
                    <h4 className="mt-2 text-sm font-bold text-slate-900">
                      {externalEmbedCheck.hostname || "External site"} restricts inline preview
                    </h4>
                    <p className="mt-1 max-w-md text-xs text-slate-600">
                      {externalEmbedCheck.reason ||
                        "This external tool blocks iframe embedding. Open it directly in a browser tab to inspect or test."}
                    </p>
                    <a
                      href={externalToolUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition"
                    >
                      <span>Open {toolMeta?.shortLabel || "Custom Tool"} in New Tab</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                ) : (
                  <iframe
                    title={toolMeta?.name || "Custom Tool Monitor Preview"}
                    src={externalToolUrl}
                    className="h-72 w-full rounded-xl border border-slate-200 bg-white"
                    allow="clipboard-read; clipboard-write; fullscreen"
                    allowFullScreen
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {isCadTool && (resolvedCadBlobUrl || liveGeometryObj?.geometry) && (
        <ThreeDViewport
          fileUrl={resolvedCadBlobUrl || undefined}
          fileName={inspectName}
          geometry={!resolvedCadBlobUrl ? liveGeometryObj?.geometry : undefined}
          metrics={!resolvedCadBlobUrl ? liveGeometryObj?.metrics : submission.geometryMetrics}
          className="h-[340px]"
        />
      )}

      {/* Uploaded Student Documents & Task Reference Files (Always visible to Partner/Instructor) */}
      <TaskDocumentsSection
        assignment={assignment}
        submission={submission}
        activeVersion={activeVersion}
        role={role}
      />

      {!isIframeExternalTool && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <FileText className="h-3.5 w-3.5 text-indigo-600" />
                Snapshot Note
              </span>
              {latestVersionNumber && (
                <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 border border-indigo-100">
                  v{latestVersionNumber} · {submission?.versions?.length || 1} saved
                </span>
              )}
            </div>
            <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
              {latestSnapshotNote || (
                <span className="italic text-slate-400">No snapshot note added yet.</span>
              )}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
              <FileText className="h-3.5 w-3.5 text-emerald-600" />
              Notes for Partner / Instructor
            </div>
            <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
              {partnerStudentNote || (
                <span className="italic text-slate-400">No partner/instructor note added yet.</span>
              )}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

  return (
    <div className="space-y-4">
      {/* Sleek Dark Scrollbar Inline CSS */}
      <style>{`
        .sleek-dark-scroll::-webkit-scrollbar {
          width: 7px;
          height: 7px;
        }
        .sleek-dark-scroll::-webkit-scrollbar-track {
          background: #0d1117;
        }
        .sleek-dark-scroll::-webkit-scrollbar-thumb {
          background: #30363d;
          border-radius: 4px;
        }
        .sleek-dark-scroll::-webkit-scrollbar-thumb:hover {
          background: #484f58;
        }
      `}</style>

      {/* Row 1: Unified 5-Cell Bar in the EXACT SAME STRAIGHT ROW! */}
      {renderUnifiedTopBar()}

      {/* Row 2: On mobile/tablet (<xl), show Rubric Panel first above code; on xl+, show Code (left) & Rubric (right) side-by-side */}
      {isRubricOpen ? (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12 items-start">
          <div className="order-2 xl:order-1 xl:col-span-7 2xl:col-span-8 space-y-4 min-w-0">
            {renderWorkspaceBody()}
          </div>
          <div className="order-1 xl:order-2 xl:col-span-5 2xl:col-span-4 space-y-4 min-w-0">
            {rubricPanel}
          </div>
        </div>
      ) : (
        /* Collapsed / Dropdown Not Open: 100% FULL PAGE Wide Code */
        <div className="w-full">
          {renderWorkspaceBody()}
        </div>
      )}
    </div>
  );
};

export default StudentWorkInspector;

