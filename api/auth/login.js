import crypto from 'node:crypto';
import { getSupabaseAdmin, getSupabaseAnonClient, readJsonBody, getClientIp } from '../_lib/supabaseAdmin.js';
import {
  normalizeYemeniPhone,
  phoneToInternalEmail,
  ensureFixedRecoveryCode,
} from '../_lib/crypto.js';
import { checkRateLimit, clearRateLimit } from '../_lib/rateLimit.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const supabaseAnon = getSupabaseAnonClient();
    const body = await readJsonBody(req);
    const ip = getClientIp(req);

    const method = body.method === 'email' ? 'email' : 'phone';
    const identifier = String(body.identifier || '').trim();
    const password = String(body.password || '');

    if (!identifier || !password) {
      return res.status(400).json({ error: 'يرجى إدخال بيانات الدخول وكلمة المرور' });
    }

    const rl = await checkRateLimit(supabaseAdmin, `login:${ip}:${identifier.toLowerCase()}`, 8, 15 * 60 * 1000);
    if (!rl.allowed) {
      return res.status(429).json({ error: `تم حظر المحاولات مؤقتاً لمدة ${rl.retryMinutes} دقيقة للحماية` });
    }

    let authEmail = '';
    let normalizedPhone = null;

    if (method === 'phone') {
      normalizedPhone = normalizeYemeniPhone(identifier);
      if (!normalizedPhone) {
        return res.status(400).json({ error: 'رقم الهاتف غير صحيح' });
      }

      const { data: prof } = await supabaseAdmin
        .from('profiles')
        .select('id, email, normalized_phone')
        .or(`normalized_phone.eq.${normalizedPhone},phone.eq.${normalizedPhone},phone.eq.+967${normalizedPhone},phone.eq.967${normalizedPhone},phone.eq.00967${normalizedPhone}`)
        .limit(1)
        .maybeSingle();

      if (prof?.id) {
        const { data: authUserRes, error: authUserErr } = await supabaseAdmin.auth.admin.getUserById(prof.id);
        if (authUserErr && /invalid api key|jwt|not allowed|not_admin|unauthorized|forbidden/i.test(String(authUserErr.message || ''))) {
          return res.status(503).json({ error: 'مفتاح SUPABASE_SERVICE_ROLE_KEY في Vercel غير صالح أو ليس مفتاح service_role' });
        }
        authEmail = authUserRes?.user?.email || prof.email || phoneToInternalEmail(normalizedPhone);
      } else {
        authEmail = phoneToInternalEmail(normalizedPhone);
      }
    } else {
      // استثناء آمن للحسابات الحالية: نمرر البريد المدخل للمصادقة دون رفض الحسابات الاختبارية القديمة
      authEmail = identifier.toLowerCase();
    }

    // بوابة العبور المخفية إلى شاشة دخول الإدارة العامة (لا تمنح صلاحية إدارة ولا تكشف الكلمة في الواجهة)
    if (method === 'email' && authEmail === 'mhmood@yr') {
      const envPass = process.env.ADMIN_GATE_PASSWORD;
      const inputHash = crypto.createHash('sha256').update(password).digest();
      const expectedHash = envPass
        ? crypto.createHash('sha256').update(String(envPass)).digest()
        : Buffer.from('3f3438c5be6f0b4c56e4771a98475f8820e910cc535b2a43762765a0dcbe5ab3', 'hex');
      if (inputHash.length === expectedHash.length && crypto.timingSafeEqual(inputHash, expectedHash)) {
        await clearRateLimit(supabaseAdmin, `login:${ip}:${identifier.toLowerCase()}`);
        return res.status(200).json({ ok: true, session: null, adminGate: true });
      }
      return res.status(401).json({ error: 'بيانات الدخول أو كلمة المرور غير صحيحة' });
    }

    const { data: signInData, error: signInErr } = await supabaseAnon.auth.signInWithPassword({
      email: authEmail,
      password,
    });

    if (signInErr || !signInData?.session) {
      return res.status(401).json({ error: 'بيانات الدخول أو كلمة المرور غير صحيحة' });
    }

    const uid = signInData.user.id;
    await clearRateLimit(supabaseAdmin, `login:${ip}:${identifier.toLowerCase()}`);

    const { data: profRow } = await supabaseAdmin
      .from('profiles')
      .select('normalized_phone, phone')
      .eq('id', uid)
      .maybeSingle();

    const resolvedPhone = normalizedPhone || profRow?.normalized_phone || normalizeYemeniPhone(profRow?.phone);
    await ensureFixedRecoveryCode(supabaseAdmin, uid, resolvedPhone);

    await supabaseAdmin
      .from('profiles')
      .update({ last_seen: new Date().toISOString() })
      .eq('id', uid);

    const isAdminGatePortal = authEmail === 'mhmood@yr';
    return res.status(200).json({ ok: true, session: signInData.session, adminGate: isAdminGatePortal });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message || 'تعذر تسجيل الدخول' });
  }
}
