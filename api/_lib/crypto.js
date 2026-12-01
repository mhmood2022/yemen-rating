import crypto from 'node:crypto';

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const EASTERN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

export function toAsciiDigits(val) {
  return String(val || '').replace(/[٠-٩۰-۹]/g, (d) => {
    const idx1 = ARABIC_DIGITS.indexOf(d);
    if (idx1 !== -1) return String(idx1);
    const idx2 = EASTERN_DIGITS.indexOf(d);
    return idx2 !== -1 ? String(idx2) : d;
  });
}

export function normalizeYemeniPhone(raw) {
  let s = toAsciiDigits(raw).trim().replace(/[\s\-().]/g, '');
  if (!s) return null;
  if (s.startsWith('+967')) s = s.slice(4);
  else if (s.startsWith('00967')) s = s.slice(5);
  else if (s.startsWith('967') && s.length === 12) s = s.slice(3);
  if (!/^(77|78|73|71)\d{7}$/.test(s)) return null;
  return s;
}

export function phoneToInternalEmail(normalizedPhone) {
  return `ph_${normalizedPhone}@phone.yemenrating.local`;
}

export function isStrictValidEmail(raw) {
  const email = String(raw || '').trim();
  if (email.length < 6 || email.length > 254) return false;
  if (email.includes('..')) return false;
  const parts = email.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (!local || local.length > 64 || local.startsWith('.') || local.endsWith('.')) return false;
  if (!/^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local)) return false;
  if (!domain || domain.length > 253 || !domain.includes('.')) return false;
  const labels = domain.split('.');
  if (labels.some((l) => !l || l.length > 63 || l.startsWith('-') || l.endsWith('-') || !/^[a-zA-Z0-9-]+$/.test(l))) return false;
  const tld = labels[labels.length - 1];
  if (!/^[a-zA-Z]{2,24}$/.test(tld)) return false;
  if (domain.toLowerCase().endsWith('.local')) return false;
  return true;
}

export function isStrictGmailEmail(raw) {
  const email = String(raw || '').trim().toLowerCase();
  if (email.length < 13 || email.length > 74) return false;
  const parts = email.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (domain !== 'gmail.com') return false;
  if (!local || local.length < 3 || local.length > 64) return false;
  return /^[a-z0-9]+(\.[a-z0-9]+)*$/.test(local);
}

export function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function getEncryptionKeyBuffer() {
  const raw = process.env.RECOVERY_ENCRYPTION_KEY;
  if (!raw) {
    const err = new Error('مفتاح تشفير الاسترداد (RECOVERY_ENCRYPTION_KEY) غير مهيأ على الخادم');
    err.statusCode = 503;
    throw err;
  }
  if (/^[0-9a-fA-F]{64}$/.test(raw.trim())) {
    return Buffer.from(raw.trim(), 'hex');
  }
  const b64 = Buffer.from(raw.trim(), 'base64');
  if (b64.length === 32) return b64;
  return crypto.createHash('sha256').update(raw).digest();
}

export function generateRecoveryCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(12);
  let out = '';
  for (let i = 0; i < 12; i += 1) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return `YR-${out.slice(0, 4)}-${out.slice(4, 8)}-${out.slice(8, 12)}`;
}

export function normalizeRecoveryCodeInput(code) {
  return String(code || '').trim().toUpperCase().replace(/\s+/g, '');
}

export function encryptRecoveryCode(plainCode) {
  const key = getEncryptionKeyBuffer();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainCode, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    encrypted_code: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    auth_tag: authTag.toString('base64'),
    code_hash: sha256Hex(normalizeRecoveryCodeInput(plainCode)),
  };
}

export function decryptRecoveryCode(row) {
  const key = getEncryptionKeyBuffer();
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(row.iv, 'base64')
  );
  decipher.setAuthTag(Buffer.from(row.auth_tag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(row.encrypted_code, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export async function ensureFixedRecoveryCode(supabaseAdmin, userId, normalizedPhone = null) {
  const { data: existing } = await supabaseAdmin
    .from('user_recovery_codes')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (existing) {
    if (normalizedPhone && existing.normalized_phone !== normalizedPhone) {
      await supabaseAdmin
        .from('user_recovery_codes')
        .update({ normalized_phone: normalizedPhone })
        .eq('user_id', userId);
    }
    return existing;
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const plain = generateRecoveryCode();
    const enc = encryptRecoveryCode(plain);
    const { data: inserted, error } = await supabaseAdmin
      .from('user_recovery_codes')
      .insert({
        user_id: userId,
        encrypted_code: enc.encrypted_code,
        iv: enc.iv,
        auth_tag: enc.auth_tag,
        code_hash: enc.code_hash,
        normalized_phone: normalizedPhone,
      })
      .select()
      .maybeSingle();

    if (!error && inserted) return inserted;
  }
  throw new Error('تعذر توليد كود استرداد فريد');
}
