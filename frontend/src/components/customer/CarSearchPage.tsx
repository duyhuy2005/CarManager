import { photoUrl } from '../../api';
import React, { useMemo, useState } from 'react';
import type { Vehicle } from '../../types';
import { ConfigProvider, DatePicker, Modal } from 'antd';
import dayjs, { Dayjs } from 'dayjs';
import { ArrowLeft, Calendar, MapPin, RotateCcw } from 'lucide-react';
import '../../home.css';

/*
  Car search (customer). Every filter here works on real fleet data from the API:
  seats, brand, gearbox, fuel, ownership, max daily rate, availability for the chosen dates, sort.
  Removed in the unslop pass: invented discounts (by id), strikethrough prices, "5.0 · 30+ trips"
  on every car, filter pills that filtered nothing, and the map view with invented pin positions.
*/

/** Khu vực nhận xe chọn ở trang tìm xe: trang đặt xe đọc lại để điền sẵn cách nhận và khoảng cách giao */
export const DELIVERY_AREA_KEY = 'carrental_delivery_area';
const DELIVERY_AREAS = [
  'Nhận tại cơ sở, đường Nguyễn Văn Linh, TX Mỹ Hào',
  'TX Mỹ Hào: Phố Nối, Bần Yên Nhân (dưới 5 km)',
  'Yên Mỹ: KCN Thăng Long II, QL39 (khoảng 8 km)',
  'Văn Lâm: Như Quỳnh, QL5 (khoảng 12 km)',
  'Cẩm Giàng, Hải Dương (khoảng 14 km)',
  'Khoái Châu (khoảng 16 km)',
  'Văn Giang: Ocean Park 2 và 3 (khoảng 16 km)',
  'Gia Lâm, Hà Nội: Ocean Park 1 (khoảng 19 km)',
];

const vnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} đ`;
const million = (n: number) => {
  const m = n / 1_000_000;
  return `${Number.isInteger(m) ? m : m.toFixed(1).replace('.', ',')} triệu`;
};

interface CarSearchPageProps {
  vehicles: Vehicle[];
  selectedRange: [Dayjs | null, Dayjs | null];
  onRangeChange: (dates: [Dayjs | null, Dayjs | null]) => void;
  onBackToHome: () => void;
  onSelectVehicle: (vehicle: Vehicle) => void;
}

type Filters = {
  seats: 'ALL' | '5' | '7';
  brand: string;
  transmission: 'ALL' | 'Tự động' | 'Số sàn';
  fuel: 'ALL' | 'Xăng' | 'Dầu' | 'Điện';
  ownership: 'ALL' | 'Company' | 'Partner';
  maxPrice: number;
  sort: 'DEFAULT' | 'PRICE_ASC' | 'PRICE_DESC' | 'SEATS_DESC';
  freeOnly: boolean;
};

const DEFAULT_FILTERS: Filters = {
  seats: 'ALL',
  brand: 'ALL',
  transmission: 'ALL',
  fuel: 'ALL',
  ownership: 'ALL',
  maxPrice: 0,
  sort: 'DEFAULT',
  freeOnly: false,
};

export const CarSearchPage: React.FC<CarSearchPageProps> = ({
  vehicles,
  selectedRange,
  onRangeChange,
  onBackToHome,
  onSelectVehicle,
}) => {
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [area, setArea] = useState<string>(() => {
    const saved = sessionStorage.getItem(DELIVERY_AREA_KEY);
    return saved && DELIVERY_AREAS.includes(saved) ? saved : DELIVERY_AREAS[0];
  });
  const [isAreaOpen, setIsAreaOpen] = useState(false);
  const [isDateOpen, setIsDateOpen] = useState(false);
  const [tempRange, setTempRange] = useState<[Dayjs | null, Dayjs | null]>(selectedRange);

  const set = <K extends keyof Filters>(key: K, value: Filters[K]) => setFilters((f) => ({ ...f, [key]: value }));
  const changed = JSON.stringify(filters) !== JSON.stringify(DEFAULT_FILTERS);

  // Options come from the fleet itself, so nothing is offered that cannot match.
  const brands = useMemo(() => Array.from(new Set(vehicles.map((v) => v.make))).sort(), [vehicles]);
  const priceSteps = useMemo(() => {
    if (!vehicles.length) return [] as number[];
    const max = Math.max(...vehicles.map((v) => v.dailyRate));
    const steps: number[] = [];
    for (let p = 800_000; p < max; p += p < 1_000_000 ? 200_000 : 500_000) steps.push(p);
    return steps;
  }, [vehicles]);

  const cars = useMemo(() => {
    const list = vehicles.filter((v) => {
      if (filters.seats === '5' && v.seats > 5) return false;
      if (filters.seats === '7' && v.seats < 7) return false;
      if (filters.brand !== 'ALL' && v.make !== filters.brand) return false;
      if (filters.transmission !== 'ALL' && !v.transmission.includes(filters.transmission)) return false;
      if (filters.fuel !== 'ALL' && !v.fuelType.includes(filters.fuel)) return false;
      if (filters.ownership !== 'ALL' && v.ownershipType !== filters.ownership) return false;
      if (filters.maxPrice && v.dailyRate > filters.maxPrice) return false;
      if (filters.freeOnly && v.isAvailableForPeriod === false) return false;
      return true;
    });
    if (filters.sort === 'PRICE_ASC') list.sort((a, b) => a.dailyRate - b.dailyRate);
    if (filters.sort === 'PRICE_DESC') list.sort((a, b) => b.dailyRate - a.dailyRate);
    if (filters.sort === 'SEATS_DESC') list.sort((a, b) => b.seats - a.seats);
    return list;
  }, [vehicles, filters]);

  const freeCount = cars.filter((v) => v.isAvailableForPeriod !== false).length;
  const rangeText =
    selectedRange[0] && selectedRange[1]
      ? `${selectedRange[0].format('HH:mm DD/MM')} – ${selectedRange[1].format('HH:mm DD/MM')}`
      : 'Chọn giờ nhận và trả xe';

  return (
    <ConfigProvider
      theme={{ token: { colorPrimary: '#007a3d', borderRadius: 2, fontFamily: '"Work Sans", system-ui, sans-serif' } }}
    >
      <div className="cr-page cr-search">
        {/* Toolbar: the trip (dates, place) and the filters */}
        <div className="cr-toolbar">
          <div className="wrap cr-wrap">
            <div className="cr-toolbar__trip">
              <button type="button" className="cr-icon-btn" onClick={onBackToHome} aria-label="Về trang chủ">
                <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
              </button>
              <button
                type="button"
                className="cr-trip-field"
                onClick={() => {
                  setTempRange(selectedRange);
                  setIsDateOpen(true);
                }}
              >
                <Calendar className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                <span className="cr-trip-field__label">Nhận và trả xe</span>
                <span className="cr-trip-field__value cr-num">{rangeText}</span>
              </button>
              <button type="button" className="cr-trip-field" onClick={() => setIsAreaOpen(true)}>
                <MapPin className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                <span className="cr-trip-field__label">Nhận xe ở</span>
                <span className="cr-trip-field__value">{area}</span>
              </button>
            </div>

            <div className="cr-filters" role="group" aria-label="Bộ lọc xe">
              <label className="cr-select">
                <span>Số chỗ</span>
                <select value={filters.seats} onChange={(e) => set('seats', e.target.value as Filters['seats'])}>
                  <option value="ALL">Tất cả</option>
                  <option value="5">4–5 chỗ</option>
                  <option value="7">7–8 chỗ</option>
                </select>
              </label>
              <label className="cr-select">
                <span>Hãng</span>
                <select value={filters.brand} onChange={(e) => set('brand', e.target.value)}>
                  <option value="ALL">Tất cả</option>
                  {brands.map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              </label>
              <label className="cr-select">
                <span>Hộp số</span>
                <select
                  value={filters.transmission}
                  onChange={(e) => set('transmission', e.target.value as Filters['transmission'])}
                >
                  <option value="ALL">Tất cả</option>
                  <option value="Tự động">Tự động</option>
                  <option value="Số sàn">Số sàn</option>
                </select>
              </label>
              <label className="cr-select">
                <span>Nhiên liệu</span>
                <select value={filters.fuel} onChange={(e) => set('fuel', e.target.value as Filters['fuel'])}>
                  <option value="ALL">Tất cả</option>
                  <option value="Xăng">Xăng</option>
                  <option value="Dầu">Dầu</option>
                  <option value="Điện">Điện</option>
                </select>
              </label>
              <label className="cr-select">
                <span>Giá tối đa</span>
                <select value={filters.maxPrice} onChange={(e) => set('maxPrice', Number(e.target.value))}>
                  <option value={0}>Không giới hạn</option>
                  {priceSteps.map((p) => (
                    <option key={p} value={p}>{vnd(p)}/ngày</option>
                  ))}
                </select>
              </label>
              <label className="cr-select">
                <span>Xe của</span>
                <select
                  value={filters.ownership}
                  onChange={(e) => set('ownership', e.target.value as Filters['ownership'])}
                >
                  <option value="ALL">Tất cả</option>
                  <option value="Company">Cơ sở</option>
                  <option value="Partner">Chủ xe ký gửi</option>
                </select>
              </label>
              <label className="cr-check">
                <input
                  type="checkbox"
                  checked={filters.freeOnly}
                  onChange={(e) => set('freeOnly', e.target.checked)}
                />
                <span>Chỉ xe còn trống</span>
              </label>
              {changed && (
                <button type="button" className="cr-link cr-filters__reset" onClick={() => setFilters(DEFAULT_FILTERS)}>
                  <RotateCcw className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" /> Xoá bộ lọc
                </button>
              )}
            </div>
          </div>
        </div>

        <section className="cr-results" aria-labelledby="results-title">
          <div className="wrap cr-wrap">
            <div className="cr-results__head">
              <h1 id="results-title" className="cr-h2">
                {cars.length} xe <span className="cr-muted">· {freeCount} còn trống cho lịch này</span>
              </h1>
              <label className="cr-select cr-select--inline">
                <span>Sắp xếp</span>
                <select value={filters.sort} onChange={(e) => set('sort', e.target.value as Filters['sort'])}>
                  <option value="DEFAULT">Mặc định</option>
                  <option value="PRICE_ASC">Giá thấp đến cao</option>
                  <option value="PRICE_DESC">Giá cao đến thấp</option>
                  <option value="SEATS_DESC">Nhiều chỗ trước</option>
                </select>
              </label>
            </div>

            {cars.length ? (
              <div className="cr-grid cr-fleet">
                {cars.map((v) => {
                  const busy = v.isAvailableForPeriod === false;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      className={`cr-car${busy ? ' cr-car--busy' : ''}`}
                      onClick={() => onSelectVehicle(v)}
                    >
                      <span className="cr-photo cr-zoom cr-car__photo" style={{ display: 'block' }}>
                        <img src={photoUrl(v.thumbnailUrl)} alt="" loading="lazy" />
                        {busy && <span className="cr-car__state">Chưa đặt được</span>}
                      </span>
                      <span className="cr-car__body">
                        <span className="cr-plate">{v.licensePlate}</span>
                        <span className="cr-car__name">
                          {v.make} {v.model} {v.year}
                        </span>
                        <span className="cr-body cr-muted">
                          {v.seats} chỗ · {v.transmission} · {v.fuelType}
                        </span>
                        <span className="cr-car__price">
                          <span className="cr-body cr-num" style={{ fontWeight: 500 }}>
                            {vnd(v.dailyRate)}
                            <span className="cr-muted" style={{ fontWeight: 400 }}> /ngày</span>
                          </span>
                          <span className="cr-small cr-muted cr-num">Cọc {million(v.requiredDeposit)}</span>
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="cr-empty">
                <p className="cr-name">Không có xe khớp với bộ lọc này</p>
                <p className="cr-body cr-muted">Thử bỏ bớt một điều kiện, hoặc đổi giờ nhận xe.</p>
                <button type="button" className="cr-btn cr-btn--secondary" onClick={() => setFilters(DEFAULT_FILTERS)}>
                  Xoá bộ lọc
                </button>
              </div>
            )}
          </div>
        </section>

        <Modal
          title="Nhận xe ở đâu"
          open={isAreaOpen}
          onCancel={() => setIsAreaOpen(false)}
          footer={null}
          width={520}
        >
          <p className="cr-body cr-muted" style={{ marginBottom: 12 }}>
            Cơ sở giao xe trong bán kính 20 km, phí 25.000 đ/km.
          </p>
          <div className="cr-choice-list">
            {DELIVERY_AREAS.map((a) => (
              <button
                key={a}
                type="button"
                className="cr-choice"
                aria-pressed={area === a}
                onClick={() => {
                  setArea(a);
                  sessionStorage.setItem(DELIVERY_AREA_KEY, a);
                  setIsAreaOpen(false);
                }}
              >
                {a}
              </button>
            ))}
          </div>
        </Modal>

        <Modal
          title="Giờ nhận và trả xe"
          open={isDateOpen}
          onCancel={() => setIsDateOpen(false)}
          onOk={() => {
            if (tempRange[0] && tempRange[1]) {
              onRangeChange(tempRange);
              setIsDateOpen(false);
            }
          }}
          okText="Áp dụng"
          cancelText="Huỷ"
          width={520}
        >
          <p className="cr-body cr-muted" style={{ marginBottom: 12 }}>
            Xe trả đúng giờ có thể giao tiếp cho khách sau ngay giờ đó.
          </p>
          <DatePicker.RangePicker
            showTime={{ format: 'HH:mm' }}
            format="HH:mm, DD/MM/YYYY"
            value={tempRange}
            onChange={(dates) => {
              if (dates && dates[0] && dates[1]) setTempRange([dates[0], dates[1]]);
              else if (dates && dates[0]) setTempRange([dates[0], dates[0].add(1, 'day')]);
              else setTempRange([null, null]);
            }}
            style={{ width: '100%', height: 48 }}
            placeholder={['Giờ nhận xe', 'Giờ trả xe']}
            disabledDate={(current) => current && current < dayjs().startOf('day')}
          />
        </Modal>
      </div>
    </ConfigProvider>
  );
};
