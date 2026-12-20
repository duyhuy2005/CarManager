import React from 'react';

export interface FleetSlice { key: string; label: string; color: string; count: number }

const R = 50;
const LENGTH = 2 * Math.PI * R;

/** Vòng tình trạng đội xe lúc này; số ở giữa là tỷ lệ xe đang ở với khách */
export const FleetOverview: React.FC<{ slices: FleetSlice[]; rented: number; fleetSize: number }> = ({ slices, rented, fleetSize }) => {
  const total = slices.reduce((sum, s) => sum + s.count, 0);
  const shown = slices.filter((s) => s.count > 0);
  const gap = shown.length > 1 ? 2 : 0;
  const arcs = shown.map((s, i) => ({ ...s, size: (s.count / total) * LENGTH, start: (shown.slice(0, i).reduce((sum, x) => sum + x.count, 0) / total) * LENGTH }));
  return (
    <div className="flex-1 flex flex-col justify-center">
      <div className="flex flex-wrap sm:flex-nowrap items-center justify-center gap-x-4 2xl:gap-x-6 gap-y-4">
        <div className="relative w-40 h-40 xl:w-32 xl:h-32 2xl:w-40 2xl:h-40 shrink-0">
          <svg viewBox="0 0 128 128" className="w-full h-full -rotate-90" aria-hidden="true">
            <circle cx="64" cy="64" r={R} fill="none" stroke="#e9eef6" strokeWidth="18" />
            {arcs.map((s) => (
              <circle key={s.key} cx="64" cy="64" r={R} fill="none" stroke={s.color} strokeWidth="18" strokeDasharray={`${Math.max(s.size - gap, 1)} ${LENGTH}`} strokeDashoffset={-s.start}>
                <title>{`${s.label}: ${s.count} xe`}</title>
              </circle>
            ))}
          </svg>
          <div className="absolute inset-0 grid place-content-center text-center pointer-events-none">
            <span className="text-2xl leading-7 font-semibold text-slate-900 tabular-nums">{fleetSize ? Math.round((rented / fleetSize) * 100) : 0}%</span>
            <span className="text-xs text-slate-700">đang thuê</span>
          </div>
        </div>
        <ul className="w-full sm:w-auto sm:flex-1 max-w-64 min-w-0 space-y-2 xl:space-y-1.5 text-[13px]">
          {slices.map((s) => (
            <li key={s.key} className="flex items-baseline gap-2">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: s.color }} />
              <span className="flex-1 text-slate-800">{s.label}</span>
              <span className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">{s.count} xe</span>
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-4 text-center text-[13px] text-slate-700">Tổng số xe: <span className="font-semibold text-slate-900">{total} xe</span></p>
    </div>
  );
};
