import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, Search, X } from 'lucide-react';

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
  searchable,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setQuery('');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const showSearch = searchable ?? options.length >= 8;
  const q = query.trim().toLowerCase();
  const filteredOptions =
    showSearch && q
      ? options.filter((opt) => opt.label.toLowerCase().includes(q) || opt.value.toLowerCase().includes(q))
      : options;

  const selectedOption = options.find((opt) => opt.value === value);
  const displayLabel = selectedOption ? selectedOption.label : value || placeholder;

  return (
    <div className="w-full text-right space-y-1" dir="rtl">
      {label && <label className="block text-xs font-bold text-[#A1A1AA]">{label}</label>}
      <div className={`relative w-full ${className}`}>
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setQuery('');
          }}
          className={`w-full flex items-center justify-between gap-2 bg-black border text-right font-bold transition-all cursor-pointer ${
            open ? 'border-white ring-1 ring-white/20' : 'border-[#2F3336] hover:border-white/50'
          } ${compact ? 'px-2.5 py-2 text-[11.5px] rounded-xl' : 'px-3 py-2.5 text-xs rounded-xl'} text-white`}
        >
          <span className="truncate">{displayLabel}</span>
          <ChevronDown
            size={15}
            className={`shrink-0 text-[#71767B] transition-transform duration-200 ${open ? 'rotate-180 text-white' : ''}`}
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
            onClick={() => {
              setOpen(false);
              setQuery('');
            }}
          >
            <div
              className="w-full sm:max-w-sm bg-black border-t sm:border border-[#2F3336] rounded-t-3xl sm:rounded-2xl overflow-hidden text-white max-h-[75vh] flex flex-col shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 rounded-full bg-[#2F3336] mx-auto mt-2.5 sm:hidden shrink-0" />
              <div className="px-4 py-3 border-b border-[#2F3336] flex items-center justify-between shrink-0">
                <span className="text-xs font-black text-white">{label || placeholder}</span>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setQuery('');
                  }}
                  className="p-1 text-[#71767B] hover:text-white cursor-pointer"
                  aria-label="إغلاق"
                >
                  <X size={16} />
                </button>
              </div>

              {showSearch && (
                <div className="p-2.5 border-b border-[#2F3336] flex items-center gap-2 bg-zinc-950 shrink-0">
                  <Search size={14} className="text-[#71767B] shrink-0" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="ابحث داخل القائمة..."
                    className="w-full bg-transparent text-xs text-white placeholder-[#71767B] outline-none caret-white py-0.5"
                    autoFocus
                  />
                </div>
              )}

              <div className="py-1.5 overflow-y-auto flex-1 divide-y divide-[#2F3336]/30">
                {filteredOptions.length === 0 ? (
                  <div className="px-4 py-6 text-xs text-[#71767B] text-center">لا توجد نتائج مطابقة</div>
                ) : (
                  filteredOptions.map((opt) => {
                    const isSelected = opt.value === value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          onChange(opt.value);
                          setOpen(false);
                          setQuery('');
                        }}
                        className={`w-full px-4 py-3 text-right text-xs font-bold flex items-center justify-between transition-colors cursor-pointer ${
                          isSelected ? 'bg-white text-black' : 'text-white hover:bg-[#111111]'
                        }`}
                      >
                        <span className="truncate">{opt.label}</span>
                        {isSelected && <Check size={15} className="shrink-0" />}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
