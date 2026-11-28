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
        timerRef.current = window.setTimeout(() => setJustReconnected(false), 2000);
      }
    };

    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  if (isOnline && !justReconnected) return null;

  return (
    <div
      dir="rtl"
      role="status"
      aria-live="polite"
      className={`fixed bottom-0 left-0 right-0 z-[99999] w-full transition-colors duration-300 ${
        !isOnline ? 'bg-[#202327] text-white' : 'bg-[#00BA7C] text-white'
      }`}
      style={{
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      }}
    >
      <div className="w-full flex items-center justify-center text-center px-4 h-10 text-sm font-bold">
        {!isOnline ? 'لا يوجد اتصال بالإنترنت' : 'تمت استعادة الاتصال بالإنترنت'}
      </div>
    </div>
  );
};
