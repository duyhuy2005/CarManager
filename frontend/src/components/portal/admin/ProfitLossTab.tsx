import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Button, DatePicker, Input, InputNumber, Modal, Select, Tag } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { Download, Plus } from 'lucide-react';
import { DepreciationPanel } from './DepreciationPanel';
import { expensesApi, reportsApi, type ExpenseRow, type ProfitLoss } from '../../../api';
import { message } from '../../../antdStatic';
import { DataTable } from '../DataTable';
import type { Vehicle } from '../../../types';

const vnd = (v?: number) => `${Math.round(v ?? 0).toLocaleString('vi-VN')} đ`;
const utc = (v: string) => dayjs(v.endsWith('Z') ? v : v + 'Z');
const CATEGORIES: [number, string][] = [[1, 'Bảo dưỡng'], [2, 'Sửa chữa, phụ tùng'], [3, 'Đăng kiểm, phí đường bộ'], [4, 'Bảo hiểm'], [6, 'Vệ sinh xe'], [9, 'Chi phí khác']];
const CATEGORY_NAME: Record<string, string> = { Maintenance: 'Bảo dưỡng', Repair: 'Sửa chữa, phụ tùng', Inspection: 'Đăng kiểm, phí đường bộ', Insurance: 'Bảo hiểm', PartnerPayout: 'Chi trả chủ xe', Cleaning: 'Vệ sinh xe', Other: 'Chi phí khác' };

const emptyForm = { category: 1, amount: null as number | null, paymentMethod: 2, referenceCode: '', description: '', vehicleId: undefined as number | undefined, expenseDate: dayjs() };

/** Lãi lỗ theo kỳ: doanh thu − phần chủ xe − chi phí; dòng tiền; kết quả từng xe; sổ chi có chứng từ */
export const ProfitLossTab: React.FC<{ vehicles: Vehicle[] }> = ({ vehicles }) => {
  const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs().startOf('month'), dayjs()]);
  const [pl, setPl] = useState<ProfitLoss | null>(null);
  const [expenses, setExpenses] = useState<ExpenseRow[] | null>(null);
  const [showVoided, setShowVoided] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [voiding, setVoiding] = useState<ExpenseRow | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [busy, setBusy] = useState(false);

  const from = range[0].format('YYYY-MM-DD');
  const to = range[1].format('YYYY-MM-DD');
  const load = useCallback(() => {
    reportsApi.getProfitLoss(from, to).then(setPl).catch((e) => { setPl(null); message.error(e.response?.data?.message || 'Không tải được báo cáo lãi lỗ.'); });
    expensesApi.list({ from, to, includeVoided: showVoided }).then((r) => setExpenses(r.data)).catch(() => { setExpenses([]); message.error('Không tải được sổ chi.'); });
  }, [from, to, showVoided]);
  useEffect(() => { load(); }, [load]);

  const addProblem = (): string | null => {
    if (!form.amount || form.amount <= 0) return 'Nhập số tiền chi.';
    if (form.referenceCode.trim().length < 3) return 'Nhập số hoá đơn, UNC hoặc phiếu chi.';
    if (form.description.trim().length < 5) return 'Nhập nội dung chi ít nhất 5 ký tự.';
    return null;
  };
  const submitAdd = async () => {
    const p = addProblem();
    if (p) { message.error(p); return; }
    setBusy(true);
    try {
      const res = await expensesApi.create({ ...form, amount: form.amount!, referenceCode: form.referenceCode.trim(), description: form.description.trim(), expenseDate: form.expenseDate.format('YYYY-MM-DD') });
      message.success(res.message);
      setAddOpen(false); setForm(emptyForm); load();
    } catch (e: any) { message.error(e.response?.data?.message || 'Không ghi được khoản chi.'); } finally { setBusy(false); }
  };
  const submitVoid = async () => {
    if (!voiding) return;
    if (voidReason.trim().length < 10) { message.error('Nhập lý do huỷ ít nhất 10 ký tự.'); return; }
    setBusy(true);
    try {
      const res = await expensesApi.void(voiding.id, voidReason.trim());
      message.success(res.message);
      setVoiding(null); setVoidReason(''); load();
    } catch (e: any) { message.error(e.response?.data?.message || 'Không huỷ được.'); } finally { setBusy(false); }
  };

  const Row = ({ label, value, strong, minus }: { label: string; value?: number; strong?: boolean; minus?: boolean }) => (
    <div className={`flex justify-between py-1.5 ${strong ? 'border-t border-stone-200 font-medium text-stone-900' : 'text-stone-700'}`}>
      <span>{label}</span><span className="tabular-nums">{minus && (value ?? 0) > 0 ? '−' : ''}{vnd(value)}</span>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-lg border border-stone-200 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-medium text-stone-900">Báo cáo lãi lỗ</h2>
            <p className="text-xs text-stone-500 mt-0.5">Lãi = doanh thu − phần chủ xe ký gửi − chi phí vận hành có chứng từ − khấu hao xe cơ sở. Tính theo ngày thu, chi tiền. Cọc giữ hộ không tính.</p>
          </div>
          <div className="flex flex-wrap gap-2">
          <Button icon={<Download className="w-4 h-4" />} onClick={() => reportsApi.exportProfitLoss(from, to).catch(() => message.error('Không xuất được tệp.'))}>Xuất Excel</Button>
          <DatePicker.RangePicker value={range} format="DD/MM/YYYY" allowClear={false} aria-label="Kỳ báo cáo"
            onChange={(v) => v?.[0] && v?.[1] && setRange([v[0], v[1]])}
            presets={[
              { label: 'Tháng này', value: [dayjs().startOf('month'), dayjs()] },
              { label: 'Tháng trước', value: [dayjs().subtract(1, 'month').startOf('month'), dayjs().subtract(1, 'month').endOf('month')] },
              { label: 'Quý này', value: [dayjs().startOf('month').subtract(dayjs().month() % 3, 'month'), dayjs()] },
              { label: 'Năm nay', value: [dayjs().startOf('year'), dayjs()] },
            ]} />
          </div>
        </div>
        {pl && pl.partnerPayable.draftSettlements > 0 && (
          <Alert type="info" showIcon title={`${pl.partnerPayable.draftSettlements} bảng đối soát chủ xe đang chờ chốt. Phần chủ xe đã tính theo tỷ lệ trên từng đơn.`} />
        )}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          <div className="lg:col-span-3 p-4 rounded-lg border border-stone-200 text-sm">
            <Row label="Tiền thuê xe" value={pl?.revenue.rent} />
            <Row label="Phụ phí, bồi thường, cọc bị trừ" value={pl?.revenue.fees} />
            <Row label="Tổng doanh thu" value={pl?.revenue.total} strong />
            <Row label="Phần chia chủ xe ký gửi" value={pl?.partnerShare} minus />
            <Row label="Bồi thường hư hỏng xe ký gửi (trả chủ xe)" value={pl?.partnerDamage} minus />
            {(pl?.expenses ?? []).map((e) => <Row key={e.category} label={`${e.name} (${e.count} khoản)`} value={e.amount} minus />)}
            {pl && pl.expenses.length === 0 && <div className="py-1.5 text-stone-500">Chưa ghi khoản chi nào trong kỳ</div>}
            <Row label="Khấu hao xe của cơ sở" value={pl?.depreciation} minus />
            {pl && pl.missingPurchasePrice.length > 0 && (
              <div className="py-1 text-xs text-amber-700">Chưa trừ khấu hao của {pl.missingPurchasePrice.length} xe chưa nhập nguyên giá: {pl.missingPurchasePrice.join(', ')}</div>
            )}
            <div className={`flex justify-between pt-2 mt-1 border-t-2 border-stone-300 text-base font-medium ${(pl?.profit ?? 0) < 0 ? 'text-red-700' : 'text-brand-700'}`}>
              <span>{(pl?.profit ?? 0) < 0 ? 'Lỗ trong kỳ' : 'Lãi trong kỳ'}</span><span className="tabular-nums">{vnd(pl?.profit)}</span>
            </div>
          </div>
          <div className="lg:col-span-2 p-4 rounded-lg bg-stone-50 border border-stone-200 text-sm space-y-1">
            <div className="text-xs font-medium text-stone-500 mb-1">Dòng tiền thật trong kỳ</div>
            <Row label="Tiền vào (thuê, phí, cọc)" value={pl?.cash.cashIn} />
            <Row label="Hoàn cọc" value={pl?.cash.depositRefunds} minus />
            <Row label="Chi trả chủ xe" value={pl?.cash.partnerPayouts} minus />
            <Row label="Chi phí vận hành" value={pl?.operatingCost} minus />
            <Row label="Chênh lệch thu chi" value={pl?.cash.net} strong />
            <div className="text-xs text-stone-500 pt-2">Còn nợ chủ xe (đã chốt, chưa trả): <span className="tabular-nums font-medium text-stone-800">{vnd(pl?.partnerPayable.confirmedUnpaid)}</span></div>
          </div>
        </div>
      </div>

      <div className="bg-white p-6 rounded-lg border border-stone-200 shadow-xs space-y-4">
        <h3 className="text-base font-medium text-stone-900">Kết quả từng xe trong kỳ</h3>
        <DataTable
          dataSource={pl?.byVehicle ?? []}
          loading={pl === null}
          rowKey="vehicleId"
          size="small"
          pagination={{ pageSize: 10 }}
          locale={{ emptyText: 'Không xe nào có thu hoặc chi trong kỳ' }}
          columns={[
            { title: 'Xe', dataIndex: 'licensePlate', render: (p: string, r) => <span className="text-xs"><span className="font-mono font-medium">{p}</span> {r.partner && <Tag className="ml-1">Ký gửi</Tag>}<br /><span className="text-stone-500">{r.name}</span></span> },
            { title: 'Chuyến', dataIndex: 'trips', align: 'right' as const, render: (v: number) => <span className="text-xs tabular-nums">{v}</span> },
            { title: 'Doanh thu', dataIndex: 'revenue', align: 'right' as const, render: (v: number) => <span className="text-xs tabular-nums">{vnd(v)}</span> },
            { title: 'Phần chủ xe', dataIndex: 'partnerShare', align: 'right' as const, render: (v: number) => <span className="text-xs tabular-nums text-stone-500">{v ? `−${vnd(v)}` : '—'}</span> },
            { title: 'Chi phí', dataIndex: 'cost', align: 'right' as const, render: (v: number) => <span className="text-xs tabular-nums text-stone-500">{v ? `−${vnd(v)}` : '—'}</span> },
            { title: 'Khấu hao', dataIndex: 'depreciation', align: 'right' as const, render: (v: number) => <span className="text-xs tabular-nums text-stone-500">{v ? `−${vnd(v)}` : '—'}</span> },
            { title: 'Lãi', dataIndex: 'profit', align: 'right' as const, render: (v: number) => <span className={`text-xs tabular-nums font-medium ${v < 0 ? 'text-red-700' : 'text-stone-900'}`}>{vnd(v)}</span> },
          ]}
        />
      </div>

      <DepreciationPanel onChanged={load} />

      <div className="bg-white p-6 rounded-lg border border-stone-200 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-medium text-stone-900">Sổ chi của cơ sở</h3>
            <p className="text-xs text-stone-500 mt-0.5">Bảo dưỡng hoàn thành và chi trả chủ xe tự ghi vào đây. Ghi sai thì huỷ kèm lý do rồi ghi lại, không sửa số.</p>
          </div>
          <div className="flex gap-2">
            <Button onClick={() => setShowVoided((v) => !v)}>{showVoided ? 'Ẩn khoản đã huỷ' : 'Hiện khoản đã huỷ'}</Button>
            <Button type="primary" icon={<Plus className="w-4 h-4" />} onClick={() => setAddOpen(true)}>Ghi khoản chi</Button>
          </div>
        </div>
        <DataTable
          dataSource={expenses ?? []}
          loading={expenses === null}
          rowKey="id"
          size="small"
          pagination={{ pageSize: 10 }}
          locale={{ emptyText: 'Chưa có khoản chi trong kỳ' }}
          columns={[
            { title: 'Ngày chi', dataIndex: 'expenseDate', render: (v: string, r: ExpenseRow) => <span className="text-xs tabular-nums">{utc(v).format('DD/MM/YYYY')}<br /><span className="font-mono text-stone-500">{r.expenseCode}</span></span> },
            { title: 'Loại', dataIndex: 'category', render: (c: string) => <span className="text-xs">{CATEGORY_NAME[c] ?? c}</span> },
            { title: 'Nội dung', dataIndex: 'description', render: (d: string, r: ExpenseRow) => <span className="text-xs">{d}{r.licensePlate ? <span className="text-stone-500"> · {r.licensePlate}</span> : null}{r.voidedAt ? <><br /><span className="text-red-700">Đã huỷ: {r.voidReason}</span></> : null}</span> },
            { title: 'Chứng từ', dataIndex: 'referenceCode', render: (c: string, r: ExpenseRow) => <span className="text-xs"><span className="font-mono">{c}</span><br /><span className="text-stone-500">{r.paymentMethod === 'Cash' ? 'Tiền mặt' : 'Chuyển khoản'} · {r.recordedBy}</span></span> },
            { title: 'Số tiền', dataIndex: 'amount', align: 'right' as const, render: (v: number, r: ExpenseRow) => <span className={`text-xs tabular-nums font-medium ${r.voidedAt ? 'line-through text-stone-400' : ''}`}>{vnd(v)}</span> },
            { title: '', key: 'act', render: (_: unknown, r: ExpenseRow) => !r.voidedAt && r.category !== 'PartnerPayout'
              ? <Button size="small" danger onClick={() => { setVoiding(r); setVoidReason(''); }}>Huỷ chứng từ</Button> : null },
          ]}
        />
      </div>

      <Modal open={addOpen} title="Ghi khoản chi" onCancel={() => setAddOpen(false)} onOk={submitAdd} confirmLoading={busy} okText="Ghi vào sổ" cancelText="Đóng">
        <div className="grid grid-cols-2 gap-3 py-2 text-sm">
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Loại chi</label>
            <Select className="w-full" value={form.category} onChange={(v) => setForm({ ...form, category: v })} options={CATEGORIES.map(([v, l]) => ({ value: v, label: l }))} />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Ngày chi</label>
            <DatePicker className="w-full" format="DD/MM/YYYY" allowClear={false} value={form.expenseDate} disabledDate={(d) => d.isAfter(dayjs(), 'day') || d.isBefore(dayjs().subtract(1, 'year'), 'day')}
              onChange={(d) => d && setForm({ ...form, expenseDate: d })} />
          </div>
          <div>
            <label htmlFor="ex-amount" className="block text-xs font-medium text-stone-700 mb-1">Số tiền (đ)</label>
            <InputNumber id="ex-amount" className="w-full" min={1} max={1_000_000_000} value={form.amount} onChange={(v) => setForm({ ...form, amount: v })}
              formatter={(v) => `${v ?? ''}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')} parser={(v) => Number((v ?? '').replace(/\./g, ''))} />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Hình thức</label>
            <Select className="w-full" value={form.paymentMethod} onChange={(v) => setForm({ ...form, paymentMethod: v })} options={[{ value: 2, label: 'Chuyển khoản' }, { value: 1, label: 'Tiền mặt' }]} />
          </div>
          <div>
            <label htmlFor="ex-ref" className="block text-xs font-medium text-stone-700 mb-1">Số hoá đơn, UNC hoặc phiếu chi</label>
            <Input id="ex-ref" maxLength={100} value={form.referenceCode} onChange={(e) => setForm({ ...form, referenceCode: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Xe (nếu chi cho một xe)</label>
            <Select className="w-full" allowClear showSearch optionFilterProp="label" placeholder="Không gắn xe" value={form.vehicleId} onChange={(v) => setForm({ ...form, vehicleId: v })}
              options={vehicles.map((v) => ({ value: v.id, label: v.licensePlate }))} />
          </div>
          <div className="col-span-2">
            <label htmlFor="ex-desc" className="block text-xs font-medium text-stone-700 mb-1">Nội dung chi</label>
            <Input.TextArea id="ex-desc" rows={2} maxLength={500} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
        </div>
      </Modal>

      <Modal open={voiding !== null} title={`Huỷ chứng từ ${voiding?.expenseCode ?? ''}`} onCancel={() => setVoiding(null)} onOk={submitVoid} confirmLoading={busy}
        okText="Huỷ chứng từ" okButtonProps={{ danger: true }} cancelText="Đóng">
        <div className="space-y-2 py-2 text-sm">
          <p className="text-stone-600">Khoản {vnd(voiding?.amount)} sẽ không còn tính vào chi phí. Dòng này vẫn được giữ lại trong sổ cùng lý do huỷ.</p>
          <label htmlFor="ex-void" className="block text-xs font-medium text-stone-700">Lý do huỷ</label>
          <Input.TextArea id="ex-void" rows={3} maxLength={500} showCount value={voidReason} onChange={(e) => setVoidReason(e.target.value)} />
        </div>
      </Modal>
    </div>
  );
};
