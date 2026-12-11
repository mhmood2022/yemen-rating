import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Send, Lock, CheckCheck, MessageSquare, Building2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { loadActiveIdentityProfile, ActiveIdentityScope } from '../../services/identityService';
import {
  DmEntity, DmMessage, checkCanSendDm, fetchDmConversation,
  getMsgReceiverKey, getMsgSenderKey, hydrateDmEntities,
  makeEntityKey, sendDirectMessage, translateDmError,
} from '../../services/dmService';

interface DirectMessageSheetProps {
  isOpen: boolean;
  onClose: () => void;
  currentUserId: string;
  targetUserId: string;
  targetBusinessId?: string | null;
  targetName: string;
  targetUsername?: string;
  targetAvatar?: string;
  targetVerified?: string;
  targetType?: ActiveIdentityScope;
  onToast?: (msg: string) => void;
}

const formatDmTime = (iso: string) => {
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

export const DirectMessageSheet: React.FC<DirectMessageSheetProps> = ({
  isOpen, onClose, currentUserId, targetUserId, targetBusinessId = null,
  targetName, targetUsername, targetAvatar, targetVerified, targetType = 'personal', onToast,
}) => {
  const navigate = useNavigate();
  const [senderEntity, setSenderEntity] = useState<DmEntity>({ scope: 'personal', userId: currentUserId, businessId: null });
  const [resolvedAvatar, setResolvedAvatar] = useState(targetAvatar || '');
  const [resolvedName, setResolvedName] = useState(targetName || '');
  const [messages, setMessages] = useState<DmMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [canSend, setCanSend] = useState<{ allowed: boolean; reason?: string }>({ allowed: true });
  const endRef = useRef<HTMLDivElement>(null);

  const targetEntity: DmEntity = {
    scope: targetType,
    userId: targetUserId,
    businessId: targetType === 'business' ? (targetBusinessId || null) : null,
  };

  useEffect(() => {
    setResolvedAvatar(targetAvatar || '');
    setResolvedName(targetName || '');
  }, [targetAvatar, targetName]);

  useEffect(() => {
    if (!isOpen || !currentUserId || !targetUserId) return;
    let active = true;
    setLoading(true);
    let channel: ReturnType<typeof supabase.channel> | null = null;

    (async () => {
      const activeId = await loadActiveIdentityProfile(currentUserId);
      const me: DmEntity = activeId
        ? { scope: activeId.scope, userId: activeId.userId, businessId: activeId.businessId }
        : { scope: 'personal', userId: currentUserId, businessId: null };
      if (!active) return;
      setSenderEntity(me);

      const tEntity: DmEntity = {
        scope: targetType,
        userId: targetUserId,
        businessId: targetType === 'business' ? (targetBusinessId || null) : null,
      };
      const tKey = makeEntityKey(tEntity.scope, tEntity.userId, tEntity.businessId);
      const mKey = makeEntityKey(me.scope, me.userId, me.businessId);

      const [perm, conv, hydrated] = await Promise.all([
        checkCanSendDm(tEntity, me),
        mKey === tKey ? Promise.resolve([]) : fetchDmConversation(me, tEntity),
        !targetAvatar ? hydrateDmEntities([tEntity]) : Promise.resolve({} as any),
      ]);
      if (!active) return;

      if (hydrated[tKey]) {
        if (!targetAvatar && hydrated[tKey].avatarUrl) setResolvedAvatar(hydrated[tKey].avatarUrl);
        if (!targetName && hydrated[tKey].name) setResolvedName(hydrated[tKey].name);
      }

      setCanSend(perm);
      setMessages(conv);
      setLoading(false);
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'auto' }), 60);

      if (mKey !== tKey) {
        channel = supabase
          .channel(`dm-sheet-${mKey}-${tKey}`)
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'direct_messages' }, (payload) => {
            const msg = payload.new as DmMessage;
            const sk = getMsgSenderKey(msg);
            const rk = getMsgReceiverKey(msg);
            if (!((sk === mKey && rk === tKey) || (sk === tKey && rk === mKey))) return;
            setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
            if (rk === mKey && !msg.is_read) {
              void supabase.from('direct_messages').update({ is_read: true }).eq('id', msg.id);
            }
            setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
          })
          .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'direct_messages' }, (payload) => {
            const updated = payload.new as DmMessage;
            setMessages((prev) => prev.map((m) => (m.id === updated.id ? { ...m, is_read: updated.is_read } : m)));
          })
          .subscribe();
      }
    })();

    return () => {
      active = false;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [isOpen, currentUserId, targetUserId, targetBusinessId, targetType, targetAvatar, targetName]);

  if (!isOpen) return null;

  const myKey = makeEntityKey(senderEntity.scope, senderEntity.userId, senderEntity.businessId);
  const isSame = myKey === makeEntityKey(targetEntity.scope, targetEntity.userId, targetEntity.businessId);

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!text.trim() || sending || !canSend.allowed) return;
    setSending(true);
    try {
      const saved = await sendDirectMessage(senderEntity, targetEntity, text.trim());
      setText('');
      setMessages((prev) => (prev.some((m) => m.id === saved.id) ? prev : [...prev, saved]));
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    } catch (err: any) {
      onToast?.(translateDmError(err?.message));
    } finally {
      setSending(false);
    }
  };

  const inboxUrl = isSame
    ? '/messages'
    : `/messages?with=${targetUserId}&scope=${targetType}${targetBusinessId ? `&biz=${targetBusinessId}` : ''}`;

  return (
    <div className="fixed inset-0 z-[220] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose} dir="rtl">
      <div className="w-full sm:max-w-md h-[84dvh] sm:h-[580px] bg-black border-t sm:border border-white/[0.12] rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl" onClick={(e) => e.stopPropagation()}>
        {/* هيدر المحادثة */}
        <div className="flex items-center justify-between gap-2 px-3.5 h-14 border-b border-white/[0.08] bg-black shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button type="button" onClick={onClose} className="w-8 h-8 rounded-full bg-[#1B2026] hover:bg-[#272D35] text-white flex items-center justify-center cursor-pointer shrink-0">
              <ArrowRight size={17} />
            </button>
            <div className="w-9 h-9 rounded-full bg-[#1B2026] overflow-hidden flex items-center justify-center shrink-0">
              {resolvedAvatar ? <img src={resolvedAvatar} alt={resolvedName} className="w-full h-full object-cover" /> : <span className="text-sm font-bold text-white">{resolvedName?.[0] || '؟'}</span>}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1 min-w-0">
                <span className="text-[13.5px] font-bold text-white truncate">{resolvedName || 'مستخدم'}</span>
                {targetVerified && targetVerified !== 'none' && <VerifiedBadge type={targetVerified as any} size={14} />}
                {targetType === 'business' && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-white/10 text-white/90 text-[9.5px] font-bold shrink-0">
                    <Building2 size={9} /><span>منشأة</span>
                  </span>
                )}
              </div>
              {targetUsername && <p className="text-[11px] text-[#71767B] truncate" dir="ltr">@{targetUsername}</p>}
            </div>
          </div>
          <button type="button" onClick={() => { onClose(); navigate(inboxUrl); }} className="px-2.5 py-1.5 rounded-full bg-[#1B2026] hover:bg-[#272D35] text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer shrink-0">
            <MessageSquare size={12} className="text-white" /><span>الرسائل</span>
          </button>
        </div>

        {/* منطقة الرسائل بنمط واتساب */}
        <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2 bg-black">
          {loading ? (
            <div className="h-full flex items-center justify-center"><div className="w-6 h-6 rounded-full border-2 border-white/20 border-t-white animate-spin" /></div>
          ) : isSame ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-3">
              <p className="text-sm font-bold text-white">{targetType === 'business' ? 'هذه صفحتك التجارية الخاصة' : 'هذا حسابك الشخصي'}</p>
              <p className="text-xs text-[#71767B]">افتح صندوق الرسائل لمشاهدة الرسائل الواردة لهذه الهوية والرد عليها.</p>
              <button type="button" onClick={() => { onClose(); navigate('/messages'); }} className="px-5 py-2 rounded-full bg-white text-black text-xs font-bold cursor-pointer">فتح صندوق الرسائل</button>
            </div>
          ) : messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-2">
              <div className="w-12 h-12 rounded-full bg-[#1B2026] overflow-hidden flex items-center justify-center">
                {resolvedAvatar ? <img src={resolvedAvatar} alt={resolvedName} className="w-full h-full object-cover" /> : <span className="text-lg font-bold text-white">{resolvedName?.[0] || '؟'}</span>}
              </div>
              <p className="text-sm font-bold text-white">{resolvedName}</p>
              {targetUsername && <p className="text-xs text-[#71767B]" dir="ltr">@{targetUsername}</p>}
              <p className="text-xs text-[#71767B] pt-1">ابدأ محادثة خاصة مباشرة الآن</p>
            </div>
          ) : (
            messages.map((m, idx) => {
              const mine = getMsgSenderKey(m) === myKey;
              const dayLabel = getDayLabel(m.created_at);
              const prevDayLabel = idx > 0 ? getDayLabel(messages[idx - 1].created_at) : '';
              const showDate = idx === 0 || dayLabel !== prevDayLabel;
              return (
                <React.Fragment key={m.id}>
                  {showDate && (
                    <div className="flex justify-center py-1.5">
                      <span className="px-3 py-0.5 rounded-full bg-[#1B2026] text-[#9CA3AF] text-[10.5px] font-medium">
                        {dayLabel}
                      </span>
                    </div>
                  )}
                  <div className={`flex items-end gap-2 ${mine ? 'justify-start' : 'justify-end'}`}>
                    {!mine && (
                      <div className="w-6 h-6 rounded-full bg-[#1B2026] overflow-hidden flex items-center justify-center shrink-0 mb-0.5">
                        {resolvedAvatar ? <img src={resolvedAvatar} alt={resolvedName} className="w-full h-full object-cover" /> : <span className="text-[10px] font-bold text-white">{resolvedName?.[0] || '؟'}</span>}
                      </div>
                    )}
                    <div
                      className={`max-w-[78%] px-3.5 py-2 rounded-2xl text-[13px] leading-relaxed break-words shadow-sm ${
                        mine
                          ? 'bg-white text-black font-medium rounded-br-[4px]'
                          : 'bg-[#1B2026] text-white rounded-bl-[4px]'
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{m.content}</p>
                      <div className={`flex items-center gap-1 mt-1 text-[10px] ${mine ? 'text-zinc-500 justify-end' : 'text-[#9CA3AF] justify-end'}`}>
                        <span className="tabular-nums">{formatDmTime(m.created_at)}</span>
                        {mine && (
                          <CheckCheck
                            size={14}
                            strokeWidth={2.5}
                            className={m.is_read ? 'text-[#E0A100]' : 'text-zinc-400'}
                          />
                        )}
                      </div>
                    </div>
                  </div>
                </React.Fragment>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        {!isSame && (
          <div className="px-3 py-2.5 border-t border-white/[0.08] bg-black shrink-0">
            {!canSend.allowed ? (
              <div className="flex items-center justify-center gap-2 py-2 px-3 rounded-2xl bg-[#1B2026] text-xs text-[#9CA3AF] text-center">
                <Lock size={14} className="text-white shrink-0" /><span>{canSend.reason}</span>
              </div>
            ) : (
              <form onSubmit={handleSend} className="flex items-center gap-2">
                <input type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder="اكتب رسالة..." className="flex-1 min-w-0 bg-[#1B2026] border border-transparent focus:border-white/30 rounded-full px-4 py-2.5 text-[13px] text-white placeholder-[#71767B] outline-none" />
                <button type="submit" disabled={sending || !text.trim()} className="w-10 h-10 rounded-full bg-white hover:bg-zinc-200 text-black flex items-center justify-center shrink-0 disabled:opacity-40 cursor-pointer transition"><Send size={16} /></button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
