import dayjs from 'dayjs';
import type { LedgerRow } from '../../../api';
import type { Rental } from '../../../types';
import type { Slot } from './period';

export interface Bucket { key: string; label: string; name: string; company: number; partner: number; orders: number }

/** Cùng định nghĩa với /reports/summary: cọc nhận và cọc hoàn không phải doanh thu */
const REVENUE_TYPES = ['RentalPayment', 'ExtraFeePayment', 'DamageCompensation', 'DepositDeduction'];
const inSlot = (slots: Slot[], time: string) => {
  const at = dayjs(time);
  return slots.findIndex((s) => !at.isBefore(s.start) && at.isBefore(s.end));
};
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

/** Doanh thu từng cột; `orders` là số đơn có thu tiền trong cột */
export const revenueBuckets = (slots: Slot[], ledger: LedgerRow[], rentals: Rental[]): Bucket[] => {
  const shareOf = new Map(rentals.map((r) => [r.id, r.isPartnerVehicle ? r.partnerShareAmount ?? 0 : 0]));
  const paid = slots.map(() => new Set<number>());
  const buckets = slots.map(({ key, label, name }): Bucket => ({ key, label, name, company: 0, partner: 0, orders: 0 }));
  for (const row of ledger) {
    if (!REVENUE_TYPES.includes(row.type)) continue;
    const i = inSlot(slots, row.transactionTime);
    if (i < 0) continue;
    const partner = row.type === 'RentalPayment' ? shareOf.get(row.rentalId) ?? 0 : 0;
    buckets[i].partner += partner;
    buckets[i].company += row.amount - partner;
    paid[i].add(row.rentalId);
  }
  return buckets.map((b, i) => ({ ...b, orders: paid[i].size }));
};

/** Doanh thu chia cho số đơn khác nhau có thu tiền trong cả kỳ */
export const paidOrders = (slots: Slot[], ledger: LedgerRow[]) =>
  new Set(ledger.filter((row) => REVENUE_TYPES.includes(row.type) && inSlot(slots, row.transactionTime) >= 0).map((row) => row.rentalId)).size;

export const newOrders = (slots: Slot[], rentals: Rental[]): number[] => {
  const counts = slots.map(() => 0);
  for (const r of rentals) { const i = inSlot(slots, r.createdAt); if (i >= 0) counts[i]++; }
  return counts;
};

/**
 * Tỷ lệ khai thác: số giờ xe ở với khách trên tổng số giờ của cả đội xe, chỉ tính tới hiện tại.
 * Hai đơn chồng giờ trên một xe vẫn chỉ tính một lần.
 */
export const utilisation = (slots: Slot[], rentals: Rental[], fleetSize: number): { rates: number[]; total: number } => {
  const now = dayjs().valueOf();
  const stays = rentals.filter((r) => r.status === 'InProgress' || r.status === 'Completed').map((r) => {
    const returned = r.handovers?.find((h) => h.type === 'Return')?.handoverTime;
    return {
      car: r.vehicleId,
      from: dayjs(r.handovers?.find((h) => h.type === 'Delivery')?.handoverTime ?? r.startDate).valueOf(),
      to: returned ? dayjs(returned).valueOf() : r.status === 'InProgress' ? now : dayjs(r.endDate).valueOf(),
    };
  }).sort((a, b) => a.from - b.from);
  const spans = slots.map((s) => {
    const start = s.start.valueOf();
    const end = Math.min(s.end.valueOf(), now);
    const until = new Map<number, number>();
    let used = 0;
    for (const stay of stays) {
      const from = Math.max(stay.from, start, until.get(stay.car) ?? 0);
      const to = Math.min(stay.to, end);
      if (to > from) { used += to - from; until.set(stay.car, to); }
    }
    return { used, whole: Math.max(0, end - start) * fleetSize };
  });
  const rate = (used: number, whole: number) => (whole > 0 ? (used / whole) * 100 : 0);
  return { rates: spans.map((s) => rate(s.used, s.whole)), total: rate(sum(spans.map((s) => s.used)), sum(spans.map((s) => s.whole))) };
};
