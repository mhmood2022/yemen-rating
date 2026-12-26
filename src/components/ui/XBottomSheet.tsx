import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface XBottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  variant?: 'dark' | 'light';
  children: React.ReactNode;
}

export const XBottomSheet: React.FC<XBottomSheetProps> = ({ isOpen, onClose, variant = 'light', children }) => {
  const [entered, setEntered] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const touchRef = useRef<{ startY: number; startX: number; locked: boolean }>({
    startY: 0,
    startX: 0,
    locked: false,
  });

  useEffect(() => {
    if (!isOpen) {
      setEntered(false);
      setDragY(0);
      setDragging(false);
      return;
    }
    const raf = requestAnimationFrame(() => setEntered(true));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (!t) return;
    touchRef.current = { startY: t.clientY, startX: t.clientX, locked: false };
    setDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (!t) return;
    const dy = t.clientY - touchRef.current.startY;
    const dx = Math.abs(t.clientX - touchRef.current.startX);
    if (!touchRef.current.locked && dy > 6 && dy > dx) {
      touchRef.current.locked = true;
    }
    if (touchRef.current.locked) {
      setDragY(Math.max(0, dy));
    }
  };

  const handleTouchEnd = () => {
    setDragging(false);
    if (dragY > 48) {
      setDragY(0);
      onClose();
    } else {
      setDragY(0);
    }
  };

  return createPortal(
    <div
      className={`fixed inset-0 z-[10000] flex items-end justify-center transition-colors duration-200 ${
        entered ? 'bg-black/40' : 'bg-black/0'
      }`}
      dir="rtl"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={{
          transform: entered ? `translateY(${dragY}px)` : 'translateY(100%)',
          transition: dragging ? 'none' : 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className={`w-full max-w-lg rounded-t-[26px] pt-2.5 pb-[max(18px,env(safe-area-inset-bottom))] px-2 max-h-[82vh] overflow-y-auto ${variant === 'light' ? 'yr-commercial-light bg-white text-[#171717] border-t border-[#E5E7EB] shadow-[0_-12px_40px_rgba(0,0,0,0.18)]' : 'bg-black border-t border-white/[0.15] shadow-[0_-16px_50px_rgba(0,0,0,0.95)]'}`}
      >
        <div className={`w-10 h-1 rounded-full mx-auto mb-2.5 ${variant === 'light' ? 'bg-[#D1D5DB]' : 'bg-white/25'}`} />
        <div className="space-y-0.5">{children}</div>
      </div>
    </div>,
    document.body
  );
};
