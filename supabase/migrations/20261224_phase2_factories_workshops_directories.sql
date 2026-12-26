-- ============================================================================
-- Yemen Rating - Phase 2: Factories & Workshops Directories (Safe & Additive)
-- ============================================================================

-- 1. حقل دور المنشأة في الأدلة لتمييز المصانع عن الموزعين والوكلاء والورش
ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS directory_role TEXT
    CHECK (directory_role IN ('factory', 'workshop', 'distributor', 'retail', 'service', 'general'));

CREATE INDEX IF NOT EXISTS idx_businesses_directory_role
  ON public.businesses (directory_role)
  WHERE directory_role IS NOT NULL;

-- 2. إضافة تصنيفات المصانع والورش تحت التصنيف الرئيسي corporate-services (دون تعديل الموجود)
DO $$
DECLARE
  v_corp UUID;
BEGIN
  SELECT id INTO v_corp FROM public.categories WHERE slug = 'corporate-services' LIMIT 1;

  -- تصنيفات دليل المصانع
  INSERT INTO public.categories (name, slug, icon, type, sort_order, category_level, is_active, description, parent_id)
  VALUES
    ('مصانع ومنشآت صناعية', 'factories', 'Factory', 'entity', 1, 'sub', true, 'المصانع والمنشآت الإنتاجية الوطنية', v_corp),
    ('مصانع الأغذية', 'factories-food', 'Utensils', 'entity', 2, 'sub', true, 'مصانع الإنتاج الغذائي والتعبئة والتصنيع الغذائي', v_corp),
    ('مصانع الأدوية', 'factories-pharma', 'Pill', 'entity', 3, 'sub', true, 'مصانع الأدوية والمستلزمات الطبية والصيدلانية', v_corp),
    ('مصانع الألبان', 'factories-dairy', 'Package', 'entity', 4, 'sub', true, 'مصانع الألبان والأجبان ومشتقات الحليب', v_corp),
    ('مصانع الحديد', 'factories-steel', 'Wrench', 'entity', 5, 'sub', true, 'مصانع الحديد والصلب والهياكل المعدنية', v_corp),
    ('مصانع البلاستيك', 'factories-plastic', 'Layers', 'entity', 6, 'sub', true, 'مصانع البلاستيك والعبوات والأنابيب البلاستيكية', v_corp),
    -- تصنيفات دليل الورش والخدمات
    ('ورش السمكرة والدهان', 'workshops-body-paint', 'Wrench', 'entity', 20, 'sub', true, 'ورش سمكرة السيارات والدهان وإصلاح الهياكل', v_corp),
    ('كهرباء السيارات', 'workshops-auto-electric', 'Sparkles', 'entity', 21, 'sub', true, 'فحص وبرمجة وكهرباء السيارات والمركبات', v_corp),
    ('ميكانيكا السيارات', 'workshops-auto-mechanic', 'Car', 'entity', 22, 'sub', true, 'ورش الصيانة الميكانيكية للمحركات والمركبات', v_corp),
    ('النجارة والمناجر', 'workshops-carpentry', 'Hammer', 'entity', 23, 'sub', true, 'مناجر الأخشاب والأثاث والأبواب الخشبية', v_corp),
    ('الألمنيوم', 'workshops-aluminum', 'Building', 'entity', 24, 'sub', true, 'ورش تصنيع وتركيب الألمنيوم والزجاج والمطابخ', v_corp),
    ('التكييف والتبريد', 'workshops-hvac', 'Waves', 'entity', 25, 'sub', true, 'صيانة وتركيب المكيفات وأنظمة التبريد المركزية', v_corp)
  ON CONFLICT (slug) DO NOTHING;
END $$;

NOTIFY pgrst, 'reload schema';
