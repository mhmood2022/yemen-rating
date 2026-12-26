import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, X, PenLine } from 'lucide-react';

export interface YRSelectOption {
  value: string;
  label: string;
}

interface YRSelectProps {
  label?: string;
  error?: string;
  value: string;
  options: YRSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  compact?: boolean;
  searchable?: boolean;
  allowCustom?: boolean;
  customPlaceholder?: string;
  variant?: 'dark' | 'light';
}

export const YRSelect: React.FC<YRSelectProps> = ({
  label,
  error,
  value,
  options,
  onChange,
  placeholder = 'اختر...',
  className = '',
  compact = false,
  allowCustom = false,
  customPlaceholder = 'اكتب القيمة يدوياً هنا...',
  variant = 'light',
}) => {
  const [open, setOpen] = useState(false);
  const [showCustomBox, setShowCustomBox] = useState(false);
  const [customInput, setCustomInput] = useState('');
  const customInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const cleanOptions = options.filter(
    (opt) => opt.value !== '__custom__' && !/^(أخرى|other)$/i.test(opt.value.trim())
  );
  const selectedOption = cleanOptions.find((opt) => opt.value === value);
  const hasValue = Boolean(value && String(value).trim());
  const displayLabel = selectedOption ? selectedOption.label : hasValue ? value : placeholder;

  const commitCustomValue = (rawVal: string) => {
    const clean = rawVal.trim();
    if (!clean) return;
    onChange(clean);
    setCustomInput('');
    setShowCustomBox(false);
    setOpen(false);
  };

  return (
    <div className="w-full text-right space-y-1" dir="rtl">
      {label && <label className="block text-[11px] font-bold text-[#A1A1AA]">{label}</label>}
      <div className={`relative w-full ${className}`}>
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setShowCustomBox(false);
            setCustomInput('');
          }}
          className={`w-full flex items-center justify-between gap-2 border text-right ${variant === 'light' ? 'bg-white' : 'bg-black'} font-bold transition-all cursor-pointer ${
            variant === 'light' ? (open ? 'bg-white border-[#C8102E] ring-1 ring-[#C8102E]/25' : 'bg-white border-[#E5E7EB] hover:border-[#C8102E]') : (open ? 'border-white ring-1 ring-white/20' : 'border-[#2F3336] hover:border-white/50')
          } ${compact ? 'px-2.5 py-2 text-[11.5px] rounded-xl' : 'px-3 py-2.5 text-xs rounded-xl'} ${
            hasValue ? (variant === 'light' ? 'text-[#171717]' : 'text-white') : (variant === 'light' ? 'text-[#6B7280]' : 'text-[#71767B]')
          }`}
        >
          <span className="truncate">{displayLabel}</span>
          <ChevronDown
            size={15}
            className={`shrink-0 text-[#71767B] transition-transform duration-200 ${
              open ? 'rotate-180 text-white' : ''
            }`}
          />
        </button>
      </div>
      {error && <p className="text-[11px] text-red-400 font-semibold">{error}</p>}

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-no-tab-swipe="true"
            dir="rtl"
            className="fixed inset-0 z-[999999] bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setOpen(false)}
          >
            <div
              className={`w-full sm:max-w-sm border-t sm:border rounded-t-3xl sm:rounded-2xl overflow-hidden max-h-[78vh] flex flex-col shadow-2xl ${variant === 'light' ? 'yr-commercial-light bg-white border-[#E5E7EB] text-[#171717]' : 'bg-black border-[#2F3336] text-white'}`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 rounded-full bg-[#2F3336] mx-auto mt-2.5 sm:hidden shrink-0" />
              <div className="px-4 py-3 border-b border-[#2F3336] flex items-center justify-between shrink-0">
                <span className={`text-xs font-black ${variant === 'light' ? 'text-[#171717]' : 'text-white'}`}>{label || placeholder}</span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="p-1 text-[#71767B] hover:text-white cursor-pointer"
                  aria-label="إغلاق"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="py-1.5 overflow-y-auto flex-1 divide-y divide-[#2F3336]/30">
                {cleanOptions.map((opt) => {
                  const isSelected = opt.value === value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                      className={`w-full px-4 py-3 text-right text-xs font-bold flex items-center justify-between transition-colors cursor-pointer ${
                        variant === 'light' ? (isSelected ? 'bg-[#FFF1F2] text-[#C8102E]' : 'text-[#171717] hover:bg-[#F9FAFB]') : (isSelected ? 'bg-white text-black' : 'text-white hover:bg-[#111111]')
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      {isSelected && <Check size={15} className="shrink-0" />}
                    </button>
                  );
                })}

                {allowCustom && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowCustomBox(true);
                      window.setTimeout(() => customInputRef.current?.focus(), 60);
                    }}
                    className="w-full px-4 py-3 text-right text-xs font-bold text-[#E5B800] hover:bg-[#111111] flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <PenLine size={13} />
                      <span>أخرى (كتابة يدوية)</span>
                    </span>
                  </button>
                )}
              </div>

              {allowCustom && (showCustomBox || cleanOptions.length === 0) && (
                <div className="p-2.5 border-t border-[#2F3336] bg-zinc-950 flex items-center gap-2 shrink-0">
                  <input
                    ref={customInputRef}
                    type="text"
                    value={customInput}
                    onChange={(e) => setCustomInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitCustomValue(customInput);
                      }
                    }}
                    placeholder={customPlaceholder}
                    className="flex-1 bg-black border border-[#2F3336] focus:border-white rounded-xl px-3 py-2 text-xs text-white placeholder-[#71767B] outline-none caret-white"
                  />
                  <button
                    type="button"
                    disabled={!customInput.trim()}
                    onClick={() => commitCustomValue(customInput)}
                    className="px-3 py-2 rounded-xl bg-[#E5B800] disabled:opacity-40 text-black text-xs font-black cursor-pointer shrink-0"
                  >
                    اعتماد
                  </button>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
