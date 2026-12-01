import { supabase } from '../lib/supabase';

const CRED_STORAGE_KEY = 'yr_passkey_cred_ids_v1';

async function getAccessToken(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  return data?.session?.access_token || '';
}

async function apiJson<T = any>(url: string, init: RequestInit = {}, withAuth = false): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) || {}),
  };
  if (withAuth) {
    const token = await getAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(url, { ...init, headers });
  let payload: any = {};
  try {
    payload = await res.json();
  } catch {
    throw new Error('خدمة الخادم غير متاحة حالياً في هذه البيئة');
  }
  if (!res.ok) {
    throw new Error(payload?.error || 'تعذر تنفيذ الطلب');
  }
  return payload as T;
}

export async function registerWithApi(params: {
  method: 'phone' | 'email';
  fullName: string;
  phone?: string;
  email?: string;
  password: string;
}) {
  return apiJson<{ ok: boolean; session: any; recoveryCode?: string }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function loginWithApi(params: {
  method: 'phone' | 'email';
  identifier: string;
  password: string;
}) {
  return apiJson<{ ok: boolean; session: any; adminGate?: boolean }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function fetchOwnRecoveryCode(currentPassword: string, accessTokenOverride?: string) {
  return apiJson<{ ok: boolean; recoveryCode: string; createdAt: string }>(
    '/api/recovery/code',
    {
      method: 'POST',
      body: JSON.stringify({ currentPassword }),
      ...(accessTokenOverride ? { headers: { Authorization: `Bearer ${accessTokenOverride}` } } : {}),
    },
    !accessTokenOverride
  );
}

export async function resetPasswordWithRecoveryCode(params: {
  phone: string;
  recoveryCode: string;
  newPassword: string;
}) {
  return apiJson<{ ok: boolean; message: string }>('/api/recovery/reset', {
    method: 'POST',
    body: JSON.stringify({
      ...params,
      deviceFingerprint: typeof navigator !== 'undefined' ? `${navigator.userAgent}|${navigator.language}` : 'unknown',
    }),
  });
}

export async function adminFetchUserRecoveryCode(targetUserId: string, reason: string) {
  return apiJson<{ ok: boolean; recoveryCode: string; createdAt: string }>(
    '/api/admin/recovery-code',
    { method: 'POST', body: JSON.stringify({ targetUserId, reason }) },
    true
  );
}

// ============================================================================
// WebAuthn / Passkeys Helpers (Android 10 Chrome & Samsung Galaxy Note 9 safe)
// ============================================================================
function base64UrlToUint8(b64u: string): Uint8Array {
  const pad = b64u.length % 4 === 0 ? '' : '='.repeat(4 - (b64u.length % 4));
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/') + pad;
  const raw = atob(b64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

function bufferToBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.byteLength; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function getRememberedPasskeyIds(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(CRED_STORAGE_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function rememberPasskeyId(credId: string) {
  try {
    const cur = getRememberedPasskeyIds();
    if (!cur.includes(credId)) {
      localStorage.setItem(CRED_STORAGE_KEY, JSON.stringify([credId, ...cur].slice(0, 10)));
    }
  } catch {}
}

export function forgetPasskeyId(credId: string) {
  try {
    const cur = getRememberedPasskeyIds().filter((id) => id !== credId);
    localStorage.setItem(CRED_STORAGE_KEY, JSON.stringify(cur));
  } catch {}
}

export async function checkBiometricSupport(): Promise<{ supported: boolean; reason?: string }> {
  if (typeof window === 'undefined' || !window.PublicKeyCredential || !navigator.credentials) {
    return { supported: false, reason: 'المتصفح الحالي لا يدعم مفاتيح المرور (WebAuthn)' };
  }
  if (!window.isSecureContext) {
    return { supported: false, reason: 'تتطلب البصمة اتصالاً آمناً HTTPS' };
  }
  try {
    const avail = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    if (!avail) {
      return { supported: false, reason: 'لا يتوفر مستشعر بصمة أو قفل شاشة مفعّل في هذا الجهاز' };
    }
    return { supported: true };
  } catch {
    return { supported: false, reason: 'تعذر التحقق من دعم المصادقة الحيوية على الجهاز' };
  }
}

export async function listMyPasskeys(): Promise<{
  devices: Array<{ id: string; credential_id: string; device_label: string; backed_up: boolean; created_at: string; last_used_at: string | null }>;
}> {
  return apiJson('/api/webauthn/devices', { method: 'GET' }, true);
}

export async function registerPasskeyOnDevice(deviceLabel: string) {
  const opts = await apiJson<any>('/api/webauthn/options', {
    method: 'POST',
    body: JSON.stringify({ purpose: 'register' }),
  }, true);

  const publicKey: PublicKeyCredentialCreationOptions = {
    challenge: base64UrlToUint8(opts.challenge) as BufferSource,
    rp: opts.rp,
    user: {
      id: base64UrlToUint8(opts.user.id) as BufferSource,
      name: opts.user.name,
      displayName: opts.user.displayName,
    },
    pubKeyCredParams: opts.pubKeyCredParams,
    timeout: opts.timeout || 60000,
    attestation: 'none',
    authenticatorSelection: opts.authenticatorSelection,
    excludeCredentials: (opts.excludeCredentials || []).map((c: any) => ({
      type: 'public-key',
      id: base64UrlToUint8(c.id) as BufferSource,
      transports: c.transports,
    })),
  };

  const cred = (await navigator.credentials.create({ publicKey })) as PublicKeyCredential | null;
  if (!cred) throw new Error('تم إلغاء تسجيل البصمة');

  const resp = cred.response as AuthenticatorAttestationResponse;
  const payload = {
    purpose: 'register',
    deviceLabel,
    credential: {
      id: cred.id,
      rawId: bufferToBase64Url(cred.rawId),
      type: cred.type,
      response: {
        clientDataJSON: bufferToBase64Url(resp.clientDataJSON),
        attestationObject: bufferToBase64Url(resp.attestationObject),
        transports: typeof (resp as any).getTransports === 'function' ? (resp as any).getTransports() : ['internal'],
      },
    },
  };

  const res = await apiJson<{ ok: boolean; passkey: any }>('/api/webauthn/verify', {
    method: 'POST',
    body: JSON.stringify(payload),
  }, true);

  if (res?.passkey?.credential_id) {
    rememberPasskeyId(res.passkey.credential_id);
  }
  return res;
}

export async function loginWithPasskeyOnDevice(options?: { revealRecoveryCode?: boolean; expectedPhone?: string }) {
  const allowCredentialIds = getRememberedPasskeyIds();
  const opts = await apiJson<any>('/api/webauthn/options', {
    method: 'POST',
    body: JSON.stringify({ purpose: 'login', allowCredentialIds }),
  });

  const publicKey: PublicKeyCredentialRequestOptions = {
    challenge: base64UrlToUint8(opts.challenge) as BufferSource,
    rpId: opts.rpId,
    timeout: opts.timeout || 60000,
    userVerification: 'preferred',
    ...(opts.allowCredentials && opts.allowCredentials.length > 0
      ? {
          allowCredentials: opts.allowCredentials.map((c: any) => ({
            type: 'public-key' as const,
            id: base64UrlToUint8(c.id) as BufferSource,
            transports: c.transports,
          })),
        }
      : {}),
  };

  const cred = (await navigator.credentials.get({ publicKey })) as PublicKeyCredential | null;
  if (!cred) throw new Error('تم إلغاء التحقق بالبصمة');

  const resp = cred.response as AuthenticatorAssertionResponse;
  const payload = {
    purpose: 'login',
    ...(options?.revealRecoveryCode ? { revealRecoveryCode: true } : {}),
    ...(options?.expectedPhone ? { expectedPhone: options.expectedPhone } : {}),
    credential: {
      id: cred.id,
      rawId: bufferToBase64Url(cred.rawId),
      type: cred.type,
      response: {
        clientDataJSON: bufferToBase64Url(resp.clientDataJSON),
        authenticatorData: bufferToBase64Url(resp.authenticatorData),
        signature: bufferToBase64Url(resp.signature),
        userHandle: resp.userHandle ? bufferToBase64Url(resp.userHandle) : null,
      },
    },
  };

  return apiJson<{ ok: boolean; session: any; recoveryCode?: string }>('/api/webauthn/verify', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function revokePasskeyDevice(id: string, credentialId: string, currentPassword: string) {
  const res = await apiJson<{ ok: boolean }>('/api/webauthn/devices', {
    method: 'DELETE',
    body: JSON.stringify({ id, currentPassword }),
  }, true);
  forgetPasskeyId(credentialId);
  return res;
}
