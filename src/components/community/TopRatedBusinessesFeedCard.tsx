import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Briefcase,
  Clock,
  Globe,
  Mail,
  MapPin,
  Phone,
  Star,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { fetchUnifiedBusinessTaxonomy, type UnifiedTaxonomyCategory } from '../../constants/businessTaxonomy';
import { getLiveOpenStatus } from '../../utils/workingHours';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { RatingStars } from '../common/RatingStars';
import { yrToast } from '../ui/Toast';

interface RankedBusinessEntry {
  biz: any;
  avg: number;
  count: number;
  score: number;
}

export const TopRatedBusinessesFeedCard: React.FC<{
  currentUserId?: string;
}> = () => {
  const navigate = useNavigate();
  const [entries, setEntries] = useState<RankedBusinessEntry[]>([]);
  const [taxAllSubs, setTaxAllSubs] = useState<UnifiedTaxonomyCategory[]>([]);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const activeIdxRef = useRef(0);
  const interactingRef = useRef(false);
  const resumeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [bizRes, revRes, tax] = await Promise.all([
          supabase.from('businesses').select('*').order('created_at', { ascending: false }),
          supabase.from('reviews').select('entity_id, stars, is_hidden').range(0, 9999),
          fetchUnifiedBusinessTaxonomy(),
        ]);
        if (cancelled) return;

        const visibleBusinesses = (bizRes.data || []).filter(
          (b: any) => !b.is_hidden && String(b.status || '').toLowerCase() !== 'hidden'
        );
        setTaxAllSubs(tax.allSubs || []);

        const grouped = new Map<string, number[]>();
        (revRes.data || []).forEach((r: any) => {
          if (!r.entity_id || r.is_hidden === true) return;
          const s = Number(r.stars);
          if (s >= 1 && s <= 5) {
            const arr = grouped.get(r.entity_id) || [];
            arr.push(s);
            grouped.set(r.entity_id, arr);
          }
        });

        const ranked: RankedBusinessEntry[] = visibleBusinesses
          .map((b: any) => {
            const arr = grouped.get(b.id);
            const fallbackCount = Number(b.review_count || b.reviews_count || 0);
            const count = arr && arr.length > 0 ? arr.length : fallbackCount;
            const avg =
              arr && arr.length > 0
                ? Number((arr.reduce((a, c) => a + c, 0) / arr.length).toFixed(1))
                : count > 0
                ? Number(b.rating || 0)
                : 0;
            const score = count > 0 && avg > 0 ? (avg * count + 4.2 * 3) / (count + 3) : 0;
            return { biz: b, avg, count, score };
          })
          .filter((x) => x.count > 0 && x.avg > 0)
          .sort((a, b) => b.score - a.score || b.count - a.count || b.avg - a.avg)
          .slice(0, 6);

        setEntries(ranked);
      } catch (err) {
        console.error('TopRatedBusinessesFeedCard load error:', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const goToIndex = (nextIdx: number) => {
    if (entries.length === 0) return;
    const normalized = ((nextIdx % entries.length) + entries.length) % entries.length;
    activeIdxRef.current = normalized;
    const el = trackRef.current;
    if (el && el.clientWidth > 0) {
      el.scrollTo({ left: normalized * el.clientWidth, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    if (entries.length <= 1) return;
    const timer = window.setInterval(() => {
      if (interactingRef.current) return;
      goToIndex(activeIdxRef.current + 1);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [entries.length]);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
    };
  }, []);

  if (entries.length === 0) return null;

  const getBizCat = (b: any): string => {
    const catObj = taxAllSubs.find((x) => x.id === b.category_id);
    return String(catObj?.short_name || catObj?.name || b.sub_category || b.category || '').trim();
  };

  const pauseBriefly = () => {
    interactingRef.current = true;
    if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = window.setTimeout(() => {
      interactingRef.current = false;
    }, 2800);
  };

  const handleTrackScroll = () => {
    const el = trackRef.current;
    if (!el || el.clientWidth <= 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    const clamped = Math.max(0, Math.min(entries.length - 1, idx));
    activeIdxRef.current = clamped;
  };

  const renderCard = (entry: RankedBusinessEntry) => {
    const { biz: b, avg: avgRating, count: reviewCount } = entry;
    const coverUrl = b.cover_url || b.banner_url || '';
    const avatarUrl = b.logo_url || b.avatar_url || '';
    const bName = b.name || 'منشأة';
    const handle = b.username || b.slug || '';
    const vType = b.badge_type || b.verification_type || (b.is_verified ? 'gold' : 'none');
    const bioText = b.description || b.bio || '';
    const locText = b.city || b.address || b.country || '';
    const catText = getBizCat(b);
    const branchesLen = Array.isArray(b.branches) ? b.branches.length : 0;
    const hasBranchesOrMap = Boolean(b.map_url || b.mapUrl || branchesLen > 0);
    let hoursSt = { hasHours: false, isOpen: false, text: 'ساعات العمل' };
    try {
      const rawS = b.working_schedule || b.workingSchedule;
      const parsedS = typeof rawS === 'string' ? JSON.parse(rawS) : rawS;
      hoursSt = getLiveOpenStatus(
        parsedS && (parsedS.days || parsedS.mode) ? parsedS : null,
        b.working_hours || b.workingHours
      );
    } catch {}
    const followersCnt = Number(b.followers_count || 0);
    const followingCnt = Number(b.following_count || 0);

    return (
      <div
        onClick={() => navigate(`/business-page/${b.id}`)}
        className="px-6 sm:px-8 pb-3 cursor-pointer text-right bg-black"
      >
        <div className="rounded-none border border-[#2F3336]/75 overflow-hidden bg-[#050507] text-right">
          <div className="w-full h-20 sm:h-24 bg-zinc-900 overflow-hidden">
            {coverUrl ? (
              <img src={coverUrl} alt={bName} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-zinc-900 to-black" />
            )}
          </div>

          <div className="px-3 pb-2.5">
            <div className="flex justify-between items-start mb-1.5 gap-2">
              <div className="-mt-5 sm:-mt-6 w-11 h-11 sm:w-12 sm:h-12 rounded-full border-[3px] border-black bg-zinc-950 overflow-hidden flex items-center justify-center shrink-0">
                {avatarUrl ? (
                  <img src={avatarUrl} alt={bName} className="w-full h-full object-cover" />
                ) : (
                  <span className="text-sm font-black text-white">{bName[0] || '؟'}</span>
                )}
              </div>
              <div className="pt-1.5 flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => {
                    const s = String(b.website || '').trim();
                    if (!s) {
                      yrToast.info('لم يتم إضافة موقع إلكتروني بعد');
                      return;
                    }
                    window.open(s.startsWith('http') ? s : `https://${s}`, '_blank', 'noopener,noreferrer');
                  }}
                  className="w-6 h-6 rounded-full flex items-center justify-center text-[#8B98A5] hover:text-[#FFC500] hover:bg-white/10 transition cursor-pointer"
                >
                  <Globe size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const p = String(b.phone || '').trim();
                    if (!p) {
                      yrToast.info('لم يتم إضافة رقم اتصال بعد');
                      return;
                    }
                    window.location.href = `tel:${p}`;
                  }}
                  className="w-6 h-6 rounded-full flex items-center justify-center text-[#8B98A5] hover:text-[#FFC500] hover:bg-white/10 transition cursor-pointer"
                >
                  <Phone size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const d = String(b.whatsapp || b.phone || '').replace(/[^\d]/g, '');
                    if (!d) {
                      yrToast.info('لم يتم إضافة واتساب بعد');
                      return;
                    }
                    window.open(
                      `https://wa.me/${d.length === 9 && d.startsWith('7') ? `967${d}` : d}`,
                      '_blank',
                      'noopener,noreferrer'
                    );
                  }}
                  className="w-6 h-6 rounded-full flex items-center justify-center text-[#8B98A5] hover:text-[#FFC500] hover:bg-white/10 transition cursor-pointer"
                >
                  <i className="fa-brands fa-whatsapp text-[13px] leading-none" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/business-page/${b.id}`)}
                  className="w-6 h-6 rounded-full flex items-center justify-center text-[#8B98A5] hover:text-[#FFC500] hover:bg-white/10 transition cursor-pointer"
                >
                  <Mail size={13} />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-start gap-1 flex-nowrap min-w-0">
              <h3 className="text-white text-[13px] sm:text-[13.5px] font-bold leading-snug truncate">{bName}</h3>
              {vType && vType !== 'none' && <VerifiedBadge type={vType as any} size={13} className="shrink-0" />}
            </div>

            {handle && (
              <p className="text-[11px] text-[#71767B] truncate leading-tight mt-0.5 text-right">
                <span dir={/[\u0600-\u06FF]/.test(handle) ? 'rtl' : 'ltr'} className="inline-block">
                  @{handle}
                </span>
              </p>
            )}

            <div className="mt-1.5 flex items-center justify-start gap-1.5 text-[11px]">
              <RatingStars rating={avgRating} size={11.5} />
              <span className="font-bold text-white text-[11.5px] tabular-nums">{avgRating.toFixed(1)}</span>
              <span className="text-[10.5px] text-[#71767B]">({reviewCount.toLocaleString('ar-EG')} تقييم)</span>
            </div>

            {bioText && (
              <p className="mt-1.5 text-[#C8CCD0] text-[11px] leading-[1.5] whitespace-pre-wrap line-clamp-2 text-right">
                {bioText}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-start gap-y-1 gap-x-2.5 mt-2 text-[10.5px] text-[#8B98A5]">
              {locText && (
                <span className="inline-flex items-center gap-1">
                  <MapPin size={11} className="text-[#FFC500] shrink-0" />
                  {locText}
                </span>
              )}
              {catText && (
                <span className="inline-flex items-center gap-1">
                  <Briefcase size={11} className="text-[#FFC500] shrink-0" />
                  {catText}
                </span>
              )}
              {hasBranchesOrMap && (
                <span className="inline-flex items-center gap-1">
                  <MapPin size={11} className="text-[#FFC500] shrink-0" />
                  الموقع والفروع{branchesLen > 0 ? ` (${branchesLen})` : ''}
                </span>
              )}
              {(hoursSt.hasHours || b.working_hours || b.workingHours) && (
                <span className="inline-flex items-center gap-1">
                  <Clock size={11} className="text-[#FFC500] shrink-0" />
                  <span className={hoursSt.hasHours ? (hoursSt.isOpen ? 'text-emerald-400 font-bold' : 'text-rose-500 font-bold') : ''}>
                    {hoursSt.text}
                  </span>
                </span>
              )}
            </div>

            <div className="flex items-center justify-start gap-3 mt-1.5 text-[10.5px] text-[#71767B]">
              <span>
                <strong className="text-white tabular-nums">{followingCnt}</strong> متابَعاً
              </span>
              <span>
                <strong className="text-white tabular-nums">{followersCnt}</strong> متابِعاً
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 mt-2.5" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => navigate(`/business-page/${b.id}`)}
                className="w-full py-1.5 px-2.5 rounded-full border border-[#2F3336] hover:bg-white/10 text-white text-[11px] font-bold transition cursor-pointer"
              >
                عرض الصفحة
              </button>
              <button
                type="button"
                onClick={() => navigate(`/business-page/${b.id}`)}
                className="w-full py-1.5 px-2.5 rounded-full bg-[#FFC500] hover:bg-[#e6b100] text-black text-[11px] font-bold transition flex items-center justify-center gap-1 cursor-pointer"
              >
                <Star size={11} className="text-black fill-black" />
                <span>قيّم الصفحة</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <section className="border-b border-[#2F3336]/40 bg-black text-right">
      <div className="px-6 sm:px-8 pt-2.5 pb-1.5 text-right">
        <span className="font-bold text-[#E7E9EA] text-[13px]">الأكثر تقييماً</span>
      </div>

      {entries.length === 1 ? (
        renderCard(entries[0])
      ) : (
        <div
          ref={trackRef}
          dir="ltr"
          data-carousel-lock="true"
          onTouchStart={pauseBriefly}
          onPointerDown={pauseBriefly}
          onScroll={handleTrackScroll}
          style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
          className="flex overflow-x-auto snap-x snap-mandatory overscroll-x-contain no-scrollbar scroll-smooth"
        >
          {entries.map((entry) => (
            <div key={entry.biz.id} dir="rtl" className="w-full shrink-0 snap-center">
              {renderCard(entry)}
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
