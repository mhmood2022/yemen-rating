import React, { useState, useEffect } from 'react';
import { X, Star } from 'lucide-react';

interface RateBusinessModalProps {
  isOpen: boolean;
  onClose: () => void;
  businessId: string;
  businessName: string;
  businessAvatar?: string;
  reviewerName: string;
  reviewerUsername?: string;
  reviewerAvatar?: string;
  onSubmit: (payload: { businessId: string; stars: number; comment: string }) => Promise<void> | void;
}

export const RateBusinessModal: React.FC<RateBusinessModalProps> = ({
  isOpen,
  onClose,
  businessId,
  businessName,
  businessAvatar,
  onSubmit,
}) => {
  const [stars, setStars] = useState<number>(0);
  const [hoverStars, setHoverStars] = useState<number>(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setStars(0);
      setHoverStars(0);
      setErrorMsg(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const activeStars = hoverStars || stars;
  const ratingLabel =
    activeStars === 5
      ? 'ممتاز'
      : activeStars === 4
      ? 'جيد جداً'
      : activeStars === 3
      ? 'جيد'
      : activeStars === 2
      ? 'مقبول'
      : activeStars === 1
      ? 'سيئ'
      : '';

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (stars < 1) {
      setErrorMsg('يرجى اختيار عدد النجوم للتقييم');
      return;
    }
    if (!comment.trim()) {
      setErrorMsg('يرجى كتابة تعليق عن تجربتك مع المنشأة');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({ businessId, stars, comment: comment.trim() });
      setComment('');
      setStars(0);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذر إرسال التقييم');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[350] bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
      dir="rtl"
    >
      <div
        className="w-full sm:max-w-sm bg-[#FFFFFF] border-t sm:border border-[#E5E7EB] rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-9 h-1 bg-[#D1D5DB] rounded-full mx-auto mt-2.5 sm:hidden" />

        {/* هيدر علوي مدمج */}
        <div className="flex items-center justify-between px-4 h-11 border-b border-[#E5E7EB]">
          <span className="w-7" />
          <h3 className="text-[13px] font-black text-[#171717]">تقييم المنشأة</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full text-[#6B7280] hover:text-[#171717] hover:bg-[#F3F4F6] flex items-center justify-center transition cursor-pointer"
            title="إغلاق"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="p-4 space-y-3.5">
          {/* هوية المنشأة مرتبة في المنتصف */}
          <div className="flex flex-col items-center text-center gap-1.5">
            <div className="w-10 h-10 rounded-full bg-[#FFF1F2] border border-[#FECDD3] overflow-hidden flex items-center justify-center shrink-0">
              {businessAvatar ? (
                <img src={businessAvatar} alt={businessName} className="w-full h-full object-cover" />
              ) : (
                <span className="text-sm font-black text-[#C8102E]">{businessName?.[0] || 'م'}</span>
              )}
            </div>
            <p className="text-[13px] font-extrabold text-[#171717] truncate max-w-[250px]">{businessName}</p>
          </div>

          {/* 5 نجوم مدمجة مصمتة بدون حدود مزعجة */}
          <div className="text-center space-y-1">
            <div className="flex items-center justify-center gap-1.5">
              {[1, 2, 3, 4, 5].map((value) => {
                const isActive = activeStars >= value;
                return (
                  <button
                    key={value}
                    type="button"
                    onMouseEnter={() => setHoverStars(value)}
                    onMouseLeave={() => setHoverStars(0)}
                    onClick={() => {
                      setStars(value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    className="p-0.5 transition-transform hover:scale-110 active:scale-95 cursor-pointer"
                    aria-label={`${value} نجوم`}
                  >
                    <Star
                      size={22}
                      strokeWidth={0}
                      className={
                        isActive
                          ? 'text-[#C8102E] fill-[#C8102E] transition-colors'
                          : 'text-[#E5E7EB] fill-[#E5E7EB] transition-colors'
                      }
                    />
                  </button>
                );
              })}
            </div>
            <p className={`text-[11px] min-h-[16px] ${activeStars > 0 ? 'text-[#C8102E] font-bold' : 'text-[#6B7280]'}`}>
              {activeStars > 0 ? ratingLabel : 'اختر تقييمك'}
            </p>
          </div>

          {/* حقل تعليق مدمج */}
          <div>
            <textarea
              rows={2}
              value={comment}
              onChange={(e) => {
                setComment(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="اكتب تجربتك باختصار..."
              className="w-full bg-[#F9FAFB] text-[#171717] text-[13px] px-3 py-2 rounded-xl border border-[#E5E7EB] focus:border-[#C8102E] focus:bg-white outline-none caret-[#C8102E] placeholder-[#6B7280] resize-none transition"
            />
          </div>

          {errorMsg && (
            <p className="text-[11.5px] text-rose-400 text-center font-medium">{errorMsg}</p>
          )}

          {/* زر النشر */}
          <button
            type="submit"
            disabled={submitting}
            className={`w-full h-9 rounded-full bg-[#C8102E] text-white text-[13px] font-extrabold hover:bg-[#A30B24] hover:opacity-90 transition cursor-pointer disabled:opacity-50 ${
              stars === 0 ? 'opacity-60' : ''
            }`}
          >
            {submitting ? 'جاري النشر...' : 'نشر التقييم'}
          </button>
        </form>
      </div>
    </div>
  );
};
