import React, { useState, useRef, useEffect, useMemo } from "react";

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

const CustomDatePickerHeader = ({
  date,
  changeYear,
  changeMonth,
  decreaseMonth,
  increaseMonth,
  prevMonthButtonDisabled,
  nextMonthButtonDisabled,
}) => {
  const [monthOpen, setMonthOpen] = useState(false);
  const [yearOpen, setYearOpen] = useState(false);
  const monthRef = useRef(null);
  const yearRef = useRef(null);
  const yearListRef = useRef(null);

  const currentYear = new Date().getFullYear();
  const years = useMemo(() => {
    const list = [];
    for (let y = currentYear; y >= 1920; y--) {
      list.push(y);
    }
    return list;
  }, [currentYear]);

  const selectedYear = date.getFullYear();
  const selectedMonth = date.getMonth();

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (monthRef.current && !monthRef.current.contains(e.target)) {
        setMonthOpen(false);
      }
      if (yearRef.current && !yearRef.current.contains(e.target)) {
        setYearOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    if (yearOpen && yearListRef.current) {
      const activeEl = yearListRef.current.querySelector('[data-selected="true"]');
      if (activeEl) {
        activeEl.scrollIntoView({ block: "center" });
      }
    }
  }, [yearOpen]);

  return (
    <div className="custom-datepicker-header flex items-center justify-between px-2 py-1.5 bg-[#f0fdf4] border-b border-gray-200 relative select-none w-full box-border">
      <button
        type="button"
        onClick={decreaseMonth}
        disabled={prevMonthButtonDisabled}
        className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-emerald-100 disabled:opacity-20 text-emerald-800 transition-colors cursor-pointer"
        title="Previous Month"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 19l-7-7 7-7" />
        </svg>
      </button>

      <div className="flex items-center gap-1.5">
        {/* Month Dropdown */}
        <div className="relative" ref={monthRef}>
          <button
            type="button"
            onClick={() => {
              setMonthOpen((p) => !p);
              setYearOpen(false);
            }}
            className="flex items-center gap-1 px-2.5 py-1 text-xs sm:text-sm font-semibold text-emerald-900 bg-white border border-emerald-300 rounded-md shadow-sm hover:border-emerald-500 hover:bg-emerald-50 transition-colors cursor-pointer"
          >
            <span>{MONTH_NAMES[selectedMonth]}</span>
            <svg
              className={`w-3.5 h-3.5 text-emerald-700 transition-transform duration-150 ${monthOpen ? "rotate-180" : ""}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          {monthOpen && (
            <div className="absolute left-0 top-full mt-1 w-32 max-h-48 overflow-y-auto bg-white border border-gray-200 rounded-lg shadow-xl z-50 py-1 no-scrollbar">
              {MONTH_NAMES.map((m, idx) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    changeMonth(idx);
                    setMonthOpen(false);
                  }}
                  className={`w-full text-left px-3 py-1.5 text-xs transition-colors cursor-pointer block ${
                    idx === selectedMonth
                      ? "bg-emerald-600 text-white font-semibold"
                      : "text-gray-700 hover:bg-emerald-50"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Year Dropdown */}
        <div className="relative" ref={yearRef}>
          <button
            type="button"
            onClick={() => {
              setYearOpen((p) => !p);
              setMonthOpen(false);
            }}
            className="flex items-center gap-1 px-2.5 py-1 text-xs sm:text-sm font-semibold text-emerald-900 bg-white border border-emerald-300 rounded-md shadow-sm hover:border-emerald-500 hover:bg-emerald-50 transition-colors cursor-pointer"
          >
            <span>{selectedYear}</span>
            <svg
              className={`w-3.5 h-3.5 text-emerald-700 transition-transform duration-150 ${yearOpen ? "rotate-180" : ""}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          {yearOpen && (
            <div
              ref={yearListRef}
              className="absolute right-0 sm:left-0 top-full mt-1 w-24 max-h-48 overflow-y-auto bg-white border border-gray-200 rounded-lg shadow-xl z-50 py-1 no-scrollbar"
            >
              {years.map((y) => (
                <button
                  key={y}
                  type="button"
                  data-selected={y === selectedYear ? "true" : "false"}
                  onClick={() => {
                    changeYear(y);
                    setYearOpen(false);
                  }}
                  className={`w-full text-left px-3 py-1.5 text-xs transition-colors cursor-pointer block ${
                    y === selectedYear
                      ? "bg-emerald-600 text-white font-semibold"
                      : "text-gray-700 hover:bg-emerald-50"
                  }`}
                >
                  {y}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={increaseMonth}
        disabled={nextMonthButtonDisabled}
        className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-emerald-100 disabled:opacity-20 text-emerald-800 transition-colors cursor-pointer"
        title="Next Month"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 5l7 7-7 7" />
        </svg>
      </button>
    </div>
  );
};

export default CustomDatePickerHeader;
