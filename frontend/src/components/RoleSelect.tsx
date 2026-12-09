import { useEffect, useId, useRef, useState } from "react";

export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

interface RoleSelectProps<T extends string> {
  label: string;
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  buttonId?: string;
}

export function RoleSelect<T extends string>({
  label,
  value,
  options,
  onChange,
  buttonId,
}: RoleSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const generatedId = useId();
  const labelId = `${generatedId}-label`;
  const valueId = `${generatedId}-value`;

  const selectedOption = options.find((opt) => opt.value === value) ?? options[0];

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("click", handleOutsideClick);
    return () => document.removeEventListener("click", handleOutsideClick);
  }, []);

  function handleKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    const currentIndex = options.findIndex((opt) => opt.value === value);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      const next = options[(currentIndex + 1) % options.length];
      if (next) onChange(next.value);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      const prev = options[(currentIndex - 1 + options.length) % options.length];
      if (prev) onChange(prev.value);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div className="flex flex-col gap-[6px] w-full">
      <label
        id={labelId}
        htmlFor={buttonId || `${generatedId}-btn`}
        className="text-[12px] font-semibold leading-4 text-gray-900"
      >
        {label}
      </label>
      <div ref={rootRef} className="relative w-full">
        <button
          ref={triggerRef}
          id={buttonId || `${generatedId}-btn`}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-labelledby={`${labelId} ${valueId}`}
          onClick={() => setOpen((prev) => !prev)}
          onKeyDown={handleKeyDown}
          className={`w-full h-[38px] rounded-[6px] border px-3 text-[13px] font-normal leading-[18px] flex items-center justify-between gap-2 cursor-pointer text-left outline-none transition-colors ${
            open
              ? "bg-white border-blue-600 text-gray-900 ring-3 ring-blue-600/12"
              : "bg-gray-50 border-gray-200 text-gray-600 focus:bg-white focus:border-blue-600 focus:text-gray-900 focus:ring-3 focus:ring-blue-600/12"
          }`}
        >
          <span id={valueId}>{selectedOption?.label}</span>
          <svg
            width="12"
            height="12"
            viewBox="0 0 12 12"
            fill="none"
            aria-hidden="true"
            className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          >
            <path
              d="M3 4.5L6 7.5L9 4.5"
              stroke="#4B5563"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>

        {open && (
          <ul
            role="listbox"
            aria-labelledby={labelId}
            className="absolute top-[calc(100%+4px)] left-0 right-0 z-50 bg-white border border-gray-200 rounded-[6px] p-1 shadow-lg list-none m-0"
          >
            {options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <li
                  key={opt.value}
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                    triggerRef.current?.focus();
                  }}
                  className={`px-2.5 py-2 rounded-[4px] text-[13px] leading-[18px] cursor-pointer ${
                    isSelected
                      ? "bg-blue-50 text-blue-700 font-medium"
                      : "text-gray-900 hover:bg-blue-50 hover:text-blue-700"
                  }`}
                >
                  {opt.label}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
