export type MarketListingKind = 'product' | 'service';
export type MarketCurrency = 'YER' | 'USD' | 'SAR' | string;
export type MarketListingCondition = 'new' | 'used' | 'refurbished' | 'service';
export type MarketSaleType = 'retail' | 'wholesale' | 'both';
export type MarketSellerType = 'business' | 'individual';
export type MarketAvailabilityStatus =
  | 'in_stock'
  | 'low_stock'
  | 'out_of_stock'
  | 'available'
  | 'limited'
  | 'unavailable';
export type MarketPublishStatus = 'draft' | 'pending_review' | 'published' | 'suspended' | 'rejected';
export type MarketAdTier = 'free' | 'basic' | 'pro' | 'vip';
export type MarketOfferType = 'price_discount' | 'bundle' | 'special_benefit';
export type MarketFieldType = 'text' | 'number' | 'select' | 'multi_select' | 'boolean' | 'date' | 'image';

export interface MarketDepartment {
  id: string;
  parent_id?: string | null;
  slug: string;
  name_ar: string;
  description: string;
  icon_name: string;
  listing_mode: 'physical_product' | 'service_booking' | 'hybrid';
  linked_category_slugs: string[];
  is_active: boolean;
  is_deleted?: boolean;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

export interface MarketAttributeOption {
  value: string;
  label: string;
}

export interface MarketAttributeVisibilityCondition {
  dependsOn: string;
  equals: string;
}

export interface MarketAttributeSchema {
  id: string;
  department_id: string;
  product_type_key: string | null;
  product_type_label: string | null;
  field_key: string;
  label_ar: string;
  field_type: MarketFieldType;
  unit_ar: string | null;
  placeholder?: string | null;
  options: MarketAttributeOption[];
  is_required: boolean;
  is_filterable: boolean;
  is_comparable?: boolean;
  allow_multiple?: boolean;
  visibility_condition?: MarketAttributeVisibilityCondition | null;
  show_on_card: boolean;
  is_active: boolean;
  sort_order: number;
}

export interface MarketBrand {
  id: string;
  name_ar: string;
  name_en?: string | null;
  slug: string;
  logo_url?: string | null;
  is_active: boolean;
}

export interface MarketUnit {
  id: string;
  code: string;
  label_ar: string;
  is_active: boolean;
  sort_order: number;
}

export interface MarketCurrencyRecord {
  code: string;
  name_ar: string;
  symbol: string;
  is_active: boolean;
  sort_order: number;
}

export interface MarketVariantOption {
  id: string;
  label: string;
  color?: string;
  size?: string;
  capacity?: string;
  price?: number | null;
  stock_qty: number;
  sku?: string;
}

export interface MarketPriceTier {
  min_qty: number;
  unit_price: number;
  label?: string;
}

export interface MarketCatalogProduct {
  id: string;
  sku_internal: string;
  gtin?: string | null;
  department_id: string;
  product_type_key?: string | null;
  title: string;
  brand_id?: string | null;
  brand_name: string;
  model_number: string;
  has_brand_or_model?: boolean;
  merged_into_id?: string | null;
  is_banned?: boolean;
  ban_reason?: string | null;
  description: string;
  images: string[];
  thumbnail_urls?: string[];
  common_name?: string | null;
  shop_location?: string | null;
  item_type_label?: string | null;
  specs: Record<string, any>;
  product_status: 'active' | 'discontinued';
  publish_status: 'draft' | 'pending_review' | 'published' | 'suspended';
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface MarketBusinessSummary {
  id: string;
  name: string;
  slug?: string | null;
  logo_url?: string | null;
  city?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  is_verified: boolean;
  badge_type?: 'gold' | 'blue' | 'gray' | 'none' | null;
  rating: number;
  review_count: number;
  category_id?: string | null;
  is_active?: boolean;
  is_hidden?: boolean;
  market_store_hidden?: boolean;
}

export interface MarketBundleItem {
  title: string;
  qty?: number;
  item_type?: string;
  price?: number | null;
  image?: string | null;
}

export interface MarketOffer {
  id: string;
  listing_id: string;
  business_id: string;
  offer_type: MarketOfferType;
  title: string;
  previous_price: number | null;
  offer_price: number | null;
  currency: MarketCurrency;
  discount_percent: number;
  quantity_limit: number | null;
  terms: string | null;
  starts_at: string;
  ends_at: string;
  price_verified: boolean;
  is_sponsored?: boolean;
  bundle_items?: MarketBundleItem[];
  status: 'pending_review' | 'active' | 'paused' | 'expired' | 'rejected';
  moderation_reason?: string | null;
  created_at: string;
  listing?: MarketListing;
  business?: MarketBusinessSummary;
}

export interface MarketListing {
  id: string;
  listing_kind: MarketListingKind;
  department_id: string;
  catalog_product_id: string | null;
  business_id: string | null;
  owner_user_id?: string | null;
  seller_type?: MarketSellerType;
  sale_type?: MarketSaleType;
  min_order_qty?: number;
  video_url?: string | null;
  seller_sku?: string | null;
  seller_barcode?: string | null;
  is_banned?: boolean;
  ban_reason?: string | null;
  title: string;
  description: string;
  images: string[];
  thumbnail_urls?: string[];
  common_name?: string | null;
  shop_location?: string | null;
  item_type_label?: string | null;
  service_attrs: Record<string, any>;
  custom_specs?: Record<string, any>;
  variants?: MarketVariantOption[];
  price_tiers?: MarketPriceTier[];
  allow_quote_request?: boolean;
  pickup_available?: boolean;
  always_in_stock?: boolean;
  low_stock_threshold?: number;
  allow_order_when_out_of_stock?: boolean;
  image_hashes?: string[];
  price: number | null;
  currency: MarketCurrency;
  stock_qty: number | null;
  availability_status: MarketAvailabilityStatus;
  condition: MarketListingCondition;
  warranty_text?: string | null;
  delivery_available: boolean;
  installation_available: boolean;
  delivery_notes?: string | null;
  governorate: string;
  city?: string;
  contact_phone?: string | null;
  contact_whatsapp?: string | null;
  publish_status: MarketPublishStatus;
  rejection_reason?: string | null;
  ad_tier: MarketAdTier;
  ad_order_id?: string | null;
  ad_expires_at?: string | null;
  views_count: number;
  clicks_count: number;
  inquiries_count: number;
  quality_score: number;
  created_at: string;
  updated_at: string;
  business?: MarketBusinessSummary | null;
  catalog_product?: MarketCatalogProduct | null;
  department?: MarketDepartment | null;
  active_offer?: MarketOffer | null;
  sellers_count?: number;
  min_price?: number | null;
  max_price?: number | null;
  relevance_score?: number;
  rank_score?: number;
}

export interface MarketPriceHistoryEntry {
  id: string;
  listing_id: string;
  old_price: number | null;
  new_price: number | null;
  currency: MarketCurrency;
  changed_at: string;
}

export interface MarketOfferReport {
  id: string;
  offer_id: string;
  reporter_id?: string | null;
  reason: string;
  details?: string | null;
  status: 'pending' | 'reviewed_valid' | 'dismissed';
  admin_notes?: string | null;
  created_at: string;
  offer?: MarketOffer | null;
}

export interface MarketFavorite {
  id: string;
  user_id: string;
  catalog_product_id?: string | null;
  listing_id?: string | null;
  created_at: string;
  catalog_product?: MarketCatalogProduct | null;
  listing?: MarketListing | null;
}

export interface MarketCartItem {
  id: string;
  user_id: string;
  listing_id: string;
  quantity: number;
  created_at: string;
  listing?: MarketListing | null;
}

export interface MarketRequest {
  id: string;
  listing_id: string;
  business_id: string | null;
  user_id?: string | null;
  order_group_id?: string | null;
  unit_price?: number | null;
  currency?: string | null;
  governorate?: string | null;
  city?: string | null;
  delivery_address?: string | null;
  variant_label?: string | null;
  fulfillment_method?: 'delivery' | 'pickup';
  order_channel?: 'platform' | 'direct';
  fulfillment_stage?: MarketFulfillmentStage;
  delivery_fee?: number;
  total_amount?: number | null;
  status_history?: Array<{ stage: string; status?: string; at: string; note?: string }>;
  request_type: 'product_order' | 'service_inquiry' | 'booking_request' | 'quote_request' | 'bulk_order';
  customer_name: string;
  customer_phone: string;
  quantity: number;
  preferred_date?: string | null;
  notes?: string | null;
  status: 'pending' | 'contacted' | 'confirmed' | 'cancelled';
  business_notes?: string | null;
  created_at: string;
  listing?: MarketListing | null;
}

export interface MarketProductRequest {
  id: string;
  business_id: string;
  requested_by: string;
  department_id: string;
  product_type_key?: string | null;
  title: string;
  brand_name: string;
  model_number: string;
  gtin?: string | null;
  description: string;
  specs: Record<string, any>;
  images: string[];
  suggested_price?: number | null;
  currency: MarketCurrency;
  status: 'pending' | 'approved' | 'rejected';
  admin_notes?: string | null;
  approved_catalog_product_id?: string | null;
  created_at: string;
  business?: MarketBusinessSummary | null;
}

export interface MarketTaxonomyRequest {
  id: string;
  business_id?: string | null;
  requested_by: string;
  request_kind: 'department' | 'product_type' | 'brand' | 'unit' | 'attribute';
  department_id?: string | null;
  product_type_key?: string | null;
  label_ar: string;
  label_en?: string | null;
  field_type?: string | null;
  unit_ar?: string | null;
  options?: MarketAttributeOption[];
  notes?: string | null;
  status: 'pending' | 'approved' | 'rejected';
  admin_notes?: string | null;
  created_at: string;
  business?: MarketBusinessSummary | null;
}

export interface MarketRankingConfig {
  maxConsecutiveSameBusiness: number;
  maxPerBusinessPerPage: number;
  sponsoredInsertEvery: number;
  vipBoost: number;
  proBoost: number;
  basicBoost: number;
  relevanceWeight: number;
  qualityWeight: number;
  priceWeight: number;
  trustWeight: number;
  freshnessWeight: number;
  engagementWeight: number;
}

export type MarketSortBy =
  | 'best_match'
  | 'price_asc'
  | 'price_desc'
  | 'newest'
  | 'most_viewed'
  | 'most_engaged'
  | 'top_discount'
  | 'available_first';

export interface MarketSearchParams {
  specializedMarket?: 'cars' | 'phones' | 'energy';
  query?: string;
  departmentId?: string;
  listingKind?: 'all' | MarketListingKind;
  productTypeKey?: string;
  governorate?: string;
  currency?: 'all' | MarketCurrency;
  minPrice?: number | null;
  maxPrice?: number | null;
  availableOnly?: boolean;
  offersOnly?: boolean;
  condition?: string;
  saleType?: 'all' | MarketSaleType;
  specFilters?: Record<string, string>;
  sortBy?: MarketSortBy;
  groupCatalogProducts?: boolean;
  page?: number;
  pageSize?: number;
}

export type MarketFulfillmentStage =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'ready_for_pickup'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export interface MarketInventoryLog {
  id: string;
  listing_id: string;
  business_id?: string | null;
  variant_id?: string | null;
  old_qty: number | null;
  new_qty: number | null;
  change_delta: number;
  reason: 'manual_update' | 'order_confirmed' | 'order_cancelled' | 'bulk_edit' | 'import';
  reference_request_id?: string | null;
  notes?: string | null;
  created_at: string;
  listing?: { id: string; title: string } | null;
}

export interface MarketOrderComplaint {
  id: string;
  request_id: string;
  user_id: string;
  business_id?: string | null;
  reason: string;
  details?: string | null;
  status: 'open' | 'investigating' | 'resolved' | 'dismissed';
  admin_notes?: string | null;
  created_at: string;
  request?: MarketRequest | null;
  business?: MarketBusinessSummary | null;
}

export interface MarketPackageLimits {
  max_products?: number | null;
  max_images_per_product?: number | null;
  max_active_offers?: number | null;
  allow_bulk_import?: boolean;
  allow_staff_access?: boolean;
}

export interface MarketGeneralSettings {
  allow_platform_orders: boolean;
  allow_direct_orders: boolean;
  require_product_review: boolean;
  default_delivery_note: string;
  allow_owner_direct_add?: boolean;
  allow_owner_product_edit?: boolean;
  allow_owner_product_delete?: boolean;
}
