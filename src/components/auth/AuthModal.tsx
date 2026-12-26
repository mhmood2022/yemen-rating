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
import { isStrictGmailEmail, isStrictValidEmail, normalizeYemeniPhone, toAsciiDigits } from '../../utils/validation';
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

type FieldErrors = {
  fullName?: string;
  contact?: string;
  password?: string;
  confirmPassword?: string;
  recoveryInput?: string;
  recoveryCode?: string;
  newPassword?: string;
  confirmNewPassword?: string;
  viewId?: string;
  viewPassword?: string;
  form?: string;
};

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

  const [errors, setErrors] = useState<FieldErrors>({});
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
      setErrors({});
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
    setErrors({});
    setSuccessMsg(null);
  };

  const isPhoneEntry = (val: string) => {
    const t = toAsciiDigits(val).trim();
    return t.length > 0 && !t.includes('@') && /^[+0-9]/.test(t);
  };

  const handleSmartIdentifierChange = (
    rawVal: string,
    setter: (v: string) => void,
    fieldKey: keyof FieldErrors
  ) => {
    const ascii = toAsciiDigits(rawVal);

    if (ascii.includes('@') || /[a-zA-Z]/.test(ascii)) {
      setter(ascii);
      setErrors((prev) => ({ ...prev, [fieldKey]: undefined, form: undefined }));
      return;
    }

    let digits = ascii.replace(/\D/g, '');
    if (digits.startsWith('00967') && digits.length > 5) digits = digits.slice(5);
    else if (digits.startsWith('967') && digits.length > 9) digits = digits.slice(3);
    if (digits.length > 9) digits = digits.slice(0, 9);

    setter(digits);

    if (digits.length === 0) {
      setErrors((prev) => ({ ...prev, [fieldKey]: undefined, form: undefined }));
      return;
    }

    const validPrefix =
      (digits.length === 1 && digits[0] === '7') ||
      (digits.length >= 2 && /^(77|78|73|71)/.test(digits));

    setErrors((prev) => ({
      ...prev,
      [fieldKey]: validPrefix ? undefined : 'رقم الهاتف غير صحيح',
      form: undefined,
    }));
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
    setSuccessMsg('تم تسجيل الدخول بنجاح. جاري فتح حسابك...');
    setTimeout(() => {
      onClose();
      navigate('/account');
      window.location.reload();
    }, 400);
  };

  const renderFieldError = (msg?: string) => {
    if (!msg) return null;
    return (
      <p className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium text-[#F28B82]">
        <AlertCircle size={13} className="shrink-0" />
        <span>{msg}</span>
      </p>
    );
  };

  const inputCls = (hasErr?: string, withIcons = false) =>
    `w-full ${withIcons ? 'px-9 pr-9' : 'px-3.5'} py-2.5 rounded-xl bg-[#FFFFFF] border text-[12.5px] text-[#171717] placeholder-[#6B7280] outline-none transition ${
      hasErr ? 'border-[#F28B82] focus:border-[#F28B82]' : 'border-[#E5E7EB] focus:border-white'
    }`;

  const looksLikePhoneInput = isPhoneEntry(contact);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();

    const nextErrs: FieldErrors = {};
    if (fullName.trim().length < 2) {
      nextErrs.fullName = 'يرجى إدخال الاسم الكامل';
    }

    const rawContact = contact.trim();
    let method: 'phone' | 'email' = rawContact.includes('@') ? 'email' : 'phone';
    let normalizedPhone: string | null = null;

    if (!rawContact) {
      nextErrs.contact = 'يرجى إدخال البريد الإلكتروني أو رقم الهاتف';
    } else if (method === 'phone') {
      normalizedPhone = normalizeYemeniPhone(rawContact);
      if (!normalizedPhone) {
        nextErrs.contact = 'رقم الهاتف غير صحيح';
      }
    } else if (!isStrictGmailEmail(rawContact)) {
      nextErrs.contact = 'يرجى إدخال بريد Gmail صحيح (name@gmail.com) بأحرف وأرقام فقط دون رموز أو شرطات';
    }

    if (password.length < 6) {
      nextErrs.password = 'استخدم 6 أحرف أو أكثر لكلمة المرور';
    }
    if (!confirmPassword || password !== confirmPassword) {
      nextErrs.confirmPassword = 'كلمتا المرور غير متطابقتين';
    }

    if (Object.keys(nextErrs).length > 0) {
      setErrors(nextErrs);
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
        setSuccessMsg('تم إنشاء حسابك بنجاح');
        setAuthMode('registerSuccess');
        return;
      }

      if (res?.session) {
        await completeSession(res.session);
      } else {
        setSuccessMsg('تم إنشاء حسابك بنجاح. يمكنك تسجيل الدخول الآن.');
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
          setErrors({ form: 'تعذر إتمام التسجيل بهذه البيانات، يرجى التحقق والمحاولة مرة أخرى' });
        } else if (data.session) {
          await completeSession(data.session);
        } else {
          setSuccessMsg('تم إنشاء حسابك بنجاح. يمكنك الآن تسجيل الدخول.');
          setAuthMode('login');
        }
      } else {
        setErrors({ form: msg || 'تعذر إنشاء الحساب' });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();

    const rawId = contact.trim();
    const nextErrs: FieldErrors = {};
    const isEmailInput = rawId.includes('@');
    const method: 'phone' | 'email' = isEmailInput ? 'email' : 'phone';
    let normalizedPhone: string | null = null;

    if (!rawId) {
      nextErrs.contact = 'يرجى إدخال البريد الإلكتروني أو رقم الهاتف';
    } else if (method === 'phone') {
      normalizedPhone = normalizeYemeniPhone(rawId);
      if (!normalizedPhone) {
        nextErrs.contact = 'رقم الهاتف غير صحيح';
      }
    }

    if (!password) {
      nextErrs.password = 'يرجى إدخال كلمة المرور';
    }

    if (Object.keys(nextErrs).length > 0) {
      setErrors(nextErrs);
      return;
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
          setErrors({ form: 'بيانات الدخول أو كلمة المرور غير صحيحة' });
        } else {
          await completeSession(data.session);
        }
      } else {
        setErrors({ form: msg || 'بيانات الدخول أو كلمة المرور غير صحيحة' });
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
      setErrors({ recoveryInput: 'يرجى إدخال البريد الإلكتروني أو رقم الهاتف' });
      return;
    }

    if (raw.includes('@')) {
      if (!isStrictValidEmail(raw)) {
        setErrors({ recoveryInput: 'البريد الإلكتروني غير صحيح' });
        return;
      }
      setLoading(true);
      const { error } = await supabase.auth.resetPasswordForEmail(raw.toLowerCase(), {
        redirectTo: window.location.origin + '/reset-password',
      });
      setLoading(false);
      if (error) {
        setErrors({ form: 'تعذر إرسال رابط الاستعادة، تأكد من صحة البريد.' });
      } else {
        setSuccessMsg('إذا كان البريد الإلكتروني مسجلًا لدينا، فقد أرسلنا إليه رابط إعادة تعيين كلمة المرور.');
      }
      return;
    }

    const norm = normalizeYemeniPhone(raw);
    if (!norm) {
      setErrors({ recoveryInput: 'رقم الهاتف غير صحيح' });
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
        setSuccessMsg('تم التحقق من هويتك عبر البصمة بنجاح');
      } else {
        setErrors({ form: 'تعذر جلب رمز الاسترداد بعد التحقق' });
      }
    } catch (err: any) {
      setErrors({ form: err?.message || 'تعذر التحقق بالبصمة' });
    } finally {
      setBioLoading(false);
    }
  };

  const handleRecoveryStep3 = (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();
    if (countdownSec <= 0) {
      setErrors({ recoveryCode: 'انتهت مهلة الجلسة المؤقتة، يرجى البدء من جديد' });
      return;
    }
    const clean = recoveryCode.trim().toUpperCase().replace(/\s+/g, '');
    if (clean.length < 6) {
      setErrors({ recoveryCode: 'يرجى إدخال رمز التحقق كاملًا' });
      return;
    }
    setRecoveryStep(4);
  };

  const handleRecoveryStep4 = async (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();
    const nextErrs: FieldErrors = {};
    if (newPassword.length < 6) {
      nextErrs.newPassword = 'استخدم 6 أحرف أو أكثر لكلمة المرور';
    }
    if (!confirmNewPassword || newPassword !== confirmNewPassword) {
      nextErrs.confirmNewPassword = 'كلمتا المرور غير متطابقتين';
    }
    if (Object.keys(nextErrs).length > 0) {
      setErrors(nextErrs);
      return;
    }

    setLoading(true);
    try {
      const res = await resetPasswordWithRecoveryCode({
        phone: recoveryPhone,
        recoveryCode: recoveryCode.trim(),
        newPassword,
      });
      setSuccessMsg(res.message || 'تم تحديث كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول.');
      setRecoveryCode('');
      setNewPassword('');
      setConfirmNewPassword('');
      setTimeout(() => {
        setRecoveryStep(1);
        setAuthMode('login');
      }, 1500);
    } catch (err: any) {
      setErrors({ form: err?.message || 'تعذر التحقق من البيانات المدخلة' });
    } finally {
      setLoading(false);
    }
  };

  const handleViewOwnRecoveryCode = async (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();
    const nextErrs: FieldErrors = {};

    let accessTokenOverride: string | undefined;
    const raw = viewId.trim();
    if (!hasActiveSession) {
      if (!raw) {
        nextErrs.viewId = 'يرجى إدخال رقم الهاتف أو البريد الإلكتروني';
      } else if (!raw.includes('@') && !normalizeYemeniPhone(raw)) {
        nextErrs.viewId = 'رقم الهاتف غير صحيح';
      }
    }
    if (!viewPassword.trim()) {
      nextErrs.viewPassword = 'يرجى إدخال كلمة المرور الحالية';
    }
    if (Object.keys(nextErrs).length > 0) {
      setErrors(nextErrs);
      return;
    }

    setLoading(true);
    try {
      if (!hasActiveSession) {
        const normPhone = normalizeYemeniPhone(raw);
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
      setSuccessMsg('تم التحقق من هويتك بنجاح');
    } catch (err: any) {
      setErrors({ form: err?.message || 'بيانات التحقق غير صحيحة' });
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
      setErrors({ form: err?.message || 'تعذر التحقق بالبصمة، يمكنك استخدام كلمة المرور دائماً' });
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
        className="relative w-full max-w-[350px] max-h-[90vh] overflow-y-auto bg-[#FFFFFF] border border-[#E5E7EB]/80 rounded-[24px] px-5 py-5 shadow-[0_12px_45px_rgba(0,0,0,0.9)] text-[#171717]"
      >
        <button
          onClick={onClose}
          type="button"
          className="absolute top-3.5 left-3.5 text-[#4B5563] hover:text-[#171717] transition-colors z-20 p-1"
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

        {/* رسالة عامة للخادم أو النجاح بأسلوب Google */}
        {errors.form && (
          <div className="mb-3 p-2.5 rounded-xl bg-[#F28B82]/10 border border-[#F28B82]/30 text-[#F28B82] text-[11.5px] flex items-start gap-2 font-medium">
            <AlertCircle size={15} className="shrink-0 mt-0.5" />
            <span className="leading-snug">{errors.form}</span>
          </div>
        )}

        {successMsg && (
          <div className="mb-3 p-2.5 rounded-xl bg-[#81C995]/10 border border-[#81C995]/30 text-[#81C995] text-[11.5px] flex items-start gap-2 font-medium">
            <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
            <span className="leading-snug">{successMsg}</span>
          </div>
        )}

        {/* شاشة إنشاء حساب */}
        {authMode === 'register' && (
          <>
            <h2 className="text-center text-[16.5px] font-black text-[#171717] mb-4">
              أنشئ حسابك وابدأ المشاركة
            </h2>
            <form onSubmit={handleRegister} noValidate className="space-y-3 text-right">
              <div>
                <label className="block text-[12px] font-bold text-[#374151] mb-1">الاسم الكامل</label>
                <input
                  type="text"
                  placeholder="الاسم"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (errors.fullName) setErrors((p) => ({ ...p, fullName: undefined }));
                  }}
                  className={inputCls(errors.fullName)}
                />
                {renderFieldError(errors.fullName)}
              </div>

              <div>
                <label className="block text-[12px] font-bold text-[#374151] mb-1">البريد الإلكتروني أو رقم الهاتف</label>
                <input
                  type="text"
                  dir="ltr"
                  inputMode={looksLikePhoneInput ? 'numeric' : 'text'}
                  maxLength={looksLikePhoneInput ? 9 : 254}
                  placeholder="رقم الهاتف أو البريد الإلكتروني"
                  value={contact}
                  onChange={(e) => handleSmartIdentifierChange(e.target.value, setContact, 'contact')}
                  className={`${inputCls(errors.contact)} text-right`}
                />
                {renderFieldError(errors.contact)}
                {looksLikePhoneInput && (
                  <div className="mt-1.5 p-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-[10.5px] leading-relaxed flex items-start gap-1.5">
                    <ShieldAlert size={14} className="text-[#C8102E] shrink-0 mt-0.5" />
                    <span>
                      تنبيه: تأكد من صحة رقم الهاتف وأنه ملكك. سيتم التحقق من الرقم، وإذا ثبت أنه غير صحيح أو لا يخصك فقد يتم إيقاف الحساب وإزالة الحساب المخالف وفق إجراءات التحقق. قد تفقد إمكانية الوصول إلى حسابك وبياناته.
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[12px] font-bold text-[#374151] mb-1">كلمة المرور</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="أدخل كلمة المرور"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errors.password) setErrors((p) => ({ ...p, password: undefined }));
                    }}
                    className={inputCls(errors.password, true)}
                  />
                  <Lock size={15} className="text-[#6B7280] absolute right-3 top-3" />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute left-3 top-3 text-[#6B7280] hover:text-[#171717]"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                {renderFieldError(errors.password)}
              </div>

              <div>
                <label className="block text-[12px] font-bold text-[#374151] mb-1">تأكيد كلمة المرور</label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    placeholder="أعد إدخال كلمة المرور"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (errors.confirmPassword) setErrors((p) => ({ ...p, confirmPassword: undefined }));
                    }}
                    className={inputCls(errors.confirmPassword, true)}
                  />
                  <Lock size={15} className="text-[#6B7280] absolute right-3 top-3" />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    className="absolute left-3 top-3 text-[#6B7280] hover:text-[#171717]"
                    tabIndex={-1}
                  >
                    {showConfirmPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                {renderFieldError(errors.confirmPassword)}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-1 py-2.5 px-4 rounded-full bg-[#C8102E] hover:bg-[#A30B24] text-white text-[14px] font-black transition disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {loading ? <Loader2 size={17} className="animate-spin text-black" /> : <span>إنشاء حساب</span>}
              </button>

              <div className="pt-1 text-center text-[12px] text-[#6B7280]">
                <span>لديك حساب بالفعل؟ </span>
                <button
                  type="button"
                  onClick={() => { setAuthMode('login'); clearErrors(); }}
                  className="text-[#171717] font-bold hover:underline"
                >
                  تسجيل الدخول
                </button>
              </div>
            </form>
          </>
        )}

        {/* شاشة حفظ كود الاسترداد فور التسجيل */}
        {authMode === 'registerSuccess' && signupRecoveryCode && (
          <div className="space-y-3 text-center">
            <h2 className="text-[16px] font-black text-[#171717]">احفظ كود استرداد حسابك</h2>
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-[11px] leading-relaxed flex items-start gap-2 text-right">
              <ShieldAlert size={15} className="text-[#C8102E] shrink-0 mt-0.5" />
              <span>
                انسخ هذا الكود الثابت واحفظه في مكان آمن؛ فهو وسيلتك لاستعادة حسابك إذا نسيت كلمة المرور.
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] space-y-1">
              <p className="text-[11px] text-[#6B7280] font-bold">كود الاسترداد الثابت</p>
              <div className="text-[16px] font-black tracking-widest text-[#C8102E] select-all" dir="ltr">
                {signupRecoveryCode}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(signupRecoveryCode);
                setCopiedCode(true);
                setSuccessMsg('تم نسخ رمز الاسترداد بنجاح');
                setTimeout(() => setCopiedCode(false), 2000);
              }}
              className="w-full py-2.5 rounded-full bg-[#16181C] border border-[#E5E7EB] text-[#171717] font-bold text-xs flex items-center justify-center gap-1.5 hover:border-[#C8102E] transition"
            >
              {copiedCode ? <Check size={14} className="text-[#81C995]" /> : <Copy size={14} />}
              <span>{copiedCode ? 'تم نسخ الكود' : 'نسخ كود الاسترداد'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                navigate('/account');
                window.location.reload();
              }}
              className="w-full py-2.5 rounded-full bg-[#C8102E] hover:bg-[#A30B24] text-white font-black text-[13.5px] transition"
            >
              حفظت الكود، متابعة إلى حسابي
            </button>
          </div>
        )}

        {/* شاشة تسجيل الدخول */}
        {authMode === 'login' && (
          <>
            <h2 className="text-center text-[16.5px] font-black text-[#171717] mb-4">
              مرحباً بك في منصة يمن ريتنج
            </h2>
            <form onSubmit={handleLogin} noValidate className="space-y-3 text-right">
              <div>
                <label className="block text-[12px] font-bold text-[#374151] mb-1">البريد الإلكتروني أو رقم الهاتف</label>
                <input
                  type="text"
                  dir="ltr"
                  inputMode={looksLikePhoneInput ? 'numeric' : 'text'}
                  maxLength={looksLikePhoneInput ? 9 : 254}
                  placeholder="البريد الإلكتروني أو رقم الهاتف"
                  value={contact}
                  onChange={(e) => handleSmartIdentifierChange(e.target.value, setContact, 'contact')}
                  className={`${inputCls(errors.contact)} text-right`}
                />
                {renderFieldError(errors.contact)}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[12px] font-bold text-[#374151]">كلمة المرور</label>
                  <button
                    type="button"
                    onClick={() => { setAuthMode('recovery'); setRecoveryStep(1); clearErrors(); }}
                    className="text-[11px] font-medium text-[#374151] hover:text-[#171717] hover:underline"
                  >
                    نسيت كلمة المرور؟
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="أدخل كلمة المرور"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errors.password) setErrors((p) => ({ ...p, password: undefined }));
                    }}
                    className={inputCls(errors.password, true)}
                  />
                  <Lock size={15} className="text-[#6B7280] absolute right-3 top-3" />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute left-3 top-3 text-[#6B7280] hover:text-[#171717]"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                {renderFieldError(errors.password)}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-1 py-2.5 px-4 rounded-full bg-[#C8102E] hover:bg-[#A30B24] text-white text-[14px] font-black transition disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {loading ? <Loader2 size={17} className="animate-spin text-black" /> : <span>تسجيل الدخول</span>}
              </button>

              <div className="pt-1 flex items-center justify-center flex-wrap gap-2 text-[11.5px]">
                <button
                  type="button"
                  onClick={handleGoogleAuth}
                  className="inline-flex items-center gap-1.5 text-[#171717] hover:opacity-80 font-bold transition"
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
                    <span className="text-[#6B7280]">أو</span>
                    <button
                      type="button"
                      onClick={handlePasskeyLogin}
                      disabled={bioLoading}
                      className="inline-flex items-center gap-1 text-[#171717] hover:opacity-80 font-bold transition disabled:opacity-60"
                    >
                      {bioLoading ? (
                        <Loader2 size={15} className="animate-spin text-[#C8102E]" />
                      ) : (
                        <Fingerprint size={15} className="text-[#C8102E]" />
                      )}
                      <span>الدخول بالبصمة</span>
                    </button>
                  </>
                )}
              </div>

              <div className="pt-1 text-center text-[12px] text-[#6B7280]">
                <span>ليس لديك حساب؟ </span>
                <button
                  type="button"
                  onClick={() => { setAuthMode('register'); clearErrors(); }}
                  className="text-[#171717] font-bold hover:underline"
                >
                  إنشاء حساب
                </button>
              </div>
            </form>
          </>
        )}

        {/* تدفق استعادة كلمة المرور من 4 واجهات */}
        {authMode === 'recovery' && (
          <div className="text-right">
            {recoveryStep === 1 && (
              <form onSubmit={handleRecoveryStep1} noValidate className="space-y-3">
                <div className="text-center space-y-1 mb-3">
                  <h2 className="text-[16.5px] font-black text-[#171717]">إعادة تعيين كلمة المرور</h2>
                  <p className="text-[12px] text-[#374151]">أدخل رقم هاتفك أو بريدك الإلكتروني المسجل</p>
                </div>

                <div>
                  <label className="block text-[12px] font-bold text-[#374151] mb-1">البريد الإلكتروني أو رقم الهاتف</label>
                  <input
                    type="text"
                    dir="ltr"
                    inputMode={isPhoneEntry(recoveryInput) ? 'numeric' : 'text'}
                    maxLength={isPhoneEntry(recoveryInput) ? 9 : 254}
                    placeholder="رقم الهاتف أو البريد الإلكتروني"
                    value={recoveryInput}
                    onChange={(e) => handleSmartIdentifierChange(e.target.value, setRecoveryInput, 'recoveryInput')}
                    className={`${inputCls(errors.recoveryInput)} text-right`}
                  />
                  {renderFieldError(errors.recoveryInput)}
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-full bg-[#C8102E] hover:bg-[#A30B24] text-white text-[14px] font-black transition disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {loading ? <Loader2 size={16} className="animate-spin text-black" /> : <span>إرسال</span>}
                </button>

                <div className="flex items-center justify-between pt-1.5 text-[11.5px]">
                  <button
                    type="button"
                    onClick={() => { setAuthMode('viewRecoveryCode'); clearErrors(); }}
                    className="text-[#C8102E] hover:underline font-bold"
                  >
                    كود استرداد الحساب
                  </button>
                  <button
                    type="button"
                    onClick={() => { setAuthMode('login'); clearErrors(); }}
                    className="text-[#171717] hover:underline font-bold inline-flex items-center gap-1"
                  >
                    <ArrowRight size={13} />
                    <span>العودة للدخول</span>
                  </button>
                </div>
              </form>
            )}

            {recoveryStep === 2 && (
              <div className="space-y-3 text-center">
                <h2 className="text-[17px] font-black text-[#171717]">التحقق من هويتك</h2>

                {fetchedRecoveryCode ? (
                  <div className="space-y-2">
                    <p className="text-[11px] text-[#6B7280] font-bold">رمز التحقق / كود الاسترداد الخاص بك</p>
                    <div className="text-[15px] font-black tracking-widest text-[#C8102E] select-all" dir="ltr">
                      {fetchedRecoveryCode}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(fetchedRecoveryCode);
                        setCopiedCode(true);
                        setRecoveryCode(fetchedRecoveryCode);
                        setSuccessMsg('تم نسخ رمز التحقق بنجاح');
                        setTimeout(() => setCopiedCode(false), 2000);
                      }}
                      className="mx-auto px-3 py-1.5 rounded-lg bg-[#16181C] border border-[#E5E7EB] text-[11.5px] text-[#374151] hover:text-[#171717] inline-flex items-center gap-1.5 transition"
                    >
                      {copiedCode ? <Check size={13} className="text-[#81C995]" /> : <Copy size={13} />}
                      <span>{copiedCode ? 'تم نسخ الرمز' : 'نسخ رمز التحقق'}</span>
                    </button>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] space-y-2.5 text-right">
                    <div className="flex items-start gap-2 text-[11px] text-[#374151] leading-relaxed">
                      <ShieldAlert size={15} className="text-[#C8102E] shrink-0 mt-0.5" />
                      <span>
                        وفق سياسة الحماية، كود الاسترداد الثابت لا يُعرض دون تحقق آمن من هويتك. يمكنك كشفه عبر بصمة جهازك الموثق، أو إدخال الكود الذي حفظته مسبقًا في الخطوة التالية.
                      </span>
                    </div>

                    {bioSupported && (
                      <button
                        type="button"
                        onClick={handlePasskeyRevealInRecovery}
                        disabled={bioLoading}
                        className="w-full py-2 px-3 rounded-xl bg-[#16181C] border border-[#C8102E]/50 hover:border-[#C8102E] text-[#171717] text-[11.5px] font-bold flex items-center justify-center gap-1.5 transition disabled:opacity-60"
                      >
                        {bioLoading ? <Loader2 size={14} className="animate-spin text-[#C8102E]" /> : <Fingerprint size={15} className="text-[#C8102E]" />}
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
                      className="text-[11px] text-[#C8102E] font-bold hover:underline block"
                    >
                      أو التحقق بكلمة المرور لعرض كودي
                    </button>
                  </div>
                )}

                <div className="pt-1 space-y-0.5">
                  <p className="text-[12px] text-[#374151]">الوقت المتبقي لصلاحية الرمز</p>
                  <div className="text-[15px] font-black text-[#171717] tabular-nums" dir="ltr">
                    {formatCountdown(countdownSec)}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={countdownSec <= 0}
                  onClick={() => { clearErrors(); setRecoveryStep(3); }}
                  className="w-full py-2.5 px-4 rounded-full bg-[#C8102E] hover:bg-[#A30B24] text-white text-[14px] font-black transition disabled:opacity-50"
                >
                  استلمت رمز التحقق
                </button>

                <button
                  type="button"
                  onClick={() => { setRecoveryStep(1); clearErrors(); }}
                  className="text-[11.5px] text-[#6B7280] hover:text-[#171717] font-bold inline-flex items-center gap-1"
                >
                  <ArrowRight size={12} />
                  <span>تعديل رقم الهاتف</span>
                </button>
              </div>
            )}

            {recoveryStep === 3 && (
              <form onSubmit={handleRecoveryStep3} noValidate className="space-y-3.5 text-center">
                <div className="space-y-1">
                  <h2 className="text-[17px] font-black text-[#171717]">أدخل رمز التحقق</h2>
                  <p className="text-[11.5px] text-[#374151]">أدخل الرمز الذي نسخته للتأكد من هويتك.</p>
                </div>

                <div>
                  <input
                    type="text"
                    dir="ltr"
                    placeholder="YR - XXXX - XXXX - XXXX"
                    value={recoveryCode}
                    onChange={(e) => {
                      setRecoveryCode(e.target.value.toUpperCase());
                      if (errors.recoveryCode) setErrors((p) => ({ ...p, recoveryCode: undefined }));
                    }}
                    className={`w-full px-3 py-2.5 bg-transparent border-b-2 text-center text-[15px] font-black tracking-[0.2em] text-[#171717] placeholder-[#6B7280]/70 outline-none uppercase ${
                      errors.recoveryCode ? 'border-[#F28B82]' : 'border-[#E5E7EB] focus:border-white'
                    }`}
                  />
                  <div className="flex justify-center">{renderFieldError(errors.recoveryCode)}</div>
                </div>

                <div className="text-[11px] text-[#6B7280] tabular-nums" dir="ltr">
                  {formatCountdown(countdownSec)}
                </div>

                <button
                  type="submit"
                  disabled={countdownSec <= 0}
                  className="w-full py-2.5 px-4 rounded-full bg-[#C8102E] hover:bg-[#A30B24] text-white text-[14px] font-black transition disabled:opacity-50"
                >
                  تأكيد الرمز
                </button>

                <button
                  type="button"
                  onClick={() => { setRecoveryStep(2); clearErrors(); }}
                  className="text-[11.5px] text-[#6B7280] hover:text-[#171717] font-bold inline-flex items-center gap-1"
                >
                  <ArrowRight size={12} />
                  <span>رجوع</span>
                </button>
              </form>
            )}

            {recoveryStep === 4 && (
              <form onSubmit={handleRecoveryStep4} noValidate className="space-y-3 text-right">
                <div className="text-center space-y-1 mb-2">
                  <h2 className="text-[16.5px] font-black text-[#171717]">تعيين كلمة مرور جديدة</h2>
                  <p className="text-[11.5px] text-[#374151]">أنشئ كلمة مرور جديدة لحماية حسابك.</p>
                </div>

                <div>
                  <label className="block text-[12px] font-bold text-[#374151] mb-1">كلمة المرور الجديدة</label>
                  <div className="relative">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      placeholder="أدخل كلمة المرور الجديدة"
                      value={newPassword}
                      onChange={(e) => {
                        setNewPassword(e.target.value);
                        if (errors.newPassword) setErrors((p) => ({ ...p, newPassword: undefined }));
                      }}
                      className={inputCls(errors.newPassword, true)}
                    />
                    <Lock size={15} className="text-[#6B7280] absolute right-3 top-3" />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((v) => !v)}
                      className="absolute left-3 top-3 text-[#6B7280] hover:text-[#171717]"
                      tabIndex={-1}
                    >
                      {showNewPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                  {renderFieldError(errors.newPassword)}
                </div>

                <div>
                  <label className="block text-[12px] font-bold text-[#374151] mb-1">تأكيد كلمة المرور</label>
                  <div className="relative">
                    <input
                      type={showConfirmNewPassword ? 'text' : 'password'}
                      placeholder="أعد إدخال كلمة المرور الجديدة"
                      value={confirmNewPassword}
                      onChange={(e) => {
                        setConfirmNewPassword(e.target.value);
                        if (errors.confirmNewPassword) setErrors((p) => ({ ...p, confirmNewPassword: undefined }));
                      }}
                      className={inputCls(errors.confirmNewPassword, true)}
                    />
                    <Lock size={15} className="text-[#6B7280] absolute right-3 top-3" />
                    <button
                      type="button"
                      onClick={() => setShowConfirmNewPassword((v) => !v)}
                      className="absolute left-3 top-3 text-[#6B7280] hover:text-[#171717]"
                      tabIndex={-1}
                    >
                      {showConfirmNewPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                  {renderFieldError(errors.confirmNewPassword)}
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-full bg-[#C8102E] hover:bg-[#A30B24] text-white text-[14px] font-black transition disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {loading ? <Loader2 size={16} className="animate-spin text-black" /> : <span>حفظ كلمة المرور الجديدة</span>}
                </button>

                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => { setRecoveryStep(3); clearErrors(); }}
                    className="text-[11.5px] text-[#6B7280] hover:text-[#171717] font-bold inline-flex items-center gap-1"
                  >
                    <ArrowRight size={12} />
                    <span>تعديل رمز التحقق</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* شاشة عرض كود استرداد الحساب */}
        {authMode === 'viewRecoveryCode' && (
          <div className="space-y-3 text-right">
            <h2 className="text-center text-[16px] font-black text-[#171717]">كود استرداد الحساب</h2>
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-[11px] leading-relaxed flex items-start gap-2">
              <ShieldAlert size={14} className="text-[#C8102E] shrink-0 mt-0.5" />
              <span>
                كود الاسترداد ثابت وخاص بحسابك لاستعادة كلمة المرور. لا يُعرض إلا بعد التحقق من هويتك.
              </span>
            </div>

            {!fetchedRecoveryCode ? (
              <form onSubmit={handleViewOwnRecoveryCode} noValidate className="space-y-2.5">
                {!hasActiveSession && (
                  <div>
                    <label className="block text-[11.5px] font-bold text-[#171717] mb-1">رقم الهاتف أو البريد الإلكتروني</label>
                    <input
                      type="text"
                      dir="ltr"
                      inputMode={isPhoneEntry(viewId) ? 'numeric' : 'text'}
                      maxLength={isPhoneEntry(viewId) ? 9 : 254}
                      placeholder="رقم الهاتف أو البريد الإلكتروني"
                      value={viewId}
                      onChange={(e) => handleSmartIdentifierChange(e.target.value, setViewId, 'viewId')}
                      className={`${inputCls(errors.viewId)} text-right`}
                    />
                    {renderFieldError(errors.viewId)}
                  </div>
                )}
                <div>
                  <label className="block text-[11.5px] font-bold text-[#171717] mb-1">كلمة المرور الحالية</label>
                  <input
                    type="password"
                    placeholder="أدخل كلمة المرور للتحقق"
                    value={viewPassword}
                    onChange={(e) => {
                      setViewPassword(e.target.value);
                      if (errors.viewPassword) setErrors((p) => ({ ...p, viewPassword: undefined }));
                    }}
                    className={inputCls(errors.viewPassword)}
                  />
                  {renderFieldError(errors.viewPassword)}
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-full bg-[#C8102E] hover:bg-[#A30B24] text-white text-[13.5px] font-black flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {loading ? <Loader2 size={15} className="animate-spin" /> : 'تحقق وإظهار الكود'}
                </button>
              </form>
            ) : (
              <div className="space-y-2.5">
                <div className="p-3 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-center space-y-1">
                  <p className="text-[11px] text-[#6B7280] font-bold">كود استرداد حسابك الثابت</p>
                  <div className="text-base font-black tracking-widest text-[#C8102E] select-all" dir="ltr">
                    {fetchedRecoveryCode}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(fetchedRecoveryCode);
                    setCopiedCode(true);
                    setSuccessMsg('تم نسخ رمز الاسترداد بنجاح');
                    setTimeout(() => setCopiedCode(false), 2000);
                  }}
                  className="w-full py-2.5 rounded-full bg-[#C8102E] text-white font-black text-xs flex items-center justify-center gap-1.5 hover:bg-[#A30B24] transition"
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
                  className="w-full py-2.5 rounded-full bg-[#C8102E] text-white font-black text-xs hover:opacity-90 transition"
                >
                  الانتقال إلى إعادة تعيين كلمة المرور
                </button>
              </div>
            )}

            <div className="flex items-center justify-between pt-1 text-[11.5px]">
              <button
                type="button"
                onClick={() => { setAuthMode('recovery'); setRecoveryStep(1); clearErrors(); }}
                className="text-[#C8102E] font-bold hover:underline"
              >
                إعادة تعيين كلمة المرور بالكود
              </button>
              <button
                type="button"
                onClick={() => { setAuthMode('login'); clearErrors(); }}
                className="text-[#171717] font-bold inline-flex items-center gap-1"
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
