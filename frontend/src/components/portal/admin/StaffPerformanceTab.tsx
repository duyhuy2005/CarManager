import React, { useEffect, useState } from 'react';
import { DatePicker, Tag } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { reportsApi, type StaffPerformanceRow } from '../../../api';
import { message } from '../../../antdStatic';
import { DataTable } from '../DataTable';

const vnd = (v?: number) => `${Math.round(v ?? 0).toLocaleString('vi-VN')} đ`;
const minutes = (m?: number) => (m == null ? '—' : m < 60 ? `${m} phút` : m < 1440 ? `${Math.round(m / 6) / 10} giờ` : `${Math.round(m / 144) / 10} ngày`);
const num = (v: number) => <span className="text-xs tabular-nums whitespace-nowrap">{v || '—'}</span>;

/** Khối lượng việc của từng nhân viên trong kỳ, để nhìn và trao đổi, không tự xếp hạng */
export const StaffPerformanceTab: React.FC = () => {
  const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs().startOf('month'), dayjs()]);
  const [rows, setRows] = useState<StaffPerformanceRow[] | null>(null);
  const from = range[0].format('YYYY-MM-DD');
  const to = range[1].format('YYYY-MM-DD');

  useEffect(() => {
    setRows(null);
    reportsApi.getStaffPerformance(from, to).then((r) => setRows(r.data)).catch((e) => { setRows([]); message.error(e.response?.data?.message || 'Không tải được số liệu.'); });
  }, [from, to]);

  return (
    <div className="bg-white p-6 rounded-lg border border-stone-200 shadow-xs space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-medium text-stone-900">Công việc của nhân viên</h2>
          <p className="text-xs text-stone-500 mt-0.5">Đếm từ đơn thuê, biên bản giao nhận, sổ giao dịch, chốt quỹ và nhật ký. Thời gian duyệt là trung vị từ lúc khách đặt đến lúc xác nhận.</p>
        </div>
        <DatePicker.RangePicker value={range} format="DD/MM/YYYY" allowClear={false} aria-label="Kỳ xem"
          onChange={(v) => v?.[0] && v?.[1] && setRange([v[0], v[1]])}
          presets={[
            { label: 'Tháng này', value: [dayjs().startOf('month'), dayjs()] },
            { label: 'Tháng trước', value: [dayjs().subtract(1, 'month').startOf('month'), dayjs().subtract(1, 'month').endOf('month')] },
            { label: 'Năm nay', value: [dayjs().startOf('year'), dayjs()] },
          ]} />
      </div>
      <DataTable<StaffPerformanceRow>
        dataSource={rows ?? []}
        loading={rows === null}
        rowKey="userId"
        size="small"
        pagination={false}
        scroll={{ x: 1000 }}
        columns={[
          { title: 'Nhân viên', dataIndex: 'fullName', fixed: 'left' as const, width: 170, render: (n: string, r) => (
            <span className="text-xs">{n}<br /><span className="text-stone-500">{r.role === 'Admin' ? 'Quản trị' : 'Nhân viên'}</span>{!r.isActive && <Tag className="ml-1 text-[11px]">Đã khoá</Tag>}</span>
          ) },
          { title: 'Đơn phụ trách', dataIndex: 'assignedRentals', align: 'right' as const, render: num },
          { title: 'Đơn hoàn tất', dataIndex: 'completedRentals', align: 'right' as const, render: num },
          { title: 'Thời gian duyệt', dataIndex: 'medianConfirmMinutes', align: 'right' as const, render: (v?: number) => <span className="text-xs tabular-nums whitespace-nowrap">{minutes(v)}</span> },
          { title: 'Giao xe', dataIndex: 'deliveries', align: 'right' as const, render: num },
          { title: 'Nhận lại xe', dataIndex: 'returns', align: 'right' as const, render: num },
          { title: 'Giao dịch ghi', dataIndex: 'transactions', align: 'right' as const, render: (v: number, r) => <span className="text-xs tabular-nums whitespace-nowrap">{v || '—'}{r.amountRecorded ? <><br /><span className="text-stone-500">{vnd(r.amountRecorded)}</span></> : null}</span> },
          { title: 'Giao dịch huỷ', dataIndex: 'voidedTransactions', align: 'right' as const, render: (v: number) => <span className={`text-xs tabular-nums whitespace-nowrap ${v ? 'text-amber-700' : ''}`}>{v || '—'}</span> },
          { title: 'Chốt quỹ', dataIndex: 'cashClosings', align: 'right' as const, render: (v: number, r) => <span className="text-xs tabular-nums whitespace-nowrap">{v || '—'}{r.cashDifference ? <><br /><span className="text-amber-700">lệch {vnd(r.cashDifference)}</span></> : null}</span> },
          { title: 'Bàn giao ca', dataIndex: 'shiftHandovers', align: 'right' as const, render: num },
          { title: 'Thao tác', dataIndex: 'actions', align: 'right' as const, render: num },
        ]}
      />
    </div>
  );
};
