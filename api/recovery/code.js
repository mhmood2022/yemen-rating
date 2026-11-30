import { getSupabaseAdmin, getSupabaseAnonClient, readJsonBody, requireAuthenticatedUser, getClientIp } from '../_lib/supabaseAdmin.js';
import { ensureFixedRecoveryCode, decryptRecoveryCode, normalizeYemeniPhone } from '../_lib/crypto.js';
import { checkRateLimit, clearRateLimit } from '../_lib/rateLimit.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const supabaseAnon = getSupabaseAnonClient();
    const user = await requireAuthenticatedUser(req, supabaseAdmin);
    const body = await readJsonBody(req);
    const ip = getClientIp(req);

    const currentPassword = String(body.currentPassword || '');
    if (!currentPassword) {
      return res.status(400).json({ error: 'يرجى إدخال كلمة المرور الحالية للتحقق' });
    }

    const rl = await checkRateLimit(supabaseAdmin, `viewrec:${user.id}:${ip}`, 5, 10 * 60 * 1000);
    if (!rl.allowed) {
      return res.status(429).json({ error: `تم تجاوز محاولات التحقق، انتظر ${rl.retryMinutes} دقيقة` });
    }

    const { data: authData } = await supabaseAdmin.auth.admin.getUserById(user.id);
    const authEmail = authData?.user?.email;
    if (!authEmail) {
      return res.status(400).json({ error: 'لا يدعم هذا الحساب التحقق بكلمة المرور؛ عيّن كلمة مرور أولاً من الإعدادات' });
    }

    const { error: verifyErr } = await supabaseAnon.auth.signInWithPassword({
      email: authEmail,
      password: currentPassword,
    });

    if (verifyErr) {
      return res.status(401).json({ error: 'كلمة المرور غير صحيحة' });
    }

    await clearRateLimit(supabaseAdmin, `viewrec:${user.id}:${ip}`);

    const { data: prof } = await supabaseAdmin
      .from('profiles')
      .select('normalized_phone, phone')
      .eq('id', user.id)
      .maybeSingle();

    const normPhone = prof?.normalized_phone || normalizeYemeniPhone(prof?.phone);
    const row = await ensureFixedRecoveryCode(supabaseAdmin, user.id, normPhone);
    const plain = decryptRecoveryCode(row);

    return res.status(200).json({ ok: true, recoveryCode: plain, createdAt: row.created_at });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message || 'تعذر جلب كود الاسترداد' });
  }
}
