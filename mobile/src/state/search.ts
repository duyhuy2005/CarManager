import { useSyncExternalStore } from 'react';
import { DELIVERY_AREAS } from '@/lib/pricing';
import { defaultRange, rangeProblem, type Range } from '@/ui';

/** Giờ thuê và nơi nhận xe khách đang chọn: trang chủ, trang tìm xe và trang đặt xe dùng chung */
interface TripSearch { range: Range; area: string | null }
let state: TripSearch = { range: defaultRange(), area: null };
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const read = () => {
  // Ứng dụng mở qua đêm thì giờ đã chọn có thể trôi qua
  if (rangeProblem(state.range)) state = { ...state, range: defaultRange() };
  return state;
};
const set = (next: Partial<TripSearch>) => { state = { ...state, ...next }; listeners.forEach((l) => l()); };

export const setRange = (range: Range) => set({ range });
export const setArea = (area: string | null) => set({ area });
export const useTripSearch = () => useSyncExternalStore(subscribe, read, read);
/** null là nhận tại cơ sở */
export const areaText = (name: string | null) => { const a = DELIVERY_AREAS.find((x) => x.name === name); return a ? `${a.name} (${a.km} km)` : 'Nhận tại cơ sở'; };
