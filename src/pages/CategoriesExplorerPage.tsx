import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight, BadgePercent, Building2, Car, Factory, GraduationCap, HeartHandshake,
  Hospital, Landmark, PlaySquare, Search, ShieldCheck, ShoppingBag, Smartphone,
  Store, Tag, Truck, Utensils, Wrench, Zap, Briefcase
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { MobileBottomNav } from '../components/navigation/MobileBottomNav';

interface SectorGroup {
  id: string;
  label: string;
  route: string;
  items: { title: string; route: string; Icon: React.ComponentType<any>; color: string }[];
}

const SECTOR_GROUPS: SectorGroup[] = [
  {
    id: 'electronics',
    label: 'الإلكترونيات والهواتف',
    route: '/phones',
    items: [
      { title: 'الهواتف الذكية', route: '/phones', Icon: Smartphone, color: 'text-[#3483FA]' },
      { title: 'الحواسيب والإكسسوارات', route: '/market?dept=electronics_phones_pc', Icon: Smartphone, color: 'text-[#4F46E5]' },
      { title: 'صيانة الأجهزة', route: '/workshops', Icon: Wrench, color: 'text-[#475569]' },
      { title: 'عروض الإلكترونيات', route: '/offers', Icon: BadgePercent, color: 'text-[#00A650]' },
    ],
  },
  {
    id: 'energy',
    label: 'الطاقة الشمسية والكهرباء',
    route: '/energy',
    items: [
      { title: 'الألواح الشمسية', route: '/energy', Icon: Zap, color: 'text-[#D97706]' },
      { title: 'البطاريات والليثيوم', route: '/energy', Icon: Zap, color: 'text-[#00A650]' },
      { title: 'الإنفرترات والمحولات', route: '/energy', Icon: Zap, color: 'text-[#3483FA]' },
      { title: 'شركات الطاقة المعتمدة', route: '/businesses', Icon: Store, color: 'text-[#333333]' },
    ],
  },
  {
    id: 'cars',
    label: 'السيارات والمركبات',
    route: '/cars',
    items: [
      { title: 'سيارات جديدة ومستعملة', route: '/classifieds?tab=vehicles', Icon: Car, color: 'text-[#333333]' },
      { title: 'قطع الغيار والإطارات', route: '/cars', Icon: Wrench, color: 'text-[#EA580C]' },
      { title: 'معارض السيارات', route: '/businesses', Icon: Store, color: 'text-[#3483FA]' },
      { title: 'ورش الصيانة وخدمات السيارات', route: '/auto-services', Icon: Wrench, color: 'text-[#475569]' },
    ],
  },
  {
    id: 'realestate',
    label: 'العقارات والأراضي',
    route: '/properties',
    items: [
      { title: 'أراضي ومخططات', route: '/properties', Icon: Building2, color: 'text-[#00A650]' },
      { title: 'شقق ومنازل وفلل', route: '/properties', Icon: Building2, color: 'text-[#3483FA]' },
      { title: 'محلات ومكاتب تجارية', route: '/properties', Icon: Store, color: 'text-[#D97706]' },
      { title: 'المكاتب العقارية', route: '/businesses', Icon: Building2, color: 'text-[#333333]' },
    ],
  },
  {
    id: 'shopping',
    label: 'التسوق والمتاجر الرسمية',
    route: '/market',
    items: [
      { title: 'السوق المركزي الشامل', route: '/market', Icon: ShoppingBag, color: 'text-[#3483FA]' },
      { title: 'المتاجر والعلامات الرسمية', route: '/stores', Icon: ShieldCheck, color: 'text-[#00A650]' },
      { title: 'الإعلانات المبوبة', route: '/classifieds', Icon: Tag, color: 'text-[#FF7733]' },
      { title: 'فيديوهات كليبس', route: '/clips', Icon: PlaySquare, color: 'text-[#E11D48]' },
    ],
  },
  {
    id: 'factories',
    label: 'المصانع والتجارة B2B',
    route: '/factories',
    items: [
      { title: 'دليل المصانع الوطنية', route: '/factories', Icon: Factory, color: 'text-[#334155]' },
      { title: 'مقارنة قدرات المصانع', route: '/factories', Icon: Factory, color: 'text-[#3483FA]' },
      { title: 'البيع بالجملة والموردين', route: '/market', Icon: Store, color: 'text-[#00A650]' },
      { title: 'الورش الصناعية', route: '/workshops', Icon: Wrench, color: 'text-[#EA580C]' },
    ],
  },
  {
    id: 'food',
    label: 'المطاعم والأغذية',
    route: '/restaurants',
    items: [
      { title: 'دليل المطاعم والكافيهات', route: '/restaurants', Icon: Utensils, color: 'text-[#EA580C]' },
      { title: 'قاعات والأعراس والولائم', route: '/wedding-guide', Icon: HeartHandshake, color: 'text-[#DB2777]' },
      { title: 'عروض المطاعم', route: '/offers', Icon: BadgePercent, color: 'text-[#00A650]' },
    ],
  },
  {
    id: 'services',
    label: 'المالية والنقل والخدمات',
    route: '/businesses',
    items: [
      { title: 'البنوك والصرافة', route: '/banks', Icon: Landmark, color: 'text-[#0F766E]' },
      { title: 'النقل والشحن بين المدن', route: '/transport', Icon: Truck, color: 'text-[#00A650]' },
      { title: 'المستشفيات والمراكز الطبية', route: '/hospitals', Icon: Hospital, color: 'text-[#DC2626]' },
      { title: 'الجامعات والمدارس والمعاهد', route: '/education', Icon: GraduationCap, color: 'text-[#2563EB]' },
      { title: 'سوق الوظائف', route: '/jobs', Icon: Briefcase, color: 'text-[#4F46E5]' },
    ],
  },
];

export const CategoriesExplorerPage: React.FC = () => {
  const navigate = useNavigate();
  const [activeGroupId, setActiveGroupId] = useState(SECTOR_GROUPS[0].id);
  const [departments, setDepartments] = useState<{ id: string; name_ar: string; slug: string }[]>([]);
  const [query, setQuery] = useState('');

  useEffect(() => {
    supabase
      .from('market_departments')
      .select('id, name_ar, slug')
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .then(({ data }) => {
        if (data) setDepartments(data as any[]);
      });
  }, []);

  const activeGroup = useMemo(
    () => SECTOR_GROUPS.find((g) => g.id === activeGroupId) || SECTOR_GROUPS[0],
    [activeGroupId]
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return activeGroup.items;
    return SECTOR_GROUPS.flatMap((g) => g.items).filter((i) => i.title.toLowerCase().includes(q));
  }, [activeGroup, query]);

  return (
    <div className="min-h-screen bg-white text-[#333333] pb-16 flex flex-col" dir="rtl">
      <header className="sticky top-0 z-40 bg-[#FFE600] px-3 py-2.5 shadow-2xs space-y-2">
        <div className="max-w-[960px] mx-auto flex items-center gap-2">
          <button onClick={() => navigate(-1)} className="w-8 h-8 rounded-full hover:bg-black/5 flex items-center justify-center">
            <ArrowRight size={20} />
          </button>
          <h1 className="text-[15px] font-bold text-[#333333]">الأقسام والتصنيفات</h1>
        </div>
        <div className="max-w-[960px] mx-auto flex items-center h-9 bg-white rounded-full px-3 gap-2 shadow-2xs">
          <Search size={15} className="text-[#999999]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث داخل الأقسام..."
            className="flex-1 bg-transparent text-xs outline-none"
          />
        </div>
      </header>

      {/* تقسيم الشاشة المطابق لصورة Mercado Libre 4 */}
      <div className="flex-1 max-w-[960px] w-full mx-auto flex min-h-0 border-b border-[#EBEBEB]">
        {/* القائمة الجانبية */}
        <aside className="w-[34%] sm:w-[240px] bg-[#F5F5F5] border-l border-[#E6E6E6] overflow-y-auto divide-y divide-[#EBEBEB]">
          {SECTOR_GROUPS.map((g) => {
            const active = g.id === activeGroupId;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => { setActiveGroupId(g.id); setQuery(''); }}
                className={`w-full text-right px-3 py-3.5 text-[12px] leading-snug transition relative ${
                  active
                    ? 'bg-white text-[#3483FA] font-bold border-r-4 border-[#3483FA]'
                    : 'text-[#333333] hover:bg-white/60'
                }`}
              >
                {g.label}
              </button>
            );
          })}
        </aside>

        {/* شبكة الأيقونات الدائرية في العمود المقابل */}
        <main className="flex-1 bg-white p-3.5 overflow-y-auto space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[13px] font-bold text-[#333333]">
              {query.trim() ? 'نتائج البحث في الأقسام' : activeGroup.label}
            </h2>
            <button
              type="button"
              onClick={() => navigate(activeGroup.route)}
              className="text-[11.5px] font-semibold text-[#3483FA]"
            >
              تصفح الكل ←
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {filteredItems.map((item) => {
              const Icon = item.Icon;
              return (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => navigate(item.route)}
                  className="flex flex-col items-center text-center gap-2 group"
                >
                  <div className="w-[72px] h-[72px] rounded-full bg-[#F5F7FA] group-hover:bg-[#E3EDFB] flex items-center justify-center transition shadow-2xs">
                    <Icon size={28} strokeWidth={1.6} className={item.color} />
                  </div>
                  <span className="text-[11.5px] text-[#333333] leading-tight line-clamp-2">
                    {item.title}
                  </span>
                </button>
              );
            })}
          </div>

          {departments.length > 0 && !query.trim() && (
            <div className="pt-3 border-t border-[#F0F0F0] space-y-2.5">
              <h3 className="text-[12px] font-bold text-[#666666]">أقسام السوق المركزي</h3>
              <div className="flex flex-wrap gap-1.5">
                {departments.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => navigate(`/market?dept=${d.slug}`)}
                    className="px-2.5 py-1 rounded-full bg-[#F5F5F5] hover:bg-[#E3EDFB] hover:text-[#3483FA] text-[11px] font-medium text-[#333333]"
                  >
                    {d.name_ar}
                  </button>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>

      <MobileBottomNav />
    </div>
  );
};
