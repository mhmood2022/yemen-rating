import crypto from 'node:crypto';
import { getSupabaseAdmin, getSupabaseAnonClient, readJsonBody, requireAuthenticatedUser, getClientIp } from '../_lib/supabaseAdmin.js';
import { checkRateLimit } from '../_lib/rateLimit.js';
import {
  decryptRecoveryCode,
  ensureFixedRecoveryCode,
  normalizeYemeniPhone,
} from '../_lib/crypto.js';
import {
  base64UrlToBuffer,
  decodeCbor,
  isAllowedOrigin,
  getExpectedRpId,
  parseAttestationAuthData,
  verifyAssertionSignature,
} from '../_lib/webauthn.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const supabaseAnon = getSupabaseAnonClient();
    const ip = getClientIp(req);
    const rl = await checkRateLimit(supabaseAdmin, `webauthn-ver:${ip}`, 15, 10 * 60 * 1000);
    if (!rl.allowed) {
      return res.status(429).json({ error: `تم تجاوز محاولات التحقق، انتظر ${rl.retryMinutes} دقيقة` });
    }
    const body = await readJsonBody(req);
    const purpose = body.purpose === 'register' ? 'register' : 'login';
    const credential = body.credential || {};
    const expectedRpId = getExpectedRpId(req);

    const clientDataBuf = base64UrlToBuffer(credential.response?.clientDataJSON || '');
    const clientData = JSON.parse(clientDataBuf.toString('utf8'));

    if (!isAllowedOrigin(clientData.origin, req)) {
      return res.status(400).json({ error: 'مصدر الطلب غير مطابق' });
    }

    const expectedType = purpose === 'register' ? 'webauthn.create' : 'webauthn.get';
    if (clientData.type !== expectedType) {
      return res.status(400).json({ error: 'نوع المصادقة غير صالح' });
    }

    const { data: chalRow, error: chalErr } = await supabaseAdmin
      .from('webauthn_challenges')
      .update({ used: true })
      .eq('challenge', String(clientData.challenge || ''))
      .eq('purpose', purpose)
      .eq('used', false)
      .gt('expires_at', new Date().toISOString())
      .select('*')
      .maybeSingle();

    if (chalErr || !chalRow) {
      return res.status(400).json({ error: 'انتهت صلاحية التحدي الأمني أو تم استخدامه، حاول مجدداً' });
    }

    const expectedRpHash = crypto.createHash('sha256').update(expectedRpId).digest();

    if (purpose === 'register') {
      const user = await requireAuthenticatedUser(req, supabaseAdmin);
      if (chalRow.user_id !== user.id) {
        return res.status(403).json({ error: 'جلسة غير متطابقة' });
      }

      const attObjBuf = base64UrlToBuffer(credential.response?.attestationObject || '');
      const { value: attObj } = decodeCbor(attObjBuf, 0);
      const authDataBuf = Buffer.from(attObj.get('authData'));
      const parsed = parseAttestationAuthData(authDataBuf);

      if (!parsed.rpIdHash.equals(expectedRpHash)) {
        return res.status(400).json({ error: 'نطاق المصادقة غير متطابق' });
      }
      if ((parsed.flags & 0x01) === 0 || (parsed.flags & 0x04) === 0) {
        return res.status(400).json({ error: 'لم يتم تأكيد التحقق الحيوي للمستخدم' });
      }

      const transports = Array.isArray(credential.response?.transports)
        ? credential.response.transports.map(String)
        : ['internal'];
      const backedUp = (parsed.flags & 0x10) !== 0;

      const deviceLabel = String(body.deviceLabel || 'جهاز موثق بالبصمة').trim().slice(0, 60);

      const { data: saved, error: insErr } = await supabaseAdmin
        .from('user_passkeys')
        .insert({
          user_id: user.id,
          credential_id: parsed.credentialIdB64Url,
          public_key_spki: parsed.publicKeySpkiPem,
          algorithm: parsed.alg,
          counter: parsed.signCount,
          device_label: deviceLabel,
          transports,
          backed_up: backedUp,
        })
        .select('id, credential_id, device_label, backed_up, created_at')
        .single();

      if (insErr) throw insErr;
      return res.status(200).json({ ok: true, passkey: saved });
    }

    // Login assertion verification
    const credId = String(credential.id || credential.rawId || '');
    const { data: passkey } = await supabaseAdmin
      .from('user_passkeys')
      .select('*')
      .eq('credential_id', credId)
      .maybeSingle();

    if (!passkey) {
      return res.status(401).json({ error: 'وسيلة البصمة غير مسجلة لهذا الحساب' });
    }

    const authDataBuf = base64UrlToBuffer(credential.response?.authenticatorData || '');
    const signatureBuf = base64UrlToBuffer(credential.response?.signature || '');
    const rpIdHash = authDataBuf.subarray(0, 32);
    const flags = authDataBuf.readUInt8(32);
    const signCount = authDataBuf.readUInt32BE(33);

    if (!rpIdHash.equals(expectedRpHash) || (flags & 0x01) === 0 || (flags & 0x04) === 0) {
      return res.status(401).json({ error: 'فشل التحقق من البصمة أو تأكيد الهوية' });
    }

    const sigOk = verifyAssertionSignature({
      publicKeySpkiPem: passkey.public_key_spki,
      alg: passkey.algorithm,
      authDataBuf,
      clientDataJsonBuf: clientDataBuf,
      signatureBuf,
    });

    if (!sigOk) {
      return res.status(401).json({ error: 'توقيع المصادقة البيومترية غير صالح' });
    }

    if (passkey.counter > 0 && signCount > 0 && signCount <= passkey.counter) {
      return res.status(401).json({ error: 'تم رصد عداد مصادقة غير طبيعي' });
    }

    await supabaseAdmin
      .from('user_passkeys')
      .update({
        counter: Math.max(passkey.counter, signCount),
        last_used_at: new Date().toISOString(),
      })
      .eq('id', passkey.id);

    let revealedRecoveryCode;
    if (body.revealRecoveryCode === true) {
      const { data: prof } = await supabaseAdmin
        .from('profiles')
        .select('normalized_phone, phone')
        .eq('id', passkey.user_id)
        .maybeSingle();
      const acctPhone = prof?.normalized_phone || normalizeYemeniPhone(prof?.phone);
      if (body.expectedPhone) {
        const expNorm = normalizeYemeniPhone(body.expectedPhone);
        if (!expNorm || acctPhone !== expNorm) {
          return res.status(403).json({ error: 'وسيلة البصمة لا تطابق رقم الهاتف المدخل' });
        }
      }
      const codeRow = await ensureFixedRecoveryCode(supabaseAdmin, passkey.user_id, acctPhone);
      revealedRecoveryCode = decryptRecoveryCode(codeRow);
    }

    const { data: authUserRes } = await supabaseAdmin.auth.admin.getUserById(passkey.user_id);
    const authEmail = authUserRes?.user?.email;
    if (!authEmail) {
      return res.status(400).json({ error: 'تعذر إكمال جلسة الدخول' });
    }

    const { data: linkData, error: linkErr } = await supabaseAdmin.auth.admin.generateLink({
      type: 'magiclink',
      email: authEmail,
    });
    if (linkErr || !linkData?.properties?.hashed_token) {
      return res.status(500).json({ error: 'تعذر إصدار جلسة الدخول' });
    }

    const { data: otpData, error: otpErr } = await supabaseAnon.auth.verifyOtp({
      token_hash: linkData.properties.hashed_token,
      type: 'magiclink',
    });

    if (otpErr || !otpData?.session) {
      return res.status(500).json({ error: 'تعذر تفعيل جلسة الدخول' });
    }

    return res.status(200).json({ ok: true, session: otpData.session, ...(revealedRecoveryCode ? { recoveryCode: revealedRecoveryCode } : {}) });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message || 'تعذر إتمام التحقق البيومتري' });
  }
}
