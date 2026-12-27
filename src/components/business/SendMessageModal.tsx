import React, { useState } from 'react';
import { X, CheckCircle2 } from 'lucide-react';
import { YRBusiness } from '../../types/database.types';
import { sendMessageToBusiness } from '../../services/businessService';

interface SendMessageModalProps {
  business: YRBusiness;
  isOpen: boolean;
  onClose: () => void;
}

export const SendMessageModal: React.FC<SendMessageModalProps> = ({ business, isOpen, onClose }) => {
  const [senderName, setSenderName] = useState('');
  const [senderPhone, setSenderPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    const res = await sendMessageToBusiness({
      business_id: business.id,
      sender_name: senderName,
      sender_phone: senderPhone,
      subject,
      message,
    });

    setLoading(false);
    if (res.success) {
      setSuccess(true);
      setTimeout(() => {
        setSuccess(false);
        onClose();
      }, 1800);
    } else {
      setErrorMsg(res.message || 'حدث خطأ أثناء إرسال الرسالة.');
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4" dir="rtl">
      <div className="w-full max-w-lg rounded-xl border border-[#E5E5E5] bg-white p-5 text-[#333333] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#F0F0F0] pb-3">
          <h3 className="text-base font-bold text-[#333333]">مراسلة - {business.name}</h3>
          <button onClick={onClose} className="text-[#666666] hover:text-[#333333]">
            <X size={20} />
          </button>
        </div>

        {success ? (
          <div className="py-8 text-center text-[#00A650] space-y-2">
            <CheckCircle2 className="w-10 h-10 mx-auto" />
            <p className="text-sm font-bold">تم إرسال رسالتك بنجاح إلى صندوق التاجر.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            {errorMsg && <div className="p-2.5 rounded-lg bg-red-50 text-red-700 text-xs font-semibold">{errorMsg}</div>}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#333333]">الاسم الكامل</label>
                <input
                  type="text"
                  required
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  className="w-full rounded-[6px] border border-[#CCCCCC] bg-white p-2.5 text-xs text-[#333333] focus:border-[#3483FA] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#333333]">رقم الهاتف/الواتساب</label>
                <input
                  type="text"
                  required
                  value={senderPhone}
                  onChange={(e) => setSenderPhone(e.target.value)}
                  className="w-full rounded-[6px] border border-[#CCCCCC] bg-white p-2.5 text-xs text-[#333333] focus:border-[#3483FA] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#333333]">موضوع الرسالة</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="استفسار عن حجز / أسعار / مواعيد..."
                className="w-full rounded-[6px] border border-[#CCCCCC] bg-white p-2.5 text-xs text-[#333333] focus:border-[#3483FA] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#333333]">مضمون الرسالة</label>
              <textarea
                required
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="اكتب استفسارك بالتفصيل..."
                className="w-full rounded-[6px] border border-[#CCCCCC] bg-white p-2.5 text-xs text-[#333333] focus:border-[#3483FA] focus:outline-none"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                disabled={loading}
                className="flex-1 rounded-[6px] bg-[#3483FA] hover:bg-[#2968C8] py-2.5 text-xs font-bold text-white disabled:opacity-50"
              >
                {loading ? 'جاري الإرسال...' : 'إرسال الرسالة'}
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
