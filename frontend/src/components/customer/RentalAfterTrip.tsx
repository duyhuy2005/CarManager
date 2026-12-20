import React, { useState } from 'react';
import { Button, Input, Rate } from 'antd';
import { rentalsApi } from '../../api';
import type { RentalInvoice } from '../../api';
import { message } from '../../antdStatic';
import type { Rental } from '../../types';

const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const vnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} đ`;

/** Mở hoá đơn trong cửa sổ in: khách in ra giấy hoặc chọn "Lưu thành PDF" */
const printInvoice = (inv: RentalInvoice) => {
  const w = window.open('', '_blank', 'width=820,height=1000');
  if (!w) { message.error('Trình duyệt đang chặn cửa sổ mới. Cho phép cửa sổ bật lên rồi thử lại.'); return; }
  const issued = new Date(inv.issuedAt).toLocaleDateString('vi-VN');
  w.document.write(`<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>Hoá đơn ${esc(inv.invoiceNo)}</title>
<style>body{font-family:'Times New Roman',serif;max-width:720px;margin:32px auto;color:#111;font-size:15px;line-height:1.5}
h1{text-align:center;font-size:22px;margin:0 0 4px}.c{text-align:center}table{width:100%;border-collapse:collapse;margin-top:16px}
td,th{border:1px solid #444;padding:6px 8px;text-align:left}td.n{text-align:right;white-space:nowrap}.muted{color:#555;font-size:13px}
@media print{button{display:none}}</style></head><body>
<h1>HOÁ ĐƠN BÁN HÀNG</h1><div class="c">Số: <strong>${esc(inv.invoiceNo)}</strong> · Ngày ${esc(issued)}</div>
<p><strong>Đơn vị bán:</strong> ${esc(inv.seller.name)}<br>Địa chỉ: ${esc(inv.seller.address)}${inv.seller.businessRegistration ? `<br>Đăng ký kinh doanh: ${esc(inv.seller.businessRegistration)}` : ''}</p>
<p><strong>Người mua:</strong> ${esc(inv.buyerName)}${inv.buyerTaxCode ? `<br>Mã số thuế: ${esc(inv.buyerTaxCode)}` : ''}${inv.buyerAddress ? `<br>Địa chỉ: ${esc(inv.buyerAddress)}` : ''}</p>
<table><tr><th>Nội dung</th><th>Thành tiền</th></tr>
<tr><td>${esc(inv.description)}<br><span class="muted">Đơn ${esc(inv.bookingCode)}${inv.vehicle ? ` · ${esc(inv.vehicle)}` : ''}</span></td><td class="n">${vnd(inv.amountBeforeTax)}</td></tr>
<tr><td>Thuế GTGT ${inv.vatRate}%</td><td class="n">${vnd(inv.vatAmount)}</td></tr>
<tr><th>Tổng thanh toán</th><th class="n">${vnd(inv.totalAmount)}</th></tr></table>
<p class="muted">Hoá đơn bán hàng do cơ sở lập trên hệ thống quản lý cho thuê xe.</p>
<button onclick="window.print()">In hoặc lưu PDF</button></body></html>`);
  w.document.close();
};

/** Sau chuyến đã hoàn tất: xem hoá đơn và đánh giá xe */
export const RentalAfterTrip: React.FC<{ rental: Rental; onReviewed: () => void }> = ({ rental, onReviewed }) => {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  const openInvoice = async () => {
    try {
      const res = await rentalsApi.getInvoice(rental.id);
      printInvoice(res.data);
    } catch (e: any) {
      message.info(e.response?.data?.message || 'Chưa mở được hoá đơn.');
    }
  };

  const submit = async () => {
    setBusy(true);
    try {
      const res = await rentalsApi.review(rental.id, rating, comment.trim() || undefined);
      message.success(res.message);
      onReviewed();
    } catch (e: any) {
      message.error(e.response?.data?.message || 'Chưa gửi được đánh giá.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="border border-slate-200 bg-white rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h5 className="font-bold text-slate-900 text-sm">Hoá đơn và đánh giá</h5>
        <Button size="small" onClick={openInvoice} disabled={!rental.hasInvoice}>
          {rental.hasInvoice ? 'Xem hoá đơn' : 'Chưa xuất hoá đơn'}
        </Button>
      </div>
      {rental.myReviewRating ? (
        <div className="text-xs text-slate-600 flex items-center gap-2">
          Bạn đã đánh giá chuyến này <Rate disabled value={rental.myReviewRating} className="text-sm" />
        </div>
      ) : (
        <div className="space-y-2">
          <div className="text-xs text-slate-600">Đánh giá xe {rental.vehicleName} giúp khách sau chọn xe dễ hơn.</div>
          <Rate value={rating} onChange={(v) => setRating(v || 1)} aria-label="Số sao" />
          <Input.TextArea rows={2} maxLength={500} showCount value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Xe sạch không, chạy êm không, nhận trả có thuận tiện không" aria-label="Nhận xét" />
          <Button type="primary" size="small" loading={busy} onClick={submit} className="bg-[#00a550]">Gửi đánh giá</Button>
        </div>
      )}
    </div>
  );
};
