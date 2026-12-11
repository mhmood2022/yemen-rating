import React, { useState, useEffect, useRef } from 'react';
import { ArrowRight, MoreVertical, Download } from 'lucide-react';

interface Props {
  src: string;
  filename?: string;
  onClose: () => void;
  onSaved?: (msg: string) => void;
}

export const ProfileImageViewer: React.FC<Props> = ({
  src,
  filename = 'image.jpg',
  onClose,
  onSaved,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [dragY, setDragY] = useState(0);
  const touchStartY = useRef<number | null>(null);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (menuOpen) setMenuOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen, onClose]);

  const handleSave = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (saving) return;
    setSaving(true);
    setMenuOpen(false);
    try {
      let downloadHref = src;
      let shouldRevoke = false;

      if (!src.startsWith('data:') && !src.startsWith('blob:')) {
        const res = await fetch(src, { mode: 'cors' });
        if (res.ok) {
          const blob = await res.blob();
          downloadHref = URL.createObjectURL(blob);
          shouldRevoke = true;
        }
      }

      const a = document.createElement('a');
      a.href = downloadHref;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      if (shouldRevoke) {
        setTimeout(() => URL.revokeObjectURL(downloadHref), 1500);
      }
      onSaved?.('تم حفظ الصورة');
    } catch {
      const a = document.createElement('a');
      a.href = src;
      a.download = filename;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      onSaved?.('تم فتح الصورة للحفظ');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[260] bg-black flex flex-col select-none"
      dir="rtl"
      onClick={() => {
        if (menuOpen) setMenuOpen(false);
        else onClose();
      }}
      onTouchStart={(e) => {
        if (zoomed) return;
        touchStartY.current = e.targetTouches[0]?.clientY ?? null;
      }}
      onTouchMove={(e) => {
        if (zoomed || touchStartY.current === null) return;
        const dy = (e.targetTouches[0]?.clientY ?? 0) - touchStartY.current;
        if (dy > 0) setDragY(Math.min(180, dy));
      }}
      onTouchEnd={() => {
        if (dragY > 85) onClose();
        else setDragY(0);
        touchStartY.current = null;
      }}
    >
      {/* الهيدر العلوي: زر رجوع يمين + زر 3 نقاط يسار */}
      <div
        className="fixed top-0 left-0 right-0 z-20 flex items-center justify-between px-4 pt-4 pb-2"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="w-10 h-10 rounded-full bg-[#1B2026] hover:bg-[#272D35] active:scale-95 text-white flex items-center justify-center transition cursor-pointer"
          title="رجوع"
        >
          <ArrowRight size={20} strokeWidth={2.2} />
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="w-10 h-10 rounded-full bg-[#1B2026] hover:bg-[#272D35] active:scale-95 text-white flex items-center justify-center transition cursor-pointer"
            title="خيارات"
          >
            <MoreVertical size={20} strokeWidth={2.2} />
          </button>

          {menuOpen && (
            <div className="absolute top-12 left-0 w-36 bg-[#16181C] border border-[#2F3336] rounded-xl shadow-2xl overflow-hidden z-30">
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="w-full px-3.5 py-2.5 text-sm font-bold text-white hover:bg-white/10 active:bg-white/15 transition flex items-center justify-between cursor-pointer disabled:opacity-50"
              >
                <span>{saving ? 'جاري الحفظ...' : 'حفظ'}</span>
                <Download size={16} className="text-[#E7E9EA]" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* عرض الصورة في المنتصف */}
      <div className="flex-1 flex items-center justify-center overflow-hidden">
        <img
          src={src}
          alt=""
          onClick={(e) => {
            e.stopPropagation();
            if (menuOpen) setMenuOpen(false);
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            setZoomed((z) => !z);
          }}
          style={{
            transform: `translateY(${dragY}px) scale(${zoomed ? 1.85 : 1})`,
            opacity: Math.max(0.35, 1 - dragY / 260),
            transition: dragY === 0 ? 'transform 220ms ease, opacity 220ms ease' : 'none',
          }}
          className="w-full max-h-[85vh] object-contain cursor-pointer"
        />
      </div>
    </div>
  );
};
