import crypto from 'node:crypto';
import { getSupabaseAdmin, getSupabaseAnonClient, readJsonBody, getClientIp } from '../_lib/supabaseAdmin.js';
import {
  normalizeYemeniPhone,
  normalizeRecoveryCodeInput,
  decryptRecoveryCode,
  sha256Hex,
} from '../_lib/crypto.js';

const MAX_FAILED = 5;
const LOCK_MINUTES = 15;

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const body = await readJsonBody(req);
    const ip = getClientIp(req);

    const normalizedPhone = normalizeYemeniPhone(body.phone);
    const recoveryCode = normalizeRecoveryCodeInput(body.recoveryCode);
    const newPassword = String(body.newPassword || '');
    const deviceHash = sha256Hex(String(body.deviceFingerprint || req.headers['user-agent'] || 'unknown'));
    const ipHash = sha256Hex(ip);

    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل' });
    }

    const phoneKey = normalizedPhone ? sha256Hex(`phone:${normalizedPhone}`) : sha256Hex(`ip:${ip}`);
    const ipKey = sha256Hex(`recip:${ip}`);

    const now = Date.now();
    const { data: attemptsRows } = await supabaseAdmin
      .from('recovery_attempts')
      .select('*')
      .in('attempt_key', [phoneKey, ipKey]);

    const lockedRow = (attemptsRows || []).find(
      (r) => r.locked_until && new Date(r.locked_until).getTime() > now
    );
    if (lockedRow) {
      const mins = Math.max(1, Math.ceil((new Date(lockedRow.locked_until).getTime() - now) / 60000));
      return res.status(429).json({
        error: `تم إيقاف محاولات الاسترداد مؤقتاً للحماية. حاول مجدداً بعد ${mins} دقيقة.`,
      });
    }

    const recordFailure = async () => {
      for (const key of [phoneKey, ipKey]) {
        const cur = (attemptsRows || []).find((r) => r.attempt_key === key);
        const expired = cur?.locked_until && new Date(cur.locked_until).getTime() <= now;
        const nextCount = expired ? 1 : (Number(cur?.failed_count || 0) + 1);
        const shouldLock = nextCount >= MAX_FAILED;
        await supabaseAdmin.from('recovery_attempts').upsert(
          {
            attempt_key: key,
            phone_hash: normalizedPhone ? sha256Hex(normalizedPhone) : null,
            ip_hash: ipHash,
            device_hash: deviceHash,
            failed_count: nextCount,
            locked_until: shouldLock ? new Date(now + LOCK_MINUTES * 60 * 1000).toISOString() : null,
            last_attempt_at: new Date(now).toISOString(),
            suspicious: shouldLock,
          },
          { onConflict: 'attempt_key' }
        );
      }
    };

    if (!normalizedPhone || !recoveryCode) {
      await recordFailure();
      return res.status(400).json({ error: 'تعذر التحقق من البيانات المدخلة' });
    }

    const { data: prof } = await supabaseAdmin
      .from('profiles')
      .select('id')
      .or(`normalized_phone.eq.${normalizedPhone},phone.eq.${normalizedPhone},phone.eq.+967${normalizedPhone},phone.eq.967${normalizedPhone}`)
      .limit(1)
      .maybeSingle();

    if (!prof?.id) {
      await recordFailure();
      return res.status(400).json({ error: 'تعذر التحقق من البيانات المدخلة' });
    }

    const { data: codeRow } = await supabaseAdmin
      .from('user_recovery_codes')
      .select('*')
      .eq('user_id', prof.id)
      .maybeSingle();

    if (!codeRow) {
      await recordFailure();
      return res.status(400).json({ error: 'تعذر التحقق من البيانات المدخلة' });
    }

    let matched = false;
    try {
      const decrypted = normalizeRecoveryCodeInput(decryptRecoveryCode(codeRow));
      const a = Buffer.from(codeRow.code_hash, 'hex');
      const b = Buffer.from(sha256Hex(recoveryCode), 'hex');
      const hashMatch = a.length === b.length && crypto.timingSafeEqual(a, b);
      matched = decrypted === recoveryCode && hashMatch;
    } catch {
      matched = false;
    }

    if (!matched) {
      await recordFailure();
      return res.status(400).json({ error: 'تعذر التحقق من البيانات المدخلة' });
    }

    const { data: targetAuthUser } = await supabaseAdmin.auth.admin.getUserById(prof.id);
    const { error: updErr } = await supabaseAdmin.auth.admin.updateUserById(prof.id, {
      password: newPassword,
    });
    if (updErr) {
      return res.status(500).json({ error: 'تعذر تحديث كلمة المرور، يرجى المحاولة لاحقاً' });
    }

    // إنهاء جميع الجلسات النشطة القديمة عبر JWT جديد ثم global signOut
    if (targetAuthUser?.user?.email) {
      try {
        const supabaseAnon = getSupabaseAnonClient();
        const { data: tmpLogin } = await supabaseAnon.auth.signInWithPassword({
          email: targetAuthUser.user.email,
          password: newPassword,
        });
        if (tmpLogin?.session?.access_token) {
          await supabaseAdmin.auth.admin.signOut(tmpLogin.session.access_token, 'global');
        }
      } catch {}
    }

    await supabaseAdmin.from('recovery_reset_events').insert({
      user_id: prof.id,
      phone_normalized: normalizedPhone,
      ip_hash: ipHash,
    });

    await supabaseAdmin.from('recovery_attempts').delete().in('attempt_key', [phoneKey, ipKey]);

    return res.status(200).json({
      ok: true,
      message: 'تمت إعادة تعيين كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.',
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message || 'تعذر إتمام الاسترداد' });
  }
}
