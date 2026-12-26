CREATE TABLE IF NOT EXISTS public.wedding_guide_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name_ar TEXT NOT NULL,
  subtitle_ar TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  mobile_image_url TEXT,
  linked_category_slugs TEXT[] NOT NULL DEFAULT '{}'::text[],
  keywords TEXT[] NOT NULL DEFAULT '{}'::text[],
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wg_categories_active
  ON public.wedding_guide_categories (is_active, sort_order);

CREATE TABLE IF NOT EXISTS public.wedding_guide_banners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title_ar TEXT NOT NULL DEFAULT 'دليل العرسان',
  subtitle_ar TEXT NOT NULL DEFAULT 'كل ما تحتاجه لفرحتك في مكان واحد',
  badge_text TEXT DEFAULT 'تجهيزات زواج متكاملة .. في مكان واحد',
  button_text TEXT DEFAULT 'تصفح التصنيفات',
  target_url TEXT DEFAULT '',
  desktop_image_url TEXT,
  mobile_image_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wg_banners_active
  ON public.wedding_guide_banners (is_active, sort_order);

CREATE TABLE IF NOT EXISTS public.wedding_guide_business_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NOT NULL REFERENCES public.wedding_guide_categories(id) ON DELETE CASCADE,
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('pending', 'approved', 'rejected')),
  requested_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  admin_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (category_id, business_id)
);

CREATE INDEX IF NOT EXISTS idx_wg_links_cat_status
  ON public.wedding_guide_business_links (category_id, status, is_featured DESC, sort_order);

CREATE INDEX IF NOT EXISTS idx_wg_links_biz
  ON public.wedding_guide_business_links (business_id, status);

ALTER TABLE public.wedding_guide_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wedding_guide_banners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wedding_guide_business_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "wg_cats_read" ON public.wedding_guide_categories;
CREATE POLICY "wg_cats_read" ON public.wedding_guide_categories
  FOR SELECT USING (is_active = TRUE OR public.is_admin());

DROP POLICY IF EXISTS "wg_cats_admin" ON public.wedding_guide_categories;
CREATE POLICY "wg_cats_admin" ON public.wedding_guide_categories
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "wg_banners_read" ON public.wedding_guide_banners;
CREATE POLICY "wg_banners_read" ON public.wedding_guide_banners
  FOR SELECT USING (is_active = TRUE OR public.is_admin());

DROP POLICY IF EXISTS "wg_banners_admin" ON public.wedding_guide_banners;
CREATE POLICY "wg_banners_admin" ON public.wedding_guide_banners
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "wg_links_read" ON public.wedding_guide_business_links;
CREATE POLICY "wg_links_read" ON public.wedding_guide_business_links
  FOR SELECT USING (
    status = 'approved'
    OR public.is_admin()
    OR public._is_business_manager(business_id)
  );

DROP POLICY IF EXISTS "wg_links_owner_request" ON public.wedding_guide_business_links;
CREATE POLICY "wg_links_owner_request" ON public.wedding_guide_business_links
  FOR INSERT WITH CHECK (
    public.is_admin()
    OR (public._is_business_manager(business_id) AND status = 'pending')
  );

DROP POLICY IF EXISTS "wg_links_admin_manage" ON public.wedding_guide_business_links;
CREATE POLICY "wg_links_admin_manage" ON public.wedding_guide_business_links
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "wg_links_admin_delete" ON public.wedding_guide_business_links;
CREATE POLICY "wg_links_admin_delete" ON public.wedding_guide_business_links
  FOR DELETE USING (public.is_admin() OR public._is_business_manager(business_id));

INSERT INTO public.wedding_guide_categories
  (slug, name_ar, subtitle_ar, linked_category_slugs, keywords, sort_order)
VALUES
  ('wedding-halls', 'القاعات والصالات', 'قاعات الأفراح والمناسبات', ARRAY['wedding-halls','parks'], ARRAY['قاع','صالة','افراح','أفراح','مناسبات'], 1),
  ('hotels-chalets', 'الفنادق والشاليهات', 'إقامة العرسان والضيوف', ARRAY['hotels','chalets'], ARRAY['فندق','فنادق','شاليه','أجنحة','اجنحة','استراحة'], 2),
  ('jewelry-gold', 'المجوهرات والذهب', 'الذهب والألماس والخواتم', ARRAY['gold-shops','jewelry-gold'], ARRAY['ذهب','مجوهرات','خواتم','الماس','ساعات'], 3),
  ('dresses-fashion', 'الفساتين والأزياء', 'فساتين الزفاف وملابس العرسان', ARRAY['clothing-shoes'], ARRAY['فستان','فساتين','عرائس','ازياء','أزياء','بدل','ثوب','مشلح'], 4),
  ('beauty-care', 'التجميل والكوافير', 'التجميل، الحلاقة وحمام البخار', ARRAY['coiffure','barbers','barbershops','beauty-salons','steam-baths','saunas'], ARRAY['كوافير','تجميل','صالون','حلاق','حمام','بخار','مكياج'], 5),
  ('photo-video', 'التصوير والفيديو', 'استوديوهات وتغطية الأعراس', ARRAY['photography','studios'], ARRAY['تصوير','فيديو','استوديو','فوتو','مونتاج'], 6),
  ('stage-decor', 'الكوش والديكورات', 'تنسيق الكوش والقاعات والإضاءة', ARRAY[]::text[], ARRAY['كوش','كوشة','ديكور','تزيين','اضاءة','إضاءة','تنسيق'], 7),
  ('restaurants-hospitality', 'المطاعم والضيافة', 'ولائم الأعراس والضيافة والبوفيهات', ARRAY['restaurants','buffets'], ARRAY['ولائم','بوفيه','ضيافة','مطعم','مطبخ','عزائم'], 8),
  ('cakes-sweets', 'الكيك والحلويات', 'كيك الأعراس والحلويات الشرقية', ARRAY['cafes','buffets'], ARRAY['كيك','تورتة','حلويات','معجنات','شوكولاتة'], 9),
  ('flowers-gifts', 'الورود والهدايا', 'باقات الورود والهدايا والتغليف', ARRAY['shops'], ARRAY['ورود','زهور','ورد','هدايا','تغليف','تذكارات','عطور'], 10),
  ('wedding-cars', 'سيارات الزفاف', 'مواكب وتأجير وتزيين السيارات', ARRAY['car-dealerships'], ARRAY['سيارة','سيارات','زفاف','موكب','ليموزين','تأجير'], 11),
  ('honeymoon-travel', 'الرحلات وشهر العسل', 'باقات السفر والرحلات السياحية', ARRAY['transport'], ARRAY['سفر','سياحة','شهر عسل','تذاكر','رحلات'], 12)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.wedding_guide_banners
  (title_ar, subtitle_ar, badge_text, button_text, sort_order)
SELECT
  'دليل العرسان',
  'كل ما تحتاجه لفرحتك في مكان واحد',
  'تجهيزات زواج متكاملة .. في مكان واحد',
  'تصفح التصنيفات',
  1
WHERE NOT EXISTS (SELECT 1 FROM public.wedding_guide_banners);

INSERT INTO public.platform_settings (key, value, description, updated_at)
VALUES (
  'wedding_guide_config',
  '{"section_order":["featured","top_rated","newest","offers"],"show_featured":true,"show_top_rated":true,"show_newest":true,"show_offers":true}'::text,
  'إعدادات ترتيب وظهور أقسام دليل العرسان',
  NOW()
)
ON CONFLICT (key) DO NOTHING;

NOTIFY pgrst, 'reload schema';
