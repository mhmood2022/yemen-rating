import { supabase } from '../lib/supabase';
import {
  fetchMarketplaceListings,
  formatMarketPrice,
  getEffectivePrice,
} from './marketplaceService';
import { matchesGovernorate, normalizeArabicSearch, scoreArabicMatch } from '../utils/arabicSearch';

export type GlobalSearchScope =
  | 'all'
  | 'businesses'
  | 'products'
  | 'offers'
  | 'routes'
  | 'properties'
  | 'jobs'

export interface SearchRouteShortcut {
  id: string;
  title: string;
  subtitle: string;
  route: string;
  badge: string;
  keywords: string;
  score: number;
}

export interface SearchBusinessHit {
  id: string;
  name: string;
  city: string;
  categoryLabel: string;
  logoUrl?: string | null;
  rating: number;
  reviewCount: number;
  isVerified: boolean;
  matchedService?: string;
  score: number;
}

export interface SearchProductHit {
  id: string;
  catalogProductId?: string | null;
  title: string;
  subtitle: string;
  city?: string;
  priceText?: string;
  hasOffer: boolean;
  discountPercent?: number;
  kindLabel: string;
  sectionSlug: string;
  targetPath: string;
  imageUrl?: string;
  createdAt?: string;
  score: number;
}

export interface GlobalSearchResult {
  routes: SearchRouteShortcut[];
  businesses: SearchBusinessHit[];
  hiddenBusinessesCount: number;
  products: SearchProductHit[];
  totalCount: number;
}

const STATIC_DIRECTORY_ROUTES: Omit<SearchRouteShortcut, 'score'>[] = [
  { id: 'r-market', title: 'السوق المركزي', subtitle: 'تصفح جميع المنتجات والعروض والخدمات', route: '/market', badge: 'سوق', keywords: 'السوق المركزي تسوق بضائع منتجات متاجر كتالوج' },
  { id: 'r-offers', title: 'العروض والتخفيضات', subtitle: 'أحدث الخصومات والعروض النشطة', route: '/offers', badge: 'عروض', keywords: 'عروض تخفيضات خصم خصومات عروض اليوم' },
  { id: 'r-services', title: 'الخدمات والورش', subtitle: 'خدمات الصيانة والمقاولات والنقل', route: '/services', badge: 'خدمات', keywords: 'خدمات صيانة كهرباء سباكة مقاولات نقل ورش' },
  { id: 'r-stores', title: 'المتاجر الرسمية', subtitle: 'المتاجر والعلامات التجارية الموثقة', route: '/stores', badge: 'متاجر', keywords: 'متاجر رسمية علامات تجارية تسوق' },
  { id: 'r-clips', title: 'فيديوهات Clips التجارية', subtitle: 'مقاطع قصيرة للمنتجات والمتاجر', route: '/clips', badge: 'فيديو', keywords: 'فيديو فيديوهات كليبس clips تسوق' },
  { id: 'r-cars-market', title: 'سوق السيارات', subtitle: 'بيع وشراء السيارات في اليمن', route: '/cars', badge: 'سوق', keywords: 'سوق السيارات بيع شراء سيارة سيارات تويوتا نيسان صالون هونداي' },
  { id: 'r-phones-market', title: 'سوق الهواتف', subtitle: 'الهواتف الذكية والأجهزة الحديثة', route: '/phones', badge: 'سوق', keywords: 'سوق الهاتف الهواتف جوال موبايل ايفون سامسونج الترا هواوي شاومي' },
  { id: 'r-energy-market', title: 'سوق الطاقة الشمسية', subtitle: 'الألواح والبطاريات والإنفرترات', route: '/energy', badge: 'سوق', keywords: 'سوق الطاقة الشمسية الواح شمسية بطارية ليثيوم انفرتر محول كهرباء' },
  { id: 'r-banks', title: 'دليل البنوك والخدمات المالية', subtitle: 'البنوك، شركات الصرافة، المحافظ الإلكترونية والتأمين', route: '/banks', badge: 'دليل', keywords: 'بنك بنوك مصرف مصارف صرافة صرافات حوالات محفظة الكترونية تامين كريمي' },
  { id: 'r-education', title: 'دليل التعليم', subtitle: 'الجامعات، المدارس، المعاهد ومراكز التدريب', route: '/education', badge: 'دليل', keywords: 'تعليم جامعات جامعة كلية مدارس مدرسة معاهد معهد لغات تدريب مهني تقني دورات قيادة' },
  { id: 'r-hospitals', title: 'الدليل الطبي والمستشفيات', subtitle: 'المستشفيات، العيادات، الصيدليات والمختبرات', route: '/hospitals', badge: 'دليل', keywords: 'طبي مستشفى مستشفيات عيادة عيادات صيدلية صيدليات دواء مختبر مختبرات تحاليل اسنان اشعة بصريات نظارات علاج طبيعي' },
  { id: 'r-restaurants', title: 'دليل المطاعم والكافيهات', subtitle: 'المطاعم، البوفيهات، الكافيهات، المخابز والحلويات', route: '/restaurants', badge: 'دليل', keywords: 'مطعم مطاعم اكل ماكولات بوفيه بوفيهات كافيه كافيهات مقهى قهوة مخبز مخابز حلويات مشويات مندي فلافل' },
  { id: 'r-auto-services', title: 'دليل السيارات وخدماتها', subtitle: 'معارض، قطع غيار، تأجير، بناشرة وتغيير زيوت وورش', route: '/auto-services', badge: 'دليل', keywords: 'خدمات سيارات معارض سيارات قطع غيار اسبير تاجير سيارات بنشر بناشرة تغيير زيوت اطارات كفرات ميكانيكا كهرباء سمكرة دهان فحص غسيل وقود' },
  { id: 'r-transport', title: 'دليل النقل والشحن', subtitle: 'شركات النقل والركاب والشحن الدولي والتوصيل', route: '/transport', badge: 'دليل', keywords: 'نقل شركات نقل نقليات شحن بضائع طرود توصيل سفريات ركاب تخليص' },
  { id: 'r-factories', title: 'دليل المصانع', subtitle: 'المصانع والمنشآت الإنتاجية الوطنية', route: '/factories', badge: 'دليل', keywords: 'مصنع مصانع صناعة انتاج اغذية البان ادوية حديد بلاستيك مياه اسمنت' },
  { id: 'r-workshops', title: 'دليل الورش والخدمات', subtitle: 'النجارة، الألمنيوم، التكييف، التنظيف والصيانة', route: '/workshops', badge: 'دليل', keywords: 'ورشة ورش نجارة مناجر المنيوم تكييف تبريد صيانة تنظيف حلاق كوافير طباعة' },
  { id: 'r-businesses', title: 'دليل المنشآت الشامل', subtitle: 'جميع المنشآت التجارية والخدمية المعتمدة', route: '/businesses', badge: 'دليل', keywords: 'منشات شركات محلات متاجر دليل المنشآت' },
  { id: 'r-wedding', title: 'دليل الأعراس والعرسان', subtitle: 'القاعات، الفنادق، المجوهرات، الأزياء والتجميل', route: '/wedding-guide', badge: 'دليل', keywords: 'اعراس عرسان زفاف قاعة قاعات صالات افراح كوشة فستان مجوهرات ذهب' },
  { id: 'r-properties', title: 'العقارات', subtitle: 'عقارات للبيع والإيجار', route: '/properties', badge: 'سوق', keywords: 'عقار عقارات شقة شقق بيت فلة ارض اراضي ايجار تمليك' },
  { id: 'r-jobs', title: 'الوظائف', subtitle: 'فرص العمل والتوظيف', route: '/jobs', badge: 'سوق', keywords: 'وظيفة وظائف توظيف عمل راتب مهندس محاسب مندوب' },
];

interface CachedIndex {
  ts: number;
  businesses: any[];
  categories: Map<string, { id: string; name: string; slug: string; parent_id: string | null }>;
  servicesByBiz: Map<string, string[]>;
}

let indexCache: CachedIndex | null = null;
const INDEX_TTL_MS = 60_000;

async function getSearchIndex(): Promise<CachedIndex> {
  if (indexCache && Date.now() - indexCache.ts < INDEX_TTL_MS) {
    return indexCache;
  }

  const [bizRes, catRes, svcRes] = await Promise.all([
    supabase
      .from('businesses')
      .select('id, name, slug, city, address, sub_category, description, logo_url, rating, review_count, is_verified, category_id, is_hidden, status')
      .order('rating', { ascending: false })
      .limit(400),
    supabase
      .from('categories')
      .select('id, name, slug, parent_id, is_active')
      .eq('is_active', true),
    supabase
      .from('business_services')
      .select('business_id, name_ar, description, is_enabled')
      .eq('is_enabled', true)
      .limit(800),
  ]);

  const categories = new Map<string, { id: string; name: string; slug: string; parent_id: string | null }>();
  (catRes.data || []).forEach((c: any) => {
    categories.set(c.id, { id: c.id, name: c.name, slug: c.slug, parent_id: c.parent_id || null });
  });

  const servicesByBiz = new Map<string, string[]>();
  (svcRes.data || []).forEach((s: any) => {
    if (!s.business_id) return;
    const arr = servicesByBiz.get(s.business_id) || [];
    const txt = [s.name_ar, s.description].filter(Boolean).join(' ');
    if (txt) arr.push(txt);
    servicesByBiz.set(s.business_id, arr);
  });

  indexCache = {
    ts: Date.now(),
    businesses: bizRes.data || [],
    categories,
    servicesByBiz,
  };
  return indexCache;
}

function resolveCategoryDirectoryRoute(slugRaw: string, parentSlugRaw: string): string {
  const s = String(slugRaw || '').toLowerCase();
  const p = String(parentSlugRaw || '').toLowerCase();
  if (p === 'main-finance' || ['banks', 'exchanges', 'wallets', 'insurance-offices', 'cat-mx6xiida'].includes(s)) return `/banks?category=${encodeURIComponent(s)}`;
  if (p === 'main-education' || ['universities', 'schools', 'language-institutes', 'vocational-training', 'technical-training', 'educational-courses', 'e-learning-centers', 'driving-schools'].includes(s)) return `/education?category=${encodeURIComponent(s)}`;
  if (p === 'main-health' || ['hospitals', 'clinics', 'pharmacies', 'laboratories', 'dental-centers', 'radiology-centers', 'physiotherapy', 'medical-rehab', 'nutrition-centers', 'alternative-medicine', 'optics-hearing', 'hearing-centers'].includes(s)) return `/hospitals?category=${encodeURIComponent(s)}`;
  if (s === 'restaurants' || s.startsWith('restaurants-') || ['cafes', 'buffets', 'bakeries', 'sweets-shops'].includes(s)) return `/restaurants?category=${encodeURIComponent(s)}`;
  if (['car-dealerships', 'car-parts', 'car-rental', 'oil-change', 'cat-my0uwnfm', 'car-maintenance', 'car-inspection', 'car-electrical', 'car-mechanics', 'workshops-auto-electric', 'workshops-auto-mechanic', 'workshops-body-paint', 'car-accessories', 'car-wash', 'fuel-stations', 'motorcycle-dealerships', 'motorcycle-parts'].includes(s)) return `/auto-services?category=${encodeURIComponent(s)}`;
  if (s === 'transport' || s.startsWith('transport-') || s === 'shipping-delivery') return `/transport?category=${encodeURIComponent(s)}`;
  if (s === 'factories' || s.startsWith('factories-') || s.endsWith('-factories')) return `/factories?category=${encodeURIComponent(s)}`;
  if (s.startsWith('workshops-') || ['aluminum-glass-companies', 'solar-energy', 'electronics-repair', 'computer-repair', 'cleaning-companies', 'barbershops', 'beauty-salons', 'printing-shops'].includes(s)) return `/workshops?category=${encodeURIComponent(s)}`;
  return `/businesses?category=${encodeURIComponent(s)}`;
}

export async function runGlobalSearch(params: {
  query: string;
  governorate?: string;
  scope?: GlobalSearchScope;
  limitPerGroup?: number;
}): Promise<GlobalSearchResult> {
  const rawQ = (params.query || '').trim();
  const gov = params.governorate || 'all';
  const scope = params.scope || 'all';
  const limit = params.limitPerGroup || 12;

  if (!rawQ) {
    return { routes: [], businesses: [], hiddenBusinessesCount: 0, products: [], totalCount: 0 };
  }

  const idx = await getSearchIndex();

  // 1) الأدلة والتصنيفات
  let routes: SearchRouteShortcut[] = [];
  if (scope === 'all' || scope === 'routes') {
    const scoredStatic: SearchRouteShortcut[] = STATIC_DIRECTORY_ROUTES
      .map((r) => ({
        ...r,
        score: scoreArabicMatch(`${r.title} ${r.subtitle} ${r.keywords}`, rawQ),
      }))
      .filter((r) => r.score >= 30);

    const scoredCats: SearchRouteShortcut[] = [];
    idx.categories.forEach((c) => {
      if (c.slug.startsWith('main-')) return;
      const parentSlug = c.parent_id ? idx.categories.get(c.parent_id)?.slug || '' : '';
      const parentName = c.parent_id ? idx.categories.get(c.parent_id)?.name || '' : '';
      const sc = scoreArabicMatch(`${c.name} ${parentName} ${c.slug}`, rawQ);
      if (sc >= 45) {
        scoredCats.push({
          id: `cat-${c.id}`,
          title: c.name,
          subtitle: parentName ? `قسم في ${parentName}` : 'تصنيف في الدليل',
          route: resolveCategoryDirectoryRoute(c.slug, parentSlug),
          badge: 'تصنيف',
          keywords: c.slug,
          score: sc - 5,
        });
      }
    });

    const seenRoutes = new Set<string>();
    routes = [...scoredStatic, ...scoredCats]
      .sort((a, b) => b.score - a.score)
      .filter((r) => {
        if (seenRoutes.has(r.route)) return false;
        seenRoutes.add(r.route);
        return true;
      })
      .slice(0, Math.min(limit, 8));
  }

  // 2) المنشآت والخدمات
  let businesses: SearchBusinessHit[] = [];
  let hiddenBusinessesCount = 0;
  if (scope === 'all' || scope === 'businesses') {
    const visibleHits: SearchBusinessHit[] = [];
    let hiddenHits = 0;

    for (const b of idx.businesses) {
      const cat = b.category_id ? idx.categories.get(b.category_id) : undefined;
      const catName = cat?.name || '';
      const svcs = idx.servicesByBiz.get(b.id) || [];
      const hay = `${b.name || ''} ${b.sub_category || ''} ${catName} ${b.description || ''} ${b.city || ''} ${b.address || ''} ${svcs.join(' ')}`;
      const sc = scoreArabicMatch(hay, rawQ);
      if (sc < 30) continue;

      const isHidden = Boolean(b.is_hidden) || String(b.status || '').toLowerCase() === 'hidden';
      if (isHidden) {
        hiddenHits++;
        continue;
      }
      if (!matchesGovernorate(`${b.city || ''} ${b.address || ''}`, gov)) continue;

      const matchedService = svcs.find((sv) => scoreArabicMatch(sv, rawQ) >= 40);
      const nameBoost = scoreArabicMatch(b.name || '', rawQ) >= 50 ? 25 : 0;

      visibleHits.push({
        id: b.id,
        name: b.name,
        city: b.city || 'اليمن',
        categoryLabel: b.sub_category || catName || 'منشأة',
        logoUrl: b.logo_url,
        rating: Number(b.rating || 0),
        reviewCount: Number(b.review_count || 0),
        isVerified: Boolean(b.is_verified),
        matchedService,
        score: sc + nameBoost + (b.is_verified ? 5 : 0),
      });
    }

    businesses = visibleHits.sort((a, b) => b.score - a.score || b.rating - a.rating).slice(0, limit);
    hiddenBusinessesCount = businesses.length === 0 ? hiddenHits : 0;
  }

  // 3) المنتجات والخدمات والعروض والعقارات والوظائف والمزادات
  let products: SearchProductHit[] = [];
  const needMarket = scope === 'all' || scope === 'products' || scope === 'offers';
  const needProps = scope === 'all' || scope === 'properties';
  const needJobs = scope === 'all' || scope === 'jobs';
  const needAuctions = false;

  const [mktRes, propRes, aucRes, jobRes, tabRes] = await Promise.allSettled([
    needMarket
      ? fetchMarketplaceListings({
          query: rawQ,
          governorate: gov,
          offersOnly: scope === 'offers',
          pageSize: 30,
        })
      : Promise.resolve(null),
    needProps
      ? supabase
          .from('properties')
          .select('id, title, property_type, listing_type, city, district, price, currency, image_urls, status, created_at')
          .eq('status', 'ACTIVE')
          .order('created_at', { ascending: false })
          .limit(60)
      : Promise.resolve(null),
    needAuctions
      ? supabase
          .from('auctions')
          .select('id, title, category, city, currency, starting_price, current_bid, sale_type, images, status, created_at')
          .order('created_at', { ascending: false })
          .limit(60)
      : Promise.resolve(null),
    needJobs
      ? supabase
          .from('jobs')
          .select('id, title, sector, work_type, city, salary_range, status, created_at')
          .eq('status', 'ACTIVE')
          .order('created_at', { ascending: false })
          .limit(60)
      : Promise.resolve(null),
    needMarket
      ? supabase
          .from('community_tab_listings')
          .select('id, section_id, title, description, price, currency, city, images, status, created_at')
          .eq('status', 'active')
          .order('created_at', { ascending: false })
          .limit(60)
      : Promise.resolve(null),
  ]);

  if (mktRes.status === 'fulfilled' && mktRes.value) {
    for (const item of mktRes.value.items) {
      const eff = getEffectivePrice(item);
      products.push({
        id: item.id,
        catalogProductId: item.catalog_product_id,
        title: item.title,
        subtitle: [item.business?.name, item.department?.name_ar, item.catalog_product?.brand_name].filter(Boolean).join(' · ') || 'السوق التجاري',
        city: item.governorate || item.city || item.business?.city || undefined,
        priceText: eff.price ? formatMarketPrice(eff.price, item.currency) : undefined,
        hasOffer: eff.hasActiveOffer,
        discountPercent: eff.discountPercent,
        kindLabel: (item as any).listing_format === 'vehicle' ? 'سيارة' : (item as any).listing_format === 'classified' ? 'إعلان مبوب' : eff.hasActiveOffer ? 'عرض' : item.listing_kind === 'service' ? 'خدمة' : 'منتج',
        sectionSlug: item.department?.slug || 'market',
        targetPath: item.catalog_product_id ? `/market/product/${item.catalog_product_id}` : `/market/listing/${item.id}`,
        imageUrl: item.images?.[0] || item.catalog_product?.images?.[0],
        createdAt: item.created_at,
        score: (item.relevance_score || 60) + (eff.hasActiveOffer ? 15 : 0),
      });
    }
  }

  if (propRes.status === 'fulfilled' && propRes.value && !propRes.value.error && Array.isArray(propRes.value.data)) {
    for (const p of propRes.value.data as any[]) {
      if (!matchesGovernorate(`${p.city || ''} ${p.district || ''}`, gov)) continue;
      const sc = scoreArabicMatch(`${p.title} ${p.property_type || ''} ${p.city || ''} ${p.district || ''} عقار`, rawQ);
      if (sc < 30) continue;
      const imgs = Array.isArray(p.image_urls) ? p.image_urls : [];
      products.push({
        id: `prop-${p.id}`,
        title: p.title,
        subtitle: [p.property_type, p.listing_type === 'RENT' ? 'إيجار' : 'بيع', p.district].filter(Boolean).join(' · '),
        city: p.city || undefined,
        priceText: p.price ? `${Number(p.price).toLocaleString()} ${p.currency || 'YER'}` : undefined,
        hasOffer: false,
        kindLabel: 'عقار',
        sectionSlug: 'properties',
        targetPath: `/properties?itemId=${encodeURIComponent(p.id)}`,
        imageUrl: imgs[0],
        createdAt: p.created_at,
        score: sc,
      });
    }
  }

  if (aucRes.status === 'fulfilled' && aucRes.value && !aucRes.value.error && Array.isArray(aucRes.value.data)) {
    for (const a of aucRes.value.data as any[]) {
      if (!matchesGovernorate(a.city || '', gov)) continue;
      const sc = scoreArabicMatch(`${a.title} ${a.category || ''} ${a.city || ''} مزاد`, rawQ);
      if (sc < 30) continue;
      const imgs = Array.isArray(a.images) ? a.images : [];
      const pVal = a.current_bid || a.starting_price;
      products.push({
        id: `auc-${a.id}`,
        title: a.title,
        subtitle: [a.category, a.sale_type === 'fixed_price' ? 'بيع مباشر' : 'مزاد'].filter(Boolean).join(' · '),
        city: a.city || undefined,
        priceText: pVal ? `${Number(pVal).toLocaleString()} ${a.currency || 'YER'}` : undefined,
        hasOffer: false,
        kindLabel: 'مزاد',
        sectionSlug: 'auctions',
        targetPath: `/auctions?itemId=${encodeURIComponent(a.id)}`,
        imageUrl: imgs[0],
        createdAt: a.created_at,
        score: sc,
      });
    }
  }

  if (jobRes.status === 'fulfilled' && jobRes.value && !jobRes.value.error && Array.isArray(jobRes.value.data)) {
    for (const j of jobRes.value.data as any[]) {
      if (!matchesGovernorate(j.city || '', gov)) continue;
      const sc = scoreArabicMatch(`${j.title} ${j.sector || ''} ${j.work_type || ''} ${j.city || ''} وظيفه`, rawQ);
      if (sc < 30) continue;
      products.push({
        id: `job-${j.id}`,
        title: j.title,
        subtitle: [j.sector, j.work_type].filter(Boolean).join(' · ') || 'فرصة عمل',
        city: j.city || undefined,
        priceText: j.salary_range || undefined,
        hasOffer: false,
        kindLabel: 'وظيفة',
        sectionSlug: 'jobs',
        targetPath: `/jobs?itemId=${encodeURIComponent(j.id)}`,
        createdAt: j.created_at,
        score: sc,
      });
    }
  }

  if (tabRes.status === 'fulfilled' && tabRes.value && !tabRes.value.error && Array.isArray(tabRes.value.data)) {
    for (const r of tabRes.value.data as any[]) {
      if (scope === 'offers') continue;
      if (!matchesGovernorate(r.city || '', gov)) continue;
      const sc = scoreArabicMatch(`${r.title} ${r.description || ''} ${r.city || ''}`, rawQ);
      if (sc < 30) continue;
      const imgs = Array.isArray(r.images) ? r.images : [];
      products.push({
        id: `tab-${r.id}`,
        title: r.title,
        subtitle: r.description ? String(r.description).slice(0, 70) : 'إعلان تجاري',
        city: r.city || undefined,
        priceText: r.price ? `${Number(r.price).toLocaleString()} ${r.currency || 'YER'}` : undefined,
        hasOffer: false,
        kindLabel: 'إعلان',
        sectionSlug: r.section_id || 'market',
        targetPath: `/market/section/${encodeURIComponent(r.section_id || 'market')}?itemId=${encodeURIComponent(r.id)}`,
        imageUrl: imgs[0],
        createdAt: r.created_at,
        score: sc - 5,
      });
    }
  }

  const seenProd = new Set<string>();
  products = products
    .sort((a, b) => b.score - a.score || new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
    .filter((p) => {
      const k = normalizeArabicSearch(p.catalogProductId || p.id);
      if (seenProd.has(k)) return false;
      seenProd.add(k);
      return true;
    })
    .slice(0, limit);

  return {
    routes,
    businesses,
    hiddenBusinessesCount,
    products,
    totalCount: routes.length + businesses.length + products.length,
  };
}
