import { getSupabaseAdmin, requireAuthenticatedUser } from '../_lib/supabaseAdmin.js';
import { isStrictValidEmail, normalizeYemeniPhone } from '../_lib/crypto.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const actor = await requireAuthenticatedUser(req, supabaseAdmin);
    const actorEmail = String(actor.email || '').toLowerCase();
    const { data: actorProf } = await supabaseAdmin
      .from('profiles')
      .select('role')
      .eq('id', actor.id)
      .maybeSingle();

    if (actorEmail !== 'info.yemenrating@gmail.com' && actorEmail !== 'mhmood7015@gmail.com' && !['super_admin', 'admin'].includes(String(actorProf?.role || ''))) {
      return res.status(403).json({ error: 'غير مصرح' });
    }

    const { data: listRes, error } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 200 });
    if (error) throw error;

    const users = (listRes?.users || []).map((u) => {
      const em = String(u.email || '');
      const isInternalPhone = em.endsWith('@phone.yemenrating.local');
      const strictOk = isInternalPhone || isStrictValidEmail(em);
      const normPhone = normalizeYemeniPhone(u.phone || u.user_metadata?.phone);
      return {
        id: u.id,
        email: em,
        strictEmailValid: strictOk,
        legacyExempt: !strictOk,
        hasPhone: Boolean(u.phone || u.user_metadata?.phone),
        normalizedPhoneValid: Boolean(normPhone),
        providers: (u.app_metadata?.providers || []),
        createdAt: u.created_at,
      };
    });

    return res.status(200).json({
      total: users.length,
      legacyNonStandardCount: users.filter((u) => u.legacyExempt).length,
      users,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message || 'تعذر الفحص' });
  }
}
