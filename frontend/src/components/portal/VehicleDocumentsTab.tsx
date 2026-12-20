import React, { useMemo, useState } from 'react';
import dayjs, { type Dayjs } from 'dayjs';
import { Button, DatePicker, Input, Modal, Select, Tag } from 'antd';
import { message, modal } from '../../antdStatic';
import { DataTable } from './DataTable';
import { FilePlus2 } from 'lucide-react';
import { vehicleDocumentsApi } from '../../api';
import type { VehicleDocumentRow, VehicleDocumentType } from '../../api';
import type { Vehicle } from '../../types';
import { currentDocument, docState, pendingDocument, DOC_TYPE_ID, DOC_TYPE_LABEL } from '../../vehicleDocuments';

const errorText = (err: any, fallback: string) => err.response?.data?.message || fallback;
const date = (d: string) => dayjs(d).format('DD/MM/YYYY');
const TYPES = Object.keys(DOC_TYPE_LABEL) as VehicleDocumentType[];

interface Props {
  vehicles: Vehicle[];
  documents: VehicleDocumentRow[];
  isAdmin: boolean;
  onChanged: () => Promise<void>;
}

export const VehicleDocumentsTab: React.FC<Props> = ({ vehicles, documents, isAdmin, onChanged }) => {
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const [vehicleId, setVehicleId] = useState<number>();
  const [type, setType] = useState<VehicleDocumentType>('Inspection');
  const [number, setNumber] = useState('');
  const [expiry, setExpiry] = useState<Dayjs | null>(null);
  const [scan, setScan] = useState<File | null>(null);
  const [voiding, setVoiding] = useState<VehicleDocumentRow | null>(null);
  const [voidReason, setVoidReason] = useState('');

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const worst = (v: Vehicle) => Math.min(...(['Inspection', 'CivilInsurance'] as const).map((t) => currentDocument(documents, v.id, t)?.daysLeft ?? 99999));
    return vehicles
      .filter((v) => v.physicalStatus !== 'Decommissioned')
      .filter((v) => !q || `${v.make} ${v.model} ${v.licensePlate}`.toLowerCase().includes(q))
      .sort((a, b) => worst(a) - worst(b));
  }, [vehicles, documents, search]);

  const run = async (call: () => Promise<{ message: string }>, close?: () => void) => {
    setSaving(true);
    try {
      const res = await call();
      message.success(res.message);
      close?.();
      await onChanged();
    } catch (err) {
      message.error(errorText(err, 'Không lưu được. Thử lại sau.'));
    } finally {
      setSaving(false);
    }
  };

  const openAdd = (forVehicle?: number, forType: VehicleDocumentType = 'Inspection') => {
    setVehicleId(forVehicle);
    setType(forType);
    setNumber('');
    setExpiry(null);
    setScan(null);
    setAdding(true);
  };

  const submit = () => {
    if (!vehicleId || !expiry) {
      message.error('Chọn xe và nhập ngày hết hạn ghi trên giấy tờ.');
      return;
    }
    if (!isAdmin && !scan) {
      message.error('Đính kèm bản scan để quản trị viên đối chiếu và xác nhận.');
      return;
    }
    run(() => vehicleDocumentsApi.add({ vehicleId, documentType: DOC_TYPE_ID[type], documentNumber: number.trim(), expiryDate: expiry.format('YYYY-MM-DD'), scan }), () => setAdding(false));
  };

  const openScan = async (id: number) => {
    try {
      await vehicleDocumentsApi.openScan(id);
    } catch {
      message.error('Không mở được bản scan. Tệp bị mất hoặc đã bị thay đổi so với lúc lưu.');
    }
  };

  const docCell = (v: Vehicle, t: VehicleDocumentType) => {
    const doc = currentDocument(documents, v.id, t);
    const state = docState(doc, t);
    const pending = pendingDocument(documents, v.id, t);
    return (
      <div className="space-y-1">
        <Tag className="m-0" color={state.color}>{state.text}</Tag>
        {pending && <Tag className="m-0" color="gold">Bản mới chờ duyệt</Tag>}
        {doc && <div className="text-xs text-stone-500">Đến {date(doc.expiryDate)}</div>}
        <Button type="link" size="small" className="px-0" onClick={() => openAdd(v.id, t)}>{doc ? 'Gia hạn' : 'Thêm'}</Button>
      </div>
    );
  };

  return (
    <section className="bg-white p-6 rounded-lg border border-stone-200 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-medium text-stone-900">Đăng kiểm và bảo hiểm xe</h2>
          <p className="text-xs text-stone-500 mt-1">Thiếu đăng kiểm hoặc bảo hiểm bắt buộc, hay hết hạn trước ngày trả xe, thì xe không nhận đơn và không giao được. Nhắc trước 30 ngày.</p>
        </div>
        <div className="flex gap-3">
          <Input aria-label="Tìm xe" placeholder="Tên xe, biển số" value={search} onChange={(e) => setSearch(e.target.value)} className="w-48" />
          <Button type="primary" icon={<FilePlus2 className="w-4 h-4" />} onClick={() => openAdd()}>Thêm giấy tờ</Button>
        </div>
      </div>

      <DataTable<Vehicle>
        size="small"
        rowKey="id"
        dataSource={rows}
        scroll={{ x: 800 }}
        pagination={{ pageSize: 12, hideOnSinglePage: true }}
        columns={[
          { title: 'Xe', render: (_, v) => <div><div className="font-medium">{v.make} {v.model}</div><span className="cr-plate">{v.licensePlate}</span></div> },
          ...TYPES.map((t) => ({ title: DOC_TYPE_LABEL[t], render: (_: unknown, v: Vehicle) => docCell(v, t) })),
        ]}
        expandable={{
          rowExpandable: (v) => documents.some((d) => d.vehicleId === v.id),
          expandedRowRender: (v) => (
            <ul className="divide-y divide-stone-100 text-sm">
              {documents.filter((d) => d.vehicleId === v.id).map((d) => (
                <li key={d.id} className="py-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="w-44">{DOC_TYPE_LABEL[d.documentType]}</span>
                  <span className={d.voidedAt ? 'line-through text-stone-400' : ''}>Hạn {date(d.expiryDate)}</span>
                  {d.documentNumber && <span className="text-stone-500">Số {d.documentNumber}</span>}
                  {d.note && <span className="text-stone-500">{d.note}</span>}
                  {d.voidedAt && <span className="text-stone-500">Đã huỷ: {d.voidReason}</span>}
                  {!d.voidedAt && !d.verifiedAt && <Tag className="m-0" color="gold">Chờ quản trị viên xác nhận</Tag>}
                  <span className="flex gap-2 ml-auto">
                    {d.hasScan && <Button size="small" onClick={() => openScan(d.id)}>Xem scan</Button>}
                    {!d.hasScan && !d.voidedAt && (
                      <label className="ant-btn ant-btn-default ant-btn-sm cursor-pointer inline-flex items-center border border-stone-300 rounded px-2 text-sm focus-within:outline focus-within:outline-2">
                        Tải bản scan
                        <input type="file" accept=".pdf,.jpg,.jpeg,.png" className="sr-only" disabled={saving}
                          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) run(() => vehicleDocumentsApi.attachScan(d.id, f)); }} />
                      </label>
                    )}
                    {isAdmin && !d.voidedAt && !d.verifiedAt && (
                      <Button size="small" type="primary" disabled={saving || !d.hasScan} title={d.hasScan ? undefined : 'Cần bản scan để đối chiếu'}
                        onClick={() => modal.confirm({
                          title: 'Xác nhận giấy tờ này',
                          content: `Bạn đã mở bản scan và đối chiếu: ${DOC_TYPE_LABEL[d.documentType]}, hạn ${date(d.expiryDate)}. Sau khi xác nhận, xe được tính là đủ giấy tờ.`,
                          okText: 'Xác nhận', cancelText: 'Để sau',
                          onOk: () => run(() => vehicleDocumentsApi.verify(d.id)),
                        })}>Xác nhận</Button>
                    )}
                    {isAdmin && !d.voidedAt && <Button size="small" onClick={() => { setVoiding(d); setVoidReason(''); }}>Huỷ bản ghi</Button>}
                  </span>
                </li>
              ))}
            </ul>
          ),
        }}
      />

      <Modal title="Thêm giấy tờ xe" open={adding} onCancel={() => setAdding(false)} onOk={submit} confirmLoading={saving} okText="Lưu" cancelText="Đóng">
        <div className="space-y-3 py-2 text-sm">
          <div>
            <label htmlFor="vd-vehicle" className="block mb-1">Xe</label>
            <Select id="vd-vehicle" className="w-full" showSearch optionFilterProp="label" placeholder="Chọn xe" value={vehicleId} onChange={setVehicleId}
              options={vehicles.map((v) => ({ value: v.id, label: `${v.make} ${v.model} (${v.licensePlate})` }))} />
          </div>
          <div>
            <label htmlFor="vd-type" className="block mb-1">Loại giấy tờ</label>
            <Select id="vd-type" className="w-full" value={type} onChange={setType} options={TYPES.map((t) => ({ value: t, label: DOC_TYPE_LABEL[t] }))} />
          </div>
          <div>
            <label htmlFor="vd-expiry" className="block mb-1">Ngày hết hạn ghi trên giấy tờ</label>
            <DatePicker id="vd-expiry" className="w-full" format="DD/MM/YYYY" value={expiry} onChange={setExpiry} />
          </div>
          <div>
            <label htmlFor="vd-number" className="block mb-1">Số giấy tờ (không bắt buộc)</label>
            <Input id="vd-number" maxLength={60} value={number} onChange={(e) => setNumber(e.target.value)} />
          </div>
          <div>
            <label htmlFor="vd-scan" className="block mb-1">Bản scan PDF, JPG hoặc PNG, tối đa 10 MB {isAdmin ? '(có thể bổ sung sau)' : '(bắt buộc; quản trị viên xác nhận xong mới tính là đủ giấy tờ)'}</label>
            <input key={String(adding)} id="vd-scan" type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setScan(e.target.files?.[0] ?? null)} />
          </div>
        </div>
      </Modal>

      <Modal title="Huỷ bản ghi nhập sai" open={!!voiding} onCancel={() => setVoiding(null)} confirmLoading={saving} okText="Huỷ bản ghi" cancelText="Đóng"
        okButtonProps={{ danger: true, disabled: voidReason.trim().length < 5 }}
        onOk={() => voiding && run(() => vehicleDocumentsApi.voidDocument(voiding.id, voidReason), () => setVoiding(null))}>
        <div className="py-2 text-sm">
          <label htmlFor="vd-void" className="block mb-1">Lý do (ít nhất 5 ký tự)</label>
          <Input id="vd-void" maxLength={300} value={voidReason} onChange={(e) => setVoidReason(e.target.value)} />
        </div>
      </Modal>
    </section>
  );
};
