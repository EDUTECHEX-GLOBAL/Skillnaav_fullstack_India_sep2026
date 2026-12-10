import React, { useState, useEffect, useRef } from "react";

/**
 * Custom dropdown whose popup strictly matches the trigger box width
 * so options never expand outside the box or viewport on mobile/tablet screens.
 */
const CompactSelect = ({
  value,
  onChange,
  options = [],
  accent = "#6366f1",
  buttonStyle = {},
  menuStyle = {},
  className = "",
  ariaLabel = "Select option",
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const normalized = options.map((opt) =>
    typeof opt === "object" && opt !== null
      ? { value: opt.value ?? opt.id, label: opt.label ?? opt.name }
      : { value: opt, label: String(opt) }
  );

  const activeOption =
    normalized.find((o) => String(o.value) === String(value)) || normalized[0];

  return (
    <div
      ref={rootRef}
      className={className}
      style={{ position: "relative", width: "100%" }}
    >
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((prev) => !prev)}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 6,
          boxSizing: "border-box",
          textAlign: "left",
          cursor: "pointer",
          outline: "none",
          fontFamily: "inherit",
          ...buttonStyle,
        }}
      >
        <span
          style={{
            flex: 1,
            minWidth: 0,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {activeOption?.label || ""}
        </span>
        <svg
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
          style={{
            width: 12,
            height: 12,
            flexShrink: 0,
            color: "#9ca3af",
            transform: open ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 0.15s ease",
          }}
        >
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
            clipRule="evenodd"
          />
        </svg>
      </button>

      {open && (
        <div
          role="listbox"
          style={{
            position: "absolute",
            top: "calc(100% + 4px)",
            left: 0,
            width: "100%",
            boxSizing: "border-box",
            zIndex: 80,
            background: "#fff",
            border: "1px solid #d1d5db",
            borderRadius: 8,
            boxShadow: "0 10px 25px rgba(15, 23, 42, 0.14)",
            maxHeight: 220,
            overflowY: "auto",
            overflowX: "hidden",
            padding: "4px 0",
            ...menuStyle,
          }}
        >
          {normalized.map((opt) => {
            const isSelected = String(opt.value) === String(value);
            return (
              <button
                key={String(opt.value)}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                style={{
                  display: "block",
                  width: "100%",
                  boxSizing: "border-box",
                  textAlign: "left",
                  padding: "7px 10px",
                  border: "none",
                  background: isSelected ? "rgba(99, 102, 241, 0.12)" : "#fff",
                  color: isSelected ? accent : "#374151",
                  fontWeight: isSelected ? 600 : 400,
                  fontSize: "0.76rem",
                  lineHeight: 1.35,
                  whiteSpace: "normal",
                  wordBreak: "break-word",
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
                onMouseEnter={(e) => {
                  if (!isSelected) e.currentTarget.style.background = "#f3f4f6";
                }}
                onMouseLeave={(e) => {
                  if (!isSelected) e.currentTarget.style.background = "#fff";
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default CompactSelect;
