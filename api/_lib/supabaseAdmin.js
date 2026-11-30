import { createClient } from '@supabase/supabase-js';

let cachedAdmin = null;

export function getSupabaseConfig() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return { url, anonKey, serviceKey };
}

export function getSupabaseAdmin() {
  const { url, serviceKey } = getSupabaseConfig();
  if (!url || !serviceKey) {
    const missing = [!url ? 'SUPABASE_URL' : null, !serviceKey ? 'SUPABASE_SERVICE_ROLE_KEY' : null].filter(Boolean).join(', ');
    const err = new Error(`إعدادات الخادم الآمنة غير مكتملة (${missing} غير مهيأ)`);
    err.statusCode = 503;
    throw err;
  }
  if (!cachedAdmin) {
    cachedAdmin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  return cachedAdmin;
}

export function getSupabaseAnonClient() {
  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey) {
    const err = new Error('إعدادات Supabase غير متوفرة');
    err.statusCode = 503;
    throw err;
  }
  return createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : {}); } catch { resolve({}); }
    });
  });
}

export function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) return fwd.split(',')[0].trim();
  return req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown';
}

export async function requireAuthenticatedUser(req, supabaseAdmin) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    const err = new Error('يجب تسجيل الدخول أولاً');
    err.statusCode = 401;
    throw err;
  }
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data?.user) {
    const err = new Error('انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً');
    err.statusCode = 401;
    throw err;
  }
  return data.user;
}
