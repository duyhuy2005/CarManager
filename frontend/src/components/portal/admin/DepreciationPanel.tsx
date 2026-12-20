import React, { useCallback, useEffect, useState } from 'react';
import { Button, DatePicker, InputNumber, Modal } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { Download } from 'lucide-react';
import { reportsApi, type DepreciationRow } from '../../../api';
import { message } from '../../../antdStatic';
import { DataTable } from '../DataTable';

const vnd = (v?: number | null) => (v == null ? '—' : `${Math.round(v).toLocaleString('vi-VN')} đ`);
const money = {
  formatter: (v?: number | string) => `${v ?? ''}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.'),
  parser: (v?: string) => Number((v ?? '').replace(/\./g, '')),
};

/** Nguyên giá và khấu hao đường thẳng của xe cơ sở; lãi lỗ trừ khấu hao theo số ngày trong kỳ */
export const DepreciationPanel: React.FC<{ onChanged?: () => void }> = ({ onChanged }) => {
  const [rows, setRows] = useState<DepreciationRow[] | null>(null);
  const [edit, setEdit] = useState<DepreciationRow | null>(null);
  const [price, setPrice] = useState<number | null>(null);
  const [date, setDate] = useState<Dayjs | null>(null);
  const [months, setMonths] = useState<number>(96);
  const [residual, setResidual] = useState<number>(0);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    reportsApi.getDepreciation().then((r) => setRows(r.data)).catch(() => { setRows([]); message.error('Không tải được khấu hao xe.'); });
  }, []);
  useEffect(() => { load(); }, [load]);

  const open = (r: DepreciationRow) => {
    setEdit(r);
    setPrice(r.purchasePrice ?? null);
    setDate(r.purchaseDate ? dayjs(r.purchaseDate) : null);
    setMonths(r.usefulLifeMonths || 96);
    setResidual(r.residualValue ?? 0);
  };
  const save = async (clear = false) => {
    if (!edit) return;
    if (!clear) {
      if (!price || price <= 0) { message.error('Nhập nguyên giá.'); return; }
      if (!date) { message.error('Chọn ngày bắt đầu khấu hao.'); return; }
      if (residual < 0 || residual >= price) { message.error('Giá trị còn lại phải nhỏ hơn nguyên giá.'); return; }
    }
    setBusy(true);
    try {
      const res = await reportsApi.setDepreciation(edit.vehicleId, clear
        ? { purchasePrice: null, purchaseDate: null, usefulLifeMonths: months, residualValue: 0 }
        : { purchasePrice: price, purchaseDate: date!.format('YYYY-MM-DD'), usefulLifeMonths: months, residualValue: residual });
      message.success(res.message);
      setEdit(null); load(); onChanged?.();
    } catch (e: any) { message.error(e.response?.data?.message || 'Không lưu được.'); } finally { setBusy(false); }
  };

  const perMonth = price && price > residual && months ? (price - residual) / months : 0;
  const missing = (rows ?? []).filter((r) => r.purchasePrice == null).length;

  return (
    <div className="bg-white p-6 rounded-lg border border-stone-200 shadow-xs space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-medium text-stone-900">Khấu hao xe của cơ sở</h3>
          <p className="text-xs text-stone-500 mt-0.5">
            Đường thẳng: (nguyên giá − giá trị còn lại) chia đều theo số tháng. Xe ký gửi là tài sản của chủ xe nên không tính.
            {missing > 0 && <span className="text-amber-700"> {missing} xe chưa nhập nguyên giá, lãi lỗ đang chưa trừ khấu hao của các xe này.</span>}
          </p>
        </div>
        <Button icon={<Download className="w-4 h-4" />} onClick={() => reportsApi.exportVehicles().catch(() => message.error('Không xuất được tệp.'))}>Xuất danh sách xe</Button>
      </div>
      <DataTable<DepreciationRow>
        dataSource={rows ?? []}
        loading={rows === null}
        rowKey="vehicleId"
        size="small"
        pagination={{ pageSize: 8 }}
        locale={{ emptyText: 'Cơ sở chưa có xe' }}
        columns={[
          { title: 'Xe', dataIndex: 'licensePlate', render: (p: string, r) => <span className="text-xs"><span className="font-mono font-medium">{p}</span><br /><span className="text-stone-500">{r.name}</span></span> },
          { title: 'Nguyên giá', dataIndex: 'purchasePrice', align: 'right' as const, render: (v?: number) => <span className="text-xs tabular-nums whitespace-nowrap">{v == null ? <span className="text-amber-700">Chưa nhập</span> : vnd(v)}</span> },
          { title: 'Bắt đầu', dataIndex: 'purchaseDate', render: (v?: string, r?: DepreciationRow) => <span className="text-xs tabular-nums whitespace-nowrap">{v ? `${dayjs(v).format('DD/MM/YYYY')} · ${r?.usefulLifeMonths} tháng` : '—'}</span> },
          { title: 'Tháng này', dataIndex: 'thisMonth', align: 'right' as const, render: (v: number) => <span className="text-xs tabular-nums whitespace-nowrap">{v ? vnd(v) : '—'}</span> },
          { title: 'Luỹ kế', dataIndex: 'accumulated', align: 'right' as const, render: (v: number) => <span className="text-xs tabular-nums whitespace-nowrap text-stone-500">{v ? vnd(v) : '—'}</span> },
          { title: 'Còn lại', dataIndex: 'bookValue', align: 'right' as const, render: (v?: number) => <span className="text-xs tabular-nums whitespace-nowrap font-medium">{vnd(v)}</span> },
          { title: '', key: 'act', render: (_: unknown, r) => <Button size="small" onClick={() => open(r)} aria-label={`Sửa khấu hao xe ${r.licensePlate}`}>{r.purchasePrice == null ? 'Nhập' : 'Sửa'}</Button> },
        ]}
      />

      <Modal open={edit !== null} title={`Khấu hao xe ${edit?.licensePlate ?? ''}`} onCancel={() => setEdit(null)} destroyOnHidden
        footer={[
          edit?.purchasePrice != null && <Button key="clear" danger onClick={() => save(true)} loading={busy}>Xoá thông số</Button>,
          <Button key="close" onClick={() => setEdit(null)}>Đóng</Button>,
          <Button key="ok" type="primary" onClick={() => save(false)} loading={busy}>Lưu</Button>,
        ]}>
        <div className="grid grid-cols-2 gap-3 py-2 text-sm">
          <div>
            <label htmlFor="dep-price" className="block text-xs font-medium text-stone-700 mb-1">Nguyên giá (đ)</label>
            <InputNumber id="dep-price" className="w-full" min={1} max={50_000_000_000} value={price} onChange={(v) => setPrice(v)} {...money} />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Bắt đầu khấu hao</label>
            <DatePicker className="w-full" format="DD/MM/YYYY" value={date} onChange={setDate} disabledDate={(d) => d.isAfter(dayjs(), 'day')} aria-label="Ngày bắt đầu khấu hao" />
          </div>
          <div>
            <label htmlFor="dep-months" className="block text-xs font-medium text-stone-700 mb-1">Số tháng khấu hao</label>
            <InputNumber id="dep-months" className="w-full" min={12} max={240} value={months} onChange={(v) => setMonths(v ?? 96)} />
          </div>
          <div>
            <label htmlFor="dep-residual" className="block text-xs font-medium text-stone-700 mb-1">Giá trị còn lại khi hết hạn (đ)</label>
            <InputNumber id="dep-residual" className="w-full" min={0} max={50_000_000_000} value={residual} onChange={(v) => setResidual(v ?? 0)} {...money} />
          </div>
          <p className="col-span-2 text-xs text-stone-500">
            Mỗi tháng khoảng <span className="tabular-nums font-medium text-stone-800">{vnd(perMonth)}</span>. Ô tô chở người thường khấu hao 6 đến 10 năm (72 đến 120 tháng).
          </p>
        </div>
      </Modal>
    </div>
  );
};
