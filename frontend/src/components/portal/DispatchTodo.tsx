import React from 'react';
import { Button } from 'antd';
import { VehicleName } from './VehicleName';
import type { TodoItem } from './home/todo';

/** Danh sách từng việc cần xử lý, việc gấp nhất ở trên */
export const DispatchTodo: React.FC<{ items: TodoItem[]; onDone: () => void }> = ({ items, onDone }) => (
  items.length === 0 ? <p className="text-[13px] text-slate-600">Không còn việc nào chờ. Đơn mới, xe trễ hạn và khoản cọc cần đối chiếu sẽ hiện ở đây.</p> : (
    <ul className="divide-y divide-[#edf2f9]">
      {items.map((i) => (
        <li key={i.key} className="py-3 grid grid-cols-[1fr_auto] md:grid-cols-[11rem_minmax(0,1fr)_6rem_6.5rem] items-center gap-x-4 gap-y-1 text-[13px]">
          <div>
            <div className={`font-medium ${i.urgent ? 'text-red-700' : 'text-slate-900'}`}>{i.label}</div>
            {i.time && <div className={`mt-1 ${i.urgent ? 'inline-block px-2 py-0.5 rounded bg-red-50 text-red-800' : 'text-slate-600'}`}>{i.time}</div>}
          </div>
          <div className="order-3 col-span-2 md:order-none md:col-span-1 min-w-0">
            <div className="text-slate-900"><VehicleName name={i.title} /></div>
            <div className="mt-1 text-slate-600 truncate">{i.sub}</div>
          </div>
          <div className="order-4 col-span-2 md:order-none md:col-span-1">
            {i.phone && <a href={`tel:${i.phone}`} className="min-h-11 lg:min-h-0 inline-flex items-center text-brand-600 hover:underline tabular-nums">{i.phone}</a>}
          </div>
          <Button className="h-11 lg:h-8 md:w-full" onClick={() => { onDone(); i.open(); }}>{i.action}</Button>
        </li>
      ))}
    </ul>
  )
);
