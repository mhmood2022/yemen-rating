import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BadgePercent, Building2, Car, ChevronLeft, Clock, Factory, GraduationCap,
  Headphones, HeartHandshake, Hospital, Landmark, MapPin, Megaphone, MessageSquare,
  PlaySquare, ShoppingBag, ShoppingCart, Smartphone, Sparkles, Star, Store, Tag,
  Truck, User, Utensils, Wrench, Zap, Briefcase
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { MobileBottomNav } from '../components/navigation/MobileBottomNav';

export const MoreMenuPage: React.FC = () => {
  const navigate = useNavigate();
  const [userName, setUserName] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const u = data?.user;
      if (u) {
        setUserName(u.user_metadata?.full_name || u.user_metadata?.name || u.email || 'حسابي');
      }
    });
  }, []);

  const activityItems = [
    { label: 'مشترياتي', route: '/market', Icon: ShoppingBag },
    { label: 'أسئلتي', route: '/account', Icon: MessageSquare },
    { label: 'السجل', route: '/offers', Icon: Clock },
    { label: 'المساعدة', route: '/help', Icon: Headphones },
  ];

  const discoverItems = [
    { label: 'العروض اليومية', route: '/offers', Icon: BadgePercent },
    { label: 'فيديو كليبس', route: '/clips', Icon: PlaySquare, badge: 'مجاني', badgeCls: 'bg-[#E6F7EE] text-[#00A650]' },
    { label: 'المتاجر الرسمية', route: '/businesses', Icon: Store, badge: 'جديد', badgeCls: 'bg-[#E3EDFB] text-[#3483FA]' },
    { label: 'السوق المركزي', route: '/market', Icon: ShoppingBag },
    { label: 'سوق السيارات', route: '/cars', Icon: Car },
    { label: 'العقارات', route: '/properties', Icon: MapPin },
    { label: 'الإعلانات المبوبة', route: '/classifieds', Icon: Tag, badge: 'جديد', badgeCls: 'bg-[#E3EDFB] text-[#3483FA]' },
    { label: 'دليل المصانع', route: '/factories', Icon: Factory, badge: 'جديد', badgeCls: 'bg-[#E3EDFB] text-[#3483FA]' },
    { label: 'دليل النقل والشحن', route: '/transport', Icon: Truck },
    { label: 'دليل الأعراس', route: '/wedding-guide', Icon: HeartHandshake },
    { label: 'البنوك والصرافة', route: '/banks', Icon: Landmark },
    { label: 'المستشفيات والطب', route: '/hospitals', Icon: Hospital },
  ];

  const categoryGrid = [
    { label: 'السيارات والمركبات', route: '/cars', Icon: Car },
    { label: 'قطع الغيار والورش', route: '/workshops', Icon: Wrench },
    { label: 'الهواتف والإلكترونيات', route: '/phones', Icon: Smartphone },
    { label: 'الطاقة الشمسية', route: '/energy', Icon: Zap },
    { label: 'العقارات', route: '/properties', Icon: Building2 },
    { label: 'المصانع الوطنية', route: '/factories', Icon: Factory },
    { label: 'المطاعم والكافيهات', route: '/restaurants', Icon: Utensils },
    { label: 'الجامعات والمدارس', route: '/education', Icon: GraduationCap },
    { label: 'الوظائف', route: '/jobs', Icon: Briefcase },
  ];

  return (
    <div className="yr-commercial-light min-h-screen bg-[#EBEBEB] text-[#333333] pb-20 font-['Cairo',sans-serif]" dir="rtl">
      {/* الترويسة الصفراء المطابقة لصورة Mercado Libre (صورة 6) */}
      <header className="bg-[#FFE600] px-4 pt-5 pb-4">
        <div className="max-w-[760px] mx-auto space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full border border-[#333333]/30 bg-[#FFF59D] flex items-center justify-center text-[#333333] shrink-0">
              <User size={22} strokeWidth={1.6} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-bold text-[#333333] truncate">
                {userName ? `مرحباً، ${userName}` : 'سجّل الدخول إلى حسابك'}
              </p>
              <p className="text-[11.5px] text-[#333333]/80 leading-snug">
                لتتابع طلباتك وتفاصيل التوصيل وتخصيص تجربتك
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/account')}
            className="w-full py-2.5 rounded-[6px] bg-[#3483FA] hover:bg-[#2968C8] text-white text-[13.5px] font-semibold transition"
          >
            {userName ? 'الدخول إلى حسابي' : 'تسجيل الدخول'}
          </button>
        </div>
      </header>

      <main className="max-w-[760px] mx-auto p-3 space-y-3">
        {/* بطاقة نشاطي الرباعية المطابقة لصورة 6 */}
        <section className="bg-white rounded-[8px] shadow-[0_1px_2px_rgba(0,0,0,0.08)] p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-bold text-[#333333]">نشاطي</h2>
            <button onClick={() => navigate('/account')} className="text-[12px] font-semibold text-[#3483FA] flex items-center gap-0.5">
              <span>عرض المزيد</span>
              <ChevronLeft size={14} />
            </button>
          </div>
          <div className="grid grid-cols-4 gap-2 text-center">
            {activityItems.map(({ label, route, Icon }) => (
              <button
                key={label}
                type="button"
                onClick={() => navigate(route)}
                className="flex flex-col items-center gap-1.5 py-1 hover:opacity-80"
              >
                <Icon size={21} strokeWidth={1.6} className="text-[#333333]" />
                <span className="text-[11px] font-medium text-[#333333]">{label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* بطاقات المزايا والكوبونات المطابقة لصورة 6 */}
        <section className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/market')}
            className="bg-white rounded-[8px] shadow-[0_1px_2px_rgba(0,0,0,0.08)] p-3 flex items-center justify-between gap-2 text-right"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Truck size={20} className="text-[#00A650] shrink-0" />
              <div className="min-w-0">
                <p className="text-[12px] font-bold text-[#333333] truncate">توصيل متوفر</p>
                <p className="text-[10.5px] text-[#3483FA] truncate">تصفح المنتجات</p>
              </div>
            </div>
            <ChevronLeft size={14} className="text-[#999999] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => navigate('/offers')}
            className="bg-white rounded-[8px] shadow-[0_1px_2px_rgba(0,0,0,0.08)] p-3 flex items-center justify-between gap-2 text-right"
          >
            <div className="flex items-center gap-2 min-w-0">
              <BadgePercent size={20} className="text-[#3483FA] shrink-0" />
              <div className="min-w-0">
                <p className="text-[12px] font-bold text-[#333333] truncate">الكوبونات والعروض</p>
                <p className="text-[10.5px] text-[#3483FA] truncate">خصومات متاحة</p>
              </div>
            </div>
            <ChevronLeft size={14} className="text-[#999999] shrink-0" />
          </button>
        </section>

        {/* شبكة "اكتشف" الثنائية بشارات جديد/مجاني المطابقة لصورة 6 */}
        <section className="space-y-2">
          <h2 className="text-[14px] font-bold text-[#333333] px-1">اكتشف</h2>
          <div className="grid grid-cols-2 gap-2">
            {discoverItems.map(({ label, route, Icon, badge, badgeCls }) => (
              <button
                key={route + label}
                type="button"
                onClick={() => navigate(route)}
                className="relative bg-white rounded-[8px] shadow-[0_1px_2px_rgba(0,0,0,0.08)] px-3 py-3 flex items-center justify-between gap-2 text-right hover:bg-[#FAFAFA]"
              >
                {badge && (
                  <span className={`absolute -top-1.5 left-2 px-1.5 py-[1px] rounded text-[8.5px] font-bold ${badgeCls}`}>
                    {badge}
                  </span>
                )}
                <div className="flex items-center gap-2 min-w-0">
                  <Icon size={18} strokeWidth={1.6} className="text-[#333333] shrink-0" />
                  <span className="text-[12px] font-medium text-[#333333] truncate">{label}</span>
                </div>
                <ChevronLeft size={14} className="text-[#999999] shrink-0" />
              </button>
            ))}
          </div>
        </section>

        {/* شبكة التصنيفات الثلاثية المطابقة لصورة 5 */}
        <section className="bg-white rounded-[8px] shadow-[0_1px_2px_rgba(0,0,0,0.08)] p-3.5 space-y-3">
          <h2 className="text-[14px] font-bold text-[#333333]">التصنيفات والقطاعات</h2>
          <div className="grid grid-cols-3 gap-2">
            {categoryGrid.map(({ label, route, Icon }) => (
              <button
                key={route + label}
                type="button"
                onClick={() => navigate(route)}
                className="rounded-[8px] border border-[#F0F0F0] bg-white hover:border-[#3483FA]/40 p-2.5 flex flex-col items-center text-center gap-2 transition"
              >
                <div className="w-11 h-11 rounded-full bg-[#F5F7FA] flex items-center justify-center text-[#3483FA]">
                  <Icon size={21} strokeWidth={1.6} />
                </div>
                <span className="text-[11px] font-medium text-[#333333] leading-tight line-clamp-2">{label}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => navigate('/market')}
            className="w-full pt-2 border-t border-[#F0F0F0] flex items-center justify-between text-[12.5px] font-semibold text-[#3483FA]"
          >
            <span>عرض جميع التصنيفات</span>
            <ChevronLeft size={15} />
          </button>
        </section>

        {/* بطاقة البائعين والإعلانات المطابقة لصورة 6 */}
        <section className="bg-white rounded-[8px] shadow-[0_1px_2px_rgba(0,0,0,0.08)] divide-y divide-[#F0F0F0]">
          <button
            type="button"
            onClick={() => navigate('/sell?tab=publish')}
            className="w-full px-3.5 py-3 flex items-center justify-between text-right"
          >
            <div className="flex items-center gap-2.5">
              <Tag size={18} className="text-[#333333]" />
              <span className="text-[13px] font-medium text-[#333333]">بِع منتجاً أو انشر إعلانك (للأفراد والتجار)</span>
            </div>
            <ChevronLeft size={15} className="text-[#999999]" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/owner')}
            className="w-full px-3.5 py-3 flex items-center justify-between text-right"
          >
            <div className="flex items-center gap-2.5">
              <Store size={18} className="text-[#3483FA]" />
              <span className="text-[13px] font-medium text-[#333333]">مركز البائعين ولوحة المنشأة</span>
            </div>
            <ChevronLeft size={15} className="text-[#999999]" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/subscriptions')}
            className="w-full px-3.5 py-3 flex items-center justify-between text-right"
          >
            <div className="flex items-center gap-2.5">
              <Megaphone size={18} className="text-[#00A650]" />
              <span className="text-[13px] font-medium text-[#333333]">الإعلانات وباقات الظهور المدفوعة</span>
            </div>
            <ChevronLeft size={15} className="text-[#999999]" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/cart')}
            className="w-full px-3.5 py-3 flex items-center justify-between text-right"
          >
            <div className="flex items-center gap-2.5">
              <ShoppingCart size={18} className="text-[#333333]" />
              <span className="text-[13px] font-medium text-[#333333]">سلة المشتريات</span>
            </div>
            <ChevronLeft size={15} className="text-[#999999]" />
          </button>
        </section>

        {/* بطاقة المساعدة */}
        <section className="bg-white rounded-[8px] shadow-[0_1px_2px_rgba(0,0,0,0.08)] p-3.5 space-y-2">
          <h3 className="text-[13px] font-bold text-[#333333]">هل تحتاج مساعدة؟</h3>
          <button onClick={() => navigate('/help')} className="w-full py-1.5 flex items-center justify-between text-xs text-[#666666] border-t border-[#F0F0F0]">
            <span>مركز المساعدة والأسئلة الشائعة</span>
            <ChevronLeft size={14} />
          </button>
          <button onClick={() => navigate('/support')} className="w-full py-1.5 flex items-center justify-between text-xs text-[#666666] border-t border-[#F0F0F0]">
            <span>تواصل مع الدعم الفني</span>
            <ChevronLeft size={14} />
          </button>
        </section>
      </main>

      <MobileBottomNav />
    </div>
  );
};
