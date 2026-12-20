import React from 'react';
import dayjs from 'dayjs';
import { RevenueChart } from '../RevenueChart';
import { money } from './money';
import type { Bucket } from './metrics';

interface Props {
  buckets: Bucket[];
  previous: number[];
  summary: any | null;
  holdingDeposit?: number;
  /** Sổ giao dịch bị cắt: chỉ có từ ngày này */
  ledgerFrom: string | null;
}

export const RevenuePanel: React.FC<Props> = ({ buckets, previous, summary, holdingDeposit, ledgerFrom }) => {
  const fin = summary?.financialSummary;
  return (
    <div className="flex flex-col flex-1">
      <RevenueChart buckets={buckets} previous={previous} />
      {ledgerFrom && <p className="mt-2 text-[13px] text-amber-800">Biểu đồ chỉ gồm giao dịch từ {dayjs(ledgerFrom).format('DD/MM/YYYY')}. Doanh thu ở thẻ trên vẫn đủ cả kỳ.</p>}
      <dl className="mt-3 pt-2.5 border-t border-[#edf2f9] grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-2 text-[13px] tabular-nums">
        {[
          ['Phần cơ sở', money(fin?.companyRevenue)],
          ['Phần chủ xe', money(fin?.partnerShare)],
          ['Cọc đang giữ', money(holdingDeposit)],
        ].map(([k, v]) => (
          <div key={k} className="flex sm:block justify-between gap-4"><dt className="text-slate-600">{k}</dt><dd className="font-semibold text-slate-900 whitespace-nowrap">{v}</dd></div>
        ))}
      </dl>
    </div>
  );
};
