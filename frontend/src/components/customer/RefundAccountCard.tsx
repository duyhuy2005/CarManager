import React, { useEffect, useState } from 'react';
import { Button, Input, Select } from 'antd';
import { authApi } from '../../api';
import { message } from '../../antdStatic';
import type { User } from '../../types';

// Tên ngắn các ngân hàng phổ biến; không có trong danh sách thì gõ tên
const BANKS = ['Vietcombank', 'VietinBank', 'BIDV', 'Agribank', 'Techcombank', 'MB Bank', 'ACB', 'VPBank', 'TPBank', 'Sacombank', 'HDBank', 'VIB', 'SHB', 'OCB', 'MSB', 'SeABank', 'LPBank', 'Nam A Bank', 'Bac A Bank', 'Cake', 'Timo'];

/** Tài khoản nhận hoàn cọc: cơ sở chuyển trả cọc vào đây, kể cả khi khách đã nộp cọc tiền mặt */
export const RefundAccountCard: React.FC<{ user: User; onUserUpdated?: (u: User) => void }> = ({ user, onUserUpdated }) => {
  const [bank, setBank] = useState(user.refundBankName ?? '');
  const [number, setNumber] = useState(user.refundAccountNumber ?? '');
  const [holder, setHolder] = useState(user.refundAccountName ?? '');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setBank(user.refundBankName ?? ''); setNumber(user.refundAccountNumber ?? ''); setHolder(user.refundAccountName ?? '');
  }, [user.refundBankName, user.refundAccountNumber, user.refundAccountName]);

  const save = async (clear = false) => {
    if (!clear) {
      if (!bank.trim()) { message.error('Chọn ngân hàng.'); return; }
      if (!/^\d{6,19}$/.test(number.replace(/\s/g, ''))) { message.error('Số tài khoản gồm 6 đến 19 chữ số.'); return; }
      if (holder.trim().length < 2) { message.error('Nhập tên chủ tài khoản.'); return; }
    }
    setBusy(true);
    try {
      const res = await authApi.updateRefundAccount(clear ? {} : { bankName: bank.trim(), accountNumber: number.replace(/\s/g, ''), accountName: holder.trim() });
      message.success(res.message);
      onUserUpdated?.(res.user);
    } catch (e: any) {
      message.error(e.response?.data?.message || 'Không lưu được.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-7 shadow-xs space-y-4">
      <div>
        <h2 className="text-lg sm:text-xl font-bold text-slate-900">Tài khoản nhận hoàn cọc</h2>
        <p className="text-sm text-slate-500 mt-1">
          Cơ sở chuyển trả tiền cọc vào tài khoản này sau khi đối chiếu, kể cả khi bạn nộp cọc tiền mặt. Tài khoản nên đứng tên bạn.
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
        <label className="block">
          <span className="block text-xs font-semibold text-slate-700 mb-1">Ngân hàng</span>
          <Select className="w-full" showSearch value={bank || undefined} onChange={setBank} placeholder="Chọn ngân hàng"
            options={BANKS.map((b) => ({ value: b, label: b }))} aria-label="Ngân hàng" />
        </label>
        <label className="block">
          <span className="block text-xs font-semibold text-slate-700 mb-1">Số tài khoản</span>
          <Input inputMode="numeric" maxLength={19} value={number} onChange={(e) => setNumber(e.target.value.replace(/[^\d]/g, ''))} />
        </label>
        <label className="block sm:col-span-2">
          <span className="block text-xs font-semibold text-slate-700 mb-1">Tên chủ tài khoản</span>
          <Input maxLength={100} value={holder} onChange={(e) => setHolder(e.target.value.toUpperCase())} placeholder="NGUYEN VAN A" />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="primary" loading={busy} onClick={() => save(false)}>Lưu tài khoản</Button>
        {user.refundAccountNumber && <Button danger loading={busy} onClick={() => save(true)}>Xoá</Button>}
      </div>
    </div>
  );
};
