'use client';

import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import {
  X,
  Lock,
  AlertCircle,
  CheckCircle2,
  Loader2,
  ArrowRight,
  Fingerprint,
  Copy,
  Check,
  ShieldAlert,
  Eye,
  EyeOff,
} from 'lucide-react';
import { isStrictValidEmail, normalizeYemeniPhone, toAsciiDigits } from '../../utils/validation';
import {
  checkBiometricSupport,
  fetchOwnRecoveryCode,
  loginWithApi,
  loginWithPasskeyOnDevice,
  registerWithApi,
  resetPasswordWithRecoveryCode,
} from '../../services/authRecoveryService';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultMode?: 'register' | 'login';
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  defaultMode = 'login',
}) => {
  const navigate = useNavigate();
  const [authMode, setAuthMode] = useState<'register' | 'login' | 'recovery' | 'viewRecoveryCode' | 'registerSuccess'>(defaultMode);
  const [recoveryStep, setRecoveryStep] = useState<1 | 2 | 3 | 4>(1);
  const [countdownSec, setCountdownSec] = useState<number>(299);

  const [fullName, setFullName] = useState('');
  const [contact, setContact] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [recoveryInput, setRecoveryInput] = useState('');
  const [recoveryPhone, setRecoveryPhone] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmNewPassword, setShowConfirmNewPassword] = useState(false);

  const [viewId, setViewId] = useState('');
  const [viewPassword, setViewPassword] = useState('');
  const [fetchedRecoveryCode, setFetchedRecoveryCode] = useState<string | null>(null);
  const [signupRecoveryCode, setSignupRecoveryCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [hasActiveSession, setHasActiveSession] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [bioLoading, setBioLoading] = useState(false);
  const [bioSupported, setBioSupported] = useState(false);

  const [fieldError, setFieldError] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setAuthMode(defaultMode);
  }, [defaultMode]);

  useEffect(() => {
    if (!isOpen) {
      setFetchedRecoveryCode(null);
      setSignupRecoveryCode(null);
      setViewPassword('');
      setCopiedCode(false);
      setFieldError(null);
      setErrorMsg(null);
      setSuccessMsg(null);
      setRecoveryStep(1);
      setCountdownSec(299);
      return;
    }
    checkBiometricSupport().then((res) => setBioSupported(res.supported)).catch(() => setBioSupported(false));
    supabase.auth.getSession().then(({ data }) => {
      setHasActiveSession(Boolean(data?.session?.access_token));
    }).catch(() => setHasActiveSession(false));
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || authMode !== 'recovery' || (recoveryStep !== 2 && recoveryStep !== 3)) return;
    if (countdownSec <= 0) return;
    const timer = setInterval(() => {
      setCountdownSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [isOpen, authMode, recoveryStep, countdownSec]);

  if (!isOpen) return null;

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const clearErrors = () => {
    setFieldError(null);
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  // تقييد صارم للأرقام اليمنية داخل الحقل بـ 9 أرقام وبداية 77/78/73/71 مع إبقاء الإيميل حراً
  const handleSmartIdentifierChange = (
    rawVal: string,
    setter: (v: string) => void
  ) => {
    const ascii = toAsciiDigits(rawVal);
    const hasEmailChars = /[@a-zA-Z._-]/.test(ascii) && !/^(\+?967|00967)?[0-9\s\-().]+$/.test(ascii);

    if (hasEmailChars || ascii.includes('@')) {
      setter(ascii);
      if (fieldError === 'رقم الهاتف غير صحيح') setFieldError(null);
      return;
    }

    let digits = ascii.replace(/\D/g, '');
    if (digits.startsWith('00967') && digits.length > 5) digits = digits.slice(5);
    else if (digits.startsWith('967') && digits.length > 9) digits = digits.slice(3);

    if (digits.length > 9) digits = digits.slice(0, 9);
    setter(digits);

    if (digits.length === 0) {
      if (fieldError === 'رقم الهاتف غير صحيح') setFieldError(null);
      return;
    }

    const validPrefixSoFar =
      (digits.length === 1 && digits[0] === '7') ||
      (digits.length >= 2 && /^(77|78|73|71)/.test(digits));

    if (!validPrefixSoFar) {
      setFieldError('رقم الهاتف غير صحيح');
    } else if (fieldError === 'رقم الهاتف غير صحيح') {
      setFieldError(null);
    }
  };

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) onClose();
  };

  const completeSession = async (session: any) => {
    if (session?.access_token && session?.refresh_token) {
      await supabase.auth.setSession({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
      });
    }
    setSuccessMsg('تم تسجيل الدخول بنجاح! جاري التوجيه...');
    setTimeout(() => {
      onClose();
      navigate('/account');
      window.location.reload();
    }, 350);
  };

  const looksLikePhoneInput = contact.trim().length > 0 && !contact.includes('@') && /^[0-9]/.test(toAsciiDigits(contact.trim()));

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();

    if (fullName.trim().length < 2) {
      setFieldError('يرجى إدخال الاسم الكامل');
      return;
    }

    const rawContact = contact.trim();
    if (!rawContact) {
      setFieldError('يرجى إدخال البريد الإلكتروني أو رقم الهاتف');
      return;
    }

    const isEmailInput = rawContact.includes('@');
    const method: 'phone' | 'email' = isEmailInput ? 'email' : 'phone';
    let normalizedPhone: string | null = null;

    if (method === 'phone') {
      normalizedPhone = normalizeYemeniPhone(rawContact);
      if (!normalizedPhone) {
        setFieldError('رقم الهاتف غير صحيح');
        return;
      }
    } else if (!isStrictValidEmail(rawContact)) {
      setFieldError('البريد الإلكتروني غير صحيح');
      return;
    }

    if (password.length < 6) {
      setFieldError('كلمة المرور يجب أن تكون 6 أحرف على الأقل');
      return;
    }
    if (password !== confirmPassword) {
      setFieldError('كلمتا المرور غير متطابقتين');
      return;
    }

    setLoading(true);
    try {
      const res = await registerWithApi({
        method,
        fullName: fullName.trim(),
        phone: normalizedPhone || undefined,
        email: method === 'email' ? rawContact.toLowerCase() : undefined,
        password,
      });

      if (res?.session?.access_token && res?.session?.refresh_token) {
        await supabase.auth.setSession({
          access_token: res.session.access_token,
          refresh_token: res.session.refresh_token,
        });
      }

      if (res?.recoveryCode) {
        setSignupRecoveryCode(res.recoveryCode);
        setAuthMode('registerSuccess');
        return;
      }

      if (res?.session) {
        await completeSession(res.session);
      } else {
        setSuccessMsg('تم إنشاء حسابك بنجاح! يمكنك تسجيل الدخول الآن.');
        setAuthMode('login');
      }
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (method === 'email' && msg.includes('غير متاحة')) {
        const { data, error } = await supabase.auth.signUp({
          email: rawContact.toLowerCase(),
          password,
          options: { data: { full_name: fullName.trim() } },
        });
        if (error) {
          setErrorMsg('تعذر إتمام التسجيل بهذه البيانات، يرجى التحقق والمحاولة مرة أخرى');
        } else if (data.session) {
          await completeSession(data.session);
        } else {
          setSuccessMsg('تم إنشاء حسابك بنجاح! يمكنك الآن تسجيل الدخول.');
          setAuthMode('login');
        }
      } else {
        setErrorMsg(msg || 'تعذر إنشاء الحساب');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();

    const rawId = contact.trim();
    if (!rawId || !password) {
      setFieldError('يرجى إدخال بيانات الدخول وكلمة المرور');
      return;
    }

    const isEmailInput = rawId.includes('@');
    const method: 'phone' | 'email' = isEmailInput ? 'email' : 'phone';
    let normalizedPhone: string | null = null;

    if (method === 'phone') {
      normalizedPhone = normalizeYemeniPhone(rawId);
      if (!normalizedPhone) {
        setFieldError('رقم الهاتف غير صحيح');
        return;
      }
    }

    try {
      const allKeys = Object.keys(localStorage);
      for (const k of allKeys) {
        if (k.startsWith('yr_x_') || (k === 'yr_community_global_posts' && (localStorage.getItem(k)?.length || 0) > 1000000)) {
          localStorage.removeItem(k);
        }
      }
    } catch {}

    setLoading(true);
    try {
      const res = await loginWithApi({
        method,
        identifier: method === 'phone' ? (normalizedPhone || rawId) : rawId,
        password,
      });
      if (res?.adminGate || (method === 'email' && rawId.toLowerCase() === 'mhmood@yr')) {
        setContact('');
        setPassword('');
        onClose();
        navigate('/admin');
        return;
      }
      if (res?.session) {
        await completeSession(res.session);
      }
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (method === 'email' && msg.includes('غير متاحة')) {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: rawId.toLowerCase(),
          password,
        });
        if (error || !data?.session) {
          setErrorMsg('بيانات الدخول أو كلمة المرور غير صحيحة');
        } else {
          await completeSession(data.session);
        }
      } else {
        setErrorMsg(msg || 'بيانات الدخول أو كلمة المرور غير صحيحة');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRecoveryStep1 = async (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();
    const raw = recoveryInput.trim();
    if (!raw) {
      setFieldError('يرجى إدخال البريد الإلكتروني أو رقم الهاتف');
      return;
    }

    if (raw.includes('@')) {
      if (!isStrictValidEmail(raw)) {
        setFieldError('البريد الإلكتروني غير صحيح');
        return;
      }
      setLoading(true);
      const { error } = await supabase.auth.resetPasswordForEmail(raw.toLowerCase(), {
        redirectTo: window.location.origin + '/reset-password',
      });
      setLoading(false);
      if (error) {
        setErrorMsg('تعذر إرسال رابط الاستعادة، تأكد من صحة البريد.');
      } else {
        setSuccessMsg('إذا كان البريد مسجلاً لدينا، فقد تم إرسال رابط إعادة التعيين إليه.');
      }
      return;
    }

    const norm = normalizeYemeniPhone(raw);
    if (!norm) {
      setFieldError('رقم الهاتف غير صحيح');
      return;
    }
    setRecoveryPhone(norm);
    setFetchedRecoveryCode(null);
    setCountdownSec(299);
    setRecoveryStep(2);
  };

  const handlePasskeyRevealInRecovery = async () => {
    clearErrors();
    setBioLoading(true);
    try {
      const res = await loginWithPasskeyOnDevice({
        revealRecoveryCode: true,
        expectedPhone: recoveryPhone,
      });
      if (res?.recoveryCode) {
        setFetchedRecoveryCode(res.recoveryCode);
        setRecoveryCode(res.recoveryCode);
      } else {
        setErrorMsg('تعذر جلب رمز الاسترداد بعد التحقق');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذر التحقق بالبصمة');
    } finally {
      setBioLoading(false);
    }
  };

  const handleRecoveryStep3 = (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();
    if (countdownSec <= 0) {
      setFieldError('انتهت صلاحية الجلسة المؤقتة، يرجى البدء من جديد');
      return;
    }
    const clean = recoveryCode.trim().toUpperCase().replace(/\s+/g, '');
    if (clean.length < 6) {
      setFieldError('يرجى إدخال كود استرداد الحساب الصحيح');
      return;
    }
    setRecoveryStep(4);
  };

  const handleRecoveryStep4 = async (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();
    if (newPassword.length < 6) {
      setFieldError('كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setFieldError('كلمتا المرور غير متطابقتين');
      return;
    }

    setLoading(true);
    try {
      const res = await resetPasswordWithRecoveryCode({
        phone: recoveryPhone,
        recoveryCode: recoveryCode.trim(),
        newPassword,
      });
      setSuccessMsg(res.message || 'تم حفظ كلمة المرور الجديدة بنجاح.');
      setRecoveryCode('');
      setNewPassword('');
      setConfirmNewPassword('');
      setTimeout(() => {
        setRecoveryStep(1);
        setAuthMode('login');
      }, 1400);
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذر التحقق من البيانات المدخلة');
    } finally {
      setLoading(false);
    }
  };

  const handleViewOwnRecoveryCode = async (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();
    if (!viewPassword.trim()) {
      setFieldError('يرجى إدخال كلمة المرور الحالية للتحقق');
      return;
    }

    setLoading(true);
    try {
      let accessTokenOverride: string | undefined;
      if (!hasActiveSession) {
        const raw = viewId.trim();
        if (!raw) {
          setFieldError('يرجى إدخال رقم الهاتف أو البريد الإلكتروني');
          setLoading(false);
          return;
        }
        const normPhone = normalizeYemeniPhone(raw);
        if (!normPhone && !raw.includes('@')) {
          setFieldError('رقم الهاتف غير صحيح');
          setLoading(false);
          return;
        }
        const loginRes = await loginWithApi({
          method: normPhone ? 'phone' : 'email',
          identifier: normPhone || raw,
          password: viewPassword,
        });
        accessTokenOverride = loginRes?.session?.access_token;
        if (normPhone) setRecoveryPhone(normPhone);
      }
      const res = await fetchOwnRecoveryCode(viewPassword, accessTokenOverride);
      setFetchedRecoveryCode(res.recoveryCode);
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذر التحقق من الهوية');
    } finally {
      setLoading(false);
    }
  };

  const handlePasskeyLogin = async () => {
    clearErrors();
    setBioLoading(true);
    try {
      const res = await loginWithPasskeyOnDevice();
      if (res?.session) {
        await completeSession(res.session);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذر التحقق بالبصمة، يمكنك استخدام كلمة المرور دائماً');
    } finally {
      setBioLoading(false);
    }
  };

  const handleGoogleAuth = async () => {
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + '/account' },
    });
  };

  return (
    <div
      onClick={handleBackdropClick}
      className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-sm flex items-center justify-center p-3 font-['Cairo','Tahoma',sans-serif]"
      dir="rtl"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[350px] max-h-[90vh] overflow-y-auto bg-black border border-[#2F3336]/80 rounded-[24px] px-5 py-5 shadow-[0_12px_45px_rgba(0,0,0,0.9)] text-white"
      >
        <button
          onClick={onClose}
          type="button"
          className="absolute top-3.5 left-3.5 text-zinc-400 hover:text-white transition-colors z-20 p-1"
          aria-label="إغلاق"
        >
          <X size={18} />
        </button>

        <div className="flex justify-center pt-0.5 mb-3">
          <img
            src="/yr-community-logo.jpg"
            onError={(e) => { (e.currentTarget as HTMLImageElement).src = '/pwa-192x192.png'; }}
            alt="Yemen Rating"
            className="w-12 h-12 object-contain"
          />
        </div>

        {(errorMsg || fieldError) && (
          <div className="mb-3 p-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-[11.5px] flex items-center gap-2 font-bold">
            <AlertCircle size={14} className="shrink-0 text-rose-400" />
            <span className="leading-snug">{fieldError || errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="mb-3 p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[11.5px] flex items-center gap-2 font-bold">
            <CheckCircle2 size={14} className="shrink-0 text-emerald-400" />
            <span className="leading-snug">{successMsg}</span>
          </div>
        )}

        {/* شاشة إنشاء حساب */}
        {authMode === 'register' && (
          <>
            <h2 className="text-center text-[16.5px] font-black text-white mb-4">
              أنشئ حسابك وابدأ المشاركة
            </h2>
            <form onSubmit={handleRegister} className="space-y-3 text-right">
              <div>
                <label className="block text-[12px] font-bold text-[#E7E9EA] mb-1">الاسم الكامل</label>
                <input
                  type="text"
                  placeholder="الاسم"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black border border-[#2F3336] focus:border-white text-[12.5px] text-white placeholder-[#71767B] outline-none transition"
                />
              </div>

              <div>
                <label className="block text-[12px] font-bold text-[#E7E9EA] mb-1">البريد الإلكتروني أو رقم الهاتف</label>
                <input
                  type="text"
                  dir="ltr"
                  placeholder="رقم الهاتف أو البريد الإلكتروني"
                  value={contact}
                  onChange={(e) => handleSmartIdentifierChange(e.target.value, setContact)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black border border-[#2F3336] focus:border-white text-[12.5px] text-white placeholder-[#71767B] outline-none text-right transition"
                />
                {looksLikePhoneInput && (
                  <div className="mt-1.5 p-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-[10.5px] leading-relaxed flex items-start gap-1.5">
                    <ShieldAlert size={14} className="text-[#FFC500] shrink-0 mt-0.5" />
                    <span>
                      تنبيه: تأكد من صحة رقم الهاتف وأنه ملكك. سيتم التحقق من الرقم، وإذا ثبت أنه غير صحيح أو لا يخصك فقد يتم إيقاف الحساب وإزالة الحساب المخالف وفق إجراءات التحقق. قد تفقد إمكانية الوصول إلى حسابك وبياناته.
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[12px] font-bold text-[#E7E9EA] mb-1">كلمة المرور</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="أدخل كلمة المرور"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-9 py-2.5 pr-9 rounded-xl bg-black border border-[#2F3336] focus:border-white text-[12.5px] text-white placeholder-[#71767B] outline-none transition"
                  />
                  <Lock size={15} className="text-[#71767B] absolute right-3 top-3" />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute left-3 top-3 text-[#71767B] hover:text-white"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-bold text-[#E7E9EA] mb-1">تأكيد كلمة المرور</label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    placeholder="أعد إدخال كلمة المرور"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full px-9 py-2.5 pr-9 rounded-xl bg-black border border-[#2F3336] focus:border-white text-[12.5px] text-white placeholder-[#71767B] outline-none transition"
                  />
                  <Lock size={15} className="text-[#71767B] absolute right-3 top-3" />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    className="absolute left-3 top-3 text-[#71767B] hover:text-white"
                    tabIndex={-1}
                  >
                    {showConfirmPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-1 py-2.5 px-4 rounded-full bg-white hover:bg-zinc-200 text-black text-[14px] font-black transition disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {loading ? <Loader2 size={17} className="animate-spin text-black" /> : <span>إنشاء حساب</span>}
              </button>

              <div className="pt-1 text-center text-[12px] text-[#71767B]">
                <span>لديك حساب بالفعل؟ </span>
                <button
                  type="button"
                  onClick={() => { setAuthMode('login'); clearErrors(); }}
                  className="text-white font-bold hover:underline"
                >
                  تسجيل الدخول
                </button>
              </div>
            </form>
          </>
        )}

        {/* شاشة عرض كود الاسترداد فور التسجيل لحفظه للطوارئ */}
        {authMode === 'registerSuccess' && signupRecoveryCode && (
          <div className="space-y-3 text-center">
            <h2 className="text-[16px] font-black text-white">احفظ كود استرداد حسابك</h2>
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-[11px] leading-relaxed flex items-start gap-2 text-right">
              <ShieldAlert size={15} className="text-[#FFC500] shrink-0 mt-0.5" />
              <span>
                تم إنشاء حسابك بنجاح! انسخ هذا الكود الثابت واحفظه في مكان آمن؛ فهو وسيلتك لاستعادة حسابك إذا نسيت كلمة المرور.
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[#111] border border-[#2F3336] space-y-1">
              <p className="text-[11px] text-[#71767B] font-bold">كود الاسترداد الثابت</p>
              <div className="text-[16px] font-black tracking-widest text-[#FFC500] select-all" dir="ltr">
                {signupRecoveryCode}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(signupRecoveryCode);
                setCopiedCode(true);
                setTimeout(() => setCopiedCode(false), 2000);
              }}
              className="w-full py-2.5 rounded-full bg-[#16181C] border border-[#2F3336] text-white font-bold text-xs flex items-center justify-center gap-1.5 hover:border-white transition"
            >
              {copiedCode ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
              <span>{copiedCode ? 'تم نسخ الكود بنجاح' : 'نسخ كود الاسترداد'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                navigate('/account');
                window.location.reload();
              }}
              className="w-full py-2.5 rounded-full bg-white hover:bg-zinc-200 text-black font-black text-[13.5px] transition"
            >
              حفظت الكود، متابعة إلى حسابي
            </button>
          </div>
        )}

        {/* شاشة تسجيل الدخول */}
        {authMode === 'login' && (
          <>
            <h2 className="text-center text-[16.5px] font-black text-white mb-4">
              مرحباً بك في منصة يمن ريتنج
            </h2>
            <form onSubmit={handleLogin} className="space-y-3 text-right">
              <div>
                <label className="block text-[12px] font-bold text-[#E7E9EA] mb-1">البريد الإلكتروني أو رقم الهاتف</label>
                <input
                  type="text"
                  dir="ltr"
                  placeholder="البريد الإلكتروني أو رقم الهاتف"
                  value={contact}
                  onChange={(e) => handleSmartIdentifierChange(e.target.value, setContact)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black border border-[#2F3336] focus:border-white text-[12.5px] text-white placeholder-[#71767B] outline-none text-right transition"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[12px] font-bold text-[#E7E9EA]">كلمة المرور</label>
                  <button
                    type="button"
                    onClick={() => { setAuthMode('recovery'); setRecoveryStep(1); clearErrors(); }}
                    className="text-[11px] font-medium text-[#D6D9DB] hover:text-white hover:underline"
                  >
                    نسيت كلمة المرور؟
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="أدخل كلمة المرور"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-9 py-2.5 pr-9 rounded-xl bg-black border border-[#2F3336] focus:border-white text-[12.5px] text-white placeholder-[#71767B] outline-none transition"
                  />
                  <Lock size={15} className="text-[#71767B] absolute right-3 top-3" />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute left-3 top-3 text-[#71767B] hover:text-white"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-1 py-2.5 px-4 rounded-full bg-white hover:bg-zinc-200 text-black text-[14px] font-black transition disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {loading ? <Loader2 size={17} className="animate-spin text-black" /> : <span>تسجيل الدخول</span>}
              </button>

              <div className="pt-1 flex items-center justify-center flex-wrap gap-2 text-[11.5px]">
                <button
                  type="button"
                  onClick={handleGoogleAuth}
                  className="inline-flex items-center gap-1.5 text-white hover:opacity-80 font-bold transition"
                >
                  <span>المتابعة عبر حساب Google</span>
                  <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                  </svg>
                </button>

                {bioSupported && (
                  <>
                    <span className="text-[#71767B]">أو</span>
                    <button
                      type="button"
                      onClick={handlePasskeyLogin}
                      disabled={bioLoading}
                      className="inline-flex items-center gap-1 text-white hover:opacity-80 font-bold transition disabled:opacity-60"
                    >
                      {bioLoading ? (
                        <Loader2 size={15} className="animate-spin text-[#FFC500]" />
                      ) : (
                        <Fingerprint size={15} className="text-[#FFC500]" />
                      )}
                      <span>الدخول بالبصمة</span>
                    </button>
                  </>
                )}
              </div>

              <div className="pt-1 text-center text-[12px] text-[#71767B]">
                <span>ليس لديك حساب؟ </span>
                <button
                  type="button"
                  onClick={() => { setAuthMode('register'); clearErrors(); }}
                  className="text-white font-bold hover:underline"
                >
                  إنشاء حساب
                </button>
              </div>
            </form>
          </>
        )}

        {/* تدفق استعادة كلمة المرور من 4 واجهات متسلسلة وفق السياسة الأمنية */}
        {authMode === 'recovery' && (
          <div className="text-right">
            {recoveryStep === 1 && (
              <form onSubmit={handleRecoveryStep1} className="space-y-3">
                <div className="text-center space-y-1 mb-3">
                  <h2 className="text-[16.5px] font-black text-white">إعادة تعيين كلمة المرور</h2>
                  <p className="text-[12px] text-[#D6D9DB]">أدخل رقم هاتفك أو بريدك الإلكتروني المسجل</p>
                </div>

                <div>
                  <label className="block text-[12px] font-bold text-[#E7E9EA] mb-1">البريد الإلكتروني أو رقم الهاتف</label>
                  <input
                    type="text"
                    dir="ltr"
                    placeholder="رقم الهاتف أو البريد الإلكتروني"
                    value={recoveryInput}
                    onChange={(e) => handleSmartIdentifierChange(e.target.value, setRecoveryInput)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black border border-[#2F3336] focus:border-white text-[12.5px] text-white placeholder-[#71767B] outline-none text-right transition"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-full bg-white hover:bg-zinc-200 text-black text-[14px] font-black transition disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {loading ? <Loader2 size={16} className="animate-spin text-black" /> : <span>إرسال</span>}
                </button>

                <div className="flex items-center justify-between pt-1.5 text-[11.5px]">
                  <button
                    type="button"
                    onClick={() => { setAuthMode('viewRecoveryCode'); clearErrors(); }}
                    className="text-[#FFC500] hover:underline font-bold"
                  >
                    كود استرداد الحساب
                  </button>
                  <button
                    type="button"
                    onClick={() => { setAuthMode('login'); clearErrors(); }}
                    className="text-white hover:underline font-bold inline-flex items-center gap-1"
                  >
                    <ArrowRight size={13} />
                    <span>العودة للدخول</span>
                  </button>
                </div>
              </form>
            )}

            {recoveryStep === 2 && (
              <div className="space-y-3 text-center">
                <h2 className="text-[17px] font-black text-white">التحقق من هويتك</h2>

                {fetchedRecoveryCode ? (
                  <div className="space-y-2">
                    <p className="text-[11px] text-[#71767B] font-bold">رمز التحقق / كود الاسترداد الخاص بك</p>
                    <div className="text-[15px] font-black tracking-widest text-[#FFC500] select-all" dir="ltr">
                      {fetchedRecoveryCode}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(fetchedRecoveryCode);
                        setCopiedCode(true);
                        setRecoveryCode(fetchedRecoveryCode);
                        setTimeout(() => setCopiedCode(false), 2000);
                      }}
                      className="mx-auto px-3 py-1.5 rounded-lg bg-[#16181C] border border-[#2F3336] text-[11.5px] text-[#D6D9DB] hover:text-white inline-flex items-center gap-1.5 transition"
                    >
                      {copiedCode ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                      <span>{copiedCode ? 'تم نسخ الرمز' : 'نسخ رمز التحقق'}</span>
                    </button>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-[#0B0B0B] border border-[#2F3336] space-y-2.5 text-right">
                    <div className="flex items-start gap-2 text-[11px] text-[#D6D9DB] leading-relaxed">
                      <ShieldAlert size={15} className="text-[#FFC500] shrink-0 mt-0.5" />
                      <span>
                        وفق سياسة الحماية، كود الاسترداد الثابت لا يُعرض دون تحقق آمن من هويتك. يمكنك كشفه هنا عبر بصمة جهازك الموثق، أو إدخال الكود الذي حفظته مسبقًا في الخطوة التالية.
                      </span>
                    </div>

                    {bioSupported && (
                      <button
                        type="button"
                        onClick={handlePasskeyRevealInRecovery}
                        disabled={bioLoading}
                        className="w-full py-2 px-3 rounded-xl bg-[#16181C] border border-[#FFC500]/50 hover:border-[#FFC500] text-white text-[11.5px] font-bold flex items-center justify-center gap-1.5 transition disabled:opacity-60"
                      >
                        {bioLoading ? <Loader2 size={14} className="animate-spin text-[#FFC500]" /> : <Fingerprint size={15} className="text-[#FFC500]" />}
                        <span>التحقق بالبصمة لإظهار رمز التحقق</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setViewId(recoveryPhone);
                        setAuthMode('viewRecoveryCode');
                        clearErrors();
                      }}
                      className="text-[11px] text-[#FFC500] font-bold hover:underline block"
                    >
                      أو التحقق بكلمة المرور لعرض كودي
                    </button>
                  </div>
                )}

                <div className="pt-1 space-y-0.5">
                  <p className="text-[12px] text-[#D6D9DB]">الوقت المتبقي لصلاحية الرمز</p>
                  <div className="text-[15px] font-black text-white tabular-nums" dir="ltr">
                    {formatCountdown(countdownSec)}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={countdownSec <= 0}
                  onClick={() => { clearErrors(); setRecoveryStep(3); }}
                  className="w-full py-2.5 px-4 rounded-full bg-white hover:bg-zinc-200 text-black text-[14px] font-black transition disabled:opacity-50"
                >
                  استلمت رمز التحقق
                </button>

                <button
                  type="button"
                  onClick={() => { setRecoveryStep(1); clearErrors(); }}
                  className="text-[11.5px] text-[#71767B] hover:text-white font-bold inline-flex items-center gap-1"
                >
                  <ArrowRight size={12} />
                  <span>تعديل رقم الهاتف</span>
                </button>
              </div>
            )}

            {recoveryStep === 3 && (
              <form onSubmit={handleRecoveryStep3} className="space-y-3.5 text-center">
                <div className="space-y-1">
                  <h2 className="text-[17px] font-black text-white">أدخل رمز التحقق</h2>
                  <p className="text-[11.5px] text-[#D6D9DB]">أدخل الرمز الذي نسخته للتأكد من هويتك.</p>
                </div>

                <div className="relative">
                  <input
                    type="text"
                    dir="ltr"
                    placeholder="YR - XXXX - XXXX - XXXX"
                    value={recoveryCode}
                    onChange={(e) => setRecoveryCode(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2.5 bg-transparent border-b-2 border-[#2F3336] focus:border-white text-center text-[15px] font-black tracking-[0.2em] text-white placeholder-[#71767B]/70 outline-none uppercase"
                  />
                </div>

                <div className="text-[11px] text-[#71767B] tabular-nums" dir="ltr">
                  {formatCountdown(countdownSec)}
                </div>

                <button
                  type="submit"
                  disabled={countdownSec <= 0}
                  className="w-full py-2.5 px-4 rounded-full bg-white hover:bg-zinc-200 text-black text-[14px] font-black transition disabled:opacity-50"
                >
                  تأكيد الرمز
                </button>

                <button
                  type="button"
                  onClick={() => { setRecoveryStep(2); clearErrors(); }}
                  className="text-[11.5px] text-[#71767B] hover:text-white font-bold inline-flex items-center gap-1"
                >
                  <ArrowRight size={12} />
                  <span>رجوع</span>
                </button>
              </form>
            )}

            {recoveryStep === 4 && (
              <form onSubmit={handleRecoveryStep4} className="space-y-3 text-right">
                <div className="text-center space-y-1 mb-2">
                  <h2 className="text-[16.5px] font-black text-white">تعيين كلمة مرور جديدة</h2>
                  <p className="text-[11.5px] text-[#D6D9DB]">أنشئ كلمة مرور جديدة لحماية حسابك.</p>
                </div>

                <div>
                  <label className="block text-[12px] font-bold text-[#E7E9EA] mb-1">كلمة المرور الجديدة</label>
                  <div className="relative">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      placeholder="أدخل كلمة المرور الجديدة"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full px-9 py-2.5 pr-9 rounded-xl bg-black border border-[#2F3336] focus:border-white text-[12.5px] text-white placeholder-[#71767B] outline-none transition"
                    />
                    <Lock size={15} className="text-[#71767B] absolute right-3 top-3" />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((v) => !v)}
                      className="absolute left-3 top-3 text-[#71767B] hover:text-white"
                      tabIndex={-1}
                    >
                      {showNewPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[12px] font-bold text-[#E7E9EA] mb-1">تأكيد كلمة المرور</label>
                  <div className="relative">
                    <input
                      type={showConfirmNewPassword ? 'text' : 'password'}
                      placeholder="أعد إدخال كلمة المرور الجديدة"
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      className="w-full px-9 py-2.5 pr-9 rounded-xl bg-black border border-[#2F3336] focus:border-white text-[12.5px] text-white placeholder-[#71767B] outline-none transition"
                    />
                    <Lock size={15} className="text-[#71767B] absolute right-3 top-3" />
                    <button
                      type="button"
                      onClick={() => setShowConfirmNewPassword((v) => !v)}
                      className="absolute left-3 top-3 text-[#71767B] hover:text-white"
                      tabIndex={-1}
                    >
                      {showConfirmNewPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-full bg-white hover:bg-zinc-200 text-black text-[14px] font-black transition disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {loading ? <Loader2 size={16} className="animate-spin text-black" /> : <span>حفظ كلمة المرور الجديدة</span>}
                </button>

                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => { setRecoveryStep(3); clearErrors(); }}
                    className="text-[11.5px] text-[#71767B] hover:text-white font-bold inline-flex items-center gap-1"
                  >
                    <ArrowRight size={12} />
                    <span>تعديل رمز التحقق</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* شاشة عرض كود استرداد الحساب (بعد التحقق الآمن) */}
        {authMode === 'viewRecoveryCode' && (
          <div className="space-y-3 text-right">
            <h2 className="text-center text-[16px] font-black text-white">كود استرداد الحساب</h2>
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-[11px] leading-relaxed flex items-start gap-2">
              <ShieldAlert size={14} className="text-[#FFC500] shrink-0 mt-0.5" />
              <span>
                كود الاسترداد ثابت وخاص بحسابك لاستعادة كلمة المرور. لا يُعرض إلا بعد التحقق من هويتك.
              </span>
            </div>

            {!fetchedRecoveryCode ? (
              <form onSubmit={handleViewOwnRecoveryCode} className="space-y-2.5">
                {!hasActiveSession && (
                  <div>
                    <label className="block text-[11.5px] font-bold text-white mb-1">رقم الهاتف أو البريد الإلكتروني</label>
                    <input
                      type="text"
                      dir="ltr"
                      placeholder="رقم الهاتف أو البريد الإلكتروني"
                      value={viewId}
                      onChange={(e) => handleSmartIdentifierChange(e.target.value, setViewId)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-black border border-[#2F3336] focus:border-white text-[12px] text-white outline-none text-right"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-[11.5px] font-bold text-white mb-1">كلمة المرور الحالية</label>
                  <input
                    type="password"
                    placeholder="أدخل كلمة المرور للتحقق"
                    value={viewPassword}
                    onChange={(e) => setViewPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black border border-[#2F3336] focus:border-white text-[12px] text-white outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-full bg-white hover:bg-zinc-200 text-black text-[13.5px] font-black flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {loading ? <Loader2 size={15} className="animate-spin" /> : 'تحقق وإظهار الكود'}
                </button>
              </form>
            ) : (
              <div className="space-y-2.5">
                <div className="p-3 rounded-xl bg-[#111] border border-[#2F3336] text-center space-y-1">
                  <p className="text-[11px] text-[#71767B] font-bold">كود استرداد حسابك الثابت</p>
                  <div className="text-base font-black tracking-widest text-[#FFC500] select-all" dir="ltr">
                    {fetchedRecoveryCode}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(fetchedRecoveryCode);
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 2000);
                  }}
                  className="w-full py-2.5 rounded-full bg-white text-black font-black text-xs flex items-center justify-center gap-1.5 hover:bg-zinc-200 transition"
                >
                  {copiedCode ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                  <span>{copiedCode ? 'تم نسخ الكود' : 'نسخ كود الاسترداد'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRecoveryCode(fetchedRecoveryCode);
                    setAuthMode('recovery');
                    setRecoveryStep(recoveryPhone ? 2 : 1);
                    clearErrors();
                  }}
                  className="w-full py-2.5 rounded-full bg-[#FFC500] text-black font-black text-xs hover:opacity-90 transition"
                >
                  الانتقال إلى إعادة تعيين كلمة المرور
                </button>
              </div>
            )}

            <div className="flex items-center justify-between pt-1 text-[11.5px]">
              <button
                type="button"
                onClick={() => { setAuthMode('recovery'); setRecoveryStep(1); clearErrors(); }}
                className="text-[#FFC500] font-bold hover:underline"
              >
                إعادة تعيين كلمة المرور بالكود
              </button>
              <button
                type="button"
                onClick={() => { setAuthMode('login'); clearErrors(); }}
                className="text-white font-bold inline-flex items-center gap-1"
              >
                <ArrowRight size={12} />
                <span>العودة للدخول</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
