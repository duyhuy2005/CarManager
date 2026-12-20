import React, { useEffect, useState } from 'react';
import { Button, Checkbox, DatePicker, Input, Modal, Pagination, Select, Tag } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { Download } from 'lucide-react';
import { rentalsApi, reportsApi, type LedgerQuery, type LedgerRow } from '../../../api';
import { message } from '../../../antdStatic';
import { DataTable } from '../DataTable';
import type { SystemUser, Vehicle } from '../../../types';

const TYPES: Record<string, [string, string, string]> = {
  RentalPayment: ['Tiền thuê', 'Doanh thu', 'green'],
  DepositPayment: ['Nhận cọc', 'Giữ hộ khách', 'gold'],
  DepositRefund: ['Hoàn cọc', 'Trả lại khách', 'default'],
  DepositDeduction: ['Đối trừ cọc', 'Doanh thu phụ phí', 'green'],
  ExtraFeePayment: ['Thu phụ phí', 'Doanh thu phụ phí', 'green'],
  DamageCompensation: ['Bồi thường hư hỏng', 'Doanh thu phụ phí', 'green'],
};
const TYPE_IDS: [number, string][] = [[1, 'Tiền thuê'], [2, 'Nhận cọc'], [3, 'Hoàn cọc'], [4, 'Đối trừ cọc'], [5, 'Thu phụ phí'], [6, 'Bồi thường']];
const vnd = (v?: number) => `${(v ?? 0).toLocaleString('vi-VN')} đ`;

/** Sổ giao dịch thu từ khách: lọc theo kỳ, loại, người ghi, xe; phân trang ở máy chủ; xuất CSV */
export const LedgerTab: React.FC<{ users: SystemUser[]; vehicles: Vehicle[]; refreshKey?: unknown }> = ({ users, vehicles, refreshKey }) => {
  const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs().startOf('month'), dayjs()]);
  const [type, setType] = useState<number>();
  const [staffId, setStaffId] = useState<number>();
  const [vehicleId, setVehicleId] = useState<number>();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [data, setData] = useState<{ rows: LedgerRow[]; total: number; totals: any } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [includeVoided, setIncludeVoided] = useState(false);
  const [voiding, setVoiding] = useState<LedgerRow | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  const query: LedgerQuery = { from: range[0].format('YYYY-MM-DD'), to: range[1].format('YYYY-MM-DD'), type, staffId, vehicleId, includeVoided };
  const key = JSON.stringify(query);
  useEffect(() => { setPage(1); }, [key]);
  useEffect(() => {
    let live = true;
    reportsApi.getTransactions({ ...query, page, pageSize })
      .then((r) => { if (live && r?.success) setData({ rows: r.data, total: r.total, totals: r.totals }); })
      .catch((e) => { if (live) { setData({ rows: [], total: 0, totals: null }); message.error(e.response?.data?.message || 'Không tải được sổ giao dịch.'); } });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, page, pageSize, refreshKey, reload]);

  const submitVoid = async () => {
    if (!voiding) return;
    if (voidReason.trim().length < 10) { message.error('Nhập lý do huỷ ít nhất 10 ký tự.'); return; }
    setBusy(true);
    try {
      const res = await rentalsApi.voidTransaction(voiding.rentalId, voiding.id, voidReason.trim());
      message.success(res.message);
      setVoiding(null); setVoidReason(''); setReload((n) => n + 1);
    } catch (e: any) { message.error(e.response?.data?.message || 'Không huỷ được giao dịch.'); } finally { setBusy(false); }
  };

  const doExport = async () => {
    setExporting(true);
    try { await reportsApi.exportTransactions(query); } catch { message.error('Không xuất được tệp.'); } finally { setExporting(false); }
  };
  const t = data?.totals;

  return (
    <div className="bg-white p-6 rounded-lg border border-stone-200 shadow-xs space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-medium text-stone-900">Sổ giao dịch & cọc bảo đảm</h2>
          <p className="text-xs text-stone-500 mt-0.5">Mỗi dòng là một khoản thu hoặc hoàn đã ghi. Cọc là tiền giữ hộ khách, không tính vào doanh thu. Tiền chi ra nằm ở mục Báo cáo lãi lỗ.</p>
        </div>
        <Button icon={<Download className="w-4 h-4" />} loading={exporting} onClick={doExport}>Xuất Excel (CSV)</Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <DatePicker.RangePicker value={range} format="DD/MM/YYYY" allowClear={false} aria-label="Kỳ giao dịch"
          onChange={(v) => v?.[0] && v?.[1] && setRange([v[0], v[1]])}
          presets={[
            { label: 'Tháng này', value: [dayjs().startOf('month'), dayjs()] },
            { label: 'Tháng trước', value: [dayjs().subtract(1, 'month').startOf('month'), dayjs().subtract(1, 'month').endOf('month')] },
            { label: '12 tháng', value: [dayjs().subtract(12, 'month'), dayjs()] },
          ]} />
        <Select allowClear placeholder="Mọi loại" className="min-w-36" value={type} onChange={setType} options={TYPE_IDS.map(([v, l]) => ({ value: v, label: l }))} />
        <Select allowClear showSearch optionFilterProp="label" placeholder="Mọi người ghi" className="min-w-44" value={staffId} onChange={setStaffId}
          options={users.filter((u) => u.role !== 'Customer').map((u) => ({ value: u.id, label: u.fullName }))} />
        <Select allowClear showSearch optionFilterProp="label" placeholder="Mọi xe" className="min-w-40" value={vehicleId} onChange={setVehicleId}
          options={vehicles.map((v) => ({ value: v.id, label: v.licensePlate }))} />
        <Checkbox checked={includeVoided} onChange={(e) => setIncludeVoided(e.target.checked)} className="self-center">Hiện giao dịch đã huỷ</Checkbox>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-lg bg-brand-50 border border-brand-100">
          <div className="text-xs text-brand-800 font-medium">Doanh thu theo bộ lọc</div>
          <div className="text-xl font-medium text-brand-700 mt-1 tabular-nums">{vnd((t?.rentRevenue ?? 0) + (t?.feeRevenue ?? 0))}</div>
          <div className="text-[11px] text-stone-500 mt-1 tabular-nums">Thuê {vnd(t?.rentRevenue)} · phụ phí {vnd(t?.feeRevenue)}</div>
        </div>
        <div className="p-4 rounded-lg bg-amber-50 border border-amber-100">
          <div className="text-xs text-amber-800 font-medium">Cọc đang giữ hộ (hiện tại)</div>
          <div className="text-xl font-medium text-amber-700 mt-1 tabular-nums">{vnd(t?.holdingNow)}</div>
          <div className="text-[11px] text-stone-500 mt-1 tabular-nums">Nhận theo bộ lọc {vnd(t?.depositIn)}</div>
        </div>
        <div className="p-4 rounded-lg bg-stone-50 border border-stone-100">
          <div className="text-xs text-stone-800 font-medium">Cọc đã hoàn theo bộ lọc</div>
          <div className="text-xl font-medium text-stone-700 mt-1 tabular-nums">{vnd(t?.depositRefunded)}</div>
          <div className="text-[11px] text-stone-500 mt-1 tabular-nums">Đối trừ vào phí {vnd(t?.depositDeducted)}</div>
        </div>
      </div>
      <DataTable
        dataSource={data?.rows ?? []}
        loading={data === null}
        rowKey="id"
        size="small"
        pagination={false}
        scroll={{ x: 1100 }}
        locale={{ emptyText: 'Không có giao dịch khớp bộ lọc' }}
        columns={[
          { title: 'Thời điểm', dataIndex: 'transactionTime', render: (v: string) => <span className="text-xs tabular-nums">{dayjs(v.endsWith('Z') ? v : v + 'Z').format('DD/MM/YYYY HH:mm')}</span> },
          { title: 'Mã giao dịch', dataIndex: 'transactionCode', render: (c: string) => <span className="font-mono text-xs">{c}</span> },
          { title: 'Đơn', dataIndex: 'bookingCode', render: (c: string, r: LedgerRow) => <span className="text-xs"><span className="font-mono">{c}</span> · {r.licensePlate}<br /><span className="text-stone-500">{r.customerName}</span></span> },
          { title: 'Loại', dataIndex: 'type', render: (v: string) => { const m = TYPES[v] ?? [v, '', 'default']; return <span className="text-xs">{m[0]}<br /><Tag color={m[2]} className="mt-0.5">{m[1]}</Tag></span>; } },
          { title: 'Số tiền', dataIndex: 'amount', align: 'right' as const, render: (v: number, r: LedgerRow) => <span className={`text-xs font-medium tabular-nums ${r.voidedAt ? 'line-through text-stone-400' : r.type === 'DepositRefund' ? 'text-stone-500' : 'text-stone-900'}`}>{r.type === 'DepositRefund' ? '−' : ''}{vnd(v)}</span> },
          { title: 'Hình thức', dataIndex: 'paymentMethod', render: (m: string, r: LedgerRow) => <span className="text-xs">{m === 'Cash' ? 'Tiền mặt' : 'Chuyển khoản'}{r.referenceCode ? <><br /><span className="font-mono text-stone-500">{r.referenceCode}</span></> : null}</span> },
          { title: 'Người ghi', dataIndex: 'recordedBy', render: (n?: string) => <span className="text-xs text-stone-600">{n ?? '—'}</span> },
          { title: 'Ghi chú', dataIndex: 'notes', render: (n: string | undefined, r: LedgerRow) => <span className="text-xs text-stone-600">{n}{r.voidedAt ? <><br /><span className="text-red-700">Đã huỷ: {r.voidReason}</span></> : null}</span> },
          { title: '', key: 'act', render: (_: unknown, r: LedgerRow) => r.voidedAt
            ? <Tag>Đã huỷ</Tag>
            : r.type !== 'DepositDeduction' ? <Button size="small" danger onClick={() => { setVoiding(r); setVoidReason(''); }}>Huỷ</Button> : null },
        ]}
      />
      <div className="flex justify-end">
        <Pagination size="small" current={page} pageSize={pageSize} total={data?.total ?? 0} showSizeChanger pageSizeOptions={[20, 50, 100, 200]}
          showTotal={(n) => `${n.toLocaleString('vi-VN')} giao dịch`}
          onChange={(p, s) => { setPage(s !== pageSize ? 1 : p); setPageSize(s); }} />
      </div>
      <Modal open={voiding !== null} title={`Huỷ giao dịch ${voiding?.transactionCode ?? ''}`} onCancel={() => setVoiding(null)} onOk={submitVoid} confirmLoading={busy}
        okText="Huỷ giao dịch" okButtonProps={{ danger: true }} cancelText="Đóng">
        <div className="space-y-2 py-2 text-sm">
          <p className="text-stone-600">Khoản {(voiding?.amount ?? 0).toLocaleString('vi-VN')} đ của đơn {voiding?.bookingCode} sẽ không còn tính vào doanh thu và số dư cọc. Dòng vẫn giữ trong sổ kèm lý do. Nếu ghi sai số hay sai hình thức, huỷ rồi ghi lại khoản đúng trong chi tiết đơn.</p>
          <label htmlFor="tx-void" className="block text-xs font-medium text-stone-700">Lý do huỷ</label>
          <Input.TextArea id="tx-void" rows={3} maxLength={500} showCount value={voidReason} onChange={(e) => setVoidReason(e.target.value)} />
        </div>
      </Modal>
    </div>
  );
};
