import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { notificationsApi } from '@/api';
import { toast } from '@/ui/feedback';
import { useAuth } from './auth';

/**
 * Cơ sở duyệt gì thì màn hình khách tự đổi theo, không phải tải lại.
 * Vài giây hỏi máy chủ một thông báo mới nhất; có thông báo mới thì tải lại dữ liệu đang hiện.
 * Ứng dụng ở nền thì ngừng hỏi, mở lại là hỏi ngay.
 */
export function useCustomerSync() {
  const { user, isCustomer, refresh } = useAuth();
  const client = useQueryClient();
  const latest = useQuery({
    queryKey: ['latest-notification', user?.id], enabled: isCustomer, staleTime: 0, refetchInterval: 4_000,
    queryFn: async () => (await notificationsApi.list(1)).data[0] ?? null,
  }).data;
  const seen = useRef<{ user?: number; id: number } | null>(null);
  useEffect(() => {
    if (latest === undefined) return;
    const last = seen.current;
    const id = latest?.id ?? 0;
    seen.current = { user: user?.id, id };
    if (!latest || !last || last.user !== user?.id || id <= last.id) return;
    toast(latest.title);
    void client.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'latest-notification' });
  }, [latest, user?.id, client]);

  // Duyệt giấy phép không kèm thông báo, nên khi còn chờ duyệt thì hỏi lại hồ sơ khách
  const waiting = isCustomer && user?.drivingLicenseStatus !== 'Verified';
  useQuery({
    queryKey: ['licence-watch', user?.id], enabled: waiting, staleTime: 0, refetchInterval: 8_000,
    queryFn: async () => { await refresh(); return true; },
  });
}
