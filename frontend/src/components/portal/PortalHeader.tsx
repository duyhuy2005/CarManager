import React, { useState } from 'react';
import { Dropdown } from 'antd';
import { ArrowLeft, ChevronDown, ListChecks, LogOut, Menu, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { NotificationBell } from '../shared/NotificationBell';
import type { NotificationRow } from '../../api';

interface Props {
  /** Tên mục đang mở; bỏ trống ở trang chủ vì banner đã có tiêu đề */
  title?: string;
  userName?: string;
  isAdmin: boolean;
  updated?: string;
  loading: boolean;
  todoCount: number;
  menuOpen: boolean;
  onMenu: () => void;
  onSearch: (text: string) => void;
  onTodo: () => void;
  onRefresh: () => void;
  onAlternatePortal?: () => void;
  onBackToHome?: () => void;
  onLogout?: () => void;
  /** Mở đơn thuê từ một thông báo */
  onOpenNotification: (n: NotificationRow) => void;
}

const ICON_BUTTON = 'w-11 h-11 lg:w-9 lg:h-9 grid place-items-center rounded-lg text-slate-800 hover:bg-brand-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600 transition-colors cursor-pointer shrink-0';

export const PortalHeader: React.FC<Props> = ({ title, userName, isAdmin, updated, loading, todoCount, menuOpen, onMenu, onSearch, onTodo, onRefresh, onAlternatePortal, onBackToHome, onLogout, onOpenNotification }) => {
  const [text, setText] = useState('');
  const name = userName || (isAdmin ? 'Quản trị viên' : 'Nhân viên điều phối');
  const items = [
    onAlternatePortal && { key: 'portal', label: isAdmin ? 'Bàn làm việc nhân viên' : 'Trung tâm quản trị', icon: <ShieldCheck className="w-4 h-4" strokeWidth={1.75} />, onClick: onAlternatePortal },
    onBackToHome && { key: 'home', label: 'Trang khách hàng', icon: <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />, onClick: onBackToHome },
    onLogout && { key: 'logout', label: 'Đăng xuất', icon: <LogOut className="w-4 h-4" strokeWidth={1.75} />, onClick: onLogout },
  ].filter((i) => !!i);

  return (
    <header className="h-16 bg-white border-b border-[#e1e9f5] px-2 md:px-4 flex items-center gap-2 md:gap-4 shrink-0">
      <button type="button" onClick={onMenu} className={ICON_BUTTON} aria-label="Ẩn hoặc mở menu" aria-expanded={menuOpen} aria-controls="portal-menu"><Menu className="w-5 h-5" strokeWidth={2} /></button>
      {title && <h1 title={title} className="min-w-0 truncate md:shrink-0 md:whitespace-nowrap text-base font-semibold text-slate-900">{title}</h1>}
      <form role="search" onSubmit={(e) => { e.preventDefault(); onSearch(text.trim()); }} className="hidden md:block relative min-w-0 flex-1 max-w-md">
        <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" strokeWidth={2} aria-hidden="true" />
        <input type="search" value={text} onChange={(e) => setText(e.target.value)} aria-label="Tìm đơn thuê" placeholder="Tìm đơn theo mã, khách hàng, biển số xe" className="w-full h-9 pl-10 pr-4 rounded-full bg-[#f0f3f8] text-[13px] text-slate-900 placeholder:text-slate-600 outline-none focus:bg-white focus:ring-2 focus:ring-brand-600" />
      </form>
      <div className="ml-auto flex items-center gap-1 md:gap-2 shrink-0">
        {updated && <span className="hidden xl:inline text-[13px] text-slate-600 tabular-nums">Cập nhật {updated}</span>}
        <button type="button" onClick={onRefresh} disabled={loading} className={ICON_BUTTON} title="Tải lại dữ liệu" aria-label="Tải lại dữ liệu"><RefreshCw className={`w-[18px] h-[18px] ${loading ? 'animate-spin' : ''}`} strokeWidth={1.75} /></button>
        <button type="button" onClick={onTodo} className={`${ICON_BUTTON} relative`} title="Việc cần xử lý" aria-label={`Việc cần xử lý: ${todoCount}`}>
          <ListChecks className="w-5 h-5" strokeWidth={1.75} />
          {todoCount > 0 && <span className="absolute top-0.5 right-0.5 lg:-top-0.5 lg:-right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[11px] leading-[18px] text-center font-medium tabular-nums">{todoCount}</span>}
        </button>
        <NotificationBell onOpenRental={onOpenNotification} portalButtonClass={ICON_BUTTON} />
        <Dropdown trigger={['click']} placement="bottomRight" menu={{ items }}>
          <button type="button" className="min-h-11 pl-1 pr-1 md:pr-2 flex items-center gap-2.5 rounded-lg text-left hover:bg-brand-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600 transition-colors cursor-pointer" aria-label={`Tài khoản ${name}`}>
            <span className="w-9 h-9 rounded-full bg-brand-100 text-brand-800 text-sm font-semibold grid place-items-center shrink-0">{name.charAt(0)}</span>
            <span className="hidden md:block max-w-40"><span className="block text-[13px] leading-[18px] font-semibold text-slate-900 truncate">{name}</span><span className="block text-xs text-slate-600">{isAdmin ? 'Quản trị viên' : 'Nhân viên cơ sở'}</span></span>
            <ChevronDown className="hidden md:block w-4 h-4 text-slate-700" strokeWidth={2} aria-hidden="true" />
          </button>
        </Dropdown>
      </div>
    </header>
  );
};
