import { getSupabaseAdmin, getSupabaseAnonClient, readJsonBody, getClientIp } from '../_lib/supabaseAdmin.js';
import {
  normalizeYemeniPhone,
  phoneToInternalEmail,
  isStrictGmailEmail,
  ensureFixedRecoveryCode,
  decryptRecoveryCode,
} from '../_lib/crypto.js';
import { checkRateLimit } from '../_lib/rateLimit.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const supabaseAnon = getSupabaseAnonClient();
    const body = await readJsonBody(req);
    const ip = getClientIp(req);

    const rl = await checkRateLimit(supabaseAdmin, `reg:${ip}`, 10, 15 * 60 * 1000);
    if (!rl.allowed) {
      return res.status(429).json({ error: `تم تجاوز عدد المحاولات المسموح به، يرجى الانتظار ${rl.retryMinutes} دقيقة` });
    }

    const method = body.method === 'email' ? 'email' : 'phone';
    const fullName = String(body.fullName || '').trim();
    const password = String(body.password || '');

    if (fullName.length < 2) {
      return res.status(400).json({ error: 'يرجى إدخال الاسم الكامل' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل' });
    }

    let authEmail = '';
    let normalizedPhone = null;
    let displayEmail = null;

    if (method === 'phone') {
      normalizedPhone = normalizeYemeniPhone(body.phone);
      if (!normalizedPhone) {
        return res.status(400).json({ error: 'رقم الهاتف غير صحيح' });
      }
      const { data: existingPhone } = await supabaseAdmin
        .from('profiles')
        .select('id')
        .or(`normalized_phone.eq.${normalizedPhone},phone.eq.${normalizedPhone},phone.eq.+967${normalizedPhone},phone.eq.967${normalizedPhone}`)
        .limit(1)
        .maybeSingle();

      if (existingPhone) {
        return res.status(400).json({ error: 'تعذر إتمام التسجيل بهذه البيانات، يمكنك تسجيل الدخول أو استرداد حسابك' });
      }

      authEmail = phoneToInternalEmail(normalizedPhone);
    } else {
      const emailClean = String(body.email || '').trim().toLowerCase();
      if (!isStrictGmailEmail(emailClean)) {
        return res.status(400).json({ error: 'يرجى إدخال بريد Gmail صحيح (name@gmail.com) بأحرف وأرقام فقط دون رموز أو شرطات' });
      }
      const { data: existingEmail } = await supabaseAdmin
        .from('profiles')
        .select('id')
        .ilike('email', emailClean)
        .limit(1)
        .maybeSingle();

      if (existingEmail) {
        return res.status(400).json({ error: 'تعذر إتمام التسجيل بهذه البيانات، يمكنك تسجيل الدخول' });
      }

      authEmail = emailClean;
      displayEmail = emailClean;
    }

    const createPayload = {
      email: authEmail,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        auth_method: method,
        ...(normalizedPhone ? { phone: normalizedPhone, phone_verified: false } : {}),
      },
    };
    if (normalizedPhone) {
      createPayload.phone = `+967${normalizedPhone}`;
    }

    const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser(createPayload);
    if (createErr || !created?.user) {
      const msg = String(createErr?.message || '');
      const code = String(createErr?.code || createErr?.status || '');
      if (/invalid api key|jwt|not allowed|not_admin|unauthorized|forbidden/i.test(msg)) {
        return res.status(503).json({ error: 'مفتاح SUPABASE_SERVICE_ROLE_KEY في Vercel غير صالح أو ليس مفتاح service_role' });
      }
      if (/already|exists|registered|duplicate/i.test(msg)) {
        return res.status(400).json({ error: 'تعذر إتمام التسجيل بهذه البيانات، يرجى التحقق والمحاولة مرة أخرى' });
      }
      return res.status(400).json({ error: `تعذر إتمام التسجيل (${code || msg || 'err'})` });
    }

    const uid = created.user.id;
    const uname = `user_${uid.slice(0, 8)}`;

    const { error: profErr } = await supabaseAdmin.from('profiles').upsert({
      id: uid,
      full_name: fullName,
      username: uname,
      email: displayEmail,
      phone: normalizedPhone,
      normalized_phone: normalizedPhone,
      role: 'visitor',
      account_type: 'visitor',
      status: 'active',
    });
    if (profErr) throw profErr;

    const codeRow = await ensureFixedRecoveryCode(supabaseAdmin, uid, normalizedPhone);
    const plainRecoveryCode = decryptRecoveryCode(codeRow);

    const { data: signInData, error: signInErr } = await supabaseAnon.auth.signInWithPassword({
      email: authEmail,
      password,
    });

    if (signInErr || !signInData?.session) {
      return res.status(200).json({ ok: true, session: null, recoveryCode: plainRecoveryCode });
    }

    return res.status(200).json({ ok: true, session: signInData.session, recoveryCode: plainRecoveryCode });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message || 'تعذر إنشاء الحساب' });
  }
}
