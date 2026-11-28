import React, { useEffect, useRef, useState } from 'react';

export const NetworkStatusBanner: React.FC = () => {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [justReconnected, setJustReconnected] = useState(false);
  const wasOfflineRef = useRef<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const onOffline = () => {
      wasOfflineRef.current = true;
      setIsOnline(false);
      setJustReconnected(false);
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    const onOnline = () => {
      setIsOnline(true);
      if (wasOfflineRef.current) {
        wasOfflineRef.current = false;
        setJustReconnected(true);
        if (timerRef.current) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => setJustReconnected(false), 3500);
      }
    };

    const poll = window.setInterval(() => {
      if (typeof navigator === 'undefined') return;
      if (!navigator.onLine && isOnline) onOffline();
      else if (navigator.onLine && !isOnline) onOnline();
    }, 1000);

    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.clearInterval(poll);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [isOnline]);

  if (isOnline && !justReconnected) return null;

  return (
    <div
      dir="rtl"
      role="status"
      aria-live="polite"
      className={`fixed bottom-0 left-0 right-0 z-[99990] w-full pb-[env(safe-area-inset-bottom,0px)] transition-colors duration-300 ${
        !isOnline
          ? 'bg-[#242424] text-white'
          : 'bg-[#00BA7C] text-white'
      }`}
    >
      <div
        className={`w-full flex items-center justify-center text-center px-4 ${
          !isOnline ? 'h-8 text-xs font-bold' : 'h-16 text-sm font-extrabold'
        }`}
      >
        {!isOnline ? 'لا يوجد اتصال' : 'عاد الاتصال بالإنترنت'}
      </div>
    </div>
  );
};
