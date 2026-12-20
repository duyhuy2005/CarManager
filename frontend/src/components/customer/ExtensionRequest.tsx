import React, { useState } from 'react';
import { Button, DatePicker, Input } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { rentalsApi } from '../../api';
import { message } from '../../antdStatic';
import type { Rental } from '../../types';

const utc = (v: string) => dayjs(/Z$|[+-]\d\d:\d\d$/.test(v) ? v : v + 'Z');

/** Khách xin thêm thời gian thuê; cơ sở báo số tiền thêm rồi gia hạn, hoặc từ chối có lý do */
export const ExtensionRequest: React.FC<{ rental: Rental; onSent: () => void }> = ({ rental, onSent }) => {
  const end = utc(rental.endDate);
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState<Dayjs | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  if (rental.extensionRequestedTo) {
    return (
      <div className="rounded-xl border border-sky-200 bg-sky-50 p-2.5 text-xs text-sky-900">
        Bạn đã xin gia hạn đến {utc(rental.extensionRequestedTo).format('HH:mm DD/MM/YYYY')}. Cơ sở sẽ báo số tiền thêm và xác nhận.
      </div>
    );
  }
  if (!open) {
    return <Button block className="h-10 rounded-xl text-xs" onClick={() => setOpen(true)}>Xin gia hạn thêm thời gian</Button>;
  }
  const send = async () => {
    if (!to || !to.isAfter(end)) { message.error('Chọn giờ trả mới sau giờ trả hiện tại.'); return; }
    setBusy(true);
    try {
      const res = await rentalsApi.requestExtension(rental.id, to.toISOString(), note.trim() || undefined);
      message.success(res.message);
      setOpen(false);
      onSent();
    } catch (e: any) {
      message.error(e.response?.data?.message || 'Không gửi được yêu cầu.');
    } finally { setBusy(false); }
  };
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs space-y-2">
      <p className="font-medium text-slate-800">Xin gia hạn (đang hẹn trả {end.format('HH:mm DD/MM')})</p>
      <DatePicker showTime={{ format: 'HH:mm', minuteStep: 15 }} format="HH:mm DD/MM/YYYY" className="w-full" value={to} onChange={setTo}
        placeholder="Muốn trả xe lúc" disabledDate={(d) => d.isBefore(end, 'day') || d.isAfter(end.add(30, 'day'), 'day')} />
      <Input maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ghi chú cho cơ sở (không bắt buộc)" aria-label="Ghi chú xin gia hạn" />
      <p className="text-slate-500">Tiền thêm tính theo giá ngày trên hợp đồng. Gia hạn chỉ có hiệu lực khi cơ sở xác nhận.</p>
      <div className="flex gap-2">
        <Button size="small" type="primary" loading={busy} onClick={send}>Gửi yêu cầu</Button>
        <Button size="small" onClick={() => setOpen(false)}>Đóng</Button>
      </div>
    </div>
  );
};
