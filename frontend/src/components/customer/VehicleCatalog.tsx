import { photoUrl } from '../../api';
import React, { useEffect, useMemo } from 'react';
import type { Vehicle } from '../../types';
import { ConfigProvider, DatePicker } from 'antd';
import dayjs, { Dayjs } from 'dayjs';
import '../../home.css';

const { RangePicker } = DatePicker;

/*
  Customer home page (kind: place — a car-rental depot in TX Mỹ Hào, Hưng Yên).
  Plan, one screen each at 1440x900:
    1 hero       the place hero: a family SUV full-bleed, h1 + dates + "Tìm xe trống"
    2 co-so      visit: address, hours, delivery radius, documents; photograph of the depot
    3 xe         the offer as goods: four cars from the live fleet, price per day
    4 bang-gia   prices as ruled rows (from the fleet's own rates) + a pair of photographs
    5 chuan-bi   story row: how each car is prepared; picture-develops moment on its photograph
    6 footer     close-word + columns (SiteFooter)
  Stand-in photographs (Unsplash) until the depot shoots its own: hero, visit, pair, story.
*/

const PHOTO = (id: string, w: number) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=80`;

const MAP_URL =
  'https://www.google.com/maps/search/?api=1&query=' +
  encodeURIComponent('Nguyễn Văn Linh, Bần Yên Nhân, Mỹ Hào, Hưng Yên');

const vnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} đ`;
const million = (n: number) => {
  const m = n / 1_000_000;
  return `${Number.isInteger(m) ? m : m.toFixed(1).replace('.', ',')} triệu`;
};

interface VehicleCatalogProps {
  vehicles: Vehicle[];
  loading: boolean;
  selectedRange: [Dayjs | null, Dayjs | null];
  onRangeChange: (dates: [Dayjs | null, Dayjs | null]) => void;
  onSelectVehicle: (vehicle: Vehicle, serviceMode?: 'self-drive' | 'with-driver' | 'long-term') => void;
  onFilterChange: (filters: any) => void;
  onSearchClick?: () => void;
  onPartnerClick?: () => void;
}

export const VehicleCatalog: React.FC<VehicleCatalogProps> = ({
  vehicles,
  loading,
  selectedRange,
  onRangeChange,
  onSelectVehicle,
  onFilterChange,
  onSearchClick,
  onPartnerClick,
}) => {
  // The dealt moment (picture-develops, film look) mounted by the kit's own loader.
  useEffect(() => {
    const w = window as any;
    w.__momentsManual = true;
    const url = '/assets/moments/moments.js';
    let mod: any;
    (new Function('u', 'return import(u)') as (u: string) => Promise<any>)(url)
      .then((m) => {
        mod = m;
        m.mountAll(document);
      })
      .catch(() => {
        document.querySelectorAll('[data-moment]').forEach((el) => el.classList.add('mo-safe'));
      });
    return () => {
      if (mod) mod.unmountAll(document);
    };
  }, []);

  const findCars = () => {
    if (onSearchClick) onSearchClick();
    else {
      onFilterChange({});
      document.getElementById('xe')?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const facts = useMemo(() => {
    if (!vehicles.length) return null;
    const rates = vehicles.map((v) => v.dailyRate);
    const deposits = vehicles.map((v) => v.requiredDeposit);
    const seats = vehicles.map((v) => v.seats);
    const years = vehicles.map((v) => v.year);
    const minRate = Math.min(...rates);
    return {
      count: vehicles.length,
      minRate,
      hourPack: Math.round((minRate * 0.65) / 1000) * 1000,
      minDeposit: Math.min(...deposits),
      maxDeposit: Math.max(...deposits),
      minSeats: Math.min(...seats),
      maxSeats: Math.max(...seats),
      minYear: Math.min(...years),
      maxYear: Math.max(...years),
      company: vehicles.filter((v) => v.ownershipType === 'Company').length,
      partner: vehicles.filter((v) => v.ownershipType === 'Partner').length,
    };
  }, [vehicles]);

  // Four cars free for the chosen dates first, then the rest.
  const featured = useMemo(() => {
    const free = vehicles.filter((v) => v.isAvailableForPeriod !== false);
    const busy = vehicles.filter((v) => v.isAvailableForPeriod === false);
    return [...free, ...busy].slice(0, 4);
  }, [vehicles]);

  return (
    <ConfigProvider
      theme={{
        token: {
          colorPrimary: '#007a3d',
          borderRadius: 2,
          fontFamily: '"Work Sans", system-ui, sans-serif',
          fontSize: 16,
          controlHeight: 48,
        },
      }}
    >
      <>
        {/* 1 · HERO ------------------------------------------------------- */}
        <section className="cr-hero hero hero--photo" data-enter aria-labelledby="hero-title">
          <div className="wrap cr-wrap"><div className="hero-text cr-grid cr-hero__text">
            <h1 id="hero-title" className="cr-h1">Thuê ô tô tự lái ở Mỹ Hào, Hưng Yên</h1>
            <div className="cr-hero__side">
              <p className="cr-lead">
                {facts ? `${facts.count} xe ${facts.minSeats} đến ${facts.maxSeats} chỗ` : 'Xe 5 và 7 chỗ'}, giao tận nơi trong
                bán kính 20 km. Mở cửa 07:00 đến 21:00 mỗi ngày.
              </p>
              <form
                className="cr-hero__form"
                onSubmit={(e) => {
                  e.preventDefault();
                  findCars();
                }}
              >
                <div className="cr-field">
                  <div className="cr-field__labels">
                    <label htmlFor="hero-range">Nhận xe</label>
                    <label htmlFor="hero-range-end">Trả xe</label>
                  </div>
                  <RangePicker
                    id={{ start: 'hero-range', end: 'hero-range-end' }}
                    showTime={{ format: 'HH:mm' }}
                    format="HH:mm, DD/MM"
                    value={selectedRange}
                    onChange={(dates) => {
                      if (dates && dates[0] && dates[1]) onRangeChange([dates[0], dates[1]]);
                      else if (dates && dates[0]) onRangeChange([dates[0], dates[0].add(1, 'day')]);
                      else onRangeChange([null, null]);
                    }}
                    placeholder={['Giờ nhận xe', 'Giờ trả xe']}
                    disabledDate={(current) => current && current < dayjs().startOf('day')}
                    inputReadOnly
                  />
                </div>
                <button type="submit" className="cr-btn cr-btn--primary" data-main-action>
                  Tìm xe trống
                </button>
              </form>
            </div>
            <figure className="cr-photo cr-hero__photo">
              <img
                src={PHOTO('1541899481282-d53bffe3c35d', 2000)}
                alt="Xe hatchback gia đình màu xanh đỗ bên đường dưới trời sáng"
                fetchPriority="high"
              />
            </figure>
          </div>
          </div>
        </section>

          {/* 2 · VISIT ---------------------------------------------------- */}
          <section className="section cr-section" id="co-so" data-place="visit" aria-labelledby="visit-title">
            <div className="wrap cr-wrap">
              <div className="cr-head">
                <h2 id="visit-title" className="cr-h2">Nhận xe tại cơ sở Mỹ Hào</h2>
                <div className="cr-head__side">
                  <p className="cr-body cr-muted">Hoặc chọn giao xe tận nhà, cơ quan, nhà ga trong bán kính 20 km</p>
                </div>
              </div>
              <div className="cr-grid cr-visit">
                <div className="cr-visit__panel">
                  <div className="cr-visit__cols">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                      <a className="cr-address cr-link" href={MAP_URL} target="_blank" rel="noreferrer">
                        Đường Nguyễn Văn Linh, phường Bần Yên Nhân, TX Mỹ Hào
                      </a>
                      <div>
                        <a className="cr-btn cr-btn--secondary" href={MAP_URL} target="_blank" rel="noreferrer">
                          Xem đường đi
                        </a>
                      </div>
                    </div>
                    <dl className="cr-hours">
                      <dt>Thứ Hai đến thứ Sáu</dt>
                      <dd>07:00 – 21:00</dd>
                      <dt>Thứ Bảy, Chủ nhật</dt>
                      <dd>07:00 – 21:00</dd>
                    </dl>
                  </div>
                  <div className="cr-visit__rows">
                    <div className="cr-visit__row">
                      <span>Giao xe tận nơi</span>
                      <span className="cr-num">25.000 đ/km</span>
                    </div>
                    <div className="cr-visit__row">
                      <span>Giấy tờ khi nhận xe</span>
                      <span>CCCD gắn chip và GPLX</span>
                    </div>
                  </div>
                </div>
                <figure className="cr-photo cr-visit__photo">
                  <img
                    src={PHOTO('1621007947382-bb3c3994e3fb', 1200)}
                    alt="Xe sedan màu xám đỗ trong bãi xe có mái che"
                    loading="lazy"
                  />
                </figure>
              </div>
            </div>
          </section>

          {/* 3 · FLEET ---------------------------------------------------- */}
          <section className="section cr-section" id="xe" aria-labelledby="fleet-title">
            <div className="wrap cr-wrap">
              <div className="cr-head">
                <h2 id="fleet-title" className="cr-h2">Xe còn trống cho lịch của bạn</h2>
                <div className="cr-head__side">
                  <p className="cr-body cr-muted">
                    {selectedRange[0] && selectedRange[1]
                      ? `Từ ${selectedRange[0].format('HH:mm DD/MM')} đến ${selectedRange[1].format('HH:mm DD/MM')}`
                      : 'Chọn giờ nhận và trả xe để xem lịch trống.'}
                  </p>
                  <button type="button" className="cr-link" onClick={findCars}>
                    Xem cả {facts?.count ?? 20} xe <span className="cr-arrow" aria-hidden="true">→</span>
                  </button>
                </div>
              </div>

              <div className="cr-grid cr-fleet">
                {loading && !vehicles.length &&
                  [0, 1, 2, 3].map((i) => (
                    <div key={i} className="cr-car" aria-hidden="true" style={{ cursor: 'default' }}>
                      <div className="cr-car__photo cr-skeleton" />
                      <div className="cr-car__body">
                        <div className="cr-skeleton" style={{ height: 20, width: '70%' }} />
                        <div className="cr-skeleton" style={{ height: 16, width: '50%' }} />
                      </div>
                    </div>
                  ))}

                {!loading && !vehicles.length && (
                  <div className="cr-empty">
                    <p className="cr-name">Chưa tải được danh sách xe</p>
                    <p className="cr-body cr-muted">Máy chủ đặt xe đang không phản hồi. Bạn có thể thử lại sau ít phút.</p>
                    <button type="button" className="cr-btn cr-btn--secondary" onClick={() => onFilterChange({})}>
                      Tải lại danh sách xe
                    </button>
                  </div>
                )}

                {featured.map((v) => {
                  const busy = v.isAvailableForPeriod === false;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      className={`cr-car${busy ? ' cr-car--busy' : ''}`}
                      onClick={() => onSelectVehicle(v, 'self-drive')}
                      aria-label={`${v.make} ${v.model} ${v.year}, ${vnd(v.dailyRate)} một ngày${busy ? ', chưa đặt được' : ''}`}
                    >
                      <span className="cr-photo cr-zoom cr-car__photo" style={{ display: 'block' }}>
                        <img
                          src={photoUrl(v.thumbnailUrl) || PHOTO('1621007947382-bb3c3994e3fb', 600)}
                          alt=""
                          loading="lazy"
                        />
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
            </div>
          </section>

          {/* 4 · PRICES (surface band) ----------------------------------- */}
          <section className="section cr-section cr-section--alt" id="bang-gia" aria-labelledby="prices-title">
            <div className="wrap cr-wrap">
              <div className="cr-head">
                <h2 id="prices-title" className="cr-h2">Bảng giá và tiền cọc</h2>
                <div className="cr-head__side">
                  <p className="cr-body cr-muted">Giá tính theo giờ nhận xe, chưa gồm phí giao xe</p>
                  <button type="button" className="cr-link" onClick={findCars}>
                    So sánh giá từng xe <span className="cr-arrow" aria-hidden="true">→</span>
                  </button>
                </div>
              </div>

              <div className="cr-grid cr-prices">
                <div className="cr-prices__group">
                  <span className="cr-label">Hình thức thuê</span>
                  <ul className="cr-rows">
                    <li>
                      <span className="cr-rows__name">Tự lái theo ngày</span>
                      <span className="cr-rows__value">{facts ? `từ ${vnd(facts.minRate)}` : '—'}</span>
                      <span className="cr-rows__desc">Nhận tại cơ sở</span>
                    </li>
                    <li>
                      <span className="cr-rows__name">Gói 4 giờ</span>
                      <span className="cr-rows__value">{facts ? `từ ${vnd(facts.hourPack)}` : '—'}</span>
                      <span className="cr-rows__desc">Đi việc trong ngày</span>
                    </li>
                    <li>
                      <span className="cr-rows__name">Kèm tài xế</span>
                      <span className="cr-rows__value">+500.000 đ</span>
                      <span className="cr-rows__desc">10 giờ, 100 km mỗi ngày</span>
                    </li>
                    <li>
                      <span className="cr-rows__name">Thuê theo tháng</span>
                      <span className="cr-rows__value">giảm đến 35%</span>
                      <span className="cr-rows__desc">Bảo dưỡng do cơ sở lo</span>
                    </li>
                  </ul>
                </div>

                <div className="cr-prices__group">
                  <span className="cr-label">Cọc và phụ phí</span>
                  <ul className="cr-rows">
                    <li>
                      <span className="cr-rows__name">Tiền cọc</span>
                      <span className="cr-rows__value">
                        {facts ? `${million(facts.minDeposit)} – ${million(facts.maxDeposit)}` : '—'}
                      </span>
                      <span className="cr-rows__desc">Hoàn đủ khi trả xe</span>
                    </li>
                    <li>
                      <span className="cr-rows__name">Giao xe tận nơi</span>
                      <span className="cr-rows__value">25.000 đ/km</span>
                      <span className="cr-rows__desc">Trong bán kính 20 km</span>
                    </li>
                    <li>
                      <span className="cr-rows__name">Khi có sự cố</span>
                      <span className="cr-rows__value">tối đa 2 triệu</span>
                      <span className="cr-rows__desc">Bảo hiểm trả phần còn lại</span>
                    </li>
                    <li>
                      <span className="cr-rows__name">Huỷ chuyến</span>
                      <span className="cr-rows__value">miễn phí</span>
                      <span className="cr-rows__desc">Trong 1 giờ sau khi giữ chỗ</span>
                    </li>
                  </ul>
                </div>

                <figure className="cr-photo cr-prices__photo">
                  <img
                    src={PHOTO('1449965408869-eaa3f722e40d', 900)}
                    alt="Tay người lái đặt trên vô lăng khi xe chạy lúc chiều tối"
                    loading="lazy"
                  />
                </figure>
                <figure className="cr-photo cr-prices__photo">
                  <img
                    src={PHOTO('1619767886558-efdc259cde1a', 900)}
                    alt="Xe sedan màu đen chạy trên đường hai bên cây xanh"
                    loading="lazy"
                  />
                </figure>
              </div>
            </div>
          </section>

          {/* 5 · STORY ---------------------------------------------------- */}
          <section className="section cr-section" id="chuan-bi" aria-labelledby="story-title">
            <div className="wrap cr-wrap cr-grid cr-story">
              <div className="cr-story__text">
                <h2 id="story-title" className="cr-h2">Mỗi xe được rửa và kiểm tra trước khi giao</h2>
                <p className="cr-lead">
                  Nhân viên chụp xe ở 5 góc, ghi số km và mức nhiên liệu vào biên bản bàn giao. Khi trả xe, hai bên đối chiếu
                  cùng biên bản đó rồi hoàn cọc.
                </p>
                <div className="cr-story__facts">
                  <div>
                    <span className="cr-label cr-muted">Xe của cơ sở</span>
                    <span className="cr-name cr-num">{facts ? `${facts.company} xe` : '—'}</span>
                  </div>
                  <div>
                    <span className="cr-label cr-muted">Xe ký gửi từ chủ xe</span>
                    <span className="cr-name cr-num">{facts ? `${facts.partner} xe` : '—'}</span>
                  </div>
                  <div>
                    <span className="cr-label cr-muted">Đời xe</span>
                    <span className="cr-name cr-num">{facts ? `${facts.minYear} – ${facts.maxYear}` : '—'}</span>
                  </div>
                  <div>
                    <span className="cr-label cr-muted">Chủ xe nhận về</span>
                    <span className="cr-name cr-num">70% – 85% doanh thu</span>
                  </div>
                </div>
                <div>
                  <button type="button" className="cr-link" onClick={onPartnerClick}>
                    Đăng ký ký gửi xe <span className="cr-arrow" aria-hidden="true">→</span>
                  </button>
                </div>
              </div>
              <figure className="cr-photo cr-story__photo" data-moment="picture-develops">
                <img
                  src={PHOTO('1607860108855-64acf2078ed9', 1400)}
                  alt="Nhân viên rửa xe bằng xà phòng trước khi bàn giao"
                  loading="lazy"
                />
              </figure>
            </div>
          </section>
      </>
    </ConfigProvider>
  );
};
