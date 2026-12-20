import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Button, DatePicker, Input, Modal, Select, Tag } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { Download } from 'lucide-react';
import { invoicesApi, type InvoicePendingRow, type SalesInvoiceRow } from '../../../api';
import { message } from '../../../antdStatic';
import { DataTable } from '../DataTable';

const vnd = (v?: number) => `${Math.round(v ?? 0).toLocaleString('vi-VN')} đ`;
const utc = (v: string) => dayjs(v.endsWith('Z') ? v : v + 'Z');
type Data = Awaited<ReturnType<typeof invoicesApi.list>>;

/** Hoá đơn bán hàng cho đơn đã hoàn tất: lập, huỷ có lý do, xuất CSV sang phần mềm hoá đơn điện tử */
export const InvoicesTab: React.FC = () => {
  const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs().startOf('month'), dayjs()]);
  const [d, setD] = useState<Data | null>(null);
  const [issuing, setIssuing] = useState<InvoicePendingRow | null>(null);
  const [buyer, setBuyer] = useState({ name: '', taxCode: '', address: '', email: '', vat: 10 });
  const [cancelling, setCancelling] = useState<SalesInvoiceRow | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const from = range[0].format('YYYY-MM-DD');
  const to = range[1].format('YYYY-MM-DD');

  const load = useCallback(() => {
    invoicesApi.list(from, to).then(setD).catch((e) => message.error(e.response?.data?.message || 'Không tải được hoá đơn.'));
  }, [from, to]);
  useEffect(() => { load(); }, [load]);

  const startIssue = (r: InvoicePendingRow) => { setIssuing(r); setBuyer({ name: r.customerName, taxCode: '', address: '', email: '', vat: 10 }); };
  const issue = async () => {
    if (!issuing) return;
    if (buyer.taxCode && !/^\d{10}(-\d{3})?$|^\d{12}$/.test(buyer.taxCode.trim())) { message.error('Mã số thuế gồm 10 số (chi nhánh thêm -3 số) hoặc 12 số.'); return; }
    setBusy(true);
    try {
      const res = await invoicesApi.issue({
        rentalId: issuing.id, buyerName: buyer.name.trim() || undefined, buyerTaxCode: buyer.taxCode.trim() || undefined,
        buyerAddress: buyer.address.trim() || undefined, buyerEmail: buyer.email.trim() || undefined, vatRate: buyer.vat,
      });
      message.success(res.message);
      setIssuing(null); load();
    } catch (e: any) { message.error(e.response?.data?.message || 'Không lập được hoá đơn.'); } finally { setBusy(false); }
  };
  const cancel = async () => {
    if (!cancelling) return;
    if (reason.trim().length < 10) { message.error('Ghi lý do huỷ ít nhất 10 ký tự.'); return; }
    setBusy(true);
    try {
      const res = await invoicesApi.cancel(cancelling.id, reason.trim());
      message.success(res.message);
      setCancelling(null); setReason(''); load();
    } catch (e: any) { message.error(e.response?.data?.message || 'Không huỷ được.'); } finally { setBusy(false); }
  };

  const beforeTax = issuing ? Math.round(issuing.billable * 100 / (100 + buyer.vat)) : 0;

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-lg border border-stone-200 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-medium text-stone-900">Hoá đơn bán hàng</h2>
            <p className="text-xs text-stone-500 mt-0.5">Số hoá đơn liên tục theo năm, giá đã gồm thuế GTGT. Hệ thống chưa nối với cơ quan thuế: xuất tệp rồi nhập vào phần mềm hoá đơn điện tử của cơ sở.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <DatePicker.RangePicker value={range} format="DD/MM/YYYY" allowClear={false} aria-label="Kỳ lập hoá đơn"
              onChange={(v) => v?.[0] && v?.[1] && setRange([v[0], v[1]])}
              presets={[
                { label: 'Tháng này', value: [dayjs().startOf('month'), dayjs()] },
                { label: 'Tháng trước', value: [dayjs().subtract(1, 'month').startOf('month'), dayjs().subtract(1, 'month').endOf('month')] },
                { label: 'Năm nay', value: [dayjs().startOf('year'), dayjs()] },
              ]} />
            <Button icon={<Download className="w-4 h-4" />} onClick={() => invoicesApi.exportCsv(from, to).catch(() => message.error('Không xuất được tệp.'))}>Xuất Excel</Button>
          </div>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[['Hoá đơn đã lập', d ? String(d.totals.count) : '…'], ['Tiền trước thuế', d ? vnd(d.totals.beforeTax) : '…'], ['Thuế GTGT', d ? vnd(d.totals.vat) : '…'], ['Tổng thanh toán', d ? vnd(d.totals.total) : '…']].map(([l, v]) => (
            <div key={l} className="p-4 rounded-lg border border-stone-200">
              <div className="text-xs text-stone-500">{l}</div>
              <div className="text-lg font-medium tabular-nums text-stone-900 mt-1">{v}</div>
            </div>
          ))}
        </div>
        <DataTable<SalesInvoiceRow>
          dataSource={d?.data ?? []}
          loading={d === null}
          rowKey="id"
          size="small"
          pagination={{ pageSize: 10 }}
          locale={{ emptyText: 'Chưa lập hoá đơn nào trong kỳ' }}
          columns={[
            { title: 'Số hoá đơn', dataIndex: 'invoiceNo', render: (n: string, r) => <span className="text-xs"><span className="font-mono font-medium">{n}</span><br /><span className="text-stone-500 tabular-nums">{utc(r.issuedAt).format('DD/MM/YYYY')}</span></span> },
            { title: 'Người mua', dataIndex: 'buyerName', render: (n: string, r) => <span className="text-xs">{n}{r.buyerTaxCode && <><br /><span className="font-mono text-stone-500">MST {r.buyerTaxCode}</span></>}</span> },
            { title: 'Đơn thuê', dataIndex: 'bookingCode', render: (c: string) => <span className="text-xs font-mono">{c}</span> },
            { title: 'Trước thuế', dataIndex: 'amountBeforeTax', align: 'right' as const, render: (v: number) => <span className="text-xs tabular-nums whitespace-nowrap">{vnd(v)}</span> },
            { title: 'Thuế', dataIndex: 'vatAmount', align: 'right' as const, render: (v: number, r) => <span className="text-xs tabular-nums whitespace-nowrap text-stone-500">{r.vatRate}% · {vnd(v)}</span> },
            { title: 'Tổng', dataIndex: 'totalAmount', align: 'right' as const, render: (v: number, r) => <span className={`text-xs tabular-nums whitespace-nowrap font-medium ${r.status === 'Cancelled' ? 'line-through text-stone-400' : ''}`}>{vnd(v)}</span> },
            { title: 'Trạng thái', dataIndex: 'status', render: (s: string, r) => s === 'Issued' ? <Tag color="green">Đã lập</Tag>
              : <span className="text-xs"><Tag>Đã huỷ</Tag><br /><span className="text-stone-500">{r.cancelReason}</span></span> },
            { title: '', key: 'act', render: (_: unknown, r) => r.status === 'Issued' ? <Button size="small" danger onClick={() => { setCancelling(r); setReason(''); }}>Huỷ</Button> : null },
          ]}
        />
      </div>

      <div className="bg-white p-6 rounded-lg border border-stone-200 shadow-xs space-y-4">
        <div>
          <h3 className="text-base font-medium text-stone-900">Đơn hoàn tất chưa có hoá đơn</h3>
          <p className="text-xs text-stone-500 mt-0.5">Số tiền gồm tiền thuê, phụ phí, bồi thường và cọc bị trừ đã ghi sổ. Tiền cọc đã hoàn không tính.</p>
        </div>
        <DataTable<InvoicePendingRow>
          dataSource={d?.pending ?? []}
          loading={d === null}
          rowKey="id"
          size="small"
          pagination={{ pageSize: 8 }}
          locale={{ emptyText: 'Mọi đơn hoàn tất đã có hoá đơn' }}
          columns={[
            { title: 'Đơn thuê', dataIndex: 'bookingCode', render: (c: string, r) => <span className="text-xs"><span className="font-mono font-medium">{c}</span><br /><span className="text-stone-500">{r.plate}</span></span> },
            { title: 'Khách hàng', dataIndex: 'customerName', render: (n: string) => <span className="text-xs">{n}</span> },
            { title: 'Hoàn tất', dataIndex: 'completedAt', render: (v?: string) => <span className="text-xs tabular-nums whitespace-nowrap">{v ? utc(v).format('DD/MM/YYYY') : '—'}</span> },
            { title: 'Số tiền', dataIndex: 'billable', align: 'right' as const, render: (v: number) => <span className="text-xs tabular-nums whitespace-nowrap font-medium">{vnd(v)}</span> },
            { title: '', key: 'act', render: (_: unknown, r) => <Button size="small" type="primary" onClick={() => startIssue(r)}>Lập hoá đơn</Button> },
          ]}
        />
      </div>

      <Modal open={issuing !== null} title={`Lập hoá đơn cho đơn ${issuing?.bookingCode ?? ''}`} onCancel={() => setIssuing(null)} onOk={issue} confirmLoading={busy} okText="Lập hoá đơn" cancelText="Đóng" destroyOnHidden>
        <div className="grid grid-cols-2 gap-3 py-2 text-sm">
          <div className="col-span-2">
            <label htmlFor="inv-name" className="block text-xs font-medium text-stone-700 mb-1">Người mua hoặc tên công ty</label>
            <Input id="inv-name" maxLength={150} value={buyer.name} onChange={(e) => setBuyer({ ...buyer, name: e.target.value })} />
          </div>
          <div>
            <label htmlFor="inv-tax" className="block text-xs font-medium text-stone-700 mb-1">Mã số thuế (nếu có)</label>
            <Input id="inv-tax" maxLength={14} value={buyer.taxCode} onChange={(e) => setBuyer({ ...buyer, taxCode: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Thuế suất GTGT</label>
            <Select className="w-full" value={buyer.vat} onChange={(v) => setBuyer({ ...buyer, vat: v })} aria-label="Thuế suất GTGT"
              options={[{ value: 10, label: '10%' }, { value: 8, label: '8% (giảm thuế theo nghị định)' }, { value: 5, label: '5%' }, { value: 0, label: '0%' }]} />
          </div>
          <div className="col-span-2">
            <label htmlFor="inv-addr" className="block text-xs font-medium text-stone-700 mb-1">Địa chỉ (bỏ trống lấy theo hồ sơ khách)</label>
            <Input id="inv-addr" maxLength={255} value={buyer.address} onChange={(e) => setBuyer({ ...buyer, address: e.target.value })} />
          </div>
          <div className="col-span-2">
            <label htmlFor="inv-mail" className="block text-xs font-medium text-stone-700 mb-1">Email nhận hoá đơn (bỏ trống lấy theo hồ sơ khách)</label>
            <Input id="inv-mail" maxLength={100} value={buyer.email} onChange={(e) => setBuyer({ ...buyer, email: e.target.value })} />
          </div>
          <div className="col-span-2 p-3 rounded-lg bg-stone-50 border border-stone-200 text-xs space-y-1 tabular-nums">
            <div className="flex justify-between"><span>Tiền trước thuế</span><span>{vnd(beforeTax)}</span></div>
            <div className="flex justify-between"><span>Thuế GTGT {buyer.vat}%</span><span>{vnd((issuing?.billable ?? 0) - beforeTax)}</span></div>
            <div className="flex justify-between font-medium text-stone-900"><span>Tổng thanh toán</span><span>{vnd(issuing?.billable)}</span></div>
          </div>
        </div>
      </Modal>

      <Modal open={cancelling !== null} title={`Huỷ hoá đơn ${cancelling?.invoiceNo ?? ''}`} onCancel={() => setCancelling(null)} onOk={cancel} confirmLoading={busy}
        okText="Huỷ hoá đơn" okButtonProps={{ danger: true }} cancelText="Đóng">
        <div className="space-y-2 py-2 text-sm">
          <Alert type="info" showIcon title="Số hoá đơn được giữ lại cùng lý do huỷ. Nếu đã phát hành trên phần mềm hoá đơn điện tử, huỷ hoặc điều chỉnh cả bên đó." />
          <label htmlFor="inv-cancel" className="block text-xs font-medium text-stone-700">Lý do huỷ</label>
          <Input.TextArea id="inv-cancel" rows={3} maxLength={300} showCount value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
      </Modal>
    </div>
  );
};
