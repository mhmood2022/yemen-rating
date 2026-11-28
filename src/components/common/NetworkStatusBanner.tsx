import React, { useEffect, useRef, useState } from 'react';

const PROBE_URL = 'https://rnmuncxkfyoknmqejghl.supabase.co/rest/v1/';

function syncSystemThemeColor(color: string) {
  if (typeof document === 'undefined') return;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', color);
  }
  document.documentElement.style.setProperty('background-color', color, 'important');
}

export const NetworkStatusBanner: React.FC = () => {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [justReconnected, setJustReconnected] = useState(false);
  const wasOfflineRef = useRef<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const timerRef = useRef<number | null>(null);
  const failCountRef = useRef<number>(0);

  useEffect(() => {
    const visible = !isOnline || justReconnected;
    if (visible) {
      document.body.classList.add('network-banner-visible');
      syncSystemThemeColor(!isOnline ? '#242424' : '#00BA7C');
    } else {
      document.body.classList.remove('network-banner-visible');
      syncSystemThemeColor('#000000');
    }
    window.dispatchEvent(
      new CustomEvent('yr-network-banner-change', { detail: { visible } })
    );
    return () => {
      document.body.classList.remove('network-banner-visible');
      syncSystemThemeColor('#000000');
      window.dispatchEvent(
        new CustomEvent('yr-network-banner-change', { detail: { visible: false } })
      );
    };
  }, [isOnline, justReconnected]);

  useEffect(() => {
    let cancelled = false;

    const markOffline = () => {
      if (cancelled) return;
      wasOfflineRef.current = true;
      setIsOnline(false);
      setJustReconnected(false);
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    const markOnline = () => {
      if (cancelled) return;
      failCountRef.current = 0;
      setIsOnline(true);
      if (wasOfflineRef.current) {
        wasOfflineRef.current = false;
        setJustReconnected(true);
        if (timerRef.current) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => {
          if (!cancelled) setJustReconnected(false);
        }, 3500);
      }
    };

    const probeInternet = async () => {
      if (cancelled || typeof navigator === 'undefined') return;
      if (!navigator.onLine) {
        markOffline();
        return;
      }
      const controller = new AbortController();
      const abortId = window.setTimeout(() => controller.abort(), 3500);
      try {
        await fetch(PROBE_URL, {
          method: 'HEAD',
          mode: 'no-cors',
          cache: 'no-store',
          signal: controller.signal,
        });
        window.clearTimeout(abortId);
        failCountRef.current = 0;
        if (wasOfflineRef.current || !isOnline) {
          markOnline();
        }
      } catch {
        window.clearTimeout(abortId);
        failCountRef.current += 1;
        if (!navigator.onLine || failCountRef.current >= 2) {
          markOffline();
        }
      }
    };

    const onOfflineEvent = () => markOffline();
    const onOnlineEvent = () => {
      probeInternet();
    };

    const navPoll = window.setInterval(() => {
      if (typeof navigator === 'undefined') return;
      if (!navigator.onLine) {
        markOffline();
      } else if (wasOfflineRef.current) {
        probeInternet();
      }
    }, 1000);

    const netProbeInterval = window.setInterval(() => {
      probeInternet();
    }, 6000);

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') probeInternet();
    };

    window.addEventListener('offline', onOfflineEvent);
    window.addEventListener('online', onOnlineEvent);
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    const conn = (navigator as Navigator & { connection?: EventTarget }).connection;
    if (conn && typeof conn.addEventListener === 'function') {
      conn.addEventListener('change', probeInternet);
    }

    probeInternet();

    return () => {
      cancelled = true;
      window.clearInterval(navPoll);
      window.clearInterval(netProbeInterval);
      window.removeEventListener('offline', onOfflineEvent);
      window.removeEventListener('online', onOnlineEvent);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      if (conn && typeof conn.removeEventListener === 'function') {
        conn.removeEventListener('change', probeInternet);
      }
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [isOnline]);

  if (isOnline && !justReconnected) return null;

  return (
    <div
      dir="rtl"
      role="status"
      aria-live="polite"
      className={`fixed bottom-0 left-0 right-0 z-[99999] w-full pb-[env(safe-area-inset-bottom,0px)] transition-colors duration-300 ${
        !isOnline ? 'bg-[#242424] text-white' : 'bg-[#00BA7C] text-white'
      }`}
    >
      <div className="w-full flex items-center justify-center text-center px-4 h-9 text-xs font-bold">
        {!isOnline ? 'لا يوجد اتصال' : 'عاد الاتصال بالإنترنت'}
      </div>
    </div>
  );
};
