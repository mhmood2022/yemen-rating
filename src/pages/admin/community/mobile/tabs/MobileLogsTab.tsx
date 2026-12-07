import React, { useEffect, useState } from 'react';
import { ScrollText } from 'lucide-react';
import { EmptyState } from '../../shared/EmptyState';
import { timeAgo } from '../../shared/types';
import { supabase } from '../../../../../lib/supabase';

export const MobileLogsTab: React.FC = () => {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase
      .from('admin_moderation_logs')
      .select('id, action_type, reason, target_name, actor_name, created_at')
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data }) => {
        setLogs(data || []);
        setLoading(false);
      });
  }, []);

  if (loading) return <div className="py-8 text-center text-xs text-zinc-400">جارٍ تحميل السجل من قاعدة البيانات...</div>;

  return (
    <div className="space-y-3">
      {logs.length === 0 ? (
        <EmptyState icon={ScrollText} title="لا توجد إجراءات" description="ستظهر هنا الإجراءات الإدارية المسجلة في القاعدة" />
      ) : (
        logs.map((log) => (
          <div key={log.id} className="rounded-2xl p-4 space-y-2 bg-black border border-[#2A2B30]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full text-[#FFC500] bg-[#FFC500]/10 border border-[#FFC500]/30">{log.action_type}</span>
              <span className="text-[11px] text-[#9CA3AF]">{timeAgo(log.created_at)}</span>
            </div>
            <p className="text-sm text-white">{log.target_name ? `${log.target_name} — ` : ''}{log.reason || 'إجراء إداري'}</p>
            <p className="text-[11px] text-[#9CA3AF]">بواسطة: {log.actor_name || 'مشرف'}</p>
          </div>
        ))
      )}
    </div>
  );
};
