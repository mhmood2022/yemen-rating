import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, Zap } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { VerifiedBadge } from '../../components/common/VerifiedBadge';

interface Plan {
  id: string;
  name: string;
  description: string;
  price: number;
  currency: string;
  duration_days: number;
  features: string[];
  badge_type: string;
}

const formatCurrencyAr = (curr?: string) => {
  const c = String(curr || 'YER').trim().toUpperCase();
  if (c === 'YER' || c === 'RY' || c === '') return 'ريال يمني';
  if (c === 'SAR') return 'ريال سعودي';
  if (c === 'USD') return 'دولار';
  return curr || 'ريال يمني';
};

export const PremiumPage: React.FC = () => {
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  const isBiz = sp.get('scope') === 'business';
  const bizId = sp.get('businessId') || '';
  const bizName = sp.get('businessName') || '';
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchPlans = async () => {
      const { data, error } = await supabase
        .from('subscription_plans')
        .select('*')
        .eq('is_active', true)
        .order('price', { ascending: true });

      if (!error && data) {
        const formattedPlans = data.map((p) => {
          let parsedFeatures: string[] = [];
          try {
            if (Array.isArray(p.features)) {
              parsedFeatures = p.features;
            } else if (typeof p.features === 'string') {
              parsedFeatures = JSON.parse(p.features);
            }
          } catch (e) {
            console.error('Error parsing features:', e);
            parsedFeatures = [];
          }
          return { ...p, features: parsedFeatures };
        });
        setPlans(formattedPlans);
      }
      setLoading(false);
    };
    fetchPlans();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FFFFFF] flex items-center justify-center">
        <div className="text-[#171717] text-sm font-bold">جاري تحميل الباقات...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#171717]" dir="rtl">
      {/* رأس الصفحة بدون خط فاصل + زر رجوع دائري بلون #1F2429 بدون حدود */}
      <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-md px-4 py-3 flex items-center gap-3">
        <button
          onClick={() => navigate(-1)}
          className="w-9 h-9 rounded-full bg-[#1F2429] hover:bg-[#2A3036] text-[#171717] flex items-center justify-center shrink-0 transition cursor-pointer"
          aria-label="رجوع"
        >
          <ArrowRight className="w-[18px] h-[18px]" strokeWidth={2.2} />
        </button>
        <h1 className="font-black text-base text-[#171717] truncate">
          {isBiz ? 'توثيق صفحة المنشأة' : 'توثيق الحساب الشخصي'}
        </h1>
      </div>

      {/* شارة صفراء مجوّفة كبيرة بدون دائرة */}
      <div className="text-center pt-3 pb-5 px-4">
        <svg viewBox="0 0 24 24" className="w-[60px] h-[60px] mx-auto mb-3" aria-hidden="true">
          <path
            fill="none"
            stroke="#C8102E"
            strokeWidth="1.5"
            strokeLinejoin="round"
            d="M22.2 12.5c0-1.52-.84-2.83-2.06-3.45.15-.42.23-.87.23-1.34 0-2.12-1.72-3.84-3.84-3.84-.47 0-.93.08-1.34.23C14.57 2.88 13.26 2.04 11.74 2.04c-1.52 0-2.83.84-3.45 2.06-.42-.15-.87-.23-1.34-.23-2.12 0-3.84 1.72-3.84 3.84 0 .47.08.93.23 1.34C2.12 9.67 1.28 10.98 1.28 12.5c0 1.52.84 2.83 2.06 3.45-.15.42-.23.87-.23 1.34 0 2.12 1.72 3.84 3.84 3.84.47 0 .93-.08 1.34-.23.62 1.22 1.93 2.06 3.45 2.06 1.52 0 2.83-.84 3.45-2.06.42.15.87.23 1.34.23 2.12 0 3.84-1.72 3.84-3.84 0-.47-.08-.93-.23-1.34 1.22-.62 2.06-1.93 2.06-3.45z"
          />
          <path
            fill="none"
            stroke="#C8102E"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M8.6 12.7l2.3 2.3 4.7-5.1"
          />
        </svg>
        <h2 className="text-xl sm:text-2xl font-black mb-1">
          {isBiz ? 'ارتقِ بصفحة منشأتك' : 'ارتقِ بحسابك'}
        </h2>
        {isBiz && bizName && (
          <div className="inline-block px-3 py-0.5 mb-1.5 rounded-full bg-[#1F2429] text-[11px] font-bold text-[#171717]">
            المنشأة: {bizName}
          </div>
        )}
        <p className="text-[#4B5563] text-xs max-w-sm mx-auto leading-relaxed">
          احصل على شارة التوثيق، وزد مصداقية حسابك على منصة يمن ريتنج.
        </p>
      </div>

      {/* بطاقات الباقات بخلفية #1F2429 مثل زر الرجوع */}
      <div className="px-3.5 pb-16 space-y-3 max-w-md mx-auto">
        {plans.length === 0 ? (
          <div className="text-center py-10 text-[#4B5563] text-xs">
            لا توجد باقات متاحة حالياً.
          </div>
        ) : (
          plans.map((plan) => (
            <div
              key={plan.id}
              className="rounded-2xl p-3.5 sm:p-4 relative overflow-hidden bg-[#1F2429] border border-white/[0.06]"
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <h3 className="text-sm sm:text-[15px] font-black text-[#171717] truncate">
                    {plan.name}
                  </h3>
                  {plan.badge_type && (
                    <VerifiedBadge type={plan.badge_type as any} size={20} className="shrink-0" />
                  )}
                </div>
                <div className="flex items-baseline gap-1 shrink-0">
                  <span className="text-sm font-extrabold text-[#1D9BF0] tabular-nums">
                    {Number(plan.price || 0).toLocaleString('en-US')}
                  </span>
                  <span className="text-[10.5px] text-[#4B5563] font-bold">
                    {formatCurrencyAr(plan.currency)}
                  </span>
                </div>
              </div>

              {plan.description && (
                <p className="text-xs text-[#4B5563] mb-2.5 leading-snug">{plan.description}</p>
              )}

              {plan.features.length > 0 && (
                <ul className="space-y-1.5 mb-3">
                  {plan.features.map((feature, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-xs text-[#374151]">
                      <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="flex items-center gap-1 text-[11px] text-[#4B5563] mb-3">
                <Zap className="w-3 h-3" />
                <span>صالح لمدة {plan.duration_days} يوم</span>
              </div>

              <button
                onClick={() =>
                  navigate(
                    `/premium/checkout/${plan.id}${
                      isBiz
                        ? `?scope=business&businessId=${encodeURIComponent(bizId)}&businessName=${encodeURIComponent(bizName)}`
                        : '?scope=account'
                    }`
                  )
                }
                className="w-full h-9 rounded-full bg-[#C8102E] hover:bg-[#A30B24] text-white font-black text-xs flex items-center justify-center transition active:scale-[0.98] cursor-pointer"
              >
                اشترك الآن
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
