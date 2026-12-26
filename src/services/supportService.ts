import { supabase } from '../lib/supabase';
import { uploadSocialImage } from './socialService';
import { toArabicMarketError } from '../components/common/XMarketUI';

export interface SupportReplyRecord {
  id: string;
  ticket_id: string;
  sender_id: string | null;
  sender_role: 'user' | 'admin';
  sender_name: string;
  message: string;
  attachment_url?: string | null;
  created_at: string;
}

export interface SupportTicketRecord {
  id: string;
  user_id: string;
  user_name: string;
  message: string;
  reply?: string | null;
  replied_at?: string | null;
  status: string;
  category: string;
  attachment_url?: string | null;
  scope: 'account' | 'business';
  business_id?: string | null;
  business_name?: string | null;
  unread_for_user?: boolean;
  metadata?: Record<string, any>;
  created_at: string;
  updated_at?: string;
  replies: SupportReplyRecord[];
}

export const SUPPORT_CATEGORIES = [
  { id: 'account', label: 'مشكلة في الحساب أو الدخول' },
  { id: 'verification', label: 'التوثيق والاشتراكات' },
  { id: 'payments', label: 'المدفوعات وإثبات التحويل' },
  { id: 'business', label: 'إدارة النشاط التجاري' },
  { id: 'community', label: 'المنشورات والبلاغات' },
  { id: 'technical', label: 'عطل تقني في التطبيق' },
  { id: 'general', label: 'استفسار عام' },
];

export function toArabicSupportError(err: any, fallback = 'تعذر إتمام العملية، يرجى المحاولة مرة أخرى'): string {
  const raw = typeof err === 'string' ? err : (err?.message || err?.error_description || '');
  const low = String(raw || '').toLowerCase();
  if (low.includes('admin_requests_reference_number_key') || (low.includes('duplicate key') && low.includes('reference_number'))) {
    return 'حدث تعارض مؤقت في رقم الطلب المرجعي، يرجى المحاولة مرة أخرى';
  }
  return toArabicMarketError(err, fallback);
}

export async function uploadSupportAttachment(file: File): Promise<string> {
  return uploadSocialImage(file, 'support');
}

export async function getMySupportTickets(params: {
  userId: string;
  scope: 'account' | 'business';
  businessId?: string | null;
}): Promise<SupportTicketRecord[]> {
  if (!params.userId) return [];
  const { data: tickets, error } = await supabase
    .from('user_support_messages')
    .select('*')
    .eq('user_id', params.userId)
    .order('created_at', { ascending: false });

  if (error || !tickets) return [];

  const scoped = tickets.filter((m: any) => {
    const meta = m?.metadata || {};
    const mScope = m?.scope || meta?.scope;
    const mBizId = m?.business_id || meta?.business_id;
    const isBiz =
      mScope === 'business' ||
      Boolean(mBizId) ||
      String(m?.message || '').includes('[بلاغ من لوحة المالك]') ||
      String(m?.message || '').includes('[دعم المنشأة');

    if (params.scope === 'business') {
      if (!isBiz) return false;
      if (params.businessId) {
        return mBizId === params.businessId || String(m?.message || '').includes(`(${params.businessId})`);
      }
      return true;
    }
    return !isBiz;
  });

  const ticketIds = scoped.map((t: any) => t.id);
  let repliesMap = new Map<string, SupportReplyRecord[]>();
  if (ticketIds.length > 0) {
    const { data: repRows } = await supabase
      .from('support_ticket_replies')
      .select('*')
      .in('ticket_id', ticketIds)
      .order('created_at', { ascending: true });

    (repRows || []).forEach((r: any) => {
      const arr = repliesMap.get(r.ticket_id) || [];
      arr.push(r as SupportReplyRecord);
      repliesMap.set(r.ticket_id, arr);
    });
  }

  return scoped.map((m: any) => ({
    ...m,
    category: m.category || m.metadata?.category || 'general',
    attachment_url: m.attachment_url || m.metadata?.attachment_url || null,
    scope: (m.scope || m.metadata?.scope || 'account') === 'business' ? 'business' : 'account',
    business_id: m.business_id || m.metadata?.business_id || null,
    business_name: m.business_name || m.metadata?.business_name || null,
    replies: repliesMap.get(m.id) || [],
  }));
}

export async function createSupportTicket(params: {
  userId: string;
  userName: string;
  category: string;
  message: string;
  attachmentUrl?: string | null;
  scope: 'account' | 'business';
  businessId?: string | null;
  businessName?: string | null;
  avatarUrl?: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  if (!params.userId || !params.message.trim()) {
    return { ok: false, error: 'يرجى كتابة تفاصيل المشكلة' };
  }

  const meta = {
    scope: params.scope,
    category: params.category,
    ...(params.avatarUrl ? { avatar_url: params.avatarUrl } : {}),
    ...(params.attachmentUrl ? { attachment_url: params.attachmentUrl } : {}),
    ...(params.scope === 'business' && params.businessId
      ? { business_id: params.businessId, business_name: params.businessName || '' }
      : {}),
  };

  const payload: Record<string, any> = {
    user_id: params.userId,
    user_name: params.scope === 'business' ? (params.businessName || params.userName) : params.userName,
    message: params.message.trim(),
    status: 'PENDING',
    category: params.category,
    attachment_url: params.attachmentUrl || null,
    scope: params.scope,
    business_id: params.scope === 'business' ? (params.businessId || null) : null,
    business_name: params.scope === 'business' ? (params.businessName || null) : null,
    metadata: meta,
  };

  const { error } = await supabase.from('user_support_messages').insert(payload);
  if (error) {
    const errText = String(error.message || '').toLowerCase();
    const isMissingColumnError =
      error.code === '42703' ||
      error.code === 'PGRST204' ||
      errText.includes('could not find the') ||
      (errText.includes('column') && errText.includes('does not exist'));

    if (!isMissingColumnError) {
      console.error('[Support] createSupportTicket error:', error);
      return { ok: false, error: toArabicSupportError(error, 'تعذر إرسال الطلب') };
    }

    // Fallback compatibility only if new columns aren't migrated yet
    const { error: fallbackErr } = await supabase.from('user_support_messages').insert({
      user_id: params.userId,
      user_name: payload.user_name,
      message: payload.message,
      status: 'PENDING',
      metadata: meta,
    });
    if (fallbackErr) {
      console.error('[Support] createSupportTicket fallback error:', fallbackErr);
      return { ok: false, error: toArabicSupportError(fallbackErr, 'تعذر إرسال الطلب') };
    }
  }
  return { ok: true };
}

export async function addSupportTicketReply(params: {
  ticketId: string;
  senderId: string;
  senderName: string;
  senderRole: 'user' | 'admin';
  message: string;
  attachmentUrl?: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  if (!params.ticketId || !params.message.trim()) {
    return { ok: false, error: 'يرجى كتابة نص الرد' };
  }
  const { error } = await supabase.from('support_ticket_replies').insert({
    ticket_id: params.ticketId,
    sender_id: params.senderId,
    sender_role: params.senderRole,
    sender_name: params.senderName,
    message: params.message.trim(),
    attachment_url: params.attachmentUrl || null,
  });

  if (error) {
    return { ok: false, error: 'تعذر إرسال الرد (تأكد من تحديث جداول الدعم في قاعدة البيانات)' };
  }
  if (params.senderRole === 'user') {
    await supabase
      .from('user_support_messages')
      .update({ status: 'PENDING', updated_at: new Date().toISOString() })
      .eq('id', params.ticketId);
  }
  return { ok: true };
}
