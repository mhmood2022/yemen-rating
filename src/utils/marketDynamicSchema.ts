import type { YRSelectOption } from '../components/common/YRSelect';
import {
  saveTabFormField,
  saveTabFieldOption,
  type TabFieldType,
  type TabFormField,
} from '../services/communityTabsAdminService';

export interface MarketSeedFieldDef {
  field_key: string;
  label: string;
  field_type: TabFieldType;
  placeholder: string;
  is_required: boolean;
  card_display: boolean;
  options?: string[];
}

export const PHONE_MARKET_SEED_FIELDS: MarketSeedFieldDef[] = [
  {
    field_key: 'category',
    label: 'القسم',
    field_type: 'select',
    placeholder: 'اختر القسم...',
    is_required: true,
    card_display: false,
    options: [
      'الهواتف',
      'الآيبادات والأجهزة اللوحية',
      'الحواسيب واللابتوبات',
      'الإكسسوارات',
      'الصيانة والبرمجة',
      'الشرائح وخدمات الاتصال',
    ],
  },
  {
    field_key: 'brand',
    label: 'الشركة المصنعة',
    field_type: 'select',
    placeholder: 'اختر الشركة...',
    is_required: true,
    card_display: false,
    options: [
      'آبل',
      'سامسونج',
      'شاومي',
      'هواوي',
      'هونر',
      'أوبو',
      'ريلمي',
      'فيفو',
      'ون بلس',
      'جوجل بيكسل',
      'تكنو',
      'إنفينيكس',
      'نوكيا',
      'موتورولا',
      'أخرى',
    ],
  },
  {
    field_key: 'model',
    label: 'الموديل / النوع',
    field_type: 'select',
    placeholder: 'اختر الموديل...',
    is_required: true,
    card_display: false,
    options: [],
  },
  {
    field_key: 'storage',
    label: 'مساحة التخزين',
    field_type: 'select',
    placeholder: 'اختر التخزين...',
    is_required: false,
    card_display: true,
    options: ['16 جيجا', '32 جيجا', '64 جيجا', '128 جيجا', '256 جيجا', '512 جيجا', '1 تيرا', '2 تيرا'],
  },
  {
    field_key: 'ram',
    label: 'الذاكرة العشوائية (الرام)',
    field_type: 'select',
    placeholder: 'اختر الرام...',
    is_required: false,
    card_display: true,
    options: ['4 جيجا', '6 جيجا', '8 جيجا', '12 جيجا', '16 جيجا', '24 جيجا', '32 جيجا'],
  },
  {
    field_key: 'processor',
    label: 'المعالج',
    field_type: 'select',
    placeholder: 'اختر المعالج...',
    is_required: false,
    card_display: true,
    options: [
      'معالج آبل A18 برو',
      'معالج آبل A17 برو',
      'معالج آبل A16',
      'معالج آبل سلسلة M',
      'سناب دراجون 8 إيليت',
      'سناب دراجون 8 الجيل 3',
      'سناب دراجون 8 الجيل 2',
      'سناب دراجون الفئة المتوسطة',
      'ميدياتيك دايمنستي',
      'ميدياتيك هيليو',
      'سامسونج إكسينوس',
      'جوجل تنسور',
      'هواوي كيرين',
      'إنتل كور',
      'أيه إم دي رايزن',
    ],
  },
  {
    field_key: 'simSupport',
    label: 'دعم الشريحة والشبكة',
    field_type: 'select',
    placeholder: 'اختر نوع الشريحة...',
    is_required: false,
    card_display: true,
    options: [
      'شريحة واحدة',
      'شريحتان',
      'شريحة إلكترونية',
      'شريحة + شريحة إلكترونية',
      'يمن موبايل',
      'شريحتان + يمن موبايل',
      'جميع الشبكات',
      'واي فاي فقط',
    ],
  },
  {
    field_key: 'condition',
    label: 'الحالة',
    field_type: 'select',
    placeholder: 'اختر الحالة...',
    is_required: true,
    card_display: true,
    options: ['جديد', 'مستعمل نظيف', 'مجدد'],
  },
  {
    field_key: 'color',
    label: 'اللون',
    field_type: 'select',
    placeholder: 'اختر اللون...',
    is_required: false,
    card_display: false,
    options: [
      'تيتانيوم طبيعي',
      'أسود',
      'أبيض',
      'فضي',
      'رمادي',
      'ذهبي',
      'أزرق',
      'أخضر',
      'بنفسجي',
      'أحمر',
      'برونزي',
    ],
  },
  {
    field_key: 'delivery',
    label: 'التوصيل',
    field_type: 'select',
    placeholder: 'اختر حالة التوصيل...',
    is_required: false,
    card_display: false,
    options: ['متوفر', 'غير متوفر'],
  },
  {
    field_key: 'negotiable',
    label: 'قابل للتفاوض',
    field_type: 'select',
    placeholder: 'هل السعر قابل للتفاوض؟',
    is_required: false,
    card_display: false,
    options: ['نعم', 'لا'],
  },
  {
    field_key: 'city',
    label: 'المحافظة',
    field_type: 'select',
    placeholder: 'اختر المحافظة...',
    is_required: true,
    card_display: true,
    options: ['صنعاء', 'عدن', 'تعز', 'حضرموت', 'إب', 'ذمار', 'الحديدة', 'أخرى'],
  },
];

export const ENERGY_MARKET_SEED_FIELDS: MarketSeedFieldDef[] = [
  {
    field_key: 'primaryType',
    label: 'نوع المنتج',
    field_type: 'select',
    placeholder: 'اختر نوع المنتج...',
    is_required: true,
    card_display: true,
    options: ['بطارية', 'لوح شمسي', 'انفرتر', 'منظومة كاملة', 'سخان شمسي', 'منظم شحن', 'غطاس شمسي', 'أخرى'],
  },
  {
    field_key: 'energyBrand',
    label: 'الشركة / الماركة',
    field_type: 'select',
    placeholder: 'اختر الشركة أو اكتبها يدوياً...',
    is_required: false,
    card_display: true,
    options: ['لورينتز', 'شيمجي', 'ليو', 'ديي', 'جروات', 'ماست', 'لونجي', 'جينكو', 'ترينا', 'كانديان سولار', 'كوبكس', 'جي بي', 'لوتس', 'أخرى'],
  },
  {
    field_key: 'batteryType',
    label: 'نوع البطارية',
    field_type: 'select',
    placeholder: 'اختر نوع البطارية...',
    is_required: false,
    card_display: true,
    options: ['ليثيوم فوسفات', 'جل', 'ليثيوم أيون', 'جافة', 'سائلة', 'أخرى'],
  },
  {
    field_key: 'capacity',
    label: 'السعة / القدرة',
    field_type: 'select',
    placeholder: 'اختر السعة أو القدرة...',
    is_required: false,
    card_display: true,
    options: [
      '١٠٠ أمبير',
      '١٥٠ أمبير',
      '٢٠٠ أمبير',
      '٢٥٠ أمبير',
      '٣٠٠ أمبير',
      '٣٠٠ واط',
      '٤٥٠ واط',
      '٥٥٠ واط',
      '٦٠٠ واط',
      '٣ كيلو واط',
      '٥ كيلو واط',
      '٨ كيلو واط',
      '١٠ كيلو واط',
      'أخرى',
    ],
  },
  {
    field_key: 'voltage',
    label: 'الجهد الكهربائي',
    field_type: 'select',
    placeholder: 'اختر الجهد...',
    is_required: false,
    card_display: true,
    options: ['١٢ فولت', '٢٤ فولت', '٤٨ فولت', '٥١.٢ فولت', 'أخرى'],
  },
  {
    field_key: 'warranty',
    label: 'الضمان',
    field_type: 'select',
    placeholder: 'اختر مدة الضمان...',
    is_required: false,
    card_display: true,
    options: ['٦ أشهر', 'سنة', 'سنتان', '٣ سنوات', '٥ سنوات', '١٠ سنوات', 'بدون ضمان'],
  },
  {
    field_key: 'condition',
    label: 'الحالة',
    field_type: 'select',
    placeholder: 'اختر الحالة...',
    is_required: true,
    card_display: true,
    options: ['جديد', 'مستعمل نظيف', 'مستعمل فيه ملاحظة'],
  },
  {
    field_key: 'governorate',
    label: 'المحافظة',
    field_type: 'select',
    placeholder: 'اختر المحافظة...',
    is_required: true,
    card_display: true,
    options: ['صنعاء', 'عدن', 'تعز', 'حضرموت', 'إب', 'ذمار', 'الحديدة', 'أخرى'],
  },
];

export const CARS_MARKET_SEED_FIELDS: MarketSeedFieldDef[] = [
  {
    field_key: 'primaryType',
    label: 'نوع المركبة',
    field_type: 'select',
    placeholder: 'اختر نوع المركبة...',
    is_required: true,
    card_display: true,
    options: ['سيارة', 'دراجة نارية', 'أخرى'],
  },
  {
    field_key: 'brand',
    label: 'الشركة المصنعة',
    field_type: 'select',
    placeholder: 'اختر الشركة...',
    is_required: true,
    card_display: false,
    options: [
      'تويوتا',
      'هيونداي',
      'كيا',
      'نيسان',
      'ميتسوبيشي',
      'سوزوكي',
      'هوندا',
      'مازدا',
      'فورد',
      'مرسيدس',
      'بي إم دبليو',
      'أخرى',
    ],
  },
  {
    field_key: 'model',
    label: 'الطراز / الفئة',
    field_type: 'select',
    placeholder: 'اختر الطراز...',
    is_required: false,
    card_display: false,
    options: [],
  },
  {
    field_key: 'year',
    label: 'سنة الصنع (الموديل)',
    field_type: 'select',
    placeholder: 'اختر السنة...',
    is_required: false,
    card_display: true,
    options: Array.from({ length: 2026 - 1995 + 1 }, (_, i) => String(2026 - i)),
  },
  {
    field_key: 'mileage',
    label: 'الممشى',
    field_type: 'select',
    placeholder: 'اختر الممشى...',
    is_required: false,
    card_display: true,
    options: [
      'جديد (0 كم)',
      'أقل من 10,000 كم',
      'أقل من 50,000 كم',
      'أقل من 100,000 كم',
      'أقل من 200,000 كم',
      'أكثر من 200,000 كم',
    ],
  },
  {
    field_key: 'fuel',
    label: 'نوع الوقود',
    field_type: 'select',
    placeholder: 'اختر الوقود...',
    is_required: false,
    card_display: true,
    options: ['بنزين', 'ديزل', 'هجين', 'كهرباء', 'غاز'],
  },
  {
    field_key: 'gear',
    label: 'ناقل الحركة (الجير)',
    field_type: 'select',
    placeholder: 'اختر نوع الجير...',
    is_required: false,
    card_display: true,
    options: ['أوتوماتيك', 'عادي', 'تتابعي (متغير)'],
  },
  {
    field_key: 'body',
    label: 'نوع الهيكل',
    field_type: 'select',
    placeholder: 'اختر الهيكل...',
    is_required: false,
    card_display: false,
    options: ['سيدان', 'دفع رباعي', 'بيك أب', 'هاتشباك', 'فان'],
  },
  {
    field_key: 'color',
    label: 'اللون',
    field_type: 'select',
    placeholder: 'اختر اللون...',
    is_required: false,
    card_display: false,
    options: ['أبيض', 'فضي', 'أسود', 'رمادي', 'أزرق', 'أحمر', 'أخرى'],
  },
  {
    field_key: 'condition',
    label: 'الحالة',
    field_type: 'select',
    placeholder: 'اختر الحالة...',
    is_required: true,
    card_display: true,
    options: ['جديد وكالة', 'مستعمل نظيف', 'مستعمل فيه ملاحظات'],
  },
  {
    field_key: 'governorate',
    label: 'المحافظة',
    field_type: 'select',
    placeholder: 'اختر المحافظة...',
    is_required: true,
    card_display: true,
    options: ['صنعاء', 'عدن', 'تعز', 'حضرموت', 'إب', 'ذمار', 'الحديدة', 'أخرى'],
  },
];

export function getSeedFieldsForKind(
  kind: 'phones' | 'energy' | 'cars' | null
): MarketSeedFieldDef[] {
  if (kind === 'phones') return PHONE_MARKET_SEED_FIELDS;
  if (kind === 'energy') return ENERGY_MARKET_SEED_FIELDS;
  if (kind === 'cars') return CARS_MARKET_SEED_FIELDS;
  return [];
}

export async function seedMarketDefaultFields(
  sectionId: string,
  kind: 'phones' | 'energy' | 'cars'
): Promise<{ ok: boolean; count: number; error?: string }> {
  const defs = getSeedFieldsForKind(kind);
  let count = 0;
  for (let i = 0; i < defs.length; i++) {
    const def = defs[i];
    const res = await saveTabFormField({
      section_id: sectionId,
      field_key: def.field_key,
      label: def.label,
      field_type: def.field_type,
      placeholder: def.placeholder,
      is_required: def.is_required,
      is_visible: true,
      is_active: true,
      card_display: def.card_display,
      sort_order: i + 1,
    });
    if (!res.ok || !res.field) {
      return { ok: false, count, error: res.error || 'تعذر حفظ الحقل' };
    }
    count++;
    if (def.field_type === 'select' && Array.isArray(def.options) && def.options.length > 0) {
      for (let j = 0; j < def.options.length; j++) {
        const opt = def.options[j];
        await saveTabFieldOption({
          field_id: res.field.id,
          section_id: sectionId,
          option_value: opt,
          option_label: opt,
          sort_order: j + 1,
          is_active: true,
        });
      }
    }
  }
  return { ok: true, count };
}

export interface ResolvedAdminField {
  visible: boolean;
  required: boolean;
  label: string;
  placeholder: string;
  options: YRSelectOption[];
  cardDisplay: boolean;
}

export function resolveAdminFieldConfig(
  schemaFields: TabFormField[],
  fieldKey: string,
  fallbackLabel: string,
  fallbackOptions: YRSelectOption[],
  fallbackRequired = false,
  fallbackPlaceholder?: string
): ResolvedAdminField {
  const matched = schemaFields.find((f) => f.field_key === fieldKey);
  if (!matched) {
    return {
      visible: true,
      required: fallbackRequired,
      label: fallbackLabel,
      placeholder: fallbackPlaceholder || `اختر ${fallbackLabel}...`,
      options: fallbackOptions,
      cardDisplay: true,
    };
  }

  const activeOpts = (matched.options || [])
    .filter((o) => o.is_active)
    .map((o) => ({ value: o.option_value, label: o.option_label }));

  return {
    visible: matched.is_active && matched.is_visible,
    required: matched.is_required,
    label: matched.label || fallbackLabel,
    placeholder: matched.placeholder || fallbackPlaceholder || `اختر ${matched.label || fallbackLabel}...`,
    options: activeOpts.length > 0 ? activeOpts : fallbackOptions,
    cardDisplay: matched.card_display,
  };
}

export function getAdminExtraFields(
  schemaFields: TabFormField[],
  builtinKeys: Set<string>
): TabFormField[] {
  return schemaFields.filter(
    (f) => f.is_active && f.is_visible && !builtinKeys.has(f.field_key)
  );
}
