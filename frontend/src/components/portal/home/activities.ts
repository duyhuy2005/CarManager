import dayjs from 'dayjs';
import { CalendarPlus, Car, CheckCircle2, CornerDownLeft, FileSignature, Handshake, Wallet } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { LedgerRow } from '../../../api';
import type { Rental } from '../../../types';
import { money } from './money';
import type { Registration } from './useHomeData';

export interface Activity { key: string; at: string; icon: LucideIcon; title: string; detail: string; rental?: Rental }

const PAYMENT: Record<string, string> = {
  RentalPayment: 'Thu tiền thuê', DepositPayment: 'Nhận tiền cọc', DepositRefund: 'Hoàn tiền cọc', DepositDeduction: 'Đối trừ tiền cọc',
  ExtraFeePayment: 'Thu phụ phí', DamageCompensation: 'Thu bồi thường',
};

/** Ghép các mốc thời gian đã lưu trên đơn, sổ giao dịch và hồ sơ đối tác; không có mốc thì không có dòng */
export const buildActivities = (rentals: Rental[], ledger: LedgerRow[], registrations: Registration[], limit: number): Activity[] => {
  const rentalById = new Map(rentals.map((r) => [r.id, r]));
  const rows: (Omit<Activity, 'at'> & { at?: string })[] = [
    ...rentals.flatMap((rental) => {
      const detail = `${rental.customerName || 'Khách hàng'} · ${rental.bookingCode}`;
      return [
        { key: `new-${rental.id}`, at: rental.createdAt, icon: CalendarPlus, title: 'Khách đặt xe', detail, rental },
        { key: `ok-${rental.id}`, at: rental.confirmedAt, icon: CheckCircle2, title: 'Đơn được duyệt', detail, rental },
        { key: `sign-${rental.id}`, at: rental.contract?.signedAt ?? rental.contract?.customerSignedAt, icon: FileSignature, title: 'Ký hợp đồng thuê', detail, rental },
        ...(rental.handovers ?? []).map((h) => ({
          key: `hand-${h.id}`, at: h.handoverTime, icon: h.type === 'Return' ? CornerDownLeft : Car, title: h.type === 'Return' ? 'Nhận lại xe' : 'Giao xe cho khách', detail, rental,
        })),
      ];
    }),
    ...ledger.map((t) => ({ key: `pay-${t.id}`, at: t.transactionTime, icon: Wallet, title: `${PAYMENT[t.type] ?? 'Giao dịch'} ${money(t.amount)}`, detail: `${t.customerName} · ${t.bookingCode}`, rental: rentalById.get(t.rentalId) })),
    ...registrations.map((r) => ({ key: `reg-${r.id}`, at: r.createdAt, icon: Handshake, title: 'Đối tác đăng ký xe', detail: [r.fullName, r.carTitle].filter(Boolean).join(' · ') })),
  ];
  const now = dayjs();
  return rows
    .filter((r): r is Activity => !!r.at && !dayjs(r.at).isAfter(now))
    .sort((a, b) => dayjs(b.at).valueOf() - dayjs(a.at).valueOf())
    .slice(0, limit);
};
