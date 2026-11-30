import { getSupabaseAdmin, getSupabaseAnonClient, readJsonBody, requireAuthenticatedUser } from '../_lib/supabaseAdmin.js';

export default async function handler(req, res) {
  try {
    const supabaseAdmin = getSupabaseAdmin();
    const supabaseAnon = getSupabaseAnonClient();
    const user = await requireAuthenticatedUser(req, supabaseAdmin);

    if (req.method === 'GET') {
      const { data, error } = await supabaseAdmin
        .from('user_passkeys')
        .select('id, credential_id, device_label, backed_up, created_at, last_used_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return res.status(200).json({ devices: data || [] });
    }

    if (req.method === 'DELETE') {
      const body = await readJsonBody(req);
      const passkeyId = String(body.id || '').trim();
      const currentPassword = String(body.currentPassword || '');
      if (!passkeyId) return res.status(400).json({ error: 'معرف الجهاز مطلوب' });
      if (!currentPassword) return res.status(400).json({ error: 'يرجى تأكيد كلمة المرور الحالية قبل إلغاء الجهاز' });

      const { data: authUserRes } = await supabaseAdmin.auth.admin.getUserById(user.id);
      const authEmail = authUserRes?.user?.email;
      if (!authEmail) {
        return res.status(400).json({ error: 'لا يمكن حذف وسيلة الدخول قبل تعيين بريد/كلمة مرور صالحة للحساب' });
      }

      const { error: verifyErr } = await supabaseAnon.auth.signInWithPassword({
        email: authEmail,
        password: currentPassword,
      });
      if (verifyErr) {
        return res.status(401).json({ error: 'كلمة المرور الحالية غير صحيحة' });
      }

      const { data: deleted, error: delErr } = await supabaseAdmin
        .from('user_passkeys')
        .delete()
        .eq('id', passkeyId)
        .eq('user_id', user.id)
        .select('id')
        .maybeSingle();

      if (delErr) throw delErr;
      if (!deleted) return res.status(404).json({ error: 'الجهاز غير موجود' });
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message || 'تعذر إدارة الأجهزة' });
  }
}
