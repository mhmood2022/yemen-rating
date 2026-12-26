import { supabase } from '../lib/supabase';
import { getUserBookmarkedPostIds } from './bookmarksService';

export interface Profile {
  id: string;
  full_name: string;
  username: string;
  avatar_url?: string;
  cover_url?: string;
  bio?: string;
  location?: string;
  is_verified?: boolean;
  followers_count?: number;
  following_count?: number;
  created_at?: string;
}

export interface PostItem {
  id: string;
  user_id: string;
  content: string;
  image_url?: string | null;
  likes_count: number;
  comments_count: number;
  reposts_count: number;
  views_count: number;
  is_pinned?: boolean;
  created_at: string;
  profile?: Profile;
  isLiked?: boolean;
  isReposted?: boolean;
  isRepost?: boolean;
  quote_text?: string;
  original?: any;
  originalId?: string;
  reposterId?: string;
  reposterName?: string;
  reposterUsername?: string;
  repostedAt?: string;
}

export interface CommentItem {
  id: string;
  post_id: string;
  user_id: string;
  parent_id?: string | null;
  content: string;
  created_at: string;
  profile?: Profile;
}

// دالة تصغير وضغط الصور
export async function compressImageToUltraLight(file: File, maxDim = 800, quality = 0.72): Promise<Blob> {
  return new Promise((resolve) => {
    if (file.size < 60 * 1024) {
      resolve(file);
      return;
    }
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (e) => {
      const img = new Image();
      img.src = e.target?.result as string;
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          canvas.toBlob((blob) => resolve(blob || file), 'image/jpeg', quality);
        } else {
          resolve(file);
        }
      };
      img.onerror = () => resolve(file);
    };
    reader.onerror = () => resolve(file);
  });
}

// رفع الصور إلى Supabase Storage
export async function uploadSocialImage(file: File, folder = 'posts'): Promise<string> {
  const { data: { session } } = await supabase.auth.getSession();
  const user = session?.user;
  if (!user) throw new Error('يرجى تسجيل الدخول أولاً لتتمكن من رفع الصور');

  const compressed = await compressImageToUltraLight(file);
  const ext = file.name.split('.').pop() || 'jpg';
  const fileName = `${folder}/${user.id}_${Date.now()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from('social-media')
    .upload(fileName, compressed, { upsert: true, contentType: 'image/jpeg' });

  if (uploadError) throw uploadError;

  const { data } = supabase.storage
    .from('social-media')
    .getPublicUrl(fileName);

  return data.publicUrl;
}

// التأكد من وجود سجل للمستخدم في profiles
export async function ensureUserProfile(user: any) {
  if (!user?.id) return null;
  try {
    const meta = user.user_metadata || {};
    const fullName = meta.full_name || meta.name || user.email?.split('@')[0] || 'مستخدم جديد';
    const username = meta.username || user.email?.split('@')[0] || `user_${user.id.substring(0, 6)}`;
    const avatar = meta.avatar_url || '';

    const { data } = await supabase.from('profiles').upsert({
      id: user.id,
      full_name: fullName,
      username: username,
      avatar_url: avatar
    }, { onConflict: 'id' }).select().single();

    return data;
  } catch (err) {
    console.warn('ensureUserProfile warn:', err);
    return null;
  }
}

// 1. جلب التايم لاين والمجتمع العام (Global Feed)
export async function getGlobalFeed(currentUserId?: string): Promise<PostItem[]> {
  const { data: posts, error } = await supabase
    .from('posts')
    .select(`
      *,
      profile:profiles(*)
    `)
    .or('is_hidden.is.null,is_hidden.eq.false')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    console.error('Error fetching feed:', error);
    return [];
  }

  if (!currentUserId || !posts?.length) return (posts as PostItem[]) || [];

  // التحقق من الإعجابات للمستخدم الحالي
  const postIds = posts.map(p => p.id);
  const { data: userLikes } = await supabase
    .from('post_likes')
    .select('post_id')
    .eq('user_id', currentUserId)
    .in('post_id', postIds);

  const likedSet = new Set(userLikes?.map(l => l.post_id) || []);

  return posts.map(p => ({
    ...p,
    isLiked: likedSet.has(p.id)
  })) as PostItem[];
}

// 2. جلب الملف الشخصي لأي مستخدم في العالم (User Profile)
export async function getUserProfile(targetUserId: string): Promise<Profile | null> {
  let { data: profile, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', targetUserId)
    .single();

  // معالجة ذاتية: إذا لم يوجد بروفايل للمستخدم، نقوم بإنشائه فوراً
  if (error || !profile) {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session && session.user && session.user.id === targetUserId) {
        const u = session.user;
        const newProf = {
          id: targetUserId,
          full_name: u.user_metadata?.full_name || u.email?.split('@')[0] || 'مستخدم يمن ريتنج',
          username: u.user_metadata?.username || u.email?.split('@')[0] || ('user_' + targetUserId.slice(0, 6)),
          avatar_url: u.user_metadata?.avatar_url || '',
          bio: '',
          is_verified: false
        };
        const { data: created } = await supabase.from('profiles').upsert(newProf).select().single();
        if (created) {
          profile = created;
        } else {
          profile = newProf;
        }
      } else {
        return null;
      }
    } catch (_) {
      return null;
    }
  }

  // جلب إحصائيات المتابعين والمتابعة
  const [{ count: followersCount }, { count: followingCount }] = await Promise.all([
    supabase.from('follows').select('*', { count: 'exact', head: true }).eq('following_id', targetUserId),
    supabase.from('follows').select('*', { count: 'exact', head: true }).eq('follower_id', targetUserId)
  ]);

  return {
    ...profile,
    followers_count: followersCount || 0,
    following_count: followingCount || 0
  };
}

// 3. تحديث بيانات الملف الشخصي (الغلاف، الصورة، الاسم، النبذة)
export async function updateUserProfile(userId: string, updates: Partial<Profile>): Promise<boolean> {
  const { error } = await supabase
    .from('profiles')
    .update({
      ...updates,
      updated_at: new Date().toISOString()
    })
    .eq('id', userId);

  return !error;
}

// 4. جلب تغريدات مستخدم معين فقط
// 5. إنشاء تغريدة جديدة
// ═══════════════════════════════════════════════════════
// getFeedPosts — للمجتمع (بدون userId) وللحساب (مع userId)
// ═══════════════════════════════════════════════════════
export async function getFeedPosts(userId?: string, currentUserId?: string): Promise<PostItem[]> {
  // 1) جلب posts
  let postsQuery = supabase
    .from('posts')
    .select('*')
    .or('is_hidden.is.null,is_hidden.eq.false')
    .order('created_at', { ascending: false });
  
  if (userId) {
    postsQuery = postsQuery.eq('user_id', userId).is('business_id', null).limit(30);
  } else {
    postsQuery = postsQuery.limit(100);
  }
  
  const { data: posts, error } = await postsQuery;
  
  if (error) {
    console.error('getFeedPosts ERROR:', error.message, error.code);
    return [];
  }

  // 2) جلب reposts
  let repostsQuery = supabase
    .from('post_reposts')
    .select('id, post_id, user_id, business_id, quote_text, created_at')
    .order('created_at', { ascending: false });
  
  if (userId) {
    repostsQuery = repostsQuery.eq('user_id', userId).is('business_id', null).limit(30);
  } else {
    repostsQuery = repostsQuery.limit(50);
  }
  
  const { data: reposts } = await repostsQuery;

  // 3) جلب التغريدات الأصلية للإعادات
  let originalPosts: any[] = [];
  if (reposts && reposts.length > 0) {
    const postIds = [...new Set(reposts.map((r: any) => r.post_id))];
    const { data: originals } = await supabase
      .from('posts')
      .select('id, user_id, business_id, content, image_url, video_url, likes_count, comments_count, reposts_count, views_count, created_at')
      .in('id', postIds)
      .or('is_hidden.is.null,is_hidden.eq.false');
    originalPosts = originals || [];
  }

  // 4) جلب profiles
  const allUserIds = new Set<string>();
  (posts || []).forEach((p: any) => allUserIds.add(p.user_id));
  (originalPosts || []).forEach((p: any) => allUserIds.add(p.user_id));
  (reposts || []).forEach((r: any) => allUserIds.add(r.user_id));
  if (userId) allUserIds.add(userId);
  
  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, full_name, username, avatar_url, verification_type, is_verified')
    .in('id', Array.from(allUserIds));
  
  const profileMap = new Map((profiles || []).map((p: any) => [p.id, p]));

  const allBusinessIds = Array.from(new Set([
    ...(posts || []).map((p: any) => p.business_id).filter(Boolean),
    ...(originalPosts || []).map((p: any) => p.business_id).filter(Boolean),
  ]));
  let businessMap = new Map<string, any>();
  if (allBusinessIds.length > 0) {
    const { data: bizRows } = await supabase
      .from('businesses')
      .select('id, owner_id, name, slug, logo_url, is_verified, badge_type')
      .in('id', allBusinessIds);
    businessMap = new Map((bizRows || []).map((b: any) => [b.id, b]));
  }

  // 5) جلب likes و reposts الحالية للمستخدم
  let likedSet = new Set<string>();
  let repostedSet = new Set<string>();
  let bookmarkedSet = new Set<string>();
  if (currentUserId) {
    const allPostIds = Array.from(new Set([
      ...(posts || []).map((p: any) => p.id),
      ...(originalPosts || []).map((p: any) => p.id),
    ]));
    if (allPostIds.length > 0) {
      const [{ data: userLikes }, { data: userReposts }, bmSet] = await Promise.all([
        supabase
          .from('post_likes')
          .select('post_id')
          .eq('user_id', currentUserId)
          .in('post_id', allPostIds),
        supabase
          .from('post_reposts')
          .select('post_id')
          .eq('user_id', currentUserId)
          .in('post_id', allPostIds),
        getUserBookmarkedPostIds(currentUserId).catch(() => new Set<string>()),
      ]);
      likedSet = new Set((userLikes || []).map((l: any) => l.post_id));
      repostedSet = new Set((userReposts || []).map((r: any) => r.post_id));
      if (bmSet instanceof Set) bookmarkedSet = bmSet;
    }
  }

  // 6) بناء cloudTweets
  const cloudTweets = (posts || []).map((p: any) => {
    const author = profileMap.get(p.user_id);
    const biz = p.business_id ? businessMap.get(p.business_id) : null;
    const bizBadge = biz ? (biz.badge_type && biz.badge_type !== 'none' ? biz.badge_type : (biz.is_verified ? 'gold' : null)) : null;
    return {
      id: p.id,
            parent_id: p.parent_id,
      user_id: p.user_id,
      authorId: p.user_id,
      businessId: p.business_id || undefined,
      isBusinessPost: Boolean(p.business_id && biz),
      authorName: biz ? biz.name : (author?.full_name || 'مستخدم يمن ريتنج'),
      authorUsername: biz ? (biz.slug || 'business') : (author?.username || 'user'),
      authorAvatar: biz ? (biz.logo_url || '') : (author?.avatar_url || ''),
      text: p.content,
      content: p.content,
      image: p.image_url || undefined,
      image_url: p.image_url,
      video: p.video_url || undefined,
      video_url: p.video_url || undefined,
      createdAt: p.created_at,
      created_at: p.created_at,
      createdAtDisplay: new Date(p.created_at).toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' }),
      likes: p.likes_count || 0,
      likes_count: p.likes_count || 0,
      likedBy: likedSet.has(p.id) && currentUserId ? [currentUserId] : [],
      reposts: p.reposts_count || 0,
      reposts_count: p.reposts_count || 0,
      repostedBy: [],
      views: 1,
      views_count: p.views_count || 1,
      comments: [],
      replies: p.comments_count || 0,
      comments_count: p.comments_count || 0,
      profile: author ? { ...author, verification_type: author.verification_type, is_verified: author.is_verified } : null,
      badgeType: biz ? bizBadge : (author?.verification_type || (author?.is_verified ? 'blue' : null)),
      isLiked: likedSet.has(p.id),
      isBookmarked: bookmarkedSet.has(p.id),
      isReposted: repostedSet.has(p.id),
      is_pinned: Boolean(p.is_pinned),
    };
  });

  // 7) بناء repostTweets (تمييز إعادة النشر الصافية عن الاقتباس مثل X)
  const repostTweets = (reposts || []).map((r: any) => {
    const original = originalPosts.find((p: any) => p.id === r.post_id);
    const reposter = profileMap.get(r.user_id);
    const originalAuthor = original ? profileMap.get(original.user_id) : null;
    const isQuote = !!r.quote_text;
    const origId = original?.id || r.post_id;
    const origCreatedAt = original?.created_at || r.created_at;

    if (!isQuote) {
      if (!original) return null;
      return {
        id: `repost-${r.id}`,
        originalId: origId,
        user_id: original.user_id,
        content: original.content || '',
        image_url: original.image_url || null,
        video_url: original.video_url || undefined,
        likes_count: original.likes_count || 0,
        comments_count: original.comments_count || 0,
        reposts_count: original.reposts_count || 0,
        views_count: original.views_count || 1,
        created_at: origCreatedAt,
        repostedAt: r.created_at,
        profile: originalAuthor ? { ...originalAuthor, verification_type: originalAuthor.verification_type, is_verified: originalAuthor.is_verified } : null,
        badgeType: originalAuthor?.verification_type || (originalAuthor?.is_verified ? 'blue' : null),
        isLiked: likedSet.has(origId),
        isBookmarked: bookmarkedSet.has(origId),
        likedBy: likedSet.has(origId) && currentUserId ? [currentUserId] : [],
        isReposted: repostedSet.has(origId) || (currentUserId ? r.user_id === currentUserId : false),
        authorId: original.user_id,
        authorName: originalAuthor?.full_name || 'مستخدم',
        authorUsername: originalAuthor?.username || 'user',
        authorAvatar: originalAuthor?.avatar_url || '',
        reposterId: r.user_id,
        reposterName: reposter?.full_name || 'مستخدم',
        reposterUsername: reposter?.username || 'user',
        text: original.content || '',
        image: original.image_url || undefined,
        video: original.video_url || undefined,
        createdAt: origCreatedAt,
        createdAtDisplay: new Date(origCreatedAt).toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' }),
        likes: original.likes_count || 0,
        reposts: original.reposts_count || 0,
        replies: original.comments_count || 0,
        views: original.views_count || 1,
        comments: [],
        isRepost: true,
        quote_text: undefined,
        original: null,
      };
    }

    return {
      id: `repost-${r.id}`,
      originalId: origId,
      user_id: r.user_id,
      content: r.quote_text || '',
      image_url: null,
      likes_count: 0,
      likedBy: [],
      comments_count: original?.comments_count || 0,
      reposts_count: 0,
      views_count: original?.views_count || 1,
      created_at: r.created_at,
      repostedAt: r.created_at,
      profile: reposter ? { ...reposter, verification_type: reposter.verification_type, is_verified: reposter.is_verified } : null,
      badgeType: reposter?.verification_type || (reposter?.is_verified ? 'blue' : null),
      isLiked: false,
      isReposted: false,
      authorId: r.user_id,
      authorName: reposter?.full_name || 'مستخدم',
      authorUsername: reposter?.username || 'user',
      authorAvatar: reposter?.avatar_url || '',
      reposterId: r.user_id,
      reposterName: reposter?.full_name || 'مستخدم',
      reposterUsername: reposter?.username || 'user',
      text: r.quote_text || '',
      image: undefined,
      video: undefined,
      video_url: undefined,
      createdAt: r.created_at,
      createdAtDisplay: new Date(r.created_at).toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' }),
      likes: 0,
      reposts: 0,
      replies: 0,
      views: 1,
      comments: [],
      isRepost: true,
      quote_text: r.quote_text,
      original: {
        id: original?.id ?? 'deleted',
        authorName: originalAuthor?.full_name ?? 'مستخدم',
        authorUsername: originalAuthor?.username ?? 'user',
        authorAvatar: originalAuthor?.avatar_url ?? '',
        authorBadge: originalAuthor?.verification_type || (originalAuthor?.is_verified ? 'blue' : 'none'),
        text: original?.content ?? 'التغريدة الأصلية غير متاحة',
        image: original?.image_url ?? null,
        createdAt: original?.created_at ? new Date(original.created_at).toLocaleDateString('ar-YE') : '',
      },
    };
  }).filter(Boolean);

  // 8) دمج + ترتيب
  // ═══════════════════════════════════════════════════════
// ✅ إزالة التغريدات التي تم اقتباسها من cloudTweets
// (لأنها ستظهر داخل البطاقة في repostTweets — لا كتغريدة منفصلة)
// ═══════════════════════════════════════════════════════
  const quotedPostIds = new Set<string>();
  (reposts || []).forEach((r: any) => {
    if (r.quote_text && r.post_id) {
      quotedPostIds.add(r.post_id);
    }
  });
  
  // نُزيل من cloudTweets التغريدات المقتبسة (فقط عند وجود userId — في /account)
  // في /feed، نبقيها (لأن X يعرض التغريدة الأصلية + الاقتباس)
  const filteredCloudTweets = userId
    ? cloudTweets.filter((t: any) => !quotedPostIds.has(t.id))
    : cloudTweets;

  const all = [...filteredCloudTweets, ...repostTweets].sort((a: any, b: any) => {
    const da = new Date(a.repostedAt || a.created_at || a.createdAt || 0).getTime();
    const db = new Date(b.repostedAt || b.created_at || b.createdAt || 0).getTime();
    return db - da;
  });

  return all as PostItem[];
}

// getUserPosts — نسخة تستدعي getFeedPosts
export async function getUserPosts(targetUserId: string, currentUserId?: string): Promise<PostItem[]> {
  if (!targetUserId) {
    
    return [];
  }
  return getFeedPosts(targetUserId, currentUserId);
}

export async function checkUserActionAllowed(
  userId: string,
  action: 'post' | 'interact' = 'interact'
): Promise<{ allowed: boolean; reason?: string }> {
  if (!userId) return { allowed: false, reason: 'يرجى تسجيل الدخول أولاً' };
  const { data: prof } = await supabase
    .from('profiles')
    .select('moderation_status, can_post, can_interact, suspended_until, restriction_reason, status, is_blocked')
    .eq('id', userId)
    .maybeSingle();

  if (!prof) return { allowed: true };

  const modStatus = String(prof.moderation_status || '').toLowerCase();
  const legacyStatus = String(prof.status || '').toLowerCase();
  const reasonNote = prof.restriction_reason ? ` (${prof.restriction_reason})` : '';

  if (modStatus === 'banned' || legacyStatus === 'banned' || prof.is_blocked) {
    return { allowed: false, reason: `هذا الحساب محظور من استخدام المنصة${reasonNote}` };
  }

  if (modStatus === 'suspended' || legacyStatus === 'suspended') {
    const stillSuspended = !prof.suspended_until || new Date(prof.suspended_until).getTime() > Date.now();
    if (stillSuspended) {
      return { allowed: false, reason: `هذا الحساب موقوف مؤقتاً${reasonNote}` };
    }
  }

  if (action === 'post' && prof.can_post === false) {
    return { allowed: false, reason: `تم تقييد صلاحية النشر لهذا الحساب${reasonNote}` };
  }

  if (action === 'interact' && prof.can_interact === false) {
    return { allowed: false, reason: `تم تقييد صلاحية التفاعل لهذا الحساب${reasonNote}` };
  }

  return { allowed: true };
}

export async function createPost(userId: string, content: string, imageUrl?: string): Promise<PostItem | null> {
  const perm = await checkUserActionAllowed(userId, 'post');
  if (!perm.allowed) {
    console.warn(perm.reason);
    return null;
  }
  const { data, error } = await supabase
    .from('posts')
    .insert({
      user_id: userId,
      content,
      image_url: imageUrl || null
    })
    .select(`*, profile:profiles(*)`)
    .single();

  if (error) {
    console.error('Error creating post:', error);
    return null;
  }
  return data as PostItem;
}

// 6. حذف تغريدة
export async function deletePost(postId: string, userId: string): Promise<boolean> {
  const { error } = await supabase
    .from('posts')
    .delete()
    .eq('id', postId)
    .eq('user_id', userId);

  return !error;
}

// 7. التفاعل بالإعجاب الموحد (Toggle Like) مع حماية التزامن والعدادات
export interface LikeSyncResult {
  ok: boolean;
  liked: boolean;
  likesCount: number;
  reason?: string;
}

const likeQueueMap = new Map<string, Promise<any>>();

async function executeLikeSync(
  postId: string,
  userId: string,
  desiredLiked?: boolean
): Promise<LikeSyncResult> {
  if (!userId) {
    return { ok: false, liked: false, likesCount: 0, reason: 'يرجى تسجيل الدخول' };
  }
  const cleanId = String(postId || '').replace(/^repost-/, '');
  if (!/^[0-9a-f-]{36}$/i.test(cleanId)) {
    return { ok: true, liked: Boolean(desiredLiked), likesCount: 0 };
  }

  const perm = await checkUserActionAllowed(userId, 'interact');
  if (!perm.allowed) {
    return { ok: false, liked: Boolean(!desiredLiked), likesCount: 0, reason: perm.reason || 'تم تقييد صلاحية التفاعل لهذا الحساب' };
  }

  const { data: existingRows, error: checkErr } = await supabase
    .from('post_likes')
    .select('id')
    .eq('post_id', cleanId)
    .eq('user_id', userId);
  if (checkErr) throw checkErr;

  const hasExisting = Array.isArray(existingRows) && existingRows.length > 0;
  const targetLiked = typeof desiredLiked === 'boolean' ? desiredLiked : !hasExisting;

  if (targetLiked) {
    if (!hasExisting) {
      const { error: insErr } = await supabase
        .from('post_likes')
        .insert({ post_id: cleanId, user_id: userId });
      if (insErr) throw insErr;
    }
  } else {
    if (hasExisting) {
      const { error: delErr } = await supabase
        .from('post_likes')
        .delete()
        .eq('post_id', cleanId)
        .eq('user_id', userId);
      if (delErr) throw delErr;
    }
  }

  // احتساب العدد الحقيقي من جدول post_likes لمنع الاحتساب المزدوج أو الانحراف
  const { count: exactCount, error: countErr } = await supabase
    .from('post_likes')
    .select('id', { count: 'exact', head: true })
    .eq('post_id', cleanId);

  const finalCount = !countErr && typeof exactCount === 'number' ? exactCount : 0;
  if (!countErr && typeof exactCount === 'number') {
    await supabase
      .from('posts')
      .update({ likes_count: finalCount })
      .eq('id', cleanId);
  }

  return { ok: true, liked: targetLiked, likesCount: finalCount };
}

export function syncPostLikeToggle(
  postId: string,
  userId: string,
  desiredLiked?: boolean
): Promise<LikeSyncResult> {
  const cleanId = String(postId || '').replace(/^repost-/, '');
  const key = `${userId}:${cleanId}`;
  const prev = likeQueueMap.get(key) || Promise.resolve();

  const next = prev
    .catch(() => {})
    .then(() => executeLikeSync(cleanId, userId, desiredLiked))
    .catch((err: any) => {
      console.error('syncPostLikeToggle error:', err);
      return { ok: false, liked: Boolean(!desiredLiked), likesCount: 0, reason: 'فشل حفظ الإعجاب، يرجى المحاولة مرة أخرى' };
    });

  likeQueueMap.set(key, next);
  next.finally(() => {
    if (likeQueueMap.get(key) === next) {
      likeQueueMap.delete(key);
    }
  });
  return next;
}

export async function togglePostLike(postId: string, userId: string, desiredLiked?: boolean): Promise<boolean> {
  const res = await syncPostLikeToggle(postId, userId, desiredLiked);
  return res.liked;
}

// 8. المتابعة وإلغاء المتابعة (Follow / Unfollow)
export async function toggleFollow(followerId: string, followingId: string): Promise<boolean> {
  if (followerId === followingId) return false;
  const perm = await checkUserActionAllowed(followerId, 'interact');
  if (!perm.allowed) return false;

  const { data: existing } = await supabase
    .from('follows')
    .select('*')
    .eq('follower_id', followerId)
    .eq('following_id', followingId)
    .maybeSingle();

  if (existing) {
    await supabase.from('follows').delete().eq('follower_id', followerId).eq('following_id', followingId);
    return false; // unfollowed
  } else {
    await supabase.from('follows').insert({ follower_id: followerId, following_id: followingId });
    return true; // followed
  }
}

// 9. التحقق من حالة المتابعة
export async function checkIsFollowing(followerId: string, followingId: string): Promise<boolean> {
  if (!followerId || !followingId || followerId === followingId) return false;
  const { data } = await supabase
    .from('follows')
    .select('*')
    .eq('follower_id', followerId)
    .eq('following_id', followingId)
    .maybeSingle();
  return !!data;
}

// 10. التعليقات على التغريدة
export async function getPostComments(postId: string): Promise<CommentItem[]> {
  const { data, error } = await supabase
    .from('post_comments')
    .select(`*, profile:profiles(*)`)
    .eq('post_id', postId)
    .order('created_at', { ascending: true });

  return error ? [] : (data as CommentItem[]);
}

export async function addPostComment(postId: string, userId: string, content: string): Promise<CommentItem | null> {
  const perm = await checkUserActionAllowed(userId, 'interact');
  if (!perm.allowed) return null;
  const { data, error } = await supabase
    .from('post_comments')
    .insert({
      post_id: postId,
      user_id: userId,
      content
    })
    .select(`*, profile:profiles(*)`)
    .single();

  return error ? null : (data as CommentItem);
}

// 11. نظام الحظر المنفصل (حظر الحسابات في user_blocks وحظر المنشآت في business_blocks)
export interface BlockScopeOptions {
  scope?: 'account' | 'business';
  businessId?: string | null;
}

export async function toggleBlockUser(
  blockerId: string,
  blockedId: string,
  opts: BlockScopeOptions = {}
): Promise<boolean> {
  if (!blockerId || !blockedId || blockerId === blockedId) return false;
  const scope = opts.scope === 'business' && opts.businessId ? 'business' : 'account';
  const actorBizId = scope === 'business' ? (opts.businessId || null) : null;
  try {
    let q = supabase
      .from('user_blocks')
      .select('id')
      .eq('blocker_id', blockerId)
      .eq('blocked_id', blockedId)
      .eq('blocker_scope', scope);
    if (scope === 'business' && actorBizId) {
      q = q.eq('blocker_business_id', actorBizId);
    }
    const { data: existing } = await q.maybeSingle();

    if (existing) {
      let delQ = supabase
        .from('user_blocks')
        .delete()
        .eq('blocker_id', blockerId)
        .eq('blocked_id', blockedId)
        .eq('blocker_scope', scope);
      if (scope === 'business' && actorBizId) {
        delQ = delQ.eq('blocker_business_id', actorBizId);
      }
      const { error: delErr } = await delQ;
      if (delErr) {
        console.error('toggleBlockUser delete error:', delErr);
        return true;
      }
      return false;
    } else {
      if (scope === 'account') {
        try {
          await supabase.from('follows').delete().eq('follower_id', blockerId).eq('following_id', blockedId);
          await supabase.from('follows').delete().eq('follower_id', blockedId).eq('following_id', blockerId);
        } catch (_) {}
      }
      const { error: insErr } = await supabase.from('user_blocks').insert({
        blocker_id: blockerId,
        blocked_id: blockedId,
        blocker_scope: scope,
        blocker_business_id: actorBizId,
      });
      if (insErr) {
        console.error('toggleBlockUser insert error:', insErr);
        return false;
      }
      return true;
    }
  } catch (err) {
    console.error('toggleBlockUser error:', err);
    return false;
  }
}

export async function checkIsBlocked(
  userA: string,
  userB: string,
  opts: BlockScopeOptions = {}
): Promise<boolean> {
  if (!userA || !userB || userA === userB) return false;
  const scope = opts.scope === 'business' && opts.businessId ? 'business' : 'account';
  try {
    let q = supabase
      .from('user_blocks')
      .select('blocker_id')
      .eq('blocker_scope', scope)
      .or(`and(blocker_id.eq.${userA},blocked_id.eq.${userB}),and(blocker_id.eq.${userB},blocked_id.eq.${userA})`);
    if (scope === 'business' && opts.businessId) {
      q = q.eq('blocker_business_id', opts.businessId);
    }
    const { data } = await q.limit(1).maybeSingle();
    return !!data;
  } catch (_) {
    return false;
  }
}

export async function toggleBlockBusiness(
  blockerId: string,
  targetBusinessId: string,
  opts: BlockScopeOptions = {}
): Promise<boolean> {
  if (!blockerId || !targetBusinessId) return false;
  const scope = opts.scope === 'business' && opts.businessId ? 'business' : 'account';
  const actorBizId = scope === 'business' ? (opts.businessId || null) : null;
  try {
    let q = supabase
      .from('business_blocks')
      .select('id')
      .eq('blocker_id', blockerId)
      .eq('business_id', targetBusinessId)
      .eq('blocker_scope', scope);
    if (scope === 'business' && actorBizId) {
      q = q.eq('blocker_business_id', actorBizId);
    }
    const { data: existing } = await q.maybeSingle();

    if (existing) {
      let delQ = supabase
        .from('business_blocks')
        .delete()
        .eq('blocker_id', blockerId)
        .eq('business_id', targetBusinessId)
        .eq('blocker_scope', scope);
      if (scope === 'business' && actorBizId) {
        delQ = delQ.eq('blocker_business_id', actorBizId);
      }
      const { error: delErr } = await delQ;
      if (delErr) {
        console.error('toggleBlockBusiness delete error:', delErr);
        return true;
      }
      return false;
    } else {
      if (scope === 'account') {
        try {
          await supabase.from('business_follows').delete().eq('user_id', blockerId).eq('business_id', targetBusinessId);
        } catch (_) {}
      }
      const { error: insErr } = await supabase.from('business_blocks').insert({
        blocker_id: blockerId,
        business_id: targetBusinessId,
        blocker_scope: scope,
        blocker_business_id: actorBizId,
      });
      if (insErr) {
        console.error('toggleBlockBusiness insert error:', insErr);
        return false;
      }
      return true;
    }
  } catch (err) {
    console.error('toggleBlockBusiness error:', err);
    return false;
  }
}

export async function checkIsBusinessBlocked(
  blockerId: string,
  targetBusinessId: string,
  opts: BlockScopeOptions = {}
): Promise<boolean> {
  if (!blockerId || !targetBusinessId) return false;
  const scope = opts.scope === 'business' && opts.businessId ? 'business' : 'account';
  try {
    let q = supabase
      .from('business_blocks')
      .select('id')
      .eq('blocker_id', blockerId)
      .eq('business_id', targetBusinessId)
      .eq('blocker_scope', scope);
    if (scope === 'business' && opts.businessId) {
      q = q.eq('blocker_business_id', opts.businessId);
    }
    const { data } = await q.limit(1).maybeSingle();
    return !!data;
  } catch (_) {
    return false;
  }
}

// ═══════════════════════════════════════════════════════
// دوال جديدة: قوائم المتابعين والمتابَعين
// ═══════════════════════════════════════════════════════

export interface FollowUser {
  id: string;
  full_name: string;
  username: string;
  avatar_url: string;
  is_verified?: boolean;
  verification_type?: string;
  is_following?: boolean;
}

// جلب قائمة المتابعين (من يتابعونني)
export async function getFollowers(
  userId: string,
  currentUserId?: string
): Promise<FollowUser[]> {
  try {
    // 1) جلب IDs
    const { data: rows, error } = await supabase
      .from('follows')
      .select('follower_id')
      .eq('following_id', userId);
    
    if (error) {
      console.warn('getFollowers follows error:', error);
      return [];
    }
    if (!rows || rows.length === 0) return [];
    
    const ids = rows.map((r: any) => r.follower_id);
    
    // 2) جلب profiles يدوياً
    const { data: profiles, error: perr } = await supabase
      .from('profiles')
      .select('id, full_name, username, avatar_url, is_verified, verification_type')
      .in('id', ids);
    
    if (perr) {
      console.warn('getFollowers profiles error:', perr);
      return [];
    }
    
    // 3) is_following
    let myFollowing: string[] = [];
    if (currentUserId) {
      const { data: myF } = await supabase
        .from('follows')
        .select('following_id')
        .eq('follower_id', currentUserId);
      myFollowing = (myF || []).map((f: any) => f.following_id);
    }
    
    return (profiles || []).map((p: any) => ({
      id: p.id,
            parent_id: p.parent_id,
      full_name: p.full_name || 'مستخدم',
      username: p.username || 'user',
      avatar_url: p.avatar_url || '',
      is_verified: p.is_verified,
      verification_type: p.verification_type,
      is_following: myFollowing.includes(p.id),
    }));
  } catch (e) {
    console.warn('getFollowers exception:', e);
    return [];
  }
}

// جلب قائمة المتابَعين (من أتابعهم)
export async function getFollowing(
  userId: string,
  currentUserId?: string
): Promise<FollowUser[]> {
  try {
    const { data: rows, error } = await supabase
      .from('follows')
      .select('following_id')
      .eq('follower_id', userId);
    
    if (error) {
      console.warn('getFollowing follows error:', error);
      return [];
    }
    if (!rows || rows.length === 0) return [];
    
    const ids = rows.map((r: any) => r.following_id);
    
    const { data: profiles, error: perr } = await supabase
      .from('profiles')
      .select('id, full_name, username, avatar_url, is_verified, verification_type')
      .in('id', ids);
    
    if (perr) {
      console.warn('getFollowing profiles error:', perr);
      return [];
    }
    
    let myFollowing: string[] = [];
    if (currentUserId) {
      const { data: myF } = await supabase
        .from('follows')
        .select('following_id')
        .eq('follower_id', currentUserId);
      myFollowing = (myF || []).map((f: any) => f.following_id);
    }
    
    return (profiles || []).map((p: any) => ({
      id: p.id,
            parent_id: p.parent_id,
      full_name: p.full_name || 'مستخدم',
      username: p.username || 'user',
      avatar_url: p.avatar_url || '',
      is_verified: p.is_verified,
      verification_type: p.verification_type,
      is_following: myFollowing.includes(p.id),
    }));
  } catch (e) {
    console.warn('getFollowing exception:', e);
    return [];
  }
}

// إلغاء متابعة (تبسيط)
export async function unfollowUser(followerId: string, followingId: string): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('follows')
      .delete()
      .eq('follower_id', followerId)
      .eq('following_id', followingId);
    return !error;
  } catch {
    return false;
  }
}

