import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowRight, Search, Send, Settings, Mail, Lock, CheckCheck, Building2, Plus, X, ArrowLeftRight } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { VerifiedBadge } from '../components/common/VerifiedBadge';
import { MobileBottomNav } from '../components/navigation/MobileBottomNav';
import { yrToast } from '../components/ui/Toast';
import { ActiveIdentityProfile, ActiveIdentityScope, loadActiveIdentityProfile, setSavedIdentityScope } from '../services/identityService';
import {
  DmEntity, DmMessage, DmParticipant, DmThread,
  checkCanSendDm, fetchDmConversation, fetchDmThreads,
  getMsgReceiverKey, getMsgSenderKey, hydrateDmEntities,
  makeEntityKey, searchDmRecipients, sendDirectMessage, translateDmError,
} from '../services/dmService';

const formatTimeAgo = (iso: string) => {
  try {
    const d = new Date(iso);
    const today = new Date();
    if (d.toDateString() === today.toDateString()) return d.toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' });
    const yest = new Date();
    yest.setDate(today.getDate() - 1);
    if (d.toDateString() === yest.toDateString()) return 'أمس';
    return d.toLocaleDateString('ar-YE', { month: 'short', day: 'numeric' });
  } catch { return ''; }
};

const formatClock = (iso: string) => {
  try { return new Date(iso).toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' }); }
  catch { return ''; }
};

const getDayLabel = (iso: string) => {
  try {
    const d = new Date(iso);
    const today = new Date();
    const yest = new Date();
    yest.setDate(today.getDate() - 1);
    if (d.toDateString() === today.toDateString()) return 'اليوم';
    if (d.toDateString() === yest.toDateString()) return 'أمس';
    return d.toLocaleDateString('ar-YE', { year: 'numeric', month: 'short', day: 'numeric' });
  } catch { return ''; }
};

export const MessagesPage: React.FC = () => {
  const navigate = useNavigate();
  const { userId: paramUserId } = useParams<{ userId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryWith = searchParams.get('with') || paramUserId || '';
  const queryScope: ActiveIdentityScope = searchParams.get('scope') === 'business' ? 'business' : 'personal';
  const queryBizId = searchParams.get('biz') || null;

  const [identity, setIdentity] = useState<ActiveIdentityProfile | null>(null);
  const [myId, setMyId] = useState('');
  const [loading, setLoading] = useState(true);
  const [threads, setThreads] = useState<DmThread[]>([]);
  const [filterText, setFilterText] = useState('');
  const [activePartner, setActivePartner] = useState<DmParticipant | null>(null);
  const [messages, setMessages] = useState<DmMessage[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [canSend, setCanSend] = useState<{ allowed: boolean; reason?: string }>({ allowed: true });
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [recipientQuery, setRecipientQuery] = useState('');
  const [recipientResults, setRecipientResults] = useState<DmParticipant[]>([]);
  const [searchingRecipients, setSearchingRecipients] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const myEntity: DmEntity = identity
    ? { scope: identity.scope, userId: identity.userId, businessId: identity.businessId }
    : { scope: 'personal', userId: myId, businessId: null };

  const loadInbox = useCallback(async (me: DmEntity) => {
    const list = await fetchDmThreads(me);
    setThreads(list);
    return list;
  }, []);

  const openChatWith = useCallback(async (partner: DmParticipant, me: DmEntity) => {
    setActivePartner(partner);
    setChatLoading(true);
    const pEntity: DmEntity = { scope: partner.scope, userId: partner.id, businessId: partner.businessId || null };
    const [perm, conv] = await Promise.all([checkCanSendDm(pEntity, me), fetchDmConversation(me, pEntity)]);
    setCanSend(perm);
    setMessages(conv);
    setChatLoading(false);
    setThreads((prev) => prev.map((t) => (t.partnerKey === partner.key ? { ...t, unreadCount: 0 } : t)));
    setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'auto' }), 60);
  }, []);

  const refreshIdentityAndInbox = useCallback(async () => {
    setLoading(true);
    const { data: { session } } = await supabase.auth.getSession();
    const uid = session?.user?.id || '';
    setMyId(uid);
    if (!uid) { setIdentity(null); setLoading(false); return; }
    const activeProf = await loadActiveIdentityProfile(uid);
    setIdentity(activeProf);
    const me: DmEntity = activeProf
      ? { scope: activeProf.scope, userId: activeProf.userId, businessId: activeProf.businessId }
      : { scope: 'personal', userId: uid, businessId: null };
    const list = await loadInbox(me);
    if (queryWith) {
      const targetEntity: DmEntity = { scope: queryScope, userId: queryWith, businessId: queryBizId };
      const targetKey = makeEntityKey(targetEntity.scope, targetEntity.userId, targetEntity.businessId);
      const myKey = makeEntityKey(me.scope, me.userId, me.businessId);
      if (targetKey !== myKey) {
        const fromThread = list.find((t) => t.partnerKey === targetKey)?.partner;
        if (fromThread) await openChatWith(fromThread, me);
        else {
          const map = await hydrateDmEntities([targetEntity]);
          if (map[targetKey]) await openChatWith(map[targetKey], me);
        }
      }
    }
    setLoading(false);
  }, [queryWith, queryScope, queryBizId, loadInbox, openChatWith]);

  useEffect(() => {
    void refreshIdentityAndInbox();
    const onIdChange = () => { setActivePartner(null); void refreshIdentityAndInbox(); };
    window.addEventListener('yr-identity-change', onIdChange);
    return () => window.removeEventListener('yr-identity-change', onIdChange);
  }, [refreshIdentityAndInbox]);

  useEffect(() => {
    if (!myId) return;
    const myKey = makeEntityKey(myEntity.scope, myEntity.userId, myEntity.businessId);
    const channel = supabase
      .channel(`messages-page-${myKey}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'direct_messages' }, async (payload) => {
        const msg = payload.new as DmMessage;
        const sk = getMsgSenderKey(msg);
        const rk = getMsgReceiverKey(msg);
        if (sk !== myKey && rk !== myKey) return;
        if (activePartner && ((sk === myKey && rk === activePartner.key) || (sk === activePartner.key && rk === myKey))) {
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
          if (rk === myKey && !msg.is_read) void supabase.from('direct_messages').update({ is_read: true }).eq('id', msg.id);
          setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
        }
        await loadInbox(myEntity);
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'direct_messages' }, (payload) => {
        const updated = payload.new as DmMessage;
        setMessages((prev) => prev.map((m) => (m.id === updated.id ? { ...m, is_read: updated.is_read } : m)));
        setThreads((prev) => prev.map((t) => (t.lastMessage.id === updated.id ? { ...t, lastMessage: { ...t.lastMessage, is_read: updated.is_read } } : t)));
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [myId, myEntity.scope, myEntity.userId, myEntity.businessId, activePartner, loadInbox]);

  useEffect(() => {
    if (!isNewModalOpen || !myId) return;
    const q = recipientQuery.trim();
    if (!q) { setRecipientResults([]); return; }
    const timer = setTimeout(async () => {
      setSearchingRecipients(true);
      setRecipientResults(await searchDmRecipients(q, myEntity));
      setSearchingRecipients(false);
    }, 250);
    return () => clearTimeout(timer);
  }, [recipientQuery, isNewModalOpen, myId, myEntity.scope, myEntity.businessId]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePartner || !myId || !draft.trim() || sending || !canSend.allowed) return;
    setSending(true);
    try {
      const targetEntity: DmEntity = { scope: activePartner.scope, userId: activePartner.id, businessId: activePartner.businessId || null };
      const saved = await sendDirectMessage(myEntity, targetEntity, draft.trim());
      setDraft('');
      setMessages((prev) => (prev.some((m) => m.id === saved.id) ? prev : [...prev, saved]));
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
      void loadInbox(myEntity);
    } catch (err: any) {
      yrToast.error(translateDmError(err?.message));
    } finally { setSending(false); }
  };

  const filteredThreads = threads.filter((t) => {
    const q = filterText.trim().toLowerCase();
    return !q || t.partner.name.toLowerCase().includes(q) || t.partner.username.toLowerCase().includes(q) || t.lastMessage.content.toLowerCase().includes(q);
  });

  if (!loading && !myId) {
    return (
      <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center p-6 text-center pb-24" dir="rtl">
        <div className="w-14 h-14 rounded-full bg-[#1B2026] flex items-center justify-center mb-4"><Mail size={24} className="text-white" /></div>
        <h1 className="text-base font-bold mb-1">الرسائل الخاصة</h1>
        <p className="text-xs text-[#71767B] mb-5 max-w-xs">يرجى تسجيل الدخول للوصول إلى محادثاتك الخاصة مع المستخدمين والمنشآت.</p>
        <button type="button" onClick={() => navigate('/account')} className="px-6 py-2.5 rounded-full bg-white text-black font-bold text-sm cursor-pointer">تسجيل الدخول</button>
        <MobileBottomNav />
      </div>
    );
  }

  if (activePartner) {
    const myKey = makeEntityKey(myEntity.scope, myEntity.userId, myEntity.businessId);
    return (
      <div className="fixed inset-0 bg-black text-white flex flex-col z-40" dir="rtl">
        <div className="h-14 px-3.5 border-b border-white/[0.08] bg-black/95 backdrop-blur-md flex items-center gap-2.5 shrink-0">
          <button type="button" onClick={() => {
            setActivePartner(null);
            if (searchParams.has('with')) { searchParams.delete('with'); searchParams.delete('scope'); searchParams.delete('biz'); setSearchParams(searchParams, { replace: true }); }
            else if (paramUserId) navigate('/messages', { replace: true });
          }} className="w-9 h-9 rounded-full bg-[#1B2026] hover:bg-[#272D35] text-white flex items-center justify-center cursor-pointer shrink-0"><ArrowRight size={19} /></button>
          <button type="button" onClick={() => activePartner.scope === 'business' && activePartner.businessId ? navigate(`/business-page/${activePartner.businessId}`) : navigate(`/u/${activePartner.username}`)} className="flex items-center gap-2.5 min-w-0 text-right cursor-pointer">
            <div className="w-9 h-9 rounded-full bg-[#1B2026] overflow-hidden flex items-center justify-center shrink-0">
              {activePartner.avatarUrl ? <img src={activePartner.avatarUrl} alt={activePartner.name} className="w-full h-full object-cover" /> : <span className="text-sm font-bold">{activePartner.name?.[0] || '؟'}</span>}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1 min-w-0">
                <span className="text-sm font-bold text-white truncate">{activePartner.name}</span>
                {activePartner.verificationType !== 'none' && <VerifiedBadge type={activePartner.verificationType as any} size={14} />}
                {activePartner.scope === 'business' && <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-white/10 text-white/90 text-[9.5px] font-bold shrink-0"><Building2 size={9} /><span>منشأة</span></span>}
              </div>
              <p className="text-[11px] text-[#71767B] truncate" dir="ltr">@{activePartner.username}</p>
            </div>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2">
          {chatLoading ? (
            <div className="h-full flex items-center justify-center"><div className="w-6 h-6 rounded-full border-2 border-white/20 border-t-white animate-spin" /></div>
          ) : messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-2">
              <div className="w-14 h-14 rounded-full bg-[#1B2026] overflow-hidden flex items-center justify-center">
                {activePartner.avatarUrl ? <img src={activePartner.avatarUrl} alt={activePartner.name} className="w-full h-full object-cover" /> : <span className="text-xl font-bold">{activePartner.name?.[0] || '؟'}</span>}
              </div>
              <p className="text-sm font-bold">{activePartner.name}</p>
              <p className="text-xs text-[#71767B]">ابدأ المراسلة الخاصة مع {activePartner.name}</p>
            </div>
          ) : (
            messages.map((m, idx) => {
              const mine = getMsgSenderKey(m) === myKey;
              const dayLabel = getDayLabel(m.created_at);
              const showDate = idx === 0 || dayLabel !== getDayLabel(messages[idx - 1].created_at);
              return (
                <React.Fragment key={m.id}>
                  {showDate && <div className="flex justify-center py-1.5"><span className="px-3 py-0.5 rounded-full bg-[#1B2026] text-[#9CA3AF] text-[10.5px] font-medium">{dayLabel}</span></div>}
                  <div className={`flex items-end gap-2 ${mine ? 'justify-start' : 'justify-end'}`}>
                    {!mine && (
                      <div className="w-7 h-7 rounded-full bg-[#1B2026] overflow-hidden flex items-center justify-center shrink-0 mb-0.5">
                        {activePartner.avatarUrl ? <img src={activePartner.avatarUrl} alt={activePartner.name} className="w-full h-full object-cover" /> : <span className="text-[10px] font-bold">{activePartner.name?.[0] || '؟'}</span>}
                      </div>
                    )}
                    <div className={`max-w-[78%] px-3.5 py-2 rounded-2xl text-[13px] leading-relaxed break-words shadow-sm ${mine ? 'bg-white text-black font-medium rounded-br-[4px]' : 'bg-[#1B2026] text-white rounded-bl-[4px]'}`}>
                      <p className="whitespace-pre-wrap">{m.content}</p>
                      <div className={`flex items-center gap-1 mt-1 text-[10px] justify-end ${mine ? 'text-zinc-500' : 'text-[#9CA3AF]'}`}>
                        <span className="tabular-nums">{formatClock(m.created_at)}</span>
                        {mine && <CheckCheck size={14} strokeWidth={2.5} className={m.is_read ? 'text-[#E0A100]' : 'text-zinc-400'} />}
                      </div>
                    </div>
                  </div>
                </React.Fragment>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        <div className="px-3 py-2.5 border-t border-white/[0.08] bg-black shrink-0 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
          {!canSend.allowed ? (
            <div className="flex items-center justify-center gap-2 py-2 px-3 rounded-2xl bg-[#1B2026] text-xs text-[#9CA3AF] text-center"><Lock size={14} className="text-white shrink-0" /><span>{canSend.reason}</span></div>
          ) : (
            <form onSubmit={handleSend} className="flex items-center gap-2">
              <input type="text" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="اكتب رسالة..." className="flex-1 min-w-0 bg-[#1B2026] border border-transparent focus:border-white/30 rounded-full px-4 py-2.5 text-[13px] text-white placeholder-[#71767B] outline-none" />
              <button type="submit" disabled={sending || !draft.trim()} className="w-10 h-10 rounded-full bg-white hover:bg-zinc-200 text-black flex items-center justify-center shrink-0 disabled:opacity-40 cursor-pointer transition"><Send size={16} /></button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-white pb-28" dir="rtl">
      <div className="sticky top-0 z-30 bg-black/95 backdrop-blur-md border-b border-white/[0.08] px-4 h-14 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button type="button" onClick={() => navigate(-1)} className="w-9 h-9 rounded-full bg-[#1B2026] hover:bg-[#272D35] text-white flex items-center justify-center cursor-pointer shrink-0"><ArrowRight size={19} /></button>
          <div className="w-8 h-8 rounded-full bg-[#1B2026] overflow-hidden flex items-center justify-center shrink-0">
            {identity?.avatarUrl ? <img src={identity.avatarUrl} alt={identity.name} className="w-full h-full object-cover" /> : <span className="text-xs font-bold">{identity?.name?.[0] || 'ي'}</span>}
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-black truncate">الرسائل الخاصة</h1>
            {identity && <p className="text-[10.5px] text-[#71767B] truncate">{identity.scope === 'business' ? `صندوق المنشأة: ${identity.name}` : `الحساب الشخصي: ${identity.name}`}</p>}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {identity?.hasBusinessPage && (
            <button type="button" onClick={() => setSavedIdentityScope(identity.scope === 'business' ? 'personal' : 'business')} className="px-2.5 py-1.5 rounded-full bg-[#1B2026] hover:bg-[#272D35] text-[10.5px] font-bold text-white flex items-center gap-1 cursor-pointer" title="تبديل الهوية">
              <ArrowLeftRight size={12} className="text-white" /><span>{identity.scope === 'business' ? 'الشخصي' : 'المنشأة'}</span>
            </button>
          )}
          <button type="button" onClick={() => navigate('/settings')} className="w-9 h-9 rounded-full bg-[#1B2026] hover:bg-[#272D35] text-white flex items-center justify-center cursor-pointer" title="إعدادات الخصوصية"><Settings size={17} /></button>
        </div>
      </div>

      <div className="px-4 py-2.5 border-b border-white/[0.06]">
        <div className="flex items-center gap-2 bg-[#1B2026] border border-transparent focus-within:border-white/30 rounded-full px-3.5 py-2">
          <Search size={15} className="text-[#71767B] shrink-0" />
          <input type="text" value={filterText} onChange={(e) => setFilterText(e.target.value)} placeholder="ابحث في الرسائل الخاصة..." className="flex-1 bg-transparent text-xs text-white placeholder-[#71767B] outline-none" />
        </div>
      </div>

      {loading ? (
        <div className="py-20 flex justify-center"><div className="w-6 h-6 rounded-full border-2 border-white/20 border-t-white animate-spin" /></div>
      ) : filteredThreads.length === 0 ? (
        <div className="py-20 px-6 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-[#1B2026] flex items-center justify-center mx-auto"><Mail size={22} className="text-white" /></div>
          <p className="text-sm font-bold">لا توجد رسائل خاصة لهذه الهوية بعد</p>
          <button type="button" onClick={() => setIsNewModalOpen(true)} className="px-5 py-2 rounded-full bg-white text-black text-xs font-bold cursor-pointer">بدء رسالة جديدة</button>
        </div>
      ) : (
        <div className="divide-y divide-white/[0.06]">
          {filteredThreads.map((t) => {
            const myKey = makeEntityKey(myEntity.scope, myEntity.userId, myEntity.businessId);
            const sentByMe = getMsgSenderKey(t.lastMessage) === myKey;
            return (
              <button key={t.partnerKey} type="button" onClick={() => void openChatWith(t.partner, myEntity)} className="w-full px-4 py-3 flex items-center gap-3 hover:bg-white/[0.03] transition text-right cursor-pointer">
                <div className="w-11 h-11 rounded-full bg-[#1B2026] overflow-hidden flex items-center justify-center shrink-0">
                  {t.partner.avatarUrl ? <img src={t.partner.avatarUrl} alt={t.partner.name} className="w-full h-full object-cover" /> : <span className="text-base font-bold">{t.partner.name?.[0] || '؟'}</span>}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 min-w-0">
                      <span className="text-[13.5px] font-bold truncate">{t.partner.name}</span>
                      {t.partner.verificationType !== 'none' && <VerifiedBadge type={t.partner.verificationType as any} size={13} />}
                      {t.partner.scope === 'business' && <span className="px-1.5 py-0.5 rounded-full bg-white/10 text-white/90 text-[9px] font-bold shrink-0">منشأة</span>}
                    </div>
                    <span className="text-[11px] text-[#71767B] shrink-0">{formatTimeAgo(t.lastMessage.created_at)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <div className="flex items-center gap-1 min-w-0 flex-1">
                      {sentByMe && <CheckCheck size={14} strokeWidth={2.4} className={`shrink-0 ${t.lastMessage.is_read ? 'text-[#E0A100]' : 'text-[#71767B]'}`} />}
                      <p className={`text-xs truncate ${t.unreadCount > 0 ? 'text-white font-bold' : 'text-[#71767B]'}`}>{t.lastMessage.content}</p>
                    </div>
                    {t.unreadCount > 0 && <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-white text-black text-[10px] font-black flex items-center justify-center shrink-0">{t.unreadCount}</span>}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* زر + الأبيض العائم أسفل الشاشة بنمط واتساب */}
      <button
        type="button"
        onClick={() => setIsNewModalOpen(true)}
        className="fixed bottom-20 left-4 z-40 w-[54px] h-[54px] rounded-2xl bg-white hover:bg-zinc-200 active:scale-95 text-black flex items-center justify-center shadow-lg shadow-black/70 transition cursor-pointer"
        title="رسالة جديدة"
      >
        <Plus size={24} strokeWidth={2.3} />
      </button>

      {isNewModalOpen && (
        <div className="fixed inset-0 z-[200] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setIsNewModalOpen(false)} dir="rtl">
          <div className="w-full sm:max-w-md h-[75dvh] sm:h-[500px] bg-black border-t sm:border border-white/[0.12] rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-4 h-12 border-b border-white/[0.08]">
              <h2 className="text-sm font-bold">رسالة جديدة</h2>
              <button type="button" onClick={() => setIsNewModalOpen(false)} className="p-1.5 text-[#71767B] hover:text-white cursor-pointer"><X size={17} /></button>
            </div>
            <div className="p-3 border-b border-white/[0.06]">
              <div className="flex items-center gap-2 bg-[#1B2026] border border-transparent focus-within:border-white/30 rounded-full px-3.5 py-2">
                <Search size={15} className="text-[#71767B]" />
                <input type="text" autoFocus value={recipientQuery} onChange={(e) => setRecipientQuery(e.target.value)} placeholder="ابحث بالاسم أو @المعرّف أو اسم المنشأة..." className="flex-1 bg-transparent text-xs text-white placeholder-[#71767B] outline-none" />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-white/[0.05]">
              {searchingRecipients ? <div className="py-10 text-center text-xs text-[#71767B]">جاري البحث...</div>
                : recipientResults.length === 0 ? <div className="py-10 text-center text-xs text-[#71767B]">{recipientQuery.trim() ? 'لا توجد نتائج مطابقة' : 'اكتب اسم مستخدم أو منشأة للمراسلة'}</div>
                : recipientResults.map((r) => (
                  <button key={r.key} type="button" onClick={() => { setIsNewModalOpen(false); setRecipientQuery(''); void openChatWith(r, myEntity); }} className="w-full px-4 py-3 flex items-center gap-3 hover:bg-white/[0.04] transition text-right cursor-pointer">
                    <div className="w-10 h-10 rounded-full bg-[#1B2026] overflow-hidden flex items-center justify-center shrink-0">
                      {r.avatarUrl ? <img src={r.avatarUrl} alt={r.name} className="w-full h-full object-cover" /> : <span className="text-sm font-bold">{r.name?.[0] || '؟'}</span>}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="text-xs font-bold truncate">{r.name}</span>
                        {r.verificationType !== 'none' && <VerifiedBadge type={r.verificationType as any} size={12} />}
                        {r.scope === 'business' && <span className="px-1.5 py-0.5 rounded-full bg-white/10 text-white/90 text-[9px] font-bold shrink-0">منشأة</span>}
                      </div>
                      <p className="text-[11px] text-[#71767B] truncate" dir="ltr">@{r.username}</p>
                    </div>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}
      <MobileBottomNav />
    </div>
  );
};
