import crypto from 'node:crypto';
import { getSupabaseAdmin, readJsonBody, requireAuthenticatedUser, getClientIp } from '../_lib/supabaseAdmin.js';
import { checkRateLimit } from '../_lib/rateLimit.js';
import { bufferToBase64Url, getExpectedRpId } from '../_lib/webauthn.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const ip = getClientIp(req);
    const rl = await checkRateLimit(supabaseAdmin, `webauthn-opt:${ip}`, 20, 10 * 60 * 1000);
    if (!rl.allowed) {
      return res.status(429).json({ error: `تم تجاوز الحد المسموح، انتظر ${rl.retryMinutes} دقيقة` });
    }
    const body = await readJsonBody(req);
    const purpose = body.purpose === 'register' ? 'register' : 'login';
    const rpId = getExpectedRpId(req);
    const challenge = bufferToBase64Url(crypto.randomBytes(32));
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

    if (purpose === 'register') {
      const user = await requireAuthenticatedUser(req, supabaseAdmin);
      const { data: prof } = await supabaseAdmin
        .from('profiles')
        .select('full_name, username, phone, email')
        .eq('id', user.id)
        .maybeSingle();

      const { data: existingKeys } = await supabaseAdmin
        .from('user_passkeys')
        .select('credential_id, transports')
        .eq('user_id', user.id);

      await supabaseAdmin.from('webauthn_challenges').insert({
        challenge,
        user_id: user.id,
        purpose: 'register',
        expires_at: expiresAt,
      });

      const userName = prof?.username || prof?.phone || prof?.email || `yr_${user.id.slice(0, 8)}`;
      return res.status(200).json({
        challenge,
        rp: { id: rpId, name: 'يمن ريتنج' },
        user: {
          id: bufferToBase64Url(Buffer.from(user.id)),
          name: userName,
          displayName: prof?.full_name || userName,
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        timeout: 60000,
        attestation: 'none',
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          residentKey: 'preferred',
          userVerification: 'required',
        },
        excludeCredentials: (existingKeys || []).map((k) => ({
          type: 'public-key',
          id: k.credential_id,
          transports: k.transports || ['internal'],
        })),
      });
    }

    // Login challenge (supports discoverable credentials or remembered credentialIds)
    await supabaseAdmin.from('webauthn_challenges').insert({
      challenge,
      user_id: null,
      purpose: 'login',
      expires_at: expiresAt,
    });

    const allowIds = Array.isArray(body.allowCredentialIds)
      ? body.allowCredentialIds.filter((x) => typeof x === 'string' && x.length > 10).slice(0, 10)
      : [];

    return res.status(200).json({
      challenge,
      rpId,
      timeout: 60000,
      userVerification: 'required',
      allowCredentials: allowIds.map((id) => ({
        type: 'public-key',
        id,
        transports: ['internal'],
      })),
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message || 'تعذر تهيئة المصادقة البيومترية' });
  }
}
