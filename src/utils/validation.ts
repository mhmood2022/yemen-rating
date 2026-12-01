const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const EASTERN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

export function toAsciiDigits(val: string): string {
  return String(val || '').replace(/[٠-٩۰-۹]/g, (d) => {
    const i1 = ARABIC_DIGITS.indexOf(d);
    if (i1 !== -1) return String(i1);
    const i2 = EASTERN_DIGITS.indexOf(d);
    return i2 !== -1 ? String(i2) : d;
  });
}

export function normalizeYemeniPhone(raw: string): string | null {
  let s = toAsciiDigits(raw).trim().replace(/[\s\-().]/g, '');
  if (!s) return null;
  if (s.startsWith('+967')) s = s.slice(4);
  else if (s.startsWith('00967')) s = s.slice(5);
  else if (s.startsWith('967') && s.length === 12) s = s.slice(3);
  if (!/^(77|78|73|71)\d{7}$/.test(s)) return null;
  return s;
}

export function isStrictValidEmail(raw: string): boolean {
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

export function isStrictGmailEmail(raw: string): boolean {
  const email = String(raw || '').trim().toLowerCase();
  if (email.length < 13 || email.length > 74) return false;
  const parts = email.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (domain !== 'gmail.com') return false;
  if (!local || local.length < 3 || local.length > 64) return false;
  return /^[a-z0-9]+(\.[a-z0-9]+)*$/.test(local);
}
