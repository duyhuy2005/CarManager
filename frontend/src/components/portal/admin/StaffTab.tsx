import React from 'react';
import { Button, Tag } from 'antd';
import { Plus } from 'lucide-react';
import { DataTable } from '../DataTable';
import { UserAdminActions } from './UserAdminActions';
import type { SystemUser } from '../../../types';

/** Tài khoản nhân viên và quản trị: thêm, khoá, đặt lại mật khẩu, đổi vai trò */
export const StaffTab: React.FC<{ users: SystemUser[]; currentUserId?: number; onAdd: () => void; onChanged: () => void }> = ({ users, currentUserId, onAdd, onChanged }) => (
      <div className="space-y-6">
        <div className="bg-white p-6 rounded-lg border border-stone-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-medium text-stone-900">Quản trị tài khoản nhân viên cơ sở</h2>
              <p className="text-xs text-stone-500 mt-0.5">Phân quyền điều phối viên duyệt đơn và nhân viên kiểm xe bàn giao</p>
            </div>
            <Button
              type="primary"
              className="bg-brand-600 hover:bg-brand-700 font-medium rounded-lg"
              icon={<Plus className="w-4 h-4" />}
              onClick={onAdd}
            >
              Thêm nhân viên
            </Button>
          </div>

          <DataTable
            dataSource={users.filter(u => u.role !== 'Customer')}
            rowKey="id"
            pagination={{ pageSize: 8 }}
            columns={[
              {
                title: 'Họ và tên',
                dataIndex: 'fullName',
                key: 'fullName',
                render: (name) => <span className="font-medium text-stone-900 text-xs">{name}</span>,
              },
              {
                title: 'Tên đăng nhập',
                dataIndex: 'username',
                key: 'username',
                render: (u) => <span className="font-mono text-xs text-stone-700">{u}</span>,
              },
              {
                title: 'Vai trò',
                dataIndex: 'role',
                key: 'role',
                render: (r) => <Tag color={r === 'Admin' ? 'gold' : 'blue'}>{r === 'Admin' ? 'Quản trị viên' : 'Nhân viên'}</Tag>,
              },
              {
                title: 'Số điện thoại',
                dataIndex: 'phoneNumber',
                key: 'phone',
                render: (p) => <span className="font-mono text-xs">{p}</span>,
              },
              {
                title: 'Trạng thái',
                dataIndex: 'isActive',
                key: 'status',
                render: (act) => <Tag color={act ? 'green' : 'red'}>{act ? 'Đang kích hoạt' : 'Bị khóa'}</Tag>,
              },
              {
                title: 'Thao tác',
                key: 'actions',
                render: (_: unknown, u: SystemUser) => <UserAdminActions user={u} currentUserId={currentUserId} onDone={onChanged} />,
              },
            ]}
          />
        </div>
      </div>
);
