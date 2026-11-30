import { sha256Hex } from './crypto.js';

export async function checkRateLimit(supabaseAdmin, rawKey, maxAttempts = 8, windowMs = 15 * 60 * 1000) {
  const rateKey = sha256Hex(rawKey);
  const now = Date.now();
  const { data: row } = await supabaseAdmin
    .from('auth_rate_limits')
    .select('*')
    .eq('rate_key', rateKey)
    .maybeSingle();

  if (row?.locked_until && new Date(row.locked_until).getTime() > now) {
    const mins = Math.max(1, Math.ceil((new Date(row.locked_until).getTime() - now) / 60000));
    return { allowed: false, retryMinutes: mins };
  }

  const windowStart = row?.window_start ? new Date(row.window_start).getTime() : 0;
  const expired = !row || (now - windowStart > windowMs);
  const nextAttempts = expired ? 1 : (Number(row.attempts || 0) + 1);

  if (nextAttempts > maxAttempts) {
    const lockedUntil = new Date(now + windowMs).toISOString();
    await supabaseAdmin.from('auth_rate_limits').upsert({
      rate_key: rateKey,
      attempts: nextAttempts,
      window_start: expired ? new Date(now).toISOString() : row.window_start,
      locked_until: lockedUntil,
    });
    return { allowed: false, retryMinutes: Math.ceil(windowMs / 60000) };
  }

  await supabaseAdmin.from('auth_rate_limits').upsert({
    rate_key: rateKey,
    attempts: nextAttempts,
    window_start: expired ? new Date(now).toISOString() : row.window_start,
    locked_until: null,
  });

  return { allowed: true };
}

export async function clearRateLimit(supabaseAdmin, rawKey) {
  const rateKey = sha256Hex(rawKey);
  await supabaseAdmin.from('auth_rate_limits').delete().eq('rate_key', rateKey);
}
