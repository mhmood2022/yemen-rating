import React from 'react';
import {
  ArrowLeftRight,
  ChevronLeft,
  Eye,
  MapPin,
  Minus,
  Phone,
  Star,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { useOptionalComparison } from '../../context/ComparisonContext';
import { YRBusiness } from '../../types/database.types';

export interface DirectoryComparisonItem {
  id: string;
  name: string;
  logo_url?: string | null;
  category_name?: string | null;
  city?: string | null;
  address?: string | null;
  description?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  current_rank?: number | null;
  previous_rank?: number | null;
  rank_delta?: number | null;
  movement_status?: string | null;
  is_qualified?: boolean;
  min_reviews_for_rank?: number;
  avg_rating: number;
  reviews_count: number;
  qualified_views_window?: number;
  views_window_days?: number;
  engagements_window?: number;
  services_count?: number;
  sample_services?: string[];
  products_count?: number;
  sample_products?: string[];
}

interface ComparisonModalProps {
  isOpen: boolean;
  onClose: () => void;
  businesses?: YRBusiness[];
  items?: DirectoryComparisonItem[];
  onRemoveItem?: (id: string) => void;
  onClearItems?: () => void;
  onOpenBusiness?: (id: string) => void;
  mode?: 'factories' | 'workshops' | 'transport' | 'restaurants' | 'universities' | 'schools' | 'hospitals' | 'banks' | 'education' | 'auto-services';
  trackLabel?: string;
}

const formatMovementLabel = (item: DirectoryComparisonItem): { text: string; tone: string } => {
  const st = item.movement_status;
  const d = item.rank_delta ?? 0;
  if (st === 'up' && d > 0) {
    const label = d === 1 ? 'تقدم مركزاً' : d === 2 ? 'تقدم مركزين' : d <= 10 ? `تقدم ${d} مراكز` : `تقدم ${d} مركزاً`;
    return { text: label, tone: 'text-emerald-700 bg-emerald-50 border-emerald-200' };
  }
  if (st === 'down' && d < 0) {
    const abs = Math.abs(d);
    const label = abs === 1 ? 'تراجع مركزاً' : abs === 2 ? 'تراجع مركزين' : abs <= 10 ? `تراجع ${abs} مراكز` : `تراجع ${abs} مركزاً`;
    return { text: label, tone: 'text-rose-700 bg-rose-50 border-rose-200' };
  }
  if (st === 'same') {
    return { text: 'حافظ على مركزه', tone: 'text-slate-700 bg-slate-100 border-slate-200' };
  }
  if (st === 'new') {
    return { text: 'دخل المنافسة', tone: 'text-amber-800 bg-amber-50 border-amber-200' };
  }
  if (st === 'unqualified') {
    return { text: 'تقييمات غير كافية', tone: 'text-gray-600 bg-gray-100 border-gray-200' };
  }
  return { text: 'لا توجد بيانات سابقة', tone: 'text-gray-600 bg-gray-100 border-gray-200' };
};

export const ComparisonModal: React.FC<ComparisonModalProps> = ({
  isOpen,
  onClose,
  items,
  onRemoveItem,
  onClearItems,
  onOpenBusiness,
  mode = 'workshops',
  trackLabel,
}) => {
  const context = useOptionalComparison();

  if (!isOpen) return null;

  const list: DirectoryComparisonItem[] = items
    ? items
    : (context?.selectedBusinesses || []).map((b) => ({
        id: b.id,
        name: b.name,
        logo_url: b.logo_url,
        category_name: b.category_name,
        city: b.city,
        description: b.description,
        phone: b.phone,
        whatsapp: b.whatsapp,
        avg_rating: Number(b.rating || 0),
        reviews_count: Number(b.reviews_count || 0),
      }));

  const handleRemove = (id: string) => {
    if (onRemoveItem) onRemoveItem(id);
    else context?.removeFromCompare(id);
  };

  const handleClear = () => {
    if (onClearItems) onClearItems();
    else context?.clearComparison();
  };

  const colsClass =
    list.length <= 1
      ? 'grid-cols-1'
      : list.length === 2
        ? 'grid-cols-2'
        : list.length === 3
          ? 'grid-cols-2 sm:grid-cols-3'
          : 'grid-cols-2 sm:grid-cols-4';

  const renderSection = (title: string, renderCell: (item: DirectoryComparisonItem) => React.ReactNode) => (
    <div className="bg-white border-b border-gray-100 px-3 py-2.5 space-y-2">
      <p className="text-[11px] font-extrabold text-[#6B7280]">{title}</p>
      <div className={`grid ${colsClass} gap-2`}>
        {list.map((b) => (
          <div key={b.id} className="min-w-0 bg-[#F9FAFB] border border-gray-100 rounded-xl p-2 text-center flex flex-col items-center justify-center">
            {renderCell(b)}
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div
      data-no-tab-swipe="true"
      className="fixed inset-0 z-[9999] flex items-stretch sm:items-center justify-center p-0 sm:p-4 bg-black/60 font-['Cairo',sans-serif]"
      dir="rtl"
    >
      <div className="w-full h-full sm:h-auto sm:max-w-4xl sm:max-h-[92vh] bg-[#F2F3F5] text-[#111827] rounded-none sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* رأس الصفحة */}
        <div className="flex items-center justify-between px-3 py-2.5 border-b border-gray-200 bg-white shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="w-9 h-9 rounded-full bg-[#E01923] hover:bg-[#C4141D] text-white flex items-center justify-center shrink-0 transition"
            >
              <X size={18} />
            </button>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-[#111827] truncate">
                {mode === 'banks' ? 'مقارنة البنوك والمالية' : mode === 'education' ? 'مقارنة المؤسسات التعليمية' : mode === 'auto-services' ? 'مقارنة خدمات السيارات' : mode === 'factories' ? 'مقارنة المصانع' : mode === 'transport' ? 'مقارنة شركات النقل' : mode === 'restaurants' ? 'مقارنة المطاعم' : mode === 'universities' ? 'مقارنة الجامعات' : mode === 'schools' ? 'مقارنة المدارس' : mode === 'hospitals' ? 'مقارنة المستشفيات' : 'مقارنة الورش والخدمات'} ({list.length})
              </h3>
              <p className="text-[10.5px] text-[#6B7280] truncate">
                {trackLabel ? `المسار: ${trackLabel} • ` : ''}
                بيانات حقيقية داخل التخصص نفسه
              </p>
            </div>
          </div>

          {list.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              className="text-[11px] px-3 py-1.5 rounded-full bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] font-extrabold shrink-0 transition"
            >
              مسح الكل
            </button>
          )}
        </div>

        {list.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center bg-white space-y-2">
            <ArrowLeftRight size={34} className="text-[#E01923]" />
            <p className="text-sm font-black text-[#111827]">لم تقم باختيار منشآت للمقارنة بعد</p>
            <p className="text-xs text-[#6B7280]">اختر منشأتين إلى 4 منشآت من نفس التخصص لمقارنة الترتيب والأداء والخدمات.</p>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto overflow-x-hidden">
            {/* شريط المنشآت المختارة مثبت بالأعلى أثناء التمرير */}
            <div className="sticky top-0 z-10 bg-white border-b border-gray-200 px-3 py-2.5 shadow-xs">
              <div className={`grid ${colsClass} gap-2`}>
                {list.map((b) => (
                  <div
                    key={b.id}
                    className="relative min-w-0 rounded-xl bg-[#F9FAFB] border border-gray-200 p-2 flex flex-col items-center text-center gap-1"
                  >
                    <button
                      type="button"
                      onClick={() => handleRemove(b.id)}
                      aria-label={`إزالة ${b.name}`}
                      className="absolute top-1 left-1 w-5 h-5 rounded-full bg-white border border-gray-200 text-[#B91C1C] flex items-center justify-center hover:bg-rose-50"
                    >
                      <Trash2 size={11} />
                    </button>
                    <div className="w-10 h-10 rounded-xl bg-white border border-gray-200 overflow-hidden flex items-center justify-center shrink-0">
                      {b.logo_url ? (
                        <img src={b.logo_url} alt={b.name} className="w-full h-full object-contain p-0.5" />
                      ) : (
                        <ArrowLeftRight size={15} className="text-[#E01923]" />
                      )}
                    </div>
                    <span className="text-[11.5px] font-black text-[#111827] line-clamp-2 leading-tight">{b.name}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* معايير المقارنة بدون أي تمرير أفقي */}
            <div className="pb-4">
              {renderSection('التخصص', (b) => (
                <span className="text-xs font-extrabold text-[#E01923] break-words">{b.category_name || 'غير محدد'}</span>
              ))}

              {renderSection('المركز الحالي', (b) =>
                b.current_rank ? (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#E01923] text-white font-black text-xs">
                    المركز #{b.current_rank}
                  </span>
                ) : (
                  <span className="text-[11px] text-[#6B7280] font-semibold">
                    {b.reviews_count === 0 ? 'بدون تقييمات' : 'غير مصنّف بعد'}
                  </span>
                )
              )}

              {renderSection('المركز السابق وحركة الترتيب', (b) => {
                const mv = formatMovementLabel(b);
                return (
                  <div className="space-y-1 flex flex-col items-center">
                    <span className="text-xs font-extrabold text-[#111827]">
                      {b.previous_rank ? `السابق: #${b.previous_rank}` : 'السابق: غير متاح'}
                    </span>
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold ${mv.tone}`}>
                      {b.movement_status === 'up' && <TrendingUp size={10} />}
                      {b.movement_status === 'down' && <TrendingDown size={10} />}
                      {b.movement_status === 'same' && <Minus size={10} />}
                      <span>{mv.text}</span>
                    </span>
                  </div>
                );
              })}

              {renderSection('التقييم الحقيقي وعدد التقييمات', (b) =>
                b.reviews_count > 0 ? (
                  <div className="flex flex-col items-center gap-0.5">
                    <div className="inline-flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          size={10}
                          className={
                            n <= Math.round(b.avg_rating)
                              ? 'fill-[#E01923] text-[#E01923]'
                              : 'fill-[#E5E7EB] text-[#E5E7EB]'
                          }
                        />
                      ))}
                    </div>
                    <span className="text-xs font-black text-[#111827]">
                      {Number(b.avg_rating).toFixed(1)}{' '}
                      <span className="text-[10.5px] text-[#6B7280] font-normal">({b.reviews_count} تقييم)</span>
                    </span>
                  </div>
                ) : (
                  <span className="text-[11px] text-[#6B7280]">لا توجد تقييمات بعد</span>
                )
              )}

              {renderSection('المشاهدات المؤهلة والتفاعل', (b) => (
                <div className="space-y-0.5 text-[11px] text-[#111827]">
                  <div className="inline-flex items-center gap-1 font-extrabold">
                    <Eye size={12} className="text-[#E01923]" />
                    <span>{b.qualified_views_window ?? 0} مشاهدة</span>
                    {b.views_window_days ? <span className="text-[10px] text-[#6B7280] font-normal">({b.views_window_days}ي)</span> : null}
                  </div>
                  <p className="text-[10.5px] text-[#6B7280]">التفاعل: {b.engagements_window ?? 0}</p>
                </div>
              ))}

              {renderSection(mode === 'factories' ? 'المنتجات المنشورة' : mode === 'transport' ? 'الخدمات والرحلات' : mode === 'restaurants' ? 'الأصناف والخدمات' : mode === 'universities' ? 'الكليات والخدمات' : mode === 'schools' ? 'المراحل والخدمات' : mode === 'hospitals' ? 'الأقسام والخدمات الطبية' : 'الخدمات المعروضة', (b) =>
                mode === 'factories' ? (
                  (b.products_count || 0) > 0 ? (
                    <div className="space-y-0.5 text-[11px]">
                      <span className="font-extrabold text-[#111827]">{b.products_count} منتج</span>
                      {b.sample_products && b.sample_products.length > 0 && (
                        <p className="text-[10px] text-[#6B7280] line-clamp-2">{b.sample_products.join(' • ')}</p>
                      )}
                    </div>
                  ) : (
                    <span className="text-[11px] text-[#6B7280]">لا توجد منتجات</span>
                  )
                ) : (b.services_count || 0) > 0 ? (
                  <div className="space-y-0.5 text-[11px]">
                    <span className="font-extrabold text-[#111827]">{b.services_count} خدمة</span>
                    {b.sample_services && b.sample_services.length > 0 && (
                      <p className="text-[10px] text-[#6B7280] line-clamp-2">{b.sample_services.join(' • ')}</p>
                    )}
                  </div>
                ) : (
                  <span className="text-[11px] text-[#6B7280]">لا توجد خدمات مضافة</span>
                )
              )}

              {renderSection('الموقع', (b) => (
                <span className="inline-flex items-center gap-1 text-[11px] text-[#374151] break-words">
                  <MapPin size={11} className="text-[#E01923] shrink-0" />
                  <span>{[b.city, b.address].filter(Boolean).join(' - ') || 'اليمن'}</span>
                </span>
              ))}

              {renderSection('الانتقال والتواصل', (b) => (
                <div className="w-full space-y-1.5">
                  {onOpenBusiness && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenBusiness(b.id);
                      }}
                      className="w-full py-1.5 px-2 rounded-full bg-[#E01923] hover:bg-[#C4141D] text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition"
                    >
                      <ChevronLeft size={12} />
                      <span>صفحة المنشأة</span>
                    </button>
                  )}
                  {b.phone && (
                    <a
                      href={`tel:${b.phone}`}
                      className="w-full py-1.5 px-2 rounded-full bg-white border border-gray-200 text-[#111827] text-[11px] font-bold inline-flex items-center justify-center gap-1 transition"
                    >
                      <Phone size={11} className="text-[#E01923]" />
                      <span>اتصال</span>
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
