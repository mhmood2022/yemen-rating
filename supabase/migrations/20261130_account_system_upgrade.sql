-- ============================================================================
-- Yemen Rating: Account, Sidebar, Bookmarks, Help, Support, Recovery & Passkeys
-- Safe, Additive & Idempotent Migration (Zero destructive operations)
-- ============================================================================

-- 1. توسيع جدول profiles بأعمدة غير مؤثرة على البيانات الحالية
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS normalized_phone text,
  ADD COLUMN IF NOT EXISTS privacy_settings jsonb NOT NULL DEFAULT '{"show_online": true, "allow_dm": true}'::jsonb,
  ADD COLUMN IF NOT EXISTS notification_settings jsonb NOT NULL DEFAULT '{"replies": true, "likes": true, "follows": true, "support": true, "subscriptions": true}'::jsonb,
  ADD COLUMN IF NOT EXISTS legacy_email_exempt boolean NOT NULL DEFAULT false;

-- فهرس فريد جزئي للهاتف الموحد للأرقام الصالحة فقط (يُطبق بعد التأكد من عدم التكرار)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_profiles_normalized_phone_unique'
  ) THEN
    -- تطبيع أولي غير إجباري للأرقام اليمنية الصالحة فقط دون المساس بالأرقام غير القياسية القديمة
    UPDATE public.profiles
    SET normalized_phone = regexp_replace(
      regexp_replace(trim(phone), '^(?:\+967|00967|967)', ''),
      '[^0-9]', '', 'g'
    )
    WHERE normalized_phone IS NULL
      AND phone IS NOT NULL
      AND regexp_replace(regexp_replace(trim(phone), '^(?:\+967|00967|967)', ''), '[^0-9]', '', 'g') ~ '^(77|78|73|71)[0-9]{7}$';

    -- إنشاء الفهرس الفريد فقط إذا لم تكن هناك تكرارات فعلية
    IF NOT EXISTS (
      SELECT normalized_phone FROM public.profiles
      WHERE normalized_phone IS NOT NULL AND normalized_phone <> ''
      GROUP BY normalized_phone HAVING count(*) > 1
    ) THEN
      CREATE UNIQUE INDEX idx_profiles_normalized_phone_unique
        ON public.profiles (normalized_phone)
        WHERE normalized_phone IS NOT NULL AND normalized_phone <> '';
    END IF;
  END IF;
END $$;

-- 2. جدول السجل / العلامات المرجعية الحقيقي (Bookmarks)
CREATE TABLE IF NOT EXISTS public.user_bookmarks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  item_type text NOT NULL DEFAULT 'post' CHECK (item_type IN ('post', 'business')),
  item_id text NOT NULL,
  business_id uuid REFERENCES public.businesses(id) ON DELETE SET NULL,
  snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, item_type, item_id)
);

CREATE INDEX IF NOT EXISTS idx_user_bookmarks_user_created ON public.user_bookmarks (user_id, created_at DESC);
ALTER TABLE public.user_bookmarks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "bookmarks_select_own" ON public.user_bookmarks;
CREATE POLICY "bookmarks_select_own" ON public.user_bookmarks
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "bookmarks_insert_own" ON public.user_bookmarks;
CREATE POLICY "bookmarks_insert_own" ON public.user_bookmarks
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "bookmarks_delete_own" ON public.user_bookmarks;
CREATE POLICY "bookmarks_delete_own" ON public.user_bookmarks
  FOR DELETE USING (auth.uid() = user_id);

-- 3. جدول مركز المساعدة والأسئلة الشائعة
CREATE TABLE IF NOT EXISTS public.help_articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  category text NOT NULL,
  title text NOT NULL,
  summary text NOT NULL DEFAULT '',
  content text NOT NULL,
  faq_items jsonb NOT NULL DEFAULT '[]'::jsonb,
  sort_order integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.help_articles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "help_articles_public_read" ON public.help_articles;
CREATE POLICY "help_articles_public_read" ON public.help_articles
  FOR SELECT USING (is_published = true OR EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'super_admin')
  ));

DROP POLICY IF EXISTS "help_articles_admin_all" ON public.help_articles;
CREATE POLICY "help_articles_admin_all" ON public.help_articles
  FOR ALL USING (EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'super_admin')
  )) WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'super_admin')
  ));

INSERT INTO public.help_articles (slug, category, title, summary, content, faq_items, sort_order) VALUES
('account-management', 'إنشاء الحساب وإدارته', 'إنشاء الحساب الشخصي وإدارته في يمن ريتنج',
 'طريقة التسجيل برقم الهاتف اليمني أو البريد الإلكتروني وإدارة بيانات ملفك الشخصي وحماية حسابك.',
 'يمكنك إنشاء حساب شخصي باستخدام رقم هاتفك اليمني (9 أرقام) أو البريد الإلكتروني مع تعيين كلمة مرور خاصة بحسابك في يمن ريتنج. من واجهة الحساب يمكنك تعديل الاسم، اسم المعرف، النبذة التعريفية، الصورة الشخصية والغلاف. كما يوفر النظام كود استرداد حساب ثابت يتيح لك استعادة حسابك عند نسيان كلمة المرور.',
 '[{"q":"كيف أحمي حسابي إذا نسيت كلمة المرور؟","a":"احفظ كود استرداد الحساب الثابت الموجود في واجهة الحساب أو الإعدادات بمكان آمن ولا تشاركه مع أحد."},{"q":"هل يمكنني استخدام رقم هاتفي اليمني للتسجيل؟","a":"نعم، يدعم النظام التسجيل والدخول برقم الهاتف اليمني الصحيح المكون من 9 أرقام أو بالبريد الإلكتروني."}]'::jsonb, 1),
('community-posts', 'استخدام المجتمع والمنشورات', 'المشاركة في مجتمع يمن ريتنج وحفظ المنشورات',
 'نشر التغريدات والردود وإعادة النشر وحفظ المنشورات في السجل.',
 'في قسم المجتمع يمكنك متابعة الحسابات والمنشآت، نشر المشاركات النصية والوسائط، الرد، إعادة النشر أو الاقتباس، والإبلاغ عن المحتوى المخالف. عند تصفحك بأكثر من هوية يمكنك التبديل بين النشر بحسابك الشخصي أو بصفحة نشاطك التجاري. استخدم زر العلامة المرجعية لحفظ أي منشور في قسم السجل بالقائمة الجانبية.',
 '[{"q":"أين أجد المنشورات التي حفظتها؟","a":"افتح القائمة الجانبية واختر السجل لعرض جميع العناصر المحفوظة وإدارتها."},{"q":"هل يختلط نشري الشخصي مع منشورات منشأتي؟","a":"لا، يحافظ النظام على فصل الهوية النشطة حسب اختيارك داخل المجتمع."}]'::jsonb, 2),
('business-pages', 'إنشاء الصفحات التجارية وإدارتها', 'إدارة صفحة النشاط التجاري وفصل الهوية',
 'خطوات إنشاء صفحة نشاطك التجاري وتحديث معلوماتها والتواصل باسمها.',
 'يتيح يمن ريتنج لأصحاب الأنشطة إنشاء صفحة نشاط تجاري مستقلة تشمل الشعار، الغلاف، الفروع، أوقات العمل، ووسائل التواصل. عند تفعيل هوية النشاط التجاري في المجتمع، تعكس القائمة الجانبية واشتراكاتك ودعمك بيانات النشاط التجاري فقط دون خلطها ببياناتك الشخصية.',
 '[{"q":"هل أحتاج لحساب جديد لإدارة نشاطي التجاري؟","a":"لا، يمكنك إدارة صفحتك التجارية من نفس حسابك مع فصل كامل للهوية والاشتراكات وطلبات الدعم."}]'::jsonb, 3),
('reviews-ratings', 'التقييمات والمراجعات', 'نظام التقييمات والمراجعات للبنوك والمنشآت',
 'كيف تكتب تقييماً حقيقياً ومفيداً للمنشآت والبنوك والخدمات.',
 'يمكن للمستخدمين المسجلين إضافة تقييمات بالنجوم وتعليقات على المنشآت والبنوك والمحافظ المسجلة في الدليل لمساعدة الآخرين في اختيار أفضل الخدمات.',
 '[{"q":"هل يمكن تعديل أو حذف التقييم المخالف؟","a":"تخضع التقييمات للمراجعة الرقابية لضمان المصداقية ومنع الإساءة."}]'::jsonb, 4),
('ads-subscriptions', 'الإعلانات والاشتراكات', 'العضويات والاشتراكات الإعلانية وإثباتات الدفع',
 'متابعة باقات التوثيق واشتراكات الإعلانات وسجل المدفوعات.',
 'من صفحة العضوية والاشتراكات في القائمة الجانبية يمكنك متابعة اشتراكك الحالي وتواريخ بدايته ونهايته وسجل مدفوعاتك. تُعرض اشتراكات الحساب الشخصي بشكل منفصل تماماً عن اشتراكات وإعلانات النشاط التجاري.',
 '[{"q":"كيف أتابع حالة طلب الدفع أو الإعلان؟","a":"افتح العضوية والاشتراكات من القائمة الجانبية للاطلاع على حالة كل طلب وموعد انتهائه."}]'::jsonb, 5),
('phone-market', 'سوق الهواتف', 'دليل وأسعار وإعلانات الهواتف في اليمن',
 'تصفح مواصفات وأسعار الهواتف وإعلانات السوق المميزة.',
 'يعرض سوق الهواتف قوائم الأجهزة المصنفة حسب الفئات مع إمكانية تصفح العروض المميزة والإعلانات المعتمدة.',
 '[{"q":"كيف أنشر إعلاناً في سوق الهواتف؟","a":"تتوفر باقات إعلانات سوق الهواتف ضمن نظام اشتراكات الإعلانات المعروض في صفحة المنشآت والاشتراكات."}]'::jsonb, 6),
('real-estate-auctions-jobs', 'العقارات والمزادات والوظائف', 'أقسام العقارات والمزادات الحية والوظائف',
 'تصفح الفرص الوظيفية، العقارات المعروضة، والمزادات.',
 'تضم المنصة أقساماً متخصصة للوظائف والعقارات والمزادات، حيث يمكنك استعراض التفاصيل والتقديم على الوظائف أو متابعة تفاصيل العقارات والمزادات المتاحة.',
 '[{"q":"هل تشمل هذه الأقسام تغريدات وإعلانات؟","a":"نعم، تتكامل الأقسام المتخصصة مع التبويبات المعتمدة من إدارة المنصة."}]'::jsonb, 7),
('verification-badges', 'التوثيق والشارات', 'شارات التوثيق الشخصية والتجارية',
 'معنى شارات التوثيق وكيفية الترقية لها.',
 'تمنح المنصة شارات توثيق للحسابات الشخصية وصفحات المنشآت المعتمدة بعد استيفاء شروط الباقة ومراجعة إثبات الدفع من فريق الإدارة.',
 '[{"q":"ما الفرق بين توثيق الحساب الشخصي وتوثيق المنشأة؟","a":"كل توثيق مستقل عن الآخر في الباقة والمدة وسجل المدفوعات والهوية المعروضة."}]'::jsonb, 8)
ON CONFLICT (slug) DO NOTHING;

-- 4. تطوير نظام التواصل والدعم الفني (مع الحفاظ على user_support_messages الحالي)
ALTER TABLE public.user_support_messages
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'general',
  ADD COLUMN IF NOT EXISTS attachment_url text,
  ADD COLUMN IF NOT EXISTS scope text NOT NULL DEFAULT 'account',
  ADD COLUMN IF NOT EXISTS business_id uuid REFERENCES public.businesses(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS business_name text,
  ADD COLUMN IF NOT EXISTS unread_for_user boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE TABLE IF NOT EXISTS public.support_ticket_replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.user_support_messages(id) ON DELETE CASCADE,
  sender_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  sender_role text NOT NULL CHECK (sender_role IN ('user', 'admin')),
  sender_name text NOT NULL DEFAULT 'مستخدم',
  message text NOT NULL,
  attachment_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_support_replies_ticket ON public.support_ticket_replies (ticket_id, created_at ASC);
ALTER TABLE public.support_ticket_replies ENABLE ROW LEVEL SECURITY;

-- سياسات RLS محكمة لـ user_support_messages و support_ticket_replies
ALTER TABLE public.user_support_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read support" ON public.user_support_messages;
DROP POLICY IF EXISTS "Public insert support" ON public.user_support_messages;
DROP POLICY IF EXISTS "Admin update support" ON public.user_support_messages;

DROP POLICY IF EXISTS "support_msg_delete_admin" ON public.user_support_messages;
CREATE POLICY "support_msg_delete_admin" ON public.user_support_messages
  FOR DELETE USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'super_admin'))
  );

DROP POLICY IF EXISTS "support_msg_select_own_or_admin" ON public.user_support_messages;
CREATE POLICY "support_msg_select_own_or_admin" ON public.user_support_messages
  FOR SELECT USING (
    auth.uid() = user_id OR EXISTS (
      SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'super_admin')
    )
  );

DROP POLICY IF EXISTS "support_msg_insert_own" ON public.user_support_messages;
CREATE POLICY "support_msg_insert_own" ON public.user_support_messages
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL AND auth.uid() = user_id);

DROP POLICY IF EXISTS "support_msg_update_own_or_admin" ON public.user_support_messages;
DROP POLICY IF EXISTS "support_msg_update_admin" ON public.user_support_messages;
CREATE POLICY "support_msg_update_admin" ON public.user_support_messages
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'super_admin')
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'super_admin')
    )
  );

DROP POLICY IF EXISTS "support_msg_update_own" ON public.user_support_messages;
CREATE POLICY "support_msg_update_own" ON public.user_support_messages
  FOR UPDATE USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.guard_support_msg_user_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'super_admin')
  ) THEN
    RETURN NEW;
  END IF;

  IF NEW.user_id IS DISTINCT FROM OLD.user_id
    OR NEW.reply IS DISTINCT FROM OLD.reply
    OR NEW.replied_at IS DISTINCT FROM OLD.replied_at
    OR NEW.scope IS DISTINCT FROM OLD.scope
    OR NEW.business_id IS DISTINCT FROM OLD.business_id THEN
    RAISE EXCEPTION 'غير مصرح بتعديل بيانات الإدارة في تذكرة الدعم';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status <> 'PENDING' THEN
    RAISE EXCEPTION 'غير مصرح بتغيير حالة التذكرة';
  END IF;

  RETURN NEW;
END;
$;

DROP TRIGGER IF EXISTS tr_guard_support_msg_user_update ON public.user_support_messages;
CREATE TRIGGER tr_guard_support_msg_user_update
  BEFORE UPDATE ON public.user_support_messages
  FOR EACH ROW EXECUTE FUNCTION public.guard_support_msg_user_update();

DROP POLICY IF EXISTS "support_replies_select_own_or_admin" ON public.support_ticket_replies;
CREATE POLICY "support_replies_select_own_or_admin" ON public.support_ticket_replies
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.user_support_messages t
      WHERE t.id = ticket_id AND (
        t.user_id = auth.uid() OR EXISTS (
          SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'super_admin')
        )
      )
    )
  );

DROP POLICY IF EXISTS "support_replies_insert_own_or_admin" ON public.support_ticket_replies;
CREATE POLICY "support_replies_insert_own_or_admin" ON public.support_ticket_replies
  FOR INSERT WITH CHECK (
    (sender_role = 'user' AND auth.uid() = sender_id AND EXISTS (
      SELECT 1 FROM public.user_support_messages t WHERE t.id = ticket_id AND t.user_id = auth.uid()
    ))
    OR
    (sender_role = 'admin' AND EXISTS (
      SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'super_admin')
    ))
  );

-- تريجر إشعار تلقائي للمستخدم عند وصول رد جديد من الإدارة
CREATE OR REPLACE FUNCTION public.notify_user_on_support_reply()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ticket public.user_support_messages%ROWTYPE;
BEGIN
  IF TG_TABLE_NAME = 'support_ticket_replies' THEN
    IF NEW.sender_role <> 'admin' THEN
      RETURN NEW;
    END IF;
    SELECT * INTO v_ticket FROM public.user_support_messages WHERE id = NEW.ticket_id;
    IF v_ticket.user_id IS NOT NULL THEN
      UPDATE public.user_support_messages
      SET unread_for_user = true, status = 'REPLIED', reply = NEW.message, replied_at = now(), updated_at = now()
      WHERE id = NEW.ticket_id;

      INSERT INTO public.notifications (user_id, title, message, read)
      VALUES (
        v_ticket.user_id,
        CASE WHEN COALESCE(v_ticket.scope, 'account') = 'business' OR (v_ticket.metadata->>'scope') = 'business'
          THEN '[BIZ] رد جديد من الدعم الفني'
          ELSE 'رد جديد من الدعم الفني'
        END,
        CASE WHEN COALESCE(v_ticket.scope, 'account') = 'business' OR (v_ticket.metadata->>'scope') = 'business'
          THEN 'لصفحة المنشأة (' || COALESCE(v_ticket.business_name, v_ticket.metadata->>'business_name', 'نشاطك') || '): ' || left(NEW.message, 120)
          ELSE left(NEW.message, 140)
        END,
        false
      );
    END IF;
    RETURN NEW;
  ELSIF TG_TABLE_NAME = 'user_support_messages' THEN
    IF NEW.reply IS NOT NULL AND NEW.reply IS DISTINCT FROM OLD.reply AND NEW.user_id IS NOT NULL THEN
      NEW.unread_for_user := true;
      NEW.updated_at := now();
      INSERT INTO public.notifications (user_id, title, message, read)
      VALUES (
        NEW.user_id,
        CASE WHEN COALESCE(NEW.scope, 'account') = 'business' OR (NEW.metadata->>'scope') = 'business'
          THEN '[BIZ] رد جديد من الدعم الفني'
          ELSE 'رد جديد من الدعم الفني'
        END,
        CASE WHEN COALESCE(NEW.scope, 'account') = 'business' OR (NEW.metadata->>'scope') = 'business'
          THEN 'لصفحة المنشأة (' || COALESCE(NEW.business_name, NEW.metadata->>'business_name', 'نشاطك') || '): ' || left(NEW.reply, 120)
          ELSE left(NEW.reply, 140)
        END,
        false
      );
    END IF;
    RETURN NEW;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_support_reply_notify ON public.support_ticket_replies;
CREATE TRIGGER tr_support_reply_notify
  AFTER INSERT ON public.support_ticket_replies
  FOR EACH ROW EXECUTE FUNCTION public.notify_user_on_support_reply();

DROP TRIGGER IF EXISTS tr_support_msg_reply_notify ON public.user_support_messages;
CREATE TRIGGER tr_support_msg_reply_notify
  BEFORE UPDATE OF reply ON public.user_support_messages
  FOR EACH ROW EXECUTE FUNCTION public.notify_user_on_support_reply();

-- 5. جداول كود الاسترداد الثابت المشفر + الحماية من التخمين + سجل وصول الدعم (مغلقة عن الواجهة تماماً)
CREATE TABLE IF NOT EXISTS public.user_recovery_codes (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  encrypted_code text NOT NULL,
  iv text NOT NULL,
  auth_tag text NOT NULL,
  code_hash text UNIQUE NOT NULL,
  normalized_phone text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.recovery_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_key text UNIQUE NOT NULL,
  phone_hash text,
  ip_hash text,
  device_hash text,
  failed_count integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  last_attempt_at timestamptz NOT NULL DEFAULT now(),
  suspicious boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS public.recovery_access_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_email text,
  actor_role text,
  target_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason text NOT NULL,
  accessed_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.recovery_reset_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  phone_normalized text,
  ip_hash text,
  reset_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.auth_rate_limits (
  rate_key text PRIMARY KEY,
  attempts integer NOT NULL DEFAULT 0,
  window_start timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz
);

ALTER TABLE public.user_recovery_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recovery_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recovery_access_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recovery_reset_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_rate_limits ENABLE ROW LEVEL SECURITY;
-- لا توجد سياسات للعميل/المستخدم لهذه الجداول: تُدار حصرياً عبر خادم API بصلاحية service_role

-- 6. جداول البصمة / Passkeys (WebAuthn)
CREATE TABLE IF NOT EXISTS public.user_passkeys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  credential_id text UNIQUE NOT NULL,
  public_key_spki text NOT NULL,
  algorithm integer NOT NULL DEFAULT -7,
  counter bigint NOT NULL DEFAULT 0,
  device_label text NOT NULL DEFAULT 'جهاز موثق',
  transports text[] NOT NULL DEFAULT '{}',
  backed_up boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.webauthn_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge text UNIQUE NOT NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('register', 'login')),
  expires_at timestamptz NOT NULL,
  used boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_passkeys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webauthn_challenges ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "passkeys_select_own" ON public.user_passkeys;
CREATE POLICY "passkeys_select_own" ON public.user_passkeys
  FOR SELECT USING (auth.uid() = user_id);
