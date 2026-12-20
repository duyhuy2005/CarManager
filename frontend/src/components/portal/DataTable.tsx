import React, { useEffect, useRef, useState } from 'react';
import { Pagination, Table } from 'antd';
import type { TableProps } from 'antd';

const PHONE = '(max-width: 767px)';

const usePhone = () => {
  const [phone, setPhone] = useState(() => window.matchMedia(PHONE).matches);
  useEffect(() => {
    const query = window.matchMedia(PHONE);
    const update = () => setPhone(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return phone;
};

/** Phần của Table mà các màn hình quản trị dùng; thêm tính năng mới thì phải vẽ cả ở dạng thẻ */
type Props<T> = Pick<TableProps<T>, 'dataSource' | 'columns' | 'rowKey' | 'pagination' | 'loading' | 'size' | 'scroll' | 'locale' | 'className'> & {
  expandable?: Pick<NonNullable<TableProps<T>['expandable']>, 'expandedRowRender' | 'rowExpandable'>;
};

/** Bảng trên máy tính; trên điện thoại mỗi dòng thành một thẻ, cột đầu làm tiêu đề và nút thao tác nằm cuối thẻ */
export function DataTable<T extends object>(props: Props<T>) {
  return usePhone() ? <Cards {...props} /> : <div className="overflow-x-auto"><Table<T> {...props} /></div>;
}

function Cards<T extends object>({ dataSource = [], columns = [], rowKey, pagination, loading, locale, expandable }: Props<T>) {
  const [page, setPage] = useState(1);
  const top = useRef<HTMLDivElement>(null);
  const pageSize = pagination === false ? Math.max(dataSource.length, 1) : (pagination && pagination.pageSize) || 10;
  const pages = Math.max(1, Math.ceil(dataSource.length / pageSize));
  // Bộ lọc làm danh sách ngắn lại thì không để kẹt ở trang trống
  const current = Math.min(page, pages);
  const from = (current - 1) * pageSize;
  const rows = dataSource.slice(from, from + pageSize);
  const empty = typeof locale?.emptyText === 'function' ? locale.emptyText() : locale?.emptyText;

  const keyOf = (row: T, i: number) => String(typeof rowKey === 'function' ? rowKey(row, i) : row[rowKey as keyof T] ?? i);
  const cell = (column: any, row: T, i: number): React.ReactNode => {
    const value = column.dataIndex == null ? undefined : [column.dataIndex].flat().reduce((v: any, k: any) => v?.[k], row);
    return column.render ? column.render(value, row, i) : value;
  };
  const isAction = (c: any) => !c.title || /^Thao tác/.test(String(c.title)) || /^actions?$/.test(String(c.key));

  if (rows.length === 0) return <p className="p-4 text-[13px] text-stone-600">{loading ? 'Đang tải' : empty ?? 'Chưa có dữ liệu'}</p>;

  const all = columns as any[];
  const [head, ...rest] = all.filter((c) => !isAction(c));
  const actions = all.filter(isAction);

  return (
    <div ref={top} className="scroll-mt-4" aria-busy={!!loading}>
      <ul className="divide-y divide-stone-200 border-y border-stone-200">
        {rows.map((row, i) => (
          <li key={keyOf(row, from + i)} className="p-4 text-[13px] text-stone-900 [overflow-wrap:anywhere]">
            {head && <div className="text-sm font-medium">{cell(head, row, from + i)}</div>}
            <dl className="mt-2 space-y-2">
              {rest.map((c, n) => {
                const content = cell(c, row, from + i);
                if (content == null || content === '' || content === false) return null;
                return (
                  <div key={c.key ?? n} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3">
                    <dt className="text-stone-600 [overflow-wrap:normal]">{c.title}</dt>
                    <dd className="min-w-0">{content}</dd>
                  </div>
                );
              })}
            </dl>
            {actions.map((c, n) => {
              const content = cell(c, row, from + i);
              return content ? <div key={c.key ?? n} className="mt-3">{content}</div> : null;
            })}
            {expandable?.expandedRowRender && (expandable.rowExpandable?.(row) ?? true) && (
              <details className="mt-2">
                <summary className="min-h-11 flex items-center font-medium text-brand-700 cursor-pointer">Xem chi tiết</summary>
                {expandable.expandedRowRender(row, from + i, 0, true)}
              </details>
            )}
          </li>
        ))}
      </ul>
      {pages > 1 && <div className="p-4 flex justify-center"><Pagination simple current={current} pageSize={pageSize} total={dataSource.length} onChange={(p) => { setPage(p); top.current?.scrollIntoView({ block: 'start' }); }} showSizeChanger={false} /></div>}
    </div>
  );
}
