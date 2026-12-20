import React, { useState } from 'react';
import type { Bucket } from './home/metrics';

// Cặp màu đã kiểm tra phân biệt được với người mù màu, tương phản trên 3:1 với nền trắng
export const COMPANY = '#155ce6';
export const PARTNER = '#0f9f8a';

const full = (n: number) => `${n.toLocaleString('vi-VN')} đ`;
const compact = (n: number) => `${(n / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr`;
const niceMax = (n: number) => {
  if (n <= 0) return 0;
  const unit = 10 ** Math.floor(Math.log10(n));
  return [1, 2, 4, 5, 10].map((k) => k * unit).find((v) => v >= n)!;
};

/** Tiền thu từ khách theo giờ, ngày hoặc tháng, tách phần cơ sở giữ và phần phải chia cho chủ xe */
export const RevenueChart: React.FC<{ buckets: Bucket[]; previous?: number[] }> = ({ buckets, previous = [] }) => {
  const [active, setActive] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const withPrevious = previous.some((n) => n > 0);
  const max = niceMax(Math.max(...buckets.map((m) => m.company + m.partner), ...previous));
  // Nhiều cột thì thưa nhãn: tối đa khoảng 6 nhãn trên trục và không ghi số trên đầu cột
  const dense = buckets.length > 12;
  const step = dense ? Math.ceil(buckets.length / 6) : 1;
  const earned = buckets.filter((m) => m.company + m.partner > 0);

  return (
    <div className="flex flex-col flex-1">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-[13px] text-stone-600">
        <ul className="flex flex-wrap gap-x-5 gap-y-1">
          <li className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: COMPANY }} />Phần cơ sở</li>
          <li className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: PARTNER }} />Phần chủ xe</li>
          {withPrevious && <li className="flex items-center gap-2"><span className="w-4 border-t-2 border-dashed border-slate-500" />Kỳ trước</li>}
        </ul>
        <button type="button" onClick={() => setAsTable(!asTable)} aria-pressed={asTable} className="min-h-11 lg:min-h-0 text-brand-600 hover:underline cursor-pointer">
          {asTable ? 'Xem biểu đồ' : 'Xem bảng số'}
        </button>
      </div>

      {asTable ? (
        <table className="mt-4 w-full text-[13px] tabular-nums">
          <thead>
            <tr className="text-stone-600 border-b border-stone-200">
              <th scope="col" className="py-2 text-left font-medium">Thời gian</th>
              <th scope="col" className="py-2 text-right font-medium">Phần cơ sở</th>
              <th scope="col" className="py-2 text-right font-medium">Phần chủ xe</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100 text-stone-900">
            {(dense ? earned : buckets).map((m) => (
              <tr key={m.key}>
                <th scope="row" className="py-2 text-left font-normal">{m.name}</th>
                <td className="py-2 text-right">{full(m.company)}</td>
                <td className="py-2 text-right">{full(m.partner)}</td>
              </tr>
            ))}
            {dense && <tr><td colSpan={3} className="py-2 text-stone-600">{earned.length ? 'Chỉ liệt kê ngày có thu tiền.' : 'Chưa thu khoản nào trong kỳ này.'}</td></tr>}
          </tbody>
        </table>
      ) : (
        <div className="relative flex-1 min-h-44 mt-3 pb-7 pl-12">
          <div className="relative h-full">
            {(max > 0 ? [0, 0.25, 0.5, 0.75, 1] : [0]).map((k) => (
              <div key={k} className={`absolute inset-x-0 border-t ${k === 0 ? 'border-stone-300' : 'border-stone-100'}`} style={{ bottom: `${k * 88}%` }}>
                <span className="absolute right-full mr-3 -translate-y-1/2 text-xs text-stone-600 tabular-nums whitespace-nowrap">{k === 0 ? '0' : compact(max * k)}</span>
              </div>
            ))}
            {max === 0 && <p className="absolute inset-0 grid place-items-center text-[13px] text-stone-600">Chưa thu khoản nào trong kỳ này</p>}
            {withPrevious && (
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none z-[1]" aria-hidden="true">
                <polyline points={buckets.map((_, i) => `${((i + 0.5) / buckets.length) * 100},${100 - ((previous[i] ?? 0) / max) * 88}`).join(' ')} fill="none" stroke="#64748b" strokeWidth="1.5" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
              </svg>
            )}
            <ul className="absolute inset-0 flex">
              {buckets.map((m, i) => {
                const total = m.company + m.partner;
                const height = max > 0 ? (total / max) * 88 : 0;
                return (
                  <li
                    key={m.key}
                    tabIndex={!dense || total > 0 ? 0 : -1}
                    aria-label={`${m.name}: phần cơ sở ${full(m.company)}, phần chủ xe ${full(m.partner)}${withPrevious ? `, kỳ trước ${full(previous[i] ?? 0)}` : ''}`}
                    onMouseEnter={() => setActive(i)}
                    onMouseLeave={() => setActive(null)}
                    onFocus={() => setActive(i)}
                    onBlur={() => setActive(null)}
                    className={`relative flex-1 flex flex-col justify-end items-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-brand-600 ${active === i ? 'bg-stone-50' : ''}`}
                  >
                    {total > 0 && !dense && <span className="mb-1 text-xs font-medium text-stone-900 tabular-nums whitespace-nowrap">{compact(total)}</span>}
                    {total > 0 && (
                      <span className="w-10 max-w-[70%] flex flex-col gap-0.5" style={{ height: `${height}%` }} aria-hidden="true">
                        {m.partner > 0 && <span className="rounded-t" style={{ background: PARTNER, flexGrow: m.partner }} />}
                        {m.company > 0 && <span className={m.partner > 0 ? '' : 'rounded-t'} style={{ background: COMPANY, flexGrow: m.company }} />}
                      </span>
                    )}
                    <span className="absolute top-full mt-2 text-xs text-stone-600 whitespace-nowrap">{i % step === 0 ? m.label : ''}</span>
                    {active === i && (
                      <span className={`absolute z-10 top-0 w-52 p-3 rounded-lg bg-white border border-stone-200 shadow-md text-xs text-stone-600 pointer-events-none ${i < buckets.length / 2 ? 'left-1/2 ml-9' : 'right-1/2 mr-9'}`}>
                        <span className="block font-medium text-stone-900 mb-1">{m.name}</span>
                        <span className="flex justify-between gap-3"><span>Phần cơ sở</span><span className="tabular-nums text-stone-900">{full(m.company)}</span></span>
                        <span className="flex justify-between gap-3"><span>Phần chủ xe</span><span className="tabular-nums text-stone-900">{full(m.partner)}</span></span>
                        {withPrevious && <span className="flex justify-between gap-3"><span>Kỳ trước</span><span className="tabular-nums text-stone-900">{full(previous[i] ?? 0)}</span></span>}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
