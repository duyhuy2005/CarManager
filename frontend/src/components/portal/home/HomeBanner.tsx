import React from 'react';
import { Dropdown } from 'antd';
import { CalendarDays, ChevronDown, MapPin } from 'lucide-react';
import banner from '../../../assets/portal-banner.webp';
import { PERIODS } from './period';
import type { HomePeriod } from './period';

export const HomeBanner: React.FC<{ period: HomePeriod; onPeriod: (p: HomePeriod) => void; withMoney: boolean }> = ({ period, onPeriod, withMoney }) => (
  <section aria-labelledby="home-title" className="relative isolate overflow-hidden bg-[#0f2240] text-white px-4 md:px-6 lg:px-8 py-7 lg:h-[180px] flex flex-col justify-center">
    <img src={banner} alt="" className="absolute -z-10 right-0 top-0 h-full w-auto max-w-none opacity-40 xl:opacity-100 [mask-image:linear-gradient(to_right,transparent,#000_35%)]" />
    <h1 id="home-title" className="text-2xl lg:text-[32px] lg:leading-10 font-semibold">{withMoney ? 'Tổng quan kinh doanh' : 'Tổng quan công việc'}</h1>
    <p className="mt-1.5 max-w-xl xl:max-w-md 2xl:max-w-xl text-sm lg:text-base text-white/90">{withMoney ? 'Theo dõi doanh thu, hoạt động cho thuê và hiệu quả khai thác đội xe' : 'Theo dõi đơn thuê, giao nhận và tình trạng đội xe'}</p>
    <div className="mt-4 flex flex-wrap gap-3 text-sm font-medium">
      <Dropdown trigger={['click']} menu={{ items: PERIODS.map(({ key, label }) => ({ key, label })), selectable: true, selectedKeys: [period], onClick: ({ key }) => onPeriod(key as HomePeriod) }}>
        <button type="button" aria-label={`Kỳ xem: ${PERIODS.find((p) => p.key === period)!.label}`} className="h-11 lg:h-10 px-4 rounded-xl bg-white text-slate-900 flex items-center gap-2 hover:bg-brand-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white transition-colors cursor-pointer">
          <CalendarDays className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />{PERIODS.find((p) => p.key === period)!.label}<ChevronDown className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </Dropdown>
      <span className="h-11 lg:h-10 px-4 rounded-xl border border-white/40 bg-[#0f2240]/60 flex items-center gap-2"><MapPin className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />Cơ sở Mỹ Hào</span>
    </div>
  </section>
);
