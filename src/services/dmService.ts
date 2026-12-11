import { supabase } from '../lib/supabase';
import { ActiveIdentityScope } from './identityService';

export type DmPolicy = 'everyone' | 'following' | 'none';

export interface DmEntity {
  scope: ActiveIdentityScope;
  userId: string;
  businessId?: string | null;
}

export interface DmParticipant {
  key: string; // "personal:<userId>" | "business:<businessId>"
  scope: ActiveIdentityScope;
  id: string; // owner/user uuid
  businessId?: string | null;
  name: string;
  username: string;
  avatarUrl: string;
  verificationType: string;
}

export interface DmMessage {
  id: string;
  sender_id: string;
  receiver_id: string;
  sender_scope?: ActiveIdentityScope;
  sender_business_id?: string | null;
  receiver_scope?: ActiveIdentityScope;
  receiver_business_id?: string | null;
  content: string;
  is_read: boolean;
  created_at: string;
}

export interface DmThread {
  partnerKey: string;
  partner: DmParticipant;
  lastMessage: DmMessage;
  unreadCount: number;
}

export function translateDmError(raw?: string): string {
  const m = (raw || '').toLowerCase();
  if (!m) return 'تعذر إتمام العملية، يرجى المحاولة مجدداً';
  if (/[\u0600-\u06FF]/.test(raw || '')) return raw!;
  if (m.includes('schema cache') || m.includes('does not exist') || m.includes('column')) {
    return 'يرجى تحديث قاعدة البيانات بتشغيل ملف SQL الخاص بالرسائل الخاصة';
  }
  if (m.includes('row-level security') || m.includes('permission denied') || m.includes('42501')) {
    return 'لا تملك صلاحية إرسال هذه الرسالة';
  }
  if (m.includes('foreign key') || m.includes('23503')) {
    return 'تعذر العثور على الحساب المستهدف';
  }
  if (m.includes('jwt') || m.includes('not authenticated') || m.includes('unauthorized')) {
    return 'انتهت الجلسة، يرجى تسجيل الدخول مجدداً';
  }
  if (m.includes('failed to fetch') || m.includes('network') || m.includes('timeout')) {
    return 'تعذر الاتصال بالخادم، تحقق من اتصال الإنترنت';
  }
  return 'تعذر إرسال الرسالة، يرجى المحاولة لاحقاً';
}

export function makeEntityKey(scope: ActiveIdentityScope, userId: string, businessId?: string | null): string {
  return scope === 'business' && businessId ? `business:${businessId}` : `personal:${userId}`;
}

export function getMsgSenderKey(m: DmMessage): string {
  return m.sender_scope === 'business' && m.sender_business_id
    ? `business:${m.sender_business_id}`
    : `personal:${m.sender_id}`;
}

export function getMsgReceiverKey(m: DmMessage): string {
  return m.receiver_scope === 'business' && m.receiver_business_id
    ? `business:${m.receiver_business_id}`
    : `personal:${m.receiver_id}`;
}

export function isMessageForEntity(m: DmMessage, me: DmEntity): boolean {
  const myKey = makeEntityKey(me.scope, me.userId, me.businessId);
  return getMsgSenderKey(m) === myKey || getMsgReceiverKey(m) === myKey;
}

export async function hydrateDmEntities(
  entities: { scope: ActiveIdentityScope; userId: string; businessId?: string | null }[]
): Promise<Record<string, DmParticipant>> {
  const userIds = [...new Set(entities.filter((e) => e.scope === 'personal' && e.userId).map((e) => e.userId))];
  const bizIds = [...new Set(entities.filter((e) => e.scope === 'business' && e.businessId).map((e) => e.businessId!))];

  const [{ data: profiles }, { data: businesses }] = await Promise.all([
    userIds.length > 0
      ? supabase.from('profiles').select('id, full_name, username, avatar_url, verification_type, is_verified').in('id', userIds)
      : Promise.resolve({ data: [] as any[] }),
    bizIds.length > 0
      ? supabase.from('businesses').select('id, owner_id, name, slug, avatar_url, verification_type, is_verified').in('id', bizIds)
      : Promise.resolve({ data: [] as any[] }),
  ]);

  const map: Record<string, DmParticipant> = {};

  for (const p of profiles || []) {
    const key = `personal:${p.id}`;
    map[key] = {
      key,
      scope: 'personal',
      id: p.id,
      businessId: null,
      name: p.full_name || p.username || 'مستخدم',
      username: p.username || 'user',
      avatarUrl: p.avatar_url || '',
      verificationType: p.verification_type || (p.is_verified ? 'blue' : 'none'),
    };
  }

  for (const b of businesses || []) {
    const key = `business:${b.id}`;
    map[key] = {
      key,
      scope: 'business',
      id: b.owner_id,
      businessId: b.id,
      name: b.name || 'منشأة',
      username: b.slug || 'business',
      avatarUrl: b.avatar_url || '',
      verificationType: b.verification_type || (b.is_verified ? 'gold' : 'none'),
    };
  }

  return map;
}

export async function checkCanSendDm(
  target: DmEntity,
  sender: DmEntity
): Promise<{ allowed: boolean; reason?: string }> {
  if (!sender.userId) return { allowed: false, reason: 'يرجى تسجيل الدخول للمراسلة' };
  if (!target.userId) return { allowed: false, reason: 'الحساب المستهدف غير متوفر' };

  const senderKey = makeEntityKey(sender.scope, sender.userId, sender.businessId);
  const targetKey = makeEntityKey(target.scope, target.userId, target.businessId);
  if (senderKey === targetKey) {
    return {
      allowed: false,
      reason: target.scope === 'business' ? 'هذه صفحتك التجارية الخاصة' : 'لا يمكنك مراسلة حسابك الخاص',
    };
  }

  try {
    const [{ data: prof }, { data: blocks }] = await Promise.all([
      supabase.from('profiles').select('privacy_settings').eq('id', target.userId).maybeSingle(),
      sender.userId !== target.userId
        ? supabase.from('user_blocks').select('blocker_id, blocked_id')
            .or(`and(blocker_id.eq.${sender.userId},blocked_id.eq.${target.userId}),and(blocker_id.eq.${target.userId},blocked_id.eq.${sender.userId})`)
            .limit(1)
        : Promise.resolve({ data: [] as any[] }),
    ]);

    if (blocks && blocks.length > 0) return { allowed: false, reason: 'لا يمكن إرسال رسالة خاصة لهذا الحساب' };

    const ps = (prof as any)?.privacy_settings;
    if (ps && typeof ps === 'object') {
      if (target.scope === 'business') {
        if (ps.biz_allow_dm === false) {
          return { allowed: false, reason: 'أغلقت هذه المنشأة استقبال الرسائل الخاصة من الإعدادات' };
        }
      } else {
        const policy: DmPolicy = ps.dm_policy === 'none' || ps.allow_dm === false ? 'none' : ps.dm_policy === 'following' ? 'following' : 'everyone';
        if (policy === 'none') return { allowed: false, reason: 'أغلق هذا الحساب استقبال الرسائل الخاصة من الإعدادات' };
        if (policy === 'following') {
          const { data: followRow } = await supabase.from('follows').select('follower_id')
            .eq('follower_id', target.userId).eq('following_id', sender.userId).maybeSingle();
          if (!followRow) return { allowed: false, reason: 'يسمح هذا الحساب بالرسائل الخاصة من الأشخاص الذين يتابعهم فقط' };
        }
      }
    }
  } catch {}
  return { allowed: true };
}

export async function fetchDmConversation(me: DmEntity, partner: DmEntity): Promise<DmMessage[]> {
  if (!me.userId || !partner.userId) return [];
  const { data, error } = await supabase
    .from('direct_messages')
    .select('id, sender_id, receiver_id, sender_scope, sender_business_id, receiver_scope, receiver_business_id, content, is_read, created_at')
    .or(`and(sender_id.eq.${me.userId},receiver_id.eq.${partner.userId}),and(sender_id.eq.${partner.userId},receiver_id.eq.${me.userId})`)
    .order('created_at', { ascending: true })
    .limit(300);

  if (error || !data) return [];

  const myKey = makeEntityKey(me.scope, me.userId, me.businessId);
  const partnerKey = makeEntityKey(partner.scope, partner.userId, partner.businessId);

  const filtered = (data as DmMessage[]).filter((m) => {
    const sk = getMsgSenderKey(m);
    const rk = getMsgReceiverKey(m);
    return (sk === myKey && rk === partnerKey) || (sk === partnerKey && rk === myKey);
  });

  const unreadIds = filtered
    .filter((m) => getMsgReceiverKey(m) === myKey && !m.is_read)
    .map((m) => m.id);

  if (unreadIds.length > 0) {
    void supabase.from('direct_messages').update({ is_read: true }).in('id', unreadIds);
  }

  return filtered;
}

export async function sendDirectMessage(
  sender: DmEntity,
  receiver: DmEntity,
  content: string
): Promise<DmMessage> {
  const clean = content.trim();
  if (!clean) throw new Error('يرجى كتابة نص الرسالة');

  const perm = await checkCanSendDm(receiver, sender);
  if (!perm.allowed) throw new Error(perm.reason || 'تعذر إرسال الرسالة');

  const { data, error } = await supabase
    .from('direct_messages')
    .insert({
      sender_id: sender.userId,
      receiver_id: receiver.userId,
      sender_scope: sender.scope,
      sender_business_id: sender.scope === 'business' ? (sender.businessId || null) : null,
      receiver_scope: receiver.scope,
      receiver_business_id: receiver.scope === 'business' ? (receiver.businessId || null) : null,
      content: clean,
    })
    .select('id, sender_id, receiver_id, sender_scope, sender_business_id, receiver_scope, receiver_business_id, content, is_read, created_at')
    .single();

  if (error || !data) {
    throw new Error(translateDmError(error?.message));
  }

  return data as DmMessage;
}

export async function fetchDmThreads(me: DmEntity): Promise<DmThread[]> {
  if (!me.userId) return [];
  const { data, error } = await supabase
    .from('direct_messages')
    .select('id, sender_id, receiver_id, sender_scope, sender_business_id, receiver_scope, receiver_business_id, content, is_read, created_at')
    .or(`sender_id.eq.${me.userId},receiver_id.eq.${me.userId}`)
    .order('created_at', { ascending: false })
    .limit(400);

  if (error || !data) return [];

  const myKey = makeEntityKey(me.scope, me.userId, me.businessId);
  const grouped = new Map<string, { partnerEntity: DmEntity; lastMessage: DmMessage; unreadCount: number }>();

  for (const row of data as DmMessage[]) {
    const sk = getMsgSenderKey(row);
    const rk = getMsgReceiverKey(row);
    if (sk !== myKey && rk !== myKey) continue;

    const iAmSender = sk === myKey;
    const partnerKey = iAmSender ? rk : sk;
    if (!partnerKey || partnerKey === myKey) continue;

    const partnerEntity: DmEntity = iAmSender
      ? {
          scope: row.receiver_scope === 'business' && row.receiver_business_id ? 'business' : 'personal',
          userId: row.receiver_id,
          businessId: row.receiver_business_id || null,
        }
      : {
          scope: row.sender_scope === 'business' && row.sender_business_id ? 'business' : 'personal',
          userId: row.sender_id,
          businessId: row.sender_business_id || null,
        };

    const isUnread = rk === myKey && !row.is_read;
    const existing = grouped.get(partnerKey);
    if (!existing) {
      grouped.set(partnerKey, { partnerEntity, lastMessage: row, unreadCount: isUnread ? 1 : 0 });
    } else if (isUnread) {
      existing.unreadCount += 1;
    }
  }

  const entities = [...grouped.values()].map((g) => g.partnerEntity);
  const hydrated = await hydrateDmEntities(entities);

  return [...grouped.entries()].map(([partnerKey, g]) => ({
    partnerKey,
    partner: hydrated[partnerKey] || {
      key: partnerKey,
      scope: g.partnerEntity.scope,
      id: g.partnerEntity.userId,
      businessId: g.partnerEntity.businessId,
      name: g.partnerEntity.scope === 'business' ? 'منشأة' : 'مستخدم',
      username: 'user',
      avatarUrl: '',
      verificationType: 'none',
    },
    lastMessage: g.lastMessage,
    unreadCount: g.unreadCount,
  }));
}

export async function fetchUnreadDmCount(me: DmEntity): Promise<number> {
  if (!me.userId) return 0;
  let query = supabase
    .from('direct_messages')
    .select('id', { count: 'exact', head: true })
    .eq('receiver_id', me.userId)
    .eq('is_read', false)
    .eq('receiver_scope', me.scope);

  if (me.scope === 'business' && me.businessId) {
    query = query.eq('receiver_business_id', me.businessId);
  } else if (me.scope === 'personal') {
    query = query.is('receiver_business_id', null);
  }

  const { count, error } = await query;
  if (error) return 0;
  return count || 0;
}

export async function searchDmRecipients(query: string, me: DmEntity): Promise<DmParticipant[]> {
  const q = query.trim();
  if (!q) return [];
  const myKey = makeEntityKey(me.scope, me.userId, me.businessId);

  const [{ data: profs }, { data: bizRows }] = await Promise.all([
    supabase.from('profiles').select('id, full_name, username, avatar_url, verification_type, is_verified')
      .or(`full_name.ilike.%${q}%,username.ilike.%${q}%`).limit(12),
    supabase.from('businesses').select('id, owner_id, name, slug, avatar_url, verification_type, is_verified')
      .ilike('name', `%${q}%`).limit(12),
  ]);

  const results: DmParticipant[] = [];
  for (const b of bizRows || []) {
    if (!b.owner_id) continue;
    const key = `business:${b.id}`;
    if (key === myKey) continue;
    results.push({
      key, scope: 'business', id: b.owner_id, businessId: b.id,
      name: b.name || 'منشأة', username: b.slug || 'business',
      avatarUrl: b.avatar_url || '', verificationType: b.verification_type || (b.is_verified ? 'gold' : 'none'),
    });
  }
  for (const p of profs || []) {
    const key = `personal:${p.id}`;
    if (key === myKey) continue;
    results.push({
      key, scope: 'personal', id: p.id, businessId: null,
      name: p.full_name || p.username || 'مستخدم', username: p.username || 'user',
      avatarUrl: p.avatar_url || '', verificationType: p.verification_type || (p.is_verified ? 'blue' : 'none'),
    });
  }
  return results;
}
