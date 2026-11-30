import React, { useState, useEffect } from 'react';
import { X, AlertCircle, Lock, Copy, Check, ShieldAlert, Loader2, Eye, EyeOff } from 'lucide-react';
import { fetchOwnRecoveryCode } from '../../services/authRecoveryService';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export const RecoveryCodeModal: React.FC<Props> = ({ isOpen, onClose }) => {
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setPassword('');
      setError(null);
      setRecoveryCode(null);
      setCopied(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) {
      setError('يرجى إدخال كلمة المرور الحالية للتحقق');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetchOwnRecoveryCode(password);
      setRecoveryCode(res.recoveryCode);
    } catch (err: any) {
      setError(err?.message || 'تعذر التحقق من كلمة المرور');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    if (!recoveryCode) return;
    navigator.clipboard?.writeText(recoveryCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-[220] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      dir="rtl"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-black border border-[#2F3336] rounded-2xl p-5 space-y-4 shadow-2xl max-h-[85vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-[#2F3336] pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-[#FFC500]/15 border border-[#FFC500]/40 flex items-center justify-center">
              <AlertCircle size={17} className="text-[#FFC500]" />
            </div>
            <h3 className="text-base font-black text-white">كود استرداد الحساب</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-8 h-8 rounded-full bg-[#16181C] text-zinc-400 hover:text-white flex items-center justify-center"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs leading-relaxed flex items-start gap-2">
          <ShieldAlert size={16} className="text-[#FFC500] shrink-0 mt-0.5" />
          <span>
            هذا الكود ثابت وخاص بحسابك لاستعادته عند نسيان كلمة المرور دون الحاجة لرسائل SMS. احتفظ به في مكان آمن ولا تشاركه مع أي شخص.
          </span>
        </div>

        {!recoveryCode ? (
          <form onSubmit={handleVerify} className="space-y-3">
            <p className="text-xs text-[#71767B]">
              لإظهار كود الاسترداد السري، يرجى تأكيد كلمة المرور الحالية لحسابك:
            </p>
            {error && (
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-bold">
                {error}
              </div>
            )}
            <div className="relative">
              <input
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="أدخل كلمة المرور الحالية"
                className="w-full px-10 py-2.5 pr-10 rounded-xl bg-[#16181C] border border-[#2F3336] focus:border-white text-sm text-white outline-none"
              />
              <Lock size={16} className="text-zinc-500 absolute right-3.5 top-3" />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="absolute left-3.5 top-3 text-zinc-500 hover:text-white"
              >
                {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-[#FFC500] text-black font-black text-sm hover:opacity-90 disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {loading ? <Loader2 size={16} className="animate-spin" /> : 'تحقق وإظهار الكود'}
            </button>
          </form>
        ) : (
          <div className="space-y-3">
            <div className="p-4 rounded-xl bg-[#111] border border-[#2F3336] text-center space-y-2">
              <p className="text-[11px] text-[#71767B] font-bold">كود استرداد حسابك الثابت</p>
              <div className="text-lg sm:text-xl font-black tracking-widest text-[#FFC500] select-all" dir="ltr">
                {recoveryCode}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="w-full py-2.5 rounded-xl bg-white text-black font-black text-sm flex items-center justify-center gap-2 hover:bg-zinc-200 transition"
            >
              {copied ? <Check size={16} className="text-emerald-600" /> : <Copy size={16} />}
              <span>{copied ? 'تم نسخ الكود بنجاح' : 'نسخ كود الاسترداد'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
