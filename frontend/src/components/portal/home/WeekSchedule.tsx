import React from 'react';
import dayjs from 'dayjs';
import type { Rental } from '../../../types';
import { VehicleName } from '../VehicleName';

export interface Visit { r: Rental; kind: string; at: dayjs.Dayjs; note: string }
const SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const SHOWN = 4;

export const WeekSchedule: React.FC<{ visits: Visit[]; onOpenRental: (r: Rental) => void }> = ({ visits, onOpenRental }) => {
  const now = dayjs();
  return (
    <>
      <ol className="grid grid-cols-7 gap-1 text-center" aria-label="Số lượt giao nhận theo ngày">
        {Array.from({ length: 7 }, (_, i) => {
          const day = now.add(i, 'day');
          const n = visits.filter((x) => x.at.isSame(day, 'day')).length;
          return (
            <li key={i} className={`py-1.5 rounded-lg ${i === 0 ? 'bg-brand-600 text-white' : n ? 'bg-brand-50 text-stone-900' : 'text-stone-600'}`}>
              <span className="block text-xs">{SHORT[day.day()]}</span>
              <span className="block text-base font-medium tabular-nums">{day.format('D')}</span>
              <span className="block text-xs tabular-nums">{n ? `${n} lượt` : 'Trống'}</span>
            </li>
          );
        })}
      </ol>
      {visits.length === 0 && <p className="mt-3 text-[13px] text-stone-600">Chưa có lịch giao hoặc nhận nào.</p>}
      <ul className="mt-2 -mx-2">
        {visits.slice(0, SHOWN).map((x) => (
          <li key={`${x.kind}-${x.r.id}`}>
            <button type="button" onClick={() => onOpenRental(x.r)} className="w-full min-h-11 p-2 grid grid-cols-[4rem_minmax(0,1fr)] gap-x-2 text-left text-[13px] rounded-lg hover:bg-brand-50 transition-colors cursor-pointer">
              <span className="tabular-nums font-medium text-stone-900">{x.at.format('HH:mm')}<span className="block font-normal text-stone-600">{x.at.isSame(now, 'day') ? 'Hôm nay' : x.at.format('DD/MM')}</span></span>
              <span className="min-w-0 text-stone-700"><span className="block">{x.kind} · {x.r.customerName}</span><VehicleName name={x.r.vehicleName} /><span className={`block ${x.r.status === 'Confirmed' ? 'text-amber-800' : 'text-stone-600'}`}>{x.note}</span></span>
            </button>
          </li>
        ))}
      </ul>
      {visits.length > SHOWN && <p className="mt-2 text-[13px] text-stone-600">Còn {visits.length - SHOWN} lượt nữa, xem trong Lịch xe.</p>}
    </>
  );
};
