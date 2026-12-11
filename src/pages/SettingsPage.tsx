import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Settings,
  User as UserIcon,
  Building2,
  Shield,
  Lock,
  Bell,
  Fingerprint,
  AlertCircle,
  Trash2,
  Plus,
  Loader2,
  Eye,
  EyeOff,
  UserX,
  CheckCircle2,
  Check,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  ActiveIdentityProfile,
  loadActiveIdentityProfile,
  setSavedIdentityScope,
} from '../services/identityService';
import {
  checkBiometricSupport,
  listMyPasskeys,
  registerPasskeyOnDevice,
  revokePasskeyDevice,
} from '../services/authRecoveryService';
import { RecoveryCodeModal } from '../components/account/RecoveryCodeModal';
import { yrToast } from '../components/ui/Toast';

const WhiteCheckbox: React.FC<{ checked: boolean; onChange: (v: boolean) => void }> = ({ checked, onChange }) => (
  <button
    type="button"
    role="checkbox"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className={`w-[18px] h-[18px] rounded-[5px] flex items-center justify-center transition cursor-pointer shrink-0 ${
      checked ? 'bg-white text-black' : 'bg-[#1B2026] border border-white/15 text-transparent'
    }`}
  >
    <Check size={12} strokeWidth={3} />
  </button>
);

export const SettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const [userId, setUserId] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [identity, setIdentity] = useState<ActiveIdentityProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const [privacy, setPrivacy] = useState<{
    show_online: boolean;
    allow_dm: boolean;
    dm_policy: 'everyone' | 'following' | 'none';
    biz_allow_dm: boolean;
  }>({ show_online: true, allow_dm: true, dm_policy: 'everyone', biz_allow_dm: true });

  const [notifPrefs, setNotifPrefs] = useState({
    replies: true,
    likes: true,
    follows: true,
    support: true,
    subscriptions: true,
  });
  const [blockedUsers, setBlockedUsers] = useState<
    Array<{ id: string; full_name: string; username: string; avatar_url?: string }>
  >([]);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [changingPass, setChangingPass] = useState(false);

  const [recoveryModalOpen, setRecoveryModalOpen] = useState(false);

  const [bioSupport, setBioSupport] = useState<{ supported: boolean; reason?: string }>({ supported: false });
  const [passkeys, setPasskeys] = useState<
    Array<{ id: string; credential_id: string; device_label: string; backed_up: boolean; created_at: string; last_used_at: string | null }>
  >([]);
  const [passkeysLoading, setPasskeysLoading] = useState(false);
  const [deviceLabel, setDeviceLabel] = useState('هاتفي الشخصي');
  const [registeringBio, setRegisteringBio] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<{ id: string; credential_id: string; device_label: string } | null>(null);
  const [revokePass, setRevokePass] = useState('');
  const [revoking, setRevoking] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) {
      setLoading(false);
      navigate('/account');
      return;
    }

    const uid = session.user.id;
    setUserId(uid);
    setAuthEmail(session.user.email || '');

    const [activeId, profRes, blocksRes, bio] = await Promise.all([
      loadActiveIdentityProfile(uid),
      supabase.from('profiles').select('privacy_settings, notification_settings').eq('id', uid).maybeSingle(),
      supabase.from('user_blocks').select('blocked_id').eq('blocker_id', uid),
      checkBiometricSupport(),
    ]);

    setIdentity(activeId);
    setBioSupport(bio);

    const pData: any = profRes.data || {};
    if (pData.privacy_settings && typeof pData.privacy_settings === 'object') {
      const allowDm = pData.privacy_settings.allow_dm !== false;
      const dmPolicy =
        pData.privacy_settings.dm_policy === 'none' || !allowDm
          ? 'none'
          : pData.privacy_settings.dm_policy === 'following'
          ? 'following'
          : 'everyone';
      setPrivacy({
        show_online: pData.privacy_settings.show_online !== false,
        allow_dm: dmPolicy !== 'none',
        dm_policy: dmPolicy,
        biz_allow_dm: pData.privacy_settings.biz_allow_dm !== false,
      });
    }
    if (pData.notification_settings && typeof pData.notification_settings === 'object') {
      setNotifPrefs({
        replies: pData.notification_settings.replies !== false,
        likes: pData.notification_settings.likes !== false,
        follows: pData.notification_settings.follows !== false,
        support: pData.notification_settings.support !== false,
        subscriptions: pData.notification_settings.subscriptions !== false,
      });
    }

    const blockedIds = (blocksRes.data || []).map((b: any) => b.blocked_id).filter(Boolean);
    if (blockedIds.length > 0) {
      const { data: bProfs } = await supabase
        .from('profiles')
        .select('id, full_name, username, avatar_url')
        .in('id', blockedIds);
      setBlockedUsers((bProfs || []) as any[]);
    } else {
      setBlockedUsers([]);
    }

    setPasskeysLoading(true);
    try {
      const res = await listMyPasskeys();
      setPasskeys(res.devices || []);
    } catch {
      const { data: rows } = await supabase
        .from('user_passkeys')
        .select('id, credential_id, device_label, backed_up, created_at, last_used_at')
        .eq('user_id', uid);
      setPasskeys((rows || []) as any[]);
    } finally {
      setPasskeysLoading(false);
    }

    setLoading(false);
  }, [navigate]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const savePrivacy = async (next: typeof privacy) => {
    setPrivacy(next);
    const { error } = await supabase.from('profiles').update({ privacy_settings: next }).eq('id', userId);
    if (error) yrToast.error('تعذر حفظ إعدادات الخصوصية');
    else yrToast.success('تم تحديث الخصوصية');
  };

  const saveNotifPrefs = async (next: typeof notifPrefs) => {
    setNotifPrefs(next);
    const { error } = await supabase.from('profiles').update({ notification_settings: next }).eq('id', userId);
    if (error) yrToast.error('تعذر حفظ إعدادات الإشعارات');
    else yrToast.success('تم تحديث تفضيلات الإشعارات');
  };

  const handleUnblock = async (blockedId: string) => {
    const { error } = await supabase.from('user_blocks').delete().eq('blocker_id', userId).eq('blocked_id', blockedId);
    if (error) {
      yrToast.error('تعذر إلغاء الحظر');
      return;
    }
    setBlockedUsers((prev) => prev.filter((u) => u.id !== blockedId));
    yrToast.success('تم إلغاء الحظر بنجاح');
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword || !newPassword || !confirmPassword) {
      yrToast.error('يرجى تعبئة جميع حقول كلمة المرور');
      return;
    }
    if (newPassword.length < 6) {
      yrToast.error('كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل');
      return;
    }
    if (newPassword !== confirmPassword) {
      yrToast.error('كلمتا المرور غير متطابقتين');
      return;
    }
    if (!authEmail) {
      yrToast.error('لا يوجد بريد معرف في الجلسة لتحديث كلمة المرور');
      return;
    }

    setChangingPass(true);
    try {
      const { error: verErr } = await supabase.auth.signInWithPassword({ email: authEmail, password: currentPassword });
      if (verErr) {
        yrToast.error('كلمة المرور الحالية غير صحيحة');
        return;
      }
      const { error: updErr } = await supabase.auth.updateUser({ password: newPassword });
      if (updErr) {
        yrToast.error('تعذر تحديث كلمة المرور، تأكد من صلاحية الجلسة');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      yrToast.success('تم تحديث كلمة المرور بنجاح');
    } finally {
      setChangingPass(false);
    }
  };

  const handleRegisterPasskey = async () => {
    setRegisteringBio(true);
    try {
      const res = await registerPasskeyOnDevice(deviceLabel || 'جهاز موثق');
      if (res?.passkey) {
        setPasskeys((prev) => [res.passkey, ...prev]);
        yrToast.success('تم ربط البصمة / مفتاح المرور بهذا الجهاز بنجاح');
      }
    } catch (err: any) {
      yrToast.error(/[\u0600-\u06FF]/.test(err?.message || '') ? err.message : 'تعذر تسجيل البصمة على هذا الجهاز');
    } finally {
      setRegisteringBio(false);
    }
  };

  const handleRevokeDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await revokePasskeyDevice(revokeTarget.id, revokeTarget.credential_id, revokePass);
      setPasskeys((prev) => prev.filter((p) => p.id !== revokeTarget.id));
      setRevokeTarget(null);
      setRevokePass('');
      yrToast.success('تم إلغاء الجهاز بنجاح');
    } catch (err: any) {
      yrToast.error(/[\u0600-\u06FF]/.test(err?.message || '') ? err.message : 'تعذر إلغاء الجهاز');
    } finally {
      setRevoking(false);
    }
  };

  return (
    <div className="min-h-screen bg-black text-white pb-24" dir="rtl">
      <header className="sticky top-0 z-20 bg-black/95 backdrop-blur-md border-b border-white/[0.08] px-4 h-14 flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="رجوع"
            className="w-9 h-9 rounded-full bg-[#1B2026] hover:bg-[#272D35] text-white flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <ArrowRight size={19} />
          </button>
          <h1 className="text-[15px] font-black text-white truncate">الإعدادات والخصوصية</h1>
        </div>
        <Settings size={18} className="text-white shrink-0" />
      </header>

      <main className="max-w-xl mx-auto px-4 divide-y divide-white/[0.08]">
        {loading ? (
          <div className="py-16 text-center text-xs text-[#71767B]">جاري تحميل الإعدادات...</div>
        ) : (
          <>
            {/* 1. الحساب والهوية النشطة */}
            <section className="py-5 space-y-3.5">
              <h2 className="text-sm font-black text-white flex items-center gap-2">
                {identity?.scope === 'business' ? (
                  <Building2 size={16} className="text-white" />
                ) : (
                  <UserIcon size={16} className="text-white" />
                )}
                <span>الحساب والهوية النشطة</span>
              </h2>
              <div className="flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-bold text-white">{identity?.name}</div>
                  <div className="text-[#71767B] mt-0.5">
                    الهوية الحالية: {identity?.scope === 'business' ? 'النشاط التجاري' : 'الحساب الشخصي'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      identity?.scope === 'business' && identity.businessId
                        ? `/business-page/${identity.businessId}`
                        : '/account'
                    )
                  }
                  className="px-3.5 py-1.5 rounded-full bg-[#1B2026] hover:bg-[#272D35] text-xs font-bold text-white transition cursor-pointer"
                >
                  تعديل الملف
                </button>
              </div>
              {identity?.hasBusinessPage && (
                <div className="pt-2 flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#71767B]">تبديل الهوية الافتراضية في المجتمع:</span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => { setSavedIdentityScope('personal'); loadAll(); }}
                      className={`px-3.5 py-1 rounded-full font-bold transition cursor-pointer ${
                        identity.scope === 'personal' ? 'bg-white text-black' : 'bg-[#1B2026] text-white/75'
                      }`}
                    >
                      شخصي
                    </button>
                    <button
                      type="button"
                      onClick={() => { setSavedIdentityScope('business'); loadAll(); }}
                      className={`px-3.5 py-1 rounded-full font-bold transition cursor-pointer ${
                        identity.scope === 'business' ? 'bg-white text-black' : 'bg-[#1B2026] text-white/75'
                      }`}
                    >
                      تجاري
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* 2. الأمان وتسجيل الدخول */}
            <section className="py-5 space-y-4">
              <h2 className="text-sm font-black text-white flex items-center gap-2">
                <Lock size={16} className="text-white" />
                <span>الأمان وتسجيل الدخول</span>
              </h2>

              <button
                type="button"
                onClick={() => setRecoveryModalOpen(true)}
                className="w-full py-2.5 px-3 rounded-xl bg-[#1B2026] hover:bg-[#242A32] flex items-center justify-between text-right transition cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-black/50 flex items-center justify-center shrink-0">
                    <AlertCircle size={16} className="text-white" />
                  </div>
                  <div>
                    <div className="text-xs font-black text-white">كود استرداد الحساب</div>
                    <div className="text-[11px] text-[#71767B]">عرض الكود الثابت لاستعادة حسابك عند نسيان كلمة المرور</div>
                  </div>
                </div>
                <span className="text-xs font-bold text-white shrink-0">عرض</span>
              </button>

              <form onSubmit={handleChangePassword} className="space-y-2.5 pt-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">تغيير كلمة المرور</span>
                  <button
                    type="button"
                    onClick={() => setShowPasswords((v) => !v)}
                    className="text-[11px] text-[#71767B] hover:text-white inline-flex items-center gap-1 cursor-pointer"
                  >
                    {showPasswords ? <EyeOff size={13} /> : <Eye size={13} />}
                    <span>{showPasswords ? 'إخفاء' : 'إظهار'}</span>
                  </button>
                </div>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="كلمة المرور الحالية"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#1B2026] border border-transparent focus:border-white/30 text-xs text-white placeholder-[#71767B] outline-none"
                />
                <input
                  type={showPasswords ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="كلمة المرور الجديدة (6 أحرف فأكثر)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#1B2026] border border-transparent focus:border-white/30 text-xs text-white placeholder-[#71767B] outline-none"
                />
                <input
                  type={showPasswords ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="تأكيد كلمة المرور الجديدة"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#1B2026] border border-transparent focus:border-white/30 text-xs text-white placeholder-[#71767B] outline-none"
                />
                <button
                  type="submit"
                  disabled={changingPass}
                  className="w-full py-2.5 rounded-full bg-white text-black font-black text-xs hover:bg-zinc-200 disabled:opacity-60 flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  {changingPass ? <Loader2 size={14} className="animate-spin" /> : 'حفظ كلمة المرور الجديدة'}
                </button>
              </form>

              <div className="space-y-3 pt-3 border-t border-white/[0.06]">
                <div className="flex items-center gap-2">
                  <Fingerprint size={16} className="text-white" />
                  <span className="text-xs font-black text-white">الدخول بالبصمة ومفاتيح المرور (Passkeys)</span>
                </div>
                <p className="text-[11px] text-[#71767B] leading-relaxed">
                  البصمة وسيلة دخول سريعة لهذا الجهاز فقط. تظل بياناتك محفوظة على الخادم، ويمكنك دائماً الدخول بكلمة المرور أو استرداد حسابك عند تغيير الهاتف أو فرمتته.
                </p>

                {!bioSupport.supported ? (
                  <div className="p-3 rounded-xl bg-[#1B2026] text-[11px] text-zinc-300">
                    {bioSupport.reason || 'المتصفح أو الجهاز الحالي لا يدعم المصادقة البيومترية.'}
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={deviceLabel}
                      onChange={(e) => setDeviceLabel(e.target.value)}
                      placeholder="اسم الجهاز (مثال: Galaxy Note 9)"
                      className="flex-1 px-3.5 py-2 rounded-xl bg-[#1B2026] border border-transparent focus:border-white/30 text-xs text-white placeholder-[#71767B] outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleRegisterPasskey}
                      disabled={registeringBio}
                      className="px-4 py-2 rounded-full bg-white hover:bg-zinc-200 text-black font-black text-xs flex items-center gap-1.5 shrink-0 disabled:opacity-60 transition cursor-pointer"
                    >
                      {registeringBio ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                      <span>تفعيل البصمة</span>
                    </button>
                  </div>
                )}

                {passkeysLoading ? (
                  <p className="text-[11px] text-[#71767B]">جاري فحص الأجهزة المسجلة...</p>
                ) : (
                  passkeys.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold text-[#71767B]">الأجهزة المسجلة ({passkeys.length}):</div>
                      {passkeys.map((pk) => (
                        <div key={pk.id} className="p-3 rounded-xl bg-[#1B2026] flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <div className="font-bold text-white truncate flex items-center gap-1.5">
                              <CheckCircle2 size={13} className="text-white shrink-0" />
                              <span>{pk.device_label}</span>
                            </div>
                            <div className="text-[10px] text-[#71767B] mt-0.5">
                              أُضيف: {new Date(pk.created_at).toLocaleDateString('ar-YE')}
                              {pk.backed_up ? ' • متزامن' : ' • محلي بالجهاز'}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => { setRevokeTarget(pk); setRevokePass(''); }}
                            className="p-2 rounded-lg text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                            title="إلغاء الجهاز"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )
                )}
              </div>
            </section>

            {/* 3. الخصوصية والحظر والمراسلة الخاصة */}
            <section className="py-5 space-y-3.5">
              <h2 className="text-sm font-black text-white flex items-center gap-2">
                <Shield size={16} className="text-white" />
                <span>الخصوصية والحظر</span>
              </h2>

              <div
                onClick={() => savePrivacy({ ...privacy, show_online: !privacy.show_online })}
                className="flex items-center justify-between gap-3 py-1 cursor-pointer text-xs"
              >
                <span className="text-zinc-200 font-bold">إظهار حالة النشاط والاتصال</span>
                <WhiteCheckbox
                  checked={privacy.show_online}
                  onChange={(v) => savePrivacy({ ...privacy, show_online: v })}
                />
              </div>

              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="text-zinc-200 font-bold block">الرسائل الخاصة للحساب الشخصي</span>
                    <span className="text-[11px] text-[#71767B]">تفعيل أو إلغاء استقبال الرسائل الخاصة على حسابك الشخصي</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const nextAllow = !privacy.allow_dm;
                      savePrivacy({
                        ...privacy,
                        allow_dm: nextAllow,
                        dm_policy: nextAllow ? (privacy.dm_policy === 'none' ? 'everyone' : privacy.dm_policy) : 'none',
                      });
                    }}
                    className={`px-3.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer shrink-0 ${
                      privacy.allow_dm ? 'bg-white text-black' : 'bg-[#1B2026] text-zinc-300'
                    }`}
                  >
                    {privacy.allow_dm ? 'مفعّل' : 'ملغى'}
                  </button>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-[#71767B] block">من يستطيع مراسلة حسابك الشخصي؟</span>
                  <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                    {[
                      { id: 'everyone', label: 'الجميع' },
                      { id: 'following', label: 'المتابَعون فقط' },
                      { id: 'none', label: 'لا أحد (إلغاء)' },
                    ].map((opt) => {
                      const active = privacy.dm_policy === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            savePrivacy({
                              ...privacy,
                              dm_policy: opt.id as 'everyone' | 'following' | 'none',
                              allow_dm: opt.id !== 'none',
                            })
                          }
                          className={`py-1.5 px-2 rounded-xl font-bold transition cursor-pointer ${
                            active ? 'bg-white text-black' : 'bg-[#1B2026] text-zinc-300 hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {identity?.hasBusinessPage && (
                  <div className="pt-3 mt-1 border-t border-white/[0.06] flex items-center justify-between gap-3 text-xs">
                    <div>
                      <span className="text-zinc-200 font-bold block">
                        الرسائل الخاصة للمنشأة ({identity.businessPage?.name || 'صفحتك التجارية'})
                      </span>
                      <span className="text-[11px] text-[#71767B]">تفعيل أو إلغاء استقبال رسائل العملاء على صفحة منشأتك بشكل مستقل</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => savePrivacy({ ...privacy, biz_allow_dm: !privacy.biz_allow_dm })}
                      className={`px-3.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer shrink-0 ${
                        privacy.biz_allow_dm ? 'bg-white text-black' : 'bg-[#1B2026] text-zinc-300'
                      }`}
                    >
                      {privacy.biz_allow_dm ? 'مفعّل' : 'ملغى'}
                    </button>
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-white/[0.06] space-y-2">
                <div className="text-xs font-bold text-white flex items-center gap-1.5">
                  <UserX size={14} className="text-white" />
                  <span>الحسابات المحظورة ({blockedUsers.length})</span>
                </div>
                {blockedUsers.length === 0 ? (
                  <p className="text-[11px] text-[#71767B]">لا توجد حسابات محظورة.</p>
                ) : (
                  <div className="space-y-1.5">
                    {blockedUsers.map((u) => (
                      <div key={u.id} className="p-2.5 rounded-xl bg-[#1B2026] flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">{u.full_name}</div>
                          <div className="text-[10px] text-[#71767B]" dir="ltr">@{u.username}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleUnblock(u.id)}
                          className="px-3 py-1 rounded-full bg-white text-black text-[11px] font-bold cursor-pointer"
                        >
                          إلغاء الحظر
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* 4. إعدادات الإشعارات */}
            <section className="py-5 space-y-3">
              <h2 className="text-sm font-black text-white flex items-center gap-2">
                <Bell size={16} className="text-white" />
                <span>إعدادات الإشعارات</span>
              </h2>
              {[
                { key: 'replies', label: 'إشعارات الردود والتعليقات' },
                { key: 'likes', label: 'إشعارات الإعجابات وإعادة النشر' },
                { key: 'follows', label: 'إشعارات المتابعين الجدد' },
                { key: 'support', label: 'إشعارات ردود الدعم الفني' },
                { key: 'subscriptions', label: 'إشعارات الاشتراكات والتوثيق' },
              ].map((item) => (
                <div
                  key={item.key}
                  onClick={() => saveNotifPrefs({ ...notifPrefs, [item.key]: !(notifPrefs as any)[item.key] })}
                  className="flex items-center justify-between gap-3 py-1 cursor-pointer text-xs"
                >
                  <span className="text-zinc-200 font-bold">{item.label}</span>
                  <WhiteCheckbox
                    checked={Boolean((notifPrefs as any)[item.key])}
                    onChange={(v) => saveNotifPrefs({ ...notifPrefs, [item.key]: v })}
                  />
                </div>
              ))}
            </section>
          </>
        )}
      </main>

      <RecoveryCodeModal isOpen={recoveryModalOpen} onClose={() => setRecoveryModalOpen(false)} />

      {revokeTarget && (
        <div className="fixed inset-0 z-[220] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4" dir="rtl" onClick={() => setRevokeTarget(null)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm bg-black border border-white/15 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-black text-white">إلغاء جهاز: {revokeTarget.device_label}</h3>
            <p className="text-xs text-[#71767B]">أدخل كلمة المرور الحالية لتأكيد إلغاء مفتاح المرور لهذا الجهاز:</p>
            <form onSubmit={handleRevokeDevice} className="space-y-3">
              <input
                type="password"
                value={revokePass}
                onChange={(e) => setRevokePass(e.target.value)}
                placeholder="كلمة المرور الحالية"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#1B2026] border border-transparent focus:border-white/30 text-xs text-white placeholder-[#71767B] outline-none"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={revoking}
                  className="flex-1 py-2 rounded-full bg-rose-600 text-white font-black text-xs disabled:opacity-60 cursor-pointer"
                >
                  {revoking ? 'جاري الإلغاء...' : 'تأكيد الإلغاء'}
                </button>
                <button
                  type="button"
                  onClick={() => setRevokeTarget(null)}
                  className="flex-1 py-2 rounded-full bg-[#1B2026] text-white font-bold text-xs cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
