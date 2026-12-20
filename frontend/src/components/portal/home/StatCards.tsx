import React, { useId } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

/** Bốn sắc của thẻ chỉ số: nền nhạt, ô biểu tượng và đường xu hướng */
const TONE = {
  blue: { soft: '#dbe7ff', solid: '#155ce6' },
  teal: { soft: '#d3f3ec', solid: '#0f9f8a' },
  violet: { soft: '#e9e1ff', solid: '#7c4ddb' },
  orange: { soft: '#ffe9cf', solid: '#f08a0c' },
};

/** Chênh lệch với kỳ trước; null khi kỳ trước không có số để so */
export interface Change { value: number | null; unit: '%' | ' điểm'; against: string }
export interface Stat { label: string; value: string; exact?: string; tone: keyof typeof TONE; icon: LucideIcon; trend: number[]; change: Change | null; note?: string; go: () => void }
export interface SmallStat { label: string; value: string; tone: keyof typeof TONE; icon: LucideIcon; go: () => void }

const Trend: React.FC<{ values: number[]; color: string }> = ({ values, color }) => {
  const id = useId();
  if (values.length < 2 || values.every((v) => v === 0)) return null;
  const max = Math.max(...values);
  const points = values.map((v, i) => `${(i / (values.length - 1)) * 100},${36 - (v / max) * 32}`);
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="w-full h-11" aria-hidden="true">
      <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".2" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      <polygon points={`0,40 ${points.join(' ')} 100,40`} fill={`url(#${id})`} />
      <polyline points={points.join(' ')} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
};

const ChangeText: React.FC<{ change: Change }> = ({ change }) => {
  if (change.value === null) return <span className="text-slate-600">Kỳ trước chưa có số</span>;
  const n = Math.abs(change.value).toLocaleString('vi-VN', { maximumFractionDigits: 1 });
  const Icon = change.value < 0 ? ArrowDown : ArrowUp;
  if (change.value === 0) return <span className="text-slate-600" title={`So với ${change.against}`}>Bằng kỳ trước</span>;
  return (
    <span title={`So với ${change.against}`} className={`inline-flex items-center gap-1 font-medium ${change.value < 0 ? 'text-red-700' : 'text-emerald-700'}`}>
      <Icon className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />{change.value < 0 ? '−' : '+'}{n}{change.unit}<span className="sr-only"> so với {change.against}</span>
    </span>
  );
};

export const StatCards: React.FC<{ stats: Stat[] }> = ({ stats }) => (
  <ul className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${stats.length > 2 ? 'xl:grid-cols-4' : ''}`} aria-label="Chỉ số trong kỳ">
    {stats.map((s) => (
      <li key={s.label}>
        <button type="button" onClick={s.go} className="w-full h-full p-4 grid grid-cols-[auto_minmax(0,1fr)_minmax(72px,0.5fr)] xl:max-[1599px]:grid-cols-[auto_minmax(0,1fr)] gap-x-3 text-left bg-white rounded-xl border border-[#e1e9f5] shadow-[0_1px_3px_rgba(20,52,111,0.06)] hover:border-brand-300 hover:shadow-[0_6px_16px_rgba(20,52,111,0.10)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600 transition-[border-color,box-shadow] duration-200 cursor-pointer">
          <span className="row-span-3 w-14 h-14 rounded-2xl grid place-items-center" style={{ background: TONE[s.tone].soft }}>
            <span className="w-9 h-9 rounded-xl grid place-items-center text-white" style={{ background: TONE[s.tone].solid }}><s.icon className="w-5 h-5" strokeWidth={2} aria-hidden="true" /></span>
          </span>
          <span className="col-span-2 xl:max-[1599px]:col-span-1 text-sm text-slate-700 truncate" title={s.label}>{s.label}</span>
          <span className="mt-0.5 text-2xl font-semibold text-slate-900 tabular-nums whitespace-nowrap" title={s.exact}>{s.value}</span>
          <span className="row-span-2 self-end xl:max-[1599px]:order-last xl:max-[1599px]:col-span-2 xl:max-[1599px]:row-span-1 xl:max-[1599px]:mt-2"><Trend values={s.trend} color={TONE[s.tone].solid} /></span>
          <span className="mt-1 text-[13px] whitespace-nowrap">{s.change ? <ChangeText change={s.change} /> : <span className="text-slate-600">{s.note}</span>}</span>
        </button>
      </li>
    ))}
  </ul>
);

export const SmallStats: React.FC<{ stats: SmallStat[] }> = ({ stats }) => (
  <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-px rounded-xl overflow-hidden bg-[#e1e9f5] border border-[#e1e9f5] shadow-[0_1px_3px_rgba(20,52,111,0.06)]" aria-label="Tình hình lúc này">
    {stats.map((s) => (
      <li key={s.label} className="bg-white">
        <button type="button" onClick={s.go} className="w-full px-4 py-2.5 flex items-center gap-3 text-left hover:bg-brand-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-600 transition-colors cursor-pointer">
          <span className="w-9 h-9 rounded-lg grid place-items-center shrink-0" style={{ background: `${TONE[s.tone].soft}99`, color: TONE[s.tone].solid }}><s.icon className="w-5 h-5" strokeWidth={2} aria-hidden="true" /></span>
          <span><span className="block text-[13px] text-slate-700">{s.label}</span><span className="block text-[15px] font-semibold text-slate-900 tabular-nums">{s.value}</span></span>
        </button>
      </li>
    ))}
  </ul>
);
