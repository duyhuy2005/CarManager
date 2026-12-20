import React, { useState } from 'react';
import { ChevronDown, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface MenuSection { title: string; icon: LucideIcon; items: { key: string; name: string; icon: LucideIcon }[] }
interface Props { sections: MenuSection[]; activeTab: string; onSelect: (tab: string) => void; open: boolean; onClose: () => void; hidden: boolean }

const Logo: React.FC = () => (
  <div className="px-4 pt-4 pb-3 text-center text-[#10264d]">
    <svg viewBox="0 0 170 36" className="w-full max-w-[164px] mx-auto" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
      <path d="M3 34C18 22 34 19 52 17 68 6 82 3 96 3c20 0 34 7 46 16 12 1 20 6 25 14" />
      <path d="M62 17C74 9 84 8 94 8c13 0 22 4 30 10" strokeWidth="1.8" />
    </svg>
    <div className="-mt-1 text-[17px] leading-6 font-semibold">CarRental</div>
    <div className="flex items-center justify-center gap-2 text-xs font-medium text-[#3d5278]"><span className="w-5 h-px bg-current" />Mỹ Hào<span className="w-5 h-px bg-current" /></div>
  </div>
);

export const PortalMenu: React.FC<Props> = ({ sections, activeTab, onSelect, open, onClose, hidden }) => {
  const [closed, setClosed] = useState<string[]>([]);
  return (
    <>
      {open && <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={onClose} aria-hidden="true" />}
      <aside id="portal-menu" className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] lg:static lg:z-auto lg:w-56 h-full bg-white border-r border-[#e1e9f5] flex flex-col shrink-0 select-none transition-[transform,visibility] duration-200 motion-reduce:transition-none ${hidden ? 'lg:hidden' : 'lg:visible lg:translate-x-0'} ${open ? 'visible translate-x-0' : 'invisible -translate-x-full'}`}>
        <button type="button" onClick={onClose} className="lg:hidden absolute top-1 right-1 w-11 h-11 grid place-items-center rounded-md text-slate-700 hover:bg-slate-100 cursor-pointer" aria-label="Đóng menu"><X className="w-5 h-5" strokeWidth={1.75} /></button>
        <Logo />
        <nav className="flex-1 px-2.5 pb-6 overflow-y-auto" aria-label="Điều hướng quản lý">
          {sections.map((section) => {
            const single = section.items.length === 1 && section.items[0].key === 'dashboard';
            if (single) {
              const item = section.items[0];
              const on = activeTab === item.key;
              return (
                <button key={item.key} type="button" onClick={() => onSelect(item.key)} aria-current={on ? 'page' : undefined} className={`w-full h-11 lg:h-9 px-3 mb-1 flex items-center gap-3 rounded-md text-[13px] font-medium text-left transition-colors cursor-pointer ${on ? 'bg-brand-600 text-white' : 'text-slate-900 hover:bg-brand-50'}`}>
                  <item.icon className="w-4 h-4 shrink-0" strokeWidth={2} aria-hidden="true" />{item.name}
                </button>
              );
            }
            // Nhóm đang đóng vẫn cho thấy mục đang mở nằm ở đâu
            const shut = closed.includes(section.title);
            const items = shut ? section.items.filter((i) => i.key === activeTab) : section.items;
            return (
              <div key={section.title}>
                <button type="button" aria-expanded={!shut} onClick={() => setClosed(shut ? closed.filter((t) => t !== section.title) : [...closed, section.title])} className="w-full h-11 lg:h-9 px-3 flex items-center gap-3 rounded-md text-[13px] font-semibold text-slate-900 text-left hover:bg-brand-50 transition-colors cursor-pointer">
                  <section.icon className="w-4 h-4 shrink-0" strokeWidth={2} aria-hidden="true" /><span className="flex-1">{section.title}</span>
                  <ChevronDown className={`w-3.5 h-3.5 text-slate-600 transition-transform duration-200 motion-reduce:transition-none ${shut ? '' : 'rotate-180'}`} strokeWidth={2} aria-hidden="true" />
                </button>
                {items.map((item) => (
                  <button key={item.key} type="button" onClick={() => onSelect(item.key)} aria-current={activeTab === item.key ? 'page' : undefined} className={`w-full h-11 lg:h-[29px] pl-10 pr-2 flex items-center rounded-md text-[13px] text-left transition-colors cursor-pointer ${activeTab === item.key ? 'bg-brand-600 text-white font-medium' : 'text-slate-700 hover:text-slate-900 hover:bg-brand-50'}`}>
                    <span className="truncate">{item.name}</span>
                  </button>
                ))}
              </div>
            );
          })}
        </nav>
      </aside>
    </>
  );
};
