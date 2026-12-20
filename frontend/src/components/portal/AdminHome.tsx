import React, { useMemo } from 'react';
import dayjs from 'dayjs';
import { Activity, BarChart3, CalendarDays, Car, CarFront, ClipboardList, Clock, Gauge, Handshake, ListChecks, PieChart, ReceiptText, ShieldCheck, Users, Wallet } from 'lucide-react';
import type { RevenueMonth, VehicleDocumentRow } from '../../api';
import type { Rental, Vehicle } from '../../types';
import { currentDocument, REQUIRED_DOCS } from '../../vehicleDocuments';
import { ActivityFeed } from './home/ActivityFeed';
import { buildActivities } from './home/activities';
import { FleetOverview } from './home/FleetOverview';
import type { FleetSlice } from './home/FleetOverview';
import { HomeBanner } from './home/HomeBanner';
import { newOrders, paidOrders, revenueBuckets, utilisation } from './home/metrics';
import { money } from './home/money';
import { PapersSummary } from './home/PapersSummary';
import { Card, LinkButton } from './home/parts';
import type { BlockState } from './home/parts';
import { currentRange, PERIODS, previousDay, slotsOf } from './home/period';
import type { HomePeriod } from './home/period';
import { RecentBookings } from './home/RecentBookings';
import { RevenuePanel } from './home/RevenuePanel';
import { SmallStats, StatCards } from './home/StatCards';
import type { Change, Stat } from './home/StatCards';
import type { TodoItem } from './home/todo';
import { TodoSummary } from './home/TodoSummary';
import { useHomeData } from './home/useHomeData';
import { WeekSchedule } from './home/WeekSchedule';

interface Props {
  /** false với nhân viên: ẩn doanh thu, bình quân và biểu đồ tiền */
  withMoney: boolean;
  /** Trạng thái của đơn, xe và khách; các nguồn khác có cờ lỗi riêng */
  state: BlockState;
  docsFailed: boolean;
  revenueFailed: boolean;
  summaryFailed: boolean;
  /** Đổi mỗi lần cổng quản trị tải lại dữ liệu */
  version: number;
  todayKey: string;
  /** null khi tài khoản không được xem danh sách khách */
  customerCount: number | null;
  todo: TodoItem[];
  rentals: Rental[];
  vehicles: Vehicle[];
  vehicleDocs: VehicleDocumentRow[] | null;
  revenue: RevenueMonth[] | null;
  /** Số theo kỳ; null khi chưa có số đúng kỳ đang chọn */
  periodSummary: any | null;
  holdingDeposit?: number;
  period: HomePeriod;
  alerts?: React.ReactNode;
  onPeriod: (p: HomePeriod) => void;
  onOpenTodo: () => void;
  onOpenRental: (r: Rental) => void;
  onOpenBookings: (status: string) => void;
  onOpenTab: (tab: string) => void;
  onRetry: () => void;
}

const GROUPS = [
  { key: 'ready', label: 'Sẵn sàng', color: '#0f9f8a' },
  { key: 'out', label: 'Đang thuê', color: '#155ce6' },
  { key: 'blocked', label: 'Thiếu giấy tờ', color: '#f08a0c' },
  { key: 'InMaintenance', label: 'Bảo dưỡng', color: '#7c4ddb' },
  { key: 'UnderRepair', label: 'Sửa chữa', color: '#d92d20' },
  { key: 'WithOwner', label: 'Chủ xe giữ', color: '#64748b' },
  { key: 'Decommissioned', label: 'Ngừng khai thác', color: '#b6c2d6' },
];

/** Số tiền gọn cho thẻ chỉ số; số đầy đủ hiện khi rê chuột */
const millions = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} triệu` : money(n));
const total = (list: number[]) => list.reduce((a, b) => a + b, 0);

export const AdminHome: React.FC<Props> = ({
  withMoney, state, docsFailed, revenueFailed, summaryFailed, version, todayKey, customerCount, todo,
  rentals, vehicles, vehicleDocs, revenue, periodSummary, holdingDeposit, period, alerts,
  onPeriod, onOpenTodo, onOpenRental, onOpenBookings, onOpenTab, onRetry,
}) => {
  const { previousRevenue, ledger, ledgerFrom, registrations } = useHomeData(period, todayKey, version, withMoney);
  const now = dayjs();
  const loaded = state === 'ready';
  const rows = Array.isArray(ledger) ? ledger : null;

  // Mỗi xe thuộc đúng một nhóm
  const docs = vehicleDocs ?? [];
  const out = rentals.filter((r) => r.status === 'InProgress' && !r.handovers?.some((h) => h.type === 'Return'));
  const outIds = new Set(out.map((r) => r.vehicleId));
  const groupOf = (v: Vehicle) => {
    if (v.physicalStatus !== 'Decommissioned' && (outIds.has(v.id) || v.physicalStatus === 'Rented')) return 'out';
    if (v.physicalStatus !== 'Available') return v.physicalStatus;
    return REQUIRED_DOCS.some((t) => (currentDocument(docs, v.id, t)?.daysLeft ?? -1) < 0) ? 'blocked' : 'ready';
  };
  const slices: FleetSlice[] = GROUPS.map((g) => ({ ...g, count: vehicles.filter((v) => groupOf(v) === g.key).length }));
  const inGroup = (key: string) => slices.find((s) => s.key === key)!.count;
  const fleet = vehicles.filter((v) => v.physicalStatus !== 'Decommissioned');
  const fleetState: BlockState = !loaded ? state : vehicleDocs ? 'ready' : docsFailed ? 'error' : 'loading';

  const until = now.add(6, 'day').endOf('day');
  const visits = [
    ...rentals.filter((r) => r.status === 'Confirmed' || r.status === 'Deposited').map((r) => ({ r, kind: 'Giao xe', at: dayjs(r.startDate), note: r.status === 'Confirmed' ? 'Chưa nhận cọc' : 'Đã cọc' })),
    ...out.map((r) => ({ r, kind: 'Nhận lại xe', at: dayjs(r.endDate), note: 'Khách đang giữ xe' })),
  ].filter((x) => x.at.isAfter(now.subtract(1, 'hour')) && x.at.isBefore(until)).sort((a, b) => a.at.diff(b.at));

  // Cùng một cách chia cột cho kỳ này và kỳ trước để so đúng cột với cột
  const today = dayjs(todayKey);
  const stats = useMemo(() => {
    const day = dayjs(todayKey);
    const slots = slotsOf(period, day);
    const before = slotsOf(period, previousDay(period, day));
    const size = vehicles.filter((v) => v.physicalStatus !== 'Decommissioned').length;
    return {
      buckets: revenueBuckets(slots, rows ?? [], rentals),
      before: revenueBuckets(before, rows ?? [], rentals).map((b) => b.company + b.partner),
      paid: paidOrders(slots, rows ?? []),
      paidBefore: paidOrders(before, rows ?? []),
      orders: newOrders(slots, rentals),
      ordersBefore: total(newOrders(before, rentals)),
      use: utilisation(slots, rentals, size),
      useBefore: utilisation(before, rentals, size).total,
    };
  }, [period, todayKey, rows, rentals, vehicles]);
  // Sáu tháng dùng số máy chủ gộp sẵn, vì sổ giao dịch chỉ trả các dòng mới nhất
  const buckets = period === '6MONTHS' && revenue
    ? stats.buckets.map((b, i) => ({ ...b, company: revenue[i]?.company ?? 0, partner: revenue[i]?.partner ?? 0 }))
    : stats.buckets;
  const ledgerState: BlockState = rows && loaded ? 'ready' : ledger === 'error' || state === 'error' ? 'error' : 'loading';
  const chartState: BlockState = period === '6MONTHS' && !revenue ? (revenueFailed ? 'error' : 'loading') : ledgerState;
  const cut = ledgerFrom ? dayjs(ledgerFrom) : null;
  const cutNow = period !== '6MONTHS' && !!cut?.isAfter(dayjs(currentRange(period, today).from));
  const cutBefore = !!cut?.isAfter(dayjs(currentRange(period, previousDay(period, today)).from));

  const registrationRows = Array.isArray(registrations) ? registrations : null;
  const activities = useMemo(() => buildActivities(rentals, rows ?? [], registrationRows ?? [], 5), [rentals, rows, registrationRows]);
  const activityState: BlockState = !loaded ? state : ledger === null || registrations === null ? 'loading' : 'ready';

  const info = PERIODS.find((p) => p.key === period)!;
  const revenueTotal = periodSummary?.financialSummary?.totalActualRevenue as number | undefined;
  const moneyState: BlockState = revenueTotal != null ? 'ready' : summaryFailed ? 'error' : 'loading';
  const percent = (current: number, previous: number): Change => ({ value: previous > 0 ? ((current - previous) / previous) * 100 : null, unit: '%', against: info.previous });
  const average = stats.paid ? total(stats.buckets.map((b) => b.company + b.partner)) / stats.paid : 0;
  const averageBefore = stats.paidBefore ? total(stats.before) / stats.paidBefore : 0;
  const stat = (s: BlockState, value: string, change: Change | null, note?: string) =>
    (s === 'ready' ? { value, change, note } : { value: '—', change: null, note: s === 'error' ? 'Chưa tải được' : 'Đang tải' });
  const shown = (n: number, unit: string) => (loaded ? `${n.toLocaleString('vi-VN')} ${unit}` : '—');

  return (
    <>
      <HomeBanner period={period} onPeriod={onPeriod} withMoney={withMoney} />
      <div className="p-3 md:p-4 space-y-3 max-w-[1720px] mx-auto">
        {alerts}

        <StatCards stats={([
          withMoney && { label: 'Doanh thu thực tế', tone: 'blue', icon: Wallet, exact: revenueTotal == null ? undefined : money(revenueTotal), trend: buckets.map((b) => b.company + b.partner), go: () => onOpenTab('payments'),
            ...stat(moneyState, millions(revenueTotal ?? 0), typeof previousRevenue === 'number' ? percent(revenueTotal ?? 0, previousRevenue) : null, previousRevenue === 'error' ? 'Chưa so được kỳ trước' : 'Đang so kỳ trước') },
          { label: 'Tổng đơn thuê', tone: 'teal', icon: ClipboardList, trend: stats.orders, go: () => onOpenBookings('ALL'),
            ...stat(state, `${total(stats.orders)} đơn`, percent(total(stats.orders), stats.ordersBefore)) },
          { label: 'Tỷ lệ khai thác xe', tone: 'violet', icon: Gauge, exact: 'Số giờ xe ở với khách trên tổng số giờ của cả đội xe', trend: stats.use.rates, go: () => onOpenTab('calendar'),
            ...stat(state, `${stats.use.total.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`, { value: stats.useBefore > 0 ? stats.use.total - stats.useBefore : null, unit: ' điểm', against: info.previous }) },
          withMoney && { label: 'Doanh thu bình quân', tone: 'orange', icon: BarChart3, exact: `${money(Math.round(average))} mỗi đơn đã thu tiền`, trend: stats.buckets.map((b) => (b.orders ? (b.company + b.partner) / b.orders : 0)), go: () => onOpenTab('payments'),
            ...stat(ledgerState, cutNow ? '—' : millions(Math.round(average)), cutNow || cutBefore ? null : percent(average, averageBefore), 'Sổ giao dịch không đủ cả kỳ') },
        ] as (Stat | false)[]).filter((s): s is Stat => !!s)} />

        <SmallStats stats={[
          { label: 'Đơn chờ xác nhận', tone: 'orange', icon: Clock, value: shown(rentals.filter((r) => r.status === 'PendingConfirmation').length, 'đơn'), go: () => onOpenBookings('PendingConfirmation') },
          customerCount == null
            ? { label: 'Xe sẵn sàng', tone: 'teal', icon: CarFront, value: fleetState === 'ready' ? `${inGroup('ready')} xe` : '—', go: () => onOpenTab('cars') }
            : { label: 'Tổng khách hàng', tone: 'orange', icon: Users, value: shown(customerCount, 'khách'), go: () => onOpenTab('customers') },
          { label: 'Số xe cơ sở', tone: 'blue', icon: Car, value: shown(vehicles.filter((v) => v.ownershipType === 'Company').length, 'xe'), go: () => onOpenTab('cars') },
          { label: 'Số xe đối tác', tone: 'blue', icon: Handshake, value: shown(vehicles.filter((v) => v.ownershipType === 'Partner').length, 'xe'), go: () => onOpenTab('pg-vehicles') },
        ]} />

        <div className={`grid grid-cols-1 lg:grid-cols-2 gap-3 ${withMoney ? 'xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1.15fr)_minmax(0,1fr)]' : ''}`}>
          {withMoney && <Card id="revenue-title" title="Phân tích doanh thu" icon={BarChart3} state={chartState} onRetry={onRetry} className="lg:col-span-2 xl:col-span-1" action={<LinkButton onClick={() => onOpenTab('payments')}>Xem chi tiết</LinkButton>}>
            <RevenuePanel buckets={buckets} previous={cutBefore ? [] : stats.before} summary={periodSummary} holdingDeposit={holdingDeposit} ledgerFrom={cutNow ? ledgerFrom : null} />
          </Card>}
          <Card id="fleet-title" title="Tình trạng đội xe" icon={PieChart} state={fleetState} onRetry={onRetry} action={<LinkButton onClick={() => onOpenTab(inGroup('blocked') ? 'documents' : 'cars')}>Xem chi tiết</LinkButton>}>
            <FleetOverview slices={slices} rented={inGroup('out')} fleetSize={fleet.length} />
          </Card>
          <Card id="todo-title" title="Việc cần xử lý" icon={ListChecks} badge={loaded ? todo.length : 0} state={state} onRetry={onRetry} action={<LinkButton onClick={onOpenTodo}>Xem tất cả</LinkButton>}>
            <TodoSummary items={todo} visits={visits.length} onOpenAll={onOpenTodo} onOpenCalendar={() => onOpenTab('calendar')} />
          </Card>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2.6fr)_minmax(0,1fr)] gap-3">
          <Card id="recent-title" title="Đơn thuê gần đây" icon={ReceiptText} state={state} onRetry={onRetry} action={<LinkButton onClick={() => onOpenBookings('ALL')}>Xem tất cả</LinkButton>}>
            <RecentBookings rentals={rentals.slice(0, 5)} onOpen={onOpenRental} />
          </Card>
          <Card id="activity-title" title="Hoạt động gần đây" icon={Activity} state={activityState} onRetry={onRetry}>
            <ActivityFeed items={activities} partial={ledger === 'error' || registrations === 'error'} onOpenRental={onOpenRental} onOpenTab={onOpenTab} />
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <Card id="schedule-title" title="Giao và nhận xe 7 ngày tới" icon={CalendarDays} state={state} onRetry={onRetry} rows={3} action={<LinkButton onClick={() => onOpenTab('calendar')}>Lịch xe</LinkButton>}>
            <WeekSchedule visits={visits} onOpenRental={onOpenRental} />
          </Card>
          <Card id="papers-title" title="Giấy tờ xe" icon={ShieldCheck} state={fleetState} onRetry={onRetry} rows={3} action={<LinkButton onClick={() => onOpenTab('documents')}>Khai báo giấy tờ</LinkButton>}>
            <PapersSummary fleet={fleet} docs={docs} blocked={inGroup('blocked')} />
          </Card>
        </div>
      </div>
    </>
  );
};
