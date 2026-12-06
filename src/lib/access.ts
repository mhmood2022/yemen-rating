import { supabase } from './supabase';
import { hasRolePermission } from '../constants/permissions';
import type { UserRole } from '../types/auth';

export type Role = UserRole;

export interface AccessInfo {
  userId: string | null;
  email: string | null;
  role: Role;
  active: boolean;
  isStaff: boolean;
  can: (permission: string) => boolean;
}

const empty: AccessInfo = {
  userId: null,
  email: null,
  role: 'visitor',
  active: false,
  isStaff: false,
  can: () => false,
};

export async function getAccess(): Promise<AccessInfo> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return empty;

    const { data: p } = await supabase
      .from('profiles')
      .select('role,status,is_blocked')
      .eq('id', session.user.id)
      .maybeSingle();

    const role: Role = (p?.role as Role) || 'visitor';
    const active = String(p?.status || '').toLowerCase() === 'active' && !p?.is_blocked;
    const isStaff = active && ['staff', 'admin', 'super_admin'].includes(role);

    return {
      userId: session.user.id,
      email: session.user.email ?? null,
      role,
      active,
      isStaff,
      can: (permission: string) => active && hasRolePermission(role, permission),
    };
  } catch {
    return empty;
  }
}
