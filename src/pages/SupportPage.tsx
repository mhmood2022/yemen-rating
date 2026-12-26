import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Send,
  ImagePlus,
  CheckCircle2,
  Clock,
  Building2,
  User as UserIcon,
  X,
  Check,
  Shield,
  Edit3,
  MessageSquare,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  dispatchNotificationsUpdated,
  loadActiveIdentityProfile,
} from '../services/identityService';
import {
  addSupportTicketReply,
  createSupportTicket,
  getMySupportTickets,
  SUPPORT_CATEGORIES,
  SupportTicketRecord,
  uploadSupportAttachment,
  toArabicSupportError,
} from '../services/supportService';
import { yrToast } from '../components/ui/Toast';
import { timeAgo } from './admin/community/shared/types';

interface SupportIdentityState {
  scope: 'account' | 'business';
  userId: string;
  businessId: string | null;
  name: string;
  avatarUrl: string;
}

const ACTIVE_IDENTITY_CACHE_KEY = 'yr_active_identity_cache';

function readCachedIdentity(
  navContext: Partial<SupportIdentityState> | undefined,
  urlScope: string | null,
  urlBusinessId: string | null,
  urlBusinessName: string | null
): SupportIdentityState | null {
  if (navContext?.name || navContext?.avatarUrl || navContext?.businessId || navContext?.userId) {
    return {
      scope: navContext.scope === 'business' || Boolean(navContext.businessId) ? 'business' : 'account',
      userId: navContext.userId || '',
      businessId: navContext.businessId || null,
      name: navContext.name || (navContext.scope === 'business' ? 'صفحة المنشأة' : 'الحساب الشخصي'),
      avatarUrl: navContext.avatarUrl || '',
    };
  }

  let cached: any = null;
  try {
    const raw = localStorage.getItem(ACTIVE_IDENTITY_CACHE_KEY);
    if (raw) cached = JSON.parse(raw);
  } catch {}

  if (!cached) {
    try {
      const profRaw = localStorage.getItem('yr_my_profile_cache');
      if (profRaw) {
        const prof = JSON.parse(profRaw);
        cached = {
          scope: prof?.businessId ? 'business' : 'account',
          userId: prof?.userId || prof?.id || '',
          businessId: prof?.businessId || null,
          name: prof?.name || prof?.full_name || '',
          avatarUrl: prof?.avatarUrl || prof?.avatar_url || prof?.logo_url || '',
        };
      }
    } catch {}
  }

  if (urlScope === 'business' || urlBusinessId) {
    const matchesCachedBiz = cached?.businessId && urlBusinessId && cached.businessId === urlBusinessId;
    return {
      scope: 'business',
      userId: cached?.userId || '',
      businessId: urlBusinessId || cached?.businessId || null,
      name: urlBusinessName || (matchesCachedBiz ? cached?.name : '') || 'صفحة المنشأة',
      avatarUrl: matchesCachedBiz ? (cached?.avatarUrl || '') : (cached?.businessPage?.avatarUrl || ''),
    };
  }

  if (urlScope === 'account') {
    return {
      scope: 'account',
      userId: cached?.userId || '',
      businessId: null,
      name: cached?.personalName || cached?.name || 'الحساب الشخصي',
      avatarUrl: cached?.personalAvatarUrl || (cached?.scope === 'personal' ? cached?.avatarUrl : '') || '',
    };
  }

  if (cached) {
    const isBiz = cached.scope === 'business' && Boolean(cached.businessId);
    return {
      scope: isBiz ? 'business' : 'account',
      userId: cached.userId || '',
      businessId: isBiz ? cached.businessId : null,
      name: cached.name || (isBiz ? 'صفحة المنشأة' : 'الحساب الشخصي'),
      avatarUrl: cached.avatarUrl || '',
    };
  }

  return null;
}

export const SupportPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const navState = (location.state as any) || {};
  const navContext = navState.supportContext as Partial<SupportIdentityState> | undefined;
  const urlScope = searchParams.get('scope');
  const urlBusinessId = searchParams.get('businessId');
  const urlBusinessName = searchParams.get('businessName');

  const [identity, setIdentity] = useState<SupportIdentityState | null>(() =>
    readCachedIdentity(navContext, urlScope, urlBusinessId, urlBusinessName)
  );
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(true);
  const [tab, setTab] = useState<'new' | 'tickets'>('new');

  const swipeRef = useRef<{ startX: number; startY: number; ignored: boolean }>({
    startX: 0,
    startY: 0,
    ignored: false,
  });

  const [category, setCategory] = useState('general');
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const categoryDropdownRef = useRef<HTMLDivElement>(null);

  const [message, setMessage] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyingId, setReplyingId] = useState<string | null>(null);

  const [confirmingMsg, setConfirmingMsg] = useState<SupportTicketRecord | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [confirmedIds, setConfirmedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (categoryDropdownRef.current && !categoryDropdownRef.current.contains(e.target as Node)) {
        setCategoryMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCategoryMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const loadAll = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) {
      setLoadingTickets(false);
      navigate('/account');
      return;
    }

    const userId = session.user.id;
    const explicitBizId = navContext?.businessId || urlBusinessId || null;
    const explicitScope: 'account' | 'business' | null =
      navContext?.scope === 'business' || urlScope === 'business' || explicitBizId
        ? 'business'
        : navContext?.scope === 'account' || urlScope === 'account'
          ? 'account'
          : null;

    const ticketsPromise = explicitScope
      ? getMySupportTickets({
          userId,
          scope: explicitScope,
          businessId: explicitScope === 'business' ? explicitBizId : null,
        })
      : null;

    const activePromise = loadActiveIdentityProfile(userId);

    if (ticketsPromise) {
      const list = await ticketsPromise;
      setTickets(list);
      setLoadingTickets(false);
      const unreadIds = list.filter((t) => t.unread_for_user).map((t) => t.id);
      if (unreadIds.length > 0) {
        supabase
          .from('user_support_messages')
          .update({ unread_for_user: false })
          .in('id', unreadIds)
          .then(() => dispatchNotificationsUpdated(), () => {});
      }
    }

    const active = await activePromise;
    let resolved: SupportIdentityState;

    if (explicitScope === 'business') {
      const bizMatch = active?.businessPage?.id === explicitBizId ? active.businessPage : null;
      let fallbackBizAvatar = navContext?.avatarUrl || bizMatch?.avatarUrl || '';
      let fallbackBizName = navContext?.name || urlBusinessName || bizMatch?.name || '';

      if ((!fallbackBizAvatar || !fallbackBizName) && explicitBizId) {
        const { data: bizRow } = await supabase
          .from('business_pages')
          .select('name, logo_url')
          .eq('id', explicitBizId)
          .maybeSingle();
        if (bizRow) {
          if (!fallbackBizName) fallbackBizName = bizRow.name || '';
          if (!fallbackBizAvatar) fallbackBizAvatar = bizRow.logo_url || '';
        }
      }

      resolved = {
        scope: 'business',
        userId,
        businessId: explicitBizId,
        name: fallbackBizName || active?.name || 'صفحة المنشأة',
        avatarUrl: fallbackBizAvatar || '',
      };
    } else if (explicitScope === 'account') {
      resolved = {
        scope: 'account',
        userId,
        businessId: null,
        name:
          navContext?.name ||
          (active?.scope === 'personal' ? active.name : '') ||
          session.user.user_metadata?.full_name ||
          'الحساب الشخصي',
        avatarUrl:
          navContext?.avatarUrl ||
          (active?.scope === 'personal' ? active.avatarUrl : '') ||
          session.user.user_metadata?.avatar_url ||
          '',
      };
    } else if (active) {
      resolved = {
        scope: active.scope === 'business' ? 'business' : 'account',
        userId: active.userId,
        businessId: active.businessId,
        name: active.name,
        avatarUrl: active.avatarUrl,
      };
    } else {
      resolved = {
        scope: 'account',
        userId,
        businessId: null,
        name: session.user.user_metadata?.full_name || 'الحساب الشخصي',
        avatarUrl: session.user.user_metadata?.avatar_url || '',
      };
    }

    setIdentity(resolved);

    if (!ticketsPromise) {
      const list = await getMySupportTickets({
        userId: resolved.userId,
        scope: resolved.scope,
        businessId: resolved.businessId,
      });
      setTickets(list);
      setLoadingTickets(false);
      const unreadIds = list.filter((t) => t.unread_for_user).map((t) => t.id);
      if (unreadIds.length > 0) {
        supabase
          .from('user_support_messages')
          .update({ unread_for_user: false })
          .in('id', unreadIds)
          .then(() => dispatchNotificationsUpdated(), () => {});
      }
    }
  }, [navigate, navContext?.avatarUrl, navContext?.businessId, navContext?.name, navContext?.scope, urlBusinessId, urlBusinessName, urlScope]);

  useEffect(() => {
    loadAll();
    const onIdChange = () => loadAll();
    window.addEventListener('yr-identity-change', onIdChange);
    return () => window.removeEventListener('yr-identity-change', onIdChange);
  }, [loadAll]);

  // سحب من اليسار إلى اليمين -> طلباتي | من اليمين إلى اليسار -> طلب جديد
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    const ignored = Boolean(target?.closest('textarea, input, [data-no-swipe="true"]')) || categoryMenuOpen;
    swipeRef.current = {
      startX: e.touches[0].clientX,
      startY: e.touches[0].clientY,
      ignored,
    };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const st = swipeRef.current;
    if (st.ignored) return;
    const dx = e.changedTouches[0].clientX - st.startX;
    const dy = e.changedTouches[0].clientY - st.startY;
    if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy) * 1.25) return;

    if (tab === 'new' && dx > 55) {
      setTab('tickets');
    } else if (tab === 'tickets' && dx < -55) {
      setTab('new');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setImageFile(f);
    setImagePreview(URL.createObjectURL(f));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) {
      yrToast.error('يرجى كتابة التفاصيل');
      return;
    }

    let userId = identity?.userId || '';
    if (!userId) {
      const { data: { session } } = await supabase.auth.getSession();
      userId = session?.user?.id || '';
    }
    if (!userId) {
      yrToast.error('يرجى تسجيل الدخول أولاً');
      navigate('/account');
      return;
    }

    setSending(true);
    try {
      let attachmentUrl: string | null = null;
      if (imageFile) {
        attachmentUrl = await uploadSupportAttachment(imageFile);
      }
      const currentScope = identity?.scope || (urlScope === 'business' || urlBusinessId ? 'business' : 'account');
      const res = await createSupportTicket({
        userId,
        userName: identity?.name || 'مستخدم',
        category,
        message,
        attachmentUrl,
        scope: currentScope,
        businessId: currentScope === 'business' ? (identity?.businessId || urlBusinessId || null) : null,
        businessName: currentScope === 'business' ? (identity?.name || urlBusinessName || null) : null,
        avatarUrl: identity?.avatarUrl || null,
      });
      if (!res.ok) {
        yrToast.error(res.error || 'تعذر الإرسال');
        return;
      }
      setMessage('');
      setImageFile(null);
      setImagePreview(null);
      setSent(true);
      yrToast.success('تم إرسال الطلب');
      setTimeout(async () => {
        setSent(false);
        setTab('tickets');
        await loadAll();
      }, 900);
    } catch (err: any) {
      yrToast.error(toArabicSupportError(err, 'حدث خطأ أثناء الإرسال'));
    } finally {
      setSending(false);
    }
  };

  const handleUserReply = async (ticketId: string) => {
    if (!identity?.userId) return;
    const text = (replyDrafts[ticketId] || '').trim();
    if (!text) return;
    setReplyingId(ticketId);
    const res = await addSupportTicketReply({
      ticketId,
      senderId: identity.userId,
      senderName: identity.name,
      senderRole: 'user',
      message: text,
    });
    setReplyingId(null);
    if (!res.ok) {
      yrToast.error(res.error || 'تعذر إرسال الرد');
      return;
    }
    setReplyDrafts((p) => ({ ...p, [ticketId]: '' }));
    yrToast.success('تم إرسال الرد');
    await loadAll();
  };

  const executeConfirmOwnership = async (msg: SupportTicketRecord) => {
    const claimId = msg.metadata?.claim_id;
    if (!claimId) {
      yrToast.error('معرف الطلب غير موجود');
      return;
    }
    setConfirmingId(msg.id);
    try {
      const { error } = await supabase.rpc('confirm_owner_identity', { p_claim_id: claimId });
      if (error) {
        yrToast.error(toArabicSupportError(error, 'تعذر تأكيد الملكية'));
        return;
      }
      setConfirmedIds((prev) => new Set([...prev, msg.id]));
      setConfirmingMsg(null);
      yrToast.success('تم تأكيد الملكية');
      await loadAll();
    } catch (err: any) {
      yrToast.error(toArabicSupportError(err, 'حدث خطأ غير متوقع'));
    } finally {
      setConfirmingId(null);
    }
  };

  const isBiz = identity?.scope === 'business' || urlScope === 'business' || Boolean(urlBusinessId);
  const selectedCategory = SUPPORT_CATEGORIES.find((c) => c.id === category) || SUPPORT_CATEGORIES[SUPPORT_CATEGORIES.length - 1];
  const displayName = identity?.name || urlBusinessName || (isBiz ? 'صفحة المنشأة' : 'الحساب الشخصي');
  const displayAvatar = identity?.avatarUrl || '';

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#171717]" dir="rtl">
      {/* رأس الصفحة مطابق لـ PremiumPage */}
      <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-md px-4 py-3 flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="w-9 h-9 rounded-full bg-[#1F2429] hover:bg-[#2A3036] text-[#171717] flex items-center justify-center shrink-0 transition cursor-pointer"
          aria-label="رجوع"
        >
          <ArrowRight className="w-[18px] h-[18px]" strokeWidth={2.2} />
        </button>
        <h1 className="font-black text-base text-[#171717] truncate">
          {isBiz ? 'دعم صفحة المنشأة' : 'الدعم الفني للحساب'}
        </h1>
      </div>

      {/* قسم الهيرو الوسطي بأيقونة دعم خضراء مجوّفة + الأفاتر الفوري */}
      <div className="text-center pt-2 pb-4 px-4">
        <svg viewBox="0 0 24 24" className="w-[54px] h-[54px] mx-auto mb-2.5" aria-hidden="true">
          <path
            fill="none"
            stroke="#10B981"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3 18v-6a9 9 0 0 1 18 0v6"
          />
          <path
            fill="none"
            stroke="#10B981"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"
          />
        </svg>

        <h2 className="text-lg sm:text-xl font-black mb-1.5">مركز دعم يمن ريتنج</h2>

        <div className="inline-flex items-center gap-2 px-3 py-1 mb-1.5 rounded-full bg-[#1F2429] text-[11px] font-bold text-[#171717] max-w-[90%]">
          <span className="w-5 h-5 rounded-full bg-black/50 overflow-hidden flex items-center justify-center shrink-0">
            {displayAvatar ? (
              <img src={displayAvatar} alt={displayName} className="w-full h-full object-cover" />
            ) : isBiz ? (
              <Building2 size={11} className="text-emerald-400" />
            ) : (
              <UserIcon size={11} className="text-emerald-400" />
            )}
          </span>
          <span className="truncate">{displayName}</span>
          <span className="text-[#4B5563] shrink-0">{isBiz ? '· منشأة' : '· حساب'}</span>
        </div>

        <p className="text-[#4B5563] text-[11.5px] max-w-xs mx-auto leading-relaxed">
          تواصل مباشرة مع فريق الدعم لمتابعة حسابك أو حل مشكلات منشأتك بسرعة.
        </p>
      </div>

      {/* التبويبات بأيقونات وشريط منزلق نحيف وطويل */}
      <div className="max-w-md mx-auto px-3.5">
        <div className="relative grid grid-cols-2">
          <button
            type="button"
            onClick={() => setTab('new')}
            className={`py-2.5 flex items-center justify-center gap-1.5 text-xs font-bold transition cursor-pointer ${
              tab === 'new' ? 'text-[#171717]' : 'text-[#6B7280]'
            }`}
          >
            <Edit3 size={13} />
            <span>طلب جديد</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('tickets')}
            className={`py-2.5 flex items-center justify-center gap-1.5 text-xs font-bold transition cursor-pointer ${
              tab === 'tickets' ? 'text-[#171717]' : 'text-[#6B7280]'
            }`}
          >
            <MessageSquare size={13} />
            <span>{tickets.length > 0 ? `طلباتي (${tickets.length})` : 'طلباتي'}</span>
          </button>

          {/* شريط منزلق أنحف وأطول يتحرك بسلاسة */}
          <div
            className={`pointer-events-none absolute bottom-0 right-0 w-1/2 flex justify-center transition-transform duration-300 ease-out ${
              tab === 'tickets' ? '-translate-x-full' : 'translate-x-0'
            }`}
          >
            <span className="h-[2px] w-[82%] bg-white rounded-full" />
          </div>
        </div>
      </div>

      {/* المحتوى بالتمرير الأفقي المتوافق مع العربية */}
      <div
        className="px-3.5 pt-4 pb-16 max-w-md mx-auto"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {tab === 'new' ? (
          sent ? (
            <div className="rounded-2xl p-8 bg-[#1F2429] border border-white/[0.06] text-center space-y-2">
              <CheckCircle2 className="w-9 h-9 text-emerald-400 mx-auto" />
              <p className="text-sm font-black text-[#171717]">تم إرسال طلبك بنجاح</p>
              <p className="text-xs text-[#4B5563]">سيتم إشعارك فور رد فريق الدعم</p>
            </div>
          ) : (
            <div className="space-y-4">
              <form onSubmit={handleSubmit} className="space-y-3.5">
                {/* قائمة منسدلة مخصصة برأس كامل وسطح أسود بارز بدون رمز V أبيض */}
                <div className="relative" ref={categoryDropdownRef} data-no-swipe="true">
                  <label className="block text-[11px] font-bold text-[#4B5563] mb-1.5">
                    حدد نوع المشكلة
                  </label>
                  <button
                    type="button"
                    onClick={() => setCategoryMenuOpen((v) => !v)}
                    aria-expanded={categoryMenuOpen}
                    className="w-full h-11 px-3.5 rounded-2xl bg-[#1F2429] border border-white/[0.08] shadow-md text-[#171717] text-xs font-bold flex items-center justify-between transition active:scale-[0.99] cursor-pointer"
                  >
                    <span className="truncate">{selectedCategory.label}</span>
                    <span className="w-6 h-6 rounded-full bg-black/75 border border-white/10 flex items-center justify-center shrink-0">
                      <svg
                        viewBox="0 0 10 6"
                        className={`w-2.5 h-2.5 text-[#374151] transition-transform ${categoryMenuOpen ? 'rotate-180' : ''}`}
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        <path d="M5 6L0 0h10L5 6z" />
                      </svg>
                    </span>
                  </button>

                  {categoryMenuOpen && (
                    <div className="absolute left-0 right-0 mt-1.5 z-30 rounded-2xl bg-[#090B0E] border border-[#E5E7EB] shadow-[0_18px_42px_rgba(0,0,0,0.95)] overflow-hidden">
                      <div className="px-3.5 py-2 bg-[#16181C] border-b border-white/[0.06] flex items-center justify-between">
                        <span className="text-[11px] font-black text-[#374151]">اختر نوع المشكلة</span>
                        <span className="w-2 h-2 rounded-full bg-emerald-400" />
                      </div>
                      <div className="py-1">
                        {SUPPORT_CATEGORIES.map((c) => {
                          const active = c.id === category;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => {
                                setCategory(c.id);
                                setCategoryMenuOpen(false);
                              }}
                              className={`w-full px-3.5 py-2.5 text-right text-xs font-bold flex items-center justify-between transition cursor-pointer ${
                                active
                                  ? 'bg-[#1F2429] text-[#171717]'
                                  : 'text-[#374151] hover:bg-white/[0.05]'
                              }`}
                            >
                              <span>{c.label}</span>
                              {active && <Check size={14} className="text-emerald-400 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* حقل كتابة التفاصيل بلون رمادي متناسق */}
                <div>
                  <label className="block text-[11px] font-bold text-[#4B5563] mb-1.5">
                    تفاصيل الطلب
                  </label>
                  <textarea
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="اكتب مشكلتك أو استفسارك هنا..."
                    className="w-full p-3.5 rounded-2xl bg-[#1F2429] border border-white/[0.06] focus:border-white/30 text-xs text-[#171717] placeholder-zinc-400 resize-none outline-none transition leading-relaxed"
                  />
                </div>

                {imagePreview && (
                  <div className="relative w-24 h-24 rounded-2xl overflow-hidden bg-[#1F2429] border border-white/[0.08]">
                    <img src={imagePreview} alt="مرفق" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => { setImageFile(null); setImagePreview(null); }}
                      aria-label="حذف الصورة"
                      className="absolute top-1.5 left-1.5 w-6 h-6 rounded-full bg-black/80 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  </div>
                )}

                {/* زر إرفاق الصورة بأيقونة بيضاء + زر إرسال متوازن */}
                <div className="flex items-center justify-between gap-2.5 pt-0.5">
                  <label className="h-9 px-4 rounded-full bg-[#1F2429] hover:bg-[#2A3036] border border-white/[0.06] text-[#171717] text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition active:scale-[0.98]">
                    <ImagePlus size={15} className="text-[#171717]" />
                    <span>إرفاق صورة</span>
                    <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                  </label>

                  <button
                    type="submit"
                    disabled={sending || !message.trim()}
                    className="h-9 px-6 rounded-full bg-[#C8102E] hover:bg-[#A30B24] text-white font-black text-xs inline-flex items-center justify-center gap-1.5 transition active:scale-[0.98] disabled:opacity-45 cursor-pointer"
                  >
                    <Send size={13} />
                    <span>{sending ? 'جاري الإرسال...' : 'إرسال'}</span>
                  </button>
                </div>
              </form>

              {/* معلومات احترافية أسفل الصفحة بخطوط صغيرة */}
              <div className="pt-4 space-y-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-black text-[#374151]">
                  <Shield size={13} className="text-emerald-400" />
                  <span>يمن ريتنج · مركز الدعم المعتمد</span>
                </div>
                <ul className="space-y-1.5">
                  <li className="flex items-center gap-2 text-[11px] text-[#4B5563]">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>استجابة ومتابعة مباشرة لطلبات الحسابات والمنشآت</span>
                  </li>
                  <li className="flex items-center gap-2 text-[11px] text-[#4B5563]">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>سرية كاملة لحماية بياناتك ومرفقات التحقق والملكية</span>
                  </li>
                  <li className="flex items-center gap-2 text-[11px] text-[#4B5563]">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>إشعارات فورية فور صدور أي رد من فريق الدعم الفني</span>
                  </li>
                </ul>
                <p className="text-[10px] text-[#6B7280] pt-1">
                  اسحب من اليسار إلى اليمين لعرض طلباتك السابقة
                </p>
              </div>
            </div>
          )
        ) : loadingTickets && tickets.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#4B5563]">جاري تحميل الطلبات...</div>
        ) : tickets.length === 0 ? (
          <div className="rounded-2xl p-8 bg-[#1F2429] border border-white/[0.06] text-center space-y-1.5">
            <p className="text-xs font-bold text-[#171717]">لا توجد طلبات مسجلة</p>
            <p className="text-[11px] text-[#4B5563]">اسحب من اليمين إلى اليسار لإرسال طلب جديد</p>
          </div>
        ) : (
          <div className="space-y-3">
            {tickets.map((t) => {
              const meta = t.metadata || {};
              const isOwnershipMsg = meta.type === 'ownership_confirmation';
              const isConfirmed = Boolean((t as any).is_confirmed) || confirmedIds.has(t.id);
              const catLabel = SUPPORT_CATEGORIES.find((c) => c.id === t.category)?.label || 'استفسار عام';
              const isReplied = Boolean(t.reply || t.replies.some((r) => r.sender_role === 'admin'));

              return (
                <div
                  key={t.id}
                  className="rounded-2xl p-3.5 sm:p-4 bg-[#1F2429] border border-white/[0.06] space-y-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-black/50 text-[11px] font-bold text-white">
                      {isOwnershipMsg && <Shield size={11} className="text-emerald-400" />}
                      <span>{isOwnershipMsg ? 'إشعار الإدارة' : catLabel}</span>
                    </span>
                    <span className={`inline-flex items-center gap-1 text-[11px] font-bold ${isReplied ? 'text-emerald-400' : 'text-[#4B5563]'}`}>
                      {isReplied ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                      <span>{isReplied ? 'تم الرد' : 'قيد المراجعة'} · {timeAgo(t.created_at)}</span>
                    </span>
                  </div>

                  <p className="text-xs text-[#374151] leading-relaxed whitespace-pre-wrap">{t.message}</p>

                  {t.attachment_url && (
                    <a href={t.attachment_url} target="_blank" rel="noreferrer" className="block w-36 rounded-xl overflow-hidden border border-white/[0.08]">
                      <img src={t.attachment_url} alt="مرفق" className="w-full h-24 object-cover" />
                    </a>
                  )}

                  {isOwnershipMsg && (
                    <div className="pt-1">
                      {isConfirmed ? (
                        <button
                          type="button"
                          onClick={() => navigate(`/owner?id=${meta.business_id}`)}
                          className="w-full h-9 rounded-full bg-[#C8102E] hover:bg-[#A30B24] text-white font-black text-xs flex items-center justify-center gap-1.5 transition active:scale-[0.98] cursor-pointer"
                        >
                          <Shield size={13} />
                          <span>إدارة الصفحة</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmingMsg(t)}
                          disabled={confirmingId === t.id}
                          className="w-full h-9 rounded-full bg-[#C8102E] hover:bg-[#A30B24] text-white font-black text-xs flex items-center justify-center gap-1.5 transition active:scale-[0.98] disabled:opacity-45 cursor-pointer"
                        >
                          <Check size={13} />
                          <span>نعم، أنا المالك الحقيقي</span>
                        </button>
                      )}
                    </div>
                  )}

                  {t.reply && t.replies.length === 0 && (
                    <div className="p-2.5 rounded-xl bg-black/45 border border-emerald-500/20 space-y-1">
                      <div className="text-[11px] font-bold text-emerald-400">فريق الدعم - يمن ريتنج</div>
                      <p className="text-[#374151] leading-relaxed">{t.reply}</p>
                    </div>
                  )}

                  {t.replies.length > 0 && (
                    <div className="space-y-2 pt-1">
                      {t.replies.map((rep) => (
                        <div
                          key={rep.id}
                          className={`p-2.5 rounded-xl ${
                            rep.sender_role === 'admin'
                              ? 'bg-black/45 border border-emerald-500/20'
                              : 'bg-black/30 border border-white/[0.05]'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-0.5">
                            <span className={`text-[11px] font-bold ${rep.sender_role === 'admin' ? 'text-emerald-400' : 'text-[#171717]'}`}>
                              {rep.sender_role === 'admin' ? 'فريق الدعم - يمن ريتنج' : rep.sender_name}
                            </span>
                            <span className="text-[10px] text-[#6B7280]">{timeAgo(rep.created_at)}</span>
                          </div>
                          <p className="text-[#374151] whitespace-pre-wrap">{rep.message}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {!isOwnershipMsg && (
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={replyDrafts[t.id] || ''}
                        onChange={(e) => setReplyDrafts((p) => ({ ...p, [t.id]: e.target.value }))}
                        placeholder="اكتب رداً لمتابعة المحادثة..."
                        className="flex-1 h-9 px-3.5 rounded-full bg-black/60 border border-white/[0.08] focus:border-white/30 text-xs text-white placeholder-zinc-500 outline-none transition"
                      />
                      <button
                        type="button"
                        disabled={replyingId === t.id || !(replyDrafts[t.id] || '').trim()}
                        onClick={() => handleUserReply(t.id)}
                        className="h-9 px-4 rounded-full bg-[#C8102E] hover:bg-[#A30B24] text-white font-black text-xs transition active:scale-[0.98] disabled:opacity-45 cursor-pointer shrink-0"
                      >
                        رد
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {confirmingMsg && (
        <div
          className="fixed inset-0 z-[220] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setConfirmingMsg(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs bg-[#1F2429] border border-white/[0.08] rounded-2xl p-4 space-y-3 text-center"
          >
            <h4 className="text-sm font-black text-[#171717]">تأكيد ملكية المنشأة</h4>
            <p className="text-xs text-[#4B5563]">هل تؤكد أنك المالك الحقيقي لهذه المنشأة؟</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => executeConfirmOwnership(confirmingMsg)}
                disabled={confirmingId === confirmingMsg.id}
                className="flex-1 h-9 rounded-full bg-[#C8102E] hover:bg-[#A30B24] text-white font-black text-xs cursor-pointer"
              >
                {confirmingId === confirmingMsg.id ? 'جاري التأكيد...' : 'نعم، أؤكد'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmingMsg(null)}
                className="flex-1 h-9 rounded-full bg-black/50 border border-white/10 hover:bg-white/10 text-white font-bold text-xs cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
