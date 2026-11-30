import { getSupabaseAdmin, readJsonBody, requireAuthenticatedUser } from '../_lib/supabaseAdmin.js';
import { ensureFixedRecoveryCode, decryptRecoveryCode, normalizeYemeniPhone } from '../_lib/crypto.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const actor = await requireAuthenticatedUser(req, supabaseAdmin);
    const body = await readJsonBody(req);

    const actorEmail = String(actor.email || '').toLowerCase();
    const { data: actorProf } = await supabaseAdmin
      .from('profiles')
      .select('role, status, is_blocked')
      .eq('id', actor.id)
      .maybeSingle();

    const isMaster = actorEmail === 'info.yemenrating@gmail.com';
    const isSecondary = actorEmail === 'mhmood7015@gmail.com';
    const resolvedRole = isMaster ? 'super_admin' : isSecondary ? 'admin' : String(actorProf?.role || 'visitor');
    const isActive = isMaster || isSecondary || (String(actorProf?.status || '').toLowerCase() === 'active' && !actorProf?.is_blocked);

    if (!isActive || !['super_admin', 'admin'].includes(resolvedRole)) {
      return res.status(403).json({ error: 'غير مصرح لك بالوصول إلى كود الاسترداد' });
    }

    const targetUserId = String(body.targetUserId || '').trim();
    const reason = String(body.reason || '').trim();
    if (!targetUserId) return res.status(400).json({ error: 'معرف الحساب مطلوب' });
    if (reason.length < 4) return res.status(400).json({ error: 'يجب كتابة سبب الوصول إلى الكود' });

    const { data: targetProf } = await supabaseAdmin
      .from('profiles')
      .select('id, normalized_phone, phone')
      .eq('id', targetUserId)
      .maybeSingle();

    if (!targetProf) return res.status(404).json({ error: 'الحساب غير موجود' });

    const normPhone = targetProf.normalized_phone || normalizeYemeniPhone(targetProf.phone);
    const codeRow = await ensureFixedRecoveryCode(supabaseAdmin, targetUserId, normPhone);
    const plain = decryptRecoveryCode(codeRow);

    const { error: logErr } = await supabaseAdmin.from('recovery_access_logs').insert({
      actor_id: actor.id,
      actor_email: actor.email || null,
      actor_role: resolvedRole,
      target_user_id: targetUserId,
      reason,
    });

    if (logErr) {
      return res.status(500).json({ error: 'فشل تسجيل عملية الوصول في سجل التدقيق؛ تم حجب عرض الكود لحماية الحساب' });
    }

    return res.status(200).json({ ok: true, recoveryCode: plain, createdAt: codeRow.created_at });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message || 'تعذر قراءة كود الاسترداد' });
  }
}
