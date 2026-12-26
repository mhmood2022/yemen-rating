import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Send,
  MessageCircle,
  CheckCircle2,
  Clock,
  Shield,
  Check,
  ImagePlus,
  ExternalLink,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { timeAgo } from '../../pages/admin/community/shared/types';
import { useNavigate } from 'react-router-dom';
import { yrToast } from '../ui/Toast';
import { dispatchNotificationsUpdated } from '../../services/identityService';
import {
  addSupportTicketReply,
  createSupportTicket,
  getMySupportTickets,
  SUPPORT_CATEGORIES,
  SupportTicketRecord,
  uploadSupportAttachment,
} from '../../services/supportService';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  currentUser?: { id: string; name: string } | null;
  businessContext?: { id: string; name: string } | null;
}

export const SupportModal: React.FC<Props> = ({ isOpen, onClose, currentUser, businessContext = null }) => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'new' | 'history'>('new');
  const [category, setCategory] = useState('general');
  const [message, setMessage] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [myMessages, setMyMessages] = useState<SupportTicketRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [confirmingMsg, setConfirmingMsg] = useState<SupportTicketRecord | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [confirmedIds, setConfirmedIds] = useState<Set<string>>(new Set());
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const fetchMessages = useCallback(async () => {
    if (!currentUser?.id) return;
    setLoadingHistory(true);
    const list = await getMySupportTickets({
      userId: currentUser.id,
      scope: businessContext?.id ? 'business' : 'account',
      businessId: businessContext?.id || null,
    });
    setMyMessages(list);
    setLoadingHistory(false);
    const unreadIds = list.filter((t) => t.unread_for_user).map((t) => t.id);
    if (unreadIds.length > 0) {
      supabase
        .from('user_support_messages')
        .update({ unread_for_user: false })
        .in('id', unreadIds)
        .then(() => dispatchNotificationsUpdated(), () => {});
    }
  }, [currentUser?.id, businessContext?.id]);

  useEffect(() => {
    if (isOpen && activeTab === 'history' && currentUser?.id) {
      fetchMessages();
    }
  }, [isOpen, activeTab, currentUser?.id, fetchMessages]);

  if (!isOpen) return null;

  const handleSubmit = async () => {
    if (!message.trim() || !currentUser?.id) {
      yrToast.error('يرجى كتابة تفاصيل رسالتك');
      return;
    }
    setSending(true);
    try {
      let attachmentUrl: string | null = null;
      if (imageFile) {
        attachmentUrl = await uploadSupportAttachment(imageFile);
      }
      const res = await createSupportTicket({
        userId: currentUser.id,
        userName: currentUser.name || 'مستخدم',
        category,
        message,
        attachmentUrl,
        scope: businessContext?.id ? 'business' : 'account',
        businessId: businessContext?.id || null,
        businessName: businessContext?.name || null,
      });
      if (!res.ok) {
        yrToast.error(res.error || 'تعذر إرسال الرسالة');
        return;
      }
      setSent(true);
      setMessage('');
      setImageFile(null);
      setImagePreview(null);
      setTimeout(() => {
        setSent(false);
        setActiveTab('history');
        fetchMessages();
      }, 1200);
    } catch {
      yrToast.error('تعذر إرسال الرسالة، حاول مرة أخرى');
    } finally {
      setSending(false);
    }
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
        yrToast.error(error.message);
        return;
      }
      setConfirmedIds((prev) => new Set([...prev, msg.id]));
      setConfirmingMsg(null);
      yrToast.success('تم تأكيد الملكية بنجاح');
      await fetchMessages();
    } catch (err: any) {
      yrToast.error(err?.message || 'حدث خطأ غير متوقع');
    } finally {
      setConfirmingId(null);
    }
  };

  const handleReply = async (ticketId: string) => {
    if (!currentUser?.id) return;
    const text = (replyDrafts[ticketId] || '').trim();
    if (!text) return;
    const res = await addSupportTicketReply({
      ticketId,
      senderId: currentUser.id,
      senderName: businessContext?.name || currentUser.name || 'مستخدم',
      senderRole: 'user',
      message: text,
    });
    if (!res.ok) {
      yrToast.error(res.error || 'تعذر إرسال الرد');
      return;
    }
    setReplyDrafts((p) => ({ ...p, [ticketId]: '' }));
    yrToast.success('تم إرسال الرد');
    await fetchMessages();
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4" dir="rtl" onClick={onClose}>
      <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" />

      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-2xl p-5 space-y-4 shadow-2xl flex flex-col bg-black border border-[#2F3336]"
        style={{ maxHeight: '85vh' }}
      >
        <div className="flex items-center justify-between border-b border-[#2F3336] pb-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-[#E5B800]/15 border border-[#E5B800]/30 shrink-0">
              <MessageCircle className="w-4 h-4 text-[#E5B800]" />
            </div>
            <h3 className="text-sm font-black text-white truncate">
              {businessContext?.name ? `دعم المنشأة: ${businessContext.name}` : 'الدعم الفني للحساب'}
            </h3>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => { onClose(); navigate('/support'); }}
              title="فتح صفحة الدعم الكاملة"
              className="p-2 rounded-lg bg-[#16181C] text-[#E5B800] hover:bg-white/10"
            >
              <ExternalLink className="w-4 h-4" />
            </button>
            <button type="button" onClick={onClose} className="w-8 h-8 rounded-lg flex items-center justify-center bg-[#16181C]">
              <X className="w-4 h-4 text-white" />
            </button>
          </div>
        </div>

        <div className="flex bg-[#111] rounded-lg p-1 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('new')}
            className={`flex-1 py-1.5 text-xs font-bold rounded-md transition ${activeTab === 'new' ? 'bg-[#E5B800] text-black' : 'text-zinc-400'}`}
          >
            طلب جديد
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`flex-1 py-1.5 text-xs font-bold rounded-md transition ${activeTab === 'history' ? 'bg-[#E5B800] text-black' : 'text-zinc-400'}`}
          >
            الطلبات والردود
          </button>
        </div>

        <div className="flex-1 overflow-y-auto pr-1">
          {activeTab === 'new' ? (
            sent ? (
              <div className="text-center py-8 space-y-2">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                <p className="text-sm font-bold text-emerald-400">تم إرسال طلبك بنجاح</p>
                <p className="text-xs text-[#71767B]">سيصلك إشعار فور رد فريق الدعم</p>
              </div>
            ) : (
              <div className="space-y-3 pt-1">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-black border border-[#2F3336] text-xs text-white"
                >
                  {SUPPORT_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>

                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="اكتب تفاصيل المشكلة أو الاستفسار هنا..."
                  rows={4}
                  className="w-full bg-black border border-[#2F3336] rounded-xl p-3 text-xs text-white focus:outline-none focus:border-white resize-none"
                />

                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#16181C] border border-[#2F3336] text-xs font-bold text-white cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5 text-[#E5B800]" />
                    <span>إرفاق صورة</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) { setImageFile(f); setImagePreview(URL.createObjectURL(f)); }
                      }}
                    />
                  </label>
                  {imagePreview && <span className="text-[11px] text-emerald-400">تم اختيار صورة</span>}
                </div>

                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={sending || !message.trim()}
                  className="w-full h-10 rounded-xl font-black text-xs flex items-center justify-center gap-2 disabled:opacity-50 bg-[#E5B800] text-black"
                >
                  <Send className="w-4 h-4" />
                  <span>{sending ? 'جاري الإرسال...' : 'إرسال الطلب'}</span>
                </button>
              </div>
            )
          ) : (
            <div className="space-y-3 pt-1">
              {loadingHistory ? (
                <p className="text-center text-xs text-[#71767B]">جاري التحميل...</p>
              ) : myMessages.length === 0 ? (
                <p className="text-center py-8 text-xs text-[#71767B]">لم تقم بإرسال أي طلبات سابقة.</p>
              ) : (
                myMessages.map((msg) => {
                  const meta = msg.metadata || {};
                  const isOwnershipMsg = meta.type === 'ownership_confirmation';
                  const isConfirmed = Boolean((msg as any).is_confirmed) || confirmedIds.has(msg.id);

                  return (
                    <div key={msg.id} className="p-3 rounded-xl bg-[#0B0B0B] border border-[#2F3336] space-y-2 text-xs">
                      <div className="flex justify-between items-center">
                        <span className="font-bold text-white flex items-center gap-1">
                          {isOwnershipMsg && <Shield className="w-3.5 h-3.5 text-[#E5B800]" />}
                          <span>{isOwnershipMsg ? 'إشعار الإدارة' : 'رسالتك'}</span>
                        </span>
                        <span className="text-[10px] text-zinc-500">{timeAgo(msg.created_at)}</span>
                      </div>
                      <p className="text-zinc-200 whitespace-pre-wrap">{msg.message}</p>

                      {isOwnershipMsg && (
                        <div className="pt-1">
                          {isConfirmed ? (
                            <button
                              type="button"
                              onClick={() => { onClose(); navigate(`/owner?id=${meta.business_id}`); }}
                              className="w-full py-2 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 bg-emerald-500 text-black"
                            >
                              <Shield className="w-3.5 h-3.5" />
                              <span>إدارة الصفحة</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmingMsg(msg)}
                              disabled={confirmingId === msg.id}
                              className="w-full py-2 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 bg-[#E5B800] text-black disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>نعم، أنا المالك الحقيقي</span>
                            </button>
                          )}
                        </div>
                      )}

                      {msg.reply && msg.replies.length === 0 && (
                        <div className="p-2.5 rounded-lg bg-black border border-[#2F3336] space-y-1">
                          <span className="text-[11px] font-bold text-[#E5B800]">فريق الدعم - يمن ريتنج</span>
                          <p className="text-zinc-300">{msg.reply}</p>
                        </div>
                      )}

                      {msg.replies.map((r) => (
                        <div key={r.id} className="p-2.5 rounded-lg bg-black border border-[#2F3336] space-y-1">
                          <span className="text-[11px] font-bold text-[#E5B800]">
                            {r.sender_role === 'admin' ? 'فريق الدعم - يمن ريتنج' : r.sender_name}
                          </span>
                          <p className="text-zinc-300">{r.message}</p>
                        </div>
                      ))}

                      {!msg.reply && msg.replies.length === 0 && !isOwnershipMsg && (
                        <div className="flex items-center gap-1 text-[11px] text-[#E5B800]">
                          <Clock className="w-3.5 h-3.5" />
                          <span>قيد المراجعة...</span>
                        </div>
                      )}

                      {!isOwnershipMsg && (
                        <div className="flex gap-1.5 pt-1">
                          <input
                            type="text"
                            value={replyDrafts[msg.id] || ''}
                            onChange={(e) => setReplyDrafts((p) => ({ ...p, [msg.id]: e.target.value }))}
                            placeholder="رد لمتابعة المحادثة..."
                            className="flex-1 px-2.5 py-1.5 rounded-lg bg-black border border-[#2F3336] text-white outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleReply(msg.id)}
                            className="px-3 py-1.5 rounded-lg bg-[#E5B800] text-black font-black"
                          >
                            إرسال
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      {confirmingMsg && (
        <div className="fixed inset-0 z-[220] bg-black/80 flex items-center justify-center p-4" onClick={() => setConfirmingMsg(null)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-xs bg-[#111] border border-[#2F3336] rounded-2xl p-4 space-y-3 text-center">
            <h4 className="text-sm font-black text-white">تأكيد ملكية المنشأة</h4>
            <p className="text-xs text-[#71767B]">هل تؤكد أنك المالك الحقيقي لهذه المنشأة؟</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => executeConfirmOwnership(confirmingMsg)}
                disabled={confirmingId === confirmingMsg.id}
                className="flex-1 py-2 rounded-xl bg-[#E5B800] text-black font-black text-xs"
              >
                {confirmingId === confirmingMsg.id ? 'جاري التأكيد...' : 'نعم، أؤكد'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmingMsg(null)}
                className="flex-1 py-2 rounded-xl bg-black border border-[#2F3336] text-white font-bold text-xs"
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
