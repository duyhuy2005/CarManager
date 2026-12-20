import React, { useEffect, useState } from 'react';
import { DatePicker, InputNumber, Pagination, Select } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { reportsApi, type AuditLogRow } from '../../../api';
import { message } from '../../../antdStatic';
import { DataTable } from '../DataTable';
import type { SystemUser } from '../../../types';

const utc = (v: string) => dayjs(v.endsWith('Z') ? v : v + 'Z');

/** Một dòng JSON gọn để đọc: bỏ ngoặc, mỗi khoá một dòng */
const Values: React.FC<{ json?: string }> = ({ json }) => {
  if (!json) return null;
  let text = json;
  try {
    const obj = JSON.parse(json);
    if (obj && typeof obj === 'object') text = Object.entries(obj).map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`).join('\n');
  } catch { /* giữ nguyên chuỗi */ }
  return <pre className="whitespace-pre-wrap break-all text-[11px] text-stone-700 font-mono m-0 max-h-48 overflow-auto">{text}</pre>;
};

/** Nhật ký hệ thống: ai làm gì, lúc nào, trên đối tượng nào. Chỉ đọc; bảng nhật ký không sửa, không xoá được. */
export const AuditLogTab: React.FC<{ users: SystemUser[] }> = ({ users }) => {
  const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs().subtract(30, 'day'), dayjs()]);
  const [userId, setUserId] = useState<number>();
  const [action, setAction] = useState<string>();
  const [entityName, setEntityName] = useState<string>();
  const [entityId, setEntityId] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [data, setData] = useState<{ rows: AuditLogRow[]; total: number; actions: string[]; entities: string[] } | null>(null);

  const filter = { from: range[0].format('YYYY-MM-DD'), to: range[1].format('YYYY-MM-DD'), userId, action, entityName, entityId: entityId ?? undefined };
  const key = JSON.stringify(filter);
  useEffect(() => { setPage(1); }, [key]);
  useEffect(() => {
    let live = true;
    reportsApi.getAuditLogs({ ...filter, page, pageSize })
      .then((r) => { if (live) setData({ rows: r.data, total: r.total, actions: r.actions, entities: r.entities }); })
      .catch(() => { if (live) { setData((d) => ({ rows: [], total: 0, actions: d?.actions ?? [], entities: d?.entities ?? [] })); message.error('Không tải được nhật ký.'); } });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, page, pageSize]);

  return (
    <div className="bg-white p-6 rounded-lg border border-stone-200 shadow-xs space-y-4">
      <div>
        <h2 className="text-lg font-medium text-stone-900">Nhật ký hệ thống</h2>
        <p className="text-xs text-stone-500 mt-0.5">Mọi thao tác về tiền, đơn thuê, biên bản, giấy tờ, tài khoản và đối tác. Nhật ký chỉ ghi thêm, không ai sửa hay xoá được.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <DatePicker.RangePicker value={range} format="DD/MM/YYYY" allowClear={false} aria-label="Khoảng ngày" onChange={(v) => v?.[0] && v?.[1] && setRange([v[0], v[1]])} />
        <Select allowClear showSearch optionFilterProp="label" placeholder="Mọi người" className="min-w-44" value={userId} onChange={setUserId}
          options={[{ value: 0, label: 'Hệ thống tự chạy' }, ...users.filter((u) => u.role !== 'Customer').map((u) => ({ value: u.id, label: `${u.fullName} (${u.role === 'Admin' ? 'quản trị' : 'nhân viên'})` }))]} />
        <Select allowClear showSearch placeholder="Mọi thao tác" className="min-w-60" value={action} onChange={setAction}
          options={(data?.actions ?? []).map((a) => ({ value: a, label: a }))} />
        <Select allowClear placeholder="Mọi đối tượng" className="min-w-40" value={entityName} onChange={setEntityName}
          options={(data?.entities ?? []).map((a) => ({ value: a, label: a }))} />
        <InputNumber placeholder="Mã đối tượng" min={1} value={entityId} onChange={setEntityId} aria-label="Mã đối tượng" />
      </div>
      <DataTable
        dataSource={data?.rows ?? []}
        loading={data === null}
        rowKey="id"
        size="small"
        pagination={false}
        locale={{ emptyText: 'Không có dòng nhật ký khớp bộ lọc' }}
        expandable={{ expandedRowRender: (r: AuditLogRow) => (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div><div className="text-xs font-medium text-stone-500 mb-1">Trước</div>{r.oldValues ? <Values json={r.oldValues} /> : <span className="text-xs text-stone-400">Không có</span>}</div>
            <div><div className="text-xs font-medium text-stone-500 mb-1">Sau</div><Values json={r.newValues} /></div>
          </div>
        ), rowExpandable: (r: AuditLogRow) => !!(r.oldValues || r.newValues) }}
        columns={[
          { title: 'Thời điểm', dataIndex: 'timestamp', render: (v: string) => <span className="text-xs tabular-nums">{utc(v).format('DD/MM/YYYY HH:mm:ss')}</span> },
          { title: 'Người làm', dataIndex: 'userName', render: (n: string | undefined, r: AuditLogRow) => <span className="text-xs">{n ?? 'Hệ thống'}{r.userRole ? <span className="text-stone-500"> · {r.userRole === 'Admin' ? 'quản trị' : r.userRole === 'Staff' ? 'nhân viên' : 'khách'}</span> : null}</span> },
          { title: 'Thao tác', dataIndex: 'action', render: (a: string) => <span className="font-mono text-xs">{a}</span> },
          { title: 'Đối tượng', dataIndex: 'entityName', render: (e: string, r: AuditLogRow) => <span className="text-xs">{e}{r.entityId ? ` #${r.entityId}` : ''}</span> },
          { title: 'Địa chỉ IP', dataIndex: 'ipAddress', render: (ip?: string) => <span className="font-mono text-xs text-stone-500">{ip ?? ''}</span> },
        ]}
      />
      <div className="flex justify-end">
        <Pagination size="small" current={page} pageSize={pageSize} total={data?.total ?? 0} showSizeChanger pageSizeOptions={[20, 50, 100, 200]}
          showTotal={(n) => `${n.toLocaleString('vi-VN')} dòng`} onChange={(p, s) => { setPage(s !== pageSize ? 1 : p); setPageSize(s); }} />
      </div>
    </div>
  );
};
