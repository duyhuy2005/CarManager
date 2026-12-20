import React from 'react';
import { Button, Tag } from 'antd';
import { Receipt } from 'lucide-react';
import dayjs from 'dayjs';
import type { Rental } from '../../../types';
import type { FacilityPolicy } from '../../../api';

/** Phiếu cũ ghi số liệu phạt trong ghi chú dạng [PENALTY_SLIP]{json}[/PENALTY_SLIP] */
const parsePenaltySlip = (note?: string) => {
  const match = note?.match(/\[PENALTY_SLIP\](.*?)\[\/PENALTY_SLIP\]/s);
  if (!match?.[1]) return null;
  try { return JSON.parse(match[1]); } catch { return null; }
};

/** Bước 11: phiếu nghiệm thu trả xe và quyết toán cọc (tách từ CustomerRentals) */
export const SettlementStep: React.FC<{
  rental: Rental;
  facility: FacilityPolicy | null;
  loading: boolean;
  onConfirm: () => void;
  onDispute: () => void;
}> = ({ rental, facility, loading, onConfirm, onDispute }) => {
    const returnHandover = (rental.handovers as any[] | undefined)?.find(
      (h: any) => h.type === 'Return' || h.Type === 'Return' || h.handoverType === 'Return' || h.HandoverType === 'Return'
    );
    if (!returnHandover) return null;

    const delivery = (rental.handovers as any[] | undefined)?.find(
      (h: any) => h.type === 'Delivery' || h.Type === 'Delivery' || h.handoverType === 'Delivery' || h.HandoverType === 'Delivery'
    );
    const startOdo = delivery?.odometerKm ?? returnHandover.odometerKm;
    const startFuel = delivery?.fuelLevelPercent ?? returnHandover.fuelLevelPercent;
    const endOdo = returnHandover.odometerKm;
    const endFuel = returnHandover.fuelLevelPercent;
    const days = rental.rentalDays || 1;
    const limitKm = days * (facility?.kmLimitPerDay ?? 350);
    const actualKm = Math.max(0, endOdo - startOdo);

    // Phiếu cũ: số liệu nằm trong ghi chú; phiếu mới: lấy từ các cột của biên bản trả xe
    const cols = returnHandover.penalty;
    const penalty = parsePenaltySlip(returnHandover.vehicleConditionNote) || (cols ? {
      ...cols,
      depositAmount: rental.depositAmount ?? 0,
      depositRefund: rental.depositRefundAmount ?? 0,
      customerMustPay: Math.max(0, (cols.totalPenalty ?? 0) - (rental.depositAmount ?? 0)),
    } : null) || {
      excessKm: Math.max(0, actualKm - limitKm),
      excessKmPenalty: Math.max(0, actualKm - limitKm) * 3000,
      fuelShortagePercent: Math.max(0, startFuel - endFuel),
      fuelPenalty: Math.max(0, startFuel - endFuel) > 0 ? Math.round((Math.max(0, startFuel - endFuel) / 100) * 50 * 25000 + 50000) : 0,
      lateHours: 0,
      latePenalty: 0,
      cleaningPenalty: 0,
      damagePenalty: 0,
      // Không có phiếu chi tiết: lấy đúng số cơ sở đã ghi trên đơn, không tự đặt số
      totalPenalty: rental.totalPenaltyAmount ?? 0,
      depositAmount: rental.depositAmount ?? 0,
      depositRefund: rental.depositRefundAmount ?? 0,
      customerMustPay: Math.max(0, (rental.totalPenaltyAmount ?? 0) - (rental.depositAmount ?? 0)),
    };
    const disputed = !!rental.settlementDisputedAt
      && (!rental.disputeResolvedAt || dayjs(rental.disputeResolvedAt).isBefore(dayjs(rental.settlementDisputedAt)));

    return (
      <div className="border border-emerald-300 bg-emerald-50/60 rounded-2xl p-4 space-y-3 shadow-2xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[#00a550] text-white flex items-center justify-center font-black text-xs">
              11
            </div>
            <div>
              <h5 className="font-extrabold text-slate-900 text-xs sm:text-sm">
                Bước 11: Phiếu nghiệm thu xe do bên cho thuê lập & Quyết toán hoàn cọc
              </h5>
              <p className="text-[11px] text-slate-500">
                Bên cho thuê đã hoàn tất kiểm tra xe. Quý khách vui lòng kiểm tra số ODO, xăng và bảng đối trừ cọc.
              </p>
            </div>
          </div>
          <Tag color="green" className="font-bold">Đã có phiếu nghiệm thu ✓</Tag>
        </div>

        {/* Comparison Indicators */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="bg-white p-2.5 rounded-xl border border-slate-200 text-xs">
            <div className="text-[10px] text-slate-500 font-bold uppercase">Công-tơ-mét (ODO)</div>
            <div className="font-mono text-slate-900 mt-1">
              Giao: <strong>{startOdo.toLocaleString('vi-VN')} km</strong>
            </div>
            <div className="font-mono text-slate-900">
              Trả: <strong>{endOdo.toLocaleString('vi-VN')} km</strong>
            </div>
            <div className="text-[10px] text-emerald-700 mt-0.5 font-semibold">
              Thực đi: {actualKm.toLocaleString('vi-VN')} km / Định mức: {limitKm.toLocaleString('vi-VN')} km
            </div>
          </div>

          <div className="bg-white p-2.5 rounded-xl border border-slate-200 text-xs">
            <div className="text-[10px] text-slate-500 font-bold uppercase">Mức nhiên liệu (Xăng)</div>
            <div className="font-mono text-slate-900 mt-1">
              Giao: <strong>{startFuel}%</strong>
            </div>
            <div className="font-mono text-slate-900">
              Trả: <strong>{endFuel}%</strong>
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              {endFuel < startFuel ? (
                <span className="text-amber-600 font-semibold">Thiếu hụt: -{startFuel - endFuel}%</span>
              ) : (
                <span className="text-[#00a550] font-semibold">Xăng đạt chuẩn 100%</span>
              )}
            </div>
          </div>
        </div>

        {/* Ghi chú hiện trạng của bên cho thuê */}
        {returnHandover.vehicleConditionNote && (
          <div className="bg-white p-2.5 rounded-xl border border-slate-200 text-xs text-slate-700">
            <span className="font-bold text-slate-900">Ghi chú kiểm tra của bên cho thuê: </span>
            <span>{returnHandover.vehicleConditionNote.replace(/\[PENALTY_SLIP\][\s\S]*?\[\/PENALTY_SLIP\]/, '').trim() || 'Xe hoạt động bình thường, máy êm.'}</span>
          </div>
        )}

        {/* ITEMIZED PENALTY SLIP & DEPOSIT CALCULATION */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 text-xs space-y-2">
          <div className="font-black text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5 pb-1 border-b border-slate-100">
            <Receipt className="w-4 h-4 text-emerald-600" />
            Bảng kê quyết toán & đối trừ tiền cọc:
          </div>

          <div className="space-y-1.5 divide-y divide-slate-100 text-[11px]">
            <div className="flex justify-between py-1">
              <span className="text-slate-600">
                1. Phụ phí vượt quãng đường ({penalty.excessKm} km):
              </span>
              <strong className="text-slate-900 font-mono">
                {penalty.excessKmPenalty?.toLocaleString('vi-VN')} đ
              </strong>
            </div>

            <div className="flex justify-between py-1">
              <span className="text-slate-600">
                2. Phụ phí bù nhiên liệu xăng ({penalty.fuelShortagePercent}% + phí nạp):
              </span>
              <strong className="text-slate-900 font-mono">
                {penalty.fuelPenalty?.toLocaleString('vi-VN')} đ
              </strong>
            </div>

            <div className="flex justify-between py-1">
              <span className="text-slate-600">3. Phụ phí quá giờ trả xe:</span>
              <strong className="text-slate-900 font-mono">
                {(penalty.latePenalty || 0).toLocaleString('vi-VN')} đ
              </strong>
            </div>

            <div className="flex justify-between py-1">
              <span className="text-slate-600">4. Phụ phí rửa dọn xe / vệ sinh bùn cát:</span>
              <strong className="text-slate-900 font-mono">
                {(penalty.cleaningPenalty || 0).toLocaleString('vi-VN')} đ
              </strong>
            </div>

            {penalty.damagePenalty > 0 && (
              <div className="flex justify-between py-1">
                <span className="text-slate-600">5. Bồi thường hư hại thân vỏ:</span>
                <strong className="text-rose-600 font-mono">
                  {penalty.damagePenalty.toLocaleString('vi-VN')} đ
                </strong>
              </div>
            )}

            <div className="flex justify-between pt-2 text-xs font-black text-rose-700 bg-rose-50/70 p-2 rounded-lg">
              <span>TỔNG PHỤ PHÍ & PHẠT PHÁT SINH:</span>
              <span className="font-mono">{penalty.totalPenalty?.toLocaleString('vi-VN')} đ</span>
            </div>
          </div>

          {/* DEPOSIT DEDUCTION CALCULATION */}
          <div className="pt-2 border-t border-slate-200/80 space-y-1.5 text-xs">
            <div className="font-bold text-slate-800 uppercase text-[10px] tracking-wider">
              Bảng đối trừ tiền đặt cọc bảo đảm:
            </div>
            <div className="flex justify-between text-slate-600 text-[11px]">
              <span>Tiền cọc bảo đảm đã nhận:</span>
              <span className="font-mono font-bold text-slate-900">
                +{rental.depositAmount?.toLocaleString('vi-VN')} đ
              </span>
            </div>
            <div className="flex justify-between text-slate-600 text-[11px]">
              <span>Khấu trừ tổng phụ phí phạt:</span>
              <span className="font-mono font-bold text-rose-600">
                -{penalty.totalPenalty?.toLocaleString('vi-VN')} đ
              </span>
            </div>
            <div className="flex justify-between items-center pt-1.5 border-t border-slate-200 text-xs">
              <span className="font-black text-slate-900">TIỀN CỌC THỰC HOÀN CHO BÊN THUÊ:</span>
              <strong className="text-base font-black text-[#00a550] font-mono">
                {penalty.depositRefund?.toLocaleString('vi-VN')} đ
              </strong>
            </div>
          </div>
        </div>

        {/* Settlement Confirmation Action */}
        {rental.status !== 'Completed' && disputed && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-800">
            Bạn đã khiếu nại phiếu này lúc {dayjs(rental.settlementDisputedAt).format('HH:mm DD/MM')}. Cơ sở sẽ liên hệ đối chiếu lại; trong lúc chờ, phiếu không tự hoàn tất.
          </div>
        )}
        {rental.status !== 'Completed' && !disputed && rental.disputeResolution && (
          <div className="rounded-lg border border-sky-200 bg-sky-50 p-2.5 text-[11px] text-sky-900">
            Cơ sở đã trả lời khiếu nại: {rental.disputeResolution}
          </div>
        )}
        {rental.status !== 'Completed' && !disputed && rental.settlementDueAt && (
          <p className="text-[11px] text-slate-600">
            Hạn xác nhận phiếu: <strong>{dayjs(rental.settlementDueAt).format('HH:mm DD/MM/YYYY')}</strong>. Quá hạn mà bạn không khiếu nại, phiếu được coi là đã đồng ý.
          </p>
        )}
        {rental.status !== 'Completed' && (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              type="primary"
              block
              loading={loading}
              disabled={disputed}
              onClick={onConfirm}
              className="bg-[#00a550] hover:bg-[#008f45] font-black text-xs sm:text-sm h-11 rounded-xl shadow-xs"
            >
              Tôi đồng ý phiếu nghiệm thu
            </Button>
            {!disputed && (
              <Button block className="h-11 rounded-xl text-xs sm:text-sm" onClick={onDispute}>
                Tôi không đồng ý, khiếu nại
              </Button>
            )}
          </div>
        )}
        {rental.status !== 'Completed' && (
          <p className="text-[11px] text-slate-500">
            Đồng ý là xác nhận số phạt trên phiếu. Tiền cọc còn lại {penalty.depositRefund > 0 ? 'được cơ sở chuyển trả' : ''}{penalty.customerMustPay > 0 ? `, phần vượt cọc ${penalty.customerMustPay.toLocaleString('vi-VN')} đ bạn thanh toán cho cơ sở` : ''}; đơn hoàn tất khi cơ sở ghi nhận tiền đã đi.
          </p>
        )}
      </div>
    );
};
