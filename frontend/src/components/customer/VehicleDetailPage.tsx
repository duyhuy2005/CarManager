import { photoUrl } from '../../api';
import React, { useEffect, useState } from 'react';
import { ConfigProvider, DatePicker, Modal } from 'antd';
import { message } from '../../antdStatic';
import type { User, Vehicle } from '../../types';
import { rentalsApi, vehiclesApi, authApi } from '../../api';
import type { FacilityPolicy } from '../../api';
import { useFacility } from '../../facility';
import { VehicleReviews } from './VehicleReviews';
import dayjs, { Dayjs } from 'dayjs';
import { ArrowLeft, Calendar, Heart, Images, Fuel, Gauge, Link2, MapPin, Settings2, Users } from 'lucide-react';
import { VehiclePhotoViewer } from '../shared/VehiclePhotoViewer';
import { photosOf } from '../../vehiclePhotos';
import '../../home.css';

/*
  Vehicle detail (customer). Unslop pass:
  - only the car's own photo (the extra gallery showed other cars)
  - no invented rating, trip counts, reviews, owner response rates, discount or promo codes
  - no per-seat fuel guess and no amenity list that was the same for every car
  - the price block is a receipt: rental days x daily rate, delivery, add-ons, then the deposit apart
*/

// Cùng bảng giá với máy chủ (RentalRules): phần tạm tính phải khớp số tiền trên đơn
const DELIVERY_PER_KM = 25_000;
const DELIVERY_MIN = 50_000;
const MAX_DELIVERY_KM = 20;
const MIN_HOURS = 4;
const MAX_DAYS = 30;
const MAPS_URL =
  'https://www.google.com/maps/search/?api=1&query=' +
  encodeURIComponent('Nguyễn Văn Linh, Bần Yên Nhân, Mỹ Hào, Hưng Yên');

const KM_PACKAGES = [
  { km: 50, price: 80_000 },
  { km: 100, price: 150_000 },
  { km: 200, price: 300_000 },
  { km: 500, price: 600_000 },
];

// Phụ phí lấy từ cài đặt của cơ sở (cùng số máy chủ dùng khi nghiệm thu); số dưới đây chỉ dùng khi chưa tải được
const surcharges = (f: FacilityPolicy | null) => {
  const km = f?.kmLimitPerDay ?? 350;
  const n = (v: number) => v.toLocaleString('vi-VN');
  return [
    { name: 'Vượt giới hạn quãng đường', value: `${n(f?.excessKmRate ?? 3000)} đ/km`, desc: `Khi đi quá ${n(km)} km cho mỗi ngày thuê` },
    { name: 'Trả xe muộn', value: `${n(f?.lateFeePerHour ?? 70000)} đ/giờ`, desc: 'Trễ đến 1 giờ không tính; trễ từ 5 giờ tính theo ngày thuê' },
    { name: 'Vệ sinh xe', value: f ? `${n(f.cleaningFeeMin)} – ${n(f.cleaningFeeMax)} đ` : 'theo mức bẩn', desc: 'Khi xe trả về nhiều bùn đất, vết bẩn' },
    { name: 'Khử mùi', value: `${n(f?.deodorizeFee ?? 500000)} đ`, desc: 'Khi xe trả về ám mùi thuốc lá hoặc thực phẩm' },
    { name: 'Bù nhiên liệu', value: 'theo số lít thiếu', desc: 'Trả xe với mức xăng thấp hơn lúc nhận, cộng phí nạp' },
  ];
};

const RULES = [
  'Thanh toán tiền thuê khi nhận xe',
  'Dùng xe đúng mục đích, không dùng vào việc trái pháp luật',
  'Không cầm cố, thế chấp xe thuê',
  'Không hút thuốc, không xả rác trong xe',
  'Không chở hàng cấm, hàng dễ cháy nổ hoặc thực phẩm nặng mùi',
];

const vnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} đ`;

interface VehicleDetailPageProps {
  vehicle: Vehicle;
  currentUser: User | null;
  initialRange: [Dayjs | null, Dayjs | null];
  serviceMode?: 'self-drive' | 'with-driver' | 'long-term';
  allVehicles?: Vehicle[];
  onBackToCatalog: () => void;
  onBookingSuccess: (bookingCode: string) => void;
  onRequireLogin: () => void;
  onSelectVehicle?: (vehicle: Vehicle) => void;
}

const readFeatures = (json?: string): string[] => {
  try {
    const list = JSON.parse(json || '[]');
    return Array.isArray(list) ? list.map(String) : [];
  } catch {
    return [];
  }
};

export const VehicleDetailPage: React.FC<VehicleDetailPageProps> = ({
  vehicle,
  currentUser,
  initialRange,
  allVehicles = [],
  onBackToCatalog,
  onBookingSuccess,
  onRequireLogin,
  onSelectVehicle,
}) => {
  // Số chuyến có thật (đơn đã hoàn tất); danh sách xe không kèm số này nên tải riêng
  const facility = useFacility();
  // Tiêu đề và mô tả riêng cho từng xe (tab trình duyệt, lưu dấu trang); trả lại tiêu đề chung khi rời trang
  useEffect(() => {
    const prevTitle = document.title;
    const meta = document.querySelector('meta[name="description"]');
    const prevDesc = meta?.getAttribute('content') ?? '';
    const name = [vehicle.make, vehicle.model, vehicle.year].filter(Boolean).join(' ');
    document.title = `Thuê ${name} tự lái ở Mỹ Hào | CarRental Mỹ Hào`;
    meta?.setAttribute('content', `Thuê ${name}, ${vehicle.seats ?? ''} chỗ, ${Number(vehicle.dailyRate).toLocaleString('vi-VN')} đ/ngày tại TX Mỹ Hào. Xem lịch trống và đặt online.`);
    return () => { document.title = prevTitle; meta?.setAttribute('content', prevDesc); };
  }, [vehicle.id, vehicle.make, vehicle.model, vehicle.year, vehicle.seats, vehicle.dailyRate]);
  const [completedTrips, setCompletedTrips] = useState<number | null>(vehicle.completedTrips ?? null);
  useEffect(() => {
    let live = true;
    vehiclesApi.getById(vehicle.id).then((r) => { if (live) setCompletedTrips(r.data.completedTrips ?? 0); }).catch(() => {});
    return () => { live = false; };
  }, [vehicle.id]);

  // Xe yêu thích: chỉ tài khoản khách
  const canFavorite = currentUser?.role === 'Customer';
  const [isFavorite, setIsFavorite] = useState(false);
  useEffect(() => {
    if (!canFavorite) return;
    let live = true;
    authApi.getFavorites().then((rows) => { if (live) setIsFavorite(rows.some((r) => r.vehicleId === vehicle.id)); }).catch(() => {});
    return () => { live = false; };
  }, [canFavorite, vehicle.id]);
  const toggleFavorite = async () => {
    try {
      const res = isFavorite ? await authApi.removeFavorite(vehicle.id) : await authApi.addFavorite(vehicle.id);
      setIsFavorite(!isFavorite);
      message.success(res.message);
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Chưa lưu được xe yêu thích.');
    }
  };
  // Khu vực đã chọn ở trang tìm xe: "khoảng N km" thì điền sẵn giao tận nơi với mức gần nhất không thấp hơn
  const areaKm = (() => {
    const a = sessionStorage.getItem('carrental_delivery_area') ?? '';
    const m = /(?:dưới|khoảng)\s*(\d+)\s*km/.exec(a);
    if (!m) return null;
    const km = Number(m[1]);
    return [2, 5, 10, 15, MAX_DELIVERY_KM].find((k) => k >= km) ?? MAX_DELIVERY_KM;
  })();
  const [deliveryMethod, setDeliveryMethod] = useState<'SelfPickup' | 'DoorDelivery'>(areaKm ? 'DoorDelivery' : 'SelfPickup');
  const [distanceKm, setDistanceKm] = useState<number>(areaKm ?? 5);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [loading, setLoading] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  const [isDateOpen, setIsDateOpen] = useState(false);
  const [passengerInsurance, setPassengerInsurance] = useState(false);
  const [childSeat, setChildSeat] = useState(false);
  const [kmPackage, setKmPackage] = useState<number>(0);

  const defaultStart = initialRange[0] || dayjs().add(2, 'hour').second(0).millisecond(0);
  const defaultEnd = initialRange[1] || defaultStart.add(1, 'day');
  const [range, setRange] = useState<[Dayjs | null, Dayjs | null]>([defaultStart, defaultEnd]);
  const [tempRange, setTempRange] = useState<[Dayjs | null, Dayjs | null]>(range);

  useEffect(() => {
    if (initialRange[0] && initialRange[1]) setRange([initialRange[0], initialRange[1]]);
  }, [initialRange]);

  const hours = range[0] && range[1] ? Math.max(1, range[1].diff(range[0], 'hour', true)) : 24;
  const days = Math.max(1, Math.ceil(hours / 24));

  const rentalFee = vehicle.dailyRate * days;
  const deliveryFee = deliveryMethod === 'DoorDelivery' ? Math.max(DELIVERY_MIN, DELIVERY_PER_KM * Math.ceil(distanceKm)) : 0;
  const passengerFee = passengerInsurance ? 50_000 * days : 0;
  const childSeatFee = childSeat ? 50_000 * days : 0;
  const kmFee = KM_PACKAGES.find((p) => p.km === kmPackage)?.price ?? 0;
  const total = rentalFee + deliveryFee + passengerFee + childSeatFee + kmFee;

  // Kiểm tra lại lịch trống mỗi khi khách đổi giờ nhận/trả trên trang này
  const [period, setPeriod] = useState<{ busy: boolean; reason?: string; checking: boolean }>({
    busy: vehicle.isAvailableForPeriod === false,
    reason: vehicle.unavailableReason ?? undefined,
    checking: false,
  });
  useEffect(() => {
    const [start, end] = range;
    if (!start || !end || !end.isAfter(start)) return;
    let alive = true;
    setPeriod((p) => ({ ...p, checking: true }));
    vehiclesApi
      .getAll({ startDate: start.toISOString(), endDate: end.toISOString() })
      .then((res) => {
        if (!alive) return;
        const me = res.data.find((v) => v.id === vehicle.id);
        setPeriod({ busy: !me || me.isAvailableForPeriod === false, reason: me ? me.unavailableReason ?? undefined : 'Xe hiện không nhận đặt', checking: false });
      })
      .catch(() => alive && setPeriod((p) => ({ ...p, checking: false })));
    return () => {
      alive = false;
    };
  }, [range, vehicle.id]);
  const busy = period.busy;
  const rangeProblem =
    hours < MIN_HOURS ? `Thời gian thuê tối thiểu ${MIN_HOURS} giờ` : hours > MAX_DAYS * 24 ? `Mỗi đơn tối đa ${MAX_DAYS} ngày` : null;
  const owner =
    vehicle.ownershipType === 'Partner'
      ? `Xe chủ ký gửi${vehicle.partnerName ? ` (${vehicle.partnerName})` : ''}. Cơ sở kiểm tra, bàn giao và nhận lại xe`
      : 'Xe của cơ sở CarRental Mỹ Hào. Cơ sở bảo dưỡng, bàn giao và nhận lại xe';

  const similar = allVehicles
    .filter((v) => v.id !== vehicle.id)
    .sort((a, b) => Math.abs(a.seats - vehicle.seats) - Math.abs(b.seats - vehicle.seats) || Math.abs(a.dailyRate - vehicle.dailyRate) - Math.abs(b.dailyRate - vehicle.dailyRate))
    .slice(0, 4);

  const handleBook = async () => {
    if (!currentUser) {
      message.warning('Đăng nhập tài khoản khách hàng để đặt xe');
      onRequireLogin();
      return;
    }
    if (currentUser.role !== 'Customer' && currentUser.role !== 'Admin') {
      message.error('Chỉ tài khoản khách hàng mới đặt được xe');
      return;
    }
    const [start, end] = range;
    if (!start || !end || !end.isAfter(start)) {
      message.error('Giờ trả xe phải sau giờ nhận xe');
      return;
    }
    if (rangeProblem) {
      message.error(rangeProblem);
      return;
    }
    if (busy) {
      message.error(period.reason || 'Xe đã có lịch trong giờ bạn chọn');
      return;
    }
    if (deliveryMethod === 'DoorDelivery' && deliveryAddress.trim().length < 10) {
      message.error('Nhập địa chỉ nhận xe cụ thể (ít nhất 10 ký tự)');
      return;
    }
    try {
      setLoading(true);
      const payload = {
        vehicleId: vehicle.id,
        startDate: start.toISOString(),
        endDate: end.toISOString(),
        deliveryMethod,
        deliveryAddress: deliveryMethod === 'DoorDelivery' ? deliveryAddress.trim() : undefined,
        deliveryDistanceKm: deliveryMethod === 'DoorDelivery' ? distanceKm : 0,
        addOnPassengerInsurance: passengerInsurance,
        addOnChildSeat: childSeat,
        addOnExtendedDistanceKm: kmPackage,
      };
      const res = await rentalsApi.create(payload);
      if (res.success) {
        message.success(`Đã gửi đơn đặt xe, mã chuyến ${res.bookingCode}. Theo dõi trong Chuyến của tôi`);
        onBookingSuccess(res.bookingCode);
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Chưa gửi được đơn đặt xe, thử lại sau ít phút');
    } finally {
      setLoading(false);
    }
  };

  const photos = photosOf(vehicle);
  const damages = photos.filter((p) => p.group === 'damage');
  const clean = photos.filter((p) => p.group !== 'damage');
  const tiles = clean.slice(0, clean.length >= 4 ? 4 : 1);
  const features = readFeatures(vehicle.featuresJson);

  const specs = [
    { icon: Users, label: 'Số chỗ', value: `${vehicle.seats} chỗ` },
    { icon: Settings2, label: 'Hộp số', value: vehicle.transmission },
    { icon: Fuel, label: 'Nhiên liệu', value: vehicle.fuelType },
    { icon: Gauge, label: 'Đã đi', value: `${vehicle.currentOdometerKm.toLocaleString('vi-VN')} km` },
  ];

  return (
    <ConfigProvider
      theme={{ token: { colorPrimary: '#007a3d', borderRadius: 2, fontFamily: '"Work Sans", system-ui, sans-serif' } }}
    >
      <div className="cr-page cr-detail">
        <div className="wrap cr-wrap">
          <div className="cr-detail__top">
            <button type="button" className="cr-link" onClick={onBackToCatalog}>
              <ArrowLeft className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" /> Danh sách xe
            </button>
            <button
              type="button"
              className="cr-link"
              onClick={() => {
                navigator.clipboard?.writeText(window.location.href);
                message.success('Đã chép liên kết');
              }}
            >
              <Link2 className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" /> Chép liên kết
            </button>
            {canFavorite && (
              <button type="button" className="cr-link" aria-pressed={isFavorite} onClick={toggleFavorite}>
                <Heart className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" fill={isFavorite ? 'currentColor' : 'none'} />
                {isFavorite ? 'Đã lưu yêu thích' : 'Lưu yêu thích'}
              </button>
            )}
          </div>

          <div className="cr-detail__grid">
            {/* Left: the car */}
            <div className="cr-detail__main">
              <div className={`cr-detail__gallery${tiles.length === 4 ? ' cr-detail__gallery--mosaic' : ''}`}>
                {tiles.map((p, i) => (
                  <button key={p.url} type="button" className="cr-photo cr-detail__tile" aria-label={`Xem ảnh ${i + 1} của ${vehicle.make} ${vehicle.model}`} onClick={() => setViewing(p.url)}>
                    <img src={photoUrl(p.url)} alt="" />
                  </button>
                ))}
                {photos.length > 1 && (
                  <button type="button" className="cr-detail__all" onClick={() => setViewing(photos[0].url)}>
                    <Images className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" /> Xem tất cả {photos.length} ảnh
                  </button>
                )}
              </div>
              {viewing && <VehiclePhotoViewer title={`${vehicle.make} ${vehicle.model}`} photos={photos} startUrl={viewing} onClose={() => setViewing(null)} />}

              <header className="cr-detail__head">
                <span className="cr-plate">{vehicle.licensePlate}</span>
                <h1 className="cr-h2">
                  {vehicle.make} {vehicle.model} {vehicle.year}
                </h1>
                <p className="cr-body cr-muted">
                  {vehicle.color}{completedTrips ? ` · Đã cho thuê ${completedTrips} chuyến` : ''} · {period.checking ? 'Đang kiểm tra lịch' : busy ? period.reason || 'Chưa đặt được trong giờ bạn chọn' : 'Còn trống trong giờ bạn chọn'}
                </p>
              </header>

              <dl className="cr-specs">
                {specs.map(({ icon: Icon, label, value }) => (
                  <div key={label}>
                    <dt>
                      <Icon className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" /> {label}
                    </dt>
                    <dd className="cr-num">{value}</dd>
                  </div>
                ))}
              </dl>

              {features.length > 0 && (
                <section className="cr-detail__block">
                  <h2 className="cr-name">Tiện nghi trên xe</h2>
                  <p className="cr-body">{features.join(', ')}</p>
                </section>
              )}

              {vehicle.description && (
                <section className="cr-detail__block">
                  <h2 className="cr-name">Về chiếc xe này</h2>
                  <p className="cr-body">{vehicle.description}</p>
                </section>
              )}

              {damages.length > 0 && (
                <section className="cr-detail__block">
                  <h2 className="cr-name">Vết trầy xước hiện có</h2>
                  <p className="cr-body cr-muted">Cơ sở đã ghi nhận trước khi giao, đối chiếu lại cùng bạn lúc nhận xe</p>
                  <ul className="cr-damage">
                    {damages.map((p) => (
                      <li key={p.url}>
                        <button type="button" className="cr-photo" aria-label={`Xem ảnh ${p.note || 'vết trầy xước'}`} onClick={() => setViewing(p.url)}><img src={photoUrl(p.url)} alt="" loading="lazy" /></button>
                        {p.note && <span>{p.note}</span>}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <section className="cr-detail__block">
                <h2 className="cr-name">Nhận xe ở đâu</h2>
                <p className="cr-body">{owner}</p>
                <p className="cr-body">
                  <MapPin className="w-4 h-4 cr-inline-icon" strokeWidth={1.5} aria-hidden="true" />
                  Đường Nguyễn Văn Linh, phường Bần Yên Nhân, TX Mỹ Hào
                </p>
                <a className="cr-link" href={MAPS_URL} target="_blank" rel="noreferrer">
                  Xem đường đến cơ sở
                </a>
              </section>

              <section className="cr-detail__block">
                <h2 className="cr-name">Giấy tờ khi nhận xe</h2>
                <p className="cr-body cr-muted">Mang một trong hai bộ</p>
                <ul className="cr-plain-list">
                  <li>Giấy phép lái xe và CCCD gắn chip, đối chiếu qua VNeID</li>
                  <li>Giấy phép lái xe để đối chiếu và hộ chiếu, cơ sở giữ lại đến khi trả xe</li>
                </ul>
              </section>

              <section className="cr-detail__block">
                <h2 className="cr-name">Tiền cọc và bảo hiểm</h2>
                <p className="cr-body">
                  Cọc <span className="cr-num">{vnd(vehicle.requiredDeposit)}</span>, hoàn lại sau khi trả xe, trừ phụ phí và hư hỏng nếu có.
                  Hư hỏng do người thuê gây ra được tính theo biên bản có ảnh; từ 2.000.000 đ trở lên kèm báo giá của gara.
                  Huỷ trước giờ nhận xe từ 72 giờ hoàn toàn bộ cọc, từ 24 đến dưới 72 giờ giữ 50%, dưới 24 giờ không hoàn.
                </p>
              </section>

              <VehicleReviews vehicleId={vehicle.id} isAdmin={currentUser?.role === 'Admin'} />

              <section className="cr-detail__block">
                <h2 className="cr-name">Quy định khi thuê</h2>
                <ul className="cr-plain-list">
                  {RULES.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </section>

              <section className="cr-detail__block">
                <h2 className="cr-name">Phụ phí có thể phát sinh</h2>
                <ul className="cr-rows">
                  {surcharges(facility).map((s) => (
                    <li key={s.name}>
                      <span className="cr-rows__name">{s.name}</span>
                      <span className="cr-rows__value">{s.value}</span>
                      <span className="cr-rows__desc">{s.desc}</span>
                    </li>
                  ))}
                </ul>
              </section>

            </div>

            {/* Right: the booking receipt */}
            <aside className="cr-receipt" aria-label="Đặt xe">
              <p className="cr-receipt__rate">
                <span className="cr-num">{vnd(vehicle.dailyRate)}</span>
                <span className="cr-muted"> /ngày</span>
              </p>

              <button
                type="button"
                className="cr-trip-field cr-receipt__dates"
                onClick={() => {
                  setTempRange(range);
                  setIsDateOpen(true);
                }}
              >
                <Calendar className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                <span className="cr-trip-field__label">Nhận và trả xe</span>
                <span className="cr-trip-field__value cr-num">
                  {range[0] && range[1]
                    ? `${range[0].format('HH:mm DD/MM')} – ${range[1].format('HH:mm DD/MM')}`
                    : 'Chọn giờ'}
                </span>
              </button>

              <fieldset className="cr-receipt__group">
                <legend>Nhận xe</legend>
                <label className="cr-radio">
                  <input
                    type="radio"
                    name="delivery"
                    checked={deliveryMethod === 'SelfPickup'}
                    onChange={() => setDeliveryMethod('SelfPickup')}
                  />
                  <span>Tự đến cơ sở</span>
                  <span className="cr-muted">Miễn phí</span>
                </label>
                <label className="cr-radio">
                  <input
                    type="radio"
                    name="delivery"
                    checked={deliveryMethod === 'DoorDelivery'}
                    onChange={() => setDeliveryMethod('DoorDelivery')}
                  />
                  <span>Giao tận nơi</span>
                  <span className="cr-muted cr-num">25.000 đ/km, tối thiểu 50.000 đ</span>
                </label>
                {deliveryMethod === 'DoorDelivery' && (
                  <label className="cr-select">
                    <span>Khoảng cách từ cơ sở</span>
                    <select value={distanceKm} onChange={(e) => setDistanceKm(Number(e.target.value))}>
                      {[2, 5, 10, 15, MAX_DELIVERY_KM].map((k) => (
                        <option key={k} value={k}>Khoảng {k} km</option>
                      ))}
                    </select>
                    <span className="cr-muted" style={{ fontSize: 12 }}>Nhân viên đối chiếu địa chỉ và quãng đường trước khi duyệt đơn; khai thiếu thì đơn có thể bị từ chối.</span>
                  </label>
                )}
                {deliveryMethod === 'DoorDelivery' && (
                  <label className="cr-select">
                    <span>Địa chỉ nhận xe</span>
                    <input
                      type="text"
                      value={deliveryAddress}
                      maxLength={255}
                      placeholder="Số nhà, đường, phường hoặc xã"
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                    />
                  </label>
                )}
              </fieldset>

              <fieldset className="cr-receipt__group">
                <legend>Dịch vụ thêm</legend>
                <label className="cr-check">
                  <input type="checkbox" checked={passengerInsurance} onChange={(e) => setPassengerInsurance(e.target.checked)} />
                  <span>Bảo hiểm người trên xe</span>
                  <span className="cr-muted cr-num">50.000 đ/ngày</span>
                </label>
                <label className="cr-check">
                  <input type="checkbox" checked={childSeat} onChange={(e) => setChildSeat(e.target.checked)} />
                  <span>Ghế trẻ em dưới 12 tuổi</span>
                  <span className="cr-muted cr-num">50.000 đ/ngày</span>
                </label>
                <label className="cr-select">
                  <span>Thêm quãng đường</span>
                  <select value={kmPackage} onChange={(e) => setKmPackage(Number(e.target.value))}>
                    <option value={0}>Không, giới hạn {(facility?.kmLimitPerDay ?? 350).toLocaleString('vi-VN')} km/ngày</option>
                    {KM_PACKAGES.map((p) => (
                      <option key={p.km} value={p.km}>
                        Thêm {p.km} km, {vnd(p.price)}
                      </option>
                    ))}
                  </select>
                </label>
              </fieldset>

              <dl className="cr-receipt__lines">
                <div>
                  <dt>
                    {vnd(vehicle.dailyRate)} × {days} ngày
                  </dt>
                  <dd>{vnd(rentalFee)}</dd>
                </div>
                {deliveryFee > 0 && (
                  <div>
                    <dt>Giao xe, khoảng {distanceKm} km</dt>
                    <dd>{vnd(deliveryFee)}</dd>
                  </div>
                )}
                {passengerFee > 0 && (
                  <div>
                    <dt>Bảo hiểm người trên xe</dt>
                    <dd>{vnd(passengerFee)}</dd>
                  </div>
                )}
                {childSeatFee > 0 && (
                  <div>
                    <dt>Ghế trẻ em</dt>
                    <dd>{vnd(childSeatFee)}</dd>
                  </div>
                )}
                {kmFee > 0 && (
                  <div>
                    <dt>Thêm {kmPackage} km</dt>
                    <dd>{vnd(kmFee)}</dd>
                  </div>
                )}
                <div className="cr-receipt__total">
                  <dt>Tạm tính</dt>
                  <dd>{vnd(total)}</dd>
                </div>
                <div className="cr-receipt__deposit">
                  <dt>Tiền cọc, hoàn lại khi trả xe</dt>
                  <dd>{vnd(vehicle.requiredDeposit)}</dd>
                </div>
              </dl>

              <button
                type="button"
                className="cr-btn cr-btn--primary cr-receipt__action"
                onClick={handleBook}
                disabled={loading || period.checking || busy || !!rangeProblem}
              >
                {loading ? 'Đang gửi đơn' : busy ? 'Xe đã có lịch trong giờ này' : rangeProblem ?? 'Gửi đơn đặt xe'}
              </button>
              <p className="cr-small cr-muted">Cơ sở xác nhận đơn và số tiền cuối cùng trước khi bạn nhận xe</p>
            </aside>
          </div>
        </div>

        {similar.length > 0 && (
          <section className="cr-detail__similar" aria-labelledby="similar-title">
            <div className="wrap cr-wrap">
              <h2 id="similar-title" className="cr-h2">Xe cùng cỡ</h2>
              <div className="cr-grid cr-fleet">
                {similar.map((c) => (
                  <button key={c.id} type="button" className="cr-car" onClick={() => onSelectVehicle?.(c)}>
                    <span className="cr-photo cr-zoom cr-car__photo" style={{ display: 'block' }}>
                      <img src={photoUrl(c.thumbnailUrl)} alt="" loading="lazy" />
                    </span>
                    <span className="cr-car__body">
                      <span className="cr-plate">{c.licensePlate}</span>
                      <span className="cr-car__name">
                        {c.make} {c.model} {c.year}
                      </span>
                      <span className="cr-body cr-muted">
                        {c.seats} chỗ · {c.transmission} · {c.fuelType}
                      </span>
                      <span className="cr-car__price">
                        <span className="cr-body cr-num" style={{ fontWeight: 500 }}>
                          {vnd(c.dailyRate)}
                          <span className="cr-muted" style={{ fontWeight: 400 }}> /ngày</span>
                        </span>
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        <Modal
          title="Giờ nhận và trả xe"
          open={isDateOpen}
          onCancel={() => setIsDateOpen(false)}
          onOk={() => {
            if (tempRange[0] && tempRange[1]) {
              setRange(tempRange);
              setIsDateOpen(false);
            }
          }}
          okText="Áp dụng"
          cancelText="Huỷ"
          width={520}
        >
          <DatePicker.RangePicker
            showTime={{ format: 'HH:mm' }}
            format="HH:mm, DD/MM/YYYY"
            value={tempRange}
            onChange={(d) => setTempRange(d ? [d[0], d[1]] : [null, null])}
            style={{ width: '100%', height: 48 }}
            placeholder={['Giờ nhận xe', 'Giờ trả xe']}
            disabledDate={(current) => current && current < dayjs().startOf('day')}
          />
        </Modal>
      </div>
    </ConfigProvider>
  );
};
