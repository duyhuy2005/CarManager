import React from 'react';
import { AlarmClock, CalendarClock, ClipboardList, Copy, HandCoins, UserX, Wallet, Wrench } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { TodoItem } from './todo';

interface Props { items: TodoItem[]; visits: number; onOpenAll: () => void; onOpenCalendar: () => void }

/** Gom việc cần xử lý theo loại; bấm vào một loại để xem từng việc */
export const TodoSummary: React.FC<Props> = ({ items, visits, onOpenAll, onOpenCalendar }) => {
  const count = (...labels: string[]) => items.filter((i) => labels.some((l) => i.label.includes(l))).length;
  const doubled = count('cùng giữ một xe');
  const rows: { label: string; n: number; unit: string; icon: LucideIcon; color: string; urgent?: boolean; go: () => void }[] = [
    ...(doubled ? [{ label: 'Hai đơn cùng giữ một xe', n: doubled, unit: 'xe', icon: Copy, color: '#d92d20', urgent: true, go: onOpenAll }] : []),
    { label: 'Xe quá hạn trả', n: count('Quá hạn trả xe'), unit: 'xe', icon: AlarmClock, color: '#d92d20', urgent: true, go: onOpenAll },
    { label: 'Khách chưa đến nhận xe', n: count('Khách chưa đến'), unit: 'đơn', icon: UserX, color: '#d92d20', urgent: true, go: onOpenAll },
    { label: 'Đơn thuê chờ xác nhận', n: count('Đơn chờ duyệt'), unit: 'đơn', icon: ClipboardList, color: '#f08a0c', go: onOpenAll },
    { label: 'Tiền cọc cần đối chiếu', n: count('chuyển cọc', 'Đối chiếu cọc'), unit: 'khoản', icon: Wallet, color: '#155ce6', go: onOpenAll },
    { label: 'Chờ khách quyết toán', n: count('Chờ khách quyết toán'), unit: 'đơn', icon: HandCoins, color: '#0f9f8a', go: onOpenAll },
    { label: 'Xe trễ lịch bảo dưỡng', n: count('Bảo dưỡng'), unit: 'xe', icon: Wrench, color: '#7c4ddb', go: onOpenAll },
    { label: 'Giao, nhận xe 7 ngày tới', n: visits, unit: 'lượt', icon: CalendarClock, color: '#155ce6', go: onOpenCalendar },
  ];
  return (
    <ul className="-my-1.5 divide-y divide-[#edf2f9]">
      {rows.map((r) => (
        <li key={r.label}>
          <button type="button" onClick={r.go} className="w-full min-h-11 xl:min-h-0 -mx-2 px-2 py-2 xl:py-[5px] box-content max-w-full flex items-center gap-3 text-left text-[13px] rounded-md hover:bg-brand-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600 transition-colors cursor-pointer">
            <r.icon className="w-4 h-4 shrink-0" style={{ color: r.color }} strokeWidth={2} aria-hidden="true" />
            <span className="flex-1 text-slate-800">{r.label}</span>
            <span className={`font-medium tabular-nums whitespace-nowrap ${r.n === 0 ? 'text-slate-500' : r.urgent ? 'text-red-700' : 'text-brand-600'}`}>{r.n} {r.unit}</span>
          </button>
        </li>
      ))}
    </ul>
  );
};
