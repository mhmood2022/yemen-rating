import React, { useEffect, useRef } from 'react';

interface RealViewObserverProps {
  id: string;
  onVisible: (id: string) => void;
  children: React.ReactNode;
  className?: string;
}

export const RealViewObserver: React.FC<RealViewObserverProps> = ({
  id,
  onVisible,
  children,
  className = 'w-full',
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const firedRef = useRef(false);
  const onVisibleRef = useRef(onVisible);
  onVisibleRef.current = onVisible;

  useEffect(() => {
    firedRef.current = false;
  }, [id]);

  useEffect(() => {
    const el = ref.current;
    if (!el || firedRef.current || typeof IntersectionObserver === 'undefined') return;
    let timer: number | undefined;

    const obs = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry?.isIntersecting && entry.intersectionRatio >= 0.15) {
          if (timer === undefined && !firedRef.current) {
            timer = window.setTimeout(() => {
              if (!firedRef.current) {
                firedRef.current = true;
                onVisibleRef.current(id);
              }
              obs.disconnect();
            }, 250);
          }
        } else if (timer !== undefined) {
          window.clearTimeout(timer);
          timer = undefined;
        }
      },
      { threshold: [0.15] }
    );

    obs.observe(el);
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      obs.disconnect();
    };
  }, [id]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
};
