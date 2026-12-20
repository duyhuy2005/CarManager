import React, { useState } from 'react';
import { Button, Input, Modal, Radio, Tag, Tooltip } from 'antd';
import { usersApi } from '../../../api';
import { message } from '../../../antdStatic';
import type { SystemUser } from '../../../types';

export const RISK_LABEL: Record<number, string> = { 1: 'Cần lưu ý', 2: 'Chặn đặt xe' };

/** Nhãn khách cần lưu ý, dùng ở danh sách đơn và giao nhận xe; di chuột để xem ghi chú */
export const CustomerRiskTag: React.FC<{ level?: number; note?: string }> = ({ level, note }) =>
  level ? (
    <Tooltip title={note}>
      <Tag color={level === 2 ? 'red' : 'gold'} className="text-[11px] cursor-help">{RISK_LABEL[level]}</Tag>
    </Tooltip>
  ) : null;

/**
 * Ô đánh dấu khách trong danh sách khách hàng. Quản trị đặt mức và ghi lý do; nhân viên chỉ xem.
 * Cần lưu ý: nhân viên thấy ghi chú khi duyệt, giao nhận. Chặn đặt xe: khách không tạo được đơn mới, đơn đang có vẫn xử lý.
 */
export const CustomerRiskCell: React.FC<{ user: SystemUser; isAdmin: boolean; onDone: () => void }> = ({ user, isAdmin, onDone }) => {
  const [open, setOpen] = useState(false);
  const [level, setLevel] = useState<0 | 1 | 2>(0);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const start = () => { setLevel((user.riskLevel ?? 0) as 0 | 1 | 2); setNote(user.riskNote ?? ''); setOpen(true); };
  const submit = async () => {
    if (level !== 0 && note.trim().length < 10) { message.error('Ghi lý do ít nhất 10 ký tự: đơn nào, chuyện gì.'); return; }
    setBusy(true);
    try {
      const res = await usersApi.setRisk(user.id, level, level === 0 ? undefined : note.trim());
      message.success(res.message);
      setOpen(false);
      onDone();
    } catch (e: any) {
      message.error(e.response?.data?.message || 'Không lưu được.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      {user.riskLevel ? <CustomerRiskTag level={user.riskLevel} note={user.riskNote} /> : <span className="text-xs text-stone-400">Không</span>}
      {isAdmin && <Button size="small" onClick={start} aria-label={`Đánh dấu khách ${user.fullName}`}>Sửa</Button>}
      <Modal open={open} title={`Đánh dấu khách ${user.fullName}`} onCancel={() => setOpen(false)} onOk={submit} confirmLoading={busy}
        okText="Lưu" cancelText="Đóng" okButtonProps={{ danger: level === 2 }}>
        <div className="space-y-3 py-2 text-sm">
          <Radio.Group value={level} onChange={(e) => setLevel(e.target.value)} className="flex flex-col gap-2">
            <Radio value={0}>Không đánh dấu</Radio>
            <Radio value={1}>Cần lưu ý: nhân viên thấy ghi chú khi duyệt đơn và giao nhận xe</Radio>
            <Radio value={2}>Chặn đặt xe: khách không tạo được đơn mới trên trang đặt xe</Radio>
          </Radio.Group>
          {level !== 0 && (
            <>
              <label htmlFor={`risk-${user.id}`} className="block text-xs font-medium text-stone-700">Lý do (khách không thấy)</label>
              <Input.TextArea id={`risk-${user.id}`} rows={3} maxLength={500} showCount value={note} onChange={(e) => setNote(e.target.value)}
                placeholder="Ví dụ: đơn MHR-202611-004 trả xe trễ 2 ngày, chưa thanh toán phụ phí" />
            </>
          )}
          <p className="text-xs text-stone-500">Mọi thay đổi được ghi vào nhật ký hệ thống.</p>
        </div>
      </Modal>
    </div>
  );
};
