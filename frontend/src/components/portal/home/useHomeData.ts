import { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import { partnerRegistrationsApi, reportsApi } from '../../../api';
import type { LedgerRow } from '../../../api';
import { previousRange } from './period';
import type { HomePeriod } from './period';

/** null: đang tải; 'error': gọi hỏng và chưa có số nào để hiện */
export type Loadable<T> = T | null | 'error';
export interface Registration { id: number; fullName: string; carTitle?: string; createdAt: string }

const LEDGER_LIMIT = 1000;

/** Dữ liệu chỉ trang chủ cần; `version` đổi mỗi lần cổng quản trị tải lại */
/** withMoney: false với nhân viên, không gọi các số tiền chỉ Admin được xem */
export const useHomeData = (period: HomePeriod, todayKey: string, version: number, withMoney: boolean) => {
  const [previous, setPrevious] = useState<{ period: HomePeriod; value: number | 'error' } | null>(null);
  const [ledger, setLedger] = useState<Loadable<LedgerRow[]>>(null);
  const [registrations, setRegistrations] = useState<Loadable<Registration[]>>(null);

  useEffect(() => {
    let live = true;
    if (!withMoney) return undefined;
    reportsApi.getSummary(previousRange(period, dayjs(todayKey)))
      .then((r) => { if (live) setPrevious({ period, value: r.financialSummary.totalActualRevenue }); })
      .catch(() => { if (live) setPrevious({ period, value: 'error' }); });
    return () => { live = false; };
  }, [period, todayKey, version, withMoney]);

  useEffect(() => {
    let live = true;
    // Lần tự làm mới bị lỗi thì giữ số cũ; chỉ báo lỗi khi chưa từng có số
    if (withMoney) reportsApi.getTransactions().then((r) => { if (live) setLedger(r.data); }).catch(() => { if (live) setLedger((old) => old ?? 'error'); });
    partnerRegistrationsApi.getAll().then((r) => { if (live) setRegistrations(r.data); }).catch(() => { if (live) setRegistrations((old) => old ?? 'error'); });
    return () => { live = false; };
  }, [version, withMoney]);

  return {
    previousRevenue: previous?.period === period ? previous.value : null,
    ledger: withMoney ? ledger : [],
    /** Sổ chỉ trả các giao dịch mới nhất; giao dịch cũ hơn mốc này không có trong biểu đồ */
    ledgerFrom: withMoney && Array.isArray(ledger) && ledger.length >= LEDGER_LIMIT ? ledger[ledger.length - 1].transactionTime : null,
    registrations,
  };
};
