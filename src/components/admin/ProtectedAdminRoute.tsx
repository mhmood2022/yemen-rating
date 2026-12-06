import React, { useEffect, useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { getAccess, type AccessInfo } from '../../lib/access';
import { AdminLogin } from '../../pages/admin/auth/AdminLogin';

interface ProtectedAdminRouteProps {
  requiredPermission?: string;
}

export const ProtectedAdminRoute: React.FC<ProtectedAdminRouteProps> = ({ requiredPermission }) => {
  const [checking, setChecking] = useState(true);
  const [access, setAccess] = useState<AccessInfo | null>(null);

  useEffect(() => {
    let alive = true;

    const verify = async () => {
      const a = await getAccess();
      if (!alive) return;
      setAccess(a);

      if (!(a.active && a.isStaff)) {
        try {
          localStorage.removeItem('yr_admin_session');
        } catch {}
      }
      setChecking(false);
    };

    verify();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(() => {
      setTimeout(verify, 0);
    });

    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, []);

  if (checking) {
    return (
      <div className="min-h-screen bg-[#000000] flex items-center justify-center text-white font-['Cairo']">
        جارٍ التحقق من الصلاحيات...
      </div>
    );
  }

  if (!access?.active || !access.isStaff) {
    return <AdminLogin access={access} />;
  }

  if (requiredPermission && !access.can(requiredPermission)) {
    return (
      <div dir="rtl" className="min-h-[60vh] flex items-center justify-center p-6 font-['Cairo',sans-serif]">
        <div className="max-w-md w-full bg-[#0B0F17] border border-[#2F3336] rounded-2xl p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 flex items-center justify-center mx-auto">
            <ShieldAlert size={24} />
          </div>
          <h2 className="text-base font-black text-white">غير مصرح لك بالوصول لهذا القسم</h2>
          <p className="text-xs text-gray-400 leading-relaxed">
            دورك الحالي (<span className="text-[#FFC500] font-bold">{access.role}</span>) لا يمتلك الصلاحية المطلوبة ({requiredPermission}) لعرض هذه الصفحة.
          </p>
          <Link
            to="/admin"
            className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-[#FFC500] text-black text-xs font-black hover:bg-[#FFC500]/90 transition"
          >
            العودة للوحة التحكم الرئيسية
          </Link>
        </div>
      </div>
    );
  }

  return <Outlet />;
};
