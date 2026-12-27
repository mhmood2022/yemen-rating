import { supabase } from '../lib/supabase';
import { YRBusiness } from '../types/database.types';

export const fetchBusinesses = async (categorySlug?: string): Promise<YRBusiness[]> => {
  try {
    let categoryId: string | null = null;
    if (categorySlug) {
      const { data: category } = await supabase
        .from('categories')
        .select('id')
        .eq('slug', categorySlug)
        .maybeSingle();
      if (!category?.id) return [];
      categoryId = category.id;
    }

    let query = supabase
      .from('businesses')
      .select('*')
      .order('created_at', { ascending: false });

    if (categoryId) {
      query = query.eq('category_id', categoryId);
    }

    const { data, error } = await query;

    if (error) {
      console.error('Supabase fetch error:', error);
      return [];
    }
    return (data || []).filter((b: any) => !b.is_hidden && String(b.status || '').toLowerCase() !== 'hidden');
  } catch (err) {
    console.error('Database connection error:', err);
    return [];
  }
};

export const sendLeadRequest = async (data: {
  business_id: string;
  service_requested: string;
  details: string;
  budget_estimation?: string;
  preferred_contact_method?: string;
  requester_name?: string;
  requester_phone?: string;
}): Promise<{ success: boolean; message?: string }> => {
  try {
    const { data: authRes } = await supabase.auth.getUser();
    const uid = authRes?.user?.id;
    if (!uid) {
      return { success: false, message: 'يرجى تسجيل الدخول أولاً لإرسال طلب عرض السعر.' };
    }

    const { data: biz } = await supabase
      .from('businesses')
      .select('owner_id, name')
      .eq('id', data.business_id)
      .maybeSingle();

    const rfqRes = await supabase.from('factory_rfq_requests').insert({
      business_id: data.business_id,
      requester_user_id: uid,
      requester_name: data.requester_name || authRes.user?.email || 'عميل',
      requester_phone: data.requester_phone || data.preferred_contact_method || '',
      product_name: data.service_requested,
      quantity_text: data.budget_estimation || 'حسب العرض',
      notes: data.details,
      status: 'new',
    });

    if (biz?.owner_id && biz.owner_id !== uid) {
      await supabase.from('direct_messages').insert({
        sender_id: uid,
        receiver_id: biz.owner_id,
        content: `طلب عرض سعر: ${data.service_requested}\nالتفاصيل: ${data.details}${data.budget_estimation ? `\nالميزانية: ${data.budget_estimation}` : ''}`,
      });
    }

    if (rfqRes.error && !biz?.owner_id) {
      return { success: false, message: rfqRes.error.message };
    }
    return { success: true, message: 'تم إرسال طلبك الحقيقي بنجاح إلى صاحب النشاط!' };
  } catch (err: any) {
    return { success: false, message: err?.message || 'تعذر إرسال الطلب' };
  }
};

export const sendMessageToBusiness = async (data: {
  business_id: string;
  sender_name: string;
  sender_phone: string;
  subject?: string;
  message: string;
}): Promise<{ success: boolean; message?: string }> => {
  try {
    const { data: authRes } = await supabase.auth.getUser();
    const uid = authRes?.user?.id;
    if (!uid) {
      return { success: false, message: 'يرجى تسجيل الدخول لإرسال رسالة مباشرة.' };
    }

    const { data: biz, error: bizErr } = await supabase
      .from('businesses')
      .select('owner_id, name')
      .eq('id', data.business_id)
      .maybeSingle();

    if (bizErr || !biz?.owner_id) {
      return { success: false, message: 'هذا النشاط غير مرتبط بحساب مالك لاستقبال الرسائل المباشرة.' };
    }

    if (biz.owner_id === uid) {
      return { success: false, message: 'لا يمكنك إرسال رسالة لنشاطك الخاص.' };
    }

    const body = [
      data.subject ? `الموضوع: ${data.subject}` : '',
      `المرسل: ${data.sender_name} (${data.sender_phone})`,
      data.message,
    ]
      .filter(Boolean)
      .join('\n');

    const { error } = await supabase.from('direct_messages').insert({
      sender_id: uid,
      receiver_id: biz.owner_id,
      content: body,
    });

    if (error) return { success: false, message: error.message };
    return { success: true, message: 'تم إرسال رسالتك إلى صندوق التاجر بنجاح!' };
  } catch (err: any) {
    return { success: false, message: err?.message || 'تعذر إرسال الرسالة' };
  }
};
