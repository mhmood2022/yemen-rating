import { supabase } from '../lib/supabase';
import { getMyBusinessPage, BusinessPageRecord } from './businessPageService';

export type ActiveIdentityScope = 'personal' | 'business';

export interface ActiveIdentityProfile {
  scope: ActiveIdentityScope;
  userId: string;
  businessId: string | null;
  name: string;
  username: string;
  avatarUrl: string;
  verificationType: string;
  followersCount: number;
  followingCount: number;
  hasBusinessPage: boolean;
  businessPage: BusinessPageRecord | null;
}

const IDENTITY_KEY = 'yr_community_identity';

export function getSavedIdentityScope(): ActiveIdentityScope {
  try {
    return localStorage.getItem(IDENTITY_KEY) === 'personal' ? 'personal' : 'business';
  } catch {
    return 'business';
  }
}

export function setSavedIdentityScope(scope: ActiveIdentityScope) {
  try {
    localStorage.setItem(IDENTITY_KEY, scope);
  } catch {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('yr-identity-change', { detail: { scope } }));
  }
}

export function isBusinessIdentityPreferred(): boolean {
  return getSavedIdentityScope() === 'business';
}

export function dispatchNotificationsUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('yr-notifications-updated'));
  }
}

export async function loadActiveIdentityProfile(userId: string): Promise<ActiveIdentityProfile | null> {
  if (!userId) return null;

  const [profRes, biz, followersRes, followingRes] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name, username, avatar_url, verification_type, is_verified')
      .eq('id', userId)
      .maybeSingle(),
    getMyBusinessPage(userId),
    supabase.from('follows').select('*', { count: 'exact', head: true }).eq('following_id', userId),
    supabase.from('follows').select('*', { count: 'exact', head: true }).eq('follower_id', userId),
  ]);

  const prof = profRes.data;
  const preferred = getSavedIdentityScope();
  const effectiveScope: ActiveIdentityScope = preferred === 'business' && biz ? 'business' : 'personal';

  if (effectiveScope === 'business' && biz) {
    const { count: bizFollowers } = await supabase
      .from('business_follows')
      .select('*', { count: 'exact', head: true })
      .eq('business_id', biz.id);

    const bizResult: ActiveIdentityProfile = {
      scope: 'business',
      userId,
      businessId: biz.id,
      name: biz.name || 'صفحة المنشأة',
      username: biz.username || 'business',
      avatarUrl: biz.avatarUrl || '',
      verificationType: biz.verificationType || 'none',
      followersCount: Number(bizFollowers ?? biz.followersCount ?? 0),
      followingCount: 0,
      hasBusinessPage: true,
      businessPage: biz,
    };
    try {
      localStorage.setItem('yr_active_identity_cache', JSON.stringify({
        scope: 'business',
        userId,
        businessId: biz.id,
        name: bizResult.name,
        avatarUrl: bizResult.avatarUrl,
        personalName: prof?.full_name || '',
        personalAvatarUrl: prof?.avatar_url || '',
        businessPage: { id: biz.id, name: biz.name, avatarUrl: biz.avatarUrl },
      }));
    } catch {}
    return bizResult;
  }

  const personalResult: ActiveIdentityProfile = {
    scope: 'personal',
    userId,
    businessId: null,
    name: prof?.full_name || 'مستخدم يمن ريتنج',
    username: prof?.username || `user_${userId.slice(0, 6)}`,
    avatarUrl: prof?.avatar_url || '',
    verificationType: prof?.verification_type || (prof?.is_verified ? 'blue' : 'none'),
    followersCount: Number(followersRes.count || 0),
    followingCount: Number(followingRes.count || 0),
    hasBusinessPage: Boolean(biz),
    businessPage: biz,
  };
  try {
    localStorage.setItem('yr_active_identity_cache', JSON.stringify({
      scope: 'personal',
      userId,
      businessId: biz?.id || null,
      name: personalResult.name,
      avatarUrl: personalResult.avatarUrl,
      personalName: personalResult.name,
      personalAvatarUrl: personalResult.avatarUrl,
      businessPage: biz ? { id: biz.id, name: biz.name, avatarUrl: biz.avatarUrl } : null,
    }));
  } catch {}
  return personalResult;
}
