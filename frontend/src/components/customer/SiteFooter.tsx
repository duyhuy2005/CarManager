import React, { useEffect, useState } from 'react';
import '../../home.css';

const MAP_URL =
  'https://www.google.com/maps/search/?api=1&query=' +
  encodeURIComponent('Nguyễn Văn Linh, Bần Yên Nhân, Mỹ Hào, Hưng Yên');

interface SiteFooterProps {
  /** On the home page the footer is the closing screen: the last ask, then the name set large. */
  closing: boolean;
  onFindCars: () => void;
  onNavigate: (target: 'xe' | 'bang-gia' | 'co-so' | 'my-rentals' | 'partner-registration' | 'profile') => void;
  onOpenAbout: () => void;
}

export const SiteFooter: React.FC<SiteFooterProps> = ({ closing, onFindCars, onNavigate, onOpenAbout }) => {
  const year = new Date().getFullYear();

  return (
    <footer className={`cr-foot ${closing ? 'closing cr-foot--closing' : 'cr-foot--plain'}`}>
      <div className="wrap cr-wrap">
        {closing && (
          <div>
            <div className="cr-close__head">
              <h2 className="cr-h2">Chọn giờ nhận xe, cơ sở giữ xe cho bạn</h2>
              <div className="cr-close__act">
                <p className="cr-body cr-muted">Nhân viên xác nhận đơn trong giờ mở cửa, 07:00 đến 21:00</p>
                <button type="button" className="cr-btn cr-btn--primary" onClick={onFindCars}>
                  Tìm xe trống
                </button>
              </div>
            </div>
            <p className="cr-close__word" aria-hidden="true">CarRental Mỹ Hào</p>
          </div>
        )}

        <div>
          <div className="cr-foot__cols">
            <div className="cr-foot__col">
              <h3>Cơ sở</h3>
              <a className="cr-link" href={MAP_URL} target="_blank" rel="noreferrer" style={{ fontWeight: 400 }}>
                Đường Nguyễn Văn Linh, phường Bần Yên Nhân, TX Mỹ Hào, Hưng Yên
              </a>
              <span className="cr-muted">Mở cửa 07:00 – 21:00 mỗi ngày</span>
            </div>
            <div className="cr-foot__col">
              <h3>Thuê xe</h3>
              <button type="button" className="cr-link" onClick={() => onNavigate('xe')}>Xe đang có</button>
              <button type="button" className="cr-link" onClick={() => onNavigate('bang-gia')}>Bảng giá</button>
              <button type="button" className="cr-link" onClick={() => onNavigate('my-rentals')}>Chuyến của tôi</button>
            </div>
            <div className="cr-foot__col">
              <h3>Chủ xe</h3>
              <button type="button" className="cr-link" onClick={() => onNavigate('partner-registration')}>Ký gửi xe</button>
              <span className="cr-muted">Chủ xe nhận 70% – 85% doanh thu thuần, cơ sở lo giao nhận và hợp đồng.</span>
            </div>
            <div className="cr-foot__col">
              <h3>Liên hệ</h3>
              <a className="cr-link" href="mailto:lienhe@carrental-myhao.example">lienhe@carrental-myhao.example</a>
              <button type="button" className="cr-link" onClick={onOpenAbout}>Về cơ sở</button>
            </div>
          </div>
          <div className="cr-foot__legal">
            <span>
              © {year} CarRental Mỹ Hào · Đồ án tốt nghiệp, dữ liệu mô phỏng
            </span>
            <details>
              <summary>Ảnh: Unsplash</summary>
              Ảnh minh hoạ từ Unsplash theo giấy phép Unsplash License.
            </details>
          </div>
        </div>
      </div>
    </footer>
  );
};

/** Phone action bar: shows once the hero's main button has scrolled away. */
export const PhoneActionBar: React.FC<{ onFindCars: () => void }> = ({ onFindCars }) => {
  const [on, setOn] = useState(false);

  useEffect(() => {
    const main = document.querySelector('[data-main-action]');
    const others = () => Array.from(document.querySelectorAll('.cr-foot'));
    if (!main) return;
    const seen = new Map<Element, boolean>();
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => seen.set(e.target, e.isIntersecting));
      const mainSeen = seen.get(main) ?? true;
      const otherSeen = others().some((el) => seen.get(el));
      const passed = main.getBoundingClientRect().bottom < 0;
      setOn(!mainSeen && passed && !otherSeen);
    });
    io.observe(main);
    others().forEach((el) => io.observe(el));
    document.documentElement.classList.add('cr-has-bar');
    return () => {
      io.disconnect();
      document.documentElement.classList.remove('cr-has-bar');
    };
  }, []);

  return (
    <nav className={`cr-actionbar${on ? ' is-on' : ''}`} aria-label="Hành động nhanh" inert={!on}>
      <button type="button" className="cr-btn cr-btn--primary" onClick={onFindCars} tabIndex={on ? 0 : -1}>
        Tìm xe trống
      </button>
    </nav>
  );
};
