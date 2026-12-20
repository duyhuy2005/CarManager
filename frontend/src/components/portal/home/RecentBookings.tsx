import React from 'react';
import dayjs from 'dayjs';
import { Eye } from 'lucide-react';
import type { Rental } from '../../../types';
import { VehicleName } from '../VehicleName';
import { money } from './money';

const STATUS: Record<Rental['status'], [string, string]> = {
  PendingConfirmation: ['Chờ xác nhận', 'bg-amber-100 text-amber-900'],
  Confirmed: ['Chờ cọc', 'bg-amber-100 text-amber-900'],
  Deposited: ['Chờ giao xe', 'bg-violet-100 text-violet-900'],
  InProgress: ['Đang thuê', 'bg-brand-100 text-brand-800'],
  Completed: ['Hoàn thành', 'bg-emerald-100 text-emerald-900'],
  Cancelled: ['Đã huỷ', 'bg-slate-200 text-slate-800'],
  Rejected: ['Từ chối', 'bg-red-100 text-red-900'],
};
const Status: React.FC<{ status: Rental['status'] }> = ({ status }) => (
  <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${STATUS[status]?.[1] ?? 'bg-slate-200 text-slate-800'}`}>{STATUS[status]?.[0] ?? status}</span>
);
const date = (d: string) => dayjs(d).format('DD/MM/YYYY');

export const RecentBookings: React.FC<{ rentals: Rental[]; onOpen: (r: Rental) => void }> = ({ rentals, onOpen }) => {
  if (rentals.length === 0) return <p className="text-[13px] text-slate-600">Chưa có đơn nào. Đơn khách đặt trên trang web sẽ hiện ở đây.</p>;
  return (
    <>
      <table className="hidden xl:table w-full text-[13px] text-slate-800">
        <thead>
          <tr className="bg-[#e9eff8] text-left text-slate-900 [&>th]:px-1.5 2xl:[&>th]:px-2.5 [&>th]:py-2 [&>th]:font-semibold [&>th]:whitespace-nowrap">
            <th scope="col" className="rounded-l-md">Mã đơn</th><th scope="col">Khách hàng</th><th scope="col">Xe thuê</th><th scope="col">Ngày nhận</th><th scope="col">Ngày trả</th><th scope="col" className="text-right">Giá trị đơn</th><th scope="col">Trạng thái</th><th scope="col" className="rounded-r-md">Thao tác</th>
          </tr>
        </thead>
        <tbody>
          {rentals.map((r) => (
            <tr key={r.id} className="border-b border-[#edf2f9] last:border-0 hover:bg-brand-50/60 transition-colors [&>td]:px-1.5 2xl:[&>td]:px-2.5 [&>td]:py-2">
              <td className="tabular-nums whitespace-nowrap">{r.bookingCode}</td>
              <td className="whitespace-nowrap">{r.customerName || 'Khách hàng'}</td>
              <td className="[&>span]:flex-col [&>span]:gap-0.5 2xl:[&>span]:flex-row 2xl:[&>span]:gap-2"><VehicleName name={r.vehicleName} /></td>
              <td className="tabular-nums whitespace-nowrap">{date(r.startDate)}</td>
              <td className="tabular-nums whitespace-nowrap">{date(r.endDate)}</td>
              <td className="tabular-nums whitespace-nowrap text-right">{money(r.totalAmount)}</td>
              <td><Status status={r.status} /></td>
              <td><button type="button" onClick={() => onOpen(r)} title="Xem đơn" aria-label={`Xem đơn ${r.bookingCode}`} className="w-8 h-8 grid place-items-center rounded-md text-brand-600 hover:bg-brand-100 cursor-pointer"><Eye className="w-4 h-4" strokeWidth={2} aria-hidden="true" /></button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="xl:hidden divide-y divide-[#edf2f9] -my-3">
        {rentals.map((r) => (
          <li key={r.id}>
            <button type="button" onClick={() => onOpen(r)} className="w-full py-3 grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 text-left text-[13px] text-slate-600 cursor-pointer">
              <span className="font-medium text-slate-900">{r.customerName || 'Khách hàng'}</span><span className="text-right"><Status status={r.status} /></span>
              <span className="text-slate-800"><VehicleName name={r.vehicleName} /></span><span className="text-right font-medium text-slate-900 tabular-nums">{money(r.totalAmount)}</span>
              <span className="tabular-nums">{r.bookingCode}</span><span className="text-right tabular-nums">{dayjs(r.startDate).format('DD/MM')} – {dayjs(r.endDate).format('DD/MM')}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
};
