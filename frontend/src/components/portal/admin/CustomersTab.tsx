import React, { useState } from 'react';
import { Button, Input, Tag } from 'antd';
import { Search } from 'lucide-react';
import { DataTable } from '../DataTable';
import { licenceStatusLabel } from '../../../licenceStatus';
import { CustomerRiskCell } from './CustomerRiskCell';
import type { SystemUser } from '../../../types';

/** Hồ sơ khách hàng: CCCD, GPLX, duyệt GPLX, khoá tài khoản, đánh dấu khách cần lưu ý */
export const CustomersTab: React.FC<{ users: SystemUser[]; isAdmin: boolean; onChanged: () => void; onReviewLicense: (u: SystemUser) => void }> = ({ users, isAdmin, onChanged, onReviewLicense }) => {
  const [customerSearch, setCustomerSearch] = useState('');
  return (
      <div className="space-y-6">
        <div className="bg-white p-6 rounded-lg border border-stone-200 shadow-xs space-y-4">
          <div>
            <h2 className="text-lg font-medium text-stone-900">Danh sách hồ sơ khách hàng thuê xe</h2>
            <p className="text-xs text-stone-500 mt-0.5">Xác thực CCCD gắn chip, Số Giấy phép lái xe (GPLX) và lịch sử thuê</p>
          </div>

          <Input
            className="max-w-sm"
            prefix={<Search className="w-4 h-4 text-stone-400" />}
            placeholder="Tìm theo tên, số điện thoại, tên đăng nhập"
            aria-label="Tìm khách hàng"
            value={customerSearch}
            onChange={(e) => setCustomerSearch(e.target.value)}
          />
          <DataTable
            dataSource={users.filter((u) => {
              if (u.role !== 'Customer') return false;
              const q = customerSearch.trim().toLowerCase();
              return !q || [u.fullName, u.phoneNumber, u.username, u.email].some((f) => String(f ?? '').toLowerCase().includes(q));
            })}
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
                render: (u) => <span className="font-mono text-xs">{u}</span>,
              },
              {
                title: 'Số điện thoại',
                dataIndex: 'phoneNumber',
                key: 'phoneNumber',
                render: (p) => <span className="font-mono text-xs text-stone-600">{p}</span>,
              },
              {
                title: 'Số CCCD gắn chip',
                dataIndex: 'citizenId',
                key: 'citizenId',
                render: (c) => c ? <span className="font-mono text-xs">{c}</span> : <span className="text-xs text-stone-400">Chưa khai</span>,
              },
              {
                title: 'GPLX (Bằng lái)',
                dataIndex: 'drivingLicenseNumber',
                key: 'gplx',
                render: (g) => g ? <span className="font-mono text-xs">{g}</span> : <span className="text-xs text-stone-400">Chưa khai</span>,
              },
              {
                title: 'Duyệt GPLX',
                key: 'licenseStatus',
                render: (_: unknown, u: SystemUser) => {
                  const st = u.drivingLicenseStatus ?? 'None';
                  const color = st === 'Verified' ? 'green' : st === 'Pending' ? 'gold' : st === 'Rejected' ? 'red' : 'default';
                  return (
                    <div className="flex items-center gap-2">
                      <Tag color={color} className="text-xs">{licenceStatusLabel(st)}</Tag>
                      {u.hasLicensePhoto && (
                        <Button size="small" type={st === 'Pending' ? 'primary' : 'default'} onClick={() => onReviewLicense(u)}>
                          {st === 'Pending' ? 'Duyệt' : 'Xem'}
                        </Button>
                      )}
                    </div>
                  );
                },
              },
              {
                title: 'Trạng thái',
                dataIndex: 'isActive',
                key: 'status',
                render: (act) => <Tag color={act ? 'green' : 'red'}>{act ? 'Đang hoạt động' : 'Tạm khóa'}</Tag>,
              },
              {
                title: 'Cần lưu ý',
                key: 'risk',
                render: (_: unknown, u: SystemUser) => <CustomerRiskCell user={u} isAdmin={isAdmin} onDone={onChanged} />,
              },
            ]}
          />
        </div>
      </div>
  );
};
