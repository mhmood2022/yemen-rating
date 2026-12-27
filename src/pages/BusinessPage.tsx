import { Store as YrMarketStoreIcon } from 'lucide-react';
import { getEffectivePrice } from '../services/marketplaceService';
import type { MarketListing } from '../types/marketplace';
import { MarketListingCard } from '../components/market/MarketListingCard';
import { BusinessProductsSection } from '../components/market/BusinessProductsSection';
import { fetchBusinessMarketListings } from '../services/marketplaceService';
import {
  DEFAULT_CATEGORY_POLICY,
  fetchBusinessServices,
  fetchCategoryPolicy,
  fetchTransportRoutes,
  type BusinessServiceItem,
} from '../services/categoryPoliciesService';
import { fetchBusinessOffersV2, type OfferV2Record } from '../services/offersV2Service';
import type { BusinessTransportRoute, CategoryPolicyRecord } from '../types/commercePhase2';
import { XBottomSheet } from '../components/ui/XBottomSheet';
import { ReplyBar } from '../components/community/ReplyBar';
import { RatingStars } from '../components/common/RatingStars';
import { DAYS_AR, WorkingSchedule, createDefaultSchedule, formatTimeAr, summarizeSchedule, getLiveOpenStatus } from '../utils/workingHours';
import { XSpinner } from '../components/ui/LoadingSpinner';
import { XActionBar } from '../components/feed/XActionBar';
import { XVideoPlayer } from '../components/feed/XVideoPlayer';
import { toggleBookmarkItem } from '../services/bookmarksService';

'use client';

import PostEngagementsModal from '../components/feed/PostEngagementsModal';
import { RichTextarea } from '../components/common/RichTextarea';
import { ImageCropper } from '../components/common/ImageCropper';
import { ProfileImageViewer } from '../components/common/ProfileImageViewer';
import { DirectMessageSheet } from '../components/messages/DirectMessageSheet';
import { HashtagText } from '../components/common/HashtagText';
import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { XImagePlayer } from '../components/feed/XImagePlayer';
import { useNavigate, useSearchParams, useLocation, useParams } from 'react-router-dom';
import { supabase } from "../lib/supabase";
import { yrToast } from "../components/ui/Toast";
import { getAnonymousSessionHash, trackMarketEvent } from "../services/marketIntelligenceTracker";
import { getAccess } from "../lib/access";
import { loadActiveIdentityProfile, setSavedIdentityScope } from "../services/identityService";
import { getUserProfile, updateUserProfile, getUserPosts, createPost, deletePost, togglePostLike, syncPostLikeToggle, toggleFollow, checkIsFollowing, toggleBlockUser, checkIsBlocked, toggleBlockBusiness, checkIsBusinessBlocked, uploadSocialImage, checkUserActionAllowed, Profile, PostItem } from "../services/socialService";
import { Star, ArrowRight, ArrowLeft, BarChart2,
  RotateCw,
  MoreHorizontal,
  MapPin,
  ExternalLink,
  Calendar,
  Cake,
  CheckCircle2,
  Heart,
  MessageCircle,
  Repeat2,
  Share, Share2,
  Plus,
  Check,
  ChevronDown,
  Camera,
  X,
  Image as ImageIcon,
  Pin,
  Trash2,
  Edit3,
  Loader2,
  Home,
  MessageSquare,
  User,
  Phone,
  Mail,
  LogOut,
  UserPlus,
  UserCheck,
  Lock,
  BarChart,
  Bell,
  AlertTriangle,
  Flag,
  Globe,
  Video,
  CreditCard, Building2, Briefcase, Clock , Sparkles, Info} from 'lucide-react';
import { AuthModal } from '../components/auth/AuthModal';
import { ReportPage } from '../components/community/ReportPage';
import { RateBusinessModal } from '../components/reviews/RateBusinessModal';
import {
  getMyBusinessPage,
  getBusinessPageById,
  updateBusinessPage,
  getBusinessPosts,
  getBusinessReviews,
  submitBusinessReview,
  checkIsFollowingBusiness,
  toggleBusinessFollow,
  BusinessPageRecord,
  BusinessReviewRecord,
} from '../services/businessPageService';

interface Post {
  is_pinned?: boolean;
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorAvatar: string;
  authorBadge?: any;
  text: string;
  image?: string;
  video?: string;
  video_url?: string;
  quote_text?: string;
  original?: any;
  isRepost?: boolean;
  isReposted?: boolean;
  originalId?: string;
  reposterId?: string;
  reposterName?: string;
  reposterUsername?: string;
  parent_id?: string | null;
  createdAt: string;
  createdAtDisplay?: string;
  isPinned?: boolean;
  likes: number;
  likedBy?: string[];
  replies: number;
  reposts: number;
  views: number;
}


// دالة حفظ آمنة تحمي من QuotaExceededError وتضمن عدم امتلاء الذاكرة
const safeSetStorage = (key: string, data: any) => {
  try {
    let payload = data;
    // إذا كانت منشورات، نكتفي بأحدث 40 منشوراً لحماية المساحة
    if (Array.isArray(payload) && payload.length > 40) {
      payload = payload.slice(0, 40);
    }
    localStorage.setItem(key, JSON.stringify(payload));
  } catch (err) {
    console.warn('Storage limit reached, auto-pruning...', err);
    try {
      // تفريغ المخلفات القديمة وحفظ الأحدث فقط
      if (Array.isArray(data)) {
        localStorage.setItem(key, JSON.stringify(data.slice(0, 20)));
      }
    } catch (_) {}
  }
};

const GLOBAL_FEED_KEY = 'yr_community_global_posts';
const USERS_DIR_KEY = 'yr_users_directory';
const FOLLOWS_KEY = 'yr_social_follows'; // { [followerId]: [followingIds] }

// دالة تصغير وضغط الصور الذكية حتى تعمل على أي هاتف دون تجاوز الذاكرة
const compressImage = (file: File, maxWidth: number, maxHeight: number, quality = 0.8): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(e.target?.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = e.target?.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};


const VerifiedBadge: React.FC<{ type?: string | boolean; size?: number }> = ({ type, size = 19 }) => {
  // 1. معالجة القيم الفارغة أو "none"
  if (!type || type === "none") return null;
  const bType = type === true ? "blue" : type;
  if (bType === "none") return null;

  // 2. خريطة الألوان الصحيحة
  const colors: Record<string, string> = { 
    blue: "#1D9BF0", 
    gold: "#E5B800", 
    gray: "#9CA3AF", 
    silver: "#9CA3AF" 
  };
  
  // 3. إذا كان اللون غير معروف، لا تعرض شيئاً
  const fill = colors[bType];
  if (!fill) return null;




  

  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="inline-block flex-shrink-0 align-middle mr-1.5 drop-shadow-sm">
      <path d="M22.5 12.5c0-1.58-.875-2.95-2.148-3.6.154-.435.238-.905.238-1.4 0-2.21-1.79-4-4-4-.495 0-.965.084-1.4.238C14.55 2.475 13.18 1.6 11.6 1.6s-2.95.875-3.6 2.148c-.435-.154-.905-.238-1.4-.238-2.21 0-4 1.79-4 4 0 .495.084.965.238 1.4C1.575 9.55.7 10.92.7 12.5s.875 2.95 2.148 3.6c-.154.435-.238.905-.238 1.4 0 2.21 1.79 4 4 4 .495 0 .965-.084 1.4-.238.65 1.273 2.02 2.148 3.6 2.148s2.95-.875 3.6-2.148c.435.154.905.238 1.4.238 2.21 0 4-1.79 4-4 0-.495-.084-.965-.238-1.4 1.273-.65 2.148-2.02 2.148-3.6z" fill={fill} />
      <path d="M9.8 16.2l-3.5-3.5 1.4-1.4 2.1 2.1 5.6-5.6 1.4 1.4-7 7z" fill="#000000" />
    </svg>
  );
};

const BUSINESS_CATEGORY_LABELS: Record<string, string> = {
  SHOP: 'المحلات والمتاجر',
  BANK: 'البنوك والصرافة',
  WALLET: 'المحافظ الإلكترونية',
  TRANSPORT: 'شركات النقل',
  HOSPITAL: 'المستشفيات',
  CLINIC: 'العيادات',
  LAB: 'المختبرات',
  PHARMACY: 'الصيدليات',
  UNIVERSITY: 'الجامعات',
  SCHOOL: 'المدارس',
  HOTEL: 'الفنادق',
  CHALET: 'الشاليهات',
  PARK: 'الحدائق',
  HALL: 'صالات الأفراح',
  BARBER: 'الحلاقون',
  SALON: 'الكوافير',
  STEAM_BATH: 'الحمامات البخارية',
  CAFE: 'الكافيهات',
  BUFFET: 'البوفيهات',
  RESTAURANT: 'المطاعم والأغذية',
  SUPERMARKET: 'السوبرماركت',
  SHOPPING_CENTER: 'مراكز التسوق',
  MALL: 'المولات',
  CLEANING: 'شركات التنظيف',
  CAR_SHOWROOM: 'معارض السيارات',
  MOTORCYCLE_SHOWROOM: 'معارض الدراجات النارية',
  CLOTHING_SHOES: 'محلات الملابس والأحذية',
  GOLD: 'محلات الذهب',
  POULTRY: 'مزارع الدواجن',
  OPTICS: 'البصريات والسمعيات',
  ENERGY: 'أنظمة الطاقة',
  TECH: 'تكنولوجيا',
  PHONES: 'سوق الهواتف',
  SERVICE: 'خدمات عامة',
};

function formatBusinessCategory(raw?: string | null): string {
  const val = (raw || '').trim();
  if (!val) return '';
  return BUSINESS_CATEGORY_LABELS[val] || BUSINESS_CATEGORY_LABELS[val.toUpperCase()] || val;
}

export const BusinessPage: React.FC = () => {
  const { id: routeBusinessId } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const routerLocation = useLocation();
  const navState = (routerLocation.state as any) || {};
  const targetIdParam = searchParams.get('id');

  const initialBiz = React.useMemo<BusinessPageRecord | null>(() => {
    const candidate = (navState?.businessCache || (navState?.id && navState?.name ? navState : null)) as BusinessPageRecord | null;
    if (candidate?.id && (!routeBusinessId || candidate.id === routeBusinessId)) {
      return candidate;
    }
    try {
      const raw = localStorage.getItem('yr_my_business_cache');
      if (raw) {
        const cached = JSON.parse(raw) as BusinessPageRecord;
        if (cached?.id && (!routeBusinessId || cached.id === routeBusinessId)) {
          return cached;
        }
      }
    } catch {}
    try {
      const idRaw = localStorage.getItem('yr_active_identity_cache');
      if (idRaw) {
        const idObj = JSON.parse(idRaw);
        const bp = idObj?.businessPage;
        if (bp?.id && (!routeBusinessId || bp.id === routeBusinessId)) {
          return {
            id: bp.id,
            ownerId: idObj.userId || '',
            name: bp.name || idObj.name || '',
            username: bp.username || 'business',
            avatarUrl: bp.avatarUrl || idObj.avatarUrl || '',
            coverUrl: bp.coverUrl || '',
            description: bp.description || '',
            city: bp.city || '',
            phone: bp.phone || '',
            rating: Number(bp.rating || 0),
            reviewCount: Number(bp.reviewCount || 0),
            followersCount: Number(bp.followersCount || 0),
            verificationType: bp.verificationType || 'none',
          } as BusinessPageRecord;
        }
      }
    } catch {}
    return null;
  }, []);

  const [loading, setLoading] = useState(() => !initialBiz);
  const [showMySentToast, setShowMySentToast] = useState(false);
  const [showCommunitySwitchModal, setShowCommunitySwitchModal] = useState(false);
  const [selectedCommunityIdentity, setSelectedCommunityIdentity] = useState<'business' | 'personal'>('business');

      const [viewingImagePost, setViewingImagePost] = useState<any>(null);

  
  const handleGlobalScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const currentScrollY = e.currentTarget.scrollTop;
    if (currentScrollY > lastScrollY.current && currentScrollY > 40) {
      document.body.classList.add('hide-bottom-nav');
    } else {
      document.body.classList.remove('hide-bottom-nav');
    }
    lastScrollY.current = currentScrollY;
  };


  
  

  const [ownedBusinessId, setOwnedBusinessId] = useState<string | null>(null);
  const [businessPage, setBusinessPage] = useState<BusinessPageRecord | null>(initialBiz);
  const [bizRating, setBizRating] = useState<number>(Number(initialBiz?.rating || 0));
  const [bizReviewCount, setBizReviewCount] = useState<number>(Number(initialBiz?.reviewCount || 0));
  const [bizReviews, setBizReviews] = useState<BusinessReviewRecord[]>([]);
  const [isRateModalOpen, setIsRateModalOpen] = useState(false);
  const [debugInfo, setDebugInfo] = useState<string>('بدء...');
  const [sessionUser, setSessionUser] = useState<any>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [isOwner, setIsOwner] = useState(() => {
    if (searchParams.get('visitor') === '1') return false;
    if (typeof navState?.isOwner === 'boolean') return navState.isOwner;
    return true;
  });
  const [isAdminPreviewMode, setIsAdminPreviewMode] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // قائمة خيارات (...)
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const handleBookmarkPost = async (postObj: any) => {
    if (!postObj) return;
    if (!currentUserId) { setAuthModalOpen(true); return; }
    const targetId = String(postObj.originalId || postObj.id || '').replace(/^repost-/, '');
    const wasBookmarked = Boolean(postObj.isBookmarked);
    const optimisticSaved = !wasBookmarked;

    const patchBookmark = (val: boolean) => {
      const matches = (item: any) => {
        if (!item) return false;
        if (item.id === postObj.id) return true;
        const tid = String(item.originalId || item.id || '').replace(/^repost-/, '');
        return Boolean(targetId && tid === targetId && !(item.isRepost && item.quote_text));
      };
      setUserPosts((prev: any[]) => prev.map((p: any) => (matches(p) ? { ...p, isBookmarked: val } : p)));
      setViewingDetailPost((prev: any) => (prev && matches(prev) ? { ...prev, isBookmarked: val } : prev));
      setParentTweets((prev: any) => {
        if (!prev[postObj.id]) return prev;
        return { ...prev, [postObj.id]: { ...prev[postObj.id], isBookmarked: val } };
      });
    };

    patchBookmark(optimisticSaved);

    const res = await toggleBookmarkItem({
      userId: currentUserId,
      itemType: 'post',
      itemId: targetId,
      businessId: postObj.businessId || businessPage?.id || null,
      snapshot: {
        id: targetId,
        originalId: targetId,
        authorId: postObj.authorId,
        authorName: postObj.original?.authorName || postObj.authorName,
        authorUsername: postObj.original?.authorUsername || postObj.authorUsername,
        authorAvatar: postObj.original?.authorAvatar || postObj.authorAvatar,
        authorBadge: postObj.original?.authorBadge || postObj.badgeType,
        text: postObj.original?.text || postObj.text,
        image: postObj.original?.image || postObj.image,
        createdAt: postObj.createdAt,
      },
    });
    if (res.error) {
      patchBookmark(wasBookmarked);
      yrToast.error(res.error);
    } else {
      patchBookmark(res.saved);
      yrToast.bookmark(res.saved);
    }
  };

  // بيانات الحساب المعروض الحقيقي
  const [profileId, setProfileId] = useState<string>('');
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [myName, setMyName] = useState<string>('مستخدم');
  const [myAvatar, setMyAvatar] = useState<string>('');
  const [name, setName] = useState(initialBiz?.name || '');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState(initialBiz?.phone || '');
  const [username, setUsername] = useState(initialBiz?.username || '');
  const [bio, setBio] = useState(initialBiz?.description || '');
  const [isScrolled, setIsScrolled] = useState(false);
  const [isAvatarBehind, setIsAvatarBehind] = useState(false);
  const lastScrollY = useRef(0);
  const profileDetailsRef = useRef<HTMLDivElement>(null);
  const avatarRef = useRef<HTMLDivElement>(null);
  const avatarRowRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const [location, setLocation] = useState(initialBiz?.city || '');
  const [birthDate, setBirthDate] = useState('');
  const [joinDate, setJoinDate] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string>(initialBiz?.avatarUrl || '');
  const [cropImage, setCropImage] = useState<string | null>(null);
  const [cropTarget, setCropTarget] = useState<'avatar' | 'cover' | null>(null);
  const [viewingProfileImage, setViewingProfileImage] = useState<{ src: string; filename: string } | null>(null);
  useEffect(() => {
    const handleScroll = () => {
      const y = window.scrollY;
      const progress = Math.min(1, Math.max(0, y / 36));
      if (avatarRef.current) {
        const scale = 1 - progress * 0.55;
        const translateY = progress * 8;
        avatarRef.current.style.transform = `translateY(${translateY}px) scale(${scale})`;
        avatarRef.current.style.opacity = `${1 - progress}`;
      }
      setIsAvatarBehind(y > 16);
      setIsScrolled(y > 48);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);
    
  const [coverUrl, setCoverUrl] = useState<string>(initialBiz?.coverUrl || '');
  const [pullY, setPullY] = useState(0);
  const [isPullRefreshing, setIsPullRefreshing] = useState(false);
  const [coverBaseHeight, setCoverBaseHeight] = useState(130);
  const coverRef = useRef<HTMLDivElement | null>(null);
  const [coverNode, setCoverNode] = useState<HTMLDivElement | null>(null);
  const setCoverRef = React.useCallback((node: HTMLDivElement | null) => {
    coverRef.current = node;
    setCoverNode(node);
  }, []);
  const pullStartRef = useRef<{ x: number; y: number; active: boolean } | null>(null);
  const pullYRef = useRef(0);

  useEffect(() => {
    if (!coverNode) return;
    const update = () => {
      if (pullYRef.current === 0 && !isPullRefreshing) {
        const h = Math.round(coverNode.getBoundingClientRect().height);
        if (h > 0) setCoverBaseHeight(h);
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(coverNode);
    window.addEventListener('resize', update);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [coverNode, isPullRefreshing]);

  const onPageTouchStart = (e: React.TouchEvent) => {
    if (isEditModalOpen || isPostModalOpen || !!cropImage) return;
    const t = e.targetTouches[0];
    if (!t) return;
    pullStartRef.current = {
      x: t.clientX,
      y: t.clientY,
      active: window.scrollY <= 2,
    };
  };

  const onPageTouchMove = (e: React.TouchEvent) => {
    const start = pullStartRef.current;
    if (!start || !start.active || isPullRefreshing) return;
    const t = e.targetTouches[0];
    if (!t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;

    if (window.scrollY > 2 || dy <= 0) {
      if (pullYRef.current > 0) {
        pullYRef.current = 0;
        setPullY(0);
      }
      return;
    }

    if (Math.abs(dx) > Math.abs(dy) * 1.15) {
      start.active = false;
      if (pullYRef.current > 0) {
        pullYRef.current = 0;
        setPullY(0);
      }
      return;
    }

    if (dy > 6) {
      const nextPull = Math.min(130, (dy - 6) * 0.48);
      pullYRef.current = nextPull;
      setPullY(nextPull);
    }
  };

  const onPageTouchEnd = async () => {
    pullStartRef.current = null;
    const finalPull = pullYRef.current;
    if (finalPull >= 62 && !isPullRefreshing) {
      setIsPullRefreshing(true);
      pullYRef.current = 52;
      setPullY(52);
      try {
        await Promise.all([
          Promise.resolve().then(async () => { await loadProfile(); }),
          new Promise((r) => setTimeout(r, 450)),
        ]);
      } catch (_) {}
      pullYRef.current = 0;
      setPullY(0);
      setIsPullRefreshing(false);
    } else if (finalPull > 0) {
      pullYRef.current = 0;
      setPullY(0);
    }
  };

  // أرقام المتابعة الحقيقية
  const [followingCount, setFollowingCount] = useState(0);
  const [followersCount, setFollowersCount] = useState(Number(initialBiz?.followersCount || 0));
  const [isFollowing, setIsFollowing] = useState(false);
  const [confirmUnfollowModal, setConfirmUnfollowModal] = useState(false);
  const [verificationType, setVerificationType] = useState<string>(initialBiz?.verificationType || "none");
  const [isBlocked, setIsBlocked] = useState(false);
  const [isDmOpen, setIsDmOpen] = useState(false);
  const [confirmModal, setConfirmModal] = useState<{ open: boolean; title: string; desc: string; confirmLabel?: string; onConfirm: () => void } | null>(null);
  const [dmContent, setDmContent] = useState("");

  // المنشورات
  const [activeTab, setActiveTab] = useState<'posts' | 'replies' | 'reposts' | 'media' | 'reviews' | 'products' | 'offers' | 'services' | 'routes' | 'about' | 'likes'>('about');
  const [bizMarketListings, setBizMarketListings] = useState<MarketListing[]>([]);
  const [isMarketStoreHidden, setIsMarketStoreHidden] = useState(false);
  const [categoryPolicy, setCategoryPolicy] = useState<Omit<CategoryPolicyRecord, 'id' | 'category_id'>>(DEFAULT_CATEGORY_POLICY);
  const [standaloneServices, setStandaloneServices] = useState<BusinessServiceItem[]>([]);
  const [transportRoutes, setTransportRoutes] = useState<BusinessTransportRoute[]>([]);
  const [offersV2, setOffersV2] = useState<OfferV2Record[]>([]);
  const [commercialProfile, setCommercialProfile] = useState<Record<string, any>>({});

  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [touchEnd, setTouchEnd] = useState<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchEnd(null);
    setTouchStart(e.targetTouches[0].clientX);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    setTouchEnd(e.targetTouches[0].clientX);
  };

  const handleTouchEnd = () => {
    if (!touchStart || !touchEnd) return;
    const distance = touchStart - touchEnd;
    const isLeftSwipe = distance > 50;
    const isRightSwipe = distance < -50;
    const tabs: ('products' | 'offers' | 'services' | 'reviews' | 'posts' | 'replies' | 'reposts' | 'media' | 'about')[] = ['products', 'offers', 'services', 'reviews', 'posts', 'replies', 'reposts', 'media', 'about'];
    const currentIndex = tabs.indexOf(activeTab as any);
    if (isRightSwipe && currentIndex < tabs.length - 1) setActiveTab(tabs[currentIndex + 1]);
    if (isLeftSwipe && currentIndex > 0) setActiveTab(tabs[currentIndex - 1]);
  };


  const [userPosts, setUserPosts] = useState<Post[]>([]);

  useEffect(() => {
    let cancelled = false;
    const loadBusinessFromCloud = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const uid = session?.user?.id || '';
        if (session?.user) {
          setSessionUser(session.user);
          setCurrentUserId(uid);
          setProfileId(uid);
        }
        const targetBizId = routeBusinessId || navState?.id;
        let biz = targetBizId ? await getBusinessPageById(targetBizId) : null;
        if (!biz && uid) biz = await getMyBusinessPage(uid);

        if (cancelled) return;
        if (biz) {
          setProfileId(biz.ownerId || uid);
          const { data: vis } = await supabase.from('businesses').select('is_hidden, market_store_hidden, status, owner_id, category_id, commercial_profile').eq('id', biz.id).maybeSingle();
          if (cancelled) return;
          if (vis?.is_hidden || String(vis?.status || '').toLowerCase() === 'hidden') {
            let ok = Boolean(uid && vis?.owner_id === uid);
            if (!ok && uid) {
              const { data: prof } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
              const r = String((prof as any)?.role || '').toLowerCase();
              ok = Boolean((prof as any)?.is_admin || ['admin', 'super_admin', 'moderator'].includes(r));
            }
            if (!ok) { setIsHiddenFromPublic(true); return; }
          }
          setBusinessPage(biz);
          void supabase.rpc('record_qualified_business_view', {
            p_business_id: biz.id,
            p_session_hash: getAnonymousSessionHash(),
            p_section_slug: 'businesses',
          }).then(() => {}, () => {});
          setName(biz.name);
          setUsername(biz.username);
          setAvatarUrl(biz.avatarUrl);
          setCoverUrl(biz.coverUrl);
          setBio(biz.description);
          setLocation(biz.city);
          setPhone(biz.phone);
          setVerificationType(biz.verificationType || 'none');
          setBizRating(biz.rating);
          setBizReviewCount(biz.reviewCount);
          setFollowersCount(biz.followersCount);
          const directOwner = Boolean(uid && biz.ownerId === uid);
          let adminAllowed = false;
          const wantOwnerPreview = searchParams.get('preview') === 'owner' || searchParams.get('edit') === '1';
          if (!directOwner && uid && wantOwnerPreview) {
            const acc = await getAccess();
            adminAllowed = Boolean(
              acc.isStaff || acc.role === 'super_admin' || acc.role === 'admin' || acc.role === 'staff'
            );
          }
          const isVisitorPreview = searchParams.get('visitor') === '1';
          setIsAdminPreviewMode((!directOwner && adminAllowed) || isVisitorPreview);
          setIsOwner((directOwner || adminAllowed) && !isVisitorPreview);
          if (directOwner) {
            try { localStorage.setItem('yr_my_business_cache', JSON.stringify(biz)); } catch {}
          }
          if (uid && biz.ownerId && uid !== biz.ownerId) {
            checkIsBusinessBlocked(uid, biz.id, { scope: 'account' }).then((b) => { if (!cancelled) setIsBlocked(b); }).catch(() => {});
          }

          const storeHiddenByAdmin = Boolean((vis as any)?.market_store_hidden);
          setIsMarketStoreHidden(storeHiddenByAdmin);
          const canManageStore = Boolean((uid && biz.ownerId === uid) || adminAllowed);
          const catId = (vis as any)?.category_id || (biz as any)?.categoryId || null;
          const [posts, revs, following, marketList, pol, svcs, offsV2, routes] = await Promise.all([
            getBusinessPosts(biz.id, uid || undefined),
            getBusinessReviews(biz.id),
            uid && biz.ownerId !== uid ? checkIsFollowingBusiness(uid, biz.id) : Promise.resolve(false),
            (!storeHiddenByAdmin || canManageStore) ? fetchBusinessMarketListings(biz.id).catch(() => []) : Promise.resolve([]),
            fetchCategoryPolicy(catId).catch(() => DEFAULT_CATEGORY_POLICY),
            fetchBusinessServices(biz.id, false).catch(() => []),
            fetchBusinessOffersV2(biz.id).catch(() => []),
            fetchTransportRoutes(biz.id, true).catch(() => []),
          ]);
          if (cancelled) return;
          setUserPosts(posts);
          setBizReviews(revs);
          setIsFollowing(following);
          const visibleMarket = canManageStore
            ? marketList
            : marketList.filter((m) => m.publish_status === "published" && !m.is_banned);
          setBizMarketListings(visibleMarket);
          setCategoryPolicy(pol);
          setStandaloneServices(svcs);
          setOffersV2(offsV2.filter((o) => o.status === 'active'));
          setTransportRoutes(routes);
          setCommercialProfile(((vis as any)?.commercial_profile as Record<string, any>) || {});

          const prodCnt = visibleMarket.filter((m) => m.listing_kind === 'product').length;
          const svcCnt = svcs.length + visibleMarket.filter((m) => m.listing_kind === 'service').length;
          const offCnt = offsV2.filter((o) => o.status === 'active').length + visibleMarket.filter((m) => Boolean(m.active_offer) || getEffectivePrice(m).hasActiveOffer).length;
          if (!searchParams.get('tab')) {
            if (pol.supports_routes && routes.length > 0) setActiveTab('routes');
            else if (pol.priority_mode === 'products' && prodCnt > 0) setActiveTab('products');
            else if (pol.supports_services && svcCnt > 0) setActiveTab('services');
            else if (pol.supports_products && prodCnt > 0) setActiveTab('products');
            else if (pol.supports_offers && offCnt > 0) setActiveTab('offers');
            else setActiveTab('about');
          }
          if (revs.length > 0 && !biz.reviewCount) {
            const avg = Number((revs.reduce((a, r) => a + r.stars, 0) / revs.length).toFixed(1));
            setBizRating(avg);
            setBizReviewCount(revs.length);
          }
        }
      } catch (err) {
        console.error('loadBusinessFromCloud error:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    loadBusinessFromCloud();
    return () => { cancelled = true; };
  }, [routeBusinessId, searchParams.get('preview'), searchParams.get('edit'), searchParams.get('visitor')]);

  useEffect(() => {
    if (activeTab === 'replies' && userPosts.length > 0) {
      const parentIds = [...new Set(userPosts.filter(p => p.parent_id).map(p => p.parent_id))].filter(Boolean) as string[];
      if (parentIds.length > 0) {
        (async () => {
          const { data: parents, error } = await supabase
            .from('posts')
            .select('*')
            .in('id', parentIds)
            .or('is_hidden.is.null,is_hidden.eq.false');
          if (error || !parents || parents.length === 0) return;

          const authorIds = [...new Set(parents.map((p: any) => p.user_id).filter(Boolean))];
          const [{ data: profilesData }, likesRes, repostsRes] = await Promise.all([
            authorIds.length > 0
              ? supabase.from('profiles').select('id, full_name, username, avatar_url, verification_type, is_verified').in('id', authorIds)
              : Promise.resolve({ data: [] as any[] }),
            sessionUser?.id
              ? supabase.from('post_likes').select('post_id').eq('user_id', sessionUser.id).in('post_id', parentIds)
              : Promise.resolve({ data: [] as any[] }),
            sessionUser?.id
              ? supabase.from('post_reposts').select('post_id').eq('user_id', sessionUser.id).in('post_id', parentIds)
              : Promise.resolve({ data: [] as any[] }),
          ]);

          const profileMap = new Map((profilesData || []).map((pr: any) => [pr.id, pr]));
          const likedIds = new Set((likesRes.data || []).map((l: any) => l.post_id));
          const repostedIds = new Set((repostsRes.data || []).map((r: any) => r.post_id));

          const map: Record<string, any> = {};
          parents.forEach((p: any) => {
            const prof: any = profileMap.get(p.user_id);
            map[p.id] = {
              id: p.id,
              text: p.content || p.text || '',
              image: p.image_url || p.image || undefined,
              video_url: p.video_url || p.video || undefined,
              video: p.video_url || p.video || undefined,
              createdAt: p.created_at,
              createdAtDisplay: p.created_at ? new Date(p.created_at).toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' }) : '',
              authorId: p.user_id,
              authorName: prof?.full_name || 'مستخدم',
              authorUsername: prof?.username || 'user',
              authorAvatar: prof?.avatar_url || '',
              authorBadge: prof?.verification_type || (prof?.is_verified ? 'blue' : 'none'),
              likes: p.likes_count || p.likes || 0,
              isLiked: likedIds.has(p.id),
              likedBy: likedIds.has(p.id) && sessionUser?.id ? [sessionUser.id] : [],
              replies: p.comments_count || p.replies_count || p.replies || 0,
              reposts: p.reposts_count || p.reposts || 0,
              isReposted: repostedIds.has(p.id),
              views: p.views_count || p.views || 1,
            };
          });
          setParentTweets(map);
        })();
      }
    }
  }, [activeTab, userPosts, sessionUser?.id]);


  const filteredPosts = userPosts.filter(post => {
    if (activeTab === 'replies') return !!post.parent_id; // الردود
    if (activeTab === 'reposts') return post.isRepost && !post.quote_text; // إعادات النشر الصافية فقط مثل X
    if (activeTab === 'media') return post.image || post.video || post.video_url; // الفيديوهات والصور
    return (!post.isRepost || !!post.quote_text) && !post.parent_id && (!post.text || !post.text.startsWith('@')); // المنشورات والاقتباسات مثل X
  }).sort((a, b) => {
    if (activeTab !== 'replies' && activeTab !== 'reposts' && activeTab !== 'media') {
      const ap = Boolean(a.is_pinned || a.isPinned);
      const bp = Boolean(b.is_pinned || b.isPinned);
      if (ap !== bp) return ap ? -1 : 1;
    }
    return 0;
  });


  // مزامنة التغريدات في الذاكرة الفورية تلقائياً للفتح الفوري مثل X
  useEffect(() => {
    if (userPosts && userPosts.length > 0) {
      // keep personal account cache untouched
    }
  }, [userPosts]);
  
function formatTimeAndDate(dateStr: string): string {
  try {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return '';
    
    const time = date.toLocaleTimeString('ar-YE', {
      hour: '2-digit',
      minute: '2-digit',
    });
    
    const dateFormatted = date.toLocaleDateString('ar-YE', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    
    return `${time} · ${dateFormatted}`;
  } catch {
    return '';
  }
}

const [activeMenuPost, setActiveMenuPost] = useState<Post | null>(null);
  const [shareMenuPost, setShareMenuPost] = useState<any>(null);
  const [shareUsers, setShareUsers] = useState<any[]>([]);
  const [shareSearch, setShareSearch] = useState('');
  const [selectedShareUsers, setSelectedShareUsers] = useState<string[]>([]);
  const [isSendingShareDm, setIsSendingShareDm] = useState(false);

  useEffect(() => {
    if (!shareMenuPost) {
      setShareSearch('');
      setSelectedShareUsers([]);
      return;
    }
    (async () => {
      try {
        const { data } = await supabase
          .from('profiles')
          .select('id, full_name, username, avatar_url, verification_type, is_verified')
          .limit(30);
        if (data) {
          setShareUsers(data.filter((u: any) => u.id !== sessionUser?.id));
        }
      } catch (_) {}
    })();
  }, [shareMenuPost, sessionUser?.id]);
  const [editingPost, setEditingPost] = useState<Post | null>(null);
  const [editPostText, setEditPostText] = useState('');
    const [reportingItem, setReportingItem] = useState<{
    type: 'post' | 'image' | 'account' | 'business';
    targetId: string;
    targetName: string;
    targetAuthorId: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState('محتوى غير لائق أو مسيء');
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);
  const [repostMenu, setRepostMenu] = useState<Post | null>(null);
  const [isRepostDisabled, setIsRepostDisabled] = useState(false);
  const [quoteOriginal, setQuoteOriginal] = useState<Post | null>(null);
  const [isQuoting, setIsQuoting] = useState(false);
  const [viewingEngagementsPost, setViewingEngagementsPost] = useState<any>(null);
  const [quoteText, setQuoteText] = useState('');
  const [activeCommentPost, setActiveCommentPost] = useState<Post | null>(null);
  const [viewingDetailPost, setViewingDetailPost] = useState<Post | null>(null);

  // 🔄 تحميل تعليقات viewingDetailPost تلقائياً
  useEffect(() => {
    const fetchOwnedBusiness = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          const { data: biz } = await supabase
            .from('businesses')
            .select('id')
            .eq('owner_id', session.user.id)
            .limit(1)
            .maybeSingle();
          if (biz) setOwnedBusinessId(biz.id);
        }
      } catch (err) {
        console.error('Error fetching owned business:', err);
      }
    };
    fetchOwnedBusiness();
  }, []);

  useEffect(() => {
    // جلب اسم المستخدم الحالي
    (async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          const { data: profile } = await supabase
            .from('profiles')
            .select('full_name, username')
            .eq('id', user.id)
            .single();
          if (profile) setMyName(profile.full_name || profile.username || 'مستخدم');
        }
      } catch {}
    })();

    if (viewingDetailPost?.id) {
      loadComments(viewingDetailPost.id);
    }
  }, [viewingDetailPost?.id]);
  const [postComments, setPostComments] = useState<any[]>([]);
  const [newCommentText, setNewCommentText] = useState('');
  const [loadingComments, setLoadingComments] = useState(false);

  // المودالات
  const [isEditModalOpen, setIsEditModalOpen] = useState(() => (searchParams.get('edit') === '1' || Boolean(navState?.openEdit)) && searchParams.get('visitor') !== '1' && Boolean(initialBiz?.id));
  const [isPostModalOpen, setIsPostModalOpen] = useState(false);

  // حقول التعديل
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editBirthDate, setEditBirthDate] = useState('');
  const [editWhatsapp, setEditWhatsapp] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editWebsite, setEditWebsite] = useState('');
  const [editMapUrl, setEditMapUrl] = useState('');
  const [editBranches, setEditBranches] = useState<{ name: string; map_url?: string; phone?: string }[]>([]);
  const [expandedBranchIdx, setExpandedBranchIdx] = useState<number | null>(null);
  const [openTimePicker, setOpenTimePicker] = useState<{ dayKey: string; field: 'from' | 'to' } | null>(null);
  const [isAddingBranch, setIsAddingBranch] = useState(false);
  const [draftBranchName, setDraftBranchName] = useState('');
  const [draftBranchMapUrl, setDraftBranchMapUrl] = useState('');
  const [editSchedule, setEditSchedule] = useState<WorkingSchedule>(createDefaultSchedule);
  const [infoModalKind, setInfoModalKind] = useState<'branches' | 'hours' | null>(null);
  const [isHiddenFromPublic, setIsHiddenFromPublic] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (!isEditModalOpen) return;
    setEditName(name); setEditBio(bio); setEditLocation(location || businessPage?.city || '');
    setEditUsername(username); setEditPhone(phone || businessPage?.phone || '');
    setEditWhatsapp((businessPage?.whatsapp || '').replace(/^\+?967/, ''));
    setEditEmail(businessPage?.email || email || '');
    setEditWebsite(businessPage?.website || ''); setEditMapUrl(businessPage?.mapUrl || '');
    setEditBranches(Array.isArray(businessPage?.branches) ? businessPage!.branches! : []);
    setExpandedBranchIdx(null);
    setOpenTimePicker(null);
    setIsAddingBranch(false);
    setDraftBranchName('');
    setDraftBranchMapUrl('');
    if (businessPage?.workingSchedule) setEditSchedule(businessPage.workingSchedule);
    else {
      const def = createDefaultSchedule();
      const wh = (businessPage?.workingHours || '').trim();
      if (wh === 'بدون ساعات عمل') def.mode = 'none';
      else if (wh.includes('24')) def.mode = '24h';
      setEditSchedule(def);
    }
  }, [isEditModalOpen]);

  useEffect(() => {
    if (searchParams.get('edit') === '1' && isOwner && businessPage?.id) {
      setIsEditModalOpen(true);
    }
  }, [searchParams, isOwner, businessPage?.id]);

  // منشور جديد
  const [newPostText, setNewPostText] = useState('');
  const [replyToPost, setReplyToPost] = useState<Post | null>(null);
  const [parentTweets, setParentTweets] = useState<Record<string, any>>({});
  const [newPostImage, setNewPostImage] = useState('');
  const [newPostFile, setNewPostFile] = useState<File | null>(null);
  const [isPostingModal, setIsPostingModal] = useState(false);
  const [modalHeight, setModalHeight] = useState<number | null>(null);

  // 📱 ضبط ارتفاع النافذة بدقة متناهية مع لوحة مفاتيح الجوال
  useEffect(() => {
    if (!isPostModalOpen) return;
    const vv = window.visualViewport;
    if (!vv) return;

    const updateHeight = () => {
      setModalHeight(vv.height);
    };

    updateHeight();
    vv.addEventListener('resize', updateHeight);
    vv.addEventListener('scroll', updateHeight);

  

  return () => {
      vv.removeEventListener('resize', updateHeight);
      vv.removeEventListener('scroll', updateHeight);
    };
  }, [isPostModalOpen]);


  const avatarInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const postImageInputRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => {
    const m = String(msg || '').trim();
    if (!m) return;
    if (/فشل|تعذر|خطأ|يرجى|تقييد|غير محدد|لم يتم|تحذير|⚠️/.test(m)) {
      yrToast.error(m);
    } else {
      yrToast.success(m);
    }
  };

  // 1. فحص الجلسة الحقيقية وتحميل الحساب الحقيقي
  const loadProfile = async (currentUserParam?: any) => {
    try {
      const user = currentUserParam !== undefined ? currentUserParam : (await supabase.auth.getUser()).data.user;
      setSessionUser(user);
      
      // تحديث currentUserId و myName
      if (user) {
        setCurrentUserId(user.id);
        setProfileId(user.id);
        const { data: myProfile } = await supabase
          .from('profiles')
          .select('full_name, username, avatar_url')
          .eq('id', user.id)
          .single();
        if (myProfile) {
          setMyName(myProfile.full_name || myProfile.username || 'مستخدم');
          setMyAvatar(myProfile.avatar_url || user.user_metadata?.avatar_url || '');
        } else {
          setMyName(user.email?.split('@')[0] || 'مستخدم');
          setMyAvatar(user.user_metadata?.avatar_url || '');
        }
      }
      if (user?.email) {
        setEmail(user.email);
      }
    } catch (e) {
      console.error("LoadProfile error:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    let attempts = 0;
    const maxAttempts = 20;
    
    const tryLoad = async () => {
      if (cancelled) return;
      attempts++;
      
      try {
        const { data: { session } } = await supabase.auth.getSession();
        
        if (session?.user) {
          
          loadProfile(session.user);
          return;
        }
        
        if (attempts >= maxAttempts) {
          console.error('🟢 Session not found after', maxAttempts, 'attempts');
          loadProfile(null);
          return;
        }
        
        setTimeout(tryLoad, 500);
      } catch (e) {
        console.error('🟢 getSession error:', e);
        if (attempts < maxAttempts) setTimeout(tryLoad, 500);
      }
    };
    
    tryLoad();
    
  

  return () => {
      cancelled = true;
    };
  }, [targetIdParam]);


  // 🔄 Realtime للتغريدات في صفحة الحساب
  const bizRecentLikeRef = useRef<Record<string, number>>({});
  useEffect(() => {
    if (!profileId || profileId === 'guest') return;
    
    return;
    const channel = supabase
      .channel(`business-posts-${profileId}`)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'posts',
        filter: `user_id=eq.${profileId}`,
      }, async () => {
        try {
          const dbPosts: any = await getUserPosts(profileId, sessionUser?.id);
          if (Array.isArray(dbPosts)) {
            setUserPosts(dbPosts.map((p: any) => ({
              ...p,
              id: p.id,
              authorId: p.authorId || p.user_id,
              authorName: p.authorName || p.profile?.full_name || '',
              authorUsername: p.authorUsername || p.profile?.username || '',
              authorAvatar: p.authorAvatar || p.profile?.avatar_url || '',
              authorBadge: p.badgeType || p.authorBadge || p.profile?.verification_type || (p.profile?.is_verified ? 'blue' : 'none'),
              text: p.text || p.content,
              image: p.image || p.image_url || undefined,
              video_url: p.video_url || p.video || undefined,
              video: p.video_url || p.video || undefined,
              createdAt: p.createdAt || p.created_at,
              createdAtDisplay: p.createdAtDisplay || new Date(p.created_at).toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' }),
              likes: p.likes ?? p.likes_count ?? 0,
              likedBy: p.likedBy || [],
              isLiked: p.isLiked,
              isReposted: p.isReposted,
              replies: p.replies ?? p.comments_count ?? 0,
              reposts: p.reposts ?? p.reposts_count ?? 0,
              views: p.views ?? p.views_count ?? 1,
              isRepost: p.isRepost,
              quote_text: p.quote_text,
              original: p.original,
            })));
          }
        } catch (_) {}
      })
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'post_likes',
      }, async (payload: any) => {
        try {
          const pId = payload?.new?.post_id || payload?.old?.post_id;
          if (pId && Date.now() - (bizRecentLikeRef.current[pId] || 0) < 4000) return;
          const dbPosts: any = await getUserPosts(profileId, sessionUser?.id);
          if (Array.isArray(dbPosts)) {
            setUserPosts((prev: any) => prev.map((p: any) => {
              const realP = String((p.isRepost ? (p.originalId || p.original?.id) : p.id) || '').replace(/^repost-/, '');
              if (realP && Date.now() - (bizRecentLikeRef.current[realP] || 0) < 4000) return p;
              const fresh = dbPosts.find((dp: any) => dp.id === p.id);
              return fresh ? { ...p, likes: fresh.likes_count || 0, isLiked: fresh.isLiked, likedBy: fresh.likedBy || p.likedBy } : p;
            }));
          }
        } catch (_) {}
      })
      .subscribe();
    
  

  return () => { supabase.removeChannel(channel); };
  }, [profileId, sessionUser?.id]);

  // تغيير وحفظ الصور مع الضغط التلقائي
    // دالة لتحويل الهاشتاج إلى رابط قابل للنقر
  const renderBioText = (text: string) => {
    if (!text) return null;
    // هذا التعبير يبحث عن أي كلمة تبدأ بـ # وتحتوي على أحرف عربية أو إنجليزية أو أرقام
    const parts = text.split(/(#[\u0600-\u06FFa-zA-Z0-9_]+)/g);
    return parts.map((part, i) => {
      if (part.startsWith('#')) {
      

  return (
          <span
            key={i}
            className="text-[#E5B800] hover:underline cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/search?q=${encodeURIComponent(part)}`);
            }}
          >
            {part}
          </span>
        );
      }
      return part;
    });
  };

const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>, target: 'avatar' | 'cover') => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        setCropImage(reader.result as string);
        setCropTarget(target);
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  const handleCropSave = async (base64: string) => {
    if (!cropTarget) return;
    try {
      showToast('جاري حفظ الصورة...');
      const res = await fetch(base64);
      const blob = await res.blob();
      const file = new File([blob], `crop_${Date.now()}.jpg`, { type: 'image/jpeg' });
      const filePath = `posts/${cropTarget}_${profileId}_${Date.now()}.jpg`;
      const { error: upErr } = await supabase.storage.from('social-media').upload(filePath, file, { upsert: true, contentType: 'image/jpeg' });
      if (upErr) throw upErr;
      const { data: pubData } = supabase.storage.from('social-media').getPublicUrl(filePath);
      const url = pubData.publicUrl;

      const activeBizId = businessPage?.id || routeBusinessId;
      const ownerUid = sessionUser?.id || profileId;
      if (activeBizId && ownerUid) {
        if (cropTarget === 'avatar') {
          setAvatarUrl(url);
          await updateBusinessPage(activeBizId, ownerUid, { avatarUrl: url });
          setBusinessPage((prev) => prev ? { ...prev, avatarUrl: url } : prev);
        } else {
          setCoverUrl(url);
          await updateBusinessPage(activeBizId, ownerUid, { coverUrl: url });
          setBusinessPage((prev) => prev ? { ...prev, coverUrl: url } : prev);
        }
      }
      showToast("تم تحديث الصورة بنجاح ✅");
    } catch (err: any) {
      showToast("فشل رفع الصورة: " + (err.message || ''));
    } finally {
      setCropImage(null);
      setCropTarget(null);
    }
  };

  // حفظ التعديلات
  const TIME_SLOTS_30 = Array.from({ length: 48 }, (_, i) => {
    const h = Math.floor(i / 2);
    const m = i % 2 === 0 ? '00' : '30';
    return `${String(h).padStart(2, '0')}:${m}`;
  });
  const formatSlotLabelAr = (hhmm: string) => {
    const [hStr, mStr] = (hhmm || '08:00').split(':');
    const h24 = Number(hStr) || 0;
    const period = h24 >= 12 ? 'م' : 'ص';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `\u2066${h12}:${mStr || '00'}\u2069 ${period}`;
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const nextName = editName.trim() || name;
      const nextPhone = editPhone.trim();
      const nextUsername = editUsername.trim().replace(/^@+/, '') || username;
      const nextBio = editBio.trim();
      const nextLocation = editLocation.trim();
      const activeBizId = businessPage?.id || (routeBusinessId && !routeBusinessId.startsWith('biz-') ? routeBusinessId : '');
      const ownerUid = sessionUser?.id || profileId;

      if (!activeBizId || !ownerUid) {
        showToast('لم يتم ربط صفحة المنشأة في القاعدة بعد — تأكد من تشغيل SQL وإنشاء الصفحة');
        return;
      }

      const cleanWa = editWhatsapp.trim().replace(/[^\d]/g, '');
      const nextWa = cleanWa ? (cleanWa.startsWith('967') ? `+${cleanWa}` : `+967${cleanWa}`) : '';
      const rawWeb = editWebsite.trim();
      const nextWeb = rawWeb && rawWeb !== 'http://' && rawWeb !== 'https://' ? rawWeb : '';
      const rawMap = editMapUrl.trim();
      const nextMap = rawMap && rawMap !== 'http://' && rawMap !== 'https://' ? rawMap : '';
      const combinedBranches =
        isAddingBranch && (draftBranchName.trim() || draftBranchMapUrl.trim())
          ? [...editBranches, { name: draftBranchName.trim() || `فرع ${editBranches.length + 1}`, map_url: draftBranchMapUrl.trim() }]
          : editBranches;
      const nextBranches = combinedBranches.filter((b) => b.name.trim() || (b.map_url && b.map_url.trim()));
      const mainBranchItem = nextBranches.find((b) => /رئيسي/.test((b.name || '').trim()));
      const syncedMapUrl = mainBranchItem ? (mainBranchItem.map_url || '').trim() : nextMap;
      const nextHours = summarizeSchedule(editSchedule);
      const res = await updateBusinessPage(activeBizId, ownerUid, {
        name: nextName, username: nextUsername, phone: nextPhone, whatsapp: nextWa, email: editEmail.trim(),
        website: nextWeb, mapUrl: syncedMapUrl, branches: nextBranches, workingHours: nextHours, workingSchedule: editSchedule, description: nextBio, city: nextLocation,
      });
      if (!res.ok) {
        showToast('تعذر الحفظ: ' + (res.error || 'خطأ'));
        return;
      }
      if (res.page) {
        setBusinessPage(res.page);
      }

      setName(nextName);
      setPhone(nextPhone);
      setUsername(nextUsername);
      setBio(nextBio);
      setLocation(nextLocation);
      setBusinessPage((prev) => prev ? {
        ...prev,
        name: nextName,
        username: nextUsername,
        phone: nextPhone,
        description: nextBio,
        city: nextLocation,
      } : prev);
      showToast('تم حفظ تعديلات صفحة المنشأة سحابياً ✅');
      setIsEditModalOpen(false);
    } finally {
      setSavingProfile(false);
    }
  };

  // نظام المتابعة الحقيقي (Supabase)
  const performUnfollow = async () => {
    if (!sessionUser || !profileId) return;
    setConfirmUnfollowModal(false);
    try {
      const nowFollowing = await toggleFollow(sessionUser.id, profileId);
      setIsFollowing(nowFollowing);
      setFollowersCount(prev => Math.max(0, prev - 1));
      showToast(`ألغيت متابعة ${name}`);
    } catch (e) {
      showToast('فشل تحديث المتابعة');
    }
  };

  const handleToggleFollow = async () => {
    if (!sessionUser) {
      showToast('يرجى تسجيل الدخول أولاً لتتمكن من المتابعة!');
      setAuthModalOpen(true);
      return;
    }
    const activeBizId = businessPage?.id || routeBusinessId;
    if (!activeBizId) return;
    const perm = await checkUserActionAllowed(sessionUser.id, 'interact');
    if (!perm.allowed) {
      showToast(perm.reason || 'تم تقييد صلاحية التفاعل لهذا الحساب');
      return;
    }
    try {
      const nowFollowing = await toggleBusinessFollow(sessionUser.id, activeBizId);
      setIsFollowing(nowFollowing);
      setFollowersCount((prev) => Math.max(0, prev + (nowFollowing ? 1 : -1)));
      showToast(nowFollowing ? `تابعت ${name} بنجاح` : `ألغيت متابعة ${name}`);
      if (nowFollowing && businessPage?.ownerId && businessPage.ownerId !== sessionUser.id) {
        const actor = await loadActiveIdentityProfile(sessionUser.id).catch(() => null);
        const actorName = actor?.name || sessionUser?.user_metadata?.full_name || 'مستخدم';
        const actorAv = actor?.avatarUrl || sessionUser?.user_metadata?.avatar_url || '';
        void supabase.rpc('create_interaction_notification', {
          p_target_user_id: businessPage.ownerId,
          p_type: 'follow',
          p_title: `[BIZ:${activeBizId}] متابع جديد لصفحة المنشأة`,
          p_message: `تابع ${actorName} صفحة المنشأة`,
          p_post_id: null,
          p_actor_name: actorName,
          p_actor_avatar: actorAv,
        });
      }
    } catch {
      showToast('فشل تحديث المتابعة');
    }
  };

  // إنشاء منشور حقيقي

  const getPostShareUrl = (post: any) => {
    const cleanId = (post?.originalId || post?.id || '').toString().replace(/^repost-/, '');
    return `${window.location.origin}/post/${cleanId}/engagements`;
  };

  const copyTextReliable = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) {}
    try {
      const el = document.createElement('textarea');
      el.value = text;
      el.setAttribute('readonly', '');
      el.style.position = 'fixed';
      el.style.top = '0';
      el.style.left = '-9999px';
      document.body.appendChild(el);
      el.focus();
      el.select();
      el.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      document.body.removeChild(el);
      if (ok) return true;
    } catch (_) {}
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) {}
    return false;
  };

  const loadQuotedPostById = async (postId: string) => {
    try {
      const cleanId = postId.replace(/^repost-/, '');
      const { data: postData, error } = await supabase
        .from('posts')
        .select('*')
        .eq('id', cleanId)
        .or('is_hidden.is.null,is_hidden.eq.false')
        .maybeSingle();
      if (error || !postData) return;

      const { data: prof } = await supabase
        .from('profiles')
        .select('id, full_name, username, avatar_url, verification_type, is_verified')
        .eq('id', postData.user_id)
        .maybeSingle();

      const originalData = {
        id: postData.id,
        authorId: postData.user_id,
        authorName: prof?.full_name || 'مستخدم',
        authorUsername: prof?.username || 'user',
        authorAvatar: prof?.avatar_url || '',
        text: postData.content || '',
        image: postData.image_url || undefined,
        createdAt: postData.created_at,
        badgeType: prof?.verification_type || (prof?.is_verified ? 'blue' : 'none'),
      };
      setQuoteOriginal(originalData as any);
      showToast('تم إرفاق التغريدة للاقتباس ✅');
    } catch (err) {
      console.error(err);
    }
  };

  const handlePasteUrl = async (e: React.ClipboardEvent) => {
    const text = e.clipboardData?.getData('text') || '';
    const match = text.match(/\/post\/([a-zA-Z0-9-]+)/) || text.match(/\/tweet\/([a-zA-Z0-9-]+)/);
    if (match) {
      e.preventDefault();
      await loadQuotedPostById(match[1]);
    }
  };

  const handleComposeTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    const urlMatch = val.match(/https?:\/\/[^\s]*\/(?:post|tweet)\/([a-zA-Z0-9-]+)(?:\/[^\s]*)?/) || val.match(/\/(?:post|tweet)\/([a-zA-Z0-9-]+)(?:\/[^\s]*)?/);
    if (urlMatch && !quoteOriginal) {
      const cleaned = val.replace(urlMatch[0], '').trim();
      setNewPostText(cleaned);
      loadQuotedPostById(urlMatch[1]);
      return;
    }
    setNewPostText(val);
  };

  const handleCreatePost = async (e?: React.FormEvent | React.MouseEvent) => {
    if (e && e.preventDefault) e.preventDefault();
    if (isPostingModal) return;

    if (!newPostText.trim() && !newPostFile && !newPostImage) {
      showToast("يرجى كتابة نص أو إرفاق وسائط أولاً ⚠️");
      return;
    }

    if (!sessionUser || !profileId || profileId === "guest") {
      showToast("يرجى تسجيل الدخول أولاً لتتمكن من النشر");
      setAuthModalOpen(true);
      return;
    }
    const perm = await checkUserActionAllowed(sessionUser.id, 'post');
    if (!perm.allowed) {
      showToast(perm.reason || 'تم تقييد صلاحية النشر لهذا الحساب');
      return;
    }

    setIsPostingModal(true);
    let finalImageUrl: string | null = null;
    let finalVideoUrl: string | null = null;

    let fileToUpload = newPostFile;
    if (!fileToUpload && newPostImage && newPostImage.startsWith('data:')) {
      try {
        const res = await fetch(newPostImage);
        const blob = await res.blob();
        fileToUpload = new File([blob], `image_${profileId}_${Date.now()}.jpg`, { type: 'image/jpeg' });
      } catch (_) {}
    }
    if (fileToUpload) {
      try {
        if (fileToUpload.type.startsWith('video/')) {
          
          const ext = fileToUpload.name.split('.').pop() || 'mp4';
          const filePath = `posts/video_${profileId}_${Date.now()}.${ext}`;
          const { error: upErr } = await supabase.storage
            .from('social-media')
            .upload(filePath, fileToUpload, {
              upsert: true,
              contentType: fileToUpload.type || 'video/mp4'
            });
          if (upErr) throw upErr;
          const { data: pubData } = supabase.storage.from('social-media').getPublicUrl(filePath);
          finalVideoUrl = pubData.publicUrl;
        } else {
          
          const ext = fileToUpload.name.split('.').pop() || 'jpg';
          const filePath = `posts/image_${profileId}_${Date.now()}.${ext}`;
          const { error: upErr } = await supabase.storage
            .from('social-media')
            .upload(filePath, fileToUpload, {
              upsert: true,
              contentType: fileToUpload.type || 'image/jpeg'
            });
          if (upErr) throw upErr;
          const { data: pubData } = supabase.storage.from('social-media').getPublicUrl(filePath);
          finalImageUrl = pubData.publicUrl;
        }
      } catch (err: any) {
        setIsPostingModal(false);
        showToast("فشل رفع الملف: " + (err.message || 'خطأ في التخزين'));
        return;
      }
    }

    
    try {
      let inserted: any = null;
      if (quoteOriginal) {
        const activeBizId = businessPage?.id || (routeBusinessId && !routeBusinessId.startsWith('biz-') ? routeBusinessId : null);
        const actorUid = sessionUser?.id || profileId;
        const { data: repost, error: rErr } = await supabase.from('post_reposts').insert({
            post_id: quoteOriginal.id,
            user_id: actorUid,
            business_id: activeBizId,
            quote_text: newPostText.trim()
        }).select().single();
        if (rErr) throw rErr;
        inserted = repost;
      } else {
        const activeBizId = businessPage?.id || routeBusinessId || null;
        const actorUid = sessionUser?.id || profileId;
        const { data, error: pErr } = await supabase.from("posts").insert({
          user_id: actorUid,
          business_id: activeBizId,
          content: newPostText.trim(),
          image_url: finalImageUrl || null,
          video_url: finalVideoUrl || null,
          parent_id: replyToPost?.id || null,
        }).select().single();
        if (pErr) throw pErr;
        inserted = data;
      }

      const realPost: Post = {
        id: inserted?.id || Date.now().toString(),
        authorId: profileId,
        authorName: name,
        authorUsername: username,
        authorAvatar: avatarUrl,
        authorBadge: verificationType,
        text: newPostText.trim(),
        image: finalImageUrl || undefined,
        video: finalVideoUrl || undefined,
        video_url: finalVideoUrl || undefined,
        createdAt: new Date().toISOString(),
        likes: 0,
        likedBy: [],
        replies: 0,
        reposts: 0,
        views: 1,
        isRepost: !!quoteOriginal,
        quote_text: quoteOriginal ? newPostText.trim() : undefined,
        original: quoteOriginal ? quoteOriginal : undefined,
      };

      setUserPosts(prev => [realPost, ...prev]);
      setNewPostText("");
      setNewPostImage("");
      setNewPostFile(null);
      setReplyToPost(null);
      setIsPostModalOpen(false);
      setIsPostingModal(false);
      try {
        localStorage.removeItem('yr_global_feed');
        localStorage.removeItem('yr_community_feed');
        window.dispatchEvent(new Event('storage'));
      } catch(_) {}
      yrToast.success('تم إرسال منشورك');
    } catch (err: any) {
      setIsPostingModal(false);
      console.error("Post error:", err);
      showToast("حدث خطأ أثناء النشر: " + (err.message || ""));
    }
  };

  const loadComments = async (postId: string) => {
    setLoadingComments(true);
    try {
      const { data: comments, error } = await supabase
        .from('post_comments')
        .select('id, post_id, user_id, content, created_at')
        .eq('post_id', postId)
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      
      if (!comments || comments.length === 0) {
        setPostComments([]);
        return;
      }
      
      const userIds = [...new Set(comments.map((c: any) => c.user_id))];
      const [profilesRes, bizRepliesRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, full_name, username, avatar_url')
          .in('id', userIds),
        supabase
          .from('posts')
          .select('user_id, business_id, content')
          .eq('parent_id', postId)
          .not('business_id', 'is', null),
      ]);

      const profileMap = new Map((profilesRes.data || []).map((p: any) => [p.id, p]));
      const replyBizIds = [...new Set((bizRepliesRes.data || []).map((r: any) => r.business_id).filter(Boolean))];
      const replyBizMap = new Map<string, any>();
      if (replyBizIds.length > 0) {
        const { data: bizRows } = await supabase
          .from('businesses')
          .select('id, name, slug, logo_url')
          .in('id', replyBizIds);
        (bizRows || []).forEach((b: any) => replyBizMap.set(b.id, b));
      }
      const bizReplyLookup = new Map<string, any>();
      (bizRepliesRes.data || []).forEach((r: any) => {
        const biz = replyBizMap.get(r.business_id);
        if (biz) bizReplyLookup.set(`${r.user_id}::${String(r.content || '').trim()}`, biz);
      });

      const mapped = comments.map((c: any) => {
        const profile = profileMap.get(c.user_id);
        const biz = bizReplyLookup.get(`${c.user_id}::${String(c.content || '').trim()}`);
        return {
          id: c.id,
          userId: c.user_id,
          userName: biz ? biz.name : (profile?.full_name || 'مستخدم'),
          userUsername: biz ? (biz.slug || 'business') : (profile?.username || 'user'),
          userAvatar: biz ? (biz.logo_url || '') : (profile?.avatar_url || ''),
          content: c.content,
          createdAt: c.created_at,
          createdAtDisplay: new Date(c.created_at).toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' }),
        };
      });

      setPostComments(mapped);
    } catch (e) {
      console.error('loadComments error:', e);
      setPostComments([]);
    } finally {
      setLoadingComments(false);
    }
  };

    const handleSubmitComment = async () => {
      const targetPost = viewingDetailPost || activeCommentPost;
      if (!newCommentText.trim() || !sessionUser?.id || !targetPost) {
        return;
      }
      const perm = await checkUserActionAllowed(sessionUser.id, 'interact');
      if (!perm.allowed) {
        showToast(perm.reason || 'تم تقييد صلاحية التفاعل لهذا الحساب');
        return;
      }

    try {
      const postIdToUse = targetPost.id.startsWith('repost-') && targetPost.original?.id
        ? targetPost.original.id
        : targetPost.id;

      const replyText = newCommentText.trim();
      const activeBizId = businessPage?.id || (routeBusinessId && !routeBusinessId.startsWith('biz-') ? routeBusinessId : null);

      const { error } = await supabase
        .from('post_comments')
        .insert({
          post_id: postIdToUse,
          user_id: sessionUser.id,
          content: replyText,
        });

      if (error) throw error;

      const { data: replyPostRow } = await supabase
        .from('posts')
        .insert({
          user_id: sessionUser.id,
          business_id: activeBizId,
          content: replyText,
          parent_id: postIdToUse,
        })
        .select()
        .single();

      if (replyPostRow) {
        const newReplyPost: Post = {
          id: replyPostRow.id,
          parent_id: postIdToUse,
          authorId: sessionUser.id,
          authorName: name,
          authorUsername: username,
          authorAvatar: avatarUrl,
          authorBadge: verificationType,
          text: replyText,
          createdAt: replyPostRow.created_at || new Date().toISOString(),
          likes: 0,
          likedBy: [],
          replies: 0,
          reposts: 0,
          views: 1,
        };
        setUserPosts((prev) => [newReplyPost, ...prev]);
      }

      setNewCommentText('');
      await loadComments(postIdToUse);

      if (viewingDetailPost && viewingDetailPost.id === targetPost.id) {
        setViewingDetailPost((prev: any) => prev ? {
          ...prev,
          comments_count: (Number(prev.comments_count) || 0) + 1
        } : prev);
      }

      setUserPosts((prevPosts: any[]) =>
        prevPosts.map((p) =>
          p.id === postIdToUse
            ? { ...p, comments_count: (Number(p.comments_count) || 0) + 1 }
            : p
        )
      );

      const rawAuthor = (targetPost as any)?.user_id || (targetPost as any)?.authorId;
      const targetOwnerId = (rawAuthor && rawAuthor !== businessPage?.id ? rawAuthor : null) || businessPage?.ownerId;
      if (targetOwnerId && targetOwnerId !== sessionUser.id) {
        const actor = await loadActiveIdentityProfile(sessionUser.id).catch(() => null);
        const actorName = actor?.name || sessionUser?.user_metadata?.full_name || sessionUser?.email?.split('@')[0] || 'مستخدم';
        const actorAv = actor?.avatarUrl || sessionUser?.user_metadata?.avatar_url || '';
        const msgTxt = `علّق ${actorName} على منشور صفحة المنشأة: "${replyText.slice(0, 60)}"`;
        const cleanUuid = /^[0-9a-f-]{36}$/i.test(postIdToUse) ? postIdToUse : null;
        void supabase.rpc('create_interaction_notification', {
          p_target_user_id: targetOwnerId,
          p_type: 'comment',
          p_title: activeBizId ? `[BIZ:${activeBizId}] رد جديد لصفحة المنشأة` : 'رد جديد',
          p_message: msgTxt,
          p_post_id: cleanUuid,
          p_actor_name: actorName,
          p_actor_avatar: actorAv,
        });
      }
      yrToast.success('تمّ إرسال الردّ');
    } catch (e: any) {
      console.error('add comment error:', e);
      showToast('فشل: ' + (e?.message || 'خطأ'));
    }
  };

  


  const openAuthorProfile = (authorId: string, authorData?: { name?: string; avatarUrl?: string; username?: string }) => {
    setViewingDetailPost(null);
    const navState = authorData ? {
      name: authorData.name,
      avatarUrl: authorData.avatarUrl,
      username: authorData.username,
    } : undefined;
    if (authorId === currentUserId) {
      navigate('/account', { state: navState });
    } else {
      navigate('/account?id=' + authorId, { state: navState });
    }
  };

  const handleRepost = async (postId: string) => {
    if (!sessionUser?.id) {
      showToast('يرجى تسجيل الدخول');
      return;
    }
    const perm = await checkUserActionAllowed(sessionUser.id, 'interact');
    if (!perm.allowed) {
      showToast(perm.reason || 'تم تقييد صلاحية التفاعل لهذا الحساب');
      return;
    }
    const activeBizId = businessPage?.id || (routeBusinessId && !routeBusinessId.startsWith('biz-') ? routeBusinessId : null);
    const rpTarget = userPosts.find((p) => p.id === postId);
    const cleanId =
      rpTarget && rpTarget.id.startsWith('repost-') && rpTarget.original?.id
        ? String(rpTarget.original.id)
        : postId.replace(/^repost-/, '');
    const repostBizId = isOwner && activeBizId ? activeBizId : null;

    try {
      let checkQ = supabase
        .from('post_reposts')
        .select('id')
        .eq('post_id', cleanId)
        .eq('user_id', sessionUser.id);
      checkQ = repostBizId ? checkQ.eq('business_id', repostBizId) : checkQ.is('business_id', null);
      const { data: existing } = await checkQ.maybeSingle();

      if (existing) {
        const { error: delErr } = await supabase.from('post_reposts').delete().eq('id', existing.id);
        if (delErr) throw delErr;
        setUserPosts((prev) =>
          prev
            .filter((p) => p.id !== `repost-${existing.id}`)
            .map((p) => p.id === cleanId ? { ...p, reposts: Math.max(0, (p.reposts || 0) - 1), isReposted: false } : p)
        );
        yrToast.info('تم إلغاء إعادة النشر');
      } else {
        const { error: insErr } = await supabase
          .from('post_reposts')
          .insert({ post_id: cleanId, user_id: sessionUser.id, business_id: repostBizId });
        if (insErr) throw insErr;

        if (activeBizId) { fetchBusinessMarketListings(activeBizId).then(setBizMarketListings).catch(() => {}); }
    if (activeBizId) {
          const fresh = await getBusinessPosts(activeBizId, sessionUser.id);
          setUserPosts(fresh);
        }
        const rawRpAuthor = (rpTarget as any)?.user_id || (rpTarget as any)?.authorId;
        const rpOwnerId = (rawRpAuthor && rawRpAuthor !== businessPage?.id ? rawRpAuthor : null) || businessPage?.ownerId;
        if (rpOwnerId && rpOwnerId !== sessionUser.id) {
          const actor = await loadActiveIdentityProfile(sessionUser.id).catch(() => null);
          const actorName = actor?.name || sessionUser?.user_metadata?.full_name || sessionUser?.email?.split('@')[0] || 'مستخدم';
          const actorAv = actor?.avatarUrl || sessionUser?.user_metadata?.avatar_url || '';
          const cleanUuid = /^[0-9a-f-]{36}$/i.test(cleanId) ? cleanId : null;
          void supabase.rpc('create_interaction_notification', {
            p_target_user_id: rpOwnerId,
            p_type: 'repost',
            p_title: activeBizId ? `[BIZ:${activeBizId}] إعادة نشر لصفحة المنشأة` : 'إعادة نشر',
            p_message: `أعاد ${actorName} نشر منشور لصفحة المنشأة`,
            p_post_id: cleanUuid,
            p_actor_name: actorName,
            p_actor_avatar: actorAv,
          });
        }
        yrToast.success('تمّت إعادة النشر');
      }
    } catch (e: any) {
      console.error('repost error:', e);
      showToast('فشل: ' + (e?.message || 'خطأ'));
    }
  };

  const handleToggleLike = async (postId: string) => {
    const myId = sessionUser?.id || 'guest';
    if (sessionUser?.id) {
      const perm = await checkUserActionAllowed(sessionUser.id, 'interact');
      if (!perm.allowed) {
        showToast(perm.reason || 'تم تقييد صلاحية التفاعل لهذا الحساب');
        return;
      }
    }
    const likedTargetPost = userPosts.find((p) => p.id === postId);
    const wasLikedBefore = Boolean((likedTargetPost?.likedBy || []).includes(myId));
    if (sessionUser?.id) {
      const isQuote = Boolean(likedTargetPost?.isRepost && (likedTargetPost as any)?.quote_text);
      const realLikePostId = isQuote
        ? ''
        : String((likedTargetPost?.isRepost ? (likedTargetPost.originalId || likedTargetPost.original?.id) : null) || postId).replace(/^repost-/, '');
      if (/^[0-9a-f-]{36}$/i.test(realLikePostId)) {
        void togglePostLike(realLikePostId, sessionUser.id);
      }
      if (!wasLikedBefore) {
        const likeBizId = businessPage?.id || (routeBusinessId && !routeBusinessId.startsWith('biz-') ? routeBusinessId : null);
        const rawLikeAuthor = (likedTargetPost as any)?.user_id || (likedTargetPost as any)?.authorId;
        const likeOwnerId = (rawLikeAuthor && rawLikeAuthor !== businessPage?.id ? rawLikeAuthor : null) || businessPage?.ownerId;
        if (likeOwnerId && likeOwnerId !== sessionUser.id) {
          const actor = await loadActiveIdentityProfile(sessionUser.id).catch(() => null);
          const actorName = actor?.name || sessionUser?.user_metadata?.full_name || sessionUser?.email?.split('@')[0] || 'مستخدم';
          const actorAv = actor?.avatarUrl || sessionUser?.user_metadata?.avatar_url || '';
          const cleanUuid = /^[0-9a-f-]{36}$/i.test(realLikePostId) ? realLikePostId : null;
          void supabase.rpc('create_interaction_notification', {
            p_target_user_id: likeOwnerId,
            p_type: 'like',
            p_title: likeBizId ? `[BIZ:${likeBizId}] إعجاب جديد لصفحة المنشأة` : 'إعجاب جديد',
            p_message: `أُعجب ${actorName} بمنشور لصفحة المنشأة`,
            p_post_id: cleanUuid,
            p_actor_name: actorName,
            p_actor_avatar: actorAv,
          });
        }
      }
    }
    const updated = userPosts.map(p => {
      if (p.id === postId) {
        const likedBy = p.likedBy || [];
        const isCurrentlyLiked = Boolean((p as any).isLiked || likedBy.includes(myId));
        const nextIsLiked = !isCurrentlyLiked;
        const nextLikedBy = nextIsLiked
          ? Array.from(new Set([...likedBy, myId]))
          : likedBy.filter(id => id !== myId);
        const nextLikes = Math.max(0, Number(p.likes ?? 0) + (nextIsLiked ? 1 : -1));
        return {
          ...p,
          isLiked: nextIsLiked,
          likes: nextLikes,
          likedBy: nextLikedBy,
        };
      }
      return p;
    });
    setUserPosts(updated);
    setParentTweets(prev => {
      if (!prev[postId]) return prev;
      const pt = prev[postId];
      const nextLiked = !pt.isLiked;
      return {
        ...prev,
        [postId]: {
          ...pt,
          isLiked: nextLiked,
          likes: nextLiked ? (pt.likes || 0) + 1 : Math.max(0, (pt.likes || 0) - 1),
        }
      };
    });

    const globalFeed: Post[] = JSON.parse(localStorage.getItem(GLOBAL_FEED_KEY) || '[]');
    const synced = globalFeed.map(t => {
      if (t.id === postId) {
        const likedBy = t.likedBy || [];
        const isLiked = likedBy.includes(myId);
        const nextLikedBy = isLiked ? likedBy.filter(id => id !== myId) : [...likedBy, myId];
        return {
          ...t,
          isLiked: !isLiked,
          likes: nextLikedBy.length,
          likedBy: nextLikedBy,
        };
      }
      return t;
    });
    localStorage.setItem(GLOBAL_FEED_KEY, JSON.stringify(synced));
  };

  const handleDeletePost = (postId: string) => {
    setConfirmModal({
      open: true,
      title: 'حذف المنشور؟',
      desc: 'لا يمكن التراجع عن هذا الإجراء وسيتم حذف المنشور نهائياً.',
      confirmLabel: 'حذف',
      onConfirm: () => {
        setUserPosts(prev => prev.filter(p => p.id !== postId));
        const globalFeed: Post[] = JSON.parse(localStorage.getItem(GLOBAL_FEED_KEY) || '[]');
        localStorage.setItem(GLOBAL_FEED_KEY, JSON.stringify(globalFeed.filter(t => t.id !== postId)));
        supabase.from("posts").delete().eq("id", postId).then(() => {});
        showToast("تم حذف المنشور");
      },
    });
  };

  const handleTogglePinPost = async (post: any) => {
    if (!post?.id || !isOwner) return;
    const nextPinned = !Boolean(post.is_pinned || post.isPinned);
    setUserPosts(prev => prev.map(p => ({
      ...p,
      is_pinned: p.id === post.id ? nextPinned : false,
      isPinned: p.id === post.id ? nextPinned : false,
    })));
    try {
      if (businessPage?.id) {
        await supabase.from('posts').update({ is_pinned: false, pinned_at: null }).eq('business_id', businessPage.id).eq('is_pinned', true);
      }
      if (nextPinned) {
        await supabase.from('posts').update({ is_pinned: true, pinned_at: new Date().toISOString() }).eq('id', post.id);
      }
      showToast(nextPinned ? 'تم تثبيت المنشور في الأعلى' : 'تم إلغاء تثبيت المنشور');
    } catch {
      showToast('تعذر تحديث حالة التثبيت');
    }
  };

  // تسجيل الخروج
  
  // حظر الحساب (بدون نوافذ أندرويد الافتراضية)
  const handleToggleBlock = () => {
    setIsMenuOpen(false);
    if (!sessionUser) {
      showToast("يرجى تسجيل الدخول أولاً");
      setAuthModalOpen(true);
      return;
    }
    const willBlock = !isBlocked;
    setConfirmModal({
      open: true,
      title: willBlock ? "حظر " + (businessPage?.name || name || '@' + username) : "إلغاء حظر " + (businessPage?.name || name || '@' + username),
      desc: willBlock ? "لن تظهر لك منشورات وتقييمات هذه المنشأة، ولن يؤثر ذلك على الحساب الشخصي لصاحبها." : "ستتمكن من رؤية منشورات وتقييمات هذه المنشأة والتفاعل معها مجدداً.",
      onConfirm: async () => {
        const res = businessPage?.id
          ? await toggleBlockBusiness(sessionUser.id, businessPage.id, { scope: 'account' })
          : await toggleBlockUser(sessionUser.id, profileId, { scope: 'account' });
        setIsBlocked(res);
        showToast(res ? "تم حظر المنشأة" : "تم إلغاء حظر المنشأة");
      }
    });
  };

  // إرسال رسالة خاصة
  const handleSendDm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionUser) {
      showToast("يرجى تسجيل الدخول للمراسلة");
      setAuthModalOpen(true);
      return;
    }
    if (!dmContent.trim()) return;
    try {
      await supabase.from("direct_messages").insert({
        sender_id: sessionUser.id,
        receiver_id: profileId,
        content: dmContent.trim()
      });
      setDmContent("");
      setIsDmOpen(false);
      showToast("تم إرسال الرسالة الخاصة بنجاح ✉️");
    } catch (_) {
      showToast("تعذر إرسال الرسالة");
    }
  };

  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const handleLogout = () => {
    setIsMenuOpen(false);
    setShowLogoutConfirm(true);
  };

  const confirmLogout = async () => {
    setShowLogoutConfirm(false);
    try { await supabase.auth.signOut({ scope: 'local' }); } catch {}
    showToast('تم تسجيل الخروج بنجاح');
    navigate('/account', { replace: true });
  };

if (loading) {
  

  return (
      <div className="min-h-screen bg-black flex items-center justify-center text-white font-['Tahoma',sans-serif]">
        <XSpinner size={30} />
      </div>
    );
  }

  if (isHiddenFromPublic) {
    return (
      <div dir="rtl" className="min-h-screen bg-black text-white flex flex-col items-center justify-center px-6 text-center font-['Tahoma',sans-serif]">
        <p className="text-base font-bold text-zinc-200">هذه المنشأة غير متاحة للعرض حالياً</p>
        <p className="text-xs text-zinc-500 mt-2 max-w-sm leading-relaxed">تم إيقاف عرض هذه المنشأة مؤقتاً في الدليل ونتائج البحث، وقد تكون قيد المراجعة الإدارية.</p>
        <button type="button" onClick={() => navigate(-1)} className="mt-6 px-5 py-2 rounded-full border border-[#2F3336] hover:bg-white/10 text-xs font-bold text-white transition cursor-pointer">العودة</button>
      </div>
    );
  }

  // إذا لم يكن مسجل دخول وليس هناك بروفايل لشخص آخر يتصفحه: عرض شاشة تسجيل الدخول
  if (!sessionUser && !targetIdParam) {
  

  return (
      <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center p-6 text-center font-['Tahoma',sans-serif]" dir="rtl">
        <div className="w-14 h-14 rounded-3xl bg-[#141E30] border border-[#2F3336] flex items-center justify-center mb-5 text-[#E5B800] shadow-2xl">
          <Lock size={36} />
        </div>
        <h2 className="text-xl font-black mb-2">تسجيل الدخول إلى حسابك</h2>
        <p className="text-xs text-zinc-400 max-w-sm mb-6 leading-relaxed">
          سجّل دخولك بحسابك الحقيقي للوصول إلى ملفك الشخصي، وتغيير صورتك وغلافك، ومشاركة تغريداتك مع مجتمع يمن ريتنج.
        </p>
        <button
          onClick={() => setAuthModalOpen(true)}
          className="w-full max-w-xs py-3.5 rounded-full bg-[#E5B800] hover:bg-[#C4141D] active:scale-95 text-white font-black text-sm transition shadow-[0_8px_25px_rgba(29,155,240,0.4)]"
        >
          تسجيل الدخول / إنشاء حساب
        </button>
        <AuthModal isOpen={authModalOpen} onClose={() => { setAuthModalOpen(false); loadProfile(); }} defaultMode="login" />
      </div>
    );
  }




  const handleSaveEdit = async () => {
    if (!editingPost || !editPostText.trim()) return;
    try {
      await supabase.from('posts').update({ content: editPostText }).eq('id', editingPost.id);
      // تحديث الواجهة
      if (typeof setUserPosts !== 'undefined') {
        setUserPosts((prev: any[]) => prev.map(p => p.id === editingPost.id ? { ...p, text: editPostText } : p));
      }
      setEditingPost(null);
      if (typeof showToast !== 'undefined') showToast('تم تعديل التغريدة بنجاح');
    } catch (e) {
      if (typeof showToast !== 'undefined') showToast('حدث خطأ أثناء التعديل');
    }
  };

  const getMergedBranches = () => {
    const norm = (v: string) => v.trim().replace(/\s+/g, ' ');
    const isMain = (v: string) => /رئيسي/.test(norm(v));
    const raw = (businessPage?.branches || [])
      .map((b) => ({
        name: norm(b.name || ''),
        map_url: (b.map_url || '').trim(),
      }))
      .filter((b) => b.name || b.map_url);

    const deduped: { name: string; map_url: string }[] = [];
    for (const b of raw) {
      const idx = deduped.findIndex((x) => x.name && b.name && x.name === b.name);
      if (idx >= 0) {
        if (!deduped[idx].map_url && b.map_url) deduped[idx].map_url = b.map_url;
      } else {
        deduped.push({ ...b });
      }
    }

    const legacyMap = (businessPage?.mapUrl || '').trim();
    if (legacyMap) {
      const mainIdx = deduped.findIndex((x) => isMain(x.name));
      const sameUrlIdx = deduped.findIndex((x) => x.map_url === legacyMap);
      if (mainIdx >= 0) {
        if (!deduped[mainIdx].map_url) deduped[mainIdx].map_url = legacyMap;
      } else if (sameUrlIdx < 0) {
        deduped.unshift({ name: 'الفرع الرئيسي', map_url: legacyMap });
      }
    }

    const mainPos = deduped.findIndex((x) => isMain(x.name));
    if (mainPos > 0) {
      const [mainItem] = deduped.splice(mainPos, 1);
      deduped.unshift(mainItem);
    }

    return deduped;
  };

  return (
    <div onTouchStart={onPageTouchStart} onTouchMove={onPageTouchMove} onTouchEnd={onPageTouchEnd} onTouchCancel={onPageTouchEnd} className="yr-commercial-light min-h-screen bg-[#F2F3F5] text-[#171717] font-['Cairo','Tahoma',sans-serif] selection:bg-[#E01923] selection:text-white pb-32" dir="rtl">
      {/* 1. الغلاف بنمط أبو شرواني */}
      <div
        ref={setCoverRef}
        style={{
          top: pullY > 0 ? '0px' : `${-(Math.max(0, coverBaseHeight - 72))}px`,
          height: pullY > 0 ? `${coverBaseHeight + pullY}px` : undefined,
          maxHeight: pullY > 0 ? 'none' : undefined,
          transition: pullY === 0 || isPullRefreshing ? 'height 260ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
        }}
        className="sticky z-40 w-full aspect-[3/1] max-h-[200px] overflow-hidden bg-black bg-gradient-to-r from-zinc-950 via-[#0A1224] to-zinc-950"
      >
        {coverUrl ? (
          <img
            src={coverUrl}
            alt="الغلاف"
            onClick={() => {
              if (pullYRef.current <= 4 && !isPullRefreshing && coverUrl) {
                setViewingProfileImage({ src: coverUrl, filename: 'cover.jpg' });
              }
            }}
            className="w-full h-full object-cover cursor-pointer"
            style={{
              transform: pullY > 0 ? `scale(${1.02 + pullY / 170})` : 'scale(1)',
              transition: pullY === 0 || isPullRefreshing ? 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
            }}
          />
        ) : (
          <div
            className="w-full h-full bg-gradient-to-br from-[#0B1528] via-[#050C18] to-black flex items-center justify-center text-zinc-700 text-xs font-bold"
            style={{
              transform: pullY > 0 ? `scale(${1 + pullY / 180})` : 'scale(1)',
              transition: pullY === 0 || isPullRefreshing ? 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
            }}
          >
            {isOwner && 'انقر على زر الكاميرا لإضافة غلاف'}
          </div>
        )}

        {isScrolled && (
          <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/25 to-black/15 pointer-events-none z-10" />
        )}
        {(pullY > 6 || isPullRefreshing) && (
          <div
            className="fixed top-3 left-1/2 z-[55] pointer-events-none flex items-center justify-center"
            style={{
              opacity: isPullRefreshing ? 1 : Math.min(1, (pullY - 6) / 20),
              transform: `translate(-50%, ${isPullRefreshing ? 4 : Math.min(10, pullY * 0.12)}px) scale(${isPullRefreshing ? 1 : Math.min(1, 0.8 + pullY / 160)})`,
              transition: pullY === 0 || isPullRefreshing ? 'opacity 200ms ease, transform 240ms ease' : 'none',
            }}
          >
            <div className="w-9 h-9 rounded-full bg-black/60 backdrop-blur-md border border-white/10 flex items-center justify-center shadow-lg">
              <svg
                viewBox="0 0 24 24"
                className={`w-[18px] h-[18px] transition-colors ${
                  isPullRefreshing
                    ? 'animate-spin text-white'
                    : pullY >= 60
                    ? 'text-white'
                    : 'text-white/75'
                }`}
                style={!isPullRefreshing ? { transform: `rotate(${Math.min(360, pullY * 4.2)}deg)` } : undefined}
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20 12a8 8 0 1 1-2.34-5.66" />
                <path d="M20 4v5h-5" />
              </svg>
            </div>
          </div>
        )}



        {/* أزرار الهيدر العلوية */}
        <div className="fixed top-3 left-3 right-3 flex items-center justify-between gap-2 z-50">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => {
                if (isOwner && businessPage) {
                  setSelectedCommunityIdentity('business');
                  setShowCommunitySwitchModal(true);
                } else {
                  navigate('/feed');
                }
              }}
              className="w-9 h-9 rounded-full bg-black/60 hover:bg-black/90 backdrop-blur-md text-white flex items-center justify-center transition active:scale-95 border border-white/10 shrink-0"
              title="رجوع"
            >
              <ArrowRight size={18} />
            </button>

            <div className={`flex flex-col min-w-0 transition-all duration-300 ${isScrolled ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2 pointer-events-none'}`}>
              <div className="flex items-center gap-1 min-w-0">
                <span
                  className="text-white font-bold text-[15px] leading-tight truncate"
                  style={{ textShadow: '0 1px 3px rgba(0,0,0,0.95), 0 0 8px rgba(0,0,0,0.85)' }}
                >
                  {name || 'مستخدم يمن ريتنج'}
                </span>
                {verificationType && verificationType !== 'none' && (
                  <span className="shrink-0 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
                    <VerifiedBadge type={verificationType as any} size={15} />
                  </span>
                )}
              </div>
              <span
                className="text-white font-medium text-[11.5px] leading-tight mt-0.5 truncate"
                style={{ textShadow: '0 1px 3px rgba(0,0,0,0.95), 0 0 8px rgba(0,0,0,0.85)' }}
              >
                {userPosts.filter(p => !p.parent_id).length.toLocaleString('ar-EG')} من المنشورات
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 relative">
            <button
              onClick={() => window.location.reload()}
              className="w-9 h-9 rounded-full bg-black/60 hover:bg-black/90 backdrop-blur-md text-white flex items-center justify-center transition active:scale-95 border border-white/10"
            >
              <RotateCw size={16} />
            </button>
            <button
              onClick={() => navigate('/feed')}
              title="تغريدات المجتمع"
              className="w-9 h-9 rounded-full bg-black/60 hover:bg-black/90 backdrop-blur-md text-white flex items-center justify-center transition active:scale-95 border border-white/10"
            >
              <MessageSquare size={16} />
            </button>
            <button
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              title="خيارات الحساب"
              className="w-9 h-9 rounded-full bg-black/60 hover:bg-black/90 backdrop-blur-md text-white flex items-center justify-center transition active:scale-95 border border-white/10"
            >
              <MoreHorizontal size={22} className="text-white" />
            </button>

            <XBottomSheet isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)}>
                  {isOwner ? (
                    <div className="space-y-1">
                      <button
                        onClick={() => {
                          setEditName(name); setEditPhone(phone); setEditUsername(username); setEditBio(bio); setEditLocation(location); setEditBirthDate(birthDate);
                          setIsEditModalOpen(true); setIsMenuOpen(false);
                        }}
                        className="w-full px-4 py-3.5 rounded-xl text-right hover:bg-[#F3F4F6] active:bg-[#E5E7EB] flex items-center gap-3 text-[#111827] font-bold transition rounded-xl"
                      >
                        <Edit3 size={16} className="text-[#6B7280] flex-shrink-0" />
                        <span className="text-[#111827] text-sm">تعديل</span>
                      </button>
                      <button
                        onClick={() => {
                          setIsMenuOpen(false);
                          navigate(businessPage?.id ? `/owner?id=${businessPage.id}&tab=products` : '/owner?tab=products', { state: { businessCache: businessPage } });
                        }}
                        className="w-full px-4 py-3.5 rounded-xl text-right hover:bg-[#F3F4F6] active:bg-[#E5E7EB] flex items-center gap-3 text-[#E01923] font-bold transition"
                      >
                        <YrMarketStoreIcon size={16} className="text-[#E01923] flex-shrink-0" />
                        <span className="text-sm">إضافة منتج / خدمة</span>
                      </button>
                      <button
                        onClick={() => {
      setIsMenuOpen(false);
      if (businessPage?.id) {
        navigate(
          `/support?scope=business&businessId=${businessPage.id}&businessName=${encodeURIComponent(businessPage.name || '')}`,
          {
            state: {
              supportContext: {
                scope: 'business',
                userId: currentUserId || '',
                businessId: businessPage.id,
                name: businessPage.name || name || 'المنشأة',
                avatarUrl: avatarUrl || businessPage.avatarUrl || '',
              },
            },
          }
        );
      } else {
        navigate('/support?scope=account', {
          state: {
            supportContext: {
              scope: 'account',
              userId: currentUserId || '',
              name: myName || 'الحساب الشخصي',
              avatarUrl: myAvatar || '',
            },
          },
        });
      }
    }}
                        className="w-full px-4 py-3.5 rounded-xl text-right hover:bg-[#F3F4F6] active:bg-[#E5E7EB] flex items-center gap-3 text-[#111827] font-bold transition rounded-xl"
                      >
                        <MessageCircle size={16} className="text-[#6B7280] flex-shrink-0" />
                        <span className="text-[#111827] text-sm">الدعم الفني</span>
                      </button>
                      <button
                        onClick={() => {
                          setIsMenuOpen(false);
                          navigate(
                            businessPage?.id
                              ? `/reports?scope=business&businessId=${businessPage.id}&businessName=${encodeURIComponent(businessPage.name || '')}`
                              : '/reports?scope=business',
                            {
                              state: {
                                reportsContext: {
                                  scope: 'business',
                                  userId: currentUserId || '',
                                  businessId: businessPage?.id || null,
                                  name: businessPage?.name || name || 'المنشأة',
                                  avatarUrl: avatarUrl || businessPage?.avatarUrl || '',
                                },
                              },
                            }
                          );
                        }}
                        className="w-full px-4 py-3.5 rounded-xl text-right hover:bg-[#F3F4F6] active:bg-[#E5E7EB] flex items-center gap-3 text-[#111827] font-bold transition rounded-xl"
                      >
                        <AlertTriangle size={16} className="text-[#6B7280] flex-shrink-0" />
                        <span className="text-[#111827] text-sm">البلاغات والحظر</span>
                      </button>
                      <button
                        onClick={() => { setIsMenuOpen(false); navigate('/account'); }}
                        className="w-full px-4 py-3.5 rounded-xl text-right hover:bg-[#F3F4F6] active:bg-[#E5E7EB] flex items-center gap-3 text-[#111827] font-bold transition rounded-xl"
                      >
                        <UserCheck size={16} className="text-[#6B7280] flex-shrink-0" />
                        <span className="text-[#111827] text-sm">الحساب الشخصي</span>
                      </button>
                      <button
                        onClick={() => {
                          navigator.clipboard?.writeText(window.location.href);
                          setIsMenuOpen(false);
                          showToast('تم نسخ رابط صفحة المنشأة!');
                        }}
                        className="w-full px-4 py-3.5 rounded-xl text-right hover:bg-[#F3F4F6] active:bg-[#E5E7EB] flex items-center gap-3 text-[#111827] font-bold transition rounded-xl"
                      >
                        <Share2 size={16} className="text-[#6B7280] flex-shrink-0" />
                        <span className="text-[#111827] text-sm">مشاركة الصفحة</span>
                      </button>

                      <button
                        onClick={handleLogout}
                        className="w-full px-4 py-3.5 rounded-xl text-right hover:bg-rose-500/15 active:bg-rose-500/20 flex items-center gap-3 text-[#111827] font-bold transition rounded-xl"
                      >
                        <LogOut size={16} className="text-rose-500 flex-shrink-0" />
                        <span className="text-[#111827] text-sm">خروج</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <button
                        onClick={() => {
                          navigator.clipboard?.writeText(window.location.href);
                          setIsMenuOpen(false);
                          showToast("تم نسخ الرابط");
                        }}
                        className="w-full px-4 py-3.5 rounded-xl text-right hover:bg-[#F3F4F6] active:bg-[#E5E7EB] flex items-center gap-3 text-[#111827] font-bold transition rounded-xl"
                      >
                        <Share2 size={16} className="text-[#6B7280] flex-shrink-0" />
                        <span className="text-[#111827] text-sm">مشاركة</span>
                      </button>
                      <button
                        onClick={() => {
                          setReportingItem({
                          type: businessPage?.id ? 'business' : 'account',
                          targetId: businessPage?.id || profileId || '',
                          targetName: businessPage?.name || name || 'منشأة',
                          targetAuthorId: businessPage?.ownerId || profileId || ''
                        });
                          setIsMenuOpen(false);
                        }}
                        className="w-full px-4 py-3.5 rounded-xl text-right hover:bg-[#F3F4F6] active:bg-[#E5E7EB] flex items-center gap-3 text-[#111827] font-bold transition rounded-xl"
                      >
                        <AlertTriangle size={16} className="text-[#6B7280] flex-shrink-0" />
                        <span className="text-[#111827] text-sm">إبلاغ عن @{username}</span>
                      </button>
                      <button
                        onClick={() => {
      setIsMenuOpen(false);
      if (businessPage?.id) {
        navigate(
          `/support?scope=business&businessId=${businessPage.id}&businessName=${encodeURIComponent(businessPage.name || '')}`,
          {
            state: {
              supportContext: {
                scope: 'business',
                userId: currentUserId || '',
                businessId: businessPage.id,
                name: businessPage.name || name || 'المنشأة',
                avatarUrl: avatarUrl || businessPage.avatarUrl || '',
              },
            },
          }
        );
      } else {
        navigate('/support?scope=account', {
          state: {
            supportContext: {
              scope: 'account',
              userId: currentUserId || '',
              name: myName || 'الحساب الشخصي',
              avatarUrl: myAvatar || '',
            },
          },
        });
      }
    }}
                        className="w-full px-4 py-3.5 rounded-xl text-right hover:bg-[#F3F4F6] active:bg-[#E5E7EB] flex items-center gap-3 text-[#111827] font-bold transition rounded-xl"
                      >
                        <MessageCircle size={16} className="text-[#6B7280] flex-shrink-0" />
                        <span className="text-[#111827] text-sm">الدعم الفني</span>
                      </button>
                      <div className="pt-1">
                        <button
                          onClick={handleToggleBlock}
                          className="w-full px-4 py-3.5 rounded-xl text-right hover:bg-[#F3F4F6] active:bg-[#E5E7EB] flex items-center gap-3 text-[#111827] font-bold transition rounded-xl"
                        >
                          <Lock size={16} className="text-[#6B7280] flex-shrink-0" />
                          <span className="text-[#111827] text-sm">{isBlocked ? `إلغاء حظر @${username}` : `حظر @${username}`}</span>
                        </button>
                      </div>
                    </div>
                  )}
                
                </XBottomSheet>
          </div>
        </div>
      </div>

      {/* 2. الصورة الشخصية والشارة العلوية */}
      <div className="px-4 relative">
        <div className="flex justify-between items-end -mt-[28px] sm:-mt-[41px] mb-3">
          {/* الصورة الشخصية */}
          <div ref={avatarRef} className={`relative group origin-bottom will-change-transform ${isAvatarBehind ? 'z-10 pointer-events-none' : 'z-[45]'}`}>
            <div className="w-[84px] h-[84px] sm:w-[124px] sm:h-[124px] rounded-full border-2 border-[#F2F3F5] bg-white overflow-hidden shadow-md flex items-center justify-center">
              {avatarUrl ? (
                <img src={avatarUrl} alt={name} onClick={() => setViewingProfileImage({ src: avatarUrl, filename: 'avatar.jpg' })} className="w-full h-full object-cover cursor-pointer" />
              ) : (
                <div className="w-full h-full bg-[#182338] text-[#A30B24] flex items-center justify-center text-2xl font-black">
                  {name ? name[0] : '؟'}
                </div>
              )}
            </div>


          </div>

          {/* الجهة المقابلة للصورة: وثّق حسابك مثل أبو شرواني أو أزرار المتابعة */}
          <div className={`relative z-10 transition-all duration-300 ${isScrolled ? 'opacity-0 scale-75 pointer-events-none' : 'opacity-100 scale-100'}`}>
            {isOwner ? (
              <button
                onClick={() => navigate(`/premium?scope=business&businessId=${businessPage?.id || ''}&businessName=${encodeURIComponent(businessPage?.name || '')}`)}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] active:scale-95 text-[#E01923] shadow-xs text-xs font-bold transition"
              >
                <VerifiedBadge 
                  type={(verificationType && verificationType !== 'none') ? verificationType as any : 'blue'} 
                  size={16} 
                />
                <span>{(verificationType && verificationType !== 'none') ? 'ترقية الاشتراك' : 'وثّق حسابك'}</span>
              </button>
            ) : (
              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      const rawSite = ((businessPage as any)?.website || '').trim();
                      if (!rawSite) {
                        showToast('لم يتم إضافة موقع إلكتروني لهذه المنشأة بعد');
                        return;
                      }
                      const href = rawSite.startsWith('http') ? rawSite : `https://${rawSite}`;
                      await Promise.race([
                        Promise.allSettled([
                          trackMarketEvent({ eventType: 'contact_click', sectionSlug: 'businesses', entityType: 'business', entityId: businessPage?.id || null, productKey: businessPage?.name || null, governorate: (businessPage as any)?.city || null, source: 'business_page', dedupWindow: 'hour', metadata: { channel: 'website' } }),
                          businessPage?.id ? supabase.rpc('increment_business_contact_click', { p_business_id: businessPage.id, p_channel: 'website' }) : Promise.resolve(),
                        ]),
                        new Promise((r) => setTimeout(r, 300)),
                      ]);
                      window.open(href, '_blank', 'noopener,noreferrer');
                    }}
                    className="p-1 w-8 h-8 rounded-full bg-white border border-[#E5E7EB] text-[#E01923] hover:bg-[#F9FAFB] flex items-center justify-center active:scale-95 transition shadow-xs"
                    title="الموقع الإلكتروني"
                  >
                    <Globe size={17} />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const rawPhone = (phone || businessPage?.phone || '').trim();
                      if (!rawPhone) {
                        showToast('لم يتم إضافة رقم اتصال لهذه المنشأة بعد');
                        return;
                      }
                      await Promise.race([
                        Promise.allSettled([
                          trackMarketEvent({ eventType: "contact_click", sectionSlug: "businesses", entityType: "business", entityId: businessPage?.id || null, productKey: businessPage?.name || null, governorate: (businessPage as any)?.city || null, source: "business_page", dedupWindow: "hour", metadata: { channel: "phone" } }),
                          businessPage?.id ? supabase.rpc('increment_business_contact_click', { p_business_id: businessPage.id, p_channel: 'phone' }) : Promise.resolve(),
                        ]),
                        new Promise((r) => setTimeout(r, 300)),
                      ]);
                      window.location.href = `tel:${rawPhone}`;
                    }}
                    className="p-1 w-8 h-8 rounded-full bg-white border border-[#E5E7EB] text-[#E01923] hover:bg-[#F9FAFB] flex items-center justify-center active:scale-95 transition shadow-xs"
                    title="اتصال"
                  >
                    <Phone size={17} />
                  </button>
                  {(Boolean((businessPage as any)?.isVerified || (businessPage as any)?.is_verified || ((businessPage as any)?.badgeType && (businessPage as any)?.badgeType !== 'none') || ((businessPage as any)?.verificationType && (businessPage as any)?.verificationType !== 'none'))) ? (
                  <button
                    type="button"
                    onClick={async () => {
                      const rawWa = ((businessPage as any)?.whatsapp || phone || businessPage?.phone || '').trim();
                      const digits = rawWa.replace(/[^\d]/g, '');
                      if (!digits) {
                        showToast('لم يتم إضافة رقم واتساب لهذه المنشأة بعد');
                        return;
                      }
                      const waNum = digits.length === 9 && digits.startsWith('7') ? `967${digits}` : digits;
                      await Promise.race([
                        Promise.allSettled([
                          trackMarketEvent({ eventType: 'contact_click', sectionSlug: 'businesses', entityType: 'business', entityId: businessPage?.id || null, productKey: businessPage?.name || null, governorate: (businessPage as any)?.city || null, source: 'business_page', dedupWindow: 'hour', metadata: { channel: 'whatsapp' } }),
                          businessPage?.id ? supabase.rpc('increment_business_contact_click', { p_business_id: businessPage.id, p_channel: 'whatsapp' }) : Promise.resolve(),
                        ]),
                        new Promise((r) => setTimeout(r, 300)),
                      ]);
                      window.open(`https://wa.me/${waNum}`, '_blank', 'noopener,noreferrer');
                    }}
                    className="p-1 w-8 h-8 rounded-full bg-white border border-[#E5E7EB] text-[#E01923] hover:bg-[#F9FAFB] flex items-center justify-center active:scale-95 transition shadow-xs"
                    title="واتساب"
                  >
                    <i className="fa-brands fa-whatsapp text-[18px] leading-none" aria-hidden="true" />
                  </button>
                  ) : isOwner ? (
                  <button
                    type="button"
                    onClick={() => navigate('/subscriptions')}
                    className="px-2.5 h-8 rounded-full bg-[#F9FAFB] border border-[#E5E7EB] hover:border-[#E01923] text-[10.5px] font-bold text-[#6B7280] hover:text-[#E01923] flex items-center gap-1 transition"
                    title="يتطلب اشتراكاً فعالاً لإظهار زر واتساب للزوار"
                  >
                    <span>تفعيل واتساب</span>
                  </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => { void trackMarketEvent({ eventType: "contact_click", sectionSlug: "businesses", entityType: "business", entityId: businessPage?.id || null, productKey: businessPage?.name || null, governorate: (businessPage as any)?.city || null, source: "business_page", dedupWindow: "hour", metadata: { channel: "dm" } }); if (!sessionUser) { showToast('يرجى تسجيل الدخول للمراسلة'); setAuthModalOpen(true); return; } if (isBlocked) { showToast('قمت بحظر هذه المنشأة، قم بإلغاء الحظر أولاً'); return; } setIsDmOpen(true); }}
                    className="p-1 w-8 h-8 rounded-full bg-white border border-[#E5E7EB] text-[#E01923] hover:bg-[#F9FAFB] flex items-center justify-center active:scale-95 transition shadow-xs"
                    title="مراسلة خاصة"
                  >
                    <Mail size={17} />
                  </button>
                </div>
                <button
                  onClick={handleToggleFollow}
                  className={`px-5 py-1.5 rounded-full text-sm font-bold transition active:scale-95 ${
                    isFollowing
                      ? 'bg-[#FFF1F2] border border-[#E01923] text-[#A30B24] hover:bg-[#FFF1F2]'
                      : 'bg-[#E01923] !text-white hover:bg-[#C4141D]'
                  }`}
                >
                  {isFollowing ? 'مُتابَع' : 'تابِع'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* 3. الاسم والمعرف */}
        <div className="mt-1 relative z-10">
          <div className="flex items-center flex-nowrap min-w-0 w-full  gap-1.5 min-w-0 flex-1 flex-nowrap overflow-hidden" dir="rtl">
            <h1
              className="text-[#171717] select-text truncate min-w-0"
              style={{ fontSize: '16px', fontWeight: 700, lineHeight: '1.3' }}
            >
              {name || "مستخدم يمن ريتنج"}
            </h1>
            {verificationType && verificationType !== 'none' ? (
              <VerifiedBadge type={verificationType as any} size={16} />
            ) : isOwner ? (
              <button
                type="button"
                onClick={() => navigate(`/premium?scope=business&businessId=${businessPage?.id || ''}&businessName=${encodeURIComponent(businessPage?.name || '')}`)}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#FECDD3] bg-[#FFF1F2] hover:bg-[#FFF1F2] active:scale-95 text-[#A30B24] text-[12px] font-bold transition shrink-0"
              >
                <VerifiedBadge type="blue" size={14} />
                <span>وثّق حسابك</span>
              </button>
            ) : null}
          </div>
          <p className="text-[15px] text-[#6B7280] font-normal mt-0.5 select-text truncate shrink max-w-[80px] sm:max-w-[100px]" dir="ltr" style={{ textAlign: 'right', lineHeight: '1.3' }}>
            @{username || 'business'}
          </p>
          <button
            type="button"
            onClick={() => setActiveTab('reviews')}
            className="mt-1.5 inline-flex items-center gap-1.5 text-xs hover:opacity-85 transition"
          >
            <div className="flex items-center gap-0.5" aria-label="تقييم المنشأة">
            {[1, 2, 3, 4, 5].map((st) => (
              <Star
                key={st}
                size={13}
                className={st <= Math.round(bizRating) ? 'fill-[#E01923] text-[#E01923]' : 'text-[#E01923]/35'}
              />
            ))}
          </div>
            <span className="font-extrabold text-[#171717]">{bizRating > 0 ? bizRating.toFixed(1) : '0.0'}</span>
            <span className="text-[#6B7280]">({bizReviewCount.toLocaleString('ar-EG')} تقييم)</span>
          </button>
        </div>

        {/* 4. النبذة التعريفية */}
        {bio ? (
          <p
            className="mt-2.5 text-[#374151] whitespace-pre-wrap"
            style={{ fontSize: '12px', fontWeight: 400, lineHeight: '1.4' }}
          >
            {renderBioText(bio)}
          </p>
        ) : isOwner ? (
          <p className="mt-2 text-xs text-[#6B7280] italic cursor-pointer hover:text-[#E01923]" onClick={() => setIsEditModalOpen(true)}>
            + أضف نبذة تعريفية عنك (Bio)
          </p>
        ) : null}

        {/* 5. البيانات (أيقونات رمادية هادئة) */}
        <div className="flex flex-wrap items-center gap-y-1 gap-x-3 mt-2.5 text-[11.5px] text-[#4B5563]">
          {(location || businessPage?.city) && (
            <div className="flex items-center gap-1">
              <MapPin size={15} className="text-[#E01923] shrink-0" />
              <span>{location || businessPage?.city}</span>
            </div>
          )}
          {(businessPage?.categoryShortName || businessPage?.categoryName || formatBusinessCategory(businessPage?.businessType)) && (
            <div className="flex items-center gap-1">
              <Briefcase size={15} className="text-[#E01923] shrink-0" />
              <span>{businessPage?.categoryShortName || businessPage?.categoryName || formatBusinessCategory(businessPage?.businessType)}</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              if (!businessPage?.mapUrl && !(businessPage?.branches?.length)) {
                showToast('الموقع على الخريطة والفروع غير محددة بعد');
                return;
              }
              setInfoModalKind('branches');
            }}
            className="flex items-center gap-1 hover:text-[#E01923] active:scale-95 transition"
          >
            <svg viewBox="0 0 24 24" className="w-[15px] h-[15px] text-[#E01923] shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
              <line x1="9" y1="3" x2="9" y2="18" />
              <line x1="15" y1="6" x2="15" y2="21" />
            </svg>
            <span>الموقع والفروع</span>
          </button>
          {(() => {
            const st = getLiveOpenStatus(businessPage?.workingSchedule, businessPage?.workingHours);
            return (
              <button type="button" onClick={() => {
                if (!st.hasHours && !businessPage?.workingHours) { showToast('ساعات العمل غير محددة بعد'); return; }
                setInfoModalKind('hours');
              }} className="flex items-center gap-1 hover:text-[#E01923] active:scale-95 transition">
                <Clock size={15} className="text-[#E01923] shrink-0" />
                <span className={st.hasHours ? (st.isOpen ? 'text-[#E01923] font-bold' : 'text-rose-600 font-bold') : ''}>{st.text}</span>
              </button>
            );
          })()}
          {joinDate && (
            <div className="flex items-center gap-1">
              <Calendar size={15} />
              <span>{joinDate}</span>
            </div>
          )}
          {isOwner && email && (
            <div className="flex items-center gap-1">
              <Mail size={15} />
              <span dir="ltr">{email}</span>
            </div>
          )}
          {isOwner && phone && (
            <div className="flex items-center gap-1">
              <Phone size={15} />
              <span dir="ltr">{phone}</span>
            </div>
          )}
        </div>

        {/* 6. عداد المتابعين (أرقام بيضاء عريضة وكلمات رمادية) */}
        <div className="flex items-center gap-4 mt-3 text-[11px]">
          <div 
            onClick={() => navigate(`/u/${username}?tab=following`)}
            className="hover:underline cursor-pointer flex items-center gap-1"
          >
            <span className="font-extrabold text-[#171717] truncate shrink max-w-[130px] sm:max-w-[150px]">{Number(followingCount || 0).toLocaleString('en-US')}</span>
            <span className="text-[#6B7280]">متابَعاً</span>
          </div>
          <div 
            onClick={() => navigate(`/u/${username}?tab=followers`)}
            className="hover:underline cursor-pointer flex items-center gap-1"
          >
            <span className="font-extrabold text-[#171717] truncate shrink max-w-[130px] sm:max-w-[150px]">{Number(followersCount || 0).toLocaleString('en-US')}</span>
            <span className="text-[#6B7280]">متابِعاً</span>
          </div>
        </div>

        {/* 7. أزرار الإجراء في الأسفل */}
        <div className="grid grid-cols-2 gap-2.5 mt-4 pb-3">
          {isOwner ? (
            <button
              onClick={() => navigate(businessPage?.id ? `/owner?id=${businessPage.id}` : '/owner', { state: { businessCache: businessPage } })}
              className="w-full py-2 px-4 rounded-full bg-[#E01923] hover:bg-[#C4141D] active:scale-[0.98] !text-white text-sm font-black transition flex items-center justify-center gap-1.5 shadow-sm"
            >
              <BarChart2 size={15} className="!text-white shrink-0" />
              <span>إدارة الصفحة</span>
            </button>
          ) : (
            <button
              onClick={handleToggleFollow}
              className={`w-full py-2 px-4 rounded-full font-bold text-sm transition flex items-center justify-center gap-1.5 ${
                isFollowing ? 'bg-[#FFF1F2] border border-[#E01923] text-[#A30B24] hover:bg-[#FFF1F2]' : 'bg-[#E01923] !text-white hover:bg-[#C4141D]'
              }`}
            >
              <span>{isFollowing ? 'مُتابَع' : 'تابِع'}</span>
            </button>
          )}

          {isOwner ? (
            <button
              onClick={() => navigate('/account')}
              className="w-full py-2 px-4 rounded-full bg-[#FFFFFF] border border-[#E5E7EB] hover:border-[#E01923] active:scale-[0.98] text-[#111827] text-sm font-bold transition flex items-center justify-center gap-1.5"
            >
              <UserCheck size={14} className="text-[#E01923] shrink-0" />
              <span>الحساب الشخصي</span>
            </button>
          ) : (
            <button
              onClick={() => { if (isBlocked) { showToast('قمت بحظر هذه المنشأة، قم بإلغاء الحظر أولاً'); return; } setIsRateModalOpen(true); }}
              className="w-full py-2 px-4 rounded-full bg-[#FFFFFF] border border-[#E5E7EB] hover:border-[#E01923] active:scale-[0.98] text-[#111827] text-sm font-extrabold transition flex items-center justify-center gap-1.5"
            >
              <Star size={14} className="text-[#E01923] fill-[#E01923] shrink-0" />
              <span>قيّم الصفحة</span>
            </button>
          )}
        </div>
        {isAdminPreviewMode && (
          <p className="mt-2 text-center text-[11px] font-bold text-[#E01923]">
            وضع معاينة المالك (إشراف إداري — بدون تغيير مالك الصفحة)
          </p>
        )}
      </div>

      {/* 8. التبويبات الديناميكية حسب التصنيف والبيانات الفعلية (لا تبويبات فارغة) */}
      <div className="sticky z-[35] bg-[#FFFFFF] border-b border-[#E5E7EB] flex items-center justify-start gap-0.5 px-1.5 text-[13px] overflow-x-auto touch-pan-x no-scrollbar" style={{ top: '71px' }} ref={tabsRef}>
        {(() => {
          const prodItems = bizMarketListings.filter((l) => l.listing_kind === 'product');
          const svcListings = bizMarketListings.filter((l) => l.listing_kind === 'service');
          const offerListings = bizMarketListings.filter((l) => Boolean(l.active_offer) || getEffectivePrice(l).hasActiveOffer);
          const hasProducts = categoryPolicy.supports_products && (prodItems.length > 0 || isOwner);
          const hasServices = categoryPolicy.supports_services && (standaloneServices.length > 0 || svcListings.length > 0 || isOwner);
          const hasRoutes = categoryPolicy.supports_routes && (transportRoutes.length > 0 || isOwner);
          const hasOffers = categoryPolicy.supports_offers && (offersV2.length > 0 || offerListings.length > 0 || isOwner);

          const dynTabs: Array<{ id: 'products' | 'offers' | 'services' | 'routes' | 'reviews' | 'about'; label: string; icon: React.ReactNode }> = [];
          if (hasRoutes) dynTabs.push({ id: 'routes', label: 'المسارات', icon: <Briefcase className="w-4 h-4 text-[#E01923]" /> });
          if (categoryPolicy.priority_mode === 'products') {
            if (hasProducts) dynTabs.push({ id: 'products', label: 'المنتجات', icon: <YrMarketStoreIcon className="w-4 h-4 text-[#E01923]" /> });
            if (hasServices) dynTabs.push({ id: 'services', label: 'الخدمات', icon: <Briefcase className="w-4 h-4 text-[#E01923]" /> });
          } else {
            if (hasServices) dynTabs.push({ id: 'services', label: 'الخدمات', icon: <Briefcase className="w-4 h-4 text-[#E01923]" /> });
            if (hasProducts) dynTabs.push({ id: 'products', label: 'المنتجات', icon: <YrMarketStoreIcon className="w-4 h-4 text-[#E01923]" /> });
          }
          if (hasOffers) dynTabs.push({ id: 'offers', label: 'العروض', icon: <Sparkles className="w-4 h-4 text-[#E01923]" /> });
          dynTabs.push({ id: 'reviews', label: 'التقييم', icon: <Star className="w-4 h-4 text-[#E01923]" /> });
          dynTabs.push({ id: 'about', label: 'عنا', icon: <Info className="w-4 h-4 text-[#E01923]" /> });
          return dynTabs;
        })().map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 px-3 py-2 flex items-center justify-center relative transition ${isActive ? 'text-[#E01923] font-extrabold' : 'text-[#6B7280] hover:text-[#171717]'}`}
            >
              <div className="flex flex-row items-center gap-1.5 whitespace-nowrap">
                {tab.icon}
                <span className="text-[12px] sm:text-[13px]">{tab.label}</span>
              </div>
              {isActive && <div className="absolute bottom-0 left-2 right-2 h-[2.5px] rounded-full bg-[#E01923]" />}
            </button>
          );
        })}
      </div>
      <div onTouchStart={handleTouchStart} onTouchMove={handleTouchMove} onTouchEnd={handleTouchEnd} className="divide-y divide-[#E5E7EB] min-h-[calc(100vh-120px)]">
        {isBlocked && !isOwner ? (
          <div className="py-14 px-5 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-rose-500/10 border border-rose-500/25 flex items-center justify-center mx-auto">
              <Lock size={20} className="text-rose-400" />
            </div>
            <h3 className="text-sm font-black text-[#171717]">قمت بحظر {businessPage?.name || name}</h3>
            <p className="text-xs text-[#71767B] max-w-xs mx-auto leading-relaxed">
              لن تظهر لك منشورات أو تقييمات هذه المنشأة، ولن يؤثر هذا الحظر على الحساب الشخصي لصاحبها.
            </p>
            <button
              type="button"
              onClick={handleToggleBlock}
              className="h-9 px-6 rounded-full bg-white hover:bg-zinc-200 text-black text-xs font-black transition cursor-pointer"
            >
              إلغاء الحظر
            </button>
          </div>
        ) : activeTab === 'products' ? (
          <div>
            <BusinessProductsSection
              listings={bizMarketListings}
              isOwner={isOwner}
              isMarketStoreHidden={isMarketStoreHidden}
              
            />
          </div>
        ) : activeTab === 'routes' ? (
          <div className="p-3.5 space-y-2.5 bg-[#FFFFFF]">
            {transportRoutes.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#6B7280]">لا توجد مسارات نقل مسجلة حالياً</div>
            ) : (
              transportRoutes.map((rt) => (
                <div key={rt.id} className="rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-black text-[#171717]">{rt.origin_city} ← {rt.destination_city}</p>
                    <p className="text-xs text-[#6B7280] mt-0.5">
                      {rt.schedule_text || 'مواعيد متوفرة عبر التواصل'}
                      {rt.notes ? ` • ${rt.notes}` : ''}
                    </p>
                  </div>
                  {rt.estimated_price !== null && rt.estimated_price !== undefined && (
                    <span className="px-3 py-1 rounded-full bg-red-50 text-[#E01923] text-xs font-black shrink-0">
                      {Number(rt.estimated_price).toLocaleString()} {rt.currency}
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        ) : activeTab === 'offers' ? (
          <div className="p-3 space-y-3 bg-[#FFFFFF]">
            {offersV2.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {offersV2.map((off) => (
                  <div key={off.id} className="rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-[#171717]">{off.title}</span>
                      {off.discount_percent > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-[#E01923] text-white text-[10px] font-black">
                          خصم {off.discount_percent}%
                        </span>
                      )}
                    </div>
                    {off.description && <p className="text-[11px] text-[#4B5563]">{off.description}</p>}
                    <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
                      <span>ساري حتى: {new Date(off.ends_at).toLocaleDateString('ar-YE')}</span>
                      {off.offer_price !== null && off.offer_price !== undefined && (
                        <span className="font-black text-[#E01923]">{Number(off.offer_price).toLocaleString()} {off.currency}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {(() => {
              const offerItems = bizMarketListings.filter((l) => Boolean(l.active_offer) || getEffectivePrice(l).hasActiveOffer);
              if (offerItems.length === 0 && offersV2.length === 0) {
                return <div className="py-12 text-center text-xs text-[#6B7280]">لا توجد عروض نشطة لهذه المنشأة حالياً</div>;
              }
              return offerItems.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-2">
                  {offerItems.map((item) => <MarketListingCard key={item.id} listing={item} />)}
                </div>
              ) : null;
            })()}
          </div>
        ) : activeTab === 'services' ? (
          <div className="p-3 space-y-3 bg-[#FFFFFF]">
            {standaloneServices.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {standaloneServices.map((svc) => (
                  <div key={svc.id} className="rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-black text-[#171717]">{svc.name_ar}</p>
                      {svc.description && <p className="text-[11px] text-[#4B5563] mt-1">{svc.description}</p>}
                    </div>
                    {svc.price !== null && svc.price !== undefined && (
                      <span className="px-2.5 py-1 rounded-full bg-red-50 text-[#E01923] text-[11px] font-black shrink-0">
                        {Number(svc.price).toLocaleString()} {svc.currency}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
            {(() => {
              const serviceItems = bizMarketListings.filter((l) => l.listing_kind === 'service');
              if (serviceItems.length === 0 && standaloneServices.length === 0) {
                return <div className="py-12 text-center text-xs text-[#6B7280]">لا توجد خدمات منشورة لهذه المنشأة حالياً</div>;
              }
              return serviceItems.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-2">
                  {serviceItems.map((item) => <MarketListingCard key={item.id} listing={item} />)}
                </div>
              ) : null;
            })()}
          </div>
        ) : activeTab === 'about' ? (
          <div className="p-3.5 space-y-3 bg-[#FFFFFF] text-[#171717]">
            <div className="rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 space-y-2.5">
              <h3 className="text-sm font-black text-[#171717]">نبذة عن {businessPage?.name || name}</h3>
              <p className="text-xs text-[#4B5563] leading-relaxed whitespace-pre-line">
                {bio || businessPage?.description || 'منشأة تجارية مسجلة في منصة يمن ريتنج.'}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 space-y-2 text-xs">
              {(location || businessPage?.city) && (
                <div className="flex items-center justify-between py-1 border-b border-[#F3F4F6]">
                  <span className="text-[#6B7280]">الموقع والمدينة</span>
                  <span className="font-bold text-[#171717]">{location || businessPage?.city}</span>
                </div>
              )}
              {(businessPage?.categoryShortName || businessPage?.categoryName) && (
                <div className="flex items-center justify-between py-1 border-b border-[#F3F4F6]">
                  <span className="text-[#6B7280]">النشاط التجاري</span>
                  <span className="font-bold text-[#E01923]">{businessPage?.categoryShortName || businessPage?.categoryName}</span>
                </div>
              )}
              {commercialProfile?.production_capacity && (
                <div className="flex items-center justify-between py-1 border-b border-[#F3F4F6]">
                  <span className="text-[#6B7280]">القدرة الإنتاجية</span>
                  <span className="font-bold text-[#171717]">{commercialProfile.production_capacity}</span>
                </div>
              )}
              {commercialProfile?.distribution_cities && (
                <div className="flex items-center justify-between py-1 border-b border-[#F3F4F6]">
                  <span className="text-[#6B7280]">مناطق التوزيع</span>
                  <span className="font-bold text-[#171717]">{commercialProfile.distribution_cities}</span>
                </div>
              )}
              {businessPage?.workingHours && (
                <div className="flex items-center justify-between py-1 border-b border-[#F3F4F6]">
                  <span className="text-[#6B7280]">ساعات العمل</span>
                  <span className="font-bold text-[#171717]">{businessPage.workingHours}</span>
                </div>
              )}
              {phone && (
                <div className="flex items-center justify-between py-1">
                  <span className="text-[#6B7280]">رقم الهاتف</span>
                  <span className="font-bold text-[#171717]" dir="ltr">{phone}</span>
                </div>
              )}
            </div>
          </div>
        ) : activeTab === 'reviews' ? (
          <div className="divide-y divide-[#E5E7EB]">
            {!isOwner && (
              <div className="p-3 flex justify-end">
                <button
                  onClick={() => setIsRateModalOpen(true)}
                  className="px-4 py-2 rounded-full bg-[#E01923] text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Star size={14} />
                  <span>قيّم المنشأة</span>
                </button>
              </div>
            )}
            {bizReviews.length === 0 ? (
              <div className="text-center min-h-[40vh] flex flex-col items-center justify-center px-4 text-[#71767B] text-xs">
                لا توجد تقييمات لهذه المنشأة بعد
              </div>
            ) : (
              bizReviews.map((rev) => (
                <div key={rev.id} className="px-3.5 py-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => rev.userId && navigate(`/account?id=${rev.userId}`)}
                      className="flex items-center gap-2 text-right hover:opacity-85 transition cursor-pointer min-w-0"
                    >
                      <div className="w-8 h-8 rounded-full bg-[#F9FAFB] border border-[#E5E7EB] overflow-hidden flex items-center justify-center text-[11px] font-bold shrink-0">
                        {rev.authorAvatar ? (
                          <img src={rev.authorAvatar} alt={rev.authorName} className="w-full h-full object-cover" />
                        ) : (
                          <span>{rev.authorName?.[0] || 'م'}</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#171717] truncate">{rev.authorName}</p>
                        {rev.authorUsername && (
                          <p className="text-[10.5px] text-[#7A828A] truncate" dir="ltr">@{rev.authorUsername}</p>
                        )}
                      </div>
                    </button>
                    <span className="text-[10.5px] text-[#71767B] shrink-0">{rev.createdAt}</span>
                  </div>
                  <RatingStars rating={rev.stars} size={11} />
                  <p className="text-xs leading-relaxed text-[#111827] font-medium whitespace-pre-wrap">{rev.comment}</p>
                  {rev.ownerReply && (
                    <div className="mt-1.5 mr-2 pr-2.5 border-r-2 border-emerald-500/40 space-y-0.5">
                      <div className="flex items-center gap-1.5 text-[10.5px] font-extrabold text-emerald-700">
                        <span>رد {businessPage?.name || name || 'المنشأة'}</span>
                        {rev.ownerReplyAt && (
                          <span className="text-[#71767B] font-normal">· {rev.ownerReplyAt}</span>
                        )}
                      </div>
                      <p className="text-xs text-[#111827] font-medium leading-relaxed whitespace-pre-wrap">{rev.ownerReply}</p>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        ) : filteredPosts.length === 0 ? (
          <div className="text-center min-h-[50vh] flex flex-col items-center justify-center px-4">
            <h3 className="text-sm font-bold text-[#171717] mb-1 truncate shrink max-w-[130px] sm:max-w-[150px]">
              {activeTab === 'posts' ? (isOwner ? 'لم تقم بنشر أي منشور بعد' : `لا توجد منشورات لـ ${name}`)
               : activeTab === 'replies' ? 'لا توجد ردود'
               : activeTab === 'reposts' ? 'لا توجد إعادات نشر'
               : 'لا توجد فيديوهات'}
            </h3>
            
            {isOwner && activeTab === 'posts' && (
              <button
                onClick={() => setIsPostModalOpen(true)}
                className="yr-fab px-5 py-2.5 rounded-full bg-[#E01923] text-white text-xs font-bold hover:bg-[#C4141D] transition shadow-lg"
              >
                اكتب تغريدة جديدة
              </button>
            )}
          </div>
        ) : (
          filteredPosts.map(post => {
            const parentTweet = activeTab === 'replies' && post.parent_id ? parentTweets[post.parent_id] : null;
            return (
            <article
              key={post.id}
              className="px-3.5 pt-2.5 pb-2 border-b border-[#2F3336]/40  transition cursor-pointer"
              onClick={(e) => {
                const target = e.target as HTMLElement;
                if (!target.closest('button') && !target.closest('a')) {
                  setViewingDetailPost(post);
                }
              }}
            >
              {(post.is_pinned || post.isPinned) && activeTab !== 'replies' && activeTab !== 'reposts' && activeTab !== 'media' && (
                <div className="flex items-center gap-2 text-[#7A828A] text-[12px] font-bold mb-1.5 pr-[36px] select-none">
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="w-3.5 h-3.5 fill-current shrink-0"><path d="M7 4.5C7 3.12 8.12 2 9.5 2h5C15.88 2 17 3.12 17 4.5v5.26L20.12 16H13v5l-1 2-1-2v-5H3.88L7 9.76V4.5z"/></svg>
                  <span>مُثبّت</span>
                </div>
              )}

              {post.isRepost && !post.quote_text && (
                <div className="flex items-center gap-2 text-[#7A828A] text-[12px] font-bold mb-1.5 pr-[36px] select-none">
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="w-3.5 h-3.5 fill-current shrink-0"><g><path d="M4.5 3.88l4.432 4.14-1.364 1.46L5.5 7.55V16c0 1.1.896 2 2 2H13v2H7.5c-2.209 0-4-1.79-4-4V7.55L1.432 9.48.068 8.02 4.5 3.88zM16.5 6H11V4h5.5c2.209 0 4 1.79 4 4v8.45l2.068-1.93 1.364 1.46-4.432 4.14-4.432-4.14 1.364-1.46 2.068 1.93V8c0-1.1-.896-2-2-2z"></path></g></svg>
                  <span>{isOwner ? 'أعاد أنت النشر' : `أعاد ${post.reposterName || name} النشر`}</span>
                </div>
              )}

              {parentTweet && (
                <div
                  className="flex gap-3"
                  onClick={(e) => {
                    e.stopPropagation();
                    const target = e.target as HTMLElement;
                    if (!target.closest('button') && !target.closest('a')) {
                      setViewingDetailPost(parentTweet);
                    }
                  }}
                >
                  <div className="flex flex-col items-center shrink-0">
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        openAuthorProfile(parentTweet.authorId, {
                          name: parentTweet.authorName,
                          avatarUrl: parentTweet.authorAvatar,
                          username: parentTweet.authorUsername,
                        });
                      }}
                      className="w-10 h-10 rounded-full bg-zinc-900 border-0 flex items-center justify-center shrink-0 overflow-hidden font-bold text-white text-lg cursor-pointer hover:opacity-80 transition"
                    >
                      {parentTweet.authorAvatar ? (
                        <img src={parentTweet.authorAvatar} alt={parentTweet.authorName} className="w-full h-full object-cover" />
                      ) : (
                        <span>{parentTweet.authorName?.[0] || '؟'}</span>
                      )}
                    </div>
                    <div className="w-[2px] flex-1 bg-[#333639] mt-1.5 min-h-[20px] rounded-full" />
                  </div>

                  <div className="flex-1 min-w-0 pb-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            openAuthorProfile(parentTweet.authorId, {
                              name: parentTweet.authorName,
                              avatarUrl: parentTweet.authorAvatar,
                              username: parentTweet.authorUsername,
                            });
                          }}
                          className="font-bold text-white text-[12.5px] hover:underline cursor-pointer truncate shrink max-w-[130px] sm:max-w-[150px]"
                        >
                          {parentTweet.authorName}
                        </span>
                        {parentTweet.authorBadge && parentTweet.authorBadge !== "none" && (
                          <svg
                            className="w-[14.5px] h-[14.5px] flex-shrink-0"
                            viewBox="0 0 24 24"
                            fill="currentColor"
                            style={{ color: parentTweet.authorBadge === "blue" ? "#1D9BF0" : parentTweet.authorBadge === "gold" ? "#E5B800" : "#71767B" }}
                          >
                            <path d="M22.5 12.5c0-1.58-.875-2.95-2.148-3.6.154-.435.238-.905.238-1.4 0-2.21-1.71-3.998-3.918-3.998-.47 0-.92.084-1.336.25C14.818 2.415 13.51 1.5 12 1.5s-2.816.917-3.337 2.25c-.416-.165-.866-.25-1.336-.25-2.21 0-3.918 1.79-3.918 4 0 .495.084.965.238 1.4-1.273.65-2.148 2.02-2.148 3.6 0 1.46.755 2.73 1.882 3.475-.038.2-.058.406-.058.617 0 2.21 1.71 4 3.918 4 .47 0 .92-.085 1.336-.25.52 1.335 1.828 2.25 3.337 2.25s2.816-.917 3.337-2.25c.416.165.866.25 1.336.25 2.21 0 3.918-1.79 3.918-4 0-.21-.02-.417-.058-.617C21.745 15.23 22.5 13.96 22.5 12.5z" />
                            <path fill="#000000" d="M10.825 16.583l-3.66-3.66a.75.75 0 111.06-1.061l2.6 2.6 5.405-5.405a.75.75 0 111.06 1.061l-5.935 5.935a.75.75 0 01-1.06 0z" />
                          </svg>
                        )}
                        <span className="text-[#71767B] text-[11.5px] truncate shrink max-w-[80px] sm:max-w-[100px]" dir="ltr">
                          @{parentTweet.authorUsername}
                        </span>
                        <span className="text-[#7A828A] text-[12.5px] mx-0.5">·</span>
                        <span className="text-[#71767B] text-[10.5px] whitespace-nowrap shrink-0">
                          {formatTimeAgo(parentTweet.createdAt).relative}
                        </span>
                      </div>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveMenuPost(parentTweet);
                        }}
                        className="text-[#7A828A] hover:text-[#E5B800] p-0.5 rounded-full hover:bg-[#C4141D]/10 transition shrink-0"
                        title="المزيد"
                      >
                        <MoreHorizontal size={14} className="rotate-90 text-[#7A828A] hover:text-[#E5B800] transition" />
                      </button>
                    </div>

                    <p className="mt-0.5 text-[13.5px] leading-[19.5px] text-[#E7E9EA] whitespace-pre-wrap break-words font-normal select-text">
                      <HashtagText text={parentTweet.text} />
                    </p>

                    {parentTweet.video_url && (
                      <div className="mt-3">
                        <XVideoPlayer
                          src={parentTweet.video_url}
                          tweet={parentTweet}
                          authorName={parentTweet.authorName}
                          authorUsername={parentTweet.authorUsername}
                          authorAvatar={parentTweet.authorAvatar}
                          currentUserAvatar={myAvatar}
                          onReply={() => {
                            setReplyToPost(parentTweet);
                            setIsPostModalOpen(true);
                          }}
                          onLike={() => handleToggleLike(parentTweet.id)}
                          onViewEngagements={() => { window.location.href = `/post/${(parentTweet.id || '').replace('repost-', '')}/engagements`; }}
                          onRepost={() => setRepostMenu(parentTweet)}
                          onShare={() => setShareMenuPost(parentTweet)}
                          onBookmark={() => handleBookmarkPost(parentTweet)}
                        />
                      </div>
                    )}

                    {parentTweet.image && !parentTweet.video_url && (
                      <div className="mt-3 rounded-2xl overflow-hidden border-0 max-h-96">
                        <img
                          src={parentTweet.image}
                          alt="الصورة"
                          className="w-full h-full object-cover cursor-pointer"
                          onClick={(e) => {
                            e.stopPropagation();
                            setViewingImagePost(parentTweet);
                          }}
                        />
                      </div>
                    )}

                    <XActionBar
                      isBusinessPost={true}
                      onRate={() => setIsRateModalOpen(true)}
                      tweet={parentTweet}
                      onReply={() => {
                        setReplyToPost(parentTweet);
                        setIsPostModalOpen(true);
                      }}
                      onRepost={(p) => setRepostMenu(p)}
                      onLike={() => handleToggleLike(parentTweet.id)}
                      onBookmark={() => handleBookmarkPost(parentTweet)}
                      onShare={(t) => setShareMenuPost(t)}
                    />
                  </div>
                </div>
              )}

              <div className={`flex gap-3 ${parentTweet ? 'pt-1' : ''}`}>
                <div className="w-10 h-10 rounded-full bg-zinc-900 border-0 flex items-center justify-center shrink-0 overflow-hidden font-bold text-white text-lg truncate shrink max-w-[130px] sm:max-w-[150px]">
                  <div onClick={(e) => { e.stopPropagation(); openAuthorProfile(post.authorId, { name: post.authorName || name, avatarUrl: post.authorAvatar, username: post.authorUsername }); }} className="w-full h-full cursor-pointer hover:opacity-80 transition">
                  {post.authorAvatar ? (
                    <img src={post.authorAvatar} alt={post.authorName || name} className="w-full h-full object-cover" />
                  ) : (
                    <span>{post.authorName?.[0] || name?.[0] || '؟'}</span>
                  )}
                  </div>
                  </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span onClick={(e) => { e.stopPropagation(); openAuthorProfile(post.authorId, { name: post.authorName || name, avatarUrl: post.authorAvatar, username: post.authorUsername }); }} className="font-bold text-[#E7E9EA] text-[13.5px] hover:underline cursor-pointer truncate shrink max-w-[150px] sm:max-w-[200px]">{post.authorName || name}</span>
                      {post.authorBadge && post.authorBadge !== "none" && (
                        <svg className="w-[14.5px] h-[14.5px] flex-shrink-0" viewBox="0 0 24 24" fill="currentColor"
                          style={{color: post.authorBadge === "blue" ? "#1D9BF0" : post.authorBadge === "gold" ? "#E5B800" : "#71767B"}}>
                          <path d="M22.5 12.5c0-1.58-.875-2.95-2.148-3.6.154-.435.238-.905.238-1.4 0-2.21-1.71-3.998-3.918-3.998-.47 0-.92.084-1.336.25C14.818 2.415 13.51 1.5 12 1.5s-2.816.917-3.337 2.25c-.416-.165-.866-.25-1.336-.25-2.21 0-3.918 1.79-3.918 4 0 .495.084.965.238 1.4-1.273.65-2.148 2.02-2.148 3.6 0 1.46.755 2.73 1.882 3.475-.038.2-.058.406-.058.617 0 2.21 1.71 4 3.918 4 .47 0 .92-.085 1.336-.25.52 1.335 1.828 2.25 3.337 2.25s2.816-.917 3.337-2.25c.416.165.866.25 1.336.25 2.21 0 3.918-1.79 3.918-4 0-.21-.02-.417-.058-.617C21.745 15.23 22.5 13.96 22.5 12.5z"/>
                          <path fill="#000000" d="M10.825 16.583l-3.66-3.66a.75.75 0 111.06-1.061l2.6 2.6 5.405-5.405a.75.75 0 111.06 1.061l-5.935 5.935a.75.75 0 01-1.06 0z"/>
                        </svg>
                      )}
                      <span className="text-[#7A828A] text-[12.5px] truncate min-w-0 shrink" dir="ltr">@{post.authorUsername || username}</span>
                      <span className="text-[#7A828A] text-[12.5px] mx-0.5">·</span>
                      <span className="text-[#7A828A] text-[12.5px] hover:underline cursor-pointer whitespace-nowrap shrink-0 whitespace-nowrap"  title={post.createdAtDisplay || post.createdAt}>
{formatTimeAgo(post.createdAt).relative}
                      </span>
                    </div>
                    
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveMenuPost(post);
                      }}
                      className="text-[#7A828A] hover:text-[#E5B800] p-0.5 rounded-full hover:bg-[#C4141D]/10 transition shrink-0"
                      title="المزيد"
                    >
                      <MoreHorizontal size={14} className="rotate-90 text-[#7A828A] hover:text-[#E5B800] transition" />
                    </button>
                  </div>

                  {/* اقتباس — نص + بطاقة */}
                  {post.isRepost && post.quote_text ? (
                    <div className="mt-2">
                      <p className="mt-0.5 text-[13.5px] leading-[19.5px] text-[#E7E9EA] whitespace-pre-wrap break-words font-normal select-text">
                        <HashtagText text={post.quote_text} />
                      </p>
                      {(post.original || post.quote_text) && (
                        <>
                                                  {!post.original && (
                            <p className="text-[#71767B] text-xs py-2 text-center">التغريدة الأصلية غير متاحة</p>
                          )}
                          {post.original && (
                              <div 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigate(`/tweet/${post.original.id}`);
                                }}
                                className="mt-2.5 rounded-[12px] border border-white/[0.08]  transition cursor-pointer p-2.5 select-none overflow-hidden"
                              >
                                {/* رأس الاقتباس: أفاتار 20px + اسم + معرف + نقطة ووقت في سطر واحد */}
                                <div className="flex items-center flex-nowrap min-w-0 w-full  gap-1.5 text-xs mb-1.5 overflow-hidden" dir="rtl">
                                  <div className="w-[18px] h-[18px] rounded-full bg-zinc-800 overflow-hidden flex-shrink-0">
                                    {post.original.authorAvatar ? (
                                      <img src={post.original.authorAvatar} alt="" className="w-full h-full object-cover" />
                                    ) : (
                                      <span className="text-white text-[10px] font-bold flex items-center justify-center w-full h-full">{post.original.authorName?.[0]}</span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1 shrink min-w-0 max-w-[130px] sm:max-w-[160px]">
                                    <span className="font-bold text-[#E7E9EA] truncate text-[13px]">{post.original.authorName}</span>
                                    {((post.original as any).badgeType || (post.original as any).authorBadge || (post.original as any).verification_type) && ((post.original as any).badgeType || (post.original as any).authorBadge || (post.original as any).verification_type) !== 'none' && (
                                      <VerifiedBadge type={((post.original as any).badgeType || (post.original as any).authorBadge || (post.original as any).verification_type) as any} size={14} />
                                    )}
                                  </div>
                                  <span className="text-[#7A828A] truncate text-[12px] truncate shrink max-w-[80px] sm:max-w-[100px]" dir="ltr">@{post.original.authorUsername}</span>
                                  {post.original.createdAt && (
                                    <>
                                      <span className="text-[#71767B] text-[11px] shrink-0">·</span>
                                      <span className="text-[#71767B] text-[12px] shrink-0">{post.original.createdAt}</span>
                                    </>
                                  )}
                                </div>

                                {/* نص التغريدة المقتبسة المتماسك */}
                                <p className={`text-[13px] text-[#E7E9EA] leading-[1.38] whitespace-pre-wrap line-clamp-4`}>
                                  <HashtagText text={post.original.text} expandable={false} />
                                </p>

                                {/* صورة المقتبس إن وجدت */}
                                {post.original.image && (
                                  <div className="mt-2.5 rounded-[10px] overflow-hidden max-h-60 bg-black">
                                    <img src={post.original.image} alt="" className="w-full h-full object-cover cursor-pointer" onClick={(e) => { e.stopPropagation(); setViewingImagePost(post.original); }} />
                                  </div>
                                )}
                              </div>
                            )}
                          </>
                        )}
                    </div>
                  ) : (
                    <p className="mt-0.5 text-[13.5px] leading-[19.5px] text-[#E7E9EA] whitespace-pre-wrap break-words font-normal select-text">
                      <HashtagText text={post.text} />
                    </p>
                  )}

                  {/* فيديو المنشور */}
                  {(!post.isRepost || !post.quote_text) && (post.video_url || post.video) && (
                    <div className="mt-3">
                      <XVideoPlayer 
                      src={post.video_url || post.video} 
                      tweet={post} 
                      authorName={post.original?.authorName || name} 
                      authorUsername={post.original?.authorUsername || username} 
                      authorAvatar={post.original?.authorAvatar || avatarUrl} 
                      currentUserAvatar={myAvatar}
                      onReply={() => {
                        setReplyToPost(post);
                        setIsPostModalOpen(true);
                      }}
                      onLike={() => handleToggleLike(post.id)}
                  onViewEngagements={() => { window.location.href = `/post/${(viewingDetailPost?.id || '').replace('repost-', '')}/engagements`; }}
                      onRepost={() => setRepostMenu(post)}
                      onShare={() => setShareMenuPost(post)}
                      onBookmark={() => handleBookmarkPost(post)}
                    />
                    </div>
                  )}

                  {(!post.isRepost || !post.quote_text) && post.image && !post.video_url && !post.video && (
                    <div className="mt-3 rounded-2xl overflow-hidden border-0 max-h-96">
                      <img src={post.image} alt="الصورة" className="w-full h-full object-cover cursor-pointer" onClick={(e) => { e.stopPropagation(); setViewingImagePost(post); }} />
                    </div>
                  )}

                                                                <XActionBar
                      isBusinessPost={true}
                      onRate={() => setIsRateModalOpen(true)}
                    tweet={post}
                    onReply={() => {
                      setReplyToPost(post);
                      setIsPostModalOpen(true);
                    }}
                    onRepost={(p) => setRepostMenu(p)}
                    onLike={() => handleToggleLike(post.id)}
                    onBookmark={() => handleBookmarkPost(post)}
                    onShare={(t) => setShareMenuPost(t)}
                    
                  />
                </div>
              </div>
            </article>
            );
          })
        )}
      </div>

      

      {/* شريط التنقل السفلي مع جرس التنبيهات */}
      

      {/* مودال تعديل صفحة المنشأة (مطابق لتصميم المستخدم بنكهة X) */}
      {isEditModalOpen && (
        <div
          className="yr-x-edit-modal fixed inset-0 z-[100] bg-white flex flex-col overflow-y-auto"
          dir="rtl"
          onClick={() => { if (openTimePicker) setOpenTimePicker(null); }}
        >
          {/* هيدر X العلوي: إلغاء | تعديل الصفحة | تمّ */}
          <div className="sticky top-0 z-50 bg-white/95 backdrop-blur-md flex items-center justify-between px-4 h-12 border-b border-[#E5E7EB] shrink-0">
            <button
              type="button"
              onClick={() => setIsEditModalOpen(false)}
              className="text-[#171717] text-[13.5px] font-normal hover:opacity-75 transition cursor-pointer min-w-[44px] text-right"
            >
              إلغاء
            </button>
            <h2 className="text-[#E01923] font-bold text-[14.5px] truncate">تعديل الصفحة</h2>
            <button
              type="button"
              onClick={(e) => { e.preventDefault(); handleSaveProfile(e); }}
              disabled={savingProfile}
              className="text-[#E01923] font-bold text-[13.5px] hover:opacity-75 transition disabled:opacity-50 cursor-pointer min-w-[44px] text-left"
            >
              {savingProfile ? '...' : 'تمّ'}
            </button>
          </div>

          <div className="flex-1 bg-white pb-20">
            {/* الغلاف مع أيقونة X (كاميرا +) */}
            <div className="relative w-full aspect-[3/1] max-h-[200px] bg-white border-b border-[#E5E7EB]">
              {coverUrl && <img src={coverUrl} alt="غلاف" className="w-full h-full object-cover opacity-85" />}
              <label
                className="absolute inset-0 flex items-center justify-center bg-black/20 hover:bg-black/30 cursor-pointer transition overflow-hidden"
                title="تغيير صورة الغلاف"
              >
                <div className="w-11 h-11 rounded-full bg-black/40 flex items-center justify-center text-white">
                  <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3" />
                    <circle cx="12" cy="13" r="3.2" />
                    <path d="M19 2v4M17 4h4" />
                  </svg>
                </div>
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => handlePhotoUpload(e, 'cover')}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </label>
            </div>

            {/* الشعار مع أيقونة X (كاميرا +) */}
            <div className="px-4">
              <div className="relative w-20 h-20 sm:w-24 sm:h-24 -mt-10 sm:-mt-12 rounded-full border-[3.5px] border-white bg-white overflow-hidden">
                {avatarUrl ? (
                  <img src={avatarUrl} alt="صورة" className="w-full h-full object-cover opacity-80" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-white text-2xl font-bold bg-[#182338]">
                    {name ? name[0] : '؟'}
                  </div>
                )}
                <label
                  className="absolute inset-0 bg-black/30 hover:bg-black/40 flex items-center justify-center text-white transition cursor-pointer overflow-hidden"
                  title="تغيير الصورة"
                >
                  <svg viewBox="0 0 24 24" className="w-6 h-6 drop-shadow" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3" />
                    <circle cx="12" cy="13" r="3.2" />
                    <path d="M19 2v4M17 4h4" />
                  </svg>
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => handlePhotoUpload(e, 'avatar')}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </label>
              </div>
            </div>

            {/* قائمة الحقول على خلفية سوداء صافية بمحاذاة موحدة من اليمين */}
            <div className="mt-4 border-t border-[#E5E7EB] bg-white">
              {/* الاسم */}
              <div className="flex items-center gap-3 px-4 py-2.5 border-b border-[#E5E7EB]">
                <label className="w-[96px] shrink-0 text-[12.5px] font-bold text-[#171717]">الاسم</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
                  maxLength={50}
                  className="flex-1 min-w-0 bg-transparent text-[#E01923] text-[12px] font-medium outline-none placeholder-[#6B7280]"
                  placeholder="أضف اسم المنشأة"
                  required
                />
                <span className="text-[9.5px] text-[#6B7280] tabular-nums shrink-0">{editName.length}/50</span>
              </div>

              {/* النبذة */}
              <div className="flex items-start gap-3 px-4 py-2.5 border-b border-[#E5E7EB]">
                <label className="w-[96px] shrink-0 text-[12.5px] font-bold text-[#171717] pt-0.5">النبذة</label>
                <div className="flex-1 min-w-0">
                  <textarea
                    value={editBio}
                    onChange={(e) => setEditBio(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
                    maxLength={160}
                    rows={2}
                    className="w-full bg-transparent text-[#E01923] text-[12px] font-medium leading-snug outline-none resize-none placeholder-[#6B7280]"
                    placeholder="أضف نبذة تعريفية عن نشاطك..."
                  />
                  <div className="text-left text-[9.5px] text-[#6B7280] tabular-nums">{editBio.length}/160</div>
                </div>
              </div>

              {/* الموقع الجغرافي */}
              <div className="flex items-center gap-3 px-4 py-2.5 border-b border-[#E5E7EB]">
                <label className="w-[96px] shrink-0 text-[12.5px] font-bold text-[#171717]">الموقع</label>
                <input
                  type="text"
                  value={editLocation}
                  onChange={(e) => setEditLocation(e.target.value)}
                  className="flex-1 min-w-0 bg-transparent text-[#E01923] text-[12px] font-medium outline-none placeholder-[#6B7280]"
                  placeholder="أضف المدينة أو العنوان"
                />
              </div>

              {/* المعرّف (رمادي باهت وملاصق لخط البداية تماماً) */}
              <label className="flex items-center gap-3 px-4 py-2.5 border-b border-[#E5E7EB] cursor-text">
                <span className="w-[96px] shrink-0 text-[12.5px] font-bold text-[#171717]">المعرّف</span>
                <span className="flex-1 min-w-0 flex items-center justify-start">
                  <span className="inline-flex items-center max-w-full text-[#6B7280]" dir="ltr">
                    <span className="text-[11.5px] text-[#6B7280] select-none">@</span>
                    <input
                      type="text"
                      value={editUsername}
                      onChange={(e) => setEditUsername(e.target.value)}
                      style={{ width: `${editUsername ? Math.max(editUsername.length, 1) + 0.4 : 8}ch` }}
                      className="yr-muted-username bg-transparent text-[#6B7280] text-[12px] outline-none placeholder-[#6B7280] max-w-full"
                      placeholder="username"
                    />
                  </span>
                </span>
              </label>

              {/* رقم الهاتف (+967 ثابت في اليسار مثل العداد وبدايته على نفس الخط) */}
              <div className="flex items-center gap-3 px-4 py-2.5 border-b border-[#E5E7EB]">
                <label className="w-[96px] shrink-0 text-[12.5px] font-bold text-[#171717]">رقم الهاتف</label>
                <input
                  type="tel"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
                  className="flex-1 min-w-0 bg-transparent text-[#E01923] text-[12px] text-right font-mono outline-none placeholder-[#6B7280] placeholder:font-sans caret-[#E01923]"
                  placeholder="أضف رقم الهاتف"
                  dir="ltr"
                />
                <span className="text-[9.5px] text-[#6B7280] font-mono tabular-nums shrink-0" dir="ltr">+967</span>
              </div>

              {/* رقم الواتساب (+967 ثابت في اليسار مثل العداد وبدايته على نفس الخط) */}
              <div className="flex items-center gap-3 px-4 py-2.5 border-b border-[#E5E7EB]">
                <label className="w-[96px] shrink-0 text-[12.5px] font-bold text-[#171717]">رقم الواتساب</label>
                <input
                  type="tel"
                  value={editWhatsapp}
                  onChange={(e) => setEditWhatsapp(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
                  className="flex-1 min-w-0 bg-transparent text-[#E01923] text-[12px] text-right font-mono outline-none placeholder-[#6B7280] placeholder:font-sans caret-[#E01923]"
                  placeholder="أضف رقم الواتساب"
                  dir="ltr"
                />
                <span className="text-[9.5px] text-[#6B7280] font-mono tabular-nums shrink-0" dir="ltr">+967</span>
              </div>

              {/* البريد الإلكتروني */}
              <div className="flex items-center gap-3 px-4 py-2.5 border-b border-[#E5E7EB]">
                <label className="w-[96px] shrink-0 text-[12.5px] font-bold text-[#171717]">البريد الإلكتروني</label>
                <input
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
                  className="flex-1 min-w-0 bg-transparent text-[#E01923] text-[12px] text-right outline-none placeholder-[#6B7280] caret-[#E01923]"
                  placeholder="أضف البريد الإلكتروني"
                  dir="ltr"
                />
                <span className="text-[9.5px] text-[#6B7280] font-mono shrink-0" dir="ltr">@gmail</span>
              </div>

              {/* الموقع الإلكتروني */}
              <div className="flex items-center gap-3 px-4 py-2.5 border-b border-[#E5E7EB]">
                <label className="w-[96px] shrink-0 text-[12.5px] font-bold text-[#171717]">الموقع الإلكتروني</label>
                <input
                  type="url"
                  value={editWebsite}
                  onChange={(e) => setEditWebsite(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
                  className="flex-1 min-w-0 bg-transparent text-[#E01923] text-[12px] text-right outline-none placeholder-[#6B7280] caret-[#E01923]"
                  placeholder="أضف موقعك الإلكتروني"
                  dir="ltr"
                />
                <span className="text-[9.5px] text-[#6B7280] font-mono shrink-0" dir="ltr">http://</span>
              </div>

              {/* الفروع: + أضف فرع على أقصى اليسار */}
              <div className="bg-white border-b border-[#E5E7EB]">
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[0.04]">
                  <span className="text-[12.5px] font-bold text-[#171717]">الموقع على الخريطة والفروع</span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingBranch(true);
                      setExpandedBranchIdx(null);
                      setDraftBranchName('');
                      setDraftBranchMapUrl('');
                    }}
                    className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#6B7280] hover:text-[#6B7280] transition cursor-pointer shrink-0"
                  >
                    <Plus size={12} className="text-[#6B7280]" />
                    <span>أضف فرع</span>
                  </button>
                </div>

                {/* سطر إضافة فرع جديد */}
                {isAddingBranch && (
                  <div className="flex items-center gap-2 px-4 py-2.5 border-b border-[#E5E7EB] bg-white">
                    <input
                      type="text"
                      value={draftBranchName}
                      onChange={(e) => setDraftBranchName(e.target.value)}
                      placeholder="اسم الفرع"
                      autoFocus
                      className="w-[38%] bg-transparent text-[#E01923] text-[12px] py-1 outline-none placeholder-[#6B7280] caret-[#E01923] border-b border-[#E5E7EB] focus:border-white/50"
                    />
                    <input
                      type="url"
                      value={draftBranchMapUrl}
                      onChange={(e) => setDraftBranchMapUrl(e.target.value)}
                      placeholder="رابط الفرع على الخريطة"
                      dir="ltr"
                      className="flex-1 min-w-0 bg-transparent text-[#E01923] text-[11.5px] text-right py-1 outline-none placeholder-[#6B7280] caret-[#E01923] border-b border-[#E5E7EB] focus:border-white/50"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const nm = draftBranchName.trim();
                        const mp = draftBranchMapUrl.trim();
                        if (!nm && !mp) {
                          setIsAddingBranch(false);
                          return;
                        }
                        setEditBranches((prev) => [...prev, { name: nm || `فرع ${prev.length + 1}`, map_url: mp }]);
                        setDraftBranchName('');
                        setDraftBranchMapUrl('');
                        setIsAddingBranch(false);
                      }}
                      className="w-6 h-6 rounded-full border border-white/25 text-white hover:bg-white hover:text-black flex items-center justify-center transition shrink-0 cursor-pointer"
                      title="حفظ وتغليف الفرع"
                    >
                      <Check size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddingBranch(false);
                        setDraftBranchName('');
                        setDraftBranchMapUrl('');
                      }}
                      className="w-6 h-6 rounded-full text-[#6B7280] hover:text-white flex items-center justify-center transition shrink-0 cursor-pointer"
                      title="إلغاء"
                    >
                      <X size={12} />
                    </button>
                  </div>
                )}

                {/* الفروع المغلفة: متراصة بدون فراغات والسهم ملاصق للاسم */}
                {editBranches.length > 0 && (
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-2.5 bg-white">
                    {editBranches.map((br, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setExpandedBranchIdx(expandedBranchIdx === idx ? null : idx)}
                        className="inline-flex items-center gap-1 text-right py-0.5 hover:opacity-80 transition cursor-pointer"
                      >
                        <span className="text-[12px] font-medium text-[#E01923]">
                          {br.name || `فرع ${idx + 1}`}
                        </span>
                        <ChevronDown
                          size={12}
                          className={`text-[#6B7280] shrink-0 transition-transform ${expandedBranchIdx === idx ? 'rotate-180 text-white' : ''}`}
                        />
                      </button>
                    ))}
                  </div>
                )}

                {/* نافذة تحرير الفرع المختار عند فتح علامة ⌄ */}
                {expandedBranchIdx !== null && editBranches[expandedBranchIdx] && (
                  <div className="flex items-center gap-2 px-4 py-2.5 border-t border-[#E5E7EB] bg-white">
                    <input
                      type="text"
                      value={editBranches[expandedBranchIdx].name}
                      onChange={(e) => setEditBranches((prev) => prev.map((x, i) => i === expandedBranchIdx ? { ...x, name: e.target.value } : x))}
                      placeholder="اسم الفرع"
                      className="w-[38%] bg-transparent text-[#E01923] text-[12px] py-1 outline-none placeholder-[#6B7280] caret-[#E01923] border-b border-[#E5E7EB] focus:border-white/50"
                    />
                    <input
                      type="url"
                      value={editBranches[expandedBranchIdx].map_url || ''}
                      onChange={(e) => setEditBranches((prev) => prev.map((x, i) => i === expandedBranchIdx ? { ...x, map_url: e.target.value } : x))}
                      placeholder="رابط الفرع على الخريطة"
                      dir="ltr"
                      className="flex-1 min-w-0 bg-transparent text-[#E01923] text-[11.5px] text-right py-1 outline-none placeholder-[#6B7280] caret-[#E01923] border-b border-[#E5E7EB] focus:border-white/50"
                    />
                    <button
                      type="button"
                      onClick={() => setExpandedBranchIdx(null)}
                      className="w-6 h-6 rounded-full border border-white/25 text-white hover:bg-white hover:text-black flex items-center justify-center transition shrink-0 cursor-pointer"
                      title="تغليف الفرع"
                    >
                      <Check size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditBranches((prev) => prev.filter((_, i) => i !== expandedBranchIdx));
                        setExpandedBranchIdx(null);
                      }}
                      className="w-6 h-6 rounded-full text-[#6B7280] hover:text-rose-400 flex items-center justify-center transition shrink-0 cursor-pointer"
                      title="حذف الفرع"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                )}
              </div>

              {/* ساعات العمل: زر تعميم في رأس الساعات + قوائم أوقات سوداء مخصصة بالكامل */}
              <div className="bg-white border-b border-[#E5E7EB]">
                <div className="flex items-center gap-3 px-4 py-2.5 border-b border-[#F3F4F6]">
                  <span className="w-[96px] shrink-0 text-[12.5px] font-bold text-[#171717]">ساعات العمل</span>
                  <div className="flex items-center gap-3 text-[11.5px] flex-1 min-w-0">
                    {[
                      { id: 'custom' as const, label: 'تحديد الأيام' },
                      { id: '24h' as const, label: '24 ساعة' },
                      { id: 'none' as const, label: 'بدون' },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setEditSchedule({ ...editSchedule, mode: m.id })}
                        className={`pb-0.5 transition cursor-pointer whitespace-nowrap ${
                          editSchedule.mode === m.id
                            ? 'text-[#E01923] font-bold border-b border-white'
                            : 'text-[#6B7280] hover:text-white/80'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                    {editSchedule.mode === 'custom' && (
                      <button
                        type="button"
                        onClick={() => {
                          const firstKey = DAYS_AR[0].key;
                          const base = editSchedule.days[firstKey];
                          const nextDays = { ...editSchedule.days };
                          DAYS_AR.forEach((x) => {
                            if (nextDays[x.key].open) {
                              nextDays[x.key] = { ...nextDays[x.key], from: base.from, to: base.to };
                            }
                          });
                          setEditSchedule({ ...editSchedule, days: nextDays });
                          yrToast.success('تم تعميم ساعات السبت على كل الأيام المفتوحة');
                        }}
                        className="mr-auto text-[10.5px] text-[#6B7280] hover:text-[#E01923] border border-[#E5E7EB] rounded-full px-2 py-0.5 transition shrink-0 cursor-pointer"
                        title="تعميم ساعات السبت على بقية الأيام المفتوحة"
                      >
                        تعميم
                      </button>
                    )}
                  </div>
                </div>

                {editSchedule.mode === 'custom' && (
                  <div className="bg-white">
                    {DAYS_AR.map((d) => {
                      const dayVal = editSchedule.days[d.key];
                      const fromOptions = TIME_SLOTS_30.includes(dayVal.from) ? TIME_SLOTS_30 : [dayVal.from, ...TIME_SLOTS_30];
                      const toOptions = TIME_SLOTS_30.includes(dayVal.to) ? TIME_SLOTS_30 : [dayVal.to, ...TIME_SLOTS_30];
                      const isFromOpen = openTimePicker?.dayKey === d.key && openTimePicker?.field === 'from';
                      const isToOpen = openTimePicker?.dayKey === d.key && openTimePicker?.field === 'to';

                      return (
                        <div key={d.key} className="flex items-center gap-2 px-4 py-2 border-b border-[#F3F4F6] last:border-b-0 text-[12px] bg-white">
                          <label className="w-[82px] shrink-0 flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={dayVal.open}
                              onChange={(e) => setEditSchedule({ ...editSchedule, days: { ...editSchedule.days, [d.key]: { ...dayVal, open: e.target.checked } } })}
                              className="accent-white w-3.5 h-3.5"
                            />
                            <span className={dayVal.open ? 'text-[#E01923] font-bold text-[12px]' : 'text-[#6B7280] text-[12px]'}>{d.label}</span>
                          </label>

                          {dayVal.open ? (
                            <div className="flex items-center justify-between flex-1 min-w-0 pr-6 sm:pr-10">
                              {/* من */}
                              <div className="relative inline-flex items-center gap-1">
                                <span className="text-[10.5px] text-[#6B7280]">من</span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenTimePicker(isFromOpen ? null : { dayKey: d.key, field: 'from' });
                                  }}
                                  className="inline-flex items-center justify-between gap-1 min-w-[68px] bg-white text-[#E01923] text-[11px] font-medium border border-[#E5E7EB] hover:border-white/35 rounded-full px-2.5 py-0.5 cursor-pointer transition"
                                >
                                  <span>{formatSlotLabelAr(dayVal.from)}</span>
                                  <ChevronDown size={10} className="text-[#6B7280]" />
                                </button>
                                {isFromOpen && (
                                  <div
                                    onClick={(e) => e.stopPropagation()}
                                    className="absolute top-full right-0 mt-1 z-[160] w-28 max-h-48 overflow-y-auto bg-white border border-[#E5E7EB] rounded-xl shadow-2xl py-1"
                                  >
                                    {fromOptions.map((t) => (
                                      <button
                                        key={t}
                                        type="button"
                                        onClick={() => {
                                          setEditSchedule({ ...editSchedule, days: { ...editSchedule.days, [d.key]: { ...dayVal, from: t } } });
                                          setOpenTimePicker(null);
                                        }}
                                        className={`w-full text-right px-2.5 py-1.5 text-[11px] transition cursor-pointer ${
                                          dayVal.from === t
                                            ? 'bg-[#FFF1F2] text-[#E01923] font-bold'
                                            : 'text-white hover:bg-white/5'
                                        }`}
                                      >
                                        {formatSlotLabelAr(t)}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>

                              {/* إلى */}
                              <div className="relative inline-flex items-center gap-1">
                                <span className="text-[10.5px] text-[#6B7280]">إلى</span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenTimePicker(isToOpen ? null : { dayKey: d.key, field: 'to' });
                                  }}
                                  className="inline-flex items-center justify-between gap-1 min-w-[68px] bg-white text-[#E01923] text-[11px] font-medium border border-[#E5E7EB] hover:border-white/35 rounded-full px-2.5 py-0.5 cursor-pointer transition"
                                >
                                  <span>{formatSlotLabelAr(dayVal.to)}</span>
                                  <ChevronDown size={10} className="text-[#6B7280]" />
                                </button>
                                {isToOpen && (
                                  <div
                                    onClick={(e) => e.stopPropagation()}
                                    className="absolute top-full right-0 mt-1 z-[160] w-28 max-h-48 overflow-y-auto bg-white border border-[#E5E7EB] rounded-xl shadow-2xl py-1"
                                  >
                                    {toOptions.map((t) => (
                                      <button
                                        key={t}
                                        type="button"
                                        onClick={() => {
                                          setEditSchedule({ ...editSchedule, days: { ...editSchedule.days, [d.key]: { ...dayVal, to: t } } });
                                          setOpenTimePicker(null);
                                        }}
                                        className={`w-full text-right px-2.5 py-1.5 text-[11px] transition cursor-pointer ${
                                          dayVal.to === t
                                            ? 'bg-[#FFF1F2] text-[#E01923] font-bold'
                                            : 'text-white hover:bg-white/5'
                                        }`}
                                      >
                                        {formatSlotLabelAr(t)}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          ) : (
                            <span className="text-rose-500 font-bold text-[11.5px]">عطلة</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* مودال منشور جديد (تصميم منصة X المتوافق مع الكيبورد) */}
      
      {infoModalKind && businessPage && (
        <div className="fixed inset-0 z-[120] bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4" dir="rtl" onClick={() => setInfoModalKind(null)}>
          <div className="w-full sm:max-w-md bg-[#FFFFFF] text-[#171717] border-t sm:border border-[#E5E7EB] shadow-2xl rounded-t-3xl sm:rounded-3xl p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="w-10 h-1 bg-[#D1D5DB] rounded-full mx-auto -mt-1 sm:hidden" />
            {infoModalKind === 'branches' ? (
              <>
                <div className="flex items-center justify-between pb-2.5 border-b border-[#E5E7EB]">
                  <h3 className="text-[#171717] text-sm font-bold flex items-center gap-2"><MapPin size={16} className="text-red-500" /><span>الموقع والفروع</span></h3>
                  <button type="button" onClick={() => setInfoModalKind(null)} className="text-[#6B7280] hover:text-[#171717]"><X size={16} /></button>
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-3 py-1 text-[12px]">
                  {getMergedBranches().map((br, i) => {
                    const hasUrl = Boolean(br.map_url && br.map_url.trim());
                    const href = hasUrl ? (br.map_url.startsWith('http') ? br.map_url : `https://${br.map_url}`) : '';
                    return hasUrl ? (
                      <a
                        key={i}
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-1.5 py-1 text-[#171717] hover:text-[#E01923] transition min-w-0"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <MapPin size={14} className="text-red-500 shrink-0" />
                          <span className="font-bold truncate">{br.name || `فرع ${i + 1}`}</span>
                        </div>
                        <span className="text-[10px] font-medium text-[#E01923] inline-flex items-center gap-0.5 shrink-0">
                          <span>الخريطة</span>
                          <ExternalLink size={10} />
                        </span>
                      </a>
                    ) : (
                      <div key={i} className="flex items-center gap-1.5 py-1 text-[#171717] min-w-0">
                        <MapPin size={14} className="text-red-500 shrink-0" />
                        <span className="font-bold truncate">{br.name}</span>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              (() => {
                const st = getLiveOpenStatus(businessPage.workingSchedule, businessPage.workingHours);
                const sched = businessPage.workingSchedule;
                return (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between pb-2.5 border-b border-[#E5E7EB]">
                      <div className="flex items-center gap-2">
                        <Clock size={16} className="text-[#E01923] shrink-0" />
                        <h3 className="text-[#171717] text-sm font-bold">الساعات</h3>
                        <span className="text-[#6B7280] text-xs">•</span>
                        <span className={`text-xs font-bold ${st.isOpen ? 'text-[#E01923]' : 'text-rose-500'}`}>{st.text}</span>
                      </div>
                      <button type="button" onClick={() => setInfoModalKind(null)} className="text-[#6B7280] hover:text-[#171717]"><X size={16} /></button>
                    </div>
                    <div className="space-y-2.5 py-1">
                      {sched?.mode === '24h' ? (
                        <div className="text-center text-sm font-bold text-[#E01923] py-2">مفتوح 24 ساعة طوال أيام الأسبوع</div>
                      ) : sched ? (
                        DAYS_AR.map((d) => {
                          const dv = sched.days[d.key];
                          return (
                            <div key={d.key} className="flex items-center justify-between gap-4 text-[13px] py-0.5">
                              <span className="text-[#171717] font-bold">{d.label}</span>
                              {dv?.open ? (
                                <span className="text-[#4B5563] tabular-nums">{formatTimeAr(dv.from)} - {formatTimeAr(dv.to)}</span>
                              ) : (
                                <span className="text-rose-500 font-bold">عطلة</span>
                              )}
                            </div>
                          );
                        })
                      ) : (
                        <div className="text-sm text-[#171717] leading-relaxed">{businessPage.workingHours}</div>
                      )}
                    </div>
                  </div>
                );
              })()
            )}
          </div>
        </div>
      )}

      {/* Custom Logout Modal */}
      {showLogoutConfirm && (
        <div className="fixed inset-0 z-[9999] bg-black/70 backdrop-blur-sm flex items-center flex-nowrap min-w-0 w-full  justify-center p-4" dir="rtl">
          <div className="bg-[#16181C] border border-[#2F3336] rounded-2xl w-full max-w-[280px] p-5 flex flex-col items-center text-center shadow-2xl">
            <h3 className="text-white text-[16px] font-bold mb-1">تسجيل الخروج</h3>
            <p className="text-[#7A828A] text-[12.5px] mb-5 leading-relaxed">هل أنت متأكد أنك تريد تسجيل الخروج من حسابك؟</p>
            <div className="flex gap-2 w-full">
              <button 
                onClick={confirmLogout}
                className="flex-1 bg-white text-black font-bold text-[13px] py-1.5 rounded-full hover:bg-gray-200 transition"
              >
                نعم
              </button>
              <button 
                onClick={() => setShowLogoutConfirm(false)}
                className="flex-1 bg-transparent border border-[#536471] text-white font-bold text-[13px] py-1.5 rounded-full hover:bg-white/10 transition"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
      
      {isPostModalOpen && (
        <div

 
          className="fixed inset-0 z-[150] bg-black text-white flex flex-col justify-between overflow-hidden" 
          dir="rtl"
          style={{ 
            height: modalHeight ? `${modalHeight}px` : '100dvh',
            maxHeight: modalHeight ? `${modalHeight}px` : '100dvh'
          }}
        >
          <input type="file" ref={postImageInputRef} className="hidden" accept="image/*,video/*" onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                if (file.type.startsWith('video/')) {
                  setNewPostFile(file);
                  setNewPostImage(URL.createObjectURL(file));
                } else {
                  const reader = new FileReader();
                  reader.onload = (ev) => { setNewPostImage(ev.target?.result as string); setNewPostFile(file); };
                  reader.readAsDataURL(file);
                }
              }
            }} />
          {/* كود صارم لإلغاء أي مستطيل أو إطار تركيز من المتصفح */}
          <style>{`
            .clean-tweet-textarea,
            .clean-tweet-textarea:focus,
            .clean-tweet-textarea:active,
            .clean-tweet-textarea:focus-visible {
              outline: none !important;
              border: none !important;
              box-shadow: none !important;
              -webkit-box-shadow: none !important;
              -webkit-tap-highlight-color: transparent !important;
            }
          `}</style>

          {/* الشريط العلوي */}
          <div className="flex items-center justify-between px-4 py-3 shrink-0 bg-black">
            <button
              type="button"
              onClick={() => setIsPostModalOpen(false)}
              className="text-white hover:text-zinc-300 p-1 rounded-full transition active:scale-95"
            >
              <X size={22} />
            </button>

            <div className="flex items-center gap-4">
              <span className="text-[#E5B800] text-sm font-bold cursor-pointer hover:underline hidden sm:inline">
                المسوّدات
              </span>

              <button
                onClick={handleCreatePost}
                disabled={isPostingModal || (!newPostText.trim() && !newPostFile && !newPostImage) || newPostText.length > 280}
                className="px-5 py-1.5 rounded-full bg-[#E5B800] hover:bg-[#C4141D] disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 text-black font-black text-sm transition shadow-md flex items-center gap-1.5"
              >
                {isPostingModal ? 'جاري النشر...' : 'نشر'}
              </button>
            </div>
          </div>

          {/* محتوى الكتابة: الأفاتار وبجانبه المؤشر الصغير المتحرك وباقي الصفحة سوداء بالكامل */}
          <div className="flex-1 min-h-0 px-4 pt-2 overflow-y-auto flex flex-col bg-black">
            {replyToPost && (
              <div className="text-[#71767B] text-sm mb-2 flex items-center gap-2" dir="rtl">
                <span>رداً على</span>
                <span className="text-[#71767B]">@{replyToPost.authorUsername || 'user'}</span>
                <button onClick={() => setReplyToPost(null)} className="text-rose-500 mr-auto hover:underline text-xs">إلغاء الرد</button>
              </div>
            )}
            <div className="flex items-start gap-3 flex-1">
              <div className="w-10 h-10 rounded-full bg-zinc-900 border border-zinc-800 overflow-hidden flex items-center justify-center font-bold shrink-0 mt-1">
                {avatarUrl ? (
                  <img src={avatarUrl} alt={name} className="w-full h-full object-cover" />
                ) : (
                  <span className="text-white text-sm">{name ? name[0] : '؟'}</span>
                )}
              </div>

              <div className="flex-1 min-w-0 flex flex-col">
                <div className="relative w-full">
                  <RichTextarea
                    autoFocus
                    value={newPostText}
                    onChange={handleComposeTextChange}
                    placeholder="ماذا يحدث؟"
                    onPaste={handlePasteUrl}
                  />
                {quoteOriginal && (
                  <div className="rounded-[12px] border border-white/[0.08] p-2.5 mb-4 mt-2 select-none overflow-hidden relative" dir="rtl">
                    <button onClick={() => setQuoteOriginal(null)} className="absolute top-2 left-2 z-10 bg-black/60 p-1 rounded-full text-white"><X size={14} /></button>
                    <div className="flex items-center gap-1.5 text-xs mb-1.5 overflow-hidden">
                       <img src={quoteOriginal.authorAvatar} className="w-[18px] h-[18px] rounded-full object-cover shrink-0" />
                       <span className="font-bold text-[#E7E9EA] truncate text-[13px]">{quoteOriginal.authorName}</span>
                       <span className="text-[#7A828A] truncate text-[12px] shrink max-w-[80px]" dir="ltr">@{quoteOriginal.authorUsername}</span>
                    </div>
                    <p className="text-[13px] text-[#E7E9EA] leading-[1.38] whitespace-pre-wrap line-clamp-3">
                       <HashtagText text={quoteOriginal.text} />
                    </p>
                    {quoteOriginal.image && <img src={quoteOriginal.image} className="mt-2 rounded-lg max-h-40 object-cover" />}
                  </div>
                )}

                </div>

                {/* معاينة الوسائط عند اختيارها */}
                {newPostImage && (
                  <div className="relative rounded-[16px] overflow-hidden border border-zinc-800 max-h-56 sm:max-h-64 my-3 bg-zinc-950 shrink-0">
                    {newPostFile?.type.startsWith('video/') ? (
                      <video src={newPostImage} controls className="w-full max-h-56 sm:max-h-64 object-contain mx-auto" />
                    ) : (
                      <img src={newPostImage} alt="المعاينة" className="w-full max-h-56 sm:max-h-64 object-contain mx-auto" />
                    )}
                    <button
                      type="button"
                      onClick={() => { setNewPostImage(''); setNewPostFile(null); }}
                      className="absolute top-2 left-2 bg-black/80 hover:bg-black text-white p-1.5 rounded-full transition backdrop-blur-md"
                      title="إزالة"
                    >
                      <X size={16} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* الشريط السفلي: خط نحيل باهت والأيقونات الصفراء ترتفع فوق لوحة المفاتيح مباشرة */}
          <div className="shrink-0 bg-black border-t border-zinc-800/60 pb-2">
            <div className="flex items-center gap-1.5 text-[13px] font-bold text-[#E5B800] px-4 py-2">
              <Globe size={15} />
              <span>يمكن للجميع الرد</span>
            </div>

            <div className="flex items-center justify-between px-3 pt-1">
              <div className="flex items-center gap-3 sm:gap-4 text-[#E5B800]">
                {/* معرض الصور */}
                <button
                  type="button"
                  onClick={() => {
                    if (postImageInputRef.current) {
                      postImageInputRef.current.accept = "image/*";
                      postImageInputRef.current.click();
                    }
                  }}
                  className="p-1.5 hover:bg-[#C4141D]/10 rounded-full transition active:scale-90"
                  title="صور"
                >
                  <ImageIcon size={21} />
                </button>

                {/* الفيديو */}
                <button
                  type="button"
                  onClick={() => {
                    if (postImageInputRef.current) {
                      postImageInputRef.current.accept = "video/*";
                      postImageInputRef.current.click();
                    }
                  }}
                  className="p-1.5 hover:bg-[#C4141D]/10 rounded-full transition active:scale-90"
                  title="فيديو"
                >
                  <Video size={21} />
                </button>
              </div>

              {/* عداد الحروف (280) */}
              <div className="flex items-center gap-1.5 text-xs font-mono select-none px-2 text-[#7A828A] truncate shrink max-w-[80px] sm:max-w-[100px]" dir="ltr">
                <span className={newPostText.length > 280 ? "text-rose-500 font-bold" : newPostText.length >= 260 ? "text-[#E5B800] font-bold" : "text-zinc-500"}>
                  {newPostText.length}
                </span>
                <span>/ 280</span>
              </div>
            </div>
          </div>
        </div>
      )}


      {/* مراسلة خاصة بنمط X */}
      <DirectMessageSheet
        isOpen={isDmOpen}
        onClose={() => setIsDmOpen(false)}
        currentUserId={sessionUser?.id || ''}
        targetUserId={businessPage?.ownerId || profileId}
        targetBusinessId={businessPage?.id || null}
        targetName={name || businessPage?.name || 'منشأة'}
        targetUsername={username || businessPage?.username || ''}
        targetAvatar={avatarUrl || businessPage?.avatarUrl || ''}
        targetVerified={verificationType}
        targetType="business"
        onToast={showToast}
      />

      {/* نافذة تأكيد الإجراءات الفاخرة بنمط إكس */}
      {confirmModal?.open && (
        <div className="fixed inset-0 z-[200] bg-black/60 flex items-center justify-center p-4 animate-fade-in">
          <div className="w-full max-w-xs bg-black border border-[#2F3336] rounded-3xl p-5 shadow-2xl text-center animate-scale-up" dir="rtl">
            <h3 className="text-base font-black text-white mb-1.5">{confirmModal.title}</h3>
            <p className="text-xs text-zinc-400 mb-5 leading-relaxed">{confirmModal.desc}</p>
            <div className="flex gap-2">
              <button
                onClick={() => setConfirmModal(null)}
                className="flex-1 py-2.5 rounded-full text-xs font-bold bg-black border border-[#2F3336] hover:bg-zinc-900 text-white transition active:scale-95 truncate shrink max-w-[130px] sm:max-w-[150px]"
              >
                إلغاء
              </button>
              <button
                onClick={() => {
                  confirmModal.onConfirm();
                  setConfirmModal(null);
                }}
                className="flex-1 py-2.5 rounded-full text-xs font-black bg-white hover:bg-zinc-200 text-black transition active:scale-95"
              >
                {confirmModal.confirmLabel || 'تأكيد'}
              </button>
            </div>
          </div>
        </div>
      )}

    
      <XBottomSheet isOpen={Boolean(activeMenuPost)} onClose={() => setActiveMenuPost(null)}>
          {activeMenuPost && (
            <>
          {/* تثبيت في الأعلى (يظهر فقط للمالك وعلى منشوراته الأصلية) */}
            {isOwner && !activeMenuPost.isRepost && !activeMenuPost.parent_id && (
              <button onClick={() => {
                handleTogglePinPost(activeMenuPost);
                setActiveMenuPost(null);
              }} className="w-full px-4 py-3.5 rounded-xl text-right text-white font-bold hover:bg-white/5 transition flex items-center gap-3 text-sm">
                <svg className="w-5 h-5 text-[#7A828A]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z"/></svg>
                <span>{(activeMenuPost.is_pinned || activeMenuPost.isPinned) ? 'إلغاء التثبيت من الأعلى' : 'تثبيت في الأعلى'}</span>
              </button>
            )}

            {/* تعديل (يظهر فقط إذا كان المالك) */}
            {isOwner && (
              <button onClick={() => {
                setEditingPost(activeMenuPost);
                setEditPostText(activeMenuPost.text);
                setActiveMenuPost(null);
              }} className="w-full px-4 py-3.5 rounded-xl text-right text-white font-bold hover:bg-white/5 transition flex items-center gap-3 text-sm">
                <svg className="w-5 h-5 text-[#7A828A]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                <span>تعديل</span>
              </button>
            )}

            {/* حذف (يظهر فقط إذا كان المالك) */}
            {isOwner && (
              <button onClick={() => {
                handleDeletePost(activeMenuPost.id);
                setActiveMenuPost(null);
              }} className="w-full px-4 py-3.5 rounded-xl text-right text-white font-bold hover:bg-white/5 transition flex items-center gap-3 text-sm">
                <svg className="w-5 h-5 text-[#7A828A]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                <span>حذف</span>
              </button>
            )}

            

            {/* إبلاغ */}
            <button onClick={() => {
              if (activeMenuPost) {
                setReportingItem({
                  type: 'post',
                  targetId: activeMenuPost.id,
                  targetName: activeMenuPost.authorName || 'مستخدم',
                  targetAuthorId: activeMenuPost.authorId || ''
                });
              }
              setActiveMenuPost(null);
            }} className="w-full px-4 py-3.5 rounded-xl text-right text-white font-bold hover:bg-white/5 transition flex items-center gap-3 text-sm">
              <svg className="w-5 h-5 text-[#7A828A]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 21v-4m0 0V5a2 2 0 012-2h6.5l1 1H21l-3 6 3 6h-8.5l-1-1H5a2 2 0 00-2 2zm9-13.5V9"/></svg>
              <span>إبلاغ</span>
            </button>

            {/* نسخ الرابط */}
            <button onClick={() => {
              navigator.clipboard?.writeText(window.location.origin + `/account?id=${activeMenuPost.authorId}`);
              showToast('تم نسخ الرابط!');
              setActiveMenuPost(null);
            }} className="w-full px-4 py-3.5 rounded-xl text-right text-white font-bold hover:bg-white/5 transition flex items-center gap-3 text-sm">
              <svg className="w-5 h-5 text-[#7A828A]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3"/></svg>
              <span>نسخ الرابط</span>
            </button>

            
        
            </>
          )}
        </XBottomSheet>


      {/* زر + (FAB) — دائم الظهور */}
      {isOwner && activeTab === 'posts' && (
              <button
                onClick={() => setIsPostModalOpen(true)}
          className="yr-fab fixed bottom-6 left-4 z-40 w-14 h-14 rounded-full bg-[#E5B800] hover:bg-[#C4141D] active:scale-95 text-white flex items-center justify-center shadow-lg shadow-black/60 transition"
          title="تغريدة جديدة"
        >
          <Plus size={24} className="stroke-[2.2] text-black" />
        </button>
      )}

      {/* Modal تفاصيل التغريدة */}
      {viewingDetailPost && (
        <div 
          className="fixed inset-0 z-[200] bg-black overflow-y-auto"
          onClick={() => setViewingDetailPost(null)}
          dir="rtl"
        >
          <div 
            className="max-w-2xl mx-auto min-h-screen bg-black"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="sticky top-0 z-10 bg-black backdrop-blur border-b border-[#2F3336]/40 p-3 flex items-center gap-4">
              <button 
                onClick={() => setViewingDetailPost(null)}
                className="text-white hover:bg-white/10 p-2 rounded-full transition"
              >
                <X size={20} />
              </button>
              <h2 className="text-white font-bold text-base">منشور</h2>
            </div>

            {/* Tweet body */}
            <div className="p-4">
              <div className="flex gap-3">
                <div className="w-12 h-12 rounded-full bg-zinc-800 flex items-center justify-center overflow-hidden flex-shrink-0">
                  {viewingDetailPost.authorAvatar ? (
                    <img src={viewingDetailPost.authorAvatar} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-white font-bold text-lg">{viewingDetailPost.authorName?.[0]}</span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1">
                    <span className="font-bold text-white text-[15px] truncate shrink max-w-[130px] sm:max-w-[150px]">{viewingDetailPost.authorName}</span>
                    <span className="text-[#71767B] text-[15px]">@{viewingDetailPost.authorUsername}</span>
                  </div>
                </div>
              </div>

              <p className="mt-0.5 text-[13.5px] leading-[19.5px] text-[#E7E9EA] whitespace-pre-wrap break-words font-normal select-text">
                {viewingDetailPost.text}
              </p>

              {viewingDetailPost.image && (
                <div className="mt-3 rounded-2xl overflow-hidden border-0">
                  <img src={viewingDetailPost.image} alt="" className="w-full h-auto object-cover" />
                </div>
              )}

              {/* الوقت والتاريخ */}
              <div className="text-sm text-[#71767B] py-3 border-y border-white/[0.07] flex items-center gap-2 mt-3">
                <span>{formatTimeAndDate(viewingDetailPost.createdAt) || viewingDetailPost.createdAtDisplay || ''}</span>
                <span>·</span>
                <span>{viewingDetailPost.views || 1} مشاهدة</span>
              </div>

              {/* الأزرار بنظام X الموحد بالملي */}
              <div className="py-1 border-b border-[#2F3336]/40">
                <XActionBar
                      isBusinessPost={true}
                      onRate={() => setIsRateModalOpen(true)}
                  tweet={viewingDetailPost}
                  onReply={() => {
                    setActiveCommentPost(viewingDetailPost);
                    setViewingDetailPost(null);
                    loadComments(viewingDetailPost.id);
                  }}
                  onViewEngagements={() => { window.location.href = `/post/${(viewingDetailPost?.id || '').replace('repost-', '')}/engagements`; }}
                      onRepost={() => handleRepost(viewingDetailPost.id)}
                  onLike={() => handleToggleLike(viewingDetailPost.id)}
                  onBookmark={() => handleBookmarkPost(viewingDetailPost)}
                  onShare={(t) => setShareMenuPost(t)}
                  
                />
              </div>

              {/* قائمة التعليقات */}
              {postComments.length > 0 && (
                <div className="mt-4">
                  <h3 className="text-white font-bold text-sm mb-3">
                    الردود ({postComments.length})
                  </h3>
                  {postComments.map((c) => (
                    <div key={c.id} className="p-3 border-b border-[#2F3336]/40 hover:bg-white/[0.01] transition">
                      <div className="flex gap-3">
                          <div onClick={() => openAuthorProfile(c.userId, { name: c.userName, avatarUrl: c.userAvatar, username: c.userUsername })} className="w-[42px] h-[42px] min-w-[42px] min-h-[42px] rounded-full bg-zinc-800 flex items-center justify-center overflow-hidden shrink-0 cursor-pointer hover:opacity-80 transition">
                          {c.userAvatar ? (
                            <img src={c.userAvatar} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-white font-bold">{c.userName?.[0]}</span>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center flex-nowrap min-w-0 w-full  gap-1.5 min-w-0 flex-1 flex-nowrap overflow-hidden" dir="rtl">
                              <span onClick={() => openAuthorProfile(c.userId, { name: c.userName, avatarUrl: c.userAvatar, username: c.userUsername })} className="font-bold text-[#E7E9EA] text-[13.5px] truncate shrink-0 cursor-pointer hover:underline">{c.userName}</span>
                              <span onClick={() => openAuthorProfile(c.userId, { name: c.userName, avatarUrl: c.userAvatar, username: c.userUsername })} className="text-[#71767B] text-[12px] truncate min-w-0 shrink cursor-pointer hover:underline truncate shrink max-w-[80px] sm:max-w-[100px]" dir="ltr">@{c.userUsername}</span>
                            <span className="text-[#71767B] text-[11px] shrink-0 mx-0.5">·</span>
                            <span className="text-[#71767B] text-[11px] shrink-0 whitespace-nowrap shrink-0 whitespace-nowrap" >
{formatTimeAgo(c.createdAt).relative || "الآن"}</span>
                          </div>
                          <p className="text-[#E7E9EA] text-[13px] mt-1 whitespace-pre-wrap leading-relaxed select-text">{c.content}</p>
                          
                          {/* أيقونات التفاعل بنظام X تحت المعلق */}
                          <div className="max-w-[320px] -mt-1">
                            <XActionBar
                      isBusinessPost={true}
                      onRate={() => setIsRateModalOpen(true)}
                              tweet={c}
                              onReply={() => {
                                const mention = "@" + (c.userUsername || c.userName || "").replace(/@/g, "") + " ";
                                setNewCommentText((prev) => (prev.includes(mention) ? prev : mention + prev));
                              }}
                              onLike={() => {}}
                              onShare={(t) => setShareMenuPost(t)}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              
              {/* شريط الرد الموحد الحديث أسفل تفاصيل المنشور */}
              <div className="sticky bottom-0 z-20 bg-black/95 backdrop-blur border-t border-[#2F3336] -mx-4 -mb-4 mt-4">
                <ReplyBar
                  value={newCommentText}
                  onChange={setNewCommentText}
                  onSubmit={(e) => { e && e.preventDefault(); handleSubmitComment(); }}
                  myAvatar={isOwner ? (avatarUrl || '') : (myAvatar || sessionUser?.user_metadata?.avatar_url || '')}
                  myName={myName || 'مستخدم'}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* قائمة إعادة النشر / اقتباس */}
      {viewingEngagementsPost && (
        <PostEngagementsModal post={viewingEngagementsPost} onClose={() => setViewingEngagementsPost(null)} />
      )}

      {repostMenu && (
        <div className="fixed inset-0 z-[100] bg-black/50 flex flex-col justify-end sm:justify-center items-center" onClick={() => setRepostMenu(null)}>
          <div className="w-full sm:w-[350px] bg-black sm:rounded-2xl rounded-t-2xl overflow-hidden pb-8 sm:pb-2 shadow-2xl" onClick={e => e.stopPropagation()} dir="rtl">
            
            <button onClick={() => { handleRepost(repostMenu.id); setRepostMenu(null); }} className="w-full flex items-center justify-start gap-4 px-5 py-4 hover:bg-[#181818] active:bg-[#181818] transition-colors cursor-pointer">
              <Repeat2 size={22} className={repostMenu.isReposted ? "text-emerald-400" : "text-white"} />
              <span className="text-white font-bold text-[15px]">{repostMenu.isReposted ? "التراجع عن إعادة النشر" : "إعادة النشر"}</span>
            </button>
            
            
            
            <button onClick={() => { setQuoteOriginal(repostMenu); setQuoteText(''); setIsQuoting(true); setRepostMenu(null); }} className="w-full flex items-center justify-start gap-4 px-5 py-4 hover:bg-[#181818] active:bg-[#181818] transition-colors cursor-pointer">
              <MessageCircle size={22} className="text-white" />
              <span className="text-white font-bold text-[15px]">اقتباس</span>
            </button>
            
          </div>
        </div>
      )}

      {isQuoting && quoteOriginal && (
        <div className="fixed inset-0 z-[70] bg-black flex flex-col p-4" dir="rtl">
          <div className="flex items-center justify-between mb-4">
            <button onClick={() => { setIsQuoting(false); setQuoteOriginal(null); }} className="text-white p-2">
              <X size={24} />
            </button>
            <button
              onClick={async () => {
                if (!sessionUser?.id || !quoteText.trim()) return;
                const perm = await checkUserActionAllowed(sessionUser.id, 'post');
                if (!perm.allowed) {
                  showToast(perm.reason || 'تم تقييد صلاحية النشر لهذا الحساب');
                  return;
                }
                try {
                  const activeBizId = businessPage?.id || (routeBusinessId && !routeBusinessId.startsWith('biz-') ? routeBusinessId : null);
                  const { error } = await supabase.from('post_reposts').insert({
                    post_id: quoteOriginal.id,
                    user_id: sessionUser.id,
                    business_id: activeBizId,
                    quote_text: quoteText.trim()
                  });
                  if (!error && activeBizId) {
                    const fresh = await getBusinessPosts(activeBizId, sessionUser.id);
                    setUserPosts(fresh);
                  }
                  
                  if (error) {
                    if (error.message?.includes('uuid')) {
                      throw new Error('التغريدة الأصلية غير صالحة للاقتباس');
                    }
                    if (error.message?.includes('row-level')) {
                      throw new Error('ليس لديك صلاحية الاقتباس');
                    }
                    throw error;
                  }
                  showToast('تم الاقتباس ✅');
                  setIsQuoting(false); setQuoteText(''); setQuoteOriginal(null);
                  setTimeout(() => window.location.reload(), 500);
                } catch (e: any) {
                  showToast('تعذر الاقتباس: ' + (e?.message || 'خطأ غير متوقع'));
                }
              }}
              disabled={!quoteText.trim()}
              className="px-4 py-1.5 bg-[#E01923] text-white rounded-full font-bold text-sm disabled:opacity-50"
            >
              اقتباس
            </button>
          </div>
          <RichTextarea
            value={quoteText}
            onChange={(e) => setQuoteText(e.target.value)}
            placeholder="أضف تعليقك..."
            className="w-full bg-transparent text-white text-lg placeholder-[#71767B] resize-none focus:outline-none mb-4"
            rows={3}
          />
          <div className="border border-[#2F3336] rounded-2xl p-3 mb-4">
            <div className="flex items-center gap-2 mb-1">
              <div className="w-6 h-6 rounded-full overflow-hidden">
                {quoteOriginal.authorAvatar ? <img src={quoteOriginal.authorAvatar} alt="" className="w-full h-full object-cover" /> : <span>{quoteOriginal.authorName?.[0]}</span>}
              </div>
              <span className="font-bold text-white text-sm truncate shrink max-w-[130px] sm:max-w-[150px]">{quoteOriginal.authorName}</span>
              <span className="text-[#71767B] text-xs">@{quoteOriginal.authorUsername}</span>
            </div>
            <p className="text-white text-sm"><HashtagText text={quoteOriginal.text} /></p>
          </div>
        </div>
      )}

      {/* Modal الإبلاغ */}
      {reportingItem && (
        <ReportPage
          type="account"
          onClose={() => setReportingItem(null)}
          onSubmit={async (reason) => {
            if (!reportingItem) return;
            try {
              console.log('📤 SENDING REPORT:', {
                  reporter_id: currentUserId || null,
                  reporter_name: myName || 'مستخدم',
                  reported_item_type: reportingItem.type === 'business' ? 'business' : reportingItem.type === 'account' ? 'user' : 'post',
                  reported_item_id: reportingItem.targetId,
                  reported_user_id: reportingItem.targetAuthorId,
                  reason: reason,
                  status: 'PENDING',
                });
              const { error } = await supabase
                .from('reports')
                .insert({
                  reported_item_type: reportingItem.type === 'business' ? 'business' : reportingItem.type === 'account' ? 'user' : 'post',
                  reported_item_id: reportingItem.targetId,
                  reported_user_id: reportingItem.type === 'business' ? null : reportingItem.targetAuthorId,
                  reporter_id: currentUserId || null,
                  reporter_name: myName || 'مستخدم',
                  reporter_scope: 'account',
                  reporter_business_id: null,
                  reason: reason,
                  details: null,
                  status: 'PENDING',
                  created_at: new Date().toISOString(),
                });
              if (error) throw error;
              showToast('تم إرسال بلاغك بنجاح');
            } catch (err) {
              console.error('Report error:', err);
              showToast('حدث خطأ أثناء إرسال البلاغ');
            }
          }}
          authorName={reportingItem.targetName}
          authorUsername={''}
        />
      )}

      {confirmUnfollowModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4" onClick={() => setConfirmUnfollowModal(false)}>
          <div className="w-full max-w-md rounded-2xl bg-[#16181C] border border-[#2F3336] p-6 text-center" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-xl font-bold text-white mb-3 truncate shrink max-w-[130px] sm:max-w-[150px]">هل تريد إلغاء متابعة {name}؟</h3>
            <p className="text-[15px] text-[#7A828A] mb-6 leading-relaxed">لن تظهر منشوراته بعد الآن في صفحتك الرئيسية. سيظل بإمكانك مشاهدة ملفه الشخصي ما لم تكن منشوراته محمية.</p>
            <div className="flex justify-end gap-3">
              <button onClick={() => setConfirmUnfollowModal(false)} className="px-5 py-2 rounded-full text-sm font-bold text-white bg-transparent border border-[#536471] hover:bg-white/10 transition truncate shrink max-w-[130px] sm:max-w-[150px]">إلغاء</button>
              <button onClick={performUnfollow} className="px-5 py-2 rounded-full text-sm font-bold text-black bg-white hover:bg-[#E7E9EA] transition">إلغاء المتابعة</button>
            </div>
          </div>
        </div>
      )}

      {confirmUnfollowModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4" onClick={() => setConfirmUnfollowModal(false)}>
          <div className="w-full max-w-md rounded-2xl bg-[#16181C] border border-[#2F3336] p-6 text-center" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-xl font-bold text-white mb-3 truncate shrink max-w-[130px] sm:max-w-[150px]">هل تريد إلغاء متابعة {name}؟</h3>
            <p className="text-[15px] text-[#7A828A] mb-6 leading-relaxed">لن تظهر منشوراته بعد الآن في صفحتك الرئيسية. سيظل بإمكانك مشاهدة ملفه الشخصي ما لم تكن منشوراته محمية.</p>
            <div className="flex justify-end gap-3">
              <button onClick={() => setConfirmUnfollowModal(false)} className="px-5 py-2 rounded-full text-sm font-bold text-white bg-transparent border border-[#536471] hover:bg-white/10 transition truncate shrink max-w-[130px] sm:max-w-[150px]">إلغاء</button>
              <button onClick={performUnfollow} className="px-5 py-2 rounded-full text-sm font-bold text-black bg-white hover:bg-[#E7E9EA] transition">إلغاء المتابعة</button>
            </div>
          </div>
        </div>
      )}



      {/* 🖼️ مشغل الصور العالمي للحساب */}
      {viewingImagePost && (
        <XImagePlayer
          src={viewingImagePost.image}
          tweet={viewingImagePost}
          authorName={viewingImagePost.authorName || name}
          authorUsername={viewingImagePost.authorUsername || username}
          authorAvatar={viewingImagePost.authorAvatar || avatarUrl}
          currentUserAvatar={avatarUrl}
          onClose={() => setViewingImagePost(null)}
          onReply={() => setViewingImagePost(null)}
          onLike={() => {}}
          onRepost={() => {}}
          onShare={() => setShareMenuPost(viewingImagePost)}
        />
      )}

  
      {/* مودال تعديل التغريدة */}
      {editingPost && (
        <div className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4" dir="rtl">
          <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl w-full max-w-lg p-4 shadow-2xl">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-white font-bold text-lg">تعديل التغريدة</h2>
              <button onClick={() => setEditingPost(null)} className="text-[#71767B] hover:text-white p-1 rounded-full hover:bg-white/10 transition">
                <X size={20} />
              </button>
            </div>
            <RichTextarea
              className="w-full bg-transparent text-white text-[15px] leading-relaxed min-h-[120px] outline-none resize-none placeholder-[#71767B]"
              value={editPostText}
              onChange={(e) => setEditPostText(e.target.value)}
              placeholder="ماذا يجري؟"
            />
            <div className="flex justify-end gap-2 mt-4 pt-4 border-t border-[#2F3336]">
              <button onClick={() => setEditingPost(null)} className="px-4 py-2 text-white font-bold rounded-full hover:bg-white/10 transition">إلغاء</button>
              <button onClick={handleSaveEdit} disabled={!editPostText.trim()} className="px-5 py-2 bg-[#E01923] text-white font-bold rounded-full hover:bg-[#C4141D] transition disabled:opacity-50">حفظ</button>
            </div>
          </div>
        </div>
      )}

      {/* نافذة المشاركة (نمط X الكامل) */}
      {shareMenuPost && (
        <div
          className="fixed inset-0 z-[99999] bg-black/75 backdrop-blur-sm flex items-end justify-center p-0 sm:p-4"
          onClick={() => setShareMenuPost(null)}
        >
          <div
            className="w-full max-w-md bg-black rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl border-t sm:border border-[#2F3336] flex flex-col max-h-[82vh]"
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* مقبض السحب */}
            <div className="pt-3 pb-2 flex justify-center shrink-0">
              <div className="w-10 h-1 bg-[#333639] rounded-full" />
            </div>

            {/* شريط البحث */}
            <div className="px-4 pb-3 shrink-0">
              <div className="flex items-center gap-2.5 bg-[#202327] rounded-full px-4 py-2.5 border border-transparent focus-within:border-[#FFFFFF]">
                <svg className="w-4 h-4 text-[#71767B] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input
                  type="text"
                  value={shareSearch}
                  onChange={(e) => setShareSearch(e.target.value)}
                  placeholder="بحث"
                  className="w-full bg-transparent text-white text-sm outline-none placeholder-[#71767B]"
                />
              </div>
            </div>

            {/* قائمة المستخدمين للإرسال في الدردشات */}
            <div className="flex-1 overflow-y-auto px-4 divide-y divide-[#2F3336]/30 min-h-[180px]">
              {shareUsers
                .filter((u) => {
                  const q = shareSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (u.full_name || '').toLowerCase().includes(q) || (u.username || '').toLowerCase().includes(q);
                })
                .map((u) => {
                  const isSelected = selectedShareUsers.includes(u.id);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() =>
                        setSelectedShareUsers((prev) =>
                          prev.includes(u.id) ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                        )
                      }
                      className="w-full py-2.5 flex items-center justify-between gap-3  transition text-right"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-full bg-zinc-900 border border-[#2F3336] overflow-hidden shrink-0 flex items-center justify-center text-white font-bold">
                          {u.avatar_url ? (
                            <img src={u.avatar_url} alt={u.full_name || ''} className="w-full h-full object-cover" />
                          ) : (
                            <span>{(u.full_name || 'م')[0]}</span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="font-bold text-white text-[14px] truncate">{u.full_name || 'مستخدم'}</span>
                            {(u.verification_type && u.verification_type !== 'none') || u.is_verified ? (
                              <VerifiedBadge type={(u.verification_type && u.verification_type !== 'none' ? u.verification_type : 'blue') as any} size={14} />
                            ) : null}
                          </div>
                          <div className="text-[#7A828A] text-[12.5px] truncate text-right" dir="ltr">
                            @{u.username || 'user'}
                          </div>
                        </div>
                      </div>

                      <div
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition ${
                          isSelected ? 'border-white bg-white' : 'border-[#536471]'
                        }`}
                      >
                        {isSelected && (
                          <svg className="w-3 h-3 text-black" fill="none" stroke="currentColor" strokeWidth={3} viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                          </svg>
                        )}
                      </div>
                    </button>
                  );
                })}
              {shareUsers.length === 0 && (
                <div className="py-8 text-center text-[#71767B] text-xs">جاري تحميل قائمة الحسابات...</div>
              )}
            </div>

            {/* زر إرسال عند اختيار شخص أو أكثر */}
            {selectedShareUsers.length > 0 && (
              <div className="px-4 py-2.5 border-t border-[#2F3336]/60 bg-black shrink-0">
                <button
                  type="button"
                  disabled={isSendingShareDm}
                  onClick={async () => {
                    if (!sessionUser?.id) {
                      showToast('يرجى تسجيل الدخول للمراسلة');
                      return;
                    }
                    setIsSendingShareDm(true);
                    try {
                      const url = getPostShareUrl(shareMenuPost);
                      const msgText = shareMenuPost.text ? `${shareMenuPost.text.slice(0, 80)}
${url}` : url;
                      await Promise.all(
                        selectedShareUsers.map((uid) =>
                          supabase.from('direct_messages').insert({
                            sender_id: sessionUser.id,
                            receiver_id: uid,
                            content: msgText,
                          })
                        )
                      );
                      showToast(`تم إرسال التغريدة إلى ${selectedShareUsers.length} حساب ✉️`);
                      setShareMenuPost(null);
                    } catch (_) {
                      showToast('تعذر إرسال التغريدة');
                    } finally {
                      setIsSendingShareDm(false);
                    }
                  }}
                  className="w-full py-2.5 rounded-full bg-white hover:bg-zinc-200 active:scale-[0.99] text-black font-bold text-sm transition disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <svg viewBox="0 0 24 24" className="w-[17px] h-[17px] fill-current shrink-0" style={{ transform: 'scaleX(-1)' }} aria-hidden="true">
                    <path d="M3.4 20.4l17.45-7.48a1 1 0 000-1.84L3.4 3.6a.993.993 0 00-1.39.91L2 9.12c0 .5.37.93.87.99L17 12 2.87 13.88c-.5.07-.87.5-.87 1l.01 4.61c0 .71.73 1.2 1.39.91z" />
                  </svg>
                  <span>{isSendingShareDm ? 'جاري الإرسال...' : `إرسال (${selectedShareUsers.length})`}</span>
                </button>
              </div>
            )}

            {/* شريط أيقونات المشاركة السفلي */}
            <div className="border-t border-[#2F3336] px-3 py-4 bg-black shrink-0">
              <div className="flex items-start justify-around gap-2">
                {/* الدردشات */}
                <button
                  type="button"
                  onClick={() => {
                    if (selectedShareUsers.length > 0) return;
                    const url = getPostShareUrl(shareMenuPost);
                    copyTextReliable(url);
                    setShareMenuPost(null);
                    navigate('/messages');
                  }}
                  className="flex flex-col items-center gap-1.5 group w-14"
                >
                  <div className="w-12 h-12 rounded-full bg-[#0084FF] group-hover:opacity-90 flex items-center justify-center text-white transition active:scale-95">
                    <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M12 2C6.477 2 2 6.145 2 11.259c0 2.913 1.454 5.512 3.726 7.21V22l3.405-1.869c.909.252 1.871.388 2.869.388 5.523 0 10-4.145 10-9.259C22 6.145 17.523 2 12 2zm1.06 12.413l-2.548-2.718-4.97 2.718 5.468-5.805 2.61 2.718 4.908-2.718-5.468 5.805z" />
                    </svg>
                  </div>
                  <span className="text-[11px] text-[#E7E9EA] truncate w-full text-center">الدردشات</span>
                </button>

                {/* واتساب */}
                <button
                  type="button"
                  onClick={() => {
                    const url = getPostShareUrl(shareMenuPost);
                    const txt = encodeURIComponent((shareMenuPost.text ? shareMenuPost.text.slice(0, 120) + '\n' : '') + url);
                    window.open(`https://wa.me/?text=${txt}`, '_blank');
                    setShareMenuPost(null);
                  }}
                  className="flex flex-col items-center gap-1.5 group w-14"
                >
                  <div className="w-12 h-12 rounded-full bg-[#25D366] group-hover:opacity-90 flex items-center justify-center text-white transition active:scale-95">
                    <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M12.031 2c-5.516 0-9.969 4.453-9.969 9.969 0 1.766.469 3.484 1.344 5l-1.406 5.156 5.281-1.375c1.469.797 3.109 1.219 4.75 1.219 5.516 0 9.969-4.453 9.969-9.969S17.547 2 12.031 2zm5.813 14.125c-.25.703-1.438 1.344-2 1.422-.516.078-1.172.109-1.891-.125-.438-.141-.984-.328-1.703-.641-2.984-1.281-4.922-4.297-5.078-4.5-.141-.203-1.203-1.609-1.203-3.063s.766-2.172 1.031-2.469c.266-.297.578-.375.781-.375.188 0 .391 0 .563.016.172 0 .406-.063.641.484.25.578.828 2.016.906 2.156.078.156.125.328.031.531-.109.203-.156.328-.313.5-.141.172-.313.391-.438.516-.141.141-.297.297-.125.594.172.297.766 1.266 1.641 2.047 1.125 1 2.078 1.313 2.375 1.469.297.141.469.125.641-.078.172-.203.734-.859.938-1.156.203-.297.391-.25.656-.156.266.094 1.703.797 1.984.938.297.156.484.219.563.344.078.125.078.734-.172 1.438z" />
                    </svg>
                  </div>
                  <span className="text-[11px] text-[#E7E9EA] truncate w-full text-center">واتساب</span>
                </button>

                {/* Telegram */}
                <button
                  type="button"
                  onClick={() => {
                    const url = encodeURIComponent(getPostShareUrl(shareMenuPost));
                    const txt = encodeURIComponent((shareMenuPost.text || '').slice(0, 120));
                    window.open(`https://t.me/share/url?url=${url}&text=${txt}`, '_blank');
                    setShareMenuPost(null);
                  }}
                  className="flex flex-col items-center gap-1.5 group w-14"
                >
                  <div className="w-12 h-12 rounded-full bg-[#2AABEE] group-hover:opacity-90 flex items-center justify-center text-white transition active:scale-95">
                    <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z" />
                    </svg>
                  </div>
                  <span className="text-[11px] text-[#E7E9EA] truncate w-full text-center">Telegram</span>
                </button>

                {/* نسخ الرابط */}
                <button
                  type="button"
                  onClick={async () => {
                    const url = getPostShareUrl(shareMenuPost);
                    const copied = await copyTextReliable(url);
                    showToast(copied ? 'تم نسخ رابط التغريدة' : 'تعذر نسخ الرابط');
                    setShareMenuPost(null);
                  }}
                  className="flex flex-col items-center gap-1.5 group w-14"
                >
                  <div className="w-12 h-12 rounded-full bg-white/10 group-hover:bg-white/20 border border-white/10 flex items-center justify-center text-white transition active:scale-95">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                    </svg>
                  </div>
                  <span className="text-[11px] text-[#E7E9EA] truncate w-full text-center">نسخ الرابط</span>
                </button>

                {/* مشاركة عبر... */}
                <button
                  type="button"
                  onClick={async () => {
                    const url = getPostShareUrl(shareMenuPost);
                    if (navigator.share) {
                      navigator.share({ title: 'Yemen Rating', text: shareMenuPost.text || '', url }).catch(() => {});
                    } else {
                      await copyTextReliable(url);
                      showToast('تم نسخ الرابط للمشاركة');
                    }
                    setShareMenuPost(null);
                  }}
                  className="flex flex-col items-center gap-1.5 group w-14"
                >
                  <div className="w-12 h-12 rounded-full bg-white/10 group-hover:bg-white/20 border border-white/10 flex items-center justify-center text-white transition active:scale-95">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                      <circle cx="18" cy="5" r="2.5" />
                      <circle cx="6" cy="12" r="2.5" />
                      <circle cx="18" cy="19" r="2.5" />
                      <line x1="8.5" y1="13.5" x2="15.5" y2="17.5" />
                      <line x1="15.5" y1="6.5" x2="8.5" y2="10.5" />
                    </svg>
                  </div>
                  <span className="text-[11px] text-[#E7E9EA] truncate w-full text-center">مشاركة عبر...</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {toastMessage && createPortal(
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[99999] bg-[#16181C] border border-[#2F3336] text-white text-xs font-bold px-4 py-2.5 rounded-full shadow-2xl max-w-[90vw] text-center" dir="rtl">
          {toastMessage}
        </div>,
        document.body
      )}

      {cropImage && cropTarget && (
        <ImageCropper
          image={cropImage}
          aspect={cropTarget === 'avatar' ? 1 : 3}
          onCrop={handleCropSave}
          onCancel={() => { setCropImage(null); setCropTarget(null); }}
        />
      )}

      {viewingProfileImage && (
        <ProfileImageViewer
          src={viewingProfileImage.src}
          filename={viewingProfileImage.filename}
          onClose={() => setViewingProfileImage(null)}
          onSaved={(msg) => showToast(msg)}
        />
      )}

      <RateBusinessModal
        isOpen={isRateModalOpen}
        onClose={() => setIsRateModalOpen(false)}
        businessId={businessPage?.id || routeBusinessId || ''}
        businessName={name || 'المنشأة'}
        businessAvatar={avatarUrl}
        reviewerName={myName || 'مستخدم'}
        reviewerUsername={navState?.viewerUsername}
        reviewerAvatar={myAvatar}
        onSubmit={async ({ businessId, stars, comment }) => {
          const res = await submitBusinessReview({ businessId, stars, comment });
          if (res.error) {
            showToast('تعذر إرسال التقييم: ' + res.error);
            return;
          }
          if (res.review) {
            setBizReviews((prev) => [res.review!, ...prev]);
          }
          setBizRating(res.avgRating);
          setBizReviewCount(res.count);
          showToast('تم تسجيل تقييمك بنجاح');
        }}
      />
      {showCommunitySwitchModal && isOwner && businessPage && (
        <div
          className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowCommunitySwitchModal(false)}
        >
          <div
            className="w-full max-w-[315px] bg-black border border-[#2F3336]/80 rounded-2xl p-3.5 shadow-[0_18px_55px_rgba(0,0,0,0.95)]"
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                <span className="text-white font-bold text-[12.5px] truncate">
                  {selectedCommunityIdentity === 'business'
                    ? 'سيتم الدخول باسم المنشأة'
                    : 'سيتم الدخول بحسابك الشخصي'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowCommunitySwitchModal(false)}
                className="w-7 h-7 rounded-full hover:bg-white/10 text-[#71767B] hover:text-white flex items-center justify-center transition shrink-0"
                aria-label="إغلاق"
              >
                <X size={14} />
              </button>
            </div>

            {/* اليمين: حساب المنشأة | الوسط: سهم يمين وسهم شمال | اليسار: الحساب الشخصي */}
            <div className="flex items-center justify-between gap-1.5 mb-3">
              {/* اليمين: حساب المنشأة (الافتراضي) */}
              <button
                type="button"
                onClick={() => setSelectedCommunityIdentity('business')}
                className={`flex-1 min-w-0 rounded-xl p-2.5 border transition flex flex-col items-center text-center gap-1.5 ${
                  selectedCommunityIdentity === 'business'
                    ? 'border-white/80 bg-white/[0.04]'
                    : 'border-[#2F3336]/60 bg-black opacity-55 hover:opacity-85'
                }`}
              >
                <div className="w-11 h-11 rounded-full bg-black border border-[#2F3336] overflow-hidden flex items-center justify-center shrink-0">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt={name} className="w-full h-full object-cover" />
                  ) : (
                    <Building2 size={18} className="text-white" />
                  )}
                </div>
                <div className="w-full min-w-0">
                  <div className="text-white font-bold text-[12px] truncate">{name || 'المنشأة'}</div>
                  <div className="text-[#71767B] text-[10px]">حساب المنشأة</div>
                </div>
              </button>

              {/* الوسط: سهم يمين وسهم شمال للتبديل */}
              <button
                type="button"
                onClick={() =>
                  setSelectedCommunityIdentity((prev) => (prev === 'business' ? 'personal' : 'business'))
                }
                title="تبديل الحساب"
                className="w-8 h-8 rounded-full bg-black border border-[#2F3336] hover:border-white/60 text-white flex flex-col items-center justify-center shrink-0 transition active:scale-95"
              >
                <ArrowLeft size={12} className="-mb-0.5" />
                <ArrowRight size={12} className="-mt-0.5 text-[#71767B]" />
              </button>

              {/* اليسار: الحساب الشخصي */}
              <button
                type="button"
                onClick={() => setSelectedCommunityIdentity('personal')}
                className={`flex-1 min-w-0 rounded-xl p-2.5 border transition flex flex-col items-center text-center gap-1.5 ${
                  selectedCommunityIdentity === 'personal'
                    ? 'border-white/80 bg-white/[0.04]'
                    : 'border-[#2F3336]/60 bg-black opacity-55 hover:opacity-85'
                }`}
              >
                <div className="w-11 h-11 rounded-full bg-black border border-[#2F3336] overflow-hidden flex items-center justify-center shrink-0">
                  {myAvatar ? (
                    <img src={myAvatar} alt={myName} className="w-full h-full object-cover" />
                  ) : (
                    <User size={18} className="text-white" />
                  )}
                </div>
                <div className="w-full min-w-0">
                  <div className="text-white font-bold text-[12px] truncate">{myName || 'الحساب الشخصي'}</div>
                  <div className="text-[#71767B] text-[10px]">الحساب الشخصي</div>
                </div>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setSavedIdentityScope(selectedCommunityIdentity);
                setShowCommunitySwitchModal(false);
                navigate('/feed', { state: { communityIdentity: selectedCommunityIdentity } });
              }}
              className="w-full py-2.5 rounded-full bg-white hover:bg-zinc-200 active:scale-[0.99] text-black font-black text-[12.5px] transition cursor-pointer"
            >
              {selectedCommunityIdentity === 'business'
                ? 'المتابعة باسم المنشأة'
                : 'المتابعة بالحساب الشخصي'}
            </button>
          </div>
        </div>
      )}

    </div>
  );
};

/** تنسيق الوقت النسبي للمنشورات باللغة العربية */
function formatTimeAgo(dateStr: string): { relative: string; absolute: string } {
  try {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffSec = Math.floor(diffMs / 1000);
    const diffMin = Math.floor(diffSec / 60);
    const diffHour = Math.floor(diffMin / 60);
    const diffDay = Math.floor(diffHour / 24);
    
    const toAr = (n) => String(n).replace(/[0-9]/g, (d) => "٠١٢٣٤٥٦٧٨٩"[+d]);
    let relative = "";
    if (diffSec < 60) relative = "الآن";
    else if (diffMin < 60) relative = `${toAr(diffMin)} د`;
    else if (diffHour < 24) relative = `${toAr(diffHour)} س`;
    else if (diffDay < 7) relative = `${toAr(diffDay)} ي`;
    else {
      const d = toAr(date.getDate());
      const m = date.toLocaleDateString("ar-YE", { month: "short" });
      relative = `${d} ${m}`;
    }
    
    const absolute = date.toLocaleDateString('ar-YE', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    
    return { relative, absolute };
  } catch {
    return { relative: '', absolute: '' };
  }
}

