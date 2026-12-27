export type OfferScope = 'listing' | 'multi_listing' | 'service' | 'business_wide';
export type OfferStatusV2 = 'draft' | 'pending_review' | 'scheduled' | 'active' | 'paused' | 'expired' | 'rejected';

export interface MarketOfferTarget {
  id: string;
  offer_id: string;
  target_type: 'listing' | 'service';
  target_id: string;
}

export interface CategoryPolicyRecord {
  id: string;
  category_id: string;
  supports_products: boolean;
  supports_services: boolean;
  supports_offers: boolean;
  supports_bookings: boolean;
  supports_routes: boolean;
  supports_industrial_specs: boolean;
  priority_mode: 'products' | 'services' | 'hybrid';
  visible_tabs: string[];
  owner_tools: string[];
  default_market_dept_slug?: string | null;
  is_active: boolean;
}

export interface BusinessTransportRoute {
  id: string;
  business_id: string;
  transport_type: 'passengers' | 'cargo' | 'furniture' | 'commercial_logistics' | 'parcel_delivery';
  origin_city: string;
  destination_city: string;
  schedule_text: string;
  estimated_price?: number | null;
  currency: 'YER' | 'USD' | 'SAR';
  notes: string;
  is_active: boolean;
}

export interface AdInventorySlot {
  id: string;
  code: string;
  name_ar: string;
  description: string;
  page_scope: string;
  position_key: string;
  allowed_content_types: string[];
  dimensions_label: string;
  aspect_ratio: string;
  max_concurrent_ads: number;
  default_duration_days: number;
  base_price_yer: number;
  base_price_usd: number;
  is_exclusive: boolean;
  allow_rotation: boolean;
  supports_city_targeting: boolean;
  is_active: boolean;
  sort_order: number;
}

export interface HomeLayoutSection {
  id: string;
  section_key: string;
  title_ar: string;
  subtitle_ar: string;
  section_type:
    | 'hero_search'
    | 'ad_slot'
    | 'market_gateways'
    | 'promoted_products'
    | 'promoted_offers'
    | 'promoted_businesses'
    | 'market_sponsors'
    | 'directory_factories'
    | 'directory_transport'
    | 'directory_wedding'
    | 'top_rated'
    | 'most_visited'
    | 'advertiser_cta'
    | 'footer';
  inventory_slot_id?: string | null;
  max_items: number;
  sort_order: number;
  is_enabled: boolean;
  hide_when_empty: boolean;
  config: Record<string, any>;
}
