import { supabase } from '../lib/supabase';

export interface HeroSlide {
  id: string;
  badge: string;
  title: string;
  sub: string;
  cta: string;
  route: string;
  bgColor: string;
  textColor: string;
  pillBg: string;
  pillText: string;
  ctaBg: string;
  ctaTextColor: string;
}

export async function fetchHeroSlides(): Promise<HeroSlide[]> {
  const { data, error } = await supabase
    .from('home_hero_slides')
    .select('*')
    .eq('is_active', true)
    .order('sort_order', { ascending: true });

  if (error || !data) return [];

  return data.map((row: any) => ({
    id: row.id,
    badge: row.badge || '',
    title: row.title || '',
    sub: row.subtitle || '',
    cta: row.cta_text || '',
    route: row.cta_url || '/',
    bgColor: row.bg_color || '#EEF5FF',
    textColor: row.text_color || '#333333',
    pillBg: row.pill_bg || '#3483FA',
    pillText: row.pill_text || '#FFFFFF',
    ctaBg: row.cta_bg || '#3483FA',
    ctaTextColor: row.cta_text_color || '#FFFFFF',
  }));
}
