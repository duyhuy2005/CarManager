import React, { useState } from 'react';
import { Button, DatePicker, Input, Select } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { rentalsApi } from '../../../api';
import { message, modal } from '../../../antdStatic';
import type { Rental } from '../../../types';

const utc = (v: string) => dayjs(v.endsWith('Z') ? v : v + 'Z');

/** Gia hạn đơn đã cọc hoặc đang thuê: chọn giờ trả mới, máy chủ tính thêm tiền theo đơn giá đã chốt */
export const RentalExtend: React.FC<{ rental: Rental; onDone: () => void }> = ({ rental, onDone }) => {
  const currentEnd = utc(rental.endDate);
  const [open, setOpen] = useState(false);
  const [newEnd, setNewEnd] = useState<Dayjs | null>(null);
  const [reason, setReason] = useState('');
  const [channel, setChannel] = useState(rental.extensionRequestedTo ? 'Trang web' : 'Điện thoại');
  const [saving, setSaving] = useState(false);

  // Ước tính để nhân viên báo khách trước; số chính xác do máy chủ tính
  const start = utc(rental.startDate);
  const newDays = newEnd ? Math.max(1, Math.ceil(newEnd.diff(start, 'minute') / 1440)) : 0;
  const addedDays = Math.max(0, newDays - (rental.rentalDays ?? 0));
  const perDay = (rental.dailyRateSnapshot ?? 0) + (rental.addOnPassengerInsurance ? 50_000 : 0) + (rental.addOnChildSeat ? 50_000 : 0);
  const estimate = addedDays * perDay;

  const submit = () => {
    if (!newEnd || !newEnd.isAfter(currentEnd)) { message.error('Chọn giờ trả mới sau giờ trả hiện tại.'); return; }
    if (reason.trim().length < 5) { message.error('Nhập lý do gia hạn ít nhất 5 ký tự.'); return; }
    modal.confirm({
      title: 'Gia hạn đơn thuê?',
      content: `Giờ trả mới ${newEnd.format('HH:mm DD/MM/YYYY')}. ${addedDays > 0 ? `Thêm ${addedDays} ngày, khoảng ${estimate.toLocaleString('vi-VN')} đ cần thu thêm.` : 'Vẫn trong số ngày đã tính tiền.'}`,
      okText: 'Gia hạn',
      cancelText: 'Xem lại',
      onOk: async () => {
        setSaving(true);
        try {
          const res = await rentalsApi.extend(rental.id, newEnd.toISOString(), reason.trim(), channel);
          message.success(res.message);
          setOpen(false); setNewEnd(null); setReason('');
          onDone();
        } catch (e: any) {
          message.error(e.response?.data?.message || 'Không gia hạn được.');
        } finally { setSaving(false); }
      },
    });
  };

  if (!open) {
    return (
      <div className="flex items-center justify-between gap-3 bg-stone-50 p-3 rounded-lg border border-stone-200 text-xs">
        <span className="text-stone-700">Trả xe lúc {currentEnd.format('HH:mm DD/MM/YYYY')}. Khách xin thêm thời gian thì gia hạn tại đây.</span>
        <Button size="small" onClick={() => { setOpen(true); if (rental.extensionRequestedTo) { setNewEnd(utc(rental.extensionRequestedTo)); setReason('Khách xin gia hạn trên trang web'); } }}>Gia hạn</Button>
      </div>
    );
  }
  return (
    <div className="bg-stone-50 p-4 rounded-lg border border-stone-200 text-xs space-y-3">
      <p className="font-medium text-stone-900">Gia hạn đơn {rental.bookingCode}</p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block mb-1 text-stone-700">Giờ trả mới</label>
          <DatePicker showTime={{ format: 'HH:mm', minuteStep: 15 }} format="HH:mm DD/MM/YYYY" className="w-full" value={newEnd} onChange={setNewEnd}
            disabledDate={(d) => d.isBefore(currentEnd, 'day') || d.isAfter(currentEnd.add(30, 'day'), 'day')} />
        </div>
        <div>
          <label htmlFor="ext-reason" className="block mb-1 text-stone-700">Lý do</label>
          <Input id="ext-reason" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Khách gọi xin thêm ngày" />
        </div>
        <div>
          <label className="block mb-1 text-stone-700">Khách xin qua</label>
          <Select className="w-full" value={channel} onChange={setChannel} aria-label="Kênh khách xin gia hạn"
            options={['Điện thoại', 'Zalo', 'Tin nhắn', 'Trực tiếp', 'Email', 'Trang web'].map((c) => ({ value: c, label: c }))} />
        </div>
      </div>
      {newEnd && newEnd.isAfter(currentEnd) && (
        <p className="text-stone-700">
          {addedDays > 0
            ? <>Thêm {addedDays} ngày × {perDay.toLocaleString('vi-VN')} đ ≈ <span className="font-medium tabular-nums">{estimate.toLocaleString('vi-VN')} đ</span>. Sau khi gia hạn, thu phần này bằng nút thu tiền thuê bên dưới.</>
            : 'Giờ trả mới vẫn trong số ngày đã tính tiền, không thu thêm.'}
        </p>
      )}
      <div className="flex gap-2">
        <Button size="small" type="primary" loading={saving} onClick={submit}>Gia hạn</Button>
        <Button size="small" onClick={() => setOpen(false)}>Đóng</Button>
      </div>
    </div>
  );
};
