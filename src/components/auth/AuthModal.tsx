'use client';

import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import {
  X,
  User,
  Mail,
  Phone,
  Lock,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Eye,
  EyeOff,
  KeyRound,
  ArrowRight,
  Fingerprint,
  Copy,
  Check,
  ShieldAlert,
} from 'lucide-react';
import { isStrictValidEmail, normalizeYemeniPhone } from '../../utils/validation';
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
  const [authMode, setAuthMode] = useState<'register' | 'login' | 'recovery' | 'forgotEmail' | 'viewRecoveryCode'>(defaultMode);
  const [viewId, setViewId] = useState('');
  const [viewPassword, setViewPassword] = useState('');
  const [fetchedRecoveryCode, setFetchedRecoveryCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [hasActiveSession, setHasActiveSession] = useState(false);
  const [method, setMethod] = useState<'phone' | 'email'>('phone');

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [bioLoading, setBioLoading] = useState(false);
  const [bioSupported, setBioSupported] = useState(false);

  const [fieldError, setFieldError] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setFetchedRecoveryCode(null);
      setViewPassword('');
      setCopiedCode(false);
      return;
    }
    checkBiometricSupport().then((res) => setBioSupported(res.supported)).catch(() => setBioSupported(false));
    supabase.auth.getSession().then(({ data }) => {
      setHasActiveSession(Boolean(data?.session?.access_token));
    }).catch(() => setHasActiveSession(false));
  }, [isOpen]);

  if (!isOpen) return null;

  const clearErrors = () => {
    setFieldError(null);
    setErrorMsg(null);
    setSuccessMsg(null);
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

  // إنشاء حساب جديد (هاتف يمني 9 أرقام أو بريد إلكتروني صحيح)
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();

    if (fullName.trim().length < 2) {
      setFieldError('يرجى إدخال الاسم الكامل');
      return;
    }

    let normalizedPhone: string | null = null;
    if (method === 'phone') {
      normalizedPhone = normalizeYemeniPhone(phone);
      if (!normalizedPhone) {
        setFieldError('رقم الهاتف غير صحيح');
        return;
      }
    } else {
      if (!isStrictValidEmail(email)) {
        setFieldError('البريد الإلكتروني غير صحيح');
        return;
      }
    }

    if (password.length < 6) {
      setFieldError('كلمة المرور يجب أن تكون 6 أحرف على الأقل');
      return;
    }

    setLoading(true);
    try {
      const res = await registerWithApi({
        method,
        fullName: fullName.trim(),
        phone: normalizedPhone || undefined,
        email: method === 'email' ? email.trim().toLowerCase() : undefined,
        password,
      });

      if (res?.session) {
        await completeSession(res.session);
      } else {
        setSuccessMsg('تم إنشاء حسابك بنجاح! يمكنك تسجيل الدخول الآن.');
        setAuthMode('login');
      }
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (method === 'email' && msg.includes('غير متاحة')) {
        // بيئة محلية بدون خادم API: نستخدم التسجيل المباشر بالبريد بعد التحقق الصارم فقط
        const { data, error } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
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

  // تسجيل الدخول (بالهاتف أو البريد مع الحفاظ على الحسابات الحالية)
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();

    const rawId = method === 'phone' ? phone.trim() : email.trim();
    if (!rawId || !password) {
      setFieldError('يرجى إدخال بيانات الدخول وكلمة المرور');
      return;
    }

    if (method === 'phone') {
      const norm = normalizeYemeniPhone(rawId);
      if (!norm) {
        setFieldError('رقم الهاتف غير صحيح');
        return;
      }
    } else if (!rawId.includes('@')) {
      setFieldError('يرجى إدخال بريد إلكتروني صحيح');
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
        identifier: method === 'phone' ? (normalizeYemeniPhone(rawId) || rawId) : rawId,
        password,
      });
      // بوابة الإدارة المزدوجة (mhmood@yr): التحقق عبر الخادم ثم النقل لنافذة دخول الإدارة
      if (res?.adminGate || (method === 'email' && rawId.toLowerCase() === 'mhmood@yr')) {
        setEmail('');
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
        } else if (rawId.toLowerCase() === 'mhmood@yr') {
          await supabase.auth.signOut();
          setEmail('');
          setPassword('');
          onClose();
          navigate('/admin');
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

  // عرض كود استرداد الحساب للمالك بعد التحقق الآمن من الهوية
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
          setFieldError('يرجى إدخال رقم هاتف يمني صحيح أو بريد إلكتروني');
          setLoading(false);
          return;
        }
        const loginRes = await loginWithApi({
          method: normPhone ? 'phone' : 'email',
          identifier: normPhone || raw,
          password: viewPassword,
        });
        accessTokenOverride = loginRes?.session?.access_token;
        if (normPhone) setPhone(normPhone);
      }
      const res = await fetchOwnRecoveryCode(viewPassword, accessTokenOverride);
      setFetchedRecoveryCode(res.recoveryCode);
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذر التحقق من الهوية');
    } finally {
      setLoading(false);
    }
  };

  // استرداد الحساب برقم الهاتف + كود الاسترداد الثابت
  const handleRecoveryReset = async (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();

    const norm = normalizeYemeniPhone(phone);
    if (!norm) {
      setFieldError('رقم الهاتف غير صحيح');
      return;
    }
    if (!recoveryCode.trim()) {
      setFieldError('يرجى إدخال كود الاسترداد الثابت');
      return;
    }
    if (newPassword.length < 6) {
      setFieldError('كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل');
      return;
    }

    setLoading(true);
    try {
      const res = await resetPasswordWithRecoveryCode({
        phone: norm,
        recoveryCode: recoveryCode.trim(),
        newPassword,
      });
      setSuccessMsg(res.message || 'تم تعيين كلمة المرور الجديدة بنجاح.');
      setRecoveryCode('');
      setNewPassword('');
      setTimeout(() => {
        setAuthMode('login');
        setMethod('phone');
      }, 1400);
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذر التحقق من البيانات المدخلة');
    } finally {
      setLoading(false);
    }
  };

  // استعادة عبر البريد الإلكتروني (للحسابات المرتبطة ببريد إلكتروني)
  const handleEmailReset = async (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();
    if (!email.trim() || !email.includes('@')) {
      setFieldError('يرجى إدخال البريد الإلكتروني أولاً');
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin + '/reset-password',
    });
    if (error) {
      setErrorMsg('تعذر إرسال رابط الاستعادة، تأكد من صحة البريد.');
    } else {
      setSuccessMsg('إذا كان البريد مسجلاً لدينا، فسيتم إرسال رابط إعادة التعيين إليه.');
    }
    setLoading(false);
  };

  // تسجيل الدخول السريع بالبصمة / Passkey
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
      className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 font-['Tahoma',sans-serif]"
      dir="rtl"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[420px] max-h-[90vh] overflow-y-auto bg-black border border-[#2F3336] rounded-[28px] p-5 sm:p-6 shadow-[0_10px_50px_rgba(0,0,0,0.85)] text-white"
      >
        <button
          onClick={onClose}
          type="button"
          className="absolute top-4 left-4 text-zinc-400 hover:text-white transition-colors z-20 p-1"
          aria-label="إغلاق"
        >
          <X size={20} />
        </button>

        <div className="flex justify-center pt-1 mb-2">
          <img src="/pwa-192x192.png" alt="يمن ريتنج" className="w-16 h-16 object-contain rounded-2xl" />
        </div>

        <div className="flex items-center gap-3 my-3">
          <div className="h-[1px] bg-zinc-800 flex-1" />
          <h2 className="text-sm font-black text-white whitespace-nowrap">
            {authMode === 'recovery'
              ? 'استرداد الحساب بالكود الثابت'
              : authMode === 'viewRecoveryCode'
                ? 'كود استرداد الحساب'
                : authMode === 'forgotEmail'
                  ? 'استعادة كلمة المرور عبر البريد'
                  : 'مرحباً بك في منصة يمن ريتنج'}
          </h2>
          <div className="h-[1px] bg-zinc-800 flex-1" />
        </div>

        {(authMode === 'login' || authMode === 'register') && (
          <>
            <div className="grid grid-cols-2 gap-2 mb-3">
              <button
                type="button"
                onClick={() => { setAuthMode('login'); clearErrors(); }}
                className={`py-2.5 px-3 rounded-xl text-xs font-extrabold transition ${
                  authMode === 'login'
                    ? 'bg-white text-black'
                    : 'bg-[#111] border border-[#2F3336] text-[#E7E9EA] hover:bg-[#1a1a1a]'
                }`}
              >
                تسجيل الدخول
              </button>
              <button
                type="button"
                onClick={() => { setAuthMode('register'); clearErrors(); }}
                className={`py-2.5 px-3 rounded-xl text-xs font-extrabold transition ${
                  authMode === 'register'
                    ? 'bg-white text-black'
                    : 'bg-[#111] border border-[#2F3336] text-[#E7E9EA] hover:bg-[#1a1a1a]'
                }`}
              >
                حساب جديد
              </button>
            </div>

            {/* اختيار وسيلة الدخول: رقم الهاتف أو البريد الإلكتروني */}
            <div className="grid grid-cols-2 gap-2 mb-3 p-1 rounded-xl bg-[#111] border border-[#2F3336]">
              <button
                type="button"
                onClick={() => { setMethod('phone'); clearErrors(); }}
                className={`py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                  method === 'phone' ? 'bg-[#FFC500] text-black font-black' : 'text-[#71767B] hover:text-white'
                }`}
              >
                <Phone size={13} />
                <span>رقم الهاتف</span>
              </button>
              <button
                type="button"
                onClick={() => { setMethod('email'); clearErrors(); }}
                className={`py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                  method === 'email' ? 'bg-[#FFC500] text-black font-black' : 'text-[#71767B] hover:text-white'
                }`}
              >
                <Mail size={13} />
                <span>البريد الإلكتروني</span>
              </button>
            </div>
          </>
        )}

        {(errorMsg || fieldError) && (
          <div className="mb-3 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2 font-bold">
            <AlertCircle size={15} className="shrink-0 text-rose-400" />
            <span className="leading-snug">{fieldError || errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="mb-3 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2 font-bold">
            <CheckCircle2 size={15} className="shrink-0 text-emerald-400" />
            <span className="leading-snug">{successMsg}</span>
          </div>
        )}

        {(authMode === 'login' || authMode === 'register') && (
          <form onSubmit={authMode === 'register' ? handleRegister : handleLogin} className="space-y-3 text-right">
            {authMode === 'register' && (
              <div>
                <label className="block text-xs font-bold text-white mb-1.5">الاسم الكامل</label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="الاسم الظاهر في الحساب"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-[#111] border border-[#2F3336] focus:border-white text-xs text-white placeholder-[#71767B] outline-none"
                  />
                  <User size={15} className="text-zinc-500 absolute right-3.5 top-3" />
                </div>
              </div>
            )}

            {method === 'phone' ? (
              <div>
                <label className="block text-xs font-bold text-white mb-1.5">رقم الهاتف</label>
                <div className="relative">
                  <input
                    type="tel"
                    inputMode="numeric"
                    dir="ltr"
                    placeholder="7XXXXXXXX"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-[#111] border border-[#2F3336] focus:border-white text-xs text-white placeholder-[#71767B] outline-none text-right"
                  />
                  <Phone size={15} className="text-zinc-500 absolute right-3.5 top-3" />
                </div>
                {authMode === 'register' && (
                  <div className="mt-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-[11px] leading-relaxed flex items-start gap-2">
                    <ShieldAlert size={15} className="text-[#FFC500] shrink-0 mt-0.5" />
                    <span>
                      تنبيه: تأكد من صحة رقم الهاتف وأنه ملكك. سيتم التحقق من الرقم، وإذا ثبت أنه غير صحيح أو لا يخصك فقد يتم إيقاف الحساب وإزالة الحساب المخالف وفق إجراءات التحقق. قد تفقد إمكانية الوصول إلى حسابك وبياناته.
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <div>
                <label className="block text-xs font-bold text-white mb-1.5">البريد الإلكتروني</label>
                <div className="relative">
                  <input
                    type="text"
                    dir="ltr"
                    placeholder="example@domain.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-[#111] border border-[#2F3336] focus:border-white text-xs text-white placeholder-[#71767B] outline-none text-right"
                  />
                  <Mail size={15} className="text-zinc-500 absolute right-3.5 top-3" />
                </div>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-white">كلمة المرور</label>
                {authMode === 'login' && (
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => { setAuthMode('viewRecoveryCode'); clearErrors(); }}
                      className="text-[11px] font-bold text-zinc-300 hover:text-white underline-offset-2 hover:underline"
                    >
                      كود استرداد الحساب
                    </button>
                    <button
                      type="button"
                      onClick={() => { setAuthMode('recovery'); clearErrors(); }}
                      className="text-[11px] font-bold text-[#FFC500] hover:underline"
                    >
                      نسيت كلمة المرور؟
                    </button>
                  </div>
                )}
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-10 py-2.5 pr-10 rounded-xl bg-[#111] border border-[#2F3336] focus:border-white text-xs text-white placeholder-[#71767B] outline-none"
                />
                <Lock size={15} className="text-zinc-500 absolute right-3.5 top-3" />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute left-3.5 top-3 text-zinc-500 hover:text-white"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 rounded-2xl bg-[#FFC500] hover:opacity-95 text-black text-sm font-black transition disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {loading ? (
                <Loader2 size={18} className="animate-spin text-black" />
              ) : (
                <span>{authMode === 'register' ? 'إنشاء حساب جديد' : 'تسجيل الدخول'}</span>
              )}
            </button>

            {authMode === 'login' && bioSupported && (
              <button
                type="button"
                onClick={handlePasskeyLogin}
                disabled={bioLoading}
                className="w-full py-2.5 px-4 rounded-2xl bg-[#111] border border-[#2F3336] hover:border-white text-white text-xs font-bold flex items-center justify-center gap-2 transition disabled:opacity-60"
              >
                {bioLoading ? <Loader2 size={15} className="animate-spin" /> : <Fingerprint size={16} className="text-[#FFC500]" />}
                <span>الدخول السريع بالبصمة (Passkey)</span>
              </button>
            )}

            <div className="flex items-center gap-3 my-2">
              <div className="h-[1px] bg-zinc-800 flex-1" />
              <span className="text-[11px] text-[#71767B]">أو</span>
              <div className="h-[1px] bg-zinc-800 flex-1" />
            </div>

            <button
              type="button"
              onClick={handleGoogleAuth}
              className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl bg-[#111] hover:bg-white/5 border border-[#2F3336] text-white text-xs font-bold transition"
            >
              <span>المتابعة عبر حساب Google</span>
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
              </svg>
            </button>
          </form>
        )}

        {authMode === 'recovery' && (
          <form onSubmit={handleRecoveryReset} className="space-y-3 text-right">
            <p className="text-xs text-[#71767B] leading-relaxed">
              أدخل رقم الهاتف المسجل وكود استرداد الحساب الثابت لتعيين كلمة مرور جديدة دون الحاجة لرسائل SMS:
            </p>
            <div>
              <label className="block text-xs font-bold text-white mb-1">رقم الهاتف</label>
              <input
                type="tel"
                inputMode="numeric"
                dir="ltr"
                placeholder="7XXXXXXXX"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#111] border border-[#2F3336] focus:border-white text-xs text-white outline-none text-right"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-white mb-1">كود استرداد الحساب الثابت</label>
              <div className="relative">
                <input
                  type="text"
                  dir="ltr"
                  placeholder="YR-XXXX-XXXX-XXXX"
                  value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value)}
                  className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-[#111] border border-[#2F3336] focus:border-white text-xs text-white outline-none text-right uppercase"
                />
                <KeyRound size={15} className="text-zinc-500 absolute right-3.5 top-3" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-white mb-1">كلمة المرور الجديدة</label>
              <input
                type="password"
                placeholder="6 أحرف فأكثر"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#111] border border-[#2F3336] focus:border-white text-xs text-white outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-2xl bg-[#FFC500] text-black text-sm font-black flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {loading ? <Loader2 size={16} className="animate-spin" /> : 'إعادة تعيين كلمة المرور'}
            </button>

            <div className="flex items-center justify-between flex-wrap gap-2 pt-1 text-xs">
              <button
                type="button"
                onClick={() => { setAuthMode('viewRecoveryCode'); clearErrors(); }}
                className="text-[#FFC500] hover:underline font-bold"
              >
                كود استرداد الحساب
              </button>
              <button
                type="button"
                onClick={() => { setAuthMode('forgotEmail'); clearErrors(); }}
                className="text-[#71767B] hover:text-white font-bold"
              >
                استعادة عبر البريد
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

        {authMode === 'viewRecoveryCode' && (
          <div className="space-y-3 text-right">
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs leading-relaxed flex items-start gap-2">
              <ShieldAlert size={16} className="text-[#FFC500] shrink-0 mt-0.5" />
              <span>
                كود الاسترداد ثابت وخاص بحسابك لاستعادة كلمة المرور. لا يُعرض إلا بعد التحقق من هويتك ولا يغني نسخه عن التحقق الخادمي.
              </span>
            </div>

            {!fetchedRecoveryCode ? (
              <form onSubmit={handleViewOwnRecoveryCode} className="space-y-3">
                {!hasActiveSession && (
                  <div>
                    <label className="block text-xs font-bold text-white mb-1">رقم الهاتف أو البريد الإلكتروني</label>
                    <input
                      type="text"
                      dir="ltr"
                      placeholder="7XXXXXXXX أو example@domain.com"
                      value={viewId}
                      onChange={(e) => setViewId(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#111] border border-[#2F3336] focus:border-white text-xs text-white outline-none text-right"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-bold text-white mb-1">كلمة المرور الحالية</label>
                  <input
                    type="password"
                    placeholder="أدخل كلمة المرور للتحقق"
                    value={viewPassword}
                    onChange={(e) => setViewPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#111] border border-[#2F3336] focus:border-white text-xs text-white outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-2xl bg-[#FFC500] text-black text-sm font-black flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {loading ? <Loader2 size={16} className="animate-spin" /> : 'تحقق وإظهار الكود'}
                </button>
              </form>
            ) : (
              <div className="space-y-3">
                <div className="p-4 rounded-xl bg-[#111] border border-[#2F3336] text-center space-y-2">
                  <p className="text-[11px] text-[#71767B] font-bold">كود استرداد حسابك الثابت</p>
                  <div className="text-lg font-black tracking-widest text-[#FFC500] select-all" dir="ltr">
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
                  className="w-full py-2.5 rounded-xl bg-white text-black font-black text-xs flex items-center justify-center gap-2 hover:bg-zinc-200 transition"
                >
                  {copiedCode ? <Check size={15} className="text-emerald-600" /> : <Copy size={15} />}
                  <span>{copiedCode ? 'تم نسخ الكود' : 'نسخ كود الاسترداد'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRecoveryCode(fetchedRecoveryCode);
                    setAuthMode('recovery');
                    clearErrors();
                  }}
                  className="w-full py-2.5 rounded-xl bg-[#FFC500] text-black font-black text-xs hover:opacity-90 transition"
                >
                  الانتقال إلى إعادة تعيين كلمة المرور
                </button>
              </div>
            )}

            <div className="flex items-center justify-between pt-1 text-xs">
              <button
                type="button"
                onClick={() => { setAuthMode('recovery'); clearErrors(); }}
                className="text-[#FFC500] font-bold hover:underline"
              >
                إعادة تعيين كلمة المرور بالكود
              </button>
              <button
                type="button"
                onClick={() => { setAuthMode('login'); clearErrors(); }}
                className="text-white font-bold inline-flex items-center gap-1"
              >
                <ArrowRight size={13} />
                <span>العودة للدخول</span>
              </button>
            </div>
          </div>
        )}

        {authMode === 'forgotEmail' && (
          <form onSubmit={handleEmailReset} className="space-y-3 text-right">
            <label className="block text-xs font-bold text-white">البريد الإلكتروني</label>
            <input
              type="text"
              dir="ltr"
              placeholder="example@domain.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#111] border border-[#2F3336] focus:border-white text-xs text-white outline-none text-right"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-2xl bg-[#FFC500] text-black text-sm font-black flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {loading ? <Loader2 size={16} className="animate-spin" /> : 'إرسال رابط الاستعادة'}
            </button>
            <div className="flex items-center justify-between pt-1 text-xs">
              <button
                type="button"
                onClick={() => { setAuthMode('recovery'); clearErrors(); }}
                className="text-[#FFC500] font-bold hover:underline"
              >
                استرداد برقم الهاتف والكود
              </button>
              <button
                type="button"
                onClick={() => { setAuthMode('login'); clearErrors(); }}
                className="text-white font-bold inline-flex items-center gap-1"
              >
                <ArrowRight size={13} />
                <span>العودة</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
