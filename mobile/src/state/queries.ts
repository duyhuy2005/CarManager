import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { ApiError, authApi, customersApi, errorText, notificationsApi, rentalsApi, settingsApi, shiftsApi, vehiclesApi } from '@/api';
import { now } from '@/lib/format';
import { DEFAULT_POLICY } from '@/lib/pricing';
import { toast } from '@/ui/feedback';
import { useAuth } from './auth';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      networkMode: 'always',
      // Lỗi máy chủ trả lời rõ ràng (403, 404...) thì hỏi lại cũng vậy
      retry: (count, error) => count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
    mutations: { networkMode: 'always' },
  },
});

export const useVehicles = (range?: { startDate: string; endDate: string }) =>
  useQuery({ queryKey: ['vehicles', range ?? null], queryFn: () => vehiclesApi.list(range), placeholderData: (previous) => previous });
export const useVehicle = (id: number) => useQuery({ queryKey: ['vehicle', id], queryFn: () => vehiclesApi.detail(id) });
export const useVehicleReviews = (id: number) => useQuery({ queryKey: ['reviews', id], queryFn: () => vehiclesApi.reviews(id) });
/** Lịch bận 90 ngày tới, đúng thời hạn được đặt trước */
export const useBlocked = (id: number) => useQuery({
  queryKey: ['blocked', id],
  queryFn: () => vehiclesApi.blocked(id, now().startOf('day').toISOString(), now().add(119, 'day').toISOString()),
});

export function usePolicy({ live = false } = {}) {
  const query = useQuery({ queryKey: ['policy'], queryFn: settingsApi.policy, staleTime: live ? 0 : 10 * 60_000, refetchInterval: live ? 15_000 : false });
  return { policy: query.data ?? DEFAULT_POLICY, loaded: !!query.data, query };
}

export const useRentals = (enabled = true) => useQuery({ queryKey: ['rentals'], queryFn: rentalsApi.list, enabled, refetchInterval: 20_000 });
export const useRental = (id: number) => useQuery({ queryKey: ['rental', id], queryFn: () => rentalsApi.detail(id), refetchInterval: 5_000 });
export const useContract = (id: number) => useQuery({ queryKey: ['contract', id], queryFn: () => rentalsApi.contract(id) });
export const useRentalFees = (id: number) => useQuery({ queryKey: ['fees', id], queryFn: () => rentalsApi.fees(id) });
export const useFollowUps = (id: number) => useQuery({ queryKey: ['follow-ups', id], queryFn: () => rentalsApi.followUps(id) });

export function useNotifications() {
  const { user } = useAuth();
  return useQuery({ queryKey: ['notifications'], queryFn: () => notificationsApi.list(), enabled: !!user, refetchInterval: 60_000 });
}

export const useMaintenance = () => useQuery({ queryKey: ['maintenance'], queryFn: vehiclesApi.maintenance, refetchInterval: 120_000 });
export const useCustomers = () => useQuery({ queryKey: ['customers'], queryFn: customersApi.list });
export const useShiftPreview = () => useQuery({ queryKey: ['shifts', 'preview'], queryFn: shiftsApi.preview, refetchInterval: 60_000 });
export const useShifts = () => useQuery({ queryKey: ['shifts', 'list'], queryFn: shiftsApi.list });

/** Xe yêu thích của khách; đổi trên màn hình ngay, máy chủ từ chối thì trả lại như cũ */
export function useFavorites() {
  const { isCustomer } = useAuth();
  const client = useQueryClient();
  const key = ['favorites'];
  const query = useQuery({ queryKey: key, queryFn: authApi.favorites, enabled: isCustomer });
  const ids = query.data ?? [];
  const toggle = useMutation({
    mutationFn: ({ id, on }: { id: number; on: boolean }) => (on ? authApi.addFavorite(id) : authApi.removeFavorite(id)),
    onMutate: async ({ id, on }) => {
      await client.cancelQueries({ queryKey: key });
      const before = client.getQueryData<number[]>(key);
      client.setQueryData<number[]>(key, (list = []) => (on ? [...list, id] : list.filter((x) => x !== id)));
      return { before };
    },
    onError: (e, _input, context) => { client.setQueryData(key, context?.before); toast(errorText(e)); },
    onSettled: () => client.invalidateQueries({ queryKey: key }),
  });
  return { ids, query, has: (id: number) => ids.includes(id), toggle: (id: number) => toggle.mutate({ id, on: !ids.includes(id) }) };
}

/**
 * Chạy một việc ghi dữ liệu: khoá nút khi đang gửi, giữ câu lỗi để hiện tại chỗ, xong thì tải lại dữ liệu liên quan.
 * Trả về true khi thành công.
 */
export function useAction() {
  const client = useQueryClient();
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (work: () => Promise<unknown>, done?: string): Promise<boolean> => {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      await work();
      if (done) toast(done);
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    } finally {
      running.current = false;
      setBusy(false);
      // Cả khi lỗi: máy chủ từ chối thường vì đơn đã đổi trạng thái ở nơi khác
      void client.invalidateQueries();
    }
  };
  return { busy, error, setError, run };
}
