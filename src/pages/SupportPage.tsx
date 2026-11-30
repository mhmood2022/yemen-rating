import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Headphones,
  Send,
  ImagePlus,
  CheckCircle2,
  Clock,
  Building2,
  User as UserIcon,
  MessageSquare,
  X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  ActiveIdentityProfile,
  loadActiveIdentityProfile,
  setSavedIdentityScope,
} from '../services/identityService';
import {
  addSupportTicketReply,
  createSupportTicket,
  getMySupportTickets,
  SUPPORT_CATEGORIES,
  SupportTicketRecord,
  uploadSupportAttachment,
} from '../services/supportService';
import { yrToast } from '../components/ui/Toast';
import { timeAgo } from './admin/community/shared/types';

export const SupportPage: React.FC = () => {
  const navigate = useNavigate();
  const [identity, setIdentity] = useState<ActiveIdentityProfile | null>(null);
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'new' | 'tickets'>('new');

  const [category, setCategory] = useState('general');
  const [message, setMessage] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyingId, setReplyingId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) {
      setLoading(false);
      navigate('/account');
      return;
    }

    const active = await loadActiveIdentityProfile(session.user.id);
    setIdentity(active);
    if (active) {
      const list = await getMySupportTickets({
        userId: active.userId,
        scope: active.scope === 'business' ? 'business' : 'account',
        businessId: active.businessId,
      });
      setTickets(list);
    }
    setLoading(false);
  }, [navigate]);

  useEffect(() => {
    loadAll();
    const onIdChange = () => loadAll();
    window.addEventListener('yr-identity-change', onIdChange);
    return () => window.removeEventListener('yr-identity-change', onIdChange);
  }, [loadAll]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setImageFile(f);
    setImagePreview(URL.createObjectURL(f));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identity || !message.trim()) {
      yrToast.error('يرجى كتابة تفاصيل المشكلة');
      return;
    }
    setSending(true);
    try {
      let attachmentUrl: string | null = null;
      if (imageFile) {
        attachmentUrl = await uploadSupportAttachment(imageFile);
      }
      const res = await createSupportTicket({
        userId: identity.userId,
        userName: identity.name,
        category,
        message,
        attachmentUrl,
        scope: identity.scope === 'business' ? 'business' : 'account',
        businessId: identity.businessId,
        businessName: identity.scope === 'business' ? identity.name : null,
      });
      if (!res.ok) {
        yrToast.error(res.error || 'تعذر إرسال الطلب');
        return;
      }
      setMessage('');
      setImageFile(null);
      setImagePreview(null);
      yrToast.success('تم إرسال طلب الدعم بنجاح');
      setTab('tickets');
      await loadAll();
    } catch (err: any) {
      yrToast.error(err?.message || 'حدث خطأ أثناء الإرسال');
    } finally {
      setSending(false);
    }
  };

  const handleUserReply = async (ticketId: string) => {
    if (!identity) return;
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
    yrToast.success('تم إرسال ردك');
    await loadAll();
  };

  const isBiz = identity?.scope === 'business';

  return (
    <div className="min-h-screen bg-black text-white pb-24" dir="rtl">
      <header className="sticky top-0 z-20 bg-black/90 backdrop-blur-md border-b border-[#2F3336]/60 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="رجوع"
            className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center transition"
          >
            <ArrowRight size={19} />
          </button>
          <div className="min-w-0">
            <h1 className="text-base font-black text-white truncate">التواصل والدعم الفني</h1>
            <p className="text-[11px] text-[#71767B] truncate">
              {isBiz ? `طلبات النشاط التجاري: ${identity?.name}` : `طلبات الحساب الشخصي: ${identity?.name || ''}`}
            </p>
          </div>
        </div>
        <Headphones size={18} className="text-[#FFC500]" />
      </header>

      <main className="max-w-xl mx-auto p-4 space-y-4">
        {identity && (
          <div className="p-3 rounded-2xl bg-[#0B0B0B] border border-[#2F3336] flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              {isBiz ? <Building2 size={15} className="text-[#FFC500] shrink-0" /> : <UserIcon size={15} className="text-[#FFC500] shrink-0" />}
              <span className="font-bold text-white truncate">
                {isBiz ? `إرسال كـ: ${identity.name}` : `إرسال كـ: ${identity.name} (شخصي)`}
              </span>
            </div>
            {identity.hasBusinessPage && (
              <button
                type="button"
                onClick={() => setSavedIdentityScope(isBiz ? 'personal' : 'business')}
                className="px-3 py-1 rounded-full bg-[#16181C] border border-[#2F3336] text-[11px] font-bold text-white shrink-0"
              >
                {isBiz ? 'التبديل للشخصي' : 'التبديل للتجاري'}
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 bg-[#111] rounded-xl p-1 border border-[#2F3336]">
          <button
            type="button"
            onClick={() => setTab('new')}
            className={`py-2 text-xs font-black rounded-lg transition ${tab === 'new' ? 'bg-[#FFC500] text-black' : 'text-zinc-400'}`}
          >
            طلب دعم جديد
          </button>
          <button
            type="button"
            onClick={() => setTab('tickets')}
            className={`py-2 text-xs font-black rounded-lg transition ${tab === 'tickets' ? 'bg-[#FFC500] text-black' : 'text-zinc-400'}`}
          >
            طلباتي السابقة ({tickets.length})
          </button>
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-[#71767B]">جاري التحميل...</div>
        ) : tab === 'new' ? (
          <form onSubmit={handleSubmit} className="p-4 rounded-2xl bg-[#0B0B0B] border border-[#2F3336] space-y-3.5 text-xs">
            <div>
              <label className="block font-bold text-white mb-1.5">نوع المشكلة أو الطلب</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-black border border-[#2F3336] text-white"
              >
                {SUPPORT_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-white mb-1.5">تفاصيل المشكلة</label>
              <textarea
                rows={5}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="اشرح مشكلتك أو استفسارك بوضوح..."
                className="w-full p-3 rounded-xl bg-black border border-[#2F3336] focus:border-white text-white resize-none outline-none"
              />
            </div>

            <div className="space-y-2">
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#16181C] border border-[#2F3336] hover:border-white cursor-pointer font-bold text-white">
                <ImagePlus size={15} className="text-[#FFC500]" />
                <span>إرفاق صورة (اختياري)</span>
                <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
              </label>

              {imagePreview && (
                <div className="relative w-32 h-32 rounded-xl overflow-hidden border border-[#2F3336]">
                  <img src={imagePreview} alt="" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => { setImageFile(null); setImagePreview(null); }}
                    className="absolute top-1 left-1 w-6 h-6 rounded-full bg-black/80 text-white flex items-center justify-center"
                  >
                    <X size={13} />
                  </button>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={sending || !message.trim()}
              className="w-full py-3 rounded-xl bg-[#FFC500] text-black font-black text-sm flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Send size={15} />
              <span>{sending ? 'جاري الإرسال...' : 'إرسال الطلب'}</span>
            </button>
          </form>
        ) : tickets.length === 0 ? (
          <div className="py-14 text-center text-xs text-[#71767B]">لا توجد طلبات دعم مسجلة لهذه الهوية.</div>
        ) : (
          <div className="space-y-3">
            {tickets.map((t) => {
              const catLabel = SUPPORT_CATEGORIES.find((c) => c.id === t.category)?.label || 'استفسار عام';
              const isReplied = Boolean(t.reply || t.replies.some((r) => r.sender_role === 'admin'));
              return (
                <div key={t.id} className="p-4 rounded-2xl bg-[#0B0B0B] border border-[#2F3336] space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#16181C] border border-[#2F3336] text-[11px] font-bold text-[#FFC500]">
                      {catLabel}
                    </span>
                    <span className={`inline-flex items-center gap-1 text-[11px] font-bold ${isReplied ? 'text-emerald-400' : 'text-amber-300'}`}>
                      {isReplied ? <CheckCircle2 size={13} /> : <Clock size={13} />}
                      <span>{isReplied ? 'تم الرد' : 'قيد المراجعة'} • {timeAgo(t.created_at)}</span>
                    </span>
                  </div>

                  <p className="text-zinc-200 leading-relaxed whitespace-pre-wrap">{t.message}</p>

                  {t.attachment_url && (
                    <a href={t.attachment_url} target="_blank" rel="noreferrer" className="block w-40 rounded-xl overflow-hidden border border-[#2F3336]">
                      <img src={t.attachment_url} alt="مرفق" className="w-full h-28 object-cover" />
                    </a>
                  )}

                  {t.reply && t.replies.length === 0 && (
                    <div className="p-3 rounded-xl bg-black border border-emerald-500/30 space-y-1">
                      <div className="font-bold text-[#FFC500]">فريق الدعم - يمن ريتنج</div>
                      <p className="text-zinc-200 leading-relaxed">{t.reply}</p>
                    </div>
                  )}

                  {t.replies.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-[#2F3336]/60">
                      {t.replies.map((rep) => (
                        <div
                          key={rep.id}
                          className={`p-3 rounded-xl border ${
                            rep.sender_role === 'admin'
                              ? 'bg-black border-emerald-500/30'
                              : 'bg-[#111] border-[#2F3336]'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className={`font-bold ${rep.sender_role === 'admin' ? 'text-[#FFC500]' : 'text-white'}`}>
                              {rep.sender_role === 'admin' ? 'فريق الدعم - يمن ريتنج' : rep.sender_name}
                            </span>
                            <span className="text-[10px] text-[#71767B]">{timeAgo(rep.created_at)}</span>
                          </div>
                          <p className="text-zinc-200 whitespace-pre-wrap">{rep.message}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={replyDrafts[t.id] || ''}
                      onChange={(e) => setReplyDrafts((p) => ({ ...p, [t.id]: e.target.value }))}
                      placeholder="اكتب رداً لمتابعة المحادثة..."
                      className="flex-1 px-3 py-2 rounded-xl bg-black border border-[#2F3336] focus:border-white text-white outline-none"
                    />
                    <button
                      type="button"
                      disabled={replyingId === t.id || !(replyDrafts[t.id] || '').trim()}
                      onClick={() => handleUserReply(t.id)}
                      className="px-3.5 py-2 rounded-xl bg-[#FFC500] text-black font-black flex items-center gap-1 disabled:opacity-50"
                    >
                      <MessageSquare size={13} />
                      <span>رد</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
};
