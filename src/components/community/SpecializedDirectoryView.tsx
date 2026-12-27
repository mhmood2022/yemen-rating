import { matchesArabicSearch, matchesGovernorate } from '../../utils/arabicSearch';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeftRight,
  ArrowRight,
  BadgePercent,
  Check,
  ChevronLeft,
  Eye,
  Factory,
  Info,
  MapPin,
  Minus,
  Package,
  Phone,
  Sparkles,
  Star,
  TrendingDown,
  TrendingUp,
  Trophy,
  Truck,
  Utensils,
  Wrench,
  X, GraduationCap, School, Hospital, Landmark, Stethoscope, Cog, Coins, Wallet, ShieldCheck, BookOpen, Pill, Microscope, Glasses, Coffee, UtensilsCrossed, KeyRound, Disc, Fuel, Car } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { MarketSponsorSlot } from '../ads/MarketSponsorSlot';
import { AdBanner } from '../common/AdBanner';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { XFilterModal, XSearchFilterBar, YEMEN_GOV_FILTER_OPTIONS } from '../common/XMarketUI';
import { ComparisonModal, type DirectoryComparisonItem } from '../business/ComparisonModal';
import { MobileBottomNav } from '../navigation/MobileBottomNav';
import {
  fetchCommunitySections,
  getCachedCommunitySections,
  isSectionVisible,
  SECTIONS_UPDATED_EVENT,
  type CommunitySection,
} from '../../services/sectionsService';

export type SpecializedDirectoryMode = 'factories' | 'workshops' | 'transport' | 'restaurants' | 'universities' | 'schools' | 'hospitals' | 'banks' | 'education' | 'auto-services';
type CompetitionTrack = 'quality' | 'growth' | 'views';

interface Props {
  mode: SpecializedDirectoryMode;
  embedded?: boolean;
  initialCategorySlug?: string;
}

interface DirectoryBoardRow {
  business_id: string;
  name: string;
  logo_url: string | null;
  cover_url: string | null;
  description: string | null;
  city: string;
  address: string;
  phone: string;
  whatsapp: string;
  sub_category: string;
  category_id: string | null;
  category_name: string;
  category_slug: string;
  directory_role: string;
  is_verified: boolean;
  badge_type: string;
  created_at: string;
  avg_rating: number;
  reviews_count: number;
  is_qualified: boolean;
  qualified_views_window: number;
  total_views_count: number;
  engagements_window: number;
  growth_score: number;
  products_count: number;
  sample_products: string[];
  offers_count: number;
  services_count: number;
  sample_services: string[];
  is_sponsored: boolean;
  current_rank: number | null;
  previous_rank: number | null;
  rank_delta: number | null;
  movement_status: 'up' | 'down' | 'same' | 'new' | 'no_history' | 'unqualified';
  total_in_category: number;
  min_reviews_for_rank: number;
  views_window_days: number;
  growth_window_days: number;
  has_history: boolean;
}

const FACTORY_SLUGS = new Set([
  'factories',
  'factories-food',
  'factories-pharma',
  'factories-dairy',
  'factories-steel',
  'factories-plastic',
]);

const WORKSHOP_SLUGS = new Set([
  'workshops-body-paint',
  'workshops-auto-electric',
  'workshops-auto-mechanic',
  'workshops-carpentry',
  'workshops-aluminum',
  'workshops-hvac',
  'cleaning-companies',
  'barbershops',
  'beauty-salons',
  'printing-shops',
  'printing-shops',
]);

const TRANSPORT_SLUGS = new Set([
  'transport',
  'transport-passengers',
  'transport-cargo',
  'transport-freight',
  'transport-rental',
  'transport-delivery',
  'car-rental',
  'logistics',
  'shipping',
]);

const RESTAURANT_SLUGS = new Set([
  'restaurants',
  'restaurants-traditional',
  'restaurants-grills',
  'restaurants-fastfood',
  'restaurants-seafood',
  'restaurants-cafes',
  'cafes',
  'buffets',
  'bakeries', 'sweets-shops', 'restaurants-traditional', 'restaurants-grills', 'restaurants-fastfood', 'restaurants-seafood', 'restaurants-cafes',
]);

const BANK_SLUGS = new Set(['banks', 'exchanges', 'wallets', 'insurance-offices', 'cat-mx6xiida']);
const EDUCATION_SLUGS = new Set([
  'universities', 'schools', 'language-institutes', 'vocational-training',
  'technical-training', 'educational-courses', 'e-learning-centers', 'driving-schools',
  'colleges', 'higher-institutes',
]);
const HOSPITAL_SLUGS = new Set([
  'hospitals', 'clinics', 'pharmacies', 'laboratories', 'dental-centers',
  'radiology-centers', 'physiotherapy', 'medical-rehab', 'nutrition-centers',
  'alternative-medicine', 'optics-hearing', 'hearing-centers', 'medical-centers',
]);
const AUTO_SERVICE_SLUGS = new Set([
  'car-dealerships', 'car-parts', 'car-rental', 'oil-change', 'cat-my0uwnfm',
  'car-maintenance', 'car-inspection', 'car-electrical', 'car-mechanics',
  'workshops-auto-electric', 'workshops-auto-mechanic', 'workshops-body-paint',
  'car-accessories', 'car-wash', 'fuel-stations',
  'motorcycle-dealerships', 'motorcycle-parts', 'car-market', 'car-auction',
]);

const getCategoryTabIcon = (slugRaw: string) => {
  const s = String(slugRaw || '').toLowerCase();
  if (s === 'banks') return Landmark;
  if (s === 'exchanges') return Coins;
  if (s === 'wallets') return Wallet;
  if (s === 'insurance-offices') return ShieldCheck;
  if (s.startsWith('universities')) return GraduationCap;
  if (s.startsWith('schools')) return School;
  if (s.includes('institute') || s.includes('training') || s.includes('course') || s.includes('learning')) return BookOpen;
  if (s === 'driving-schools') return Car;
  if (s.startsWith('hospitals')) return Hospital;
  if (s === 'clinics' || s === 'dental-centers' || s === 'medical-rehab') return Stethoscope;
  if (s === 'pharmacies') return Pill;
  if (s === 'laboratories' || s === 'radiology-centers') return Microscope;
  if (s === 'optics-hearing' || s === 'hearing-centers') return Glasses;
  if (s.includes('cafe')) return Coffee;
  if (s === 'buffets') return UtensilsCrossed;
  if (s.startsWith('restaurants') || s === 'bakeries' || s === 'sweets-shops') return Utensils;
  if (s === 'car-dealerships' || s === 'car-market' || s === 'car-auction') return Car;
  if (s === 'car-parts' || s === 'motorcycle-parts' || s === 'car-accessories') return Cog;
  if (s === 'car-rental') return KeyRound;
  if (s === 'oil-change' || s === 'cat-my0uwnfm') return Disc;
  if (s === 'fuel-stations') return Fuel;
  if (s.includes('car-') || s.includes('workshops-')) return Wrench;
  if (s.startsWith('transport') || s === 'shipping-delivery') return Truck;
  if (s.startsWith('factories') || s.endsWith('-factories')) return Factory;
  return Wrench;
};

const normText = (s: string) =>
  String(s || '')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .trim();

const rowLabel = (biz: DirectoryBoardRow, track: CompetitionTrack) => {
  if (track === 'quality') return biz.reviews_count === 0 ? 'بدون تقييم' : 'قيد الترتيب';
  if (track === 'views') return '0 مشاهدة';
  return 'نمو ثابت';
};

const formatDeltaArabic = (delta: number) => {
  const abs = Math.abs(delta);
  if (delta > 0) {
    if (abs === 1) return 'تقدم مركزاً';
    if (abs === 2) return 'تقدم مركزين';
    return abs <= 10 ? `تقدم ${abs} مراكز` : `تقدم ${abs} مركزاً`;
  }
  if (abs === 1) return 'تراجع مركزاً';
  if (abs === 2) return 'تراجع مركزين';
  return abs <= 10 ? `تراجع ${abs} مراكز` : `تراجع ${abs} مركزاً`;
};

export const SpecializedDirectoryView: React.FC<Props> = ({ mode, embedded = false, initialCategorySlug }) => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialCat = searchParams.get('category') || initialCategorySlug || 'all';
  const initialTrack = (searchParams.get('track') as CompetitionTrack) || 'quality';

  const [sections, setSections] = useState<CommunitySection[]>(() => getCachedCommunitySections());
  const [categories, setCategories] = useState<any[]>([]);
  const [rows, setRows] = useState<DirectoryBoardRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [track, setTrack] = useState<CompetitionTrack>(
    ['quality', 'growth', 'views'].includes(initialTrack) ? initialTrack : 'quality'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCatId, setSelectedCatId] = useState(initialCat);
  const [governorate, setGovernorate] = useState('all');
  const [cityFilter, setCityFilter] = useState('all');
  const [filterOpen, setFilterOpen] = useState(false);

  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [factoryProfiles, setFactoryProfiles] = useState<Map<string, { production_capacity?: string; distribution_cities?: string }>>(new Map());
  const [transportRoutesMap, setTransportRoutesMap] = useState<Map<string, Array<{ origin_city: string; destination_city: string }>>>(new Map());
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareNotice, setCompareNotice] = useState<string | null>(null);

  const sectionId = mode;

  useEffect(() => {
    fetchCommunitySections().then(setSections).catch(() => {});
    const onSec = () => setSections(getCachedCommunitySections());
    window.addEventListener(SECTIONS_UPDATED_EVENT, onSec);
    return () => window.removeEventListener(SECTIONS_UPDATED_EVENT, onSec);
  }, []);

  useEffect(() => {
    setCompareIds([]);
    setCompareNotice(null);
    setSelectedCatId(searchParams.get('category') || initialCategorySlug || 'all');
  }, [mode, initialCategorySlug, searchParams]);

  const sectionVisible = useMemo(() => isSectionVisible(sectionId, sections), [sectionId, sections]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [catsRes, boardRes] = await Promise.all([
        supabase
          .from('categories')
          .select('id, name, slug, icon, sort_order, is_active, parent_id')
          .eq('is_active', true)
          .order('sort_order', { ascending: true }),
        supabase.rpc('get_specialized_directory_board', {
          p_mode: mode,
          p_track: track,
          p_category_id: null,
          p_governorate: null,
          p_search: null,
        }),
      ]);

      if (catsRes.error) throw catsRes.error;
      if (boardRes.error) throw boardRes.error;

      setCategories(catsRes.data || []);
      const normalizedRows: DirectoryBoardRow[] = (boardRes.data || []).map((r: any) => ({
        ...r,
        avg_rating: Number(r.avg_rating || 0),
        reviews_count: Number(r.reviews_count || 0),
        qualified_views_window: Number(r.qualified_views_window || 0),
        total_views_count: Number(r.total_views_count || 0),
        engagements_window: Number(r.engagements_window || 0),
        growth_score: Number(r.growth_score || 0),
        products_count: Number(r.products_count || 0),
        sample_products: Array.isArray(r.sample_products) ? r.sample_products : [],
        offers_count: Number(r.offers_count || 0),
        services_count: Number(r.services_count || 0),
        sample_services: Array.isArray(r.sample_services) ? r.sample_services : [],
        total_in_category: Number(r.total_in_category || 0),
        min_reviews_for_rank: Number(r.min_reviews_for_rank || 3),
        views_window_days: Number(r.views_window_days || 30),
        growth_window_days: Number(r.growth_window_days || 7),
      }));
      setRows(normalizedRows);
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذر تحميل بيانات الدليل حالياً');
    } finally {
      setLoading(false);
    }
  }, [mode, track]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const directoryCategories = useMemo(() => {
    const usedCatIds = new Set(rows.map((r) => r.category_id).filter(Boolean));
    return categories.filter((c) => {
      if (usedCatIds.has(c.id)) return true;
      const slug = String(c.slug || '').toLowerCase();
      const parentSlug = String(catById.get(c.parent_id)?.slug || '').toLowerCase();
      const nameN = normText(c.name || '');
      if (mode === 'factories') {
        return FACTORY_SLUGS.has(slug) || slug.startsWith('factories-') || slug.endsWith('-factories') || parentSlug === 'factories' || nameN.includes('مصنع') || nameN.includes('مصانع');
      }
      if (mode === 'banks') {
        return BANK_SLUGS.has(slug) || parentSlug === 'main-finance' || /بنك|مصرف|صراف|محفظ|تامين/.test(nameN);
      }
      if (mode === 'education' || mode === 'universities' || mode === 'schools') {
        return EDUCATION_SLUGS.has(slug) || parentSlug === 'main-education' || slug.startsWith('universities-') || slug.startsWith('schools-') || /جامع|مدرس|معهد|تدريب|تعليم|اكاديمي/.test(nameN);
      }
      if (mode === 'hospitals') {
        return HOSPITAL_SLUGS.has(slug) || slug.startsWith('hospitals-') || parentSlug === 'main-health' || /مستشف|عياد|صيدل|مختبر|اسنان|اشعه|بصريات|علاج طبيعي|مركز طبي|مجمع طبي|مستوصف/.test(nameN);
      }
      if (mode === 'restaurants') {
        return RESTAURANT_SLUGS.has(slug) || slug.startsWith('restaurants-') || parentSlug === 'restaurants' || /مطعم|مطاعم|كافيه|مقاهي|مشويات|مطبخ|بوفيه|مخبز|حلوي/.test(nameN);
      }
      if (mode === 'auto-services') {
        return AUTO_SERVICE_SLUGS.has(slug) || /معرض سيار|معارض سيار|قطع غيار|تاجير سيار|بنشر|بناشر|تغيير زيوت|اطارات|سمكر|ميكانيك|كهرباء سيار|فحص سيار|زينه سيار|غسيل سيار|محطات الوقود|دراجات/.test(nameN);
      }
      if (mode === 'transport') {
        return (TRANSPORT_SLUGS.has(slug) || slug.startsWith('transport-') || parentSlug === 'transport' || slug === 'shipping-delivery') && !AUTO_SERVICE_SLUGS.has(slug);
      }
      return (
        !AUTO_SERVICE_SLUGS.has(slug) &&
        (WORKSHOP_SLUGS.has(slug) ||
          slug.startsWith('workshops-') ||
          parentSlug.startsWith('workshops') ||
          /ورشه|ورش|نجار|مناجر|المنيوم|تكييف|تبريد|صيانه/.test(nameN))
      );
    });
  }, [categories, rows, mode, catById]);

  const countsByCat = useMemo(() => {
    const map = new Map<string, number>();
    rows.forEach((r) => {
      if (r.category_id) map.set(r.category_id, (map.get(r.category_id) || 0) + 1);
    });
    return map;
  }, [rows]);

  const cityOptions = useMemo(() => {
    const unique = Array.from(new Set(rows.map((r) => String(r.city || '').trim()).filter(Boolean)));
    return [{ value: 'all', label: 'كل المدن' }, ...unique.map((c) => ({ value: c, label: c }))];
  }, [rows]);

  const filteredRows = useMemo(() => {
    let list = [...rows];

    if (selectedCatId !== 'all') {
      list = list.filter((r) => r.category_id === selectedCatId || r.category_slug === selectedCatId);
    }

    if (governorate !== 'all') {
      list = list.filter((r) => matchesGovernorate(`${r.city} ${r.address}`, governorate));
    }

    if (cityFilter !== 'all') {
      const cNorm = normText(cityFilter);
      list = list.filter((r) => normText(r.city) === cNorm);
    }

    if (searchQuery.trim()) {
      list = list.filter((r) => {
        const hay = `${r.name} ${r.description || ''} ${r.city} ${r.address} ${r.sub_category} ${r.category_name} ${r.sample_products.join(' ')} ${r.sample_services.join(' ')}`;
        return matchesArabicSearch(hay, searchQuery);
      });
    }

    return list;
  }, [rows, selectedCatId, governorate, cityFilter, searchQuery]);

  const sponsoredRows = useMemo(() => filteredRows.filter((r) => r.is_sponsored), [filteredRows]);

  const settingsMeta = useMemo(() => {
    const first = rows[0];
    return {
      minReviews: first?.min_reviews_for_rank ?? 3,
      viewsDays: first?.views_window_days ?? 30,
      growthDays: first?.growth_window_days ?? 7,
    };
  }, [rows]);

  useEffect(() => {
    const ids = rows.map((r) => r.business_id).filter(Boolean);
    if (ids.length === 0) return;
    if (mode === 'factories') {
      supabase
        .from('businesses')
        .select('id, commercial_profile')
        .in('id', ids)
        .then(({ data }) => {
          const map = new Map<string, any>();
          (data || []).forEach((b: any) => {
            if (b.commercial_profile) map.set(b.id, b.commercial_profile);
          });
          setFactoryProfiles(map);
        });
    } else if (mode === 'transport') {
      supabase
        .from('business_transport_routes')
        .select('business_id, origin_city, destination_city')
        .in('business_id', ids)
        .eq('is_active', true)
        .then(({ data }) => {
          const map = new Map<string, Array<{ origin_city: string; destination_city: string }>>();
          (data || []).forEach((rt: any) => {
            const arr = map.get(rt.business_id) || [];
            arr.push({ origin_city: rt.origin_city, destination_city: rt.destination_city });
            map.set(rt.business_id, arr);
          });
          setTransportRoutesMap(map);
        });
    }
  }, [mode, rows]);

  const compareItems = useMemo<DirectoryComparisonItem[]>(() => {
    const map = new Map(rows.map((r) => [r.business_id, r]));
    return compareIds
      .map((id) => map.get(id))
      .filter((r): r is DirectoryBoardRow => Boolean(r))
      .map((r) => ({
        id: r.business_id,
        name: r.name,
        logo_url: r.logo_url,
        category_name: r.category_name || r.sub_category,
        city: r.city,
        address: r.address,
        description: r.description,
        phone: r.phone,
        whatsapp: r.whatsapp,
        current_rank: r.current_rank,
        previous_rank: r.previous_rank,
        rank_delta: r.rank_delta,
        movement_status: r.movement_status,
        is_qualified: r.is_qualified,
        min_reviews_for_rank: r.min_reviews_for_rank,
        avg_rating: r.avg_rating,
        reviews_count: r.reviews_count,
        qualified_views_window: r.qualified_views_window,
        views_window_days: r.views_window_days,
        engagements_window: r.engagements_window,
        services_count: r.services_count,
        sample_services: r.sample_services,
        products_count: r.products_count,
        sample_products: r.sample_products,
      }));
  }, [compareIds, rows]);

  const toggleCompare = (row: DirectoryBoardRow) => {
    setCompareNotice(null);
    setCompareIds((prev) => {
      if (prev.includes(row.business_id)) {
        return prev.filter((id) => id !== row.business_id);
      }
      if (prev.length >= 4) {
        setCompareNotice('الحد الأقصى للمقارنة هو 4 منشآت في المرة الواحدة.');
        return prev;
      }
      if (prev.length > 0) {
        const firstRow = rows.find((r) => r.business_id === prev[0]);
        if (firstRow && firstRow.category_id !== row.category_id) {
          setCompareNotice('المقارنة متاحة فقط بين المنشآت العاملة في التخصص نفسه لضمان عدالة المقارنة.');
          return prev;
        }
      }
      return [...prev, row.business_id];
    });
  };

  const activeFiltersCount =
    (selectedCatId !== 'all' ? 1 : 0) +
    (governorate !== 'all' ? 1 : 0) +
    (cityFilter !== 'all' ? 1 : 0);

  const handleBack = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate('/');
  };

  const pageTitle =
    mode === 'factories'
      ? 'دليل المصانع والمنافسة'
      : mode === 'transport'
        ? 'دليل النقل والشحن'
        : mode === 'restaurants'
          ? 'دليل المطاعم والكافيهات'
          : mode === 'banks'
            ? 'دليل البنوك والخدمات المالية'
            : mode === 'education' || mode === 'universities' || mode === 'schools'
              ? 'دليل التعليم (الجامعات · المدارس · المعاهد)'
              : mode === 'hospitals'
                ? 'الدليل الطبي والمستشفيات'
                : mode === 'auto-services'
                  ? 'دليل السيارات وخدماتها'
                  : 'دليل الورش والخدمات';
  const pageSubtitle =
    mode === 'factories'
      ? 'ساحة المنافسة بين المصانع اليمنية حسب التخصص والجودة والنمو'
      : mode === 'transport'
        ? 'مقارنة شركات النقل والشحن والتوصيل حسب التقييم والأداء'
        : mode === 'restaurants'
          ? 'المطاعم والبوفيهات والكافيهات والمخابز حسب التقييم الحقيقي'
          : mode === 'banks'
            ? 'البنوك وشركات الصرافة والمحافظ الإلكترونية ومكاتب التأمين'
            : mode === 'education' || mode === 'universities' || mode === 'schools'
              ? 'الجامعات والمدارس والمعاهد ومراكز التدريب حسب الجودة والتقييم'
              : mode === 'hospitals'
                ? 'المستشفيات والعيادات والصيدليات والمختبرات والمراكز الطبية'
                : mode === 'auto-services'
                  ? 'معارض السيارات، قطع الغيار، التأجير، البناشرة والزيوت وورش السيارات'
                  : 'قارن بين الورش الفنية حسب التخصص والتقييم والأداء الحقيقي';
  const HeaderIcon =
    mode === 'factories' ? Factory
      : mode === 'transport' ? Truck
      : mode === 'restaurants' ? Utensils
      : mode === 'banks' ? Landmark
      : mode === 'education' || mode === 'universities' ? GraduationCap
      : mode === 'schools' ? School
      : mode === 'hospitals' ? Stethoscope
      : mode === 'auto-services' ? Cog
      : Wrench;

  const trackTitle =
    track === 'quality' ? 'الأعلى تقييماً' : track === 'growth' ? 'الأكثر نمواً' : 'الأكثر مشاهدة';

  const trackExplanation =
    track === 'quality'
      ? `الترتيب الطبيعي حسب متوسط التقييم الحقيقي داخل التخصص • يشترط ${settingsMeta.minReviews} تقييمات فأكثر لاعتماد المركز.`
      : track === 'growth'
        ? `الترتيب حسب تحسن المشاهدات والتفاعل والتقييم خلال آخر ${settingsMeta.growthDays} أيام مقارنة بالفترة السابقة.`
        : `الترتيب حسب المشاهدات الحقيقية المؤهلة خلال آخر ${settingsMeta.viewsDays} يوماً (دون تكرار مصطنع).`;

  const renderMovementBadge = (row: DirectoryBoardRow) => {
    if (row.movement_status === 'up' && (row.rank_delta ?? 0) > 0) {
      return (
        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[9px] font-extrabold truncate">
          <TrendingUp size={9.5} className="shrink-0" />
          <span className="truncate">{formatDeltaArabic(row.rank_delta!)}</span>
        </span>
      );
    }
    if (row.movement_status === 'down' && (row.rank_delta ?? 0) < 0) {
      return (
        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[9px] font-extrabold truncate">
          <TrendingDown size={9.5} className="shrink-0" />
          <span className="truncate">{formatDeltaArabic(row.rank_delta!)}</span>
        </span>
      );
    }
    if (row.movement_status === 'same') {
      return (
        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-700 text-[9px] font-bold truncate">
          <Minus size={9.5} className="shrink-0" />
          <span className="truncate">حافظ على مركزه</span>
        </span>
      );
    }
    if (row.movement_status === 'new') {
      return (
        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[9px] font-extrabold truncate">
          <Sparkles size={9.5} className="shrink-0" />
          <span className="truncate">{mode === 'factories' ? 'دخل المنافسة' : 'دخلت المنافسة'}</span>
        </span>
      );
    }
    if (row.movement_status === 'unqualified') {
      if (track === 'quality' && row.reviews_count === 0) {
        return (
          <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-gray-100 border border-gray-200 text-gray-500 text-[9px] font-semibold truncate">
            بانتظار أول تقييم
          </span>
        );
      }
      return (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-gray-100 border border-gray-200 text-gray-600 text-[9px] font-semibold truncate">
          {track === 'quality'
            ? `يتطلب ${row.min_reviews_for_rank} تقييمات`
            : 'لا نشاط كافٍ بالفترة'}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-600 text-[9px] font-semibold truncate">
        في المنافسة
      </span>
    );
  };

  return (
    <div className="yr-commercial-light min-h-screen bg-[#F2F3F5] text-[#111827] pb-28 font-['Cairo',sans-serif]" dir="rtl">
      {!embedded && (
        <header className="sticky top-0 z-30 bg-[#FFFFFF] border-b border-[#E01923]/30">
          <div className="max-w-5xl mx-auto px-3 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={handleBack}
                aria-label="رجوع"
                className="w-9 h-9 rounded-full bg-[#E01923] hover:bg-[#C4141D] flex items-center justify-center text-white active:scale-95 transition shrink-0 shadow-xs"
              >
                <ArrowRight size={18} />
              </button>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-black text-[#111827] truncate">{pageTitle}</h1>
                <p className="text-[10px] text-[#6B7280] truncate">{pageSubtitle}</p>
              </div>
            </div>
            <div className="w-9 h-9 rounded-full bg-[#F2F3F5] flex items-center justify-center text-[#E01923] shrink-0">
              <HeaderIcon size={19} />
            </div>
          </div>
        </header>
      )}

      <div className="max-w-5xl mx-auto">
        <MarketSponsorSlot section={sectionId} />

        {/* شريط البحث + التخصصات + المسارات الثلاثة المستقلة */}
        <div className="px-3 pt-2.5 pb-2.5 bg-[#FFFFFF] border-b border-[#E5E7EB] space-y-2.5">
          <XSearchFilterBar
            theme="light"
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            placeholder={
              mode === 'banks' ? 'ابحث باسم البنك، الصرافة، المحفظة، أو المدينة...' : mode === 'education' ? 'ابحث باسم الجامعة، المدرسة، المعهد، أو المدينة...' : mode === 'auto-services' ? 'ابحث عن معرض، محل قطع غيار، تأجير، بنشر، أو ورشة...' : mode === 'factories'
                ? 'ابحث باسم المصنع، النشاط، المنتج، المحافظة أو المدينة...'
                : mode === 'transport'
                  ? 'ابحث باسم شركة النقل، الخدمة، الخط، أو المدينة...'
                  : mode === 'restaurants'
                    ? 'ابحث باسم المطعم، نوع المأكولات، الصنف، أو المدينة...'
                    : mode === 'universities'
                      ? 'ابحث باسم الجامعة، الكلية، التخصص، أو المدينة...'
                      : mode === 'schools'
                        ? 'ابحث باسم المدرسة، المرحلة الدراسية، أو المدينة...'
                        : mode === 'hospitals'
                          ? 'ابحث باسم المستشفى، العيادة، التخصص الطبي، أو المدينة...'
                          : 'ابحث باسم الورشة، نوع الخدمة، التخصص، أو المدينة...'
            }
            activeFiltersCount={activeFiltersCount}
            onOpenFilter={() => setFilterOpen(true)}
            sectionIcon={<HeaderIcon size={18} className="text-[#E01923]" />}
            trackingSection={sectionId}
            trackingGovernorate={governorate}
            trackingResultsCount={filteredRows.length}
          />

          {/* مسارات المنافسة الثلاثة المستقلة */}
          <div className="grid grid-cols-3 gap-1.5 bg-[#F2F3F5] p-1 rounded-2xl">
            <button
              type="button"
              onClick={() => setTrack('quality')}
              className={`py-2 px-2 rounded-xl text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1 transition ${
                track === 'quality' ? 'bg-[#E01923] text-white shadow-xs' : 'text-[#374151] hover:bg-white/70'
              }`}
            >
              <Trophy size={13} />
              <span>الأعلى تقييماً</span>
            </button>
            <button
              type="button"
              onClick={() => setTrack('growth')}
              className={`py-2 px-2 rounded-xl text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1 transition ${
                track === 'growth' ? 'bg-[#E01923] text-white shadow-xs' : 'text-[#374151] hover:bg-white/70'
              }`}
            >
              <TrendingUp size={13} />
              <span>الأكثر نمواً</span>
            </button>
            <button
              type="button"
              onClick={() => setTrack('views')}
              className={`py-2 px-2 rounded-xl text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1 transition ${
                track === 'views' ? 'bg-[#E01923] text-white shadow-xs' : 'text-[#374151] hover:bg-white/70'
              }`}
            >
              <Eye size={13} />
              <span>الأكثر مشاهدة</span>
            </button>
          </div>

          <div className="flex items-start gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#F9FAFB] border border-gray-200 text-[10.5px] text-[#4B5563]">
            <Info size={13} className="text-[#E01923] shrink-0 mt-0.5" />
            <span>{trackExplanation}</span>
          </div>

          {/* شريط التخصصات */}
          <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar pt-0.5">
            <button
              type="button"
              onClick={() => setSelectedCatId('all')}
              className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition ${
                selectedCatId === 'all' ? 'bg-[#E01923] text-white' : 'bg-[#F2F3F5] text-[#111827]'
              }`}
            >
              كل التخصصات ({rows.length})
            </button>
            {directoryCategories.map((cat) => {
              const cnt = countsByCat.get(cat.id) || 0;
              const active = selectedCatId === cat.id || selectedCatId === cat.slug;
              const TabIcon = getCategoryTabIcon(cat.slug);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCatId(active ? 'all' : cat.id)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap inline-flex items-center gap-1.5 transition ${
                    active ? 'bg-[#E01923] text-white' : 'bg-[#F2F3F5] text-[#111827]'
                  }`}
                >
                  <TabIcon size={12.5} className={active ? 'text-white shrink-0' : 'text-[#E01923] shrink-0'} />
                  <span>{cat.name}</span>
                  {cnt > 0 ? <span>({cnt})</span> : null}
                </button>
              );
            })}
          </div>

          {compareNotice && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-bold">
              <span>{compareNotice}</span>
              <button type="button" onClick={() => setCompareNotice(null)} className="shrink-0">
                <X size={14} />
              </button>
            </div>
          )}
        </div>

        <AdBanner section={sectionId} slot="slot_1" className="border-b border-[#E5E7EB]" />

        {/* مساحة مستقلة للمنشآت المعلنة (دون خلطها بالترتيب العضوي) */}
        {sectionVisible && !loading && sponsoredRows.length > 0 && (
          <section className="px-2.5 pt-2.5">
            <div className="bg-white rounded-2xl border border-amber-200 p-2.5 space-y-2 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-black text-[#111827]">
                  <Sparkles size={13} className="text-amber-500" />
                  ظهور مدفوع مستقل (إعلانات)
                </span>
                <span className="text-[9.5px] font-bold text-[#6B7280]">لا يؤثر على الترتيب الطبيعي</span>
              </div>
              <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar pb-0.5">
                {sponsoredRows.map((sp) => (
                  <button
                    key={`sp-${sp.business_id}`}
                    type="button"
                    onClick={() => navigate(`/business-page/${sp.business_id}`)}
                    className="min-w-[185px] max-w-[220px] text-right p-2 rounded-xl bg-amber-50/60 border border-amber-200 hover:border-amber-400 flex items-center gap-2 shrink-0 transition"
                  >
                    <div className="w-9 h-9 rounded-xl bg-white border border-amber-200 overflow-hidden shrink-0 flex items-center justify-center">
                      {sp.logo_url ? (
                        <img src={sp.logo_url} alt={sp.name} className="w-full h-full object-contain p-0.5" />
                      ) : (
                        <HeaderIcon size={16} className="text-[#E01923]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1">
                        <span className="text-[11px] font-black text-[#111827] truncate">{sp.name}</span>
                        <span className="px-1.5 rounded-full bg-[#FACC15] text-[#E01923] text-[8px] font-black shrink-0">
                          إعلان
                        </span>
                      </div>
                      <p className="text-[9.5px] text-[#6B7280] truncate">{sp.category_name || sp.city}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* شبكة البطاقات المصغّرة: بطاقتان في الجوال، 3 في التابلت، 4 في الكمبيوتر */}
        <div className="px-2.5 pt-2.5">
          {!sectionVisible ? (
            <div className="py-12 text-center bg-[#FFFFFF] rounded-2xl p-6 space-y-2">
              <p className="text-sm font-black text-[#111827]">هذا الدليل مخفي مؤقتاً من الإدارة العامة</p>
            </div>
          ) : errorMsg ? (
            <div className="py-10 text-center bg-[#FFFFFF] rounded-2xl p-6 space-y-2">
              <p className="text-sm font-black text-[#E01923]">تعذر تحميل بيانات المنافسة</p>
              <p className="text-xs text-[#6B7280]">{errorMsg}</p>
              <button
                type="button"
                onClick={() => void loadData()}
                className="px-4 py-1.5 rounded-full bg-[#E01923] text-white text-xs font-bold"
              >
                إعادة المحاولة
              </button>
            </div>
          ) : loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-60 rounded-2xl bg-[#FFFFFF] animate-pulse" />
              ))}
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="py-12 text-center bg-[#FFFFFF] rounded-2xl p-6 space-y-2">
              <HeaderIcon size={30} className="mx-auto text-[#E01923]" />
              <p className="text-sm font-black text-[#111827]">
                {mode === 'factories' ? 'لا توجد مصانع مطابقة حالياً' : mode === 'transport' ? 'لا توجد شركات نقل مطابقة حالياً' : mode === 'restaurants' ? 'لا توجد مطاعم مطابقة حالياً' : mode === 'universities' ? 'لا توجد جامعات مطابقة حالياً' : mode === 'schools' ? 'لا توجد مدارس مطابقة حالياً' : mode === 'hospitals' ? 'لا توجد مستشفيات أو مراكز طبية مطابقة حالياً' : 'لا توجد ورش أو خدمات مطابقة حالياً'}
              </p>
              <p className="text-xs text-[#6B7280]">جرّب إزالة بعض الفلاتر أو البحث باسم منتج أو تخصص آخر.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
              {filteredRows.map((biz) => {
                const isCompared = compareIds.includes(biz.business_id);
                return (
                  <article
                    key={biz.business_id}
                    onClick={() => navigate(`/business-page/${biz.business_id}`)}
                    className="bg-[#FFFFFF] rounded-2xl shadow-[0_2px_10px_rgba(15,23,42,0.06)] hover:shadow-[0_6px_16px_rgba(224,25,35,0.12)] overflow-hidden flex flex-col justify-between cursor-pointer transition border border-gray-100 hover:border-[#E01923]/25"
                  >
                    {/* صورة الغلاف المصغّرة (نفس حجم منشآت مميزة) */}
                    <div className="relative h-24 sm:h-28 bg-[#F8FAFC] overflow-hidden border-b border-gray-100">
                      {biz.cover_url || biz.logo_url ? (
                        <img
                          src={biz.cover_url || biz.logo_url || ''}
                          alt={biz.name}
                          loading="lazy"
                          className={`w-full h-full ${biz.cover_url ? 'object-cover' : 'object-contain p-3 bg-white'}`}
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-[#F2F3F5]">
                          <HeaderIcon size={30} className="text-[#E01923]/40" />
                        </div>
                      )}

                      {/* شارة المركز الحالي */}
                      <div className="absolute top-1.5 right-1.5">
                        {biz.current_rank ? (
                          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[#E01923] text-white text-[9.5px] font-black shadow-xs">
                            <Trophy size={9} />
                            #{biz.current_rank}
                            {biz.total_in_category > 0 ? `/${biz.total_in_category}` : ''}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-black/70 text-white text-[8.5px] font-bold">
                            {rowLabel(biz, track)}
                          </span>
                        )}
                      </div>

                      {biz.is_sponsored && (
                        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-full bg-[#FACC15] text-[#E01923] text-[8.5px] font-black flex items-center gap-0.5 shadow-xs">
                          <Sparkles size={8} />
                          إعلان
                        </span>
                      )}
                    </div>

                    {/* محتوى البطاقة المصغرة */}
                    <div className="p-2 sm:p-2.5 flex-1 flex flex-col justify-between gap-1.5">
                      {/* الشعار + الاسم + التخصص */}
                      <div className="flex items-start gap-1.5">
                        <div className="w-9 h-9 rounded-xl bg-white border border-gray-200 overflow-hidden shrink-0 flex items-center justify-center">
                          {biz.logo_url ? (
                            <img src={biz.logo_url} alt={biz.name} loading="lazy" className="w-full h-full object-contain p-0.5" />
                          ) : (
                            <HeaderIcon size={16} className="text-[#E01923]" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1 min-w-0">
                            <h3 className="text-[11.5px] sm:text-xs font-black text-[#111827] truncate">{biz.name}</h3>
                            {biz.is_verified && <VerifiedBadge type={(biz.badge_type as any) || 'blue'} size={11} />}
                          </div>
                          <p className="text-[9.5px] font-bold text-[#E01923] truncate">
                            {biz.category_name || biz.sub_category || (mode === 'factories' ? 'منشأة صناعية' : mode === 'transport' ? 'نقل ولوجستيات' : mode === 'restaurants' ? 'مطاعم ومأكولات' : mode === 'universities' ? 'تعليم عالي وجامعات' : mode === 'schools' ? 'مدارس وتعليم' : mode === 'hospitals' ? 'رعاية طبية ومستشفيات' : 'ورشة / خدمات')}
                          </p>
                        </div>
                      </div>

                      {/* الخمس نجوم الحمراء + التقييم + عدد التقييمات + المشاهدات */}
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1 min-w-0">
                          <span className="inline-flex items-center gap-[1px] shrink-0">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <Star
                                key={n}
                                size={9}
                                className={
                                  biz.reviews_count > 0 && n <= Math.round(biz.avg_rating)
                                    ? 'fill-[#E01923] text-[#E01923]'
                                    : 'fill-[#E5E7EB] text-[#E5E7EB]'
                                }
                              />
                            ))}
                          </span>
                          <span className="text-[10px] font-black text-[#111827] tabular-nums">
                            {biz.reviews_count > 0 ? biz.avg_rating.toFixed(1) : 'جديد'}
                          </span>
                          <span className="text-[9.5px] text-[#6B7280] tabular-nums">({biz.reviews_count})</span>
                        </div>

                        <span className="inline-flex items-center gap-0.5 text-[9.5px] text-[#6B7280] font-bold shrink-0 tabular-nums">
                          <Eye size={10} className="text-[#6B7280]" />
                          {biz.qualified_views_window}
                        </span>
                      </div>

                      {/* الموقع + حركة الترتيب */}
                      <div className="flex items-center justify-between gap-1 text-[9.5px] text-[#6B7280]">
                        <span className="inline-flex items-center gap-0.5 truncate">
                          <MapPin size={9.5} className="text-[#E01923] shrink-0" />
                          <span className="truncate">{biz.city || 'اليمن'}</span>
                        </span>
                        <div className="max-w-[58%] shrink-0">{renderMovementBadge(biz)}</div>
                      </div>

                      {/* سطر المنتجات / الخدمات المختصر */}
                      <div className="flex items-center gap-1 text-[9.5px] pt-1 border-t border-gray-100">
                        {mode === 'factories' ? (
                          <span className="inline-flex items-center gap-1 text-[#374151] font-bold truncate">
                            <Package size={10} className="text-[#E01923] shrink-0" />
                            <span className="truncate">
                              {biz.products_count > 0
                                ? `${biz.products_count} منتج${biz.sample_products[0] ? `: ${biz.sample_products[0]}` : ''}`
                                : 'لا توجد منتجات بعد'}
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#374151] font-bold truncate">
                            <Wrench size={10} className="text-[#E01923] shrink-0" />
                            <span className="truncate">
                              {biz.services_count > 0
                                ? `${biz.services_count} خدمة: ${biz.sample_services[0] || ''}`
                                : biz.sub_category || (mode === 'universities' || mode === 'schools' ? 'خدمات تعليمية' : mode === 'hospitals' ? 'خدمات طبية' : 'خدمات فنية')}
                            </span>
                          </span>
                        )}
                        {biz.offers_count > 0 && (
                          <span className="px-1.5 py-0.2 rounded-full bg-[#FACC15] text-[#E01923] text-[8.5px] font-black shrink-0 inline-flex items-center gap-0.5">
                            <BadgePercent size={8} />
                            {biz.offers_count}
                          </span>
                        )}
                      </div>

                      {mode === 'factories' && (factoryProfiles.get(biz.business_id)?.production_capacity || factoryProfiles.get(biz.business_id)?.distribution_cities) && (
                        <p className="text-[9.5px] text-[#4B5563] truncate">
                          {[
                            factoryProfiles.get(biz.business_id)?.production_capacity ? `القدرة: ${factoryProfiles.get(biz.business_id)?.production_capacity}` : '',
                            factoryProfiles.get(biz.business_id)?.distribution_cities ? `التوزيع: ${factoryProfiles.get(biz.business_id)?.distribution_cities}` : '',
                          ].filter(Boolean).join(' • ')}
                        </p>
                      )}
                      {mode === 'transport' && (transportRoutesMap.get(biz.business_id)?.length || 0) > 0 && (
                        <p className="text-[9.5px] text-[#E01923] font-bold truncate">
                          {(transportRoutesMap.get(biz.business_id) || []).slice(0, 2).map((rt) => `${rt.origin_city} ← ${rt.destination_city}`).join(' • ')}
                        </p>
                      )}

                      {/* أزرار البطاقة (مطابقة لروح الصورة المرجعية) */}
                      <div className="space-y-1 pt-0.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/business-page/${biz.business_id}`);
                          }}
                          className="w-full py-1.5 px-2 rounded-full bg-[#E01923] hover:bg-[#C4141D] text-white text-[10.5px] font-extrabold flex items-center justify-center gap-1 transition"
                        >
                          <ChevronLeft size={12} />
                          <span>{mode === 'banks' ? 'تفاصيل المنشأة المالية' : mode === 'education' ? 'صفحة المؤسسة التعليمية' : mode === 'auto-services' ? 'التفاصيل والخدمات' : mode === 'factories' ? 'تفاصيل المصنع' : mode === 'transport' ? 'تفاصيل الشركة' : mode === 'restaurants' ? 'صفحة المطعم' : mode === 'universities' ? 'صفحة الجامعة' : mode === 'schools' ? 'صفحة المدرسة' : mode === 'hospitals' ? 'صفحة المستشفى' : 'تفاصيل الورشة'}</span>
                        </button>

                        <div className={`grid gap-1 ${mode !== 'factories' && biz.phone ? 'grid-cols-2' : 'grid-cols-1'}`}>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleCompare(biz);
                            }}
                            className={`py-1 px-2 rounded-full text-[10px] font-bold inline-flex items-center justify-center gap-1 transition ${
                              isCompared
                                ? 'bg-[#111827] text-white'
                                : 'bg-[#F2F3F5] hover:bg-[#E5E7EB] text-[#111827]'
                            }`}
                          >
                            {isCompared ? <Check size={10} /> : <ArrowLeftRight size={10} className="text-[#E01923]" />}
                            <span>{isCompared ? 'مختارة' : 'قارن'}</span>
                          </button>

                          {mode !== 'factories' && biz.phone && (
                            <a
                              href={`tel:${biz.phone}`}
                              onClick={(e) => e.stopPropagation()}
                              className="py-1 px-2 rounded-full bg-[#F2F3F5] hover:bg-[#E5E7EB] text-[#111827] text-[10px] font-bold inline-flex items-center justify-center gap-1 transition"
                            >
                              <Phone size={10} className="text-[#E01923]" />
                              <span>اتصل</span>
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* شريط المقارنة العائم */}
      {compareItems.length > 0 && (
        <div className="fixed bottom-16 sm:bottom-4 left-3 right-3 z-40 max-w-2xl mx-auto">
          <div className="bg-[#111827] text-white rounded-2xl px-3.5 py-2.5 shadow-xl flex items-center justify-between gap-2 border border-white/10">
            <div className="min-w-0">
              <p className="text-xs font-black truncate">
                المقارنة ({compareItems.length}/4): {compareItems.map((i) => i.name).join(' • ')}
              </p>
              <p className="text-[10px] text-gray-300">
                {compareItems.length < 2 ? 'اختر منشأة أخرى من نفس التخصص لبدء المقارنة' : 'جاهز للمقارنة التفصيلية'}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={compareItems.length < 2}
                onClick={() => setCompareOpen(true)}
                className="px-3 py-1.5 rounded-full bg-[#E01923] disabled:opacity-40 text-white text-xs font-extrabold transition"
              >
                قارن الآن
              </button>
              <button
                type="button"
                onClick={() => setCompareIds([])}
                aria-label="إلغاء المقارنة"
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        </div>
      )}

      <ComparisonModal
        isOpen={compareOpen}
        onClose={() => setCompareOpen(false)}
        items={compareItems}
        onRemoveItem={(id) => setCompareIds((prev) => prev.filter((x) => x !== id))}
        onClearItems={() => {
          setCompareIds([]);
          setCompareOpen(false);
        }}
        onOpenBusiness={(id) => navigate(`/business-page/${id}`)}
        mode={mode}
        trackLabel={trackTitle}
      />

      <XFilterModal
        theme="light"
        isOpen={filterOpen}
        onClose={() => setFilterOpen(false)}
        title={mode === 'banks' ? 'تصفية دليل البنوك' : mode === 'education' ? 'تصفية دليل التعليم' : mode === 'auto-services' ? 'تصفية دليل السيارات وخدماتها' : mode === 'hospitals' ? 'تصفية الدليل الطبي' : mode === 'restaurants' ? 'تصفية دليل المطاعم' : mode === 'transport' ? 'تصفية دليل النقل' : mode === 'factories' ? 'تصفية دليل المصانع' : 'تصفية دليل الورش والخدمات'}
        activeFiltersCount={activeFiltersCount}
        onReset={() => {
          setSelectedCatId('all');
          setGovernorate('all');
          setCityFilter('all');
        }}
        resultsCount={filteredRows.length}
        fields={[
          {
            label: mode === 'factories' ? 'النشاط الصناعي' : 'التخصص',
            value: selectedCatId,
            options: [{ value: 'all', label: 'الكل' }, ...directoryCategories.map((c) => ({ value: c.id, label: c.name }))],
            onChange: setSelectedCatId,
          },
          {
            label: 'المحافظة',
            value: governorate,
            options: YEMEN_GOV_FILTER_OPTIONS,
            onChange: setGovernorate,
          },
          {
            label: 'المدينة',
            value: cityFilter,
            options: cityOptions,
            onChange: setCityFilter,
          },
        ]}
      />

      {!embedded && <MobileBottomNav variant="light" />}
    </div>
  );
};
