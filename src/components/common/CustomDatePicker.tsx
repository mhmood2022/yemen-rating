import React, { useState, useEffect, useRef } from 'react';
import { Calendar, ChevronDown } from 'lucide-react';

interface Props {
  value: string;
  onChange: (val: string) => void;
}

const toAr = (n: string | number) =>
  String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[parseInt(d, 10)]);

const monthNames = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

const formatDisplayDateAr = (val: string) => {
  const parts = val.split('-');
  if (parts.length !== 3) return toAr(val);
  const y = parts[0];
  const m = parseInt(parts[1], 10);
  const d = parseInt(parts[2], 10);
  const mName = monthNames[m - 1] || '';
  if (!mName || Number.isNaN(d)) return toAr(val);
  return `${toAr(d)} ${mName} ${toAr(y)}`;
};

export const CustomDatePicker = ({ value, onChange }: Props) => {
  const [isOpen, setIsOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<'year' | 'month' | 'day' | null>(null);

  const [year, setYear] = useState('1995');
  const [month, setMonth] = useState('1');
  const [day, setDay] = useState('1');

  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (value) {
      const parts = value.split('-');
      if (parts.length === 3) {
        setYear(parts[0]);
        setMonth(parseInt(parts[1], 10).toString());
        setDay(parseInt(parts[2], 10).toString());
      }
    }
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const daysInMonth = new Date(parseInt(year, 10) || 2000, parseInt(month, 10) || 1, 0).getDate();

  useEffect(() => {
    if (parseInt(day, 10) > daysInMonth) {
      setDay(String(daysInMonth));
    }
  }, [daysInMonth, day]);

  const handleSave = () => {
    const y = year.padStart(4, '0');
    const m = month.padStart(2, '0');
    const clampedDay = Math.min(parseInt(day, 10) || 1, daysInMonth);
    const d = String(clampedDay).padStart(2, '0');
    onChange(`${y}-${m}-${d}`);
    setIsOpen(false);
    setOpenDropdown(null);
  };

  const handleClear = () => {
    onChange('');
    setIsOpen(false);
    setOpenDropdown(null);
  };

  const years = Array.from({ length: 100 }, (_, i) => (new Date().getFullYear() - i).toString());
  const months = Array.from({ length: 12 }, (_, i) => (i + 1).toString());
  const days = Array.from({ length: daysInMonth }, (_, i) => (i + 1).toString());

  const CustomSelect = ({
    label,
    val,
    rawValue,
    options,
    onSelect,
    isSelectOpen,
    onToggle,
  }: {
    label: string;
    val: string;
    rawValue: string;
    options: { value: string; label: string }[];
    onSelect: (v: string) => void;
    isSelectOpen: boolean;
    onToggle: () => void;
  }) => (
    <div className="relative flex-1 min-w-0">
      <label className="block text-[#71767B] text-[10.5px] font-medium mb-1">{label}</label>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
        className="w-full bg-black text-[#FFC500] px-2.5 py-2 rounded-xl border border-white/[0.14] hover:border-white/35 text-[12px] font-medium flex justify-between items-center transition cursor-pointer"
      >
        <span className="truncate">{val}</span>
        <ChevronDown size={13} className="text-[#71767B] shrink-0" />
      </button>
      {isSelectOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute top-full left-0 right-0 mt-1 bg-black border border-[#2F3336] rounded-xl max-h-48 overflow-y-auto z-[999] shadow-2xl py-1"
        >
          {options.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                onSelect(opt.value);
                onToggle();
              }}
              className={`w-full text-right px-2.5 py-1.5 text-[12px] transition cursor-pointer ${
                rawValue === opt.value
                  ? 'bg-white/10 text-[#FFC500] font-bold'
                  : 'text-white hover:bg-white/5'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="w-full bg-transparent outline-none cursor-pointer flex items-center justify-between gap-2 text-right"
      >
        <span className={value ? 'text-[#FFC500] text-[12px] font-medium' : 'text-[#536471] text-[12px]'}>
          {value ? formatDisplayDateAr(value) : 'أضف تاريخ الميلاد'}
        </span>
        <Calendar size={13} className="text-[#536471] shrink-0" />
      </button>

      {isOpen && (
        <div
          onClick={() => {
            setIsOpen(false);
            setOpenDropdown(null);
          }}
          className="fixed inset-0 z-[200] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          dir="rtl"
        >
          <div
            onClick={(e) => {
              e.stopPropagation();
              if (openDropdown) setOpenDropdown(null);
            }}
            className="bg-black border border-white/[0.12] rounded-2xl w-full max-w-sm shadow-2xl relative"
            ref={dropdownRef}
          >
            {/* هيدر X الموحد: إلغاء | تاريخ الميلاد | تمّ */}
            <div className="flex items-center justify-between px-4 h-11 border-b border-white/[0.08]">
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setOpenDropdown(null);
                }}
                className="text-white text-[13px] font-normal hover:opacity-75 transition cursor-pointer min-w-[40px] text-right"
              >
                إلغاء
              </button>
              <h3 className="text-white font-bold text-[14px]">تاريخ الميلاد</h3>
              <button
                type="button"
                onClick={handleSave}
                className="text-white font-bold text-[13px] hover:opacity-75 transition cursor-pointer min-w-[40px] text-left"
              >
                تمّ
              </button>
            </div>

            <div className="p-4 flex gap-2 relative">
              <CustomSelect
                label="اليوم"
                val={toAr(day)}
                rawValue={day}
                options={days.map((d) => ({ value: d, label: toAr(d) }))}
                onSelect={setDay}
                isSelectOpen={openDropdown === 'day'}
                onToggle={() => setOpenDropdown(openDropdown === 'day' ? null : 'day')}
              />
              <CustomSelect
                label="الشهر"
                val={monthNames[parseInt(month, 10) - 1]}
                rawValue={month}
                options={months.map((m, i) => ({ value: m, label: monthNames[i] }))}
                onSelect={setMonth}
                isSelectOpen={openDropdown === 'month'}
                onToggle={() => setOpenDropdown(openDropdown === 'month' ? null : 'month')}
              />
              <CustomSelect
                label="السنة"
                val={toAr(year)}
                rawValue={year}
                options={years.map((y) => ({ value: y, label: toAr(y) }))}
                onSelect={setYear}
                isSelectOpen={openDropdown === 'year'}
                onToggle={() => setOpenDropdown(openDropdown === 'year' ? null : 'year')}
              />
            </div>

            {value && (
              <div className="px-4 pb-3.5 pt-1 border-t border-white/[0.06] flex justify-center">
                <button
                  type="button"
                  onClick={handleClear}
                  className="text-rose-500/90 hover:text-rose-400 text-[11.5px] font-medium transition cursor-pointer"
                >
                  إزالة تاريخ الميلاد
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
