import React, { useState } from 'react';
import { X, CheckCircle2 } from 'lucide-react';
import { YRBusiness } from '../../types/database.types';
import { sendLeadRequest } from '../../services/businessService';

interface QuoteModalProps {
  business: YRBusiness;
  isOpen: boolean;
  onClose: () => void;
}

export const QuoteModal: React.FC<QuoteModalProps> = ({ business, isOpen, onClose }) => {
  const [service, setService] = useState('');
  const [details, setDetails] = useState('');
  const [budget, setBudget] = useState('');
  const [phone, setPhone] = useState('');
  const [contactMethod, setContactMethod] = useState<'phone' | 'whatsapp' | 'email'>('whatsapp');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    const res = await sendLeadRequest({
      business_id: business.id,
      service_requested: service,
      details,
      budget_estimation: budget,
      preferred_contact_method: contactMethod,
      requester_phone: phone,
    });

    setLoading(false);
    if (res.success) {
      setSuccess(true);
      setTimeout(() => {
        setSuccess(false);
        onClose();
      }, 1800);
    } else {
      setErrorMsg(res.message || 'حدث خطأ أثناء إرسال الطلب.');
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4" dir="rtl">
      <div className="w-full max-w-lg rounded-xl border border-[#E5E5E5] bg-white p-5 text-[#333333] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#F0F0F0] pb-3">
          <h3 className="text-base font-bold text-[#333333]">طلب عرض سعر (RFQ) - {business.name}</h3>
          <button onClick={onClose} className="text-[#666666] hover:text-[#333333]">
            <X size={20} />
          </button>
        </div>

        {success ? (
          <div className="py-8 text-center text-[#00A650] space-y-2">
            <CheckCircle2 className="w-10 h-10 mx-auto" />
            <p className="text-sm font-bold">تم إرسال طلب عرض السعر بنجاح! سيتم التواصل معك قريباً.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            {errorMsg && <div className="p-2.5 rounded-lg bg-red-50 text-red-700 text-xs font-semibold">{errorMsg}</div>}
            <div>
              <label className="mb-1 block text-xs font-bold text-[#333333]">المنتج أو الخدمة المطلوب تسعيرها</label>
              <input
                type="text"
                required
                value={service}
                onChange={(e) => setService(e.target.value)}
                placeholder="مثال: توريد جملة، منظومة شمسية، صيانة..."
                className="w-full rounded-[6px] border border-[#CCCCCC] bg-white p-2.5 text-xs text-[#333333] focus:border-[#3483FA] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#333333]">تفاصيل الكمية والمواصفات</label>
              <textarea
                required
                rows={3}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="اذكر الكمية والمدينة والمواصفات المطلوبة..."
                className="w-full rounded-[6px] border border-[#CCCCCC] bg-white p-2.5 text-xs text-[#333333] focus:border-[#3483FA] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#333333]">رقم التواصل</label>
                <input
                  type="text"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="77xxxxxxx"
                  className="w-full rounded-[6px] border border-[#CCCCCC] bg-white p-2.5 text-xs text-[#333333] focus:border-[#3483FA] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#333333]">الميزانية أو الكمية (اختياري)</label>
                <input
                  type="text"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  placeholder="مثال: 50 كرتون أو 1000$"
                  className="w-full rounded-[6px] border border-[#CCCCCC] bg-white p-2.5 text-xs text-[#333333] focus:border-[#3483FA] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#333333]">طريقة التواصل المفضلة</label>
              <select
                value={contactMethod}
                onChange={(e) => setContactMethod(e.target.value as any)}
                className="w-full rounded-[6px] border border-[#CCCCCC] bg-white p-2.5 text-xs text-[#333333] focus:border-[#3483FA] focus:outline-none"
              >
                <option value="whatsapp">واتساب (مفضل)</option>
                <option value="phone">اتصال هاتفي</option>
                <option value="email">البريد الإلكتروني</option>
              </select>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                disabled={loading}
                className="flex-1 rounded-[6px] bg-[#3483FA] hover:bg-[#2968C8] py-2.5 text-xs font-bold text-white disabled:opacity-50"
              >
                {loading ? 'جاري الإرسال...' : 'إرسال طلب عرض السعر'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-[6px] border border-[#CCCCCC] bg-[#F5F5F5] px-4 py-2.5 text-xs font-semibold text-[#333333]"
              >
                إلغاء
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
