import React, { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import { FaChevronLeft, FaChevronRight, FaRegCalendarAlt, FaTimes } from "react-icons/fa";

const DAYS_OF_WEEK = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTE_OPTIONS = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));

const AdminDatePicker = ({
  value = "",
  onChange,
  placeholder = "dd-mm-yyyy",
  className = "",
  buttonClassName = "",
  popupAlign = "auto",
  includeTime = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [popupStyle, setPopupStyle] = useState(null);
  const containerRef = useRef(null);
  const popupRef = useRef(null);

  const [datePart, timePart] = useMemo(() => {
    const raw = String(value || "").trim();
    if (!raw) return ["", ""];
    if (raw.includes("T")) {
      const [dp, tp] = raw.split("T");
      return [dp || "", (tp || "").slice(0, 5)];
    }
    return [raw.slice(0, 10), ""];
  }, [value]);

  const selectedHour = timePart && /^\d{2}:\d{2}$/.test(timePart) ? timePart.slice(0, 2) : "23";
  const selectedMinute = timePart && /^\d{2}:\d{2}$/.test(timePart) ? timePart.slice(3, 5) : "59";

  // Parse YYYY-MM-DD
  const selectedDate = useMemo(() => {
    if (!datePart) return null;
    const parts = datePart.split("-");
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const parsed = new Date(year, month, day);
      return Number.isNaN(parsed.getTime()) ? null : parsed;
    }
    return null;
  }, [datePart]);

  // Current view month and year
  const [viewDate, setViewDate] = useState(() => {
    if (selectedDate) return new Date(selectedDate);
    return new Date();
  });

  // Keep viewDate in sync when value changes externally
  useEffect(() => {
    if (selectedDate) {
      setViewDate(new Date(selectedDate));
    }
  }, [selectedDate]);

  // Compute fixed viewport coordinates so popup matches top box width cleanly without clipping inside modals
  const updatePopupPosition = useCallback(() => {
    const containerEl = containerRef.current;
    if (!containerEl) return;

    const rect = containerEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;
    const estimatedHeight = includeTime ? 345 : 295;

    let targetWidth = rect.width;
    if (popupAlign === "right" || popupAlign === "left") {
      targetWidth = Math.min(260, vw - margin * 2);
    } else if (popupAlign === "match") {
      targetWidth = Math.min(rect.width, vw - margin * 2);
    } else {
      targetWidth = Math.min(Math.max(rect.width, 230), vw - margin * 2);
    }

    let left = rect.left;
    if (popupAlign === "right") {
      left = rect.right - targetWidth;
    }
    left = Math.max(margin, Math.min(left, vw - targetWidth - margin));

    const spaceBelow = vh - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const placeAbove = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;

    if (placeAbove) {
      const maxHeight = Math.max(180, Math.min(420, spaceAbove));
      setPopupStyle({
        position: "fixed",
        left: `${Math.round(left)}px`,
        width: `${Math.round(targetWidth)}px`,
        bottom: `${Math.round(vh - rect.top + 6)}px`,
        maxHeight: `${Math.round(maxHeight)}px`,
        zIndex: 9999,
      });
    } else {
      const maxHeight = Math.max(180, Math.min(420, spaceBelow));
      setPopupStyle({
        position: "fixed",
        left: `${Math.round(left)}px`,
        width: `${Math.round(targetWidth)}px`,
        top: `${Math.round(rect.bottom + 6)}px`,
        maxHeight: `${Math.round(maxHeight)}px`,
        zIndex: 9999,
      });
    }
  }, [includeTime, popupAlign]);

  useEffect(() => {
    if (!isOpen) {
      setPopupStyle(null);
      return undefined;
    }

    updatePopupPosition();

    const handleReposition = (e) => {
      if (e?.type === "scroll" && popupRef.current && popupRef.current.contains(e.target)) {
        return;
      }
      updatePopupPosition();
    };

    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);
    return () => {
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [isOpen, updatePopupPosition]);

  // Close dropdown when clicking outside trigger or portal popup
  useEffect(() => {
    const handleOutsideClick = (e) => {
      const clickedInsideTrigger =
        containerRef.current && containerRef.current.contains(e.target);
      const clickedInsidePopup =
        popupRef.current && popupRef.current.contains(e.target);
      if (!clickedInsideTrigger && !clickedInsidePopup) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleOutsideClick);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [isOpen]);

  const currentYear = viewDate.getFullYear();
  const currentMonth = viewDate.getMonth();

  const prevMonth = (e) => {
    e.stopPropagation();
    setViewDate(new Date(currentYear, currentMonth - 1, 1));
  };

  const nextMonth = (e) => {
    e.stopPropagation();
    setViewDate(new Date(currentYear, currentMonth + 1, 1));
  };

  // Generate calendar days
  const calendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(currentYear, currentMonth, 1).getDay();
    const daysInCurrentMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(currentYear, currentMonth, 0).getDate();

    const days = [];

    // Previous month padding days
    for (let i = firstDayOfMonth - 1; i >= 0; i--) {
      days.push({
        day: daysInPrevMonth - i,
        isCurrentMonth: false,
        year: currentMonth === 0 ? currentYear - 1 : currentYear,
        month: currentMonth === 0 ? 11 : currentMonth - 1,
      });
    }

    // Current month days
    for (let i = 1; i <= daysInCurrentMonth; i++) {
      days.push({
        day: i,
        isCurrentMonth: true,
        year: currentYear,
        month: currentMonth,
      });
    }

    // Next month padding days to complete 6 weeks grid (42 days) or at least 35
    const totalCells = days.length > 35 ? 42 : 35;
    const remaining = totalCells - days.length;
    for (let i = 1; i <= remaining; i++) {
      days.push({
        day: i,
        isCurrentMonth: false,
        year: currentMonth === 11 ? currentYear + 1 : currentYear,
        month: currentMonth === 11 ? 0 : currentMonth + 1,
      });
    }

    return days;
  }, [currentYear, currentMonth]);

  const formatDisplayDate = () => {
    if (!datePart) return "";
    const parts = datePart.split("-");
    if (parts.length === 3) {
      const formattedDate = `${parts[2]}-${parts[1]}-${parts[0]}`; // DD-MM-YYYY
      return includeTime ? `${formattedDate} ${selectedHour}:${selectedMinute}` : formattedDate;
    }
    return value;
  };

  const emitDateAndTime = (nextDateStr, nextHour = selectedHour, nextMinute = selectedMinute) => {
    if (!nextDateStr) {
      onChange("");
      return;
    }
    if (includeTime) {
      onChange(`${nextDateStr}T${nextHour}:${nextMinute}`);
    } else {
      onChange(nextDateStr);
    }
  };

  const handleSelectDay = (year, month, day, e) => {
    e.stopPropagation();
    const mm = String(month + 1).padStart(2, "0");
    const dd = String(day).padStart(2, "0");
    const dateStr = `${year}-${mm}-${dd}`;
    emitDateAndTime(dateStr);
    if (!includeTime) {
      setIsOpen(false);
    }
  };

  const handleTimeChange = (nextHour, nextMinute) => {
    let targetDate = datePart;
    if (!targetDate) {
      const today = new Date();
      targetDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
      setViewDate(today);
    }
    emitDateAndTime(targetDate, nextHour, nextMinute);
  };

  const handleClear = (e) => {
    e.stopPropagation();
    onChange("");
    setIsOpen(false);
  };

  const handleToday = (e) => {
    e.stopPropagation();
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, "0");
    const dd = String(today.getDate()).padStart(2, "0");
    const dateStr = `${yyyy}-${mm}-${dd}`;
    if (includeTime) {
      const curHH = String(today.getHours()).padStart(2, "0");
      const curMM = String(today.getMinutes()).padStart(2, "0");
      emitDateAndTime(dateStr, curHH, curMM);
      setViewDate(today);
    } else {
      emitDateAndTime(dateStr);
      setViewDate(today);
      setIsOpen(false);
    }
  };

  const isToday = (year, month, day) => {
    const today = new Date();
    return (
      today.getFullYear() === year &&
      today.getMonth() === month &&
      today.getDate() === day
    );
  };

  const isSelected = (year, month, day) => {
    if (!selectedDate) return false;
    return (
      selectedDate.getFullYear() === year &&
      selectedDate.getMonth() === month &&
      selectedDate.getDate() === day
    );
  };

  const resolvedPlaceholder =
    placeholder === "dd-mm-yyyy" && includeTime ? "dd-mm-yyyy --:--" : placeholder;

  return (
    <div className={`relative w-full ${className}`} ref={containerRef}>
      {/* Top Box Input Button - Click to open/close */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between px-3 py-1.5 border rounded-lg text-xs bg-white text-slate-700 shadow-xs transition-all cursor-pointer focus:outline-none select-none ${
          isOpen
            ? "border-blue-500 ring-2 ring-blue-500"
            : "border-slate-300 hover:border-slate-400"
        } ${buttonClassName}`}
      >
        <span className={`truncate ${datePart ? "text-slate-800 font-medium" : "text-slate-400"}`}>
          {datePart ? formatDisplayDate() : resolvedPlaceholder}
        </span>
        <div className="flex items-center gap-1.5 text-slate-400 shrink-0 ml-2">
          {value && (
            <span
              onClick={(e) => {
                e.stopPropagation();
                handleClear(e);
              }}
              className="hover:text-rose-500 p-0.5 rounded transition cursor-pointer"
              title="Clear date"
            >
              <FaTimes size={10} />
            </span>
          )}
          <FaRegCalendarAlt size={12} className={isOpen ? "text-blue-600" : "text-slate-400"} />
        </div>
      </button>

      {/* Custom Down Box (rendered in portal with exact bounded viewport coordinates) */}
      {isOpen &&
        popupStyle &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popupRef}
            style={popupStyle}
            className="bg-white border border-slate-200 rounded-xl shadow-2xl overflow-y-auto overflow-x-hidden p-2.5 sm:p-3 font-poppins animate-in fade-in zoom-in-95 duration-100 box-border"
          >
            {/* Calendar Header: Month & Year with Navigation Arrows */}
            <div className="flex items-center justify-between gap-2 mb-2.5 px-1">
              <span className="text-xs font-bold text-slate-800 truncate min-w-0">
                {MONTH_NAMES[currentMonth]}, {currentYear}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={prevMonth}
                  className="w-6 h-6 rounded-md hover:bg-slate-100 text-slate-500 hover:text-slate-800 flex items-center justify-center transition cursor-pointer"
                  title="Previous month"
                >
                  <FaChevronLeft size={10} />
                </button>
                <button
                  type="button"
                  onClick={nextMonth}
                  className="w-6 h-6 rounded-md hover:bg-slate-100 text-slate-500 hover:text-slate-800 flex items-center justify-center transition cursor-pointer"
                  title="Next month"
                >
                  <FaChevronRight size={10} />
                </button>
              </div>
            </div>

            {/* Days of Week Header */}
            <div className="grid grid-cols-7 text-center mb-1">
              {DAYS_OF_WEEK.map((day) => (
                <span key={day} className="text-[11px] font-bold text-slate-500 py-1">
                  {day}
                </span>
              ))}
            </div>

            {/* Days Grid */}
            <div className="grid grid-cols-7 gap-0.5 sm:gap-1 text-center">
              {calendarDays.map((d, index) => {
                const selected = isSelected(d.year, d.month, d.day);
                const today = isToday(d.year, d.month, d.day);

                return (
                  <button
                    key={`${d.year}-${d.month}-${d.day}-${index}`}
                    type="button"
                    onClick={(e) => handleSelectDay(d.year, d.month, d.day, e)}
                    className={`h-7 w-full min-w-0 rounded-md text-xs transition-colors flex items-center justify-center cursor-pointer select-none ${
                      selected
                        ? "bg-blue-600 text-white font-bold shadow-xs"
                        : today
                        ? "border border-blue-500 font-bold text-blue-600 hover:bg-blue-50"
                        : d.isCurrentMonth
                        ? "text-slate-700 hover:bg-blue-50 hover:text-blue-600 font-medium"
                        : "text-slate-300 hover:bg-slate-50 hover:text-slate-400 font-normal"
                    }`}
                  >
                    {d.day}
                  </button>
                );
              })}
            </div>

            {/* Compact Inline Time Picker (for datetime fields without widening popup) */}
            {includeTime && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 mt-2 border-t border-slate-100 px-1">
                <span className="text-[11px] font-semibold text-slate-600">Time</span>
                <div className="flex items-center gap-1">
                  <select
                    aria-label="Hour"
                    value={selectedHour}
                    onChange={(e) => handleTimeChange(e.target.value, selectedMinute)}
                    className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-1 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-none cursor-pointer"
                  >
                    {HOUR_OPTIONS.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                  <span className="text-xs font-bold text-slate-500">:</span>
                  <select
                    aria-label="Minute"
                    value={selectedMinute}
                    onChange={(e) => handleTimeChange(selectedHour, e.target.value)}
                    className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-1 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-none cursor-pointer"
                  >
                    {MINUTE_OPTIONS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Bottom Footer Action Buttons: Clear, Today, and Done */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2.5 mt-2 border-t border-slate-100 px-1 text-xs font-semibold">
              <button
                type="button"
                onClick={handleClear}
                className="text-blue-600 hover:text-blue-800 transition cursor-pointer"
              >
                Clear
              </button>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleToday}
                  className="text-blue-600 hover:text-blue-800 transition cursor-pointer"
                >
                  Today
                </button>
                {includeTime && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsOpen(false);
                    }}
                    className="rounded-md bg-blue-600 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-blue-700 transition cursor-pointer"
                  >
                    Done
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default React.memo(AdminDatePicker);
