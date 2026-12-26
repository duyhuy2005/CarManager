import type { Rental } from '../../types';

const vnd = (n: number) => `${n.toLocaleString('vi-VN')} đ`;

/** Các khoản cộng thành tổng tiền thuê; khách và nhân viên dùng chung nên luôn thấy cùng con số */
export function RentalFeeLines({ rental: r }: { rental: Rental }) {
  const extras = [r.addOnChildSeat && 'Ghế trẻ em', r.addOnExtendedDistanceKm && `${r.addOnExtendedDistanceKm} km mua thêm`].filter(Boolean).join(', ');
  const lines: [string, number | undefined][] = [
    [`Tiền thuê xe (${r.rentalDays} ngày × ${vnd(r.dailyRateSnapshot ?? 0)})`, r.baseRentalFee],
    [`Phí giao xe tận nơi (${r.deliveryDistanceKm} km)`, r.deliveryFee],
    ['Bảo hiểm người trên xe', r.insuranceFee],
    [extras || 'Dịch vụ thêm', r.extraServiceFee],
  ];
  return (
    <>
      {lines.filter(([, amount]) => amount).map(([label, amount]) => (
        <div key={label} className="flex justify-between gap-3 text-slate-600">
          <span>{label}</span>
          <span className="font-medium text-slate-900 tabular-nums whitespace-nowrap">{vnd(amount!)}</span>
        </div>
      ))}
    </>
  );
}
