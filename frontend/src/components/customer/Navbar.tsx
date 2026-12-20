import React, { useEffect, useState } from 'react';
import type { User } from '../../types';
import { Bell, ChevronDown, ShieldCheck, LogOut, LogIn, User as UserIcon, Menu, X } from 'lucide-react';
import { Dropdown } from 'antd';
import type { MenuProps } from 'antd';
import '../../home.css';
import { NotificationBell } from '../shared/NotificationBell';

type Tab = 'catalog' | 'search' | 'my-rentals' | 'staff' | 'admin' | 'login' | 'vehicle-detail' | 'profile' | 'partner-registration';

interface NavbarProps {
  currentUser: User | null;
  activeTab: Tab;
  setActiveTab: (tab: Tab) => void;
  onLogout: () => void;
  onOpenAbout?: () => void;
  onOpenPartnerModal?: () => void;
  /** The one main action: opens the search with the chosen dates. */
  onFindCars?: () => void;
}

/** The dealt mark (petal) drawn in the ink colour. */
export const BrandMark: React.FC = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
    <circle cx="12" cy="6.6" r="5" />
    <circle cx="17.4" cy="12" r="5" />
    <circle cx="12" cy="17.4" r="5" />
    <circle cx="6.6" cy="12" r="5" />
    <circle cx="12" cy="12" r="4" fill="var(--p-bg)" />
  </svg>
);

/** Scroll to a section of the home page, switching to it first when needed. */
const goToSection = (id: string, activeTab: Tab, setActiveTab: (t: Tab) => void) => {
  const jump = () => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (activeTab !== 'catalog') {
    setActiveTab('catalog');
    window.setTimeout(jump, 80);
  } else {
    jump();
  }
};

export const Navbar: React.FC<NavbarProps> = ({
  currentUser,
  activeTab,
  setActiveTab,
  onLogout,
  onFindCars,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [menuOpen]);

  const initial = currentUser?.fullName
    ? currentUser.fullName.charAt(currentUser.fullName.lastIndexOf(' ') + 1) || currentUser.fullName.charAt(0)
    : 'K';

  const findCars = () => {
    setMenuOpen(false);
    if (onFindCars) onFindCars();
    else setActiveTab('search');
  };

  const words: Array<{ label: string; current: boolean; onClick: () => void }> = [
    { label: 'Xe', current: activeTab === 'search', onClick: () => goToSection('xe', activeTab, setActiveTab) },
    { label: 'Bảng giá', current: false, onClick: () => goToSection('bang-gia', activeTab, setActiveTab) },
    { label: 'Cơ sở', current: false, onClick: () => goToSection('co-so', activeTab, setActiveTab) },
    { label: 'Ký gửi xe', current: activeTab === 'partner-registration', onClick: () => setActiveTab('partner-registration') },
    { label: 'Chuyến của tôi', current: activeTab === 'my-rentals', onClick: () => setActiveTab('my-rentals') },
  ];

  const menuItems: MenuProps['items'] = [
    {
      key: 'user-info',
      label: (
        <div className="py-1 px-1">
          <div className="font-medium text-[15px]" style={{ color: 'var(--p-ink)' }}>{currentUser?.fullName || 'Khách hàng'}</div>
          <div className="text-[13px]" style={{ color: 'var(--p-muted)' }}>
            {currentUser?.role === 'Admin' ? 'Quản trị viên' : currentUser?.role === 'Staff' ? 'Nhân viên cơ sở' : 'Khách hàng cá nhân'}
          </div>
        </div>
      ),
    },
    { type: 'divider' as const },
    {
      key: 'my-profile',
      icon: <UserIcon className="w-4 h-4" />,
      label: 'Tài khoản của tôi',
      onClick: () => setActiveTab('profile'),
    },
    {
      key: 'my-rentals',
      icon: <Bell className="w-4 h-4" />,
      label: 'Chuyến của tôi',
      onClick: () => setActiveTab('my-rentals'),
    },
    ...(currentUser?.role === 'Staff' || currentUser?.role === 'Admin'
      ? [
          { type: 'divider' as const },
          {
            key: 'staff-portal',
            icon: <ShieldCheck className="w-4 h-4" />,
            label: 'Bàn làm việc nhân viên',
            onClick: () => setActiveTab('staff'),
          },
        ]
      : []),
    ...(currentUser?.role === 'Admin'
      ? [
          {
            key: 'admin-portal',
            icon: <ShieldCheck className="w-4 h-4" />,
            label: 'Trung tâm quản trị',
            onClick: () => setActiveTab('admin'),
          },
        ]
      : []),
    { type: 'divider' as const },
    {
      key: 'login-portal',
      icon: <LogIn className="w-4 h-4" />,
      label: 'Đăng nhập tài khoản khác',
      onClick: () => setActiveTab('login'),
    },
    {
      key: 'logout',
      icon: <LogOut className="w-4 h-4" />,
      danger: true,
      label: 'Đăng xuất',
      onClick: onLogout,
    },
  ];

  return (
    <>
      <header className="cr-nav nav nav--split">
        <div className="wrap cr-wrap cr-nav__in">
          <a className="cr-skip" href="#top">Bỏ qua phần đầu trang</a>

          <nav className="cr-nav__words" aria-label="Điều hướng chính">
            {words.map((w) => (
              <button
                key={w.label}
                type="button"
                className="cr-nav__word"
                aria-current={w.current ? 'page' : undefined}
                onClick={w.onClick}
              >
                {w.label}
              </button>
            ))}
          </nav>

          <button
            type="button"
            className="cr-logo"
            onClick={() => {
              setMenuOpen(false);
              setActiveTab('catalog');
              window.scrollTo({ top: 0 });
            }}
            aria-label="CarRental Mỹ Hào, về trang chủ"
          >
            <BrandMark />
            <span>CarRental Mỹ Hào</span>
          </button>

          <div className="cr-nav__end">
            {currentUser && <NotificationBell onOpenRental={() => setActiveTab('my-rentals')} />}
            {currentUser ? (
              <Dropdown menu={{ items: menuItems }} trigger={['click']} placement="bottomRight">
                <button type="button" className="cr-account" aria-label={`Tài khoản: ${currentUser.fullName}`}>
                  <span className="cr-account__init">{initial}</span>
                  <span className="cr-account__name">{currentUser.fullName}</span>
                  <ChevronDown className="w-4 h-4" aria-hidden="true" />
                </button>
              </Dropdown>
            ) : (
              <button type="button" className="cr-nav__word" onClick={() => setActiveTab('login')}>
                Đăng nhập
              </button>
            )}
            <button type="button" className="cr-btn cr-btn--primary" onClick={findCars}>
              Tìm xe trống
            </button>
            <button
              type="button"
              className="cr-icon-btn cr-nav__toggle"
              aria-expanded={menuOpen}
              aria-controls="cr-sheet"
              aria-label={menuOpen ? 'Đóng menu' : 'Mở menu'}
              onClick={() => setMenuOpen((o) => !o)}
            >
              {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {menuOpen && (
        <div id="cr-sheet" className="cr-sheet" onClick={() => setMenuOpen(false)}>
          {words.map((w) => (
            <button key={w.label} type="button" className="cr-sheet__row" onClick={w.onClick}>
              {w.label}
            </button>
          ))}
          {currentUser ? (
            <button type="button" className="cr-sheet__row" onClick={() => setActiveTab('profile')}>
              Tài khoản của tôi
            </button>
          ) : (
            <button type="button" className="cr-sheet__row" onClick={() => setActiveTab('login')}>
              Đăng nhập
            </button>
          )}
          <button type="button" className="cr-btn cr-btn--primary" onClick={findCars}>
            Tìm xe trống
          </button>
          <p className="cr-sheet__foot">
            Đường Nguyễn Văn Linh, phường Bần Yên Nhân, TX Mỹ Hào
            <br />
            Mở cửa 07:00 đến 21:00, cả thứ Bảy và Chủ nhật
          </p>
        </div>
      )}
    </>
  );
};
