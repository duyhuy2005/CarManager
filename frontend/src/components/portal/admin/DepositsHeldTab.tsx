import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Tag } from 'antd';
import dayjs from 'dayjs';
import { Download } from 'lucide-react';
import { reportsApi, type DepositHeldRow } from '../../../api';
import { message } from '../../../antdStatic';
import { DataTable } from '../DataTable';

const vnd = (v?: number) => `${Math.round(v ?? 0).toLocaleString('vi-VN')} đ`;
const utc = (v: string) => dayjs(v.endsWith('Z') ? v : v + 'Z');
const STATUS: Record<string, string> = {
  PendingConfirmation: 'Chờ duyệt', Confirmed: 'Chờ cọc', Deposited: 'Đã cọc', InProgress: 'Đang thuê', Completed: 'Hoàn tất', Cancelled: 'Đã huỷ', Rejected: 'Từ chối',
};

type Data = Awaited<ReturnType<typeof reportsApi.getDepositsHeld>>;

/** Tiền cọc cơ sở đang giữ hộ khách: tổng, đơn còn chạy, đơn đã kết thúc mà chưa hoàn hoặc chưa trừ cọc */
export const DepositsHeldTab: React.FC = () => {
  const [d, setD] = useState<Data | null>(null);
  const load = useCallback(() => {
    reportsApi.getDepositsHeld().then(setD).catch((e) => message.error(e.response?.data?.message || 'Không tải được số tiền cọc.'));
  }, []);
  useEffect(() => { load(); }, [load]);

  const exportCsv = () => reportsApi.exportDepositsHeld().catch(() => message.error('Không xuất được tệp.'));

  return (
    <div className="bg-white p-6 rounded-lg border border-stone-200 shadow-xs space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium text-stone-900">Tiền cọc đang giữ</h2>
          <p className="text-xs text-stone-500 mt-0.5">Nhận cọc trừ hoàn cọc và trừ cọc, theo sổ giao dịch. Đây là tiền của khách, không phải doanh thu.</p>
        </div>
        <Button icon={<Download className="w-4 h-4" />} onClick={exportCsv}>Xuất Excel</Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-4 rounded-lg border border-stone-200">
          <div className="text-xs text-stone-500">Tổng đang giữ</div>
          <div className="text-xl font-medium tabular-nums text-stone-900 mt-1">{d ? vnd(d.total) : '…'}</div>
        </div>
        <div className="p-4 rounded-lg border border-stone-200">
          <div className="text-xs text-stone-500">Của đơn đang chạy</div>
          <div className="text-xl font-medium tabular-nums text-stone-900 mt-1">{d ? vnd(d.activeTotal) : '…'}</div>
        </div>
        <div className={`p-4 rounded-lg border ${d && d.overdueCount > 0 ? 'border-amber-300 bg-amber-50' : 'border-stone-200'}`}>
          <div className="text-xs text-stone-500">Đơn đã kết thúc, chưa xử lý cọc</div>
          <div className="text-xl font-medium tabular-nums text-stone-900 mt-1">{d ? `${vnd(d.overdueTotal)} · ${d.overdueCount} đơn` : '…'}</div>
        </div>
      </div>

      {d && d.overdueCount > 0 && (
        <Alert type="warning" showIcon title="Đơn đã hoàn tất hoặc đã huỷ mà còn giữ cọc: hoàn cọc cho khách hoặc ghi trừ cọc kèm chứng từ trong mục Thanh toán & Cọc." />
      )}
      {d && d.negative.length > 0 && (
        <Alert type="error" showIcon title={`Đơn hoàn hoặc trừ nhiều hơn số đã nhận: ${d.negative.join(', ')}. Kiểm tra lại sổ giao dịch.`} />
      )}

      <DataTable<DepositHeldRow>
        dataSource={d?.data ?? []}
        loading={d === null}
        rowKey="rentalId"
        size="small"
        pagination={{ pageSize: 10 }}
        locale={{ emptyText: 'Không giữ cọc của đơn nào' }}
        columns={[
          { title: 'Đơn thuê', dataIndex: 'bookingCode', render: (c: string, r) => <span className="text-xs"><span className="font-mono font-medium">{c}</span><br /><span className="text-stone-500">{r.licensePlate}</span></span> },
          { title: 'Khách hàng', dataIndex: 'customerName', render: (n: string, r) => <span className="text-xs">{n}<br /><span className="font-mono text-stone-500">{r.customerPhone}</span></span> },
          { title: 'Trạng thái', dataIndex: 'status', render: (s: string, r) => <span className="text-xs"><Tag color={r.overdue ? 'gold' : 'default'}>{STATUS[s] ?? s}</Tag>{r.overdue && <><br /><span className="text-amber-700">{r.daysSinceEnd} ngày từ khi kết thúc</span></>}</span> },
          { title: 'Trả xe theo đơn', dataIndex: 'endDate', render: (v: string) => <span className="text-xs tabular-nums whitespace-nowrap">{utc(v).format('DD/MM/YYYY HH:mm')}</span> },
          { title: 'Đã nhận', dataIndex: 'received', align: 'right' as const, render: (v: number) => <span className="text-xs tabular-nums whitespace-nowrap">{vnd(v)}</span> },
          { title: 'Đã hoàn, đã trừ', key: 'out', align: 'right' as const, render: (_: unknown, r) => <span className="text-xs tabular-nums whitespace-nowrap text-stone-500">{r.refunded || r.deducted ? `−${vnd(r.refunded + r.deducted)}` : '—'}</span> },
          { title: 'Đang giữ', dataIndex: 'held', align: 'right' as const, render: (v: number) => <span className={`text-xs tabular-nums whitespace-nowrap font-medium ${v < 0 ? 'text-red-700' : 'text-stone-900'}`}>{vnd(v)}</span> },
        ]}
      />
    </div>
  );
};
