import React from 'react';
import { ArrowRight } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export type BlockState = 'loading' | 'ready' | 'error';

export const LinkButton: React.FC<{ onClick: () => void; children: React.ReactNode }> = ({ onClick, children }) => (
  <button type="button" onClick={onClick} className="min-h-11 lg:min-h-0 inline-flex items-center gap-1 text-[13px] font-medium text-brand-600 hover:underline whitespace-nowrap cursor-pointer">
    {children}<ArrowRight className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
  </button>
);

const Waiting: React.FC<{ rows: number }> = ({ rows }) => (
  <div role="status" aria-label="Đang tải" className="space-y-4 py-1">
    {Array.from({ length: rows }, (_, i) => <div key={i} className="h-4 rounded bg-[#edf2f9]" style={{ width: `${92 - (i % 3) * 16}%` }} />)}
  </div>
);

interface CardProps { id: string; title: string; icon: LucideIcon; badge?: number; action?: React.ReactNode; className?: string; state?: BlockState; rows?: number; onRetry?: () => void; children: React.ReactNode }

/** Khối trắng của trang chủ; tự lo lúc đang tải và lúc lỗi, để một khối hỏng không kéo cả trang */
export const Card: React.FC<CardProps> = ({ id, title, icon: Icon, badge = 0, action, className = '', state = 'ready', rows = 5, onRetry, children }) => (
  <section aria-labelledby={id} className={`bg-white rounded-xl border border-[#e1e9f5] shadow-[0_1px_3px_rgba(20,52,111,0.06)] p-4 xl:px-5 flex flex-col min-w-0 ${className}`}>
    <div className="flex items-center justify-between gap-x-3 mb-3">
      <h2 id={id} className="flex items-center gap-2 text-base font-semibold text-slate-900">
        <Icon className="w-[18px] h-[18px] shrink-0 text-brand-600" strokeWidth={2} aria-hidden="true" />{title}
        {badge > 0 && <span className="min-w-5 h-5 px-1.5 rounded-full bg-red-600 text-white text-xs leading-5 text-center tabular-nums">{badge}</span>}
      </h2>
      {action}
    </div>
    {state === 'loading' ? <Waiting rows={rows} /> : state === 'error' ? (
      <p role="alert" className="text-[13px] text-slate-600">
        Không tải được phần này.{onRetry && <> <button type="button" onClick={onRetry} className="min-h-11 lg:min-h-0 font-medium text-brand-600 hover:underline cursor-pointer">Thử lại</button></>}
      </p>
    ) : children}
  </section>
);
