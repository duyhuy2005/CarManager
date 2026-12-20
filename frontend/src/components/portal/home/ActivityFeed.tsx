import React from 'react';
import dayjs from 'dayjs';
import type { Rental } from '../../../types';
import type { Activity } from './activities';

interface Props { items: Activity[]; partial: boolean; onOpenRental: (r: Rental) => void; onOpenTab: (tab: string) => void }
const when = (at: string) => {
  const minutes = dayjs().diff(dayjs(at), 'minute');
  return minutes < 1 ? 'vừa xong' : minutes < 60 ? `${minutes} phút trước` : minutes < 1440 ? `${Math.floor(minutes / 60)} giờ trước` : dayjs(at).format('HH:mm DD/MM');
};
const COLOR: Record<string, string> = { new: '#155ce6', ok: '#155ce6', sign: '#7c4ddb', hand: '#f08a0c', pay: '#0f9f8a', reg: '#7c4ddb' };

export const ActivityFeed: React.FC<Props> = ({ items, partial, onOpenRental, onOpenTab }) => (
  <>
    {partial && <p role="alert" className="mb-3 text-[13px] text-amber-800">Chưa tải được đủ các nguồn, danh sách có thể thiếu.</p>}
    {items.length === 0 && <p className="text-[13px] text-slate-600">Chưa có hoạt động nào. Đơn đặt, hợp đồng, giao nhận và tiền thu sẽ hiện ở đây.</p>}
    <ol className="-mx-2 -my-1.5">
      {items.map((a, i) => (
        <li key={a.key} className="relative">
          {i < items.length - 1 && <span className="absolute left-[13px] top-5 -bottom-3 w-px bg-[#d5dfee]" aria-hidden="true" />}
          <button type="button" onClick={() => (a.rental ? onOpenRental(a.rental) : onOpenTab(a.key.startsWith('reg-') ? 'pg-registrations' : 'payments'))} className="w-full px-2 py-1.5 flex gap-3 text-left text-[13px] rounded-lg hover:bg-brand-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600 transition-colors cursor-pointer">
            <span className="relative mt-1 w-3 h-3 rounded-full shrink-0" style={{ background: COLOR[a.key.split('-')[0]] }} aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="flex justify-between gap-3"><span className="font-medium text-slate-900">{a.title}</span><time dateTime={a.at} className="shrink-0 text-xs leading-5 text-slate-600 tabular-nums">{when(a.at)}</time></span>
              <span className="block text-slate-600 truncate">{a.detail}</span>
            </span>
          </button>
        </li>
      ))}
    </ol>
  </>
);
