import React, { useEffect, useMemo, useState } from 'react';
import { PageDetailBundle, PageKind } from '../../../types/adminAccountsPages';
import {
  AccountStatusPill,
  formatDateAr,
  formatDateTimeAr,
  PageKindPill,
} from '../../../components/admin/accounts-pages/SharedAdminUI';
import { AdminConfirmDialog, AdminSelect, toArabicErrorMessage } from '../../../components/admin/accounts-pages/AndroidAdminKit';
import {
  managePageAdminRpc,
  moderatePageRpc,
  resolvePageTransferRequest,
  transferPageOwnershipRpc,
  unlinkPageOwner,
  updatePageAdminPermissions,
} from '../../../services/pagesAdminService';
import { maskEmail, maskPhone, moderatePostRpc } from '../../../services/accountsAdminService';
import { supabase } from '../../../lib/supabase';
import { VerifiedBadge, VerifiedBadgeVariant } from '../../../components/ui/VerifiedBadge';
import { HashtagText } from '../../../components/common/HashtagText';
import { XActionBar } from '../../../components/feed/XActionBar';
import { XVideoPlayer } from '../../../components/feed/XVideoPlayer';
import { XImagePlayer } from '../../../components/feed/XImagePlayer';
import {
  ExternalLink,
  Eye,
  EyeOff,
  ShieldAlert,
  UserPlus,
  Trash2,
  ArrowLeftRight,
  ArrowLeft,
  Heart,
  Repeat2,
} from 'lucide-react';

interface Props {
  tab: 'info' | 'ownership' | 'content' | 'followers';
  bundle: PageDetailBundle;
  canEdit: boolean;
  canViewPrivate: boolean;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

function toBadgeVariant(raw?: string | null): VerifiedBadgeVariant | null {
  if (!raw || raw === 'none') return null;
  if (raw === 'blue' || raw === 'gold' || raw === 'yellow' || raw === 'gray' || raw === 'silver') {
    return raw;
  }
  return 'gold';
}

function formatRelativeTimeAr(dateStr?: string | null): string {
  if (!dateStr) return '';
  const dt = new Date(dateStr);
  if (Number.isNaN(dt.getTime())) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - dt.getTime()) / 1000));
  if (diffSec < 60) return 'الآن';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `منذ ${diffMin} د`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `منذ ${diffHr} س`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `منذ ${diffDay} ي`;
  return dt.toLocaleDateString('ar-YE', { month: 'short', day: 'numeric' });
}

export const PageTabsInfoAndTeam: React.FC<Props> = ({
  tab, bundle, canEdit, canViewPrivate, onRefresh, onToast,
}) => {
  const { page, ownerProfile, admins, ownershipHistory, transferRequests, posts, comments, followers, candidateUsers } = bundle;

  const [name, setName] = useState(page.name);
  const [slug, setSlug] = useState(page.slug);
  const [city, setCity] = useState(page.city || '');
  const [phone, setPhone] = useState(page.phone || '');
  const [description, setDescription] = useState(page.description || '');
  const [pageKind, setPageKind] = useState<PageKind>(page.page_kind);

  const [newAdminUserId, setNewAdminUserId] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<'admin' | 'editor' | 'moderator'>('admin');
  const [permDrafts, setPermDrafts] = useState<Record<string, { can_post: boolean; can_reply_reviews: boolean; can_edit_info: boolean; can_manage_ads: boolean }>>({});
  const getAdminPerms = (a: any) => permDrafts[a.id] || {
    can_post: a.permissions?.can_post !== false,
    can_reply_reviews: a.permissions?.can_reply_reviews !== false,
    can_edit_info: Boolean(a.permissions?.can_edit_info),
    can_manage_ads: Boolean(a.permissions?.can_manage_ads),
  };
  const [newOwnerId, setNewOwnerId] = useState('');
  const [transferActionType, setTransferActionType] = useState<'transfer' | 'admin_assign' | 'owner_lost_recovery'>(
    page.owner_id ? 'transfer' : 'owner_lost_recovery'
  );

  const [repostItems, setRepostItems] = useState<any[]>([]);
  const [repostsLoading, setRepostsLoading] = useState(false);
  const [viewingImagePost, setViewingImagePost] = useState<any | null>(null);
  const [postFilter, setPostFilter] = useState<'all' | 'posts' | 'media' | 'hidden'>('all');

  const [confirmState, setConfirmState] = useState<{
    open: boolean; title: string; desc: string; danger?: boolean; action: (reason: string) => Promise<void>;
  } | null>(null);

  const runAction = async (fn: () => Promise<void>, okMsg: string) => {
    try { await fn(); onToast(okMsg, 'success'); await onRefresh(); }
    catch (e: any) { onToast(toArabicErrorMessage(e, 'تعذر تنفيذ الإجراء، يرجى المحاولة مرة أخرى.'), 'error'); }
  };

  // جلب إعادات النشر والاقتباسات الخاصة بالصفحة للقراءة فقط لتطابق عرض الموقع
  useEffect(() => {
    let active = true;
    if (tab !== 'content' || !page.id) return;

    const loadReposts = async () => {
      setRepostsLoading(true);
      try {
        const { data: reposts } = await supabase
          .from('post_reposts')
          .select('id, post_id, user_id, business_id, quote_text, created_at')
          .eq('business_id', page.id)
          .order('created_at', { ascending: false })
          .limit(50);

        if (!active || !reposts || reposts.length === 0) {
          if (active) setRepostItems([]);
          return;
        }

        const origIds = [...new Set(reposts.map((r: any) => r.post_id).filter(Boolean))];
        let originals: any[] = [];
        if (origIds.length > 0) {
          const { data } = await supabase
            .from('posts')
            .select('id, user_id, business_id, content, image_url, video_url, likes_count, comments_count, reposts_count, views_count, created_at, is_hidden')
            .in('id', origIds);
          originals = data || [];
        }

        const origUserIds = [...new Set(originals.map((p: any) => p.user_id).filter(Boolean))];
        const origBizIds = [...new Set(originals.map((p: any) => p.business_id).filter(Boolean))];

        const [origProfilesRes, origBizRes] = await Promise.all([
          origUserIds.length > 0
            ? supabase.from('profiles').select('id, full_name, username, avatar_url, verification_type, is_verified').in('id', origUserIds)
            : Promise.resolve({ data: [] as any[] }),
          origBizIds.length > 0
            ? supabase.from('businesses').select('id, name, slug, logo_url, is_verified, badge_type').in('id', origBizIds)
            : Promise.resolve({ data: [] as any[] }),
        ]);

        const origProfileMap = new Map((origProfilesRes.data || []).map((p: any) => [p.id, p]));
        const origBizMap = new Map((origBizRes.data || []).map((b: any) => [b.id, b]));

        const mapped = reposts
          .map((r: any) => {
            const orig = originals.find((p: any) => p.id === r.post_id);
            const origBiz = orig?.business_id ? origBizMap.get(orig.business_id) : null;
            const origProf = orig ? origProfileMap.get(orig.user_id) : null;
            const origName = origBiz ? origBiz.name : (origProf?.full_name || 'مستخدم');
            const origUser = origBiz ? (origBiz.slug || 'business') : (origProf?.username || 'user');
            const origAvatar = origBiz ? (origBiz.logo_url || '') : (origProf?.avatar_url || '');
            const origBadge = origBiz
              ? (origBiz.badge_type && origBiz.badge_type !== 'none' ? origBiz.badge_type : (origBiz.is_verified ? 'gold' : 'none'))
              : (origProf?.verification_type || (origProf?.is_verified ? 'blue' : 'none'));

            if (!r.quote_text) {
              if (!orig) return null;
              return {
                id: `repost-${r.id}`,
                originalId: orig.id,
                user_id: orig.user_id,
                authorId: orig.user_id,
                businessId: orig.business_id || undefined,
                isBusinessPost: Boolean(orig.business_id && origBiz),
                authorName: origName,
                authorUsername: origUser,
                authorAvatar: origAvatar,
                authorBadge: origBadge,
                badgeType: origBadge,
                reposterId: r.user_id,
                reposterName: page.name || 'منشأة',
                reposterUsername: page.slug || 'business',
                text: orig.content || '',
                content: orig.content || '',
                image: orig.image_url || undefined,
                image_url: orig.image_url || undefined,
                video: orig.video_url || undefined,
                video_url: orig.video_url || undefined,
                createdAt: orig.created_at,
                repostedAt: r.created_at,
                createdAtDisplay: formatDateTimeAr(orig.created_at),
                likes: orig.likes_count || 0,
                isLiked: false,
                likedBy: [],
                reposts: orig.reposts_count || 0,
                isReposted: true,
                repostedBy: [],
                replies: orig.comments_count || 0,
                views: orig.views_count || 1,
                isRepost: true,
                quote_text: undefined,
                original: null,
                is_hidden: Boolean(orig.is_hidden),
              };
            }

            return {
              id: `repost-${r.id}`,
              originalId: orig?.id || r.post_id,
              user_id: r.user_id,
              authorId: r.user_id,
              businessId: page.id,
              isBusinessPost: true,
              authorName: page.name || 'منشأة',
              authorUsername: page.slug || 'business',
              authorAvatar: page.logo_url || '',
              authorBadge: page.badge_type || 'none',
              badgeType: page.badge_type || 'none',
              reposterName: page.name || 'منشأة',
              reposterUsername: page.slug || 'business',
              text: r.quote_text,
              content: r.quote_text,
              createdAt: r.created_at,
              repostedAt: r.created_at,
              createdAtDisplay: formatDateTimeAr(r.created_at),
              likes: 0,
              reposts: 0,
              replies: 0,
              views: 1,
              isRepost: true,
              quote_text: r.quote_text,
              original: {
                id: orig?.id || 'deleted',
                authorName: origName,
                authorUsername: origUser,
                authorAvatar: origAvatar,
                authorBadge: origBadge,
                text: orig?.content || 'التغريدة الأصلية غير متاحة',
                image: orig?.image_url || null,
                createdAt: orig?.created_at ? formatDateAr(orig.created_at) : '',
              },
              is_hidden: false,
            };
          })
          .filter(Boolean);

        if (active) setRepostItems(mapped);
      } catch {
        if (active) setRepostItems([]);
      } finally {
        if (active) setRepostsLoading(false);
      }
    };

    loadReposts();
    return () => { active = false; };
  }, [tab, page.id, page.name, page.slug, page.logo_url, page.badge_type]);

  const siteFeedPosts = useMemo(() => {
    const directPosts = (posts || []).map((p: any) => ({
      id: p.id,
      rawPost: p,
      parent_id: p.parent_id,
      user_id: p.user_id,
      authorId: p.user_id,
      businessId: p.business_id || page.id,
      isBusinessPost: true,
      authorName: page.name || 'منشأة',
      authorUsername: page.slug || 'business',
      authorAvatar: page.logo_url || '',
      authorBadge: page.badge_type || 'none',
      badgeType: page.badge_type || 'none',
      text: p.content || '',
      content: p.content || '',
      image: p.image_url || undefined,
      image_url: p.image_url || undefined,
      video: p.video_url || undefined,
      video_url: p.video_url || undefined,
      createdAt: p.created_at,
      created_at: p.created_at,
      createdAtDisplay: formatDateTimeAr(p.created_at),
      likes: p.likes_count || 0,
      likedBy: [],
      isLiked: false,
      reposts: p.reposts_count || 0,
      repostedBy: [],
      isReposted: false,
      replies: p.comments_count || 0,
      views: p.views_count || 1,
      isRepost: false,
      is_hidden: Boolean(p.is_hidden),
      moderation_reason: p.moderation_reason,
    }));

    return [...directPosts, ...repostItems].sort((a: any, b: any) => {
      const da = new Date(a.repostedAt || a.createdAt || 0).getTime();
      const db = new Date(b.repostedAt || b.createdAt || 0).getTime();
      return db - da;
    });
  }, [posts, repostItems, page.id, page.name, page.slug, page.logo_url, page.badge_type]);

  const filteredSiteFeedPosts = useMemo(() => {
    if (postFilter === 'posts') return siteFeedPosts.filter((p) => !p.isRepost || !!p.quote_text);
    if (postFilter === 'media') return siteFeedPosts.filter((p) => Boolean(p.image || p.video_url || p.video));
    if (postFilter === 'hidden') return siteFeedPosts.filter((p) => Boolean(p.is_hidden));
    return siteFeedPosts;
  }, [siteFeedPosts, postFilter]);

  if (tab === 'info') {
    const infoRows: Array<{ label: string; value: React.ReactNode; multiline?: boolean }> = [
      { label: 'التصنيف / النشاط', value: page.category_name || page.business_type || '—' },
      { label: 'نوع الصفحة', value: <PageKindPill kind={page.page_kind} /> },
      { label: 'العنوان والمدينة', value: `${page.city || '—'}${page.address ? ` • ${page.address}` : ''}`, multiline: true },
      { label: 'الهاتف / الواتساب', value: <span dir="ltr">{maskPhone(page.phone || page.whatsapp, canViewPrivate)}</span> },
      { label: 'البريد الإلكتروني', value: maskEmail(page.email, canViewPrivate) },
      { label: 'الموقع الإلكتروني', value: <span dir="ltr" className="break-all">{page.website || '—'}</span> },
      { label: 'ساعات العمل', value: page.working_hours || '—', multiline: true },
      { label: 'الفروع', value: page.branches.length > 0 ? `${page.branches.length} فرع` : '—' },
      { label: 'تاريخ الإنشاء', value: formatDateTimeAr(page.created_at) },
      {
        label: 'الرابط العام',
        value: (
          <a
            href={`/business-page/${page.id}`}
            target="_blank"
            rel="noreferrer"
            className="text-white hover:underline inline-flex items-center gap-1.5 font-bold break-all"
          >
            <span dir="ltr">/business-page/{page.slug || page.id.slice(0, 8)}</span>
            <ExternalLink size={12} className="shrink-0" />
          </a>
        ),
      },
    ];

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-black border border-[#2F3336] rounded-xl p-3.5 sm:p-4 text-xs">
          <div className="divide-y divide-[#2F3336]/60">
            {infoRows.map((row) => (
              <div
                key={row.label}
                className={`py-2.5 first:pt-0 last:pb-0 flex gap-1.5 ${
                  row.multiline
                    ? 'flex-col sm:flex-row sm:items-start sm:justify-between'
                    : 'items-center justify-between'
                }`}
              >
                <span className="text-[#71767B] shrink-0">{row.label}:</span>
                <span className={`text-white font-semibold ${row.multiline ? 'leading-relaxed sm:text-left' : 'text-left'}`}>
                  {row.value}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-3 pt-3 md:pt-0 border-t md:border-t-0 md:border-r border-[#2F3336] md:pr-4">
            <h4 className="font-black text-white text-xs sm:text-sm">تعديل بيانات الصفحة إدارياً</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={!canEdit}
                placeholder="اسم الصفحة"
                className="h-10 bg-[#0B0B0B] border border-[#2F3336] focus:border-white rounded-lg px-3 text-white outline-none caret-white text-xs"
              />
              <input
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                disabled={!canEdit}
                placeholder="المعرف slug"
                dir="ltr"
                className="h-10 bg-[#0B0B0B] border border-[#2F3336] focus:border-white rounded-lg px-3 text-white outline-none caret-white text-xs"
              />
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                disabled={!canEdit}
                placeholder="المدينة"
                className="h-10 bg-[#0B0B0B] border border-[#2F3336] focus:border-white rounded-lg px-3 text-white outline-none caret-white text-xs"
              />
              <AdminSelect
                title="نوع الصفحة"
                disabled={!canEdit}
                value={pageKind}
                onChange={(v) => setPageKind(v as PageKind)}
                options={[
                  { value: 'business', label: 'منشأة' },
                  { value: 'company', label: 'شركة' },
                  { value: 'businessman', label: 'رجل أعمال' },
                ]}
              />
            </div>
            <input
              value={canViewPrivate ? phone : maskPhone(phone, false)}
              onChange={(e) => setPhone(e.target.value)}
              disabled={!canEdit || !canViewPrivate}
              placeholder="الهاتف"
              dir="ltr"
              className="w-full h-10 bg-[#0B0B0B] border border-[#2F3336] focus:border-white rounded-lg px-3 text-white outline-none caret-white text-xs"
            />
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={!canEdit}
              placeholder="النبذة والوصف"
              className="w-full bg-[#0B0B0B] border border-[#2F3336] focus:border-white rounded-lg p-3 text-white outline-none caret-white resize-none text-xs"
            />
            {canEdit && (
              <button
                type="button"
                onClick={() => setConfirmState({
                  open: true,
                  title: 'حفظ تعديلات الصفحة',
                  desc: 'سيتم تحديث بيانات الصفحة وتوثيق التعديل في سجل الإدارة.',
                  action: async (reason) => runAction(async () => {
                    await moderatePageRpc({ businessId: page.id, action: 'edit_info', reason, name, slug, city, phone: canViewPrivate ? phone : undefined, description, pageKind });
                    setConfirmState(null);
                  }, 'تم تحديث بيانات الصفحة'),
                })}
                className="w-full sm:w-auto min-h-[40px] px-5 py-2 rounded-full bg-white hover:bg-zinc-200 text-black font-black text-xs cursor-pointer transition"
              >
                حفظ التعديلات
              </button>
            )}
          </div>
        </div>
        {confirmState && (
          <AdminConfirmDialog
            open={confirmState.open}
            title={confirmState.title}
            description={confirmState.desc}
            variant={confirmState.danger ? 'danger' : 'warning'}
            requireReason
            onCancel={() => setConfirmState(null)}
            onConfirm={confirmState.action}
          />
        )}
      </div>
    );
  }

  if (tab === 'ownership') {
    return (
      <div className="space-y-4 text-xs">
        <div className="bg-black border border-[#2F3336] rounded-xl p-3.5 sm:p-4 space-y-2.5">
          <h4 className="font-black text-white">الحساب الشخصي المالك</h4>
          {ownerProfile ? (
            <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-lg bg-[#0B0B0B] border border-[#2F3336]">
              <div className="min-w-0">
                <div className="font-bold text-white">
                  {ownerProfile.full_name} <span className="text-[#71767B]" dir="ltr">@{ownerProfile.username}</span>
                </div>
                <div className="text-[11px] text-[#71767B] mt-0.5 break-all">
                  {maskEmail(ownerProfile.email, canViewPrivate)} • {maskPhone(ownerProfile.phone, canViewPrivate)}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {page.owner_status && <AccountStatusPill status={page.owner_status} />}
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setConfirmState({
                      open: true,
                      title: 'إلغاء ربط المالك بالصفحة',
                      desc: `سيتم إلغاء ارتباط ${ownerProfile.full_name} بملكية هذه الصفحة وتوثيق الإجراء في السجل.`,
                      danger: true,
                      action: async (reason) => runAction(async () => {
                        await unlinkPageOwner({ businessId: page.id, reason });
                        setConfirmState(null);
                      }, 'تم إلغاء ربط المالك بالصفحة بنجاح'),
                    })}
                    className="min-h-[34px] px-3 py-1.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-400 font-bold cursor-pointer hover:bg-rose-500/25 transition"
                  >
                    إلغاء الربط
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 flex items-center gap-2">
              <ShieldAlert size={16} className="shrink-0" />
              <span>تنبيه: هذه الصفحة بلا مالك حالي أو تعذر الوصول للمالك؛ يمكنك تعيين مالك معتمد أدناه.</span>
            </div>
          )}
        </div>

        <div className="bg-black border border-[#2F3336] rounded-xl p-3.5 sm:p-4 space-y-3">
          <h4 className="font-black text-white">المسؤولون والمشرفون المفوضون ({admins.length})</h4>
          {canEdit && (
            <div className="flex flex-col sm:flex-row flex-wrap gap-2">
              <div className="flex-1 min-w-[200px]">
                <AdminSelect
                  searchable
                  title="اختر حساباً لتفويضه"
                  value={newAdminUserId}
                  onChange={setNewAdminUserId}
                  options={[
                    { value: '', label: 'اختر حساباً لتفويضه...' },
                    ...candidateUsers.map((u) => ({ value: u.id, label: u.full_name, hint: `@${u.username}` })),
                  ]}
                />
              </div>
              <div className="w-full sm:w-36">
                <AdminSelect
                  title="الدور الإداري"
                  value={newAdminRole}
                  onChange={(v) => setNewAdminRole(v as any)}
                  options={[
                    { value: 'admin', label: 'مسؤول' },
                    { value: 'editor', label: 'محرر' },
                    { value: 'moderator', label: 'مشرف' },
                  ]}
                />
              </div>
              <button
                type="button"
                disabled={!newAdminUserId}
                onClick={() => setConfirmState({
                  open: true,
                  title: 'تعيين مسؤول مفوض',
                  desc: 'سيتم منح المستخدم صلاحية إدارة الصفحة وتوثيق الإجراء.',
                  action: async (reason) => runAction(async () => {
                    await managePageAdminRpc({ businessId: page.id, userId: newAdminUserId, operation: 'upsert', role: newAdminRole, reason });
                    setNewAdminUserId('');
                    setConfirmState(null);
                  }, 'تم تعيين المسؤول المفوض'),
                })}
                className="min-h-[40px] px-4 py-2 rounded-full bg-white hover:bg-zinc-200 text-black font-black flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer transition"
              >
                <UserPlus size={14} />
                <span>تعيين</span>
              </button>
            </div>
          )}

          {admins.length === 0 ? (
            <p className="text-[#71767B]">لا يوجد مسؤولون مفوضون حالياً.</p>
          ) : admins.map((a) => {
            const pObj = getAdminPerms(a);
            const permLabels: Array<[keyof typeof pObj, string]> = [
              ['can_post', 'النشر'],
              ['can_reply_reviews', 'الرد على التقييمات'],
              ['can_edit_info', 'تعديل البيانات'],
              ['can_manage_ads', 'إدارة الإعلانات'],
            ];
            return (
              <div key={a.id} className="p-3 rounded-lg bg-[#0B0B0B] border border-[#2F3336] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    {a.full_name} <span className="text-[#71767B]" dir="ltr">(@{a.username})</span> — <strong className="text-white">{a.role}</strong>
                  </span>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setConfirmState({
                        open: true,
                        title: 'إزالة مسؤول الصفحة',
                        desc: `سيتم سحب تفويض الإدارة من ${a.full_name}.`,
                        danger: true,
                        action: async (reason) => runAction(async () => {
                          await managePageAdminRpc({ businessId: page.id, userId: a.user_id, operation: 'remove', reason });
                          setConfirmState(null);
                        }, 'تمت إزالة المسؤول'),
                      })}
                      className="p-2 rounded-full bg-rose-500/15 text-rose-400 cursor-pointer shrink-0"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#2F3336]/60">
                  {permLabels.map(([k, lbl]) => (
                    <label key={k} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black border border-[#2F3336] text-[11px] cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!canEdit}
                        checked={pObj[k]}
                        onChange={(e) => setPermDrafts((prev) => ({ ...prev, [a.id]: { ...pObj, [k]: e.target.checked } }))}
                      />
                      <span>{lbl}</span>
                    </label>
                  ))}
                  {canEdit && permDrafts[a.id] && (
                    <button
                      type="button"
                      onClick={() => setConfirmState({
                        open: true,
                        title: 'حفظ صلاحيات المسؤول المفوّض',
                        desc: `تحديث صلاحيات ${a.full_name} وتوثيقها في سجل الإدارة.`,
                        action: async (reason) => runAction(async () => {
                          await updatePageAdminPermissions({ adminRowId: a.id, businessId: page.id, userId: a.user_id, permissions: pObj, reason });
                          setPermDrafts((prev) => { const n = { ...prev }; delete n[a.id]; return n; });
                          setConfirmState(null);
                        }, 'تم تحديث صلاحيات المسؤول'),
                      })}
                      className="px-3 py-1 rounded-full bg-white hover:bg-zinc-200 text-black font-black text-[11px] cursor-pointer transition"
                    >
                      حفظ الصلاحيات
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {canEdit && (
          <div className="bg-black border border-[#2F3336] rounded-xl p-3.5 sm:p-4 space-y-3">
            <h4 className="font-black text-white flex items-center gap-1.5">
              <ArrowLeftRight size={14} className="text-white shrink-0" />
              <span>نقل الملكية / معالجة فقدان المالك (اعتماد إداري حصري)</span>
            </h4>
            <div className="flex flex-col sm:flex-row flex-wrap gap-2">
              <div className="flex-1 min-w-[200px]">
                <AdminSelect
                  searchable
                  title="اختر الحساب الشخصي للمالك"
                  value={newOwnerId}
                  onChange={setNewOwnerId}
                  options={[
                    { value: '', label: 'اختر الحساب الشخصي للمالك الجديد...' },
                    ...candidateUsers.map((u) => ({ value: u.id, label: u.full_name, hint: `@${u.username}` })),
                  ]}
                />
              </div>
              <div className="w-full sm:w-56">
                <AdminSelect
                  title="نوع عملية الربط"
                  value={transferActionType}
                  onChange={(v) => setTransferActionType(v as any)}
                  options={[
                    { value: 'transfer', label: 'نقل ملكية معتمد' },
                    { value: 'owner_lost_recovery', label: 'استعادة صفحة فقدت مالكها' },
                    { value: 'admin_assign', label: 'تعيين مالك إدارياً' },
                  ]}
                />
              </div>
              <button
                type="button"
                disabled={!newOwnerId}
                onClick={() => setConfirmState({
                  open: true,
                  title: 'تأكيد تغيير ملكية الصفحة',
                  desc: 'سيتم نقل ملكية الصفحة وتوثيق المالك السابق والجديد في سجل الملكية غير القابل للتعديل.',
                  danger: true,
                  action: async (reason) => runAction(async () => {
                    await transferPageOwnershipRpc({ businessId: page.id, newOwnerId, actionType: transferActionType, reason });
                    setNewOwnerId('');
                    setConfirmState(null);
                  }, 'تم تحديث ملكية الصفحة وتوثيق السجل'),
                })}
                className="min-h-[40px] px-4 py-2 rounded-full bg-white hover:bg-zinc-200 text-black font-black disabled:opacity-40 cursor-pointer transition"
              >
                اعتماد النقل
              </button>
            </div>
          </div>
        )}

        {transferRequests.length > 0 && (
          <div className="bg-black border border-[#2F3336] rounded-xl p-3.5 sm:p-4 space-y-2.5">
            <h4 className="font-black text-white">طلبات نقل واستعادة الملكية ({transferRequests.length})</h4>
            {transferRequests.map((tr: any) => {
              const fromU = candidateUsers.find((u) => u.id === tr.from_user_id);
              const toU = candidateUsers.find((u) => u.id === tr.to_user_id);
              return (
                <div key={tr.id} className="p-3 rounded-lg bg-[#0B0B0B] border border-[#2F3336] space-y-1.5">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-white">
                      {tr.request_kind === 'owner_recovery' ? 'استعادة مالك مفقود' : 'طلب نقل ملكية'}
                    </span>
                    <span className="text-[11px] text-white font-bold px-2 py-0.5 rounded-full bg-white/10">{tr.status}</span>
                  </div>
                  <div className="text-[11px] text-zinc-300 flex items-center flex-wrap gap-1.5">
                    <span>من: {fromU?.full_name || tr.from_user_id || '—'}</span>
                    <ArrowLeft size={12} className="text-[#71767B]" />
                    <span>إلى: {toU?.full_name || tr.to_user_id}</span>
                  </div>
                  <div className="text-[11px] text-[#71767B]">السبب: {tr.reason} • {formatDateTimeAr(tr.created_at)}</div>
                  {tr.review_note && <div className="text-[11px] text-emerald-300">ملاحظة المراجعة: {tr.review_note}</div>}
                  {canEdit && tr.status === 'pending' && (
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setConfirmState({
                          open: true,
                          title: 'اعتماد طلب نقل الملكية',
                          desc: 'سيتم نقل ملكية الصفحة للمستخدم المطلوب وتسجيل السجل.',
                          danger: true,
                          action: async (reason) => runAction(async () => {
                            await resolvePageTransferRequest({ request: tr, decision: 'approved', reason });
                            setConfirmState(null);
                          }, 'تم اعتماد طلب نقل الملكية'),
                        })}
                        className="px-3.5 py-1.5 rounded-full bg-white hover:bg-zinc-200 text-black font-black cursor-pointer transition"
                      >
                        موافقة وتنفيذ
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmState({
                          open: true,
                          title: 'رفض طلب نقل الملكية',
                          desc: 'أدخل سبب رفض الطلب.',
                          danger: true,
                          action: async (reason) => runAction(async () => {
                            await resolvePageTransferRequest({ request: tr, decision: 'rejected', reason });
                            setConfirmState(null);
                          }, 'تم رفض الطلب'),
                        })}
                        className="px-3.5 py-1.5 rounded-full bg-rose-500/15 text-rose-400 font-bold cursor-pointer"
                      >
                        رفض
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="bg-black border border-[#2F3336] rounded-xl p-3.5 sm:p-4 space-y-2.5">
          <h4 className="font-black text-white">سجل تغييرات الملكية ({ownershipHistory.length}) • طلبات النقل ({transferRequests.length})</h4>
          {ownershipHistory.length === 0 ? (
            <p className="text-[#71767B]">لا توجد تغييرات ملكية مسجلة.</p>
          ) : ownershipHistory.map((h) => (
            <div key={h.id} className="p-3 rounded-lg bg-[#0B0B0B] border border-[#2F3336] space-y-1">
              <div className="flex justify-between items-center gap-2">
                <span className="text-white font-bold">{h.action_type}</span>
                <span className="text-[10px] text-[#71767B]">{formatDateTimeAr(h.created_at)}</span>
              </div>
              <div className="flex items-center flex-wrap gap-1.5 text-zinc-200">
                <span>من: {h.previous_owner_name || '—'}</span>
                <ArrowLeft size={12} className="text-[#71767B]" />
                <span>إلى: {h.new_owner_name || '—'}</span>
              </div>
              <div className="text-[11px] text-[#71767B]">السبب: {h.reason} • المنفذ: {h.performed_by_email || '—'}</div>
            </div>
          ))}
        </div>
        {confirmState && (
          <AdminConfirmDialog
            open={confirmState.open}
            title={confirmState.title}
            description={confirmState.desc}
            variant={confirmState.danger ? 'danger' : 'warning'}
            requireReason
            onCancel={() => setConfirmState(null)}
            onConfirm={confirmState.action}
          />
        )}
      </div>
    );
  }

  if (tab === 'content') {
    const filterButtons: Array<{ id: typeof postFilter; label: string }> = [
      { id: 'all', label: `الكل (${siteFeedPosts.length})` },
      { id: 'posts', label: 'المنشورات والاقتباسات' },
      { id: 'media', label: 'الوسائط' },
      { id: 'hidden', label: `المخفية (${siteFeedPosts.filter((x) => x.is_hidden).length})` },
    ];

    return (
      <div className="space-y-3 text-xs">
        <div className="bg-black border border-[#2F3336] rounded-xl overflow-hidden">
          <div className="p-3.5 sm:p-4 border-b border-[#2F3336] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <div>
              <h4 className="font-black text-white text-xs sm:text-sm">
                منشورات الصفحة كما تظهر في الموقع ({siteFeedPosts.length}) • التعليقات ({comments.length})
              </h4>
              {repostsLoading && (
                <p className="text-[11px] text-[#71767B] mt-0.5">جارٍ مزامنة إعادات النشر والاقتباسات...</p>
              )}
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {filterButtons.map((fb) => (
                <button
                  key={fb.id}
                  type="button"
                  onClick={() => setPostFilter(fb.id)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap cursor-pointer transition ${
                    postFilter === fb.id
                      ? 'bg-white text-black font-black'
                      : 'bg-[#0B0B0B] text-[#71767B] border border-[#2F3336] hover:text-white'
                  }`}
                >
                  {fb.label}
                </button>
              ))}
            </div>
          </div>

          {filteredSiteFeedPosts.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#71767B]">
              لا توجد منشورات مطابقة في هذا التصنيف.
            </div>
          ) : (
            <div className="divide-y divide-[#2F3336]/50 bg-black">
              {filteredSiteFeedPosts.map((post) => {
                const authorBadgeVar = toBadgeVariant(post.authorBadge);
                const quoteOrigBadgeVar = post.original
                  ? toBadgeVariant((post.original as any).badgeType || (post.original as any).authorBadge)
                  : null;

                return (
                  <article
                    key={post.id}
                    className={`p-3 sm:p-4 transition ${
                      post.is_hidden ? 'bg-rose-950/15' : 'bg-black hover:bg-white/[0.02]'
                    }`}
                  >
                    {post.isRepost && !post.quote_text && (
                      <div className="flex items-center gap-2 text-[#71767B] text-[12px] font-bold mb-1.5 pr-[42px] select-none">
                        <Repeat2 size={14} className="shrink-0" />
                        <span>أعاد {post.reposterName || page.name} النشر</span>
                      </div>
                    )}

                    <div className="flex gap-3">
                      <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-zinc-900 border border-[#2F3336] flex items-center justify-center shrink-0 overflow-hidden font-bold text-white text-base">
                        {post.authorAvatar ? (
                          <img src={post.authorAvatar} alt={post.authorName || page.name} className="w-full h-full object-cover" />
                        ) : (
                          <span>{post.authorName?.[0] || page.name?.[0] || 'ص'}</span>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                            <span className="font-bold text-white text-[13px] truncate max-w-[140px] sm:max-w-[200px]">
                              {post.authorName || page.name}
                            </span>
                            {authorBadgeVar && <VerifiedBadge variant={authorBadgeVar} size={14.5} />}
                            <span className="text-[#71767B] text-[11.5px] truncate max-w-[90px] sm:max-w-[120px]" dir="ltr">
                              @{post.authorUsername || page.slug}
                            </span>
                            <span className="text-[#71767B] text-[10.5px]">·</span>
                            <span
                              className="text-[#71767B] text-[11px] whitespace-nowrap shrink-0"
                              title={post.createdAtDisplay || post.createdAt}
                            >
                              {formatRelativeTimeAr(post.createdAt)}
                            </span>
                            {post.is_hidden && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30">
                                مخفي إدارياً
                              </span>
                            )}
                          </div>

                          {canEdit && post.rawPost && (
                            <button
                              type="button"
                              onClick={() => setConfirmState({
                                open: true,
                                title: post.rawPost.is_hidden ? 'استعادة المنشور' : 'إخفاء منشور مخالف',
                                desc: 'سيتم تحديث ظهور المنشور وتوثيق السبب.',
                                danger: !post.rawPost.is_hidden,
                                action: async (reason) => runAction(async () => {
                                  await moderatePostRpc(post.rawPost.id, !post.rawPost.is_hidden, reason);
                                  setConfirmState(null);
                                }, 'تم تحديث حالة المنشور'),
                              })}
                              className={`shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-bold border cursor-pointer transition ${
                                post.rawPost.is_hidden
                                  ? 'bg-white text-black border-white hover:bg-zinc-200'
                                  : 'bg-[#0B0B0B] text-white border-[#2F3336] hover:border-white'
                              }`}
                            >
                              {post.rawPost.is_hidden ? <Eye size={12} /> : <EyeOff size={12} />}
                              <span>{post.rawPost.is_hidden ? 'استعادة' : 'إخفاء'}</span>
                            </button>
                          )}
                        </div>

                        {/* اقتباس — نص + بطاقة */}
                        {post.isRepost && post.quote_text ? (
                          <div className="mt-2">
                            <p className="text-[13.5px] leading-[20px] text-[#D6D9DB] whitespace-pre-wrap break-words font-normal select-text">
                              <HashtagText text={post.quote_text} />
                            </p>
                            {!post.original ? (
                              <p className="text-[#71767B] text-xs py-2 text-center">التغريدة الأصلية غير متاحة</p>
                            ) : (
                              <div className="mt-2.5 rounded-[12px] border border-white/[0.1] bg-[#0B0B0B] p-2.5 select-none overflow-hidden">
                                <div className="flex items-center flex-nowrap min-w-0 w-full gap-1.5 text-xs mb-1.5 overflow-hidden" dir="rtl">
                                  <div className="w-[18px] h-[18px] rounded-full bg-zinc-800 overflow-hidden shrink-0">
                                    {post.original.authorAvatar ? (
                                      <img src={post.original.authorAvatar} alt="" className="w-full h-full object-cover" />
                                    ) : (
                                      <span className="text-white text-[10px] font-bold flex items-center justify-center w-full h-full">
                                        {post.original.authorName?.[0]}
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1 shrink min-w-0 max-w-[140px] sm:max-w-[170px]">
                                    <span className="font-bold text-[#E7E9EA] truncate text-[13px]">{post.original.authorName}</span>
                                    {quoteOrigBadgeVar && <VerifiedBadge variant={quoteOrigBadgeVar} size={14} />}
                                  </div>
                                  <span className="text-[#71767B] truncate text-[12px] shrink max-w-[85px] sm:max-w-[110px]" dir="ltr">
                                    @{post.original.authorUsername}
                                  </span>
                                  {post.original.createdAt && (
                                    <>
                                      <span className="text-[#71767B] text-[11px] shrink-0">·</span>
                                      <span className="text-[#71767B] text-[12px] shrink-0">{post.original.createdAt}</span>
                                    </>
                                  )}
                                </div>
                                <p className="text-[13px] text-[#E7E9EA] leading-[1.38] whitespace-pre-wrap line-clamp-4">
                                  <HashtagText text={post.original.text} expandable={false} />
                                </p>
                                {post.original.image && (
                                  <div className="mt-2.5 rounded-[10px] overflow-hidden max-h-60 bg-black">
                                    <img
                                      src={post.original.image}
                                      alt=""
                                      className="w-full h-full object-cover cursor-pointer"
                                      onClick={() => setViewingImagePost(post.original)}
                                    />
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        ) : (
                          post.text ? (
                            <p className="mt-1 text-[13.5px] leading-[20px] text-[#D6D9DB] whitespace-pre-wrap break-words font-normal select-text">
                              <HashtagText text={post.text} />
                            </p>
                          ) : null
                        )}

                        {/* فيديو المنشور */}
                        {(!post.isRepost || !post.quote_text) && (post.video_url || post.video) && (
                          <div className="mt-3">
                            <XVideoPlayer
                              src={post.video_url || post.video}
                              tweet={post}
                              authorName={post.authorName || page.name}
                              authorUsername={post.authorUsername || page.slug}
                              authorAvatar={post.authorAvatar || page.logo_url || ''}
                              onReply={() => {}}
                              onLike={() => {}}
                              onViewEngagements={() => {}}
                              onRepost={() => {}}
                              onShare={() => {}}
                              onBookmark={() => {}}
                            />
                          </div>
                        )}

                        {/* صورة المنشور */}
                        {(!post.isRepost || !post.quote_text) && post.image && !post.video_url && !post.video && (
                          <div className="mt-3 rounded-2xl overflow-hidden border border-[#2F3336]/50 max-h-96 bg-black">
                            <img
                              src={post.image}
                              alt="صورة المنشور"
                              className="w-full h-full object-cover cursor-pointer"
                              onClick={() => setViewingImagePost(post)}
                            />
                          </div>
                        )}

                        {/* شريط التفاعل كما في الموقع */}
                        <XActionBar
                          isBusinessPost={true}
                          tweet={post}
                          onRate={() => {}}
                          onReply={() => {}}
                          onRepost={() => {}}
                          onLike={() => {}}
                          onBookmark={() => {}}
                          onShare={() => {}}
                          onViewEngagements={() => {}}
                        />
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {viewingImagePost && (
          <XImagePlayer
            src={viewingImagePost.image || viewingImagePost.image_url}
            tweet={viewingImagePost}
            authorName={viewingImagePost.authorName || page.name}
            authorUsername={viewingImagePost.authorUsername || page.slug}
            authorAvatar={viewingImagePost.authorAvatar || page.logo_url || ''}
            currentUserAvatar={page.logo_url || ''}
            onClose={() => setViewingImagePost(null)}
            onReply={() => setViewingImagePost(null)}
            onLike={() => {}}
            onRepost={() => {}}
            onBookmark={() => {}}
            onShare={() => {}}
          />
        )}

        {confirmState && (
          <AdminConfirmDialog
            open={confirmState.open}
            title={confirmState.title}
            description={confirmState.desc}
            variant={confirmState.danger ? 'danger' : 'warning'}
            requireReason
            onCancel={() => setConfirmState(null)}
            onConfirm={confirmState.action}
          />
        )}
      </div>
    );
  }

  const topPosts = [...posts]
    .sort((a, b) => (b.likes_count + b.reposts_count + b.comments_count) - (a.likes_count + a.reposts_count + a.comments_count))
    .slice(0, 5);

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-3 gap-2.5 text-center">
        <div className="bg-black border border-[#2F3336] rounded-xl p-3">
          <div className="text-lg font-black text-white">{page.followers_count}</div>
          <div className="text-[#71767B] mt-0.5">المتابعون</div>
        </div>
        <div className="bg-black border border-[#2F3336] rounded-xl p-3">
          <div className="text-lg font-black text-white">{page.interactions_count}</div>
          <div className="text-[#71767B] mt-0.5">إجمالي التفاعلات</div>
        </div>
        <div className="bg-black border border-[#2F3336] rounded-xl p-3">
          <div className="text-lg font-black text-sky-400">{posts.reduce((s, p) => s + Number(p.views_count || 0), 0)}</div>
          <div className="text-[#71767B] mt-0.5">المشاهدات</div>
        </div>
      </div>

      <div className="bg-black border border-[#2F3336] rounded-xl p-3.5 sm:p-4 space-y-2.5">
        <h4 className="font-black text-white">المنشورات الأعلى أداءً</h4>
        {topPosts.length === 0 ? (
          <p className="text-[#71767B]">لا توجد منشورات.</p>
        ) : topPosts.map((p) => (
          <div key={p.id} className="p-3 rounded-lg bg-[#0B0B0B] border border-[#2F3336] flex justify-between items-center gap-3">
            <span className="truncate text-zinc-200">{p.content || '(منشور وسائط)'}</span>
            <span className="shrink-0 inline-flex items-center gap-2.5 text-white font-bold">
              <span className="inline-flex items-center gap-1">
                <Heart size={12} className="text-rose-400" />
                <span>{p.likes_count || 0}</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <Repeat2 size={13} className="text-emerald-400" />
                <span>{p.reposts_count || 0}</span>
              </span>
            </span>
          </div>
        ))}
      </div>

      <div className="bg-black border border-[#2F3336] rounded-xl p-3.5 sm:p-4 space-y-2 max-h-60 overflow-y-auto">
        <h4 className="font-black text-white">قائمة المتابعين ({followers.length})</h4>
        {followers.length === 0 ? (
          <p className="text-[#71767B]">لا يوجد متابعون مسجلون.</p>
        ) : followers.map((f) => (
          <div key={f.id} className="flex justify-between items-center py-2 border-b border-[#2F3336]/50 last:border-b-0">
            <span className="truncate">
              {f.full_name} <span className="text-[#71767B]" dir="ltr">@{f.username}</span>
            </span>
            <span className="text-[#71767B] shrink-0">{formatDateAr(f.created_at)}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
