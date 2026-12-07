import { supabase } from '../lib/supabase';
import { trackMarketEvent } from './marketIntelligenceTracker';

export interface BookmarkSnapshot {
  id: string;
  authorId?: string;
  businessId?: string;
  isBusinessPost?: boolean;
  authorName?: string;
  authorUsername?: string;
  authorAvatar?: string;
  authorBadge?: string;
  text?: string;
  image?: string;
  video?: string;
  createdAt?: string;
  originalId?: string;
}

export interface BookmarkRecord {
  id: string;
  user_id: string;
  item_type: 'post' | 'business';
  item_id: string;
  business_id: string | null;
  snapshot: BookmarkSnapshot;
  created_at: string;
}

function emitBookmarksChange(itemId?: string, saved?: boolean) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('yr-bookmarks-change', { detail: { itemId, saved } }));
  }
}

export async function getUserBookmarkedPostIds(userId: string): Promise<Set<string>> {
  if (!userId) return new Set();
  const { data, error } = await supabase
    .from('user_bookmarks')
    .select('item_id')
    .eq('user_id', userId)
    .eq('item_type', 'post');

  if (error || !data) return new Set();
  return new Set(data.map((r: any) => String(r.item_id)));
}

export async function getUserBookmarks(userId: string): Promise<{ items: BookmarkRecord[]; tableMissing: boolean }> {
  if (!userId) return { items: [], tableMissing: false };
  const { data, error } = await supabase
    .from('user_bookmarks')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    const missing = error.code === 'PGRST205' || String(error.message || '').includes('user_bookmarks');
    return { items: [], tableMissing: missing };
  }
  return { items: (data || []) as BookmarkRecord[], tableMissing: false };
}

export async function toggleBookmarkItem(params: {
  userId: string;
  itemType?: 'post' | 'business';
  itemId: string;
  businessId?: string | null;
  snapshot?: BookmarkSnapshot;
}): Promise<{ saved: boolean; error?: string; tableMissing?: boolean }> {
  const itemType = params.itemType || 'post';
  const targetId = String(params.itemId || '').trim();
  if (!params.userId || !targetId) return { saved: false, error: 'يجب تسجيل الدخول أولاً' };

  const { data: existing, error: selErr } = await supabase
    .from('user_bookmarks')
    .select('id')
    .eq('user_id', params.userId)
    .eq('item_type', itemType)
    .eq('item_id', targetId)
    .maybeSingle();

  if (selErr) {
    const missing = selErr.code === 'PGRST205' || String(selErr.message || '').includes('user_bookmarks');
    return { saved: false, tableMissing: missing, error: missing ? 'جدول السجل غير مفعّل في قاعدة البيانات بعد' : selErr.message };
  }

  if (existing?.id) {
    const { error: delErr } = await supabase
      .from('user_bookmarks')
      .delete()
      .eq('id', existing.id)
      .eq('user_id', params.userId);
    if (delErr) return { saved: true, error: delErr.message };
    emitBookmarksChange(targetId, false);
    return { saved: false };
  }

  const { error: insErr } = await supabase
    .from('user_bookmarks')
    .insert({
      user_id: params.userId,
      item_type: itemType,
      item_id: targetId,
      business_id: params.businessId || null,
      snapshot: params.snapshot || {},
    });

  if (insErr) return { saved: false, error: insErr.message };
  void trackMarketEvent({
    eventType: 'bookmark',
    sectionSlug: params.businessId ? 'businesses' : 'community',
    entityType: itemType,
    entityId: targetId,
    productKey: params.snapshot?.authorName || (params.snapshot?.text ? params.snapshot.text.slice(0, 60) : null),
    source: 'bookmark',
    dedupWindow: 'hour',
  });
  emitBookmarksChange(targetId, true);
  return { saved: true };
}

export async function removeBookmarkById(userId: string, bookmarkId: string, itemId?: string): Promise<boolean> {
  if (!userId || !bookmarkId) return false;
  const { error } = await supabase
    .from('user_bookmarks')
    .delete()
    .eq('id', bookmarkId)
    .eq('user_id', userId);
  if (!error) emitBookmarksChange(itemId, false);
  return !error;
}
