import React, { useState } from 'react';
import { Button, Dropdown, Input, Modal, Select } from 'antd';
import { ChevronDown } from 'lucide-react';
import { usersApi } from '../../../api';
import { message } from '../../../antdStatic';
import type { SystemUser } from '../../../types';

type Action = 'toggle' | 'password' | 'role';

/** Khoá, đặt lại mật khẩu, đổi vai trò cho một tài khoản nhân viên. Mọi thao tác bắt buộc lý do và được ghi nhật ký. */
export const UserAdminActions: React.FC<{ user: SystemUser; currentUserId?: number; onDone: () => void }> = ({ user, currentUserId, onDone }) => {
  const [action, setAction] = useState<Action | null>(null);
  const [reason, setReason] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'Staff' | 'Admin'>(user.role === 'Admin' ? 'Staff' : 'Admin');
  const [busy, setBusy] = useState(false);

  if (user.id === currentUserId) return <span className="text-xs text-stone-400">Tài khoản của bạn</span>;

  const open = (a: Action) => { setAction(a); setReason(''); setPassword(''); setRole(user.role === 'Admin' ? 'Staff' : 'Admin'); };
  const problem = (): string | null => {
    if (reason.trim().length < 10) return 'Nhập lý do ít nhất 10 ký tự.';
    if (action === 'password' && (password.length < 8 || !/[a-zA-Z]/.test(password) || !/\d/.test(password))) return 'Mật khẩu tạm ít nhất 8 ký tự, có cả chữ và số.';
    return null;
  };
  const submit = async () => {
    const p = problem();
    if (p) { message.error(p); return; }
    setBusy(true);
    try {
      const res = action === 'toggle' ? await usersApi.toggleStatus(user.id, reason.trim())
        : action === 'password' ? await usersApi.resetPassword(user.id, password, reason.trim())
        : await usersApi.changeRole(user.id, role, reason.trim());
      message.success(res.message);
      setAction(null);
      onDone();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thực hiện được.');
    } finally {
      setBusy(false);
    }
  };

  const title = action === 'toggle' ? (user.isActive ? `Khoá tài khoản ${user.username}` : `Mở khoá tài khoản ${user.username}`)
    : action === 'password' ? `Đặt mật khẩu tạm cho ${user.username}` : `Đổi vai trò của ${user.username}`;

  return (
    <div>
      <Dropdown trigger={['click']} menu={{
        items: [
          { key: 'toggle', label: user.isActive ? 'Khoá tài khoản' : 'Mở khoá tài khoản', danger: user.isActive },
          { key: 'password', label: 'Đặt lại mật khẩu' },
          { key: 'role', label: user.role === 'Admin' ? 'Chuyển thành nhân viên' : 'Nâng lên quản trị viên' },
        ],
        onClick: ({ key }) => open(key as Action),
      }}>
        <Button size="small" aria-label={`Quản lý tài khoản ${user.username}`}>Quản lý <ChevronDown className="w-3.5 h-3.5" /></Button>
      </Dropdown>
      <Modal open={action !== null} title={title} onCancel={() => setAction(null)} onOk={submit} confirmLoading={busy}
        okText="Xác nhận" cancelText="Đóng" okButtonProps={{ danger: action === 'toggle' && user.isActive }}>
        <div className="space-y-3 py-2 text-sm">
          {action === 'toggle' && user.isActive && <p className="text-stone-600">Người này bị đăng xuất ngay và không đăng nhập lại được cho đến khi mở khoá.</p>}
          {action === 'password' && (
            <div>
              <label htmlFor="ua-pw" className="block text-xs font-medium text-stone-700 mb-1">Mật khẩu tạm</label>
              <Input.Password id="ua-pw" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
              <p className="text-xs text-stone-500 mt-1">Mọi phiên đăng nhập cũ hết hiệu lực. Báo mật khẩu tạm trực tiếp cho người này và nhắc đổi ngay.</p>
            </div>
          )}
          {action === 'role' && (
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Vai trò mới</label>
              <Select className="w-full" value={role} onChange={setRole}
                options={[{ value: 'Staff', label: 'Nhân viên', disabled: user.role === 'Staff' }, { value: 'Admin', label: 'Quản trị viên', disabled: user.role === 'Admin' }]} />
              <p className="text-xs text-stone-500 mt-1">Người này phải đăng nhập lại để nhận quyền mới.</p>
            </div>
          )}
          <div>
            <label htmlFor="ua-reason" className="block text-xs font-medium text-stone-700 mb-1">Lý do (ghi vào nhật ký)</label>
            <Input.TextArea id="ua-reason" rows={3} maxLength={500} showCount value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
        </div>
      </Modal>
    </div>
  );
};
