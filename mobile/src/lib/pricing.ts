import type { FacilityPolicy, Penalty, Rental, Vehicle } from '@/api/types';

/** Giá trị mặc định của máy chủ, dùng khi chưa tải được cài đặt */
export const DEFAULT_POLICY: FacilityPolicy = {
  kmLimitPerDay: 350, excessKmRate: 3000, tankLitres: 45, fuelPricePerLitre: 25000, fuelServiceFee: 50000, lateFeePerHour: 70000,
  cleaningFeeMin: 70000, cleaningFeeMax: 150000, deodorizeFee: 500000, hasDepositAccount: false,
};

export const ADD_ON_PER_DAY = 50_000;
export const KM_PACKAGES = [
  { km: 0, price: 0 }, { km: 50, price: 80_000 }, { km: 100, price: 150_000 }, { km: 200, price: 300_000 }, { km: 500, price: 600_000 },
];

/** Phí giao xe do máy chủ tính theo khoảng cách; đây là khu vực khách chọn */
export const DELIVERY_AREAS = [
  { km: 5, name: 'Phố Nối, Bần Yên Nhân', note: 'TX Mỹ Hào, dưới 5 km' },
  { km: 8, name: 'Yên Mỹ', note: 'Khoảng 8 km' },
  { km: 12, name: 'Văn Lâm', note: 'Như Quỳnh, Quốc lộ 5, khoảng 12 km' },
  { km: 14, name: 'Cẩm Giàng', note: 'Hải Dương, khoảng 14 km' },
  { km: 16, name: 'Khoái Châu', note: 'Khoảng 16 km' },
  { km: 16, name: 'Văn Giang', note: 'Ocean Park 2 và 3, khoảng 16 km' },
  { km: 19, name: 'Gia Lâm', note: 'Ocean Park 1, khoảng 19 km' },
];
/** Giá thuê, cọc của cả đội xe để viết bảng giá; null khi chưa có xe */
export function fleetFacts(vehicles: Vehicle[] = []) {
  if (!vehicles.length) return null;
  const range = (read: (v: Vehicle) => number) => { const all = vehicles.map(read); return { min: Math.min(...all), max: Math.max(...all) }; };
  return {
    count: vehicles.length, rate: range((v) => v.dailyRate), deposit: range((v) => v.requiredDeposit), seats: range((v) => v.seats), year: range((v) => v.year),
    company: vehicles.filter((v) => v.ownershipType === 'Company').length, partner: vehicles.filter((v) => v.ownershipType === 'Partner').length,
  };
}

export const deliveryFee = (km: number) => (km > 0 ? Math.max(50_000, Math.ceil(km) * 25_000) : 0);

const HOUR = 3_600_000;
export const rentalDays = (startMs: number, endMs: number) => Math.max(1, Math.ceil((endMs - startMs) / (24 * HOUR)));

export interface BookingOptions { deliveryKm: number; insurance: boolean; childSeat: boolean; extraKm: number }

/** Bản tính trước cho khách xem; số chốt là số máy chủ trả về trong đơn */
export function quote(vehicle: Pick<Vehicle, 'dailyRate' | 'requiredDeposit'>, startMs: number, endMs: number, o: BookingOptions) {
  const days = rentalDays(startMs, endMs);
  const base = days * vehicle.dailyRate;
  const insurance = o.insurance ? days * ADD_ON_PER_DAY : 0;
  const childSeat = o.childSeat ? days * ADD_ON_PER_DAY : 0;
  const extraKm = KM_PACKAGES.find((p) => p.km === o.extraKm)?.price ?? 0;
  const delivery = deliveryFee(o.deliveryKm);
  return { days, base, insurance, childSeat, extraKm, delivery, total: base + insurance + childSeat + extraKm + delivery, deposit: vehicle.requiredDeposit };
}

/** Tính trước phụ phí khi nhận xe về, cùng công thức với máy chủ (RentalService.HandoverReturn) */
export function estimatePenalty(rental: Rental, policy: FacilityPolicy, input: {
  deliveryOdo: number; deliveryFuel: number; odo: number; fuel: number; atMs: number; cleaning: number; deodorize: boolean; damage: number;
}): Penalty {
  const allowance = rental.rentalDays * policy.kmLimitPerDay + (rental.addOnExtendedDistanceKm ?? 0);
  const excessKm = Math.max(0, input.odo - input.deliveryOdo - allowance);
  const fuelShortagePercent = Math.max(0, input.deliveryFuel - input.fuel);
  const litres = Math.ceil((fuelShortagePercent * policy.tankLitres) / 100);
  const lateMs = input.atMs - Date.parse(rental.endDate);
  const lateHours = lateMs > HOUR ? Math.ceil(lateMs / HOUR) : 0;
  const latePenalty = !lateHours ? 0 : lateMs < 5 * HOUR ? lateHours * policy.lateFeePerHour : Math.ceil(lateHours / 24) * rental.dailyRateSnapshot;
  const excessKmPenalty = excessKm * policy.excessKmRate;
  const fuelPenalty = fuelShortagePercent > 0 ? litres * policy.fuelPricePerLitre + policy.fuelServiceFee : 0;
  const cleaningPenalty = input.cleaning + (input.deodorize ? policy.deodorizeFee : 0);
  return {
    excessKm, excessKmPenalty, fuelShortagePercent, fuelPenalty, lateHours, latePenalty, cleaningPenalty, damagePenalty: input.damage,
    totalPenalty: excessKmPenalty + fuelPenalty + latePenalty + cleaningPenalty + input.damage,
  };
}
