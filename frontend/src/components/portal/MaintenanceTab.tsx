import React, { useCallback, useEffect, useState } from 'react';
import dayjs, { type Dayjs } from 'dayjs';
import { Button, DatePicker, Input, InputNumber, Modal, Select, Tag } from 'antd';
import { message } from '../../antdStatic';
import { DataTable } from './DataTable';
import { Wrench } from 'lucide-react';
import { vehiclesApi } from '../../api';
import type { MaintenanceRow } from '../../api';
import type { Vehicle } from '../../types';
import { physicalStatusLabel } from '../../vehicleStatus';

/** Mốc nhắc bảo dưỡng tính từ số km của lần bảo dưỡng gần nhất */
const SERVICE_INTERVAL_KM = 5000;
const REMIND_BEFORE_KM = 500;

const TYPE_LABEL: Record<string, string> = { Maintenance: 'Bảo dưỡng', Repair: 'Sửa chữa', Inspection: 'Đăng kiểm', Other: 'Khác' };
const STATUS_LABEL: Record<string, string> = { Scheduled: 'Đã lên lịch', InProgress: 'Đang làm', Completed: 'Hoàn thành', Cancelled: 'Đã huỷ' };
const STATUS_COLOR: Record<string, string> = { Scheduled: 'blue', InProgress: 'orange', Completed: 'green', Cancelled: 'default' };

const km = (n?: number | null) => (n == null ? '' : `${n.toLocaleString('vi-VN')} km`);
const vnd = (n?: number | null) => `${(n ?? 0).toLocaleString('vi-VN')} đ`;
const errorText = (err: any, fallback: string) => err.response?.data?.message || fallback;

interface Props {
  vehicles: Vehicle[];
  /** Tải lại dữ liệu chung của trang sau khi trạng thái xe đổi */
  onChanged: () => void;
}

export const MaintenanceTab: React.FC<Props> = ({ vehicles, onChanged }) => {
  const [rows, setRows] = useState<MaintenanceRow[]>([]);
  const [lastKm, setLastKm] = useState<Record<number, number>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [planOpen, setPlanOpen] = useState(false);
  const [vehicleId, setVehicleId] = useState<number>();
  const [type, setType] = useState(1);
  const [range, setRange] = useState<[Dayjs | null, Dayjs | null] | null>(null);
  const [reason, setReason] = useState('');
  const [provider, setProvider] = useState('');
  const [estimate, setEstimate] = useState<number | null>(null);

  const [finishing, setFinishing] = useState<MaintenanceRow | null>(null);
  const [actualCost, setActualCost] = useState<number | null>(null);
  const [serviceKm, setServiceKm] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [invoiceRef, setInvoiceRef] = useState('');
  const [paidByCash, setPaidByCash] = useState(false);

  const [cancelling, setCancelling] = useState<MaintenanceRow | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await vehiclesApi.getMaintenance();
      setRows(res.data);
      setLastKm(Object.fromEntries(res.lastServices.map((s) => [s.vehicleId, s.odometerKm])));
    } catch (err) {
      message.error(errorText(err, 'Không tải được lịch bảo dưỡng.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  /** Gửi một thao tác; thành công thì đóng hộp thoại và tải lại */
  const run = async (call: () => Promise<{ message: string }>, close: () => void) => {
    setSaving(true);
    try {
      const res = await call();
      message.success(res.message);
      close();
      await load();
      onChanged();
    } catch (err) {
      message.error(errorText(err, 'Không lưu được. Thử lại sau.'));
    } finally {
      setSaving(false);
    }
  };

  const openPlan = (forVehicle?: number) => {
    setVehicleId(forVehicle);
    setType(1);
    setRange([dayjs(), dayjs().add(1, 'day')]);
    setReason('');
    setProvider('');
    setEstimate(null);
    setPlanOpen(true);
  };

  const submitPlan = () => {
    if (!vehicleId || !range?.[0] || !range[1] || !reason.trim()) {
      message.error('Chọn xe, thời gian và nhập nội dung công việc.');
      return;
    }
    const [start, end] = range;
    run(() => vehiclesApi.scheduleMaintenance(vehicleId, {
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      blockType: type,
      reason: reason.trim(),
      serviceProvider: provider.trim() || undefined,
      estimatedCost: estimate ?? 0,
    }), () => setPlanOpen(false));
  };

  const openFinish = (r: MaintenanceRow) => {
    setFinishing(r);
    setActualCost(r.estimatedCost || null);
    setInvoiceRef('');
    setPaidByCash(false);
    setServiceKm(vehicles.find((v) => v.id === r.vehicleId)?.currentOdometerKm ?? null);
    setNote('');
  };

  const serviceState = (v: Vehicle): { text: string; due: boolean } => {
    const last = lastKm[v.id];
    if (last == null) return { text: 'Chưa có lần bảo dưỡng nào được ghi', due: false };
    const left = last + SERVICE_INTERVAL_KM - v.currentOdometerKm;
    if (left <= 0) return { text: `Quá mốc bảo dưỡng ${km(-left)}`, due: true };
    return { text: `Còn ${km(left)} đến mốc bảo dưỡng`, due: left <= REMIND_BEFORE_KM };
  };

  return (
    <div className="space-y-6">
      <section className="bg-white p-6 rounded-lg border border-stone-200 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-medium text-stone-900">Lịch bảo dưỡng và sửa chữa</h2>
            <p className="text-xs text-stone-500 mt-1">Xe trong xưởng không nhận đơn thuê đến khi bấm hoàn thành</p>
          </div>
          <Button type="primary" icon={<Wrench className="w-4 h-4" />} onClick={() => openPlan()}>Lên lịch</Button>
        </div>
        <DataTable<MaintenanceRow>
          size="small"
          rowKey="id"
          loading={loading}
          dataSource={rows}
          scroll={{ x: 900 }}
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          locale={{ emptyText: 'Chưa có lịch nào' }}
          columns={[
            { title: 'Xe', render: (_, r) => <div><div className="font-medium">{r.vehicleName}</div><span className="cr-plate">{r.licensePlate}</span></div> },
            { title: 'Công việc', render: (_, r) => <div><div>{r.reason}</div><div className="text-xs text-stone-500">{TYPE_LABEL[r.blockType] ?? r.blockType}{r.serviceProvider ? ` · ${r.serviceProvider}` : ''}</div></div> },
            { title: 'Thời gian', render: (_, r) => `${dayjs(r.startTime).format('HH:mm DD/MM')} đến ${dayjs(r.endTime).format('HH:mm DD/MM/YYYY')}` },
            { title: 'Chi phí', align: 'right', render: (_, r) => (r.status === 'Completed' ? vnd(r.actualCost) : `Dự kiến ${vnd(r.estimatedCost)}`) },
            {
              title: 'Trạng thái',
              render: (_, r) => {
                const late = (r.status === 'Scheduled' || r.status === 'InProgress') && dayjs(r.endTime).isBefore(dayjs());
                return <Tag color={late ? 'red' : STATUS_COLOR[r.status]}>{late ? (r.status === 'Scheduled' ? 'Quá lịch, chưa làm' : 'Quá giờ hẹn xong') : STATUS_LABEL[r.status]}</Tag>;
              },
            },
            {
              title: 'Thao tác',
              render: (_, r) => (r.status === 'Scheduled' || r.status === 'InProgress') && (
                <div className="flex flex-wrap gap-2">
                  {r.status === 'Scheduled' && dayjs(r.endTime).isAfter(dayjs()) && (
                    <Button size="small" disabled={saving} onClick={() => run(() => vehiclesApi.startMaintenance(r.id), () => undefined)}>Vào xưởng</Button>
                  )}
                  {r.status === 'InProgress' && <Button size="small" type="primary" onClick={() => openFinish(r)}>Hoàn thành</Button>}
                  <Button size="small" onClick={() => { setCancelling(r); setCancelReason(''); }}>Huỷ lịch</Button>
                </div>
              ),
            },
          ]}
        />
      </section>

      <section className="bg-white p-6 rounded-lg border border-stone-200 space-y-4">
        <div>
          <h2 className="text-lg font-medium text-stone-900">Mốc bảo dưỡng theo số km</h2>
          <p className="text-xs text-stone-500 mt-1">Nhắc mỗi {km(SERVICE_INTERVAL_KM)}, tính từ lần bảo dưỡng gần nhất đã ghi</p>
        </div>
        <DataTable<Vehicle>
          size="small"
          rowKey="id"
          dataSource={[...vehicles].sort((a, b) => Number(serviceState(b).due) - Number(serviceState(a).due))}
          scroll={{ x: 700 }}
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          columns={[
            { title: 'Xe', render: (_, v) => <span className="font-medium">{v.make} {v.model}</span> },
            { title: 'Biển số', render: (_, v) => <span className="cr-plate">{v.licensePlate}</span> },
            { title: 'Số km', align: 'right', render: (_, v) => km(v.currentOdometerKm) },
            { title: 'Trạng thái', render: (_, v) => physicalStatusLabel(v.physicalStatus) },
            { title: 'Mốc tiếp theo', render: (_, v) => { const s = serviceState(v); return <span className={s.due ? 'text-red-700 font-medium' : 'text-stone-600'}>{s.text}</span>; } },
            { title: '', render: (_, v) => <Button size="small" onClick={() => openPlan(v.id)}>Lên lịch</Button> },
          ]}
        />
      </section>

      <Modal title="Lên lịch bảo dưỡng, sửa chữa" open={planOpen} onCancel={() => setPlanOpen(false)} onOk={submitPlan} confirmLoading={saving} okText="Lưu lịch" cancelText="Đóng">
        <div className="space-y-3 py-2 text-sm">
          <div>
            <label htmlFor="mt-vehicle" className="block mb-1">Xe</label>
            <Select id="mt-vehicle" className="w-full" showSearch optionFilterProp="label" placeholder="Chọn xe" value={vehicleId} onChange={setVehicleId}
              options={vehicles.filter((v) => v.physicalStatus !== 'Decommissioned').map((v) => ({ value: v.id, label: `${v.make} ${v.model} (${v.licensePlate})` }))} />
          </div>
          <div>
            <label htmlFor="mt-type" className="block mb-1">Loại</label>
            <Select id="mt-type" className="w-full" value={type} onChange={setType} options={[{ value: 1, label: 'Bảo dưỡng' }, { value: 2, label: 'Sửa chữa' }, { value: 3, label: 'Đăng kiểm' }, { value: 4, label: 'Khác' }]} />
          </div>
          <div>
            <label htmlFor="mt-range" className="block mb-1">Từ giờ đến giờ dự kiến xong</label>
            <DatePicker.RangePicker id={{ start: 'mt-range' }} className="w-full" showTime={{ format: 'HH:mm' }} format="HH:mm DD/MM/YYYY" value={range} onChange={setRange} />
          </div>
          <div>
            <label htmlFor="mt-reason" className="block mb-1">Nội dung</label>
            <Input id="mt-reason" maxLength={200} placeholder="Thay dầu, lọc gió, kiểm tra phanh" value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <div>
            <label htmlFor="mt-provider" className="block mb-1">Gara (không bắt buộc)</label>
            <Input id="mt-provider" maxLength={150} value={provider} onChange={(e) => setProvider(e.target.value)} />
          </div>
          <div>
            <label htmlFor="mt-estimate" className="block mb-1">Chi phí dự kiến (đ)</label>
            <InputNumber id="mt-estimate" className="w-full" min={0} value={estimate} onChange={setEstimate} />
          </div>
        </div>
      </Modal>

      <Modal title={`Hoàn thành: ${finishing?.vehicleName ?? ''}`} open={!!finishing} onCancel={() => setFinishing(null)} confirmLoading={saving} okText="Xe đã xong" cancelText="Đóng"
        okButtonProps={{ disabled: actualCost == null || serviceKm == null || (actualCost > 0 && invoiceRef.trim().length < 3) }}
        onOk={() => finishing && run(() => vehiclesApi.completeMaintenance(finishing.id, { actualCost, odometerKm: serviceKm, note, invoiceRef: invoiceRef.trim() || undefined, paidByCash }), () => setFinishing(null))}>
        <div className="space-y-3 py-2 text-sm">
          <div>
            <label htmlFor="mt-cost" className="block mb-1">Chi phí thực tế (đ)</label>
            <InputNumber id="mt-cost" className="w-full" min={0} value={actualCost} onChange={setActualCost} />
          </div>
          {(actualCost ?? 0) > 0 && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="mt-invoice" className="block mb-1">Số hoá đơn hoặc phiếu chi</label>
                <Input id="mt-invoice" maxLength={100} value={invoiceRef} onChange={(e) => setInvoiceRef(e.target.value)} />
              </div>
              <div>
                <label className="block mb-1">Trả bằng</label>
                <Select className="w-full" value={paidByCash ? 'cash' : 'bank'} onChange={(v) => setPaidByCash(v === 'cash')} options={[{ value: 'bank', label: 'Chuyển khoản' }, { value: 'cash', label: 'Tiền mặt' }]} />
              </div>
              <p className="col-span-2 text-xs text-stone-500">Khoản này tự ghi vào sổ chi của cơ sở.</p>
            </div>
          )}
          <div>
            <label htmlFor="mt-km" className="block mb-1">Số km trên đồng hồ</label>
            <InputNumber id="mt-km" className="w-full" min={0} value={serviceKm} onChange={setServiceKm} />
          </div>
          <div>
            <label htmlFor="mt-note" className="block mb-1">Ghi chú (không bắt buộc)</label>
            <Input id="mt-note" maxLength={400} placeholder="Phụ tùng đã thay, việc đã làm" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        </div>
      </Modal>

      <Modal title={`Huỷ lịch: ${cancelling?.vehicleName ?? ''}`} open={!!cancelling} onCancel={() => setCancelling(null)} confirmLoading={saving} okText="Huỷ lịch" cancelText="Đóng"
        okButtonProps={{ danger: true, disabled: cancelReason.trim().length < 5 }}
        onOk={() => cancelling && run(() => vehiclesApi.cancelMaintenance(cancelling.id, cancelReason), () => setCancelling(null))}>
        <div className="py-2 text-sm">
          <label htmlFor="mt-cancel" className="block mb-1">Lý do huỷ (ít nhất 5 ký tự)</label>
          <Input id="mt-cancel" maxLength={200} value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
        </div>
      </Modal>
    </div>
  );
};
