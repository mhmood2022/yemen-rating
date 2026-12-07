import React, { useEffect, useState } from 'react';
import { Building2, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { supabase } from '../../../../lib/supabase';

export const BusinessVerificationTab: React.FC = () => {
  const [claims, setClaims] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const { data } = await supabase
      .from('business_claims')
      .select('id, status, claimant_name, claimant_phone, created_at, businesses(name, city)')
      .order('created_at', { ascending: false })
      .limit(30);
    setClaims(data || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  if (loading) return <div className="py-8 text-center text-xs text-zinc-400">جارٍ تحميل طلبات توثيق المنشآت...</div>;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs text-zinc-400">إجمالي الطلبات الحديثة: {claims.length}</span>
        <div className="flex items-center gap-2">
          <button onClick={load} className="px-3 py-1.5 rounded-lg bg-[#111] border border-[#2A2B30] text-xs text-white flex items-center gap-1 cursor-pointer">
            <RefreshCw size={12} /> تحديث
          </button>
          <Link to="/admin/operations?type=claim" className="px-3 py-1.5 rounded-lg bg-[#FFC500] text-black text-xs font-black">
            مراجعة في مركز العمليات
          </Link>
        </div>
      </div>
      {claims.length === 0 ? (
        <div className="py-8 text-center text-xs text-zinc-500">لا توجد طلبات توثيق منشآت حالياً.</div>
      ) : (
        <div className="space-y-2">
          {claims.map((c) => (
            <div key={c.id} className="p-3 rounded-xl bg-[#0B0F17] border border-[#2A2B30] flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <Building2 size={16} className="text-[#FFC500] shrink-0" />
                <div className="min-w-0">
                  <div className="font-bold text-white truncate">{c.businesses?.name || 'منشأة تجارية'}</div>
                  <div className="text-[11px] text-zinc-400">{c.claimant_name || 'مقدم طلب'} • {c.claimant_phone || '—'}</div>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-md bg-zinc-900 border border-zinc-700 text-[10px] font-bold text-zinc-200">{c.status}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
