import { licenceStatusLabel } from '../../licenceStatus';
import React, { useRef, useState, useEffect, useMemo } from 'react';
import type { Rental, Partner, SystemUser, Vehicle } from '../../types';
import { rentalsApi, partnersApi, reportsApi, vehiclesApi, usersApi, settingsApi } from '../../api';
import { LedgerTab } from './admin/LedgerTab';
import { RentalExtend } from './admin/RentalExtend';
import { RentalOpsPanel } from './admin/RentalOpsPanel';
import { CashClosingPanel } from './admin/CashClosingPanel';

import { loadFacility, useRentalFees } from '../../facility';

/** Mã ngân hàng (BIN) theo NAPAS của các ngân hàng phổ biến, dùng tạo mã VietQR */
const DEPOSIT_BANKS = [
  { bin: '970436', name: 'Vietcombank' }, { bin: '970415', name: 'VietinBank' }, { bin: '970418', name: 'BIDV' },
  { bin: '970405', name: 'Agribank' }, { bin: '970407', name: 'Techcombank' }, { bin: '970422', name: 'MB Bank' },
  { bin: '970416', name: 'ACB' }, { bin: '970432', name: 'VPBank' }, { bin: '970403', name: 'Sacombank' }, { bin: '970423', name: 'TPBank' },
];
const DAMAGE_QUOTE_FROM = 2_000_000;
import { ProfitLossTab } from './admin/ProfitLossTab';
import { AuditLogTab } from './admin/AuditLogTab';
import { DepositsHeldTab } from './admin/DepositsHeldTab';
import { StaffPerformanceTab } from './admin/StaffPerformanceTab';
import { InvoicesTab } from './admin/InvoicesTab';
import { CustomerRiskTag } from './admin/CustomerRiskCell';
import { RentalFeeLines } from '../shared/RentalFeeLines';
import { DepositProofImage } from '../shared/DepositProof';
import { CustomersTab } from './admin/CustomersTab';
import { StaffTab } from './admin/StaffTab';
import type { RentalContractRow, FacilityPolicy, CashLedgerStaff, CashLedgerRow } from '../../api';
import type { VehicleTimelineItem } from '../../types';
import { Tag, Button, Modal, Input, Select, Checkbox } from 'antd';
import { message, modal } from '../../antdStatic';
import { LicensePhoto } from './LicensePhoto';
import { DataTable } from './DataTable';
import { LegalContractModal } from '../shared/LegalContractModal';
import { PartnerGovernanceCenter, type PartnerSubSection } from './partners/PartnerGovernanceCenter';
import {
  LayoutDashboard,
  CalendarCheck2,
  ClipboardCheck,
  CalendarDays,
  FileText,
  CreditCard,
  Car,
  Wrench,
  Users,
  UserCheck,
  Handshake,
  BarChart3,
  Receipt,
  Settings,
  Search,
  Plus,
  Printer,
  ShieldCheck,
  Fuel,
  Gauge,
  Wallet,
  FileSpreadsheet,
  Activity,
  AlertTriangle,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  UploadCloud,
  X,
  Clock,
  ArrowLeftRight,
} from 'lucide-react';
import { ShiftHandoverPanel } from './admin/ShiftHandoverPanel';
import dayjs from 'dayjs';
import { HandoverPhoto } from '../shared/HandoverPhoto';
import { HANDOVER_SAMPLES, sampleFile } from './handoverSamples';
import type { HandoverSlot } from '../../types';
import { physicalStatusLabel } from '../../vehicleStatus';
import { MaintenanceTab } from './MaintenanceTab';
import { VehicleDocumentsTab } from './VehicleDocumentsTab';
import { VehicleFormModal } from './VehicleFormModal';
import { AdminHome } from './AdminHome';
import { DispatchTodo } from './DispatchTodo';
import { PortalHeader } from './PortalHeader';
import { PortalMenu } from './PortalMenu';
import { buildTodo } from './home/todo';
import { currentRange, type HomePeriod } from './home/period';
import { RentalHistory } from './RentalHistory';
import { PHOTO_ANGLES } from '../../vehiclePhotos';
import { photoUrl, vehicleDocumentsApi } from '../../api';
import type { MaintenanceRow, RevenueMonth, VehicleDocumentRow } from '../../api';
import '../../home.css';
import { rateText } from '../../revenueSplit';

interface ManagementPortalProps {
  portalRole: 'ADMIN' | 'STAFF';
  currentUser?: any;
  onLogout?: () => void;
  onNavigateAlternatePortal?: () => void;
  onBackToHome?: () => void;
}

/** Mục chỉ Admin dùng: đối soát và trả tiền cho chủ xe */
const STAFF_HIDDEN = new Set(['pg-settlements', 'pg-payments']);

export const ManagementPortal: React.FC<ManagementPortalProps> = ({
  portalRole,
  currentUser,
  onLogout,
  onNavigateAlternatePortal,
  onBackToHome,
}) => {
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [loading, setLoading] = useState<boolean>(true);

  // Core Data State
  const [rentals, setRentals] = useState<Rental[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [users, setUsers] = useState<SystemUser[]>([]);
  const [summary, setSummary] = useState<any | null>(null);
  const [reconcileRef, setReconcileRef] = useState('');
  const [rentalContracts, setRentalContracts] = useState<RentalContractRow[]>([]);
  const [timeline, setTimeline] = useState<VehicleTimelineItem[]>([]);

  // Time Filter for Dashboard
  const [dashboardTimeFilter, setDashboardTimeFilter] = useState<HomePeriod>('6MONTHS');

  // Bookings Filter State
  const [bookingStatusFilter, setBookingStatusFilter] = useState<string>('ALL');
  const [onlyMine, setOnlyMine] = useState(false);
  const [bookingSearch, setBookingSearch] = useState<string>('');
  const [selectedRental, setSelectedRental] = useState<Rental | null>(null);
  const [bookingDetailModalOpen, setBookingDetailModalOpen] = useState<boolean>(false);
  const [staffNoteInput, setStaffNoteInput] = useState<string>('');
  const [rejectReasonInput, setRejectReasonInput] = useState<string>('');
  const [rejecting, setRejecting] = useState(false);
  // Sổ quỹ trong ngày để chốt tiền mặt cuối ca
  const [cashLedger, setCashLedger] = useState<{ date: string; byStaff: CashLedgerStaff[]; data: CashLedgerRow[] } | null>(null);
  const [cashLedgerError, setCashLedgerError] = useState('');
  const openCashLedger = async () => {
    setCashLedgerError('');
    try {
      const res = await rentalsApi.cashLedger();
      setCashLedger({ date: res.date, byStaff: res.byStaff, data: res.data });
    } catch (err: any) {
      setCashLedger({ date: dayjs().format('YYYY-MM-DD'), byStaff: [], data: [] });
      setCashLedgerError(err.response?.data?.message || 'Không tải được sổ quỹ.');
    }
  };
  const [cancelReason, setCancelReason] = useState('');

  // Handover Check-in / Check-out Form State
  const [handoverTab, setHandoverTab] = useState<'CHECK_IN' | 'CHECK_OUT'>('CHECK_IN');
  const [handoverBookingId, setHandoverBookingId] = useState<number | undefined>(undefined);
  // Biên bản đã gửi khách thì khoá; Admin điều chỉnh phải ghi lý do
  const [handoverCorrecting, setHandoverCorrecting] = useState(false);
  const [sampleSlot, setSampleSlot] = useState<HandoverSlot | null>(null);
  const [sampleUrl, setSampleUrl] = useState<string | null>(null);
  const [uploadingPhotoSlot, setUploadingPhotoSlot] = useState<string | null>(null);
  const [handoverCorrectionReason, setHandoverCorrectionReason] = useState('');
  const [handoverOdo, setHandoverOdo] = useState<number | null>(null);
  // Mức xăng nhân viên tự nhập khi giao xe (để trống cho tới khi nhập)
  const [handoverFuel, setHandoverFuel] = useState<number | null>(null);
  const [handoverAutoSource, setHandoverAutoSource] = useState<string>('');
  // Nhân viên tự ghi tình trạng xe nhìn thấy, không điền sẵn câu mẫu
  const [handoverConditionNote, setHandoverConditionNote] = useState<string>('');
  const [handoverAccessories, setHandoverAccessories] = useState<string>('');
  // Phiếu nghiệm thu: hư hỏng nhập từng mục kèm ảnh, vệ sinh theo khung giá; vượt km, thiếu xăng, trả muộn do máy chủ tính
  const [damageItems, setDamageItems] = useState<{ description: string; cost: number | null; photoPath: string; quoteRef?: string }[]>([]);
  const [cleaningFee, setCleaningFee] = useState<number>(0);
  const [deodorize, setDeodorize] = useState(false);
  const [currentPolicy, setPolicy] = useState<FacilityPolicy | null>(null);
  // Giao xe tại bãi / hoàn tất tại quầy: khách có mặt ký biên bản giấy
  const [onSiteAction, setOnSiteAction] = useState<'activate' | 'finalize' | null>(null);
  const [onSiteSigned, setOnSiteSigned] = useState(false);
  const [onSiteSignerName, setOnSiteSignerName] = useState('');

  // 5 Dynamic Inspection Photos from Device / CSDL
  const [handoverFrontImage, setHandoverFrontImage] = useState<string>('');
  const [handoverRearImage, setHandoverRearImage] = useState<string>('');
  const [handoverLeftImage, setHandoverLeftImage] = useState<string>('');
  const [handoverRightImage, setHandoverRightImage] = useState<string>('');
  const [handoverDashboardImage, setHandoverDashboardImage] = useState<string>('');

  // Vehicle Management Form State
  const [carOwnershipFilter, setCarOwnershipFilter] = useState<string>('ALL');
  const [carSearch, setCarSearch] = useState<string>('');
  const [carFormOpen, setCarFormOpen] = useState<boolean>(false);
  const [selectedCar, setSelectedCar] = useState<Vehicle | null>(null);
  const openCarForm = (car: Vehicle | null) => {
    setSelectedCar(car);
    setCarFormOpen(true);
  };

  // Timeline / Calendar State
  const [calendarDaysCount, setCalendarDaysCount] = useState<number>(7);
  const [calendarStartDate, setCalendarStartDate] = useState<dayjs.Dayjs>(dayjs().startOf('day'));

  // Contract Modal State
  const [contractModalOpen, setContractModalOpen] = useState<boolean>(false);
  const [selectedContractRental, setSelectedContractRental] = useState<Rental | null>(null);

  // User Management State (Admin)
  const [addUserModalOpen, setAddUserModalOpen] = useState<boolean>(false);
  const [newUsername, setNewUsername] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [newFullName, setNewFullName] = useState<string>('');
  const [newPhone, setNewPhone] = useState<string>('');
  const [newEmail, setNewEmail] = useState<string>('');
  const [newUserRole, setNewUserRole] = useState<number>(2);

  // Partner Settlement State (Admin)
  const [settlementModalOpen, setSettlementModalOpen] = useState<boolean>(false);
  const [selectedPartner, setSelectedPartner] = useState<Partner | null>(null);
  const [settlementList, setSettlementList] = useState<any[]>([]);

  // System Settings State (Admin)
  const [policyForm, setPolicyForm] = useState<FacilityPolicy | null>(null);
  const [policySaving, setPolicySaving] = useState(false);;

  // Current Live Clock
  // Fetch all API Data
  const [vehicleDocs, setVehicleDocs] = useState<VehicleDocumentRow[] | null>(null);
  const [docsFailed, setDocsFailed] = useState(false);
  const fetchVehicleDocs = async () => {
    try {
      setVehicleDocs((await vehicleDocumentsApi.getAll()).data);
      setDocsFailed(false);
    } catch {
      setDocsFailed(true);
      message.error('Không tải được giấy tờ xe.');
    }
  };

  const [maintenance, setMaintenance] = useState<MaintenanceRow[]>([]);
  const [revenue, setRevenue] = useState<RevenueMonth[] | null>(null);
  const [revenueFailed, setRevenueFailed] = useState(false);
  const [homeVersion, setHomeVersion] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuHidden, setMenuHidden] = useState(false);
  const [todoOpen, setTodoOpen] = useState(false);
  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [menuOpen]);
  const [backup, setBackup] = useState<{ lastAt?: string; failed: boolean; stale: boolean; mirrorConfigured: boolean; mirrorLastAt?: string; mirrorFailed: boolean } | null>(null);
  const backupLate = backup != null && (backup.stale || !backup.lastAt);
  const [updatedAt, setUpdatedAt] = useState<dayjs.Dayjs | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const pendingIds = useRef<Set<number> | null>(null);

  const refresh = async (silent: boolean) => {
    setHomeVersion((v) => v + 1);
    fetchVehicleDocs();
    loadSummary();
    if (portalRole === 'ADMIN') reportsApi.getBackup().then(setBackup).catch(() => setLoadFailed(true));
    if (portalRole === 'ADMIN') reportsApi.getRevenueByMonth().then((r) => { setRevenue(r.data); setRevenueFailed(false); }).catch(() => setRevenueFailed(true));
    vehiclesApi.getMaintenance().then((r) => { if (r?.success) setMaintenance(r.data); }).catch(() => setLoadFailed(true));
    try {
      if (!silent) setLoading(true);
      const [rentalsRes, vehiclesRes, usersRes] = await Promise.all([
        rentalsApi.getAll(),
        vehiclesApi.getAll(),
        usersApi.getAll().catch(() => { message.error('Không tải được danh sách tài khoản.'); return { success: false, data: [] }; }),
      ]);

      if (rentalsRes?.success) {
        setRentals(rentalsRes.data);
        const pending = rentalsRes.data.filter((r) => r.status === 'PendingConfirmation').map((r) => r.id);
        const fresh = pendingIds.current ? pending.filter((id) => !pendingIds.current!.has(id)).length : 0;
        if (silent && fresh > 0) message.info(`Có ${fresh} đơn đặt xe mới chờ duyệt`);
        pendingIds.current = new Set(pending);
      }
      if (vehiclesRes?.success) setVehicles(vehiclesRes.data);
      if (usersRes?.success) setUsers(usersRes.data);
      rentalsApi.getContracts().then((r) => { if (r?.success) setRentalContracts(r.data); }).catch(() => message.error('Không tải được danh sách hợp đồng thuê.'));
      setUpdatedAt(dayjs());
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
      if (!silent) message.error('Không thể làm mới dữ liệu máy chủ.');
    } finally {
      if (!silent) setLoading(false);
    }
  };
  const fetchData = () => refresh(false);

  // Duyệt GPLX khách: xem ảnh, đối chiếu họ tên và số GPLX rồi duyệt hoặc từ chối có lý do
  const [licenseReview, setLicenseReview] = useState<SystemUser | null>(null);
  const [licenseRejectNote, setLicenseRejectNote] = useState('');
  const [licenseReviewing, setLicenseReviewing] = useState(false);
  // Khách của đơn đang chọn ở màn giao xe, để báo GPLX chưa duyệt và duyệt ngay tại chỗ
  const handoverLicenseOwner = useMemo(() => {
    const r = rentals.find((x) => x.id === handoverBookingId);
    return r ? users.find((u) => u.id === r.customerId) ?? null : null;
  }, [rentals, users, handoverBookingId]);
  const submitLicenseReview = async (approve: boolean) => {
    if (!licenseReview) return;
    if (!approve && licenseRejectNote.trim().length < 5) {
      message.error('Ghi lý do từ chối (ít nhất 5 ký tự) để khách biết cần bổ sung gì.');
      return;
    }
    setLicenseReviewing(true);
    try {
      const res = await usersApi.reviewLicense(licenseReview.id, approve, approve ? undefined : licenseRejectNote.trim());
      message.success(res.message);
      setLicenseReview(null);
      setLicenseRejectNote('');
      fetchData();
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Không lưu được kết quả duyệt GPLX.');
    } finally {
      setLicenseReviewing(false);
    }
  };

  // Bảng điều phối: dòng tiền và số đơn theo kỳ đang chọn (giờ Việt Nam)
  const todayKey = dayjs().format('YYYY-MM-DD');
  const summaryRange = useMemo(() => currentRange(dashboardTimeFilter, dayjs(todayKey)), [dashboardTimeFilter, todayKey]);

  const summaryRequest = useRef(0);
  const [summaryFailed, setSummaryFailed] = useState(false);
  const loadSummary = async () => {
    const request = ++summaryRequest.current;
    try {
      const res = await reportsApi.getSummary(summaryRange);
      // Đổi kỳ liên tục: chỉ nhận kết quả của lần gọi cuối
      if (request !== summaryRequest.current) return;
      setSummary(res);
      setSummaryFailed(false);
    } catch {
      if (request === summaryRequest.current) setSummaryFailed(true);
    }
  };
  // Số theo kỳ chỉ hiện khi đúng kỳ đang chọn, không để số kỳ cũ dưới nhãn kỳ mới
  const period = summary?.financialSummary?.period;
  const periodSummary = period?.from === summaryRange.from && period?.to === summaryRange.to ? summary : null;

  const firstLoad = useRef(true);
  useEffect(() => {
    if (firstLoad.current) {
      firstLoad.current = false;
      fetchData();
    } else {
      loadSummary();
    }
  }, [summaryRange]);

  // Bảng điều phối và danh sách đơn tự cập nhật mỗi phút khi đang mở, và ngay khi quay lại thẻ trình duyệt
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  useEffect(() => {
    if (activeTab !== 'dashboard' && activeTab !== 'bookings') return;
    const tick = () => { if (!document.hidden) refreshRef.current(true); };
    const timer = setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== 'calendar') return;
    vehiclesApi.getTimeline(calendarStartDate.format('YYYY-MM-DD'), calendarStartDate.add(calendarDaysCount, 'day').format('YYYY-MM-DD'))
      .then((r) => { if (r?.success) setTimeline(r.data); }).catch(() => message.error('Không tải được lịch xe.'));
  }, [activeTab, calendarStartDate, calendarDaysCount, rentals]);

  // Auto-sync handover form & photos when a rental booking is selected
  const syncedHandover = useRef('');
  useEffect(() => {
    if (!handoverBookingId) syncedHandover.current = '';
    if (handoverBookingId) {
      const targetRental = rentals.find((r) => r.id === handoverBookingId);
      // Dữ liệu tự cập nhật không được ghi đè biên bản đang nhập dở
      const syncKey = `${handoverBookingId}-${handoverTab}-${targetRental?.handovers?.length ?? 0}`;
      if (targetRental && syncedHandover.current !== syncKey) {
        syncedHandover.current = syncKey;
        setHandoverCorrecting(false);
        setHandoverCorrectionReason('');
        const delivery = targetRental.handovers?.find(
          (h: any) => h.handoverType === 'Delivery' || h.type === 'Delivery' || h.HandoverType === 'Delivery'
        );
        const returned = handoverTab === 'CHECK_OUT'
          ? targetRental.handovers?.find((h: any) => (h.type ?? h.handoverType) === 'Return')
          : undefined;
        // Ô ảnh theo đúng biên bản của tab: giao xe lấy ảnh lúc giao, nghiệm thu lấy ảnh lúc nhận lại (chưa có thì để trống)
        const photos = handoverTab === 'CHECK_OUT' ? returned : delivery;
        setHandoverFrontImage(photos?.frontImageUrl ?? '');
        setHandoverRearImage(photos?.rearImageUrl ?? '');
        setHandoverLeftImage(photos?.leftSideImageUrl ?? '');
        setHandoverRightImage(photos?.rightSideImageUrl ?? '');
        setHandoverDashboardImage(photos?.dashboardImageUrl ?? '');
        if (returned) {
          // Phiếu nghiệm thu đã gửi: hiện đúng số liệu trên phiếu (bỏ phần dữ liệu phiếu phạt kèm trong ghi chú)
          setHandoverOdo(returned.odometerKm);
          setHandoverFuel(returned.fuelLevelPercent);
          setHandoverConditionNote(String(returned.vehicleConditionNote ?? '').split('\n[PENALTY_SLIP]')[0]);
        } else {
          setHandoverConditionNote('');
        }
        setDamageItems([]);
        setCleaningFee(0);
        setDeodorize(false);
        setHandoverAutoSource('');
        if (delivery) {
          if (!returned && handoverTab === 'CHECK_OUT') {
            // Nghiệm thu: ODO và xăng phải đọc trên xe lúc nhận lại, không chép số lúc giao
            setHandoverOdo(null);
            setHandoverFuel(null);
          } else if (!returned) {
            if (delivery.odometerKm) setHandoverOdo(delivery.odometerKm);
            if (delivery.fuelLevelPercent != null) setHandoverFuel(delivery.fuelLevelPercent);
          }
          // Chỉ tab giao xe hiện lại ghi chú lúc giao; nghiệm thu phải ghi tình trạng lúc nhận lại
          if (delivery.vehicleConditionNote && handoverTab === 'CHECK_IN') setHandoverConditionNote(delivery.vehicleConditionNote);
          if (delivery.includedAccessories) setHandoverAccessories(delivery.includedAccessories);
        } else {
          // Chưa giao: điền sẵn theo dữ liệu của xe, nhân viên chỉ nhập mức xăng
          const last = targetRental.lastVehicleReturn;
          const odo = Math.max(targetRental.vehicleOdometerKm ?? 0, last?.odometerKm ?? 0, targetRental.vehicle?.currentOdometerKm ?? 0);
          if (odo > 0) setHandoverOdo(odo);
          setHandoverFuel(null);
          // Tình trạng xe phải ghi theo lúc giao thực tế; chỉ gợi ý phụ kiện của lần trước
          setHandoverConditionNote('');
          setHandoverAccessories(targetRental.lastVehicleAccessories || '');
          setHandoverAutoSource(
            last
              ? `Số km điền theo xe (${odo.toLocaleString('vi-VN')} km), đối chiếu lại trên taplo. Phụ kiện theo lần nhận xe gần nhất (đơn ${last.bookingCode}). Ghi tình trạng xe bạn thấy lúc giao và nhập mức xăng.`
              : `Số km điền theo xe (${odo.toLocaleString('vi-VN')} km), đối chiếu lại trên taplo. Ghi tình trạng xe, phụ kiện kèm theo và mức xăng.`
          );
        }
      }
    }
  }, [handoverBookingId, rentals, handoverTab, handoverCorrecting]);

  // Handler: Upload Handover Photo from Local Computer
  const handleUploadHandoverPhoto = async (
    slotKey: 'front' | 'rear' | 'left' | 'right' | 'dashboard',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // Cho phép chọn lại cùng tệp
    if (!file) return;
    if (!handoverBookingId) {
      message.error('Chọn đơn thuê trước khi tải ảnh.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      message.error('Kích thước ảnh tối đa 10MB.');
      return;
    }
    await uploadHandoverFile(slotKey, file);
  };

  /** Nhận tệp tải từ máy, hoặc đường dẫn một ảnh trong hồ sơ của xe để dùng làm ảnh mẫu */
  const uploadHandoverFile = async (slotKey: HandoverSlot, source: File | string) => {
    if (!handoverBookingId) {
      message.error('Chọn đơn thuê trước khi tải ảnh.');
      return false;
    }
    const setters = { front: setHandoverFrontImage, rear: setHandoverRearImage, left: setHandoverLeftImage, right: setHandoverRightImage, dashboard: setHandoverDashboardImage };
    try {
      setUploadingPhotoSlot(slotKey);
      // Ảnh lưu thành tệp trên máy chủ; biên bản chỉ giữ đường dẫn
      const res = typeof source === 'string' ? await rentalsApi.useHandoverSample(handoverBookingId, source) : await rentalsApi.uploadHandoverPhoto(handoverBookingId, source);
      if (res.success) {
        setters[slotKey](res.path);
        message.success({ key: 'handover-photo', content: 'Đã tải ảnh lên' });
      }
      return res.success;
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không tải được ảnh. Thử lại.');
      return false;
    } finally {
      setUploadingPhotoSlot(null);
    }
  };

  /** Ảnh thật của đúng chiếc xe trong đơn, không tính ảnh vết xước */
  const handoverCar = vehicles.find((v) => v.id === rentals.find((r) => r.id === handoverBookingId)?.vehicleId);
  const carPhotos = (handoverCar?.photos ?? []).filter((p) => p.group !== 'damage' && p.url.startsWith('/api/vehicles/photos/'));
  const carSample = (slot: HandoverSlot) => carPhotos.find((p) => p.angles?.includes(slot))?.url;

  /** Điền ảnh mẫu: ưu tiên ảnh thật của xe, góc nào chưa có thì dùng hình minh hoạ */
  const applyHandoverSamples = async (slots: HandoverSlot[], url?: string) => {
    for (const slot of slots) {
      try {
        if (!(await uploadHandoverFile(slot, url ?? carSample(slot) ?? (await sampleFile(slot))))) return;
      } catch {
        message.error('Chưa mở được ảnh mẫu. Thử lại.');
        return;
      }
    }
  };

  // Máy ở quầy hay bị bỏ quên khi đang đăng nhập: không thao tác 30 phút thì tự đăng xuất
  const logoutRef = useRef(onLogout);
  logoutRef.current = onLogout;
  const canLogout = !!onLogout;
  useEffect(() => {
    if (!canLogout) return;
    const IDLE_MS = 30 * 60_000;
    const KEY = 'carrental_portal_active_at'; // chia sẻ giữa các thẻ: còn thao tác ở thẻ khác thì chưa đăng xuất
    const touch = () => localStorage.setItem(KEY, String(Date.now()));
    touch();
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
    let last = 0;
    const onActivity = () => { const now = Date.now(); if (now - last > 15_000) { last = now; touch(); } };
    events.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));
    const timer = window.setInterval(() => {
      const at = Number(localStorage.getItem(KEY) || Date.now());
      if (Date.now() - at >= IDLE_MS) {
        window.clearInterval(timer);
        localStorage.removeItem(KEY);
        modal.info({ title: 'Đã tự đăng xuất', content: 'Không có thao tác trong 30 phút nên phiên làm việc đã đóng để bảo vệ dữ liệu khách. Đăng nhập lại để tiếp tục.' });
        logoutRef.current?.();
      }
    }, 30_000);
    return () => { window.clearInterval(timer); events.forEach((e) => window.removeEventListener(e, onActivity)); };
  }, [canLogout]);

  // 15 Menu Sections structured exactly like D:\Do_An4
  const menuSections = useMemo(() => {
    return [
      {
        title: 'Tổng quan', icon: LayoutDashboard,
        items: [
          { key: 'dashboard', name: 'Bảng điều phối', icon: LayoutDashboard }
        ]
      },
      {
        title: 'Kinh doanh', icon: CalendarCheck2,
        items: [
          { key: 'bookings', name: 'Đơn thuê xe', icon: CalendarCheck2 },
          { key: 'handovers', name: 'Giao nhận xe', icon: ClipboardCheck },
          { key: 'shift-handover', name: 'Bàn giao ca', icon: ArrowLeftRight },
          { key: 'calendar', name: 'Lịch xe trực quan', icon: CalendarDays },
          { key: 'contracts', name: 'Hợp đồng thuê', icon: FileText },
          // Sổ thu chi của cơ sở chỉ Admin xem; nhân viên ghi nhận tiền trong từng đơn
          ...(portalRole === 'ADMIN' ? [
            { key: 'payments', name: 'Thanh toán & Cọc', icon: CreditCard },
            { key: 'deposits', name: 'Tiền cọc đang giữ', icon: Wallet },
            { key: 'invoices', name: 'Hoá đơn bán hàng', icon: FileSpreadsheet },
          ] : []),
        ]
      },
      {
        title: 'Phương tiện', icon: Car,
        items: [
          { key: 'cars', name: `Đội xe (${vehicles.length} xe)`, icon: Car },
          { key: 'documents', name: 'Giấy tờ xe', icon: FileText },
          { key: 'maintenance', name: 'Bảo trì, bảo dưỡng', icon: Wrench },
        ]
      },
      {
        title: portalRole === 'ADMIN' ? 'Chủ xe ký gửi' : 'Hỗ trợ đối tác', icon: Handshake,
        items: [
          { key: 'pg-registrations', name: 'Đăng ký đối tác', icon: Handshake },
          { key: 'pg-owners', name: 'Chủ xe đối tác', icon: Users },
          { key: 'pg-inspections', name: 'Kiểm tra xe', icon: ClipboardCheck },
          { key: 'pg-contracts', name: 'Hợp đồng hợp tác', icon: FileText },
          { key: 'pg-vehicles', name: 'Xe đối tác', icon: Car },
          ...(portalRole === 'ADMIN' ? [
            { key: 'pg-settlements', name: 'Đối soát chủ xe', icon: Receipt },
            { key: 'pg-payments', name: 'Thanh toán chủ xe', icon: CreditCard },
          ] : []),
          { key: 'pg-disputes', name: 'Lịch sử và khiếu nại', icon: ShieldCheck },
        ]
      },
      {
        title: 'Khách và nhân viên', icon: Users,
        items: [
          { key: 'customers', name: 'Khách hàng thuê xe', icon: Users },
          ...(portalRole === 'ADMIN' ? [
            { key: 'staff', name: 'Nhân viên cơ sở', icon: UserCheck },
            { key: 'staff-performance', name: 'Công việc nhân viên', icon: Activity },
          ] : [])
        ]
      },
      ...(portalRole === 'ADMIN' ? [
        {
          title: 'Báo cáo và cài đặt', icon: BarChart3,
          items: [
            { key: 'reports', name: 'Báo cáo lãi lỗ và chi phí', icon: BarChart3 },
            { key: 'audit', name: 'Nhật ký hệ thống', icon: ShieldCheck },
            { key: 'settings', name: 'Cài đặt cơ sở Mỹ Hào', icon: Settings },
          ]
        }
      ] : [])
    ];
  }, [portalRole, vehicles.length]);

  const refreshSelected = async () => {
    if (!selectedRental) return;
    const u = await rentalsApi.getById(selectedRental.id);
    if (u.success) setSelectedRental(u.data);
    fetchData();
  };
  const openRental = (r: Rental) => { setSelectedRental(r); setReconcileRef(''); setBookingDetailModalOpen(true); };
  const todo = buildTodo(rentals, maintenance, openRental, () => setActiveTab('maintenance'));
  const activeTitle = menuSections.flatMap((sct) => sct.items).find((i) => i.key === activeTab)?.name ?? '';
  const fleet = useMemo(() => {
    const company = vehicles.filter((v) => v.ownershipType === 'Company').length;
    const partner = vehicles.filter((v) => v.ownershipType === 'Partner').length;
    const owners = new Set(vehicles.filter((v) => v.ownershipType === 'Partner').map((v) => v.partnerName || v.id)).size;
    const pct = (n: number) => (vehicles.length ? Math.round((n / vehicles.length) * 100) : 0);
    return { total: vehicles.length, company, partner, owners, companyPct: pct(company), partnerPct: pct(partner) };
  }, [vehicles]);

  // Tiền chỉ được ghi khi nhân viên xác nhận đã thu hoặc đã chuyển thật (khách bấm nút không tạo giao dịch)
  const [moneyMethod, setMoneyMethod] = useState<1 | 2>(2);
  const [moneyRef, setMoneyRef] = useState('');
  const [moneySaving, setMoneySaving] = useState(false);
  const handleRecordMoney = (rental: Rental, kind: 'Rent' | 'Refund' | 'Extra', label: string) => {
    if (moneyMethod === 2 && !moneyRef.trim()) {
      message.error('Nhập mã giao dịch ngân hàng để đối soát');
      return;
    }
    modal.confirm({
      title: 'Ghi nhận khoản tiền này?',
      content: `${label}, ${moneyMethod === 2 ? `chuyển khoản, mã ${moneyRef.trim()}` : 'tiền mặt (tính vào quỹ ca của bạn)'}. Đã ghi thì không sửa được, sai phải báo quản trị viên.`,
      okText: 'Ghi nhận',
      cancelText: 'Xem lại',
      onOk: () => saveMoney(rental, kind),
    });
  };
  const saveMoney = async (rental: Rental, kind: 'Rent' | 'Refund' | 'Extra') => {
    setMoneySaving(true);
    try {
      const res = await rentalsApi.recordMoney(rental.id, kind, moneyMethod, moneyRef.trim() || undefined);
      message.success(res.message);
      setMoneyRef('');
      const updated = await rentalsApi.getById(rental.id);
      if (updated.success) setSelectedRental(updated.data);
      fetchData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không ghi nhận được khoản tiền.');
    } finally {
      setMoneySaving(false);
    }
  };

  // Handler: nhân viên xác nhận đã nhận cọc (đối chiếu sao kê hoặc nộp tại quầy)
  const [depositRef, setDepositRef] = useState('');
  const handleVerifyPhone = (rental: Rental) => {
    Modal.confirm({
      title: 'Xác nhận số điện thoại của khách',
      content: `Chỉ bấm khi đang gặp khách: gọi vào số ${rental.customerPhone} và thấy máy của khách đổ chuông.`,
      okText: 'Đã gọi thử, đúng số',
      cancelText: 'Đóng',
      onOk: async () => {
        try {
          const res = await usersApi.verifyPhone(rental.customerId);
          message.success(res.message);
          setSelectedRental({ ...rental, customerPhoneVerified: true });
          fetchData();
        } catch (e: any) { message.error(e.response?.data?.message || 'Không xác nhận được.'); throw e; }
      },
    });
  };

  const handleRejectDepositReport = (rental: Rental) => {
    let reason = '';
    Modal.confirm({
      title: `Không thấy tiền cọc của đơn ${rental.bookingCode}`,
      content: (
        <div className="space-y-2 text-sm">
          <p>Khách sẽ nhận thông báo kiểm tra lại giao dịch. Đơn quay về chờ cọc với hạn đặt cọc mới, quá hạn vẫn chưa có cọc thì tự huỷ.</p>
          <Input.TextArea rows={3} maxLength={300} placeholder="Ví dụ: sao kê đến 15:00 ngày 20/12 không có khoản nào ghi nội dung COC" onChange={(e) => { reason = e.target.value; }} aria-label="Lý do" />
        </div>
      ),
      okText: 'Gỡ báo chuyển khoản',
      okButtonProps: { danger: true },
      cancelText: 'Đóng',
      onOk: async () => {
        if (reason.trim().length < 10) { message.error('Ghi lý do ít nhất 10 ký tự.'); throw new Error('reason'); }
        try {
          const res = await rentalsApi.rejectDepositReport(rental.id, reason.trim());
          message.success(res.message);
          setBookingDetailModalOpen(false);
          fetchData();
        } catch (e: any) { message.error(e.response?.data?.message || 'Không thực hiện được.'); throw e; }
      },
    });
  };

  const handleRejectRentReport = (rental: Rental) => {
    let reason = '';
    Modal.confirm({
      title: `Chưa nhận được tiền thuê của đơn ${rental.bookingCode}`,
      content: <Input.TextArea rows={3} maxLength={300} placeholder="Đã kiểm tra những gì (ít nhất 10 ký tự)" onChange={(e) => { reason = e.target.value; }} aria-label="Lý do" />,
      okText: 'Báo khách',
      okButtonProps: { danger: true },
      cancelText: 'Đóng',
      onOk: async () => {
        if (reason.trim().length < 10) { message.error('Ghi lý do ít nhất 10 ký tự.'); throw new Error('reason'); }
        try {
          const res = await rentalsApi.rejectRentReport(rental.id, reason.trim());
          message.success(res.message);
          setBookingDetailModalOpen(false);
          fetchData();
        } catch (e: any) { message.error(e.response?.data?.message || 'Không thực hiện được.'); throw e; }
      },
    });
  };

  const handleConfirmDeposit = (rental: Rental, paymentMethod: number) => {
    if (paymentMethod === 2 && !depositRef.trim()) {
      message.error('Nhập mã giao dịch trên sao kê ngân hàng để đối soát.');
      return;
    }
    modal.confirm({
      title: paymentMethod === 2 ? 'Xác nhận tiền cọc đã về tài khoản?' : 'Xác nhận đã nhận cọc tiền mặt?',
      content: `${rental.depositAmount.toLocaleString('vi-VN')} đ cho đơn ${rental.bookingCode}${paymentMethod === 2 ? `, mã giao dịch ${depositRef.trim()}` : ', tính vào quỹ ca của bạn'}. Đơn chuyển sang Đã cọc và giữ xe cho khách.`,
      okText: 'Xác nhận',
      cancelText: 'Xem lại',
      onOk: () => saveDeposit(rental, paymentMethod),
    });
  };
  const saveDeposit = async (rental: Rental, paymentMethod: number) => {
    try {
      const res = await rentalsApi.recordDeposit(rental.id, { amount: rental.depositAmount, paymentMethod, referenceCode: depositRef.trim() || undefined });
      setDepositRef('');
      if (res.success) {
        message.success(res.message);
        setBookingDetailModalOpen(false);
        fetchData();
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không ghi nhận được tiền cọc.');
    }
  };

  // Handler: Confirm Rental
  const handleConfirmRental = (rentalId: number) => {
    const r = rentals.find((x) => x.id === rentalId);
    modal.confirm({
      title: 'Duyệt đơn này?',
      content: r ? `${r.bookingCode}: ${r.customerName}, ${r.vehicleName}, ${dayjs(r.startDate).format('HH:mm DD/MM')} đến ${dayjs(r.endDate).format('HH:mm DD/MM')}. Hệ thống kiểm lại lịch xe, tài khoản và GPLX của khách; khách sẽ được mời ký hợp đồng và chuyển cọc.` : undefined,
      okText: 'Duyệt đơn',
      cancelText: 'Xem lại',
      onOk: () => saveConfirmRental(rentalId),
    });
  };
  const saveConfirmRental = async (rentalId: number) => {
    try {
      const res = await rentalsApi.confirm(rentalId, staffNoteInput.trim() || undefined);
      if (res.success) {
        message.success(res.message);
        setBookingDetailModalOpen(false);
        fetchData();
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi duyệt đơn.');
    }
  };

  // Handler: Reject Rental
  // Đã cọc, quá giờ nhận 2 tiếng mà chưa giao xe
  const isNoShow = (r: Rental) => r.status === 'Deposited' && dayjs(r.startDate + (/Z|[+-]\d\d:\d\d$/.test(r.startDate) ? '' : 'Z')).add(2, 'hour').isBefore(dayjs());

  const submitReconcile = async (received: boolean) => {
    if (!selectedRental) return;
    try {
      const res = await rentalsApi.reconcileDeposit(selectedRental.id, received, reconcileRef.trim());
      message.success(res.message);
      setReconcileRef('');
      setBookingDetailModalOpen(false);
      fetchData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không lưu được kết quả đối chiếu.');
    }
  };

  const handleStaffCancel = async (rental: Rental, facilityFault: boolean) => {
    try {
      const p = rental.status === 'Deposited' || rental.depositReportedAt ? await rentalsApi.cancelPreview(rental.id, facilityFault) : null;
      modal.confirm({
        title: facilityFault ? 'Huỷ đơn do lỗi của cơ sở?' : isNoShow(rental) ? 'Đóng đơn vì khách không đến nhận xe?' : 'Huỷ đơn theo yêu cầu của khách?',
        content: p?.awaitingReconcile
          ? `Khách đã báo chuyển cọc ${p.heldDeposit.toLocaleString('vi-VN')} đ nhưng chưa đối chiếu. Đơn sẽ vào danh sách chờ đối chiếu; nếu tiền đã về thì giữ phí ${p.fee.toLocaleString('vi-VN')} đ, hoàn khách ${p.refund.toLocaleString('vi-VN')} đ (${p.rule}).`
          : p
          ? `Cọc đang giữ ${p.heldDeposit.toLocaleString('vi-VN')} đ. ${p.rule}: phí huỷ ${p.fee.toLocaleString('vi-VN')} đ, hoàn khách ${p.refund.toLocaleString('vi-VN')} đ. Hệ thống ghi giao dịch hoàn cọc, nhớ chuyển khoản lại cho khách.`
          : 'Đơn chưa nhận cọc nên không phát sinh tiền.',
        okText: 'Xác nhận huỷ',
        okButtonProps: { danger: true },
        cancelText: 'Quay lại',
        onOk: async () => {
          try {
            const res = await rentalsApi.cancel(rental.id, `${facilityFault ? 'Lỗi của cơ sở' : isNoShow(rental) ? 'Khách không đến nhận xe' : 'Khách yêu cầu huỷ'}: ${cancelReason.trim()}`, facilityFault);
            setCancelReason('');
            message.success(res.message);
            setBookingDetailModalOpen(false);
            fetchData();
          } catch (err: any) {
            message.error(err.response?.data?.message || 'Không huỷ được đơn.');
          }
        },
      });
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không tính được phí huỷ.');
    }
  };

  const handleRejectRental = async (rentalId: number, reasonArg?: string) => {
    const reason = (reasonArg ?? rejectReasonInput).trim();
    if (!reason) {
      message.error('Vui lòng nhập lý do từ chối đơn.');
      return;
    }
    try {
      const res = await rentalsApi.reject(rentalId, reason);
      if (res.success) {
        message.success(res.message);
        setBookingDetailModalOpen(false);
        setRejectReasonInput('');
        fetchData();
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi từ chối đơn.');
    }
  };

  // Bảng phụ phí dùng để xem trước phiếu nghiệm thu (máy chủ vẫn tự tính lại khi lưu)
  useEffect(() => {
    settingsApi.getPolicy().then((p) => { setPolicy(p); setPolicyForm(p); }).catch(() => setPolicy(null));
  }, []);

  const handoverPhotosMissing = () =>
    [handoverFrontImage, handoverRearImage, handoverLeftImage, handoverRightImage, handoverDashboardImage].filter((p) => !p).length;

  /** Kiểm tra chung trước khi lưu biên bản mới hoặc bản điều chỉnh; trả về lỗi đầu tiên */
  const handoverFormProblem = (): string | null => {
    if (handoverLocked) return null;
    if (handoverOdo == null || handoverOdo <= 0) return 'Nhập số km ODO đọc trên taplo.';
    if (handoverFuel == null || handoverFuel < 0 || handoverFuel > 100) return 'Nhập mức xăng đọc trên taplo (0–100%).';
    const note = handoverConditionNote.trim();
    if (note.length < 10) return 'Ghi tình trạng thân vỏ, nội thất bạn thấy thực tế (ít nhất 10 ký tự).';
    const missing = handoverPhotosMissing();
    if (missing > 0) return `Còn thiếu ${missing}/5 ảnh. Cần đủ đầu xe, đuôi xe, hai sườn và taplo có số km, kim xăng.`;
    return null;
  };

  // Handler: Check-in Handover Delivery
  const handleCheckInSubmit = async (autoActivate: boolean = false, signerName?: string) => {
    if (!handoverBookingId) {
      message.error('Vui lòng chọn đơn thuê xe cần giao.');
      return;
    }
    const problem = handoverFormProblem();
    if (problem) {
      message.error(problem);
      return;
    }
    try {
      const targetRental = rentals.find(r => r.id === handoverBookingId);
      const res = await rentalsApi.handoverDelivery(handoverBookingId, {
        recipientName: targetRental?.customerName,
        recipientPhone: targetRental?.customerPhone || undefined,
        odometerKm: handoverLocked ? null : handoverOdo,
        fuelLevelPercent: handoverLocked ? null : handoverFuel,
        vehicleConditionNote: handoverConditionNote.trim(),
        includedAccessories: handoverAccessories.trim() || undefined,
        frontImageUrl: handoverFrontImage || undefined,
        rearImageUrl: handoverRearImage || undefined,
        leftSideImageUrl: handoverLeftImage || undefined,
        rightSideImageUrl: handoverRightImage || undefined,
        dashboardImageUrl: handoverDashboardImage || undefined,
        autoActivate,
        customerSignedOnPaper: autoActivate ? true : undefined,
        customerSignerName: autoActivate ? signerName : undefined,
        correctionReason: handoverCorrecting ? handoverCorrectionReason.trim() : undefined,
      });
      if (res.success) {
        message.success(res.message);
        setHandoverCorrecting(false);
        setHandoverCorrectionReason('');
        setOnSiteAction(null);
        fetchData();
        // Gửi hồ sơ xong thì về Đơn thuê xe, lọc đúng đơn này để theo dõi khách xác nhận nhận xe
        if (!autoActivate && targetRental) {
          setBookingStatusFilter('ALL');
          setBookingSearch(targetRental.bookingCode);
          setActiveTab('bookings');
        }
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi lập biên bản giao xe.');
    }
  };

  // Phụ phí của phiếu theo hợp đồng khách đã ký, không theo mức sửa sau đó
  const signedFees = useRentalFees(handoverBookingId);
  const policy = useMemo(() => (currentPolicy && signedFees ? { ...currentPolicy, ...signedFees } : null), [currentPolicy, signedFees]);

  // Xem trước phụ phí theo bảng phụ phí; trả muộn tính theo giờ lưu phiếu nên để máy chủ tính
  const returnPreview = useMemo(() => {
    if (!policy || handoverTab !== 'CHECK_OUT') return null;
    const target = rentals.find((r) => r.id === handoverBookingId);
    const delivery = target?.handovers?.find((h: any) => (h.type ?? h.handoverType) === 'Delivery');
    if (!target || !delivery || handoverOdo == null || handoverFuel == null) return null;
    const allowance = target.rentalDays * policy.kmLimitPerDay + (target.addOnExtendedDistanceKm ?? 0);
    const excessKm = Math.max(0, handoverOdo - delivery.odometerKm - allowance);
    const shortPct = Math.max(0, delivery.fuelLevelPercent - handoverFuel);
    const fuel = shortPct > 0 ? Math.ceil((shortPct * policy.tankLitres) / 100) * policy.fuelPricePerLitre + policy.fuelServiceFee : 0;
    const damage = damageItems.reduce((sum, d) => sum + (d.cost ?? 0), 0);
    const cleaning = cleaningFee + (deodorize ? policy.deodorizeFee : 0);
    return { allowance, excessKm, excessFee: excessKm * policy.excessKmRate, shortPct, fuel, damage, cleaning, total: excessKm * policy.excessKmRate + fuel + damage + cleaning };
  }, [policy, handoverTab, rentals, handoverBookingId, handoverOdo, handoverFuel, damageItems, cleaningFee, deodorize]);

  const uploadDamagePhoto = async (index: number, file?: File) => {
    if (!file || !handoverBookingId) return;
    try {
      const res = await rentalsApi.uploadHandoverPhoto(handoverBookingId, file);
      setDamageItems((items) => items.map((d, i) => (i === index ? { ...d, photoPath: res.path } : d)));
      message.success('Đã tải ảnh hư hỏng');
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không tải được ảnh.');
    }
  };

  // Handler: Check-out Handover Return
  const handleCheckOutSubmit = async (finalizeNow: boolean = false, signerName?: string) => {
    if (!handoverBookingId) {
      message.error('Vui lòng chọn đơn thuê xe cần nghiệm thu trả.');
      return;
    }
    const problem = handoverFormProblem();
    if (problem) {
      message.error(problem);
      return;
    }
    if (!handoverLocked) {
      const deliveryKm = handoverDelivery?.odometerKm ?? 0;
      if ((handoverOdo ?? 0) < deliveryKm) {
        message.error(`Số km lúc trả không được thấp hơn lúc giao (${deliveryKm.toLocaleString('vi-VN')} km).`);
        return;
      }
      const badDamage = damageItems.findIndex((d) => d.description.trim().length < 5 || !d.cost || d.cost <= 0 || !d.photoPath);
      if (badDamage >= 0) {
        message.error(`Hư hỏng thứ ${badDamage + 1}: ghi mô tả (ít nhất 5 ký tự), chi phí sửa và ảnh chụp chỗ hỏng.`);
        return;
      }
      const noQuote = damageItems.findIndex((d) => (d.cost ?? 0) >= DAMAGE_QUOTE_FROM && (d.quoteRef ?? '').trim().length < 3);
      if (noQuote >= 0) {
        message.error(`Hư hỏng thứ ${noQuote + 1} từ ${DAMAGE_QUOTE_FROM.toLocaleString('vi-VN')} đ: ghi số báo giá gara hoặc phiếu giám định.`);
        return;
      }
    }
    try {
      const targetRental = rentals.find(r => r.id === handoverBookingId);

      const res = await rentalsApi.handoverReturn(handoverBookingId, {
        recipientName: targetRental?.customerName,
        recipientPhone: targetRental?.customerPhone || undefined,
        odometerKm: handoverLocked ? null : handoverOdo,
        fuelLevelPercent: handoverLocked ? null : handoverFuel,
        vehicleConditionNote: handoverConditionNote.trim(),
        cleaningPenalty: cleaningFee,
        deodorize,
        damages: damageItems.map((d) => ({ description: d.description.trim(), cost: d.cost ?? 0, photoPath: d.photoPath, quoteRef: d.quoteRef?.trim() || undefined })),
        refundPaymentMethod: 2,
        finalizeNow,
        customerSignedOnPaper: finalizeNow ? true : undefined,
        customerSignerName: finalizeNow ? signerName : undefined,
        frontImageUrl: handoverFrontImage || undefined,
        rearImageUrl: handoverRearImage || undefined,
        leftSideImageUrl: handoverLeftImage || undefined,
        rightSideImageUrl: handoverRightImage || undefined,
        dashboardImageUrl: handoverDashboardImage || undefined,
        correctionReason: handoverCorrecting ? handoverCorrectionReason.trim() : undefined,
      });
      if (res.success) {
        message.success(res.message);
        setHandoverCorrecting(false);
        setHandoverCorrectionReason('');
        setOnSiteAction(null);
        fetchData();
        // Nghiệm thu xong thì về Đơn thuê xe, lọc đúng đơn này
        if (targetRental) {
          setBookingStatusFilter('ALL');
          setBookingSearch(targetRental.bookingCode);
          setActiveTab('bookings');
        }
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi nghiệm thu trả xe.');
    }
  };

  /** Lưu biên bản gửi khách: xác nhận trước vì gửi xong là khoá */
  const confirmHandoverSend = () => {
    const problem = handoverFormProblem();
    if (problem) {
      message.error(problem);
      return;
    }
    const isOut = handoverTab === 'CHECK_OUT';
    modal.confirm({
      title: isOut ? 'Gửi phiếu nghiệm thu cho khách?' : 'Gửi biên bản giao xe cho khách?',
      content: isOut
        ? `ODO ${handoverOdo?.toLocaleString('vi-VN')} km, xăng ${handoverFuel}%.${returnPreview ? ` Phụ phí dự tính ${returnPreview.total.toLocaleString('vi-VN')} đ, chưa gồm trả muộn (máy chủ tính theo giờ lưu).` : ''} Gửi xong phiếu bị khoá, chỉ Admin điều chỉnh được.`
        : `ODO ${handoverOdo?.toLocaleString('vi-VN')} km, xăng ${handoverFuel}%, đủ 5 ảnh. Gửi xong biên bản bị khoá, chỉ Admin điều chỉnh được.`,
      okText: 'Gửi khách',
      cancelText: 'Xem lại',
      onOk: () => (isOut ? handleCheckOutSubmit(false) : handleCheckInSubmit(false)),
    });
  };

  const openOnSite = (action: 'activate' | 'finalize') => {
    const problem = handoverFormProblem();
    if (problem) {
      message.error(problem);
      return;
    }
    setOnSiteSigned(false);
    setOnSiteSignerName('');
    setOnSiteAction(action);
  };

  // Handler: Add Staff Member
  const handleAddStaffSubmit = async () => {
    if (!newUsername.trim() || !newPassword.trim() || !newFullName.trim() || !newPhone.trim() || !newEmail.trim()) {
      message.error('Nhập đủ tên đăng nhập, mật khẩu, họ tên, số điện thoại và email của nhân viên.');
      return;
    }
    if (!/^[a-z0-9._]{4,30}$/.test(newUsername.trim().toLowerCase())) {
      message.error('Tên đăng nhập 4 đến 30 ký tự: chữ thường không dấu, số, dấu chấm, gạch dưới.');
      return;
    }
    if (newPassword.length < 8 || !/[a-zA-Z]/.test(newPassword) || !/\d/.test(newPassword)) {
      message.error('Mật khẩu ít nhất 8 ký tự, có cả chữ và số.');
      return;
    }
    if (!/^0\d{9}$/.test(newPhone.trim())) {
      message.error('Số điện thoại gồm 10 chữ số, bắt đầu bằng 0.');
      return;
    }
    try {
      const res = await usersApi.create({
        username: newUsername.trim(),
        password: newPassword,
        fullName: newFullName.trim(),
        phoneNumber: newPhone.trim(),
        email: newEmail.trim(),
        role: newUserRole,
      });
      if (res.success) {
        message.success(res.message);
        setAddUserModalOpen(false);
        setNewUsername('');
        setNewPassword('');
        setNewFullName('');
        setNewPhone('');
        setNewEmail('');
        fetchData();
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi tạo tài khoản nhân viên.');
    }
  };

  // Handler: Open Partner Settlement
  const handleOpenPartnerSettlement = async (partner: Partner) => {
    setSelectedPartner(partner);
    setSettlementModalOpen(true);
    try {
      const res = await partnersApi.getSettlements(partner.id);
      if (res.success) {
        setSettlementList(res.data);
      }
    } catch {
      message.error('Không thể tải lịch sử đối soát của chủ xe.');
    }
  };

  // Handler: Create Settlement for Partner
  const handleCreateSettlementSubmit = async () => {
    if (!selectedPartner) return;
    try {
      const lastMonth = dayjs().subtract(1, 'month');
      const res = await partnersApi.createSettlement(selectedPartner.id, {
        period: lastMonth.format('YYYY-MM'),
        notes: `Đối soát tháng ${lastMonth.format('MM/YYYY')}`,
      });
      if (res.success) {
        message.success(res.message);
        handleOpenPartnerSettlement(selectedPartner);
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi tạo đối soát.');
    }
  };

  // Handler: Confirm Partner Settlement
  const handleConfirmPartnerSettlement = async (settlementId: number) => {
    try {
      const res = await partnersApi.confirmSettlement(settlementId);
      if (res.success) {
        message.success(res.message);
        if (selectedPartner) handleOpenPartnerSettlement(selectedPartner);
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi chốt đối soát.');
    }
  };

  // Handler: Pay Partner Settlement
  const handlePayPartnerSettlement = async (settlementId: number) => {
    modal.confirm({
      title: 'Xác nhận Chi trả hoa hồng cho Chủ xe',
      content: 'Cơ sở Mỹ Hào xác nhận đã chuyển khoản thành công tiền hoa hồng cho chủ xe và hoàn tất chứng từ?',
      okText: 'Xác nhận đã thanh toán',
      cancelText: 'Hủy',
      okButtonProps: { className: 'bg-brand-600 font-medium' },
      onOk: async () => {
        try {
          const res = await partnersApi.paySettlement(settlementId, {
            receiptReference: `UNC-${dayjs().format('YYYYMMDDHHmmss')}`,
            notes: 'Đã hoàn tất thanh toán hoa hồng định kỳ qua chuyển khoản ngân hàng.',
          });
          if (res.success) {
            message.success(`Đã ghi nhận thanh toán, chứng từ ${res.receiptCode}`);
            if (selectedPartner) handleOpenPartnerSettlement(selectedPartner);
          }
        } catch (err: any) {
          message.error(err.response?.data?.message || 'Lỗi khi ghi nhận thanh toán.');
        }
      },
    });
  };

  // Helper: Kiểm tra hợp đồng đã được khách thuê ký điện tử hay chưa
  const isRentalContractSigned = (r?: Rental | null) => {
    if (!r) return false;
    return !!(
      r.contract?.signedAt ||
      r.contract?.customerSignedAt ||
      r.customerSignedAt ||
      r.contract?.status === 'Active' ||
      r.contract?.status === 'Completed' ||
      r.contract?.status === 'Signed'
    );
  };

  // Handler: Open and Print Standardized Legal Contract (Mẫu 541 - 08 Điều khoản)
  const handlePrintContract = (r: Rental) => {
    const isSigned = isRentalContractSigned(r);
    if (!isSigned) {
      message.warning('Hợp đồng chưa được khách thuê xe ký điện tử. Chỉ xuất hiện và in được sau khi khách hàng đã xác nhận ký số.');
      return;
    }
    setSelectedContractRental(r);
    setContractModalOpen(true);
  };

  // Biên bản của tab đang mở đã gửi khách chưa
  const handoverTarget = rentals.find((r) => r.id === handoverBookingId);
  const sentHandover = handoverTarget?.handovers?.find((h: any) =>
    (h.type ?? h.handoverType) === (handoverTab === 'CHECK_IN' ? 'Delivery' : 'Return'));
  const handoverLocked = !!sentHandover && !handoverCorrecting;
  const handoverDelivery = handoverTarget?.handovers?.find((h: any) => (h.type ?? h.handoverType) === 'Delivery');
  const handoverKmDriven = handoverDelivery && handoverOdo != null ? handoverOdo - handoverDelivery.odometerKm : null;
  const handoverFuelDrop = handoverDelivery && handoverFuel != null ? handoverDelivery.fuelLevelPercent - handoverFuel : null;

  // Khách đã báo trả xe, cơ sở chưa lập phiếu nghiệm thu
  const isAwaitingReturnCheck = (r: Rental) =>
    r.status === 'InProgress' && !!r.returnNotifiedAt &&
    !(r.handovers ?? []).some((h: any) => (h.type ?? h.handoverType) === 'Return');

  // Đã lập phiếu nghiệm thu, đơn còn chờ khách xem và quyết toán
  const isReturnChecked = (r: Rental) =>
    r.status === 'InProgress' && (r.handovers ?? []).some((h: any) => (h.type ?? h.handoverType) === 'Return');

  const openReturnCheck = (r: Rental) => {
    setHandoverBookingId(r.id);
    setHandoverTab('CHECK_OUT');
    setActiveTab('handovers');
    setBookingDetailModalOpen(false);
  };

  // Helper for Status Badge
  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'PendingConfirmation':
        return <span className="inline-flex items-center gap-2 text-[13px] text-stone-700 whitespace-nowrap"><span className="w-2 h-2 rounded-full bg-amber-500" />Chờ duyệt</span>;
      case 'Confirmed':
        return <span className="inline-flex items-center gap-2 text-[13px] text-stone-700 whitespace-nowrap"><span className="w-2 h-2 rounded-full bg-amber-500" />Chờ cọc</span>;
      case 'Deposited':
        return <span className="inline-flex items-center gap-2 text-[13px] text-stone-700 whitespace-nowrap"><span className="w-2 h-2 rounded-full bg-stone-500" />Đã cọc, chờ giao</span>;
      case 'InProgress':
        return <span className="inline-flex items-center gap-2 text-[13px] text-stone-700 whitespace-nowrap"><span className="w-2 h-2 rounded-full bg-brand-500" />Đang thuê</span>;
      case 'Completed':
        return <span className="inline-flex items-center gap-2 text-[13px] text-stone-700 whitespace-nowrap"><span className="w-2 h-2 rounded-full bg-stone-500" />Hoàn tất</span>;
      case 'Cancelled':
        return <span className="inline-flex items-center gap-2 text-[13px] text-stone-700 whitespace-nowrap"><span className="w-2 h-2 rounded-full bg-red-500" />Đã hủy</span>;
      case 'Rejected':
        return <span className="inline-flex items-center gap-2 text-[13px] text-stone-700 whitespace-nowrap"><span className="w-2 h-2 rounded-full bg-red-500" />Bị từ chối</span>;
      default:
        return <span className="inline-flex items-center gap-2 text-[13px] text-stone-700">{status}</span>;
    }
  };

  return (
    <div className="cr-portal h-dvh w-full overflow-hidden bg-[#eff4fb] flex font-sans">
      <PortalMenu sections={menuSections} activeTab={activeTab} open={menuOpen} hidden={menuHidden} onClose={() => setMenuOpen(false)} onSelect={(tab) => { setActiveTab(tab); setMenuOpen(false); }} />

      <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden">
        <PortalHeader
          title={activeTab === 'dashboard' ? undefined : activeTitle}
          userName={currentUser?.fullName}
          isAdmin={portalRole === 'ADMIN'}
          updated={activeTab === 'dashboard' ? updatedAt?.format('HH:mm') : undefined}
          loading={loading}
          todoCount={todo.length}
          menuOpen={menuOpen || !menuHidden}
          onMenu={() => (window.matchMedia('(min-width: 1024px)').matches ? setMenuHidden(!menuHidden) : setMenuOpen(true))}
          onSearch={(text) => { setBookingStatusFilter('ALL'); setBookingSearch(text); setActiveTab('bookings'); }}
          onTodo={() => setTodoOpen(true)}
          onRefresh={fetchData}
          onAlternatePortal={onNavigateAlternatePortal}
          onBackToHome={onBackToHome}
          onLogout={onLogout}
          onOpenNotification={(n) => {
            if (n.kind === 'STAFF_SHIFT_HANDOVER') { setActiveTab('shift-handover'); return; }
            // Mở đúng đơn trong mục Đơn thuê xe: tìm theo mã đơn, tải lại để thấy trạng thái mới nhất
            const code = rentals.find((r) => r.id === n.rentalId)?.bookingCode ?? n.title.match(/\(([^()]+)\)$/)?.[1] ?? '';
            setBookingStatusFilter('ALL');
            setBookingSearch(code);
            setActiveTab('bookings');
            fetchData();
          }}
        />

        {/* Main Body */}
        <main className={`relative flex-1 overflow-y-auto overflow-x-hidden ${activeTab === 'dashboard' ? '' : 'p-4 md:p-6'}`}>
          {/* =====================================================================
              1. TAB: DASHBOARD (Exact KPI & Fleet Structure from D:\Do_An4)
              ===================================================================== */}
          {activeTab === 'dashboard' && (
            <AdminHome
              withMoney={portalRole === 'ADMIN'}
              state={updatedAt ? 'ready' : loadFailed ? 'error' : 'loading'}
              docsFailed={docsFailed}
              revenueFailed={revenueFailed}
              summaryFailed={summaryFailed}
              version={homeVersion}
              todayKey={todayKey}
              customerCount={portalRole === 'ADMIN' ? users.filter((u) => u.role === 'Customer').length : null}
              todo={todo}
              rentals={rentals}
              vehicles={vehicles}
              vehicleDocs={vehicleDocs}
              revenue={revenue}
              periodSummary={periodSummary}
              holdingDeposit={summary?.financialSummary?.depositTracking?.currentHoldingDeposit}
              period={dashboardTimeFilter}
              onPeriod={setDashboardTimeFilter}
              onOpenTodo={() => setTodoOpen(true)}
              onOpenRental={openRental}
              onOpenBookings={(status) => { setBookingSearch(''); setBookingStatusFilter(status); setActiveTab('bookings'); }}
              onOpenTab={setActiveTab}
              onRetry={fetchData}
              alerts={<>
              {(loadFailed || summaryFailed) && (
                <div role="alert" className="bg-red-50 border border-red-200 rounded-xl px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-[13px] text-red-800">
                  <span>Không tải được dữ liệu mới. {updatedAt ? `Danh sách bên dưới là của lúc ${updatedAt.format('HH:mm')}.` : 'Kiểm tra kết nối rồi thử lại.'}</span>
                  <Button size="small" onClick={fetchData}>Thử lại</Button>
                </div>
              )}

              {backup && (backupLate || backup.failed) && (
                <p role="alert" className="bg-red-50 border border-red-200 rounded-xl px-6 py-3 text-[13px] text-red-800">
                  {backup.failed ? 'Lần sao lưu gần đây bị lỗi.' : 'Dữ liệu chưa được sao lưu đúng hạn.'} {backup.lastAt ? `Bản dùng được gần nhất: ${dayjs(backup.lastAt).format('HH:mm DD/MM/YYYY')}.` : 'Chưa có bản sao lưu nào.'} Báo người phụ trách máy chủ kiểm tra dung lượng ổ đĩa và quyền ghi thư mục backups.
                </p>
              )}
              {backup && !backupLate && !backup.failed && (!backup.mirrorConfigured || backup.mirrorFailed) && (
                <p role="status" className="bg-amber-50 border border-amber-200 rounded-xl px-6 py-3 text-[13px] text-amber-900">
                  {backup.mirrorFailed ? 'Không chép được bản sao lưu sang thư mục thứ hai.' : 'Bản sao lưu chỉ nằm trên ổ của máy chủ. Hỏng ổ là mất cả dữ liệu lẫn bản sao.'} Đặt Backup:MirrorFolder trong appsettings.json trỏ tới ổ khác, ổ mạng hoặc thư mục đồng bộ đám mây.
                </p>
              )}
              </>}
            />
          )}

          {/* =====================================================================
              2. TAB: BOOKINGS (Quản lý Đơn thuê xe)
              ===================================================================== */}
          {activeTab === 'bookings' && (
            <div className="space-y-6">
              {/* Filter Tabs & Search Header */}
              <div className="bg-white p-6 rounded-lg border border-stone-200 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-medium text-stone-900">Quản lý đơn đặt thuê xe</h2>
                    <p className="text-xs text-stone-500 mt-0.5">Tiếp nhận đơn, duyệt đơn, thu cọc và theo dõi trạng thái</p>
                  </div>

                  <div className="w-full sm:w-auto flex gap-2">
                    <Button onClick={openCashLedger}>Sổ quỹ hôm nay</Button>
                    <Input
                      placeholder="Tìm theo mã đơn, khách, xe..."
                      prefix={<Search className="w-4 h-4 text-stone-400" />}
                      value={bookingSearch}
                      onChange={(e) => setBookingSearch(e.target.value)}
                      className="rounded-lg"
                    />
                  </div>
                </div>

                {/* Status Tabs */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-stone-100">
                  {[
                    { key: 'ALL', label: 'Tất cả' },
                    { key: 'PendingConfirmation', label: 'Chờ duyệt' },
                    { key: 'Confirmed', label: 'Chờ cọc' },
                    { key: 'Deposited', label: 'Đã cọc' },
                    { key: 'InProgress', label: 'Đang thuê' },
                    { key: 'Completed', label: 'Hoàn tất' },
                    { key: 'Cancelled', label: 'Đã hủy' },
                  ].map((s) => (
                    <button
                      key={s.key}
                      onClick={() => setBookingStatusFilter(s.key)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                        bookingStatusFilter === s.key
                          ? 'bg-brand-600 text-white shadow-xs'
                          : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                      }`}
                    >
                      {s.label} ({s.key === 'ALL' ? rentals.length : rentals.filter(r => r.status === s.key).length})
                    </button>
                  ))}
                  <button
                    onClick={() => setOnlyMine((v) => !v)}
                    aria-pressed={onlyMine}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer border ${onlyMine ? 'bg-stone-800 text-white border-stone-800' : 'bg-white text-stone-700 border-stone-300 hover:bg-stone-50'}`}
                  >
                    Tôi phụ trách ({rentals.filter((r) => r.assignedStaffId != null && r.assignedStaffId === currentUser?.id).length})
                  </button>
                </div>
              </div>

              {/* Bookings Table */}
              <div className="bg-white rounded-lg border border-stone-200 shadow-xs overflow-hidden">
                <DataTable
                  dataSource={rentals.filter(r => {
                    const matchStatus = bookingStatusFilter === 'ALL' || r.status === bookingStatusFilter;
                    const matchSearch = !bookingSearch.trim() ||
                      r.bookingCode.toLowerCase().includes(bookingSearch.toLowerCase()) ||
                      (r.customerName || '').toLowerCase().includes(bookingSearch.toLowerCase()) ||
                      (r.vehicleName || '').toLowerCase().includes(bookingSearch.toLowerCase());
                    const matchMine = !onlyMine || (r.assignedStaffId != null && r.assignedStaffId === currentUser?.id);
                    return matchStatus && matchSearch && matchMine;
                  })}
                  rowKey="id"
                  pagination={{ pageSize: 8 }}
                  columns={[
                    {
                      title: 'Mã đơn',
                      dataIndex: 'bookingCode',
                      key: 'bookingCode',
                      render: (text) => <span className="font-mono font-medium text-stone-900">{text}</span>,
                    },
                    {
                      title: 'Khách hàng',
                      dataIndex: 'customerName',
                      key: 'customerName',
                      render: (name, record) => (
                        <div>
                          <div className="font-medium text-stone-900 text-xs">{name || 'Khách hàng'} <CustomerRiskTag level={record.customerRiskLevel} note={record.customerRiskNote} /></div>
                          <div className="text-xs text-stone-500 font-mono">{record.customerPhone || '—'}</div>
                        </div>
                      ),
                    },
                    {
                      title: 'Xe thuê',
                      dataIndex: 'vehicleName',
                      key: 'vehicleName',
                      render: (v) => <span className="font-semibold text-stone-800 text-xs">{v}</span>,
                    },
                    {
                      title: 'Thời gian thuê',
                      key: 'dates',
                      render: (_, record) => (
                        <div className="text-xs">
                          <div>{dayjs(record.startDate).format('HH:mm DD/MM/YYYY')}</div>
                          <div className="text-xs text-stone-400">đến {dayjs(record.endDate).format('HH:mm DD/MM/YYYY')}</div>
                          <Tag color="default" className="text-xs mt-0.5">{record.rentalDays} ngày</Tag>
                        </div>
                      ),
                    },
                    {
                      title: 'Tài chính (Thuê & Cọc)',
                      key: 'finance',
                      render: (_, record) => (
                        <div className="text-xs">
                          <div>Thuê: <strong className="text-stone-900">{record.totalAmount?.toLocaleString('vi-VN')} đ</strong></div>
                          <div>Cọc: <strong className="text-amber-700">{record.depositAmount?.toLocaleString('vi-VN')} đ</strong></div>
                        </div>
                      ),
                    },
                    {
                      title: 'Trạng thái',
                      dataIndex: 'status',
                      key: 'status',
                      render: (status, record) => isAwaitingReturnCheck(record)
                        ? <span className="inline-flex items-center gap-2 text-[13px] text-stone-700 whitespace-nowrap"><span className="w-2 h-2 rounded-full bg-amber-500" />Chờ nghiệm thu</span>
                        : isReturnChecked(record)
                        ? <span className="inline-flex items-center gap-2 text-[13px] text-stone-700 whitespace-nowrap"><span className="w-2 h-2 rounded-full bg-emerald-500" />Đã nghiệm thu, chờ quyết toán</span>
                        : renderStatusBadge(status),
                    },
                    {
                      title: 'Thao tác',
                      key: 'actions',
                      render: (_, record) => (
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="small"
                            type="primary"
                            className="bg-brand-600 hover:bg-brand-700 text-xs font-medium"
                            onClick={() => {
                              setSelectedRental(record);
                              setReconcileRef('');
                              setBookingDetailModalOpen(true);
                            }}
                          >
                            Xử lý
                          </Button>
                          {isAwaitingReturnCheck(record) && (
                            <Button
                              size="small"
                              className="text-xs font-medium border-amber-500 text-amber-700 hover:!border-amber-600 hover:!text-amber-800"
                              onClick={() => openReturnCheck(record)}
                            >
                              Nghiệm thu
                            </Button>
                          )}
                          <Button
                            size="small"
                            icon={<FileText className="w-3.5 h-3.5" />}
                            onClick={() => {
                              setSelectedContractRental(record);
                              setContractModalOpen(true);
                            }}
                          >
                            Hợp đồng
                          </Button>
                        </div>
                      ),
                    },
                  ]}
                />
              </div>
            </div>
          )}

          {/* =====================================================================
              3. TAB: HANDOVERS (Giao nhận xe Check-in & Check-out từ D:\Do_An4)
              ===================================================================== */}
          {activeTab === 'handovers' && (
            <div className="space-y-6">
              <div className="bg-white p-6 rounded-lg border border-stone-200 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-medium text-stone-900">Biên bản giao nhận & Nghiệm Thu Xe</h2>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Ghi nhận số km Odometer, mức xăng thực tế, tình trạng xe và ảnh chụp 5 góc
                    </p>
                  </div>

                  <div className="flex items-center gap-2 p-1 bg-stone-100 rounded-lg">
                    <button
                      onClick={() => setHandoverTab('CHECK_IN')}
                      className={`px-4 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
                        handoverTab === 'CHECK_IN'
                          ? 'bg-brand-600 text-white shadow-xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      1. Check-in (Bàn giao xe)
                    </button>
                    <button
                      onClick={() => setHandoverTab('CHECK_OUT')}
                      className={`px-4 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
                        handoverTab === 'CHECK_OUT'
                          ? 'bg-brand-600 text-white shadow-xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      2. Check-out (Nghiệm thu trả xe)
                    </button>
                  </div>
                </div>

                {/* Form Body */}
                <div className="pt-4 border-t border-stone-100 grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1.5">
                        Chọn đơn thuê xe {handoverTab === 'CHECK_IN' ? 'cần bàn giao' : 'khách trả lại'}:
                      </label>
                      <Select
                        className="w-full"
                        placeholder="Gõ mã đơn, tên khách hoặc xe để tìm"
                        showSearch={{ optionFilterProp: 'label' }}
                        value={handoverBookingId}
                        onChange={(val) => setHandoverBookingId(val)}
                        // Giao xe: đơn đã cọc hoặc đang thuê; nghiệm thu: đơn đang thuê. Đơn đang mở luôn giữ trong danh sách
                        options={rentals
                          .filter((r) => r.id === handoverBookingId || (handoverTab === 'CHECK_IN' ? r.status === 'Deposited' || r.status === 'InProgress' : r.status === 'InProgress'))
                          .map((r) => ({
                            value: r.id,
                            label: `${r.bookingCode} - ${r.customerName} (${r.vehicleName})`,
                          }))}
                        notFoundContent={handoverTab === 'CHECK_IN' ? 'Không có đơn đã cọc chờ giao xe' : 'Không có xe đang cho thuê'}
                      />
                    </div>

                    {(() => {
                      const r = rentals.find((x) => x.id === handoverBookingId);
                      return r?.customerRiskLevel ? (
                        <div className={`rounded-lg border px-3 py-2.5 text-xs ${r.customerRiskLevel === 2 ? 'border-red-200 bg-red-50 text-red-900' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>
                          <strong>Khách cần lưu ý:</strong> {r.customerRiskNote}
                        </div>
                      ) : null;
                    })()}

                    {handoverTab === 'CHECK_IN' && !handoverLocked && handoverLicenseOwner && handoverLicenseOwner.drivingLicenseStatus !== 'Verified' && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
                        <span>
                          GPLX của {handoverLicenseOwner.fullName}: <strong>{licenceStatusLabel(handoverLicenseOwner.drivingLicenseStatus)}</strong>.{' '}
                          {handoverLicenseOwner.hasLicensePhoto ? 'Duyệt GPLX trước khi giao xe tự lái.' : 'Khách chưa tải ảnh GPLX, chưa giao xe tự lái được.'}
                        </span>
                        {handoverLicenseOwner.hasLicensePhoto && (
                          <Button size="small" type="primary" onClick={() => { setLicenseReview(handoverLicenseOwner); setLicenseRejectNote(''); }}>
                            Duyệt GPLX
                          </Button>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1.5 flex items-center gap-1">
                          <Gauge className="w-3.5 h-3.5 text-stone-600" /> Số km ODO hiện tại:
                        </label>
                        <Input
                          type="number"
                          value={handoverOdo ?? ''}
                          onChange={(e) => setHandoverOdo(e.target.value === '' ? null : Math.max(0, Number(e.target.value)))}
                          placeholder={handoverTab === 'CHECK_OUT' && handoverDelivery ? `Từ ${Number(handoverDelivery.odometerKm).toLocaleString('vi-VN')} km trở lên` : 'Nhập số km'}
                          min={handoverTab === 'CHECK_OUT' ? handoverDelivery?.odometerKm : 0}
                          status={!handoverLocked && handoverBookingId && (handoverOdo == null || (handoverTab === 'CHECK_OUT' && handoverKmDriven != null && handoverKmDriven < 0)) ? 'warning' : undefined}
                          disabled={handoverLocked}
                          suffix="km"
                          className="rounded-lg font-mono font-medium"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1.5 flex items-center gap-1">
                          <Fuel className="w-3.5 h-3.5 text-amber-600" /> Mức xăng hiện tại:
                        </label>
                        <Input
                          type="number"
                          value={handoverFuel ?? ''}
                          onChange={(e) => setHandoverFuel(e.target.value === '' ? null : Math.max(0, Math.min(100, Number(e.target.value))))}
                          placeholder="Nhập % xăng"
                          min={0}
                          max={100}
                          status={!handoverLocked && handoverBookingId && handoverFuel == null ? 'warning' : undefined}
                          disabled={handoverLocked}
                          suffix="%"
                          className="rounded-lg font-mono font-medium"
                        />
                      </div>
                    </div>
                    {handoverAutoSource && !handoverLocked && handoverTab === 'CHECK_IN' && (
                      <p className="-mt-2 text-xs text-slate-500">{handoverAutoSource}</p>
                    )}
                    {handoverTab === 'CHECK_OUT' && handoverDelivery && (
                      <div className="-mt-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-600 space-y-0.5">
                        <div>
                          Lúc giao ({new Date(handoverDelivery.handoverTime).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })} {new Date(handoverDelivery.handoverTime).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}):
                          ODO <span className="font-mono font-medium text-slate-800">{Number(handoverDelivery.odometerKm).toLocaleString('vi-VN')} km</span>, xăng <span className="font-mono font-medium text-slate-800">{handoverDelivery.fuelLevelPercent}%</span>
                        </div>
                        {handoverKmDriven != null && handoverKmDriven >= 0 && (
                          <div>
                            Khách đã chạy <span className="font-mono font-medium text-slate-800">{handoverKmDriven.toLocaleString('vi-VN')} km</span>
                            {handoverFuelDrop != null && (handoverFuelDrop > 0
                              ? <>, xăng giảm <span className="font-mono font-medium text-amber-700">{handoverFuelDrop}%</span> so với lúc giao</>
                              : <>, xăng không thấp hơn lúc giao</>)}
                            {handoverKmDriven === 0 && <span className="text-amber-700"> · ODO bằng lúc giao, kiểm tra lại số trên taplo</span>}
                          </div>
                        )}
                        {handoverKmDriven != null && handoverKmDriven < 0 && (
                          <div className="text-red-600">ODO lúc trả thấp hơn lúc giao, kiểm tra lại số trên taplo.</div>
                        )}
                        {!handoverLocked && handoverOdo == null && <div>Nhập số ODO và mức xăng đọc trên taplo lúc nhận lại xe.</div>}
                      </div>
                    )}

                    {handoverTab === 'CHECK_OUT' && !handoverLocked && (
                      <div className="rounded-lg border border-stone-200 p-3 space-y-3 text-xs">
                        <div className="flex items-center gap-1 font-medium text-stone-800">
                          <AlertTriangle className="w-3.5 h-3.5 text-red-600" /> Phụ phí trừ vào tiền cọc
                        </div>
                        {policy ? (
                          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-stone-600">
                            <dt>Vượt km {returnPreview ? `(${returnPreview.excessKm.toLocaleString('vi-VN')} km quá mức ${returnPreview.allowance.toLocaleString('vi-VN')} km)` : ''}</dt>
                            <dd className="font-mono text-right">{returnPreview ? `${returnPreview.excessFee.toLocaleString('vi-VN')} đ` : '—'}</dd>
                            <dt>Thiếu xăng {returnPreview && returnPreview.shortPct > 0 ? `(${returnPreview.shortPct}%)` : ''}</dt>
                            <dd className="font-mono text-right">{returnPreview ? `${returnPreview.fuel.toLocaleString('vi-VN')} đ` : '—'}</dd>
                            <dt>Trả muộn</dt>
                            <dd className="text-right">Tính theo giờ lưu phiếu</dd>
                          </dl>
                        ) : (
                          <p className={handoverBookingId ? 'text-amber-700' : 'text-stone-500'}>{handoverBookingId ? 'Không tải được bảng phụ phí; máy chủ vẫn tự tính khi lưu.' : 'Chọn đơn để xem mức phí theo hợp đồng của đơn đó.'}</p>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label htmlFor="cleaning-fee" className="block font-medium text-stone-700 mb-1">Vệ sinh xe</label>
                            <Select
                              id="cleaning-fee"
                              className="w-full"
                              value={cleaningFee}
                              onChange={setCleaningFee}
                              options={[
                                { value: 0, label: 'Không thu (xe sạch)' },
                                ...(policy ? [
                                  { value: policy.cleaningFeeMin, label: `Bẩn nhẹ: ${policy.cleaningFeeMin.toLocaleString('vi-VN')} đ` },
                                  { value: policy.cleaningFeeMax, label: `Bẩn nhiều: ${policy.cleaningFeeMax.toLocaleString('vi-VN')} đ` },
                                ] : []),
                              ]}
                            />
                          </div>
                          <Checkbox className="self-end" checked={deodorize} onChange={(e) => setDeodorize(e.target.checked)}>
                            Khử mùi (thuốc lá, thực phẩm){policy ? ` +${policy.deodorizeFee.toLocaleString('vi-VN')} đ` : ''}
                          </Checkbox>
                        </div>
                        {(cleaningFee > 0 || deodorize) && <p className="text-stone-500">Ghi rõ chỗ bẩn hoặc mùi trong phần tình trạng xe bên dưới.</p>}
                        <div className="space-y-2">
                          <div className="font-medium text-stone-700">Hư hỏng do khách (mỗi chỗ một dòng, kèm ảnh)</div>
                          {damageItems.map((d, i) => (
                            <div key={i} className="grid grid-cols-[1fr_120px_auto_auto] gap-2 items-center">
                              <Input aria-label={`Mô tả hư hỏng ${i + 1}`} placeholder="Ví dụ: xước cản sau bên phải 10 cm" maxLength={500} value={d.description}
                                onChange={(e) => setDamageItems((items) => items.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
                              <Input aria-label={`Chi phí sửa ${i + 1}`} type="number" min={0} suffix="đ" value={d.cost ?? ''}
                                onChange={(e) => setDamageItems((items) => items.map((x, j) => (j === i ? { ...x, cost: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) } : x)))} />
                              <label className="cursor-pointer inline-flex items-center border border-stone-300 rounded px-2 h-8 whitespace-nowrap focus-within:outline focus-within:outline-2">
                                {d.photoPath ? 'Đã có ảnh' : 'Ảnh chỗ hỏng'}
                                <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; uploadDamagePhoto(i, f); }} />
                              </label>
                              <Button size="small" type="text" aria-label={`Bỏ hư hỏng ${i + 1}`} onClick={() => setDamageItems((items) => items.filter((_, j) => j !== i))}>Bỏ</Button>
                              {(d.cost ?? 0) >= DAMAGE_QUOTE_FROM && (
                                <Input className="col-span-4" aria-label={`Số báo giá hư hỏng ${i + 1}`} maxLength={100} value={d.quoteRef ?? ''}
                                  placeholder={`Từ ${DAMAGE_QUOTE_FROM.toLocaleString('vi-VN')} đ: số báo giá gara hoặc phiếu giám định`}
                                  onChange={(e) => setDamageItems((items) => items.map((x, j) => (j === i ? { ...x, quoteRef: e.target.value } : x)))} />
                              )}
                            </div>
                          ))}
                          {damageItems.length < 10 && (
                            <Button size="small" onClick={() => setDamageItems((items) => [...items, { description: '', cost: null, photoPath: '' }])}>Thêm hư hỏng</Button>
                          )}
                          {policy?.damageStaffLimit != null && portalRole !== 'ADMIN' && (returnPreview?.damage ?? 0) > policy.damageStaffLimit && (
                            <p className="text-amber-700">Tổng bồi thường vượt {policy.damageStaffLimit.toLocaleString('vi-VN')} đ: cần quản trị viên lập phiếu này.</p>
                          )}
                        </div>
                        {returnPreview && (
                          <div className="flex justify-between border-t border-stone-200 pt-2 font-medium text-stone-900">
                            <span>Dự tính (chưa gồm trả muộn)</span>
                            <span className="font-mono">{returnPreview.total.toLocaleString('vi-VN')} đ</span>
                          </div>
                        )}
                      </div>
                    )}
                    {handoverTab === 'CHECK_OUT' && handoverLocked && handoverTarget && (
                      <p className="text-xs text-stone-600">Tổng phụ phí trên phiếu đã gửi: <span className="font-mono font-medium">{(handoverTarget.totalPenaltyAmount ?? 0).toLocaleString('vi-VN')} đ</span></p>
                    )}

                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1.5">
                        Ghi chú hiện trạng thân vỏ, nội thất:
                      </label>
                      <Input.TextArea
                        rows={3}
                        value={handoverConditionNote}
                        onChange={(e) => setHandoverConditionNote(e.target.value)}
                        disabled={handoverLocked}
                        maxLength={handoverTab === 'CHECK_OUT' ? 600 : 900}
                        placeholder={handoverTab === 'CHECK_OUT' ? 'Ghi những gì thấy lúc nhận lại: vết mới, độ sạch, mùi, phụ kiện còn đủ' : 'Ghi những gì thấy lúc giao: vết xước cũ, độ sạch, đèn báo trên taplo'}
                        className="rounded-lg text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1.5">
                        Phụ kiện & giấy tờ bàn giao kèm theo:
                      </label>
                      <Input
                        value={handoverAccessories}
                        maxLength={500}
                        placeholder="Ví dụ: bản sao đăng ký xe, giấy bảo hiểm, lốp dự phòng, bộ kích"
                        onChange={(e) => setHandoverAccessories(e.target.value)}
                        disabled={handoverLocked || handoverTab === 'CHECK_OUT'}
                        className="rounded-lg text-xs"
                      />
                    </div>

                    {sentHandover && (
                      <div className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-2.5 text-xs text-stone-700 space-y-2">
                        <p>
                          <strong>{handoverTab === 'CHECK_IN' ? 'Biên bản giao xe' : 'Phiếu nghiệm thu'} đã gửi khách</strong>
                          {sentHandover.handoverTime ? ` lúc ${dayjs(sentHandover.handoverTime).format('HH:mm DD/MM/YYYY')}` : ''}, nên đã khoá. Số liệu dưới đây là của bản đã gửi.
                        </p>
                        {handoverCorrecting ? (
                          <>
                            <label className="block font-medium text-stone-800">Lý do điều chỉnh (bắt buộc, lưu vào nhật ký đơn cùng số liệu cũ):</label>
                            <Input.TextArea
                              rows={2}
                              value={handoverCorrectionReason}
                              onChange={(e) => setHandoverCorrectionReason(e.target.value)}
                              placeholder="Ví dụ: nhập nhầm số km, đúng là 26.050 km"
                              className="rounded-lg text-xs"
                            />
                            <div className="flex gap-2">
                              <Button
                                type="primary"
                                size="small"
                                disabled={handoverCorrectionReason.trim().length < 5}
                                onClick={() => (handoverTab === 'CHECK_IN' ? handleCheckInSubmit(false) : handleCheckOutSubmit(false))}
                              >
                                Lưu điều chỉnh
                              </Button>
                              <Button size="small" onClick={() => { setHandoverCorrecting(false); setHandoverCorrectionReason(''); syncedHandover.current = ''; }}>
                                Huỷ
                              </Button>
                            </div>
                          </>
                        ) : portalRole === 'ADMIN' ? (
                          <Button size="small" onClick={() => setHandoverCorrecting(true)}>Điều chỉnh biên bản</Button>
                        ) : (
                          <p className="text-stone-500">Cần sửa thì nhờ Admin điều chỉnh.</p>
                        )}
                      </div>
                    )}

                    {handoverCorrecting ? null : handoverTab === 'CHECK_IN' ? (
                      <div className="space-y-2">
                        {!sentHandover && (
                        <Button
                          type="primary"
                          size="large"
                          className="w-full bg-brand-600 hover:bg-brand-700 font-medium rounded-lg h-11"
                          onClick={confirmHandoverSend}
                        >
                          Cung cấp hồ sơ bàn giao xe (Chờ khách xem & xác nhận nhận xe)
                        </Button>
                        )}
                        <Button
                          type="default"
                          size="middle"
                          className="w-full border-stone-300 text-stone-700 font-medium rounded-lg h-9 hover:border-brand-600 hover:text-brand-700"
                          onClick={() => openOnSite('activate')}
                        >
                          {sentHandover ? 'Khách nhận xe tại bãi theo biên bản đã gửi' : 'Giao xe trực tiếp tại bãi (Kích hoạt Đang thuê ngay)'}
                        </Button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {!sentHandover && (
                        <Button
                          type="primary"
                          size="large"
                          className="w-full bg-amber-600 hover:bg-amber-700 font-medium rounded-lg h-11 text-white"
                          onClick={confirmHandoverSend}
                        >
                          Lập Phiếu Phạt / Nghiệm Thu & Gửi khách hàng quyết toán
                        </Button>
                        )}
                        <Button
                          type="default"
                          size="middle"
                          className="w-full border-stone-300 text-stone-700 font-medium rounded-lg h-9 hover:border-amber-600 hover:text-amber-700"
                          onClick={() => openOnSite('finalize')}
                        >
                          {sentHandover ? 'Hoàn tất đơn theo phiếu nghiệm thu đã gửi' : 'Nghiệm Thu Xe & Hoàn tất đơn thuê ngay (Completed)'}
                        </Button>
                      </div>
                    )}
                  </div>

                  {/* 5 Photos Slot Inspection from Device / CSDL */}
                  <div className={`space-y-3 ${handoverLocked ? 'pointer-events-none opacity-60' : ''}`} aria-disabled={handoverLocked}>
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-medium text-stone-700">
                        Ảnh 5 góc ngoại quan & taplo (theo ảnh mẫu, hoặc tải ảnh từ máy):
                      </label>
                      {handoverPhotosMissing() > 0 && (
                        <Button
                          size="small"
                          loading={!!uploadingPhotoSlot}
                          onClick={() => applyHandoverSamples(([['front', handoverFrontImage], ['rear', handoverRearImage], ['left', handoverLeftImage], ['right', handoverRightImage], ['dashboard', handoverDashboardImage]] as const).filter(([, path]) => !path).map(([slot]) => slot))}
                        >
                          Dùng ảnh mẫu cho ô trống
                        </Button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {[
                        { key: 'front' as const, title: '1. Đầu xe', desc: 'Biển số & Cản trước', val: handoverFrontImage, setVal: setHandoverFrontImage },
                        { key: 'rear' as const, title: '2. Đuôi xe', desc: 'Biển số & Cốp sau', val: handoverRearImage, setVal: setHandoverRearImage },
                        { key: 'left' as const, title: '3. Sườn trái', desc: 'Cửa & Vành trái', val: handoverLeftImage, setVal: setHandoverLeftImage },
                        { key: 'right' as const, title: '4. Sườn phải', desc: 'Cửa & Vành phải', val: handoverRightImage, setVal: setHandoverRightImage },
                        { key: 'dashboard' as const, title: '5. Taplo ODO', desc: 'Số km & Kim xăng', val: handoverDashboardImage, setVal: setHandoverDashboardImage },
                      ].map((slot) => (
                        <div key={slot.key} className="relative">
                          <input
                            type="file"
                            accept="image/*"
                            id={`handover-file-${slot.key}`}
                            className="hidden"
                            onChange={(e) => handleUploadHandoverPhoto(slot.key, e)}
                          />
                          {slot.val ? (
                            <div className="relative rounded-lg border border-brand-400 bg-stone-900 overflow-hidden group shadow-xs">
                              <HandoverPhoto
                                rentalId={handoverBookingId ?? 0}
                                path={slot.val}
                                alt={slot.title}
                                className="w-full h-28 object-cover opacity-90 group-hover:opacity-100 transition"
                              />
                              <div className="absolute inset-0 from-black/70 via-transparent to-transparent flex flex-col justify-between p-2">
                                <div className="flex justify-between items-start">
                                  <span className="text-xs font-medium text-white bg-brand-600/90 px-1.5 py-0.5 rounded">
                                    Ảnh đã lưu
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => slot.setVal('')}
                                    className="w-5 h-5 rounded-full bg-black/60 text-white hover:bg-red-600 flex items-center justify-center transition cursor-pointer"
                                    title="Xóa ảnh này"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                                <div>
                                  <div className="text-xs font-medium text-white leading-tight">{slot.title}</div>
                                  <label
                                    htmlFor={`handover-file-${slot.key}`}
                                    className="text-xs text-brand-300 hover:underline cursor-pointer block mt-0.5"
                                  >
                                    Đổi ảnh khác
                                  </label>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div className="relative rounded-lg border-2 border-dashed border-stone-300 bg-stone-50 overflow-hidden hover:border-brand-600 transition">
                              <button type="button" className="relative block w-full cursor-zoom-in" aria-label={`Xem ảnh mẫu ${slot.title}`} onClick={() => { setSampleSlot(slot.key); setSampleUrl(carSample(slot.key) ?? null); }}>
                                <img src={carSample(slot.key) ? photoUrl(carSample(slot.key)!) : HANDOVER_SAMPLES[slot.key].image} alt="" className="w-full h-24 object-cover opacity-70" />
                                <span className="absolute top-1.5 left-1.5 text-xs font-medium text-white bg-black/60 px-1.5 py-0.5 rounded">Xem mẫu</span>
                              </button>
                              <label htmlFor={`handover-file-${slot.key}`} className="block p-2 text-center cursor-pointer hover:bg-brand-50">
                                <div className="font-medium text-stone-900 text-xs">{slot.title}</div>
                                <div className="text-xs text-stone-500 mt-0.5">{slot.desc}</div>
                                <span className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-brand-700 bg-brand-100 px-2 py-0.5 rounded-md">
                                  <UploadCloud className="w-3.5 h-3.5" />
                                  {uploadingPhotoSlot === slot.key ? 'Đang tải ảnh' : 'Tải ảnh từ máy'}
                                </span>
                              </label>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                    <Modal
                      open={sampleSlot !== null}
                      title={sampleSlot ? `Ảnh mẫu ${PHOTO_ANGLES.find((x) => x.value === sampleSlot)?.label.toLowerCase()}` : 'Ảnh mẫu'}
                      onCancel={() => setSampleSlot(null)}
                      footer={[
                        <Button key="close" onClick={() => setSampleSlot(null)}>Đóng</Button>,
                        <Button key="use" type="primary" onClick={() => { const slot = sampleSlot; setSampleSlot(null); if (slot) applyHandoverSamples([slot], sampleUrl ?? undefined); }}>Dùng ảnh mẫu này</Button>,
                      ]}
                    >
                      {sampleSlot && (
                        <div className="space-y-3">
                          <img src={sampleUrl ? photoUrl(sampleUrl) : HANDOVER_SAMPLES[sampleSlot].image} alt="Ảnh mẫu" className="w-full aspect-[4/3] object-contain bg-stone-100 rounded-lg" />
                          <p className="text-sm text-stone-700">{HANDOVER_SAMPLES[sampleSlot].tip}</p>
                          {carPhotos.length > 0 && (
                            <div>
                              <p className="text-xs text-stone-500 mb-1.5">Ảnh trong hồ sơ xe {handoverCar?.licensePlate}. Bấm để chọn ảnh khác.</p>
                              <div className="grid grid-cols-4 gap-2">
                                {carPhotos.map((p, i) => (
                                  <button key={p.url} type="button" aria-label={`Chọn ảnh ${i + 1}`} aria-pressed={p.url === sampleUrl} onClick={() => setSampleUrl(p.url)}
                                    className={`rounded-md overflow-hidden border-2 cursor-pointer ${p.url === sampleUrl ? 'border-brand-600' : 'border-transparent hover:border-stone-300'}`}>
                                    <img src={photoUrl(p.url)} alt="" className="w-full h-16 object-cover" />
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </Modal>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* =====================================================================
              4. TAB: CALENDAR (Lịch xe 20 xe trực quan từ D:\Do_An4)
              ===================================================================== */}
          {activeTab === 'shift-handover' && <ShiftHandoverPanel meId={currentUser?.id} isAdmin={portalRole === 'ADMIN'} onChanged={fetchData} />}

          {activeTab === 'calendar' && (
            <div className="space-y-6">
              <div className="bg-white p-6 rounded-lg border border-stone-200 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-medium text-stone-900">Lịch vận hành đội xe ({vehicles.length} xe)</h2>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Chọn ô có đơn để xem chi tiết. Trên điện thoại, vuốt ngang để xem các ngày sau
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1 bg-stone-100 p-1 rounded-lg mr-2">
                      <button
                        onClick={() => setCalendarDaysCount(7)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                          calendarDaysCount === 7 ? 'bg-white shadow-xs text-stone-900' : 'text-stone-500'
                        }`}
                      >
                        7 ngày
                      </button>
                      <button
                        onClick={() => setCalendarDaysCount(14)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                          calendarDaysCount === 14 ? 'bg-white shadow-xs text-stone-900' : 'text-stone-500'
                        }`}
                      >
                        14 ngày
                      </button>
                    </div>

                    <button
                      onClick={() => setCalendarStartDate(calendarStartDate.subtract(calendarDaysCount, 'day'))}
                      className="p-2 rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-50 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setCalendarStartDate(dayjs().startOf('day'))}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium border border-stone-200 hover:bg-stone-50 cursor-pointer"
                    >
                      Hôm nay
                    </button>
                    <button
                      onClick={() => setCalendarStartDate(calendarStartDate.add(calendarDaysCount, 'day'))}
                      className="p-2 rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-50 cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Calendar Gantt / Grid */}
                <div className="overflow-x-auto border border-stone-200 rounded-lg">
                  <table className="w-full table-fixed text-xs text-left border-separate border-spacing-0" style={{ minWidth: `${9 + calendarDaysCount * 7}rem` }}>
                    <thead>
                      <tr className="bg-stone-50 border-b border-stone-200">
                        <th className="sticky left-0 z-10 bg-stone-50 p-3 w-36 md:w-48 font-medium text-stone-700 text-xs border-r border-stone-200">
                          Xe tại Mỹ Hào
                        </th>
                        {Array.from({ length: calendarDaysCount }).map((_, i) => {
                          const day = calendarStartDate.add(i, 'day');
                          const isToday = day.isSame(dayjs(), 'day');
                          return (
                            <th
                              key={i}
                              className={`p-2.5 text-center font-medium border-r border-stone-200 ${
                                isToday ? 'bg-brand-50 text-brand-800' : 'text-stone-600'
                              }`}
                            >
                              <div className="text-xs">{['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][day.day()]}</div>
                              <div className="text-sm font-medium">{day.format('DD/MM')}</div>
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {vehicles.map((v) => {
                        const tl = timeline.find((t) => t.id === v.id);
                        // Xe đã nhận lại, chỉ chờ khách quyết toán, thì không còn là quá hạn
                        const isLate = (r: Rental) => r.status === 'InProgress' && dayjs(r.endDate).isBefore(dayjs()) && !r.handovers?.some((h) => h.type === 'Return');
                        return (
                        <tr key={v.id} className="hover:bg-stone-50/50">
                          <td className="sticky left-0 z-10 p-3 font-semibold border-r border-b border-stone-200 bg-white">
                            <div className="font-medium text-stone-900">{v.make} {v.model}</div>
                            <span className="cr-plate mt-1">{v.licensePlate}</span>
                          </td>
                          {Array.from({ length: calendarDaysCount }).map((_, i) => {
                            const day = calendarStartDate.add(i, 'day');
                            // Check if rented on this day
                            const activeRental = rentals.find(r =>
                              r.vehicleId === v.id &&
                              dayjs(r.startDate).isBefore(day.endOf('day')) &&
                              (dayjs(r.endDate).isAfter(day.startOf('day')) || (isLate(r) && !day.isAfter(dayjs(), 'day'))) &&
                              ['PendingConfirmation', 'Confirmed', 'Deposited', 'InProgress', 'Completed'].includes(r.status)
                            );
                            const block = tl?.maintenanceBlocks?.find((b) => dayjs(b.startTime).isBefore(day.endOf('day')) && dayjs(b.endTime).isAfter(day.startOf('day')));
                            const overdue = !!activeRental && isLate(activeRental);

                            return (
                              <td key={i} className="p-1 border-r border-b border-stone-200 text-center">
                                {activeRental ? (
                                  <button
                                    type="button"
                                    onClick={() => { setSelectedRental(activeRental); setReconcileRef(''); setBookingDetailModalOpen(true); }}
                                    title={`${activeRental.bookingCode} · ${activeRental.customerName ?? ''} · ${dayjs(activeRental.startDate).format('DD/MM HH:mm')} – ${dayjs(activeRental.endDate).format('DD/MM HH:mm')}`}
                                    className={`w-full min-h-8 max-md:min-h-11 cursor-pointer rounded-lg p-1.5 text-xs font-medium shadow-xs truncate ${overdue ? 'bg-red-700 text-white' : activeRental.status === 'PendingConfirmation' ? 'bg-white text-stone-600 border border-dashed border-stone-400' : 'bg-stone-600 text-white'}`}
                                  >
                                    {overdue ? 'Quá hạn · ' : activeRental.status === 'PendingConfirmation' ? 'Chờ duyệt · ' : 'Đơn '}{activeRental.bookingCode.split('-').pop()}
                                  </button>
                                ) : block ? (
                                  <div title={block.reason} className="rounded-lg p-1.5 text-xs font-medium bg-amber-100 text-amber-900 border border-amber-200 truncate">
                                    Bảo dưỡng
                                  </div>
                                ) : !day.isBefore(dayjs(), 'day') && rentals.some((r) => r.vehicleId === v.id && isLate(r) && dayjs(r.endDate).add(24, 'hour').isBefore(dayjs())) ? (
                                  <div title="Xe quá hạn trên 24 giờ, không nhận lịch mới đến khi xe về" className="rounded-lg p-1.5 text-xs font-medium bg-red-50 text-red-800 border border-red-200 truncate">
                                    Chưa về
                                  </div>
                                ) : (
                                  <div className="w-full h-8 rounded-lg bg-brand-50/50 border border-brand-100/50 flex items-center justify-center text-xs text-brand-600 font-medium">
                                    Rảnh
                                  </div>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* =====================================================================
              5. TAB: CARS (Quản lý 20 xe tại cơ sở Mỹ Hào)
              ===================================================================== */}
          {activeTab === 'cars' && (
            <div className="space-y-6">
              <div className="bg-white p-6 rounded-lg border border-stone-200 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-medium text-stone-900">Đội xe cơ sở Mỹ Hào ({fleet.total} xe)</h2>
                    <p className="text-xs text-stone-500 mt-0.5">
                      {fleet.company} xe của cơ sở · {fleet.partner} xe ký gửi
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <Input
                      placeholder="Tìm theo tên xe, biển số..."
                      prefix={<Search className="w-4 h-4 text-stone-400" />}
                      value={carSearch}
                      onChange={(e) => setCarSearch(e.target.value)}
                      className="w-56 rounded-lg"
                    />
                    {portalRole === 'ADMIN' && (
                      <Button
                        type="primary"
                        className="bg-brand-600 hover:bg-brand-700 font-medium rounded-lg"
                        icon={<Plus className="w-4 h-4" />}
                        onClick={() => openCarForm(null)}
                      >
                        Thêm xe
                      </Button>
                    )}
                  </div>
                </div>

                {/* Filter Pills */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-stone-100 text-xs">
                  <span className="font-medium text-stone-400 mr-2 text-xs">Loại sở hữu:</span>
                  {[
                    { key: 'ALL', label: `Tất cả ${fleet.total} xe` },
                    { key: 'Company', label: `Xe của cơ sở (${fleet.company})` },
                    { key: 'Partner', label: `Xe ký gửi (${fleet.partner})` },
                  ].map((f) => (
                    <button
                      key={f.key}
                      onClick={() => setCarOwnershipFilter(f.key)}
                      className={`px-3 py-1.5 rounded-lg font-medium transition cursor-pointer ${
                        carOwnershipFilter === f.key
                          ? 'bg-brand-600 text-white shadow-xs'
                          : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Cars Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {vehicles
                  .filter((c) => {
                    const matchOwnership = carOwnershipFilter === 'ALL' || c.ownershipType === carOwnershipFilter;
                    const matchSearch = !carSearch.trim() ||
                      c.model.toLowerCase().includes(carSearch.toLowerCase()) ||
                      c.make.toLowerCase().includes(carSearch.toLowerCase()) ||
                      c.licensePlate.toLowerCase().includes(carSearch.toLowerCase());
                    return matchOwnership && matchSearch;
                  })
                  .map((car) => (
                    <div
                      key={car.id}
                      className="bg-white rounded-lg border border-stone-200 shadow-xs overflow-hidden flex flex-col justify-between transition"
                    >
                      <div>
                        {/* Thumbnail */}
                        <div className="relative h-44 bg-stone-100 overflow-hidden">
                          <img
                            src={photoUrl(car.thumbnailUrl) || 'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?w=600'}
                            alt={car.model}
                            className="w-full h-full object-cover"
                          />
                          <span
                            className={`absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-xs font-medium   ${
                              car.ownershipType === 'Company'
                                ? 'bg-brand-600 text-white'
                                : 'bg-stone-600 text-white'
                            }`}
                          >
                            {car.ownershipType === 'Company' ? 'Doanh nghiệp' : 'Ký gửi'}
                          </span>
                          <span className="absolute top-2.5 right-2.5 cr-plate">
                            {car.licensePlate}
                          </span>
                        </div>

                        {/* Info */}
                        <div className="p-4 space-y-2">
                          <h4 className="font-medium text-stone-900 text-sm">{car.make} {car.model}</h4>
                          <div className="flex items-center gap-2 text-xs text-stone-500">
                            <span>{car.seats} chỗ</span>
                            <span>•</span>
                            <span>{car.transmission}</span>
                            <span>•</span>
                            <span>{car.fuelType}</span>
                          </div>

                          <div className="flex items-center justify-between text-xs">
                            <span className="text-stone-500">{car.currentOdometerKm?.toLocaleString('vi-VN')} km</span>
                            <Tag className="m-0" color={car.physicalStatus === 'Available' ? 'green' : car.physicalStatus === 'Rented' ? 'blue' : car.physicalStatus === 'Decommissioned' ? 'default' : 'orange'}>
                              {physicalStatusLabel(car.physicalStatus)}
                            </Tag>
                          </div>

                          <div className="pt-2 border-t border-stone-100 flex items-center justify-between text-xs">
                            <span className="text-stone-500">Giá thuê:</span>
                            <strong className="text-brand-600 text-sm font-medium">{car.dailyRate?.toLocaleString('vi-VN')} đ/ngày</strong>
                          </div>
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-stone-500">Tiền cọc:</span>
                            <span className="text-stone-700 font-medium">{car.requiredDeposit?.toLocaleString('vi-VN')} đ</span>
                          </div>
                        </div>
                      </div>

                      {/* Card Action */}
                      <div className="p-4 pt-0">
                        <Button
                          size="small"
                          className="w-full font-medium text-xs"
                          onClick={() => openCarForm(car)}
                        >
                          Sửa ảnh và thông tin
                        </Button>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* =====================================================================
              6. TAB: CONTRACTS (Hợp đồng thuê điện tử)
              ===================================================================== */}
          {activeTab === 'contracts' && (
            <div className="space-y-6">
              <div className="bg-white p-6 rounded-lg border border-stone-200 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-medium text-stone-900">Danh sách hợp đồng thuê xe điện tử</h2>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Hợp đồng pháp lý chuẩn hoá theo Bộ luật Dân sự, quy ước nửa mở [Start, End), lưu an toàn ngoài wwwroot
                    </p>
                  </div>
                </div>

                <DataTable
                  dataSource={rentals.filter((r) => rentalContracts.some((c) => c.rentalId === r.id) || r.status === 'Confirmed')}
                  rowKey="id"
                  pagination={{ pageSize: 8 }}
                  columns={[
                    {
                      title: 'Mã hợp đồng',
                      key: 'code',
                      render: (_, record) => {
                        const c = rentalContracts.find((x) => x.rentalId === record.id);
                        return <span className="font-mono font-medium text-stone-900">{c?.contractCode ?? 'Chưa lập'}</span>;
                      },
                    },
                    {
                      title: 'Tình trạng hợp đồng',
                      key: 'cstatus',
                      render: (_, record) => {
                        const c = rentalContracts.find((x) => x.rentalId === record.id);
                        if (!c) return <Tag>Chờ khách ký</Tag>;
                        const label = c.status === 'Completed' ? 'Đã thanh lý' : c.status === 'Terminated' ? 'Đã huỷ' : c.status === 'Active' ? 'Đang hiệu lực' : 'Dự thảo';
                        return (
                          <div className="flex items-center gap-1.5">
                            <Tag color={c.status === 'Active' ? 'green' : 'default'}>{label}</Tag>
                            {c.hasSnapshot ? (
                              <Button size="small" type="link" className="px-0 text-xs" onClick={async () => {
                                try { const v = await rentalsApi.verifyContract(c.id); if (v.intact) message.success(v.message); else message.error(v.message); }
                                catch (err: any) { message.error(err.response?.data?.message || 'Không kiểm tra được.'); }
                              }}>Kiểm tra SHA-256</Button>
                            ) : (
                              <span className="text-[11px] text-stone-400">Ký trước khi lưu bằng chứng</span>
                            )}
                          </div>
                        );
                      },
                    },
                    {
                      title: 'Khách hàng (Bên B)',
                      dataIndex: 'customerName',
                      key: 'customer',
                      render: (name) => <span className="font-medium text-stone-800 text-xs">{name || 'Khách hàng cá nhân'}</span>,
                    },
                    {
                      title: 'Phương tiện thuê',
                      dataIndex: 'vehicleName',
                      key: 'vehicle',
                      render: (v) => <span className="text-xs font-semibold">{v}</span>,
                    },
                    {
                      title: 'Thời hạn thuê',
                      key: 'term',
                      render: (_, record) => (
                        <span className="text-xs text-stone-600">
                          {dayjs(record.startDate).format('DD/MM/YYYY')} – {dayjs(record.endDate).format('DD/MM/YYYY')} ({record.rentalDays} ngày)
                        </span>
                      ),
                    },
                    {
                      title: 'Giá trị hợp đồng',
                      dataIndex: 'totalAmount',
                      key: 'amount',
                      render: (amt) => <strong className="text-brand-600 text-xs">{amt?.toLocaleString('vi-VN')} đ</strong>,
                    },
                    {
                      title: 'Thao tác hợp đồng',
                      key: 'actions',
                      render: (_, record) => {
                        const isSigned = isRentalContractSigned(record);
                        return (
                          <div className="flex items-center gap-2">
                            <Button
                              type={isSigned ? "primary" : "default"}
                              size="small"
                              icon={<FileText className="w-3.5 h-3.5" />}
                              onClick={() => {
                                setSelectedContractRental(record);
                                setContractModalOpen(true);
                              }}
                              className={isSigned ? "bg-brand-600 hover:bg-brand-700 font-medium text-xs" : "text-xs font-semibold"}
                            >
                              {isSigned ? 'Hợp đồng (Đã ký điện tử)' : 'Xem HĐ (Chờ khách ký)'}
                            </Button>

                            {/* Khi bên thuê xác nhận thì bên nhân viên mới xuất hiện hợp đồng để in ra */}
                            {isSigned ? (
                              <Button
                                size="small"
                                type="primary"
                                icon={<Printer className="w-3.5 h-3.5" />}
                                onClick={() => handlePrintContract(record)}
                                className="bg-stone-600 hover:bg-stone-700 text-white font-medium text-xs"
                              >
                                In Hợp đồng A4
                              </Button>
                            ) : (
                              <span className="text-xs px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-medium inline-flex items-center gap-1">
                                <AlertCircle className="w-3 h-3 text-amber-500" />
                                Chờ khách ký số để in
                              </span>
                            )}
                          </div>
                        );
                      },
                    },
                  ]}
                />
              </div>
            </div>
          )}

          {/* =====================================================================
              7. TAB: PAYMENTS (Thanh toán & Quản lý Cọc từ D:\Do_An4)
              ===================================================================== */}
          {activeTab === 'payments' && portalRole === 'ADMIN' && <LedgerTab users={users} vehicles={vehicles} refreshKey={rentals} />}

          {/* =====================================================================
              8. TAB: MAINTENANCE (Bảo trì bảo dưỡng xe)
              ===================================================================== */}
          {activeTab === 'documents' && <VehicleDocumentsTab vehicles={vehicles} documents={vehicleDocs ?? []} isAdmin={portalRole === 'ADMIN'} onChanged={fetchVehicleDocs} />}

          {activeTab === 'maintenance' && <MaintenanceTab vehicles={vehicles} onChanged={fetchData} />}

          {/* =====================================================================
              9. TAB: CUSTOMERS (Quản lý Khách hàng)
              ===================================================================== */}
          {activeTab === 'customers' && (
            <CustomersTab users={users} isAdmin={portalRole === 'ADMIN'} onChanged={fetchData}
              onReviewLicense={(u) => { setLicenseReview(u); setLicenseRejectNote(''); }} />
          )}

          <Modal
            open={!!licenseReview}
            onCancel={() => setLicenseReview(null)}
            title={licenseReview ? `Duyệt GPLX: ${licenseReview.fullName}` : ''}
            footer={null}
            destroyOnHidden
            width={640}
          >
            {licenseReview && (
              <div className="space-y-4">
                <LicensePhoto userId={licenseReview.id} />
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  <div className="text-stone-500">Họ tên tài khoản</div>
                  <div className="font-medium text-stone-900">{licenseReview.fullName}</div>
                  <div className="text-stone-500">Họ tên trên GPLX (khách khai)</div>
                  <div className={`font-medium ${licenseReview.drivingLicenseName && licenseReview.drivingLicenseName.trim().toLowerCase() !== licenseReview.fullName.trim().toLowerCase() ? 'text-amber-700' : 'text-stone-900'}`}>
                    {licenseReview.drivingLicenseName || 'Chưa khai'}
                  </div>
                  <div className="text-stone-500">Số GPLX (khách khai)</div>
                  <div className="font-mono text-stone-900">{licenseReview.drivingLicenseNumber || 'Chưa khai'}</div>
                  <div className="text-stone-500">Hạng</div>
                  <div className="text-stone-900">{licenseReview.drivingLicenseClass || 'Chưa khai'}</div>
                  <div className="text-stone-500">Có giá trị đến</div>
                  <div className={licenseReview.drivingLicenseExpiry && dayjs(licenseReview.drivingLicenseExpiry).isBefore(dayjs(), 'day') ? 'text-rose-700 font-medium' : 'text-stone-900'}>{licenseReview.drivingLicenseExpiry ? dayjs(licenseReview.drivingLicenseExpiry).format('DD/MM/YYYY') : 'Chưa khai'}</div>
                  <div className="text-stone-500">Trạng thái hiện tại</div>
                  <div>{licenceStatusLabel(licenseReview.drivingLicenseStatus)}</div>
                </div>
                <p className="text-xs text-stone-500">
                  Đối chiếu ảnh: họ tên, số GPLX và ngày sinh khớp với thông tin khách khai; hạng bằng B (hoặc B1/B2 cũ) trở lên; GPLX còn hạn. Duyệt xong khách mới ký được hợp đồng và nhận xe tự lái.
                </p>
                <Input.TextArea
                  rows={2}
                  value={licenseRejectNote}
                  onChange={(e) => setLicenseRejectNote(e.target.value)}
                  placeholder="Lý do từ chối (khi từ chối): ví dụ ảnh mờ, họ tên không khớp, GPLX hết hạn"
                />
                <div className="flex justify-end gap-2">
                  <Button danger loading={licenseReviewing} onClick={() => submitLicenseReview(false)}>Từ chối</Button>
                  <Button type="primary" loading={licenseReviewing} disabled={!licenseReview.drivingLicenseNumber || !licenseReview.drivingLicenseClass || !licenseReview.drivingLicenseExpiry} onClick={() => submitLicenseReview(true)}>
                    Duyệt GPLX
                  </Button>
                </div>
              </div>
            )}
          </Modal>

          {/* =====================================================================
              QUẢN LÝ ĐỐI TÁC HỢP TÁC (8 PHÂN HỆ CHỐNG TRANH CHẤP)
              ===================================================================== */}
          {activeTab.startsWith('pg-') && !(portalRole === 'STAFF' && STAFF_HIDDEN.has(activeTab)) && (
            <PartnerGovernanceCenter
              activeSection={activeTab as PartnerSubSection}
              onChangeSection={(sec) => setActiveTab(portalRole === 'STAFF' && STAFF_HIDDEN.has(sec) ? 'pg-owners' : sec)}
              portalRole={portalRole}
              currentUser={currentUser}
              users={users}
              vehicles={vehicles}
              rentals={rentals}
              vehicleDocs={vehicleDocs}
              onRefreshParentData={fetchData}
            />
          )}

          {/* =====================================================================
              10. TAB: STAFF (Nhân viên cơ sở - Admin only)
              ===================================================================== */}
          {activeTab === 'staff' && portalRole === 'ADMIN' && (
            <StaffTab users={users} currentUserId={currentUser?.id} onAdd={() => setAddUserModalOpen(true)} onChanged={fetchData} />
          )}

          {/* =====================================================================
              12. TAB: REPORTS & SETTLEMENTS (Báo cáo P&L & Đối soát - Admin only)
              ===================================================================== */}
          {activeTab === 'reports' && portalRole === 'ADMIN' && <ProfitLossTab vehicles={vehicles} />}
          {activeTab === 'deposits' && portalRole === 'ADMIN' && <DepositsHeldTab />}
          {activeTab === 'invoices' && portalRole === 'ADMIN' && <InvoicesTab />}
          {activeTab === 'staff-performance' && portalRole === 'ADMIN' && <StaffPerformanceTab />}
          {activeTab === 'audit' && portalRole === 'ADMIN' && <AuditLogTab users={users} />}

          {/* =====================================================================
              13. TAB: SETTINGS (Cài đặt hệ thống - Admin only từ D:\Do_An4)
              ===================================================================== */}
          {activeTab === 'settings' && portalRole === 'ADMIN' && (
            <div className="space-y-6">
              <div className="bg-white p-6 rounded-lg border border-stone-200 shadow-xs space-y-4 max-w-3xl">
                <div>
                  <h2 className="text-lg font-medium text-stone-900">Bảng phụ phí và hạn mức duyệt</h2>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Phiếu nghiệm thu tính vượt km, thiếu xăng, trả muộn và vệ sinh theo bảng này. Mức mới áp dụng cho hợp đồng ký sau khi lưu; hợp đồng đã ký giữ mức lúc ký, riêng giá xăng theo thời điểm trả xe. Mỗi lần lưu ghi nhật ký kèm giá trị cũ.
                    {policyForm?.updatedAt ? ` Sửa lần cuối ${dayjs(policyForm.updatedAt).format('HH:mm DD/MM/YYYY')}.` : ''}
                  </p>
                </div>
                {!policyForm ? (
                  <p className="text-sm text-amber-700">Không tải được bảng phụ phí. Kiểm tra kết nối máy chủ rồi mở lại mục này.</p>
                ) : (
                  <div className="space-y-4 pt-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {([
                        ['kmLimitPerDay', 'Định mức km mỗi ngày', 'km'],
                        ['excessKmRate', 'Phí vượt định mức', 'đ/km'],
                        ['tankLitres', 'Dung tích bình quy ước', 'lít'],
                        ['fuelPricePerLitre', 'Giá xăng thu khi thiếu', 'đ/lít'],
                        ['fuelServiceFee', 'Phí dịch vụ đổ xăng', 'đ'],
                        ['lateFeePerHour', 'Phí trả muộn (dưới 5 giờ)', 'đ/giờ'],
                        ['cleaningFeeMin', 'Phí vệ sinh, bẩn nhẹ', 'đ'],
                        ['cleaningFeeMax', 'Phí vệ sinh, bẩn nhiều', 'đ'],
                        ['deodorizeFee', 'Phí khử mùi', 'đ'],
                        ['damageStaffLimit', 'Bồi thường hư hỏng nhân viên tự lập tối đa', 'đ'],
                        ['maintenanceStaffLimit', 'Chi phí bảo dưỡng nhân viên tự chốt tối đa', 'đ'],
                        ['settlementResponseHours', 'Hạn khách xác nhận phiếu nghiệm thu', 'giờ'],
                        ['depositHoldHours', 'Giữ xe chờ khách đặt cọc', 'giờ'],
                        ['turnaroundHours', 'Khoảng nghỉ giữa hai chuyến của một xe', 'giờ'],
                        ['noShowGraceHours', 'Chờ khách đến nhận xe trước khi huỷ', 'giờ'],
                        ['overdueEscalationHours', 'Xe quá hạn bao lâu thì báo quản trị', 'giờ'],
                        ['overdueContactEveryHours', 'Xe quá hạn: liên hệ khách ít nhất mỗi', 'giờ'],
                      ] as const).map(([key, label, unit]) => (
                        <div key={key}>
                          <label htmlFor={`policy-${key}`} className="block text-xs font-medium text-stone-700 mb-1">{label}</label>
                          <Input id={`policy-${key}`} type="number" min={0} suffix={unit} value={policyForm[key] ?? ''}
                            onChange={(e) => setPolicyForm({ ...policyForm, [key]: e.target.value === '' ? 0 : Number(e.target.value) })}
                            className="rounded-lg font-mono text-xs" />
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-stone-500">Trả muộn từ 5 giờ trở lên tính thêm một ngày thuê; 60 phút đầu không tính phí.</p>
                    <Button
                      type="primary"
                      loading={policySaving}
                      className="bg-brand-600 hover:bg-brand-700 font-medium rounded-lg h-10 px-6 mt-2"
                      onClick={() => modal.confirm({
                        title: 'Lưu bảng phụ phí mới?',
                        content: 'Hợp đồng ký từ bây giờ dùng mức mới. Hợp đồng đã ký và phiếu đã gửi khách giữ nguyên.',
                        okText: 'Lưu',
                        cancelText: 'Xem lại',
                        onOk: async () => {
                          setPolicySaving(true);
                          try {
                            const res = await settingsApi.updatePolicy(policyForm);
                            message.success(res.message);
                            const fresh = await settingsApi.getPolicy();
                            setPolicyForm(fresh);
                            setPolicy(fresh);
                            loadFacility(true);
                          } catch (err: any) {
                            message.error(err.response?.data?.message || 'Không lưu được bảng phụ phí.');
                          } finally {
                            setPolicySaving(false);
                          }
                        },
                      })}
                    >
                      Lưu bảng phụ phí
                    </Button>
                  </div>
                )}
              </div>

              {policyForm && (
                <div className="bg-white p-6 rounded-lg border border-stone-200 shadow-xs space-y-4 max-w-3xl">
                  <div>
                    <h2 className="text-lg font-medium text-stone-900">Thông tin cơ sở và tài khoản nhận cọc</h2>
                    <p className="text-xs text-stone-500 mt-0.5">
                      In lên phần Bên A của hợp đồng và trang đặt cọc của khách. Hợp đồng đã ký giữ thông tin lúc ký. Chưa khai báo tài khoản thì khách chỉ đóng cọc tại cơ sở.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {([
                      ['facilityName', 'Tên cơ sở'],
                      ['facilityAddress', 'Địa chỉ cơ sở'],
                      ['representativeName', 'Người đại diện ký hợp đồng'],
                      ['representativeTitle', 'Chức vụ người đại diện'],
                      ['businessRegistration', 'Số đăng ký kinh doanh'],
                      ['hotline', 'Điện thoại cơ sở'],
                    ] as const).map(([key, label]) => (
                      <div key={key}>
                        <label htmlFor={`facility-${key}`} className="block text-xs font-medium text-stone-700 mb-1">{label}</label>
                        <Input id={`facility-${key}`} value={policyForm[key] ?? ''} maxLength={key === 'facilityAddress' ? 255 : 150}
                          onChange={(e) => setPolicyForm({ ...policyForm, [key]: e.target.value })} className="rounded-lg text-xs" />
                      </div>
                    ))}
                    <div>
                      <label htmlFor="facility-bank" className="block text-xs font-medium text-stone-700 mb-1">Ngân hàng nhận cọc</label>
                      <Select id="facility-bank" allowClear className="w-full" placeholder="Chưa nhận chuyển khoản"
                        value={policyForm.depositBankBin || undefined}
                        onChange={(bin?: string) => {
                          const bank = DEPOSIT_BANKS.find((b) => b.bin === bin);
                          setPolicyForm({ ...policyForm, depositBankBin: bin ?? null, depositBankName: bank?.name ?? null });
                        }}
                        options={DEPOSIT_BANKS.map((b) => ({ value: b.bin, label: b.name }))} />
                    </div>
                    <div>
                      <label htmlFor="facility-account" className="block text-xs font-medium text-stone-700 mb-1">Số tài khoản</label>
                      <Input id="facility-account" inputMode="numeric" maxLength={19} value={policyForm.depositAccountNumber ?? ''}
                        onChange={(e) => setPolicyForm({ ...policyForm, depositAccountNumber: e.target.value.replace(/\D/g, '') })} className="rounded-lg font-mono text-xs" />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="facility-account-name" className="block text-xs font-medium text-stone-700 mb-1">Tên chủ tài khoản (viết hoa không dấu, đúng như ngân hàng in)</label>
                      <Input id="facility-account-name" maxLength={50} value={policyForm.depositAccountName ?? ''}
                        onChange={(e) => setPolicyForm({ ...policyForm, depositAccountName: e.target.value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'D').toUpperCase().replace(/[^A-Z0-9 ]/g, '') })}
                        className="rounded-lg font-mono text-xs" />
                    </div>
                  </div>
                  <Button
                    type="primary"
                    loading={policySaving}
                    className="bg-brand-600 hover:bg-brand-700 font-medium rounded-lg h-10 px-6"
                    onClick={() => modal.confirm({
                      title: 'Lưu thông tin cơ sở?',
                      content: policyForm.depositAccountNumber
                        ? `Khách sẽ chuyển cọc vào tài khoản ${policyForm.depositAccountNumber} (${policyForm.depositAccountName || 'chưa có tên'}). Kiểm tra kỹ số tài khoản trước khi lưu.`
                        : 'Chưa có tài khoản nhận cọc: khách chỉ đóng cọc tại cơ sở.',
                      okText: 'Lưu',
                      cancelText: 'Xem lại',
                      onOk: async () => {
                        setPolicySaving(true);
                        try {
                          const res = await settingsApi.updatePolicy(policyForm);
                          message.success(res.message);
                          const fresh = await settingsApi.getPolicy();
                          setPolicyForm(fresh);
                          setPolicy(fresh);
                          loadFacility(true);
                        } catch (err: any) {
                          message.error(err.response?.data?.message || 'Không lưu được thông tin cơ sở.');
                        } finally {
                          setPolicySaving(false);
                        }
                      },
                    })}
                  >
                    Lưu thông tin cơ sở
                  </Button>
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* =========================================================================
          MODALS: Booking Detail & Actions
          ========================================================================= */}
      <Modal
        title={<span className="font-medium text-base">Xử lý chi tiết đơn thuê: {selectedRental?.bookingCode}</span>}
        open={bookingDetailModalOpen}
        onCancel={() => setBookingDetailModalOpen(false)}
        footer={null}
        width={680}
      >
        {selectedRental && (
          <div className="space-y-4 py-2 text-xs">
            <div className="bg-stone-50 p-4 rounded-lg border border-stone-200 grid grid-cols-2 gap-3">
              <div>
                <span className="text-stone-400">Khách hàng:</span>
                <div className="font-medium text-stone-900 text-sm">{selectedRental.customerName}</div>
                <div className="text-stone-500 font-mono flex items-center gap-2 flex-wrap">
                  {selectedRental.customerPhone}
                  {selectedRental.customerPhoneVerified
                    ? <Tag color="green" className="m-0">Đã xác nhận SĐT</Tag>
                    : <Button size="small" onClick={() => handleVerifyPhone(selectedRental)}>Xác nhận SĐT</Button>}
                </div>
              </div>
              <div>
                <span className="text-stone-400">Xe thuê:</span>
                <div className="font-medium text-stone-900 text-sm">{selectedRental.vehicleName}</div>
                <div>{renderStatusBadge(selectedRental.status)}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 p-3 bg-brand-50/60 rounded-lg border border-brand-100">
              <div>
                <span className="text-stone-500">Tổng tiền thuê xe:</span>
                <div className="font-medium text-stone-900 text-base">{selectedRental.totalAmount?.toLocaleString('vi-VN')} đ</div>
              </div>
              <div>
                <span className="text-stone-500">Tiền cọc bảo đảm (Nợ):</span>
                <div className="font-medium text-amber-700 text-base">{selectedRental.depositAmount?.toLocaleString('vi-VN')} đ</div>
              </div>
              <div className="col-span-2 pt-2 border-t border-brand-100 space-y-1">
                <RentalFeeLines rental={selectedRental} />
              </div>
            </div>

            {/* Action Buttons based on status */}
            <div className="pt-2 border-t border-stone-100 space-y-2">
              <div className="font-medium text-stone-900">Thao tác xử lý nghiệp vụ:</div>

              {selectedRental.status === 'PendingConfirmation' && (
                <div className="space-y-2">
                  <Input
                    placeholder="Ghi chú nhân viên khi duyệt..."
                    value={staffNoteInput}
                    maxLength={1000}
                    onChange={(e) => setStaffNoteInput(e.target.value)}
                    className="rounded-lg"
                  />
                  <div className="flex items-center gap-2">
                    <Button
                      type="primary"
                      className="bg-brand-600 hover:bg-brand-700 font-medium"
                      onClick={() => handleConfirmRental(selectedRental.id)}
                    >
                      Duyệt đơn này
                    </Button>
                    <Button danger onClick={() => setRejecting((v) => !v)}>Từ chối đơn</Button>
                  </div>
                  {rejecting && (
                    <div className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3">
                      <label htmlFor="reject-reason" className="block text-xs font-medium text-red-900">Lý do từ chối (khách sẽ đọc được)</label>
                      <Input.TextArea id="reject-reason" rows={2} maxLength={500} value={rejectReasonInput} onChange={(e) => setRejectReasonInput(e.target.value)}
                        placeholder="Ví dụ: xe đã có lịch bảo dưỡng trùng ngày, mời bạn chọn xe khác" />
                      <Button size="small" danger type="primary" disabled={rejectReasonInput.trim().length < 5}
                        onClick={() => { handleRejectRental(selectedRental.id); setRejecting(false); }}>Gửi từ chối</Button>
                    </div>
                  )}
                </div>
              )}

              {['Deposited', 'InProgress'].includes(selectedRental.status) && !selectedRental.handovers?.some((h: any) => h.type === 'Return') && (
                <RentalExtend rental={selectedRental} onDone={refreshSelected} />
              )}

              <RentalOpsPanel key={`ops-${selectedRental.id}`} rental={selectedRental} isAdmin={portalRole === 'ADMIN'} meId={currentUser?.id} staff={users} onChanged={refreshSelected} />

              <RentalHistory key={`${selectedRental.id}-${selectedRental.status}`} rentalId={selectedRental.id} />


              {(() => {
                const r = selectedRental;
                const held = r.depositPaid ? r.depositAmount : 0;
                const extra = Math.max(0, (r.totalPenaltyAmount ?? 0) - held);
                const items: { kind: 'Rent' | 'Refund' | 'Extra'; label: string }[] = [];
                const rentDue = Math.max(0, r.totalAmount - (r.rentPaidAmount ?? 0));
                if (['Deposited', 'InProgress', 'Completed'].includes(r.status) && !r.rentPaid && rentDue > 0)
                  items.push({ kind: 'Rent', label: (r.rentPaidAmount ?? 0) > 0 ? `Đã thu bổ sung tiền thuê · ${rentDue.toLocaleString('vi-VN')} đ` : `Đã nhận tiền thuê · ${rentDue.toLocaleString('vi-VN')} đ` });
                if (['Completed', 'Cancelled'].includes(r.status) && (r.depositRefundAmount ?? 0) > 0 && !r.refundPaid)
                  items.push({ kind: 'Refund', label: `Đã hoàn cọc cho khách · ${(r.depositRefundAmount ?? 0).toLocaleString('vi-VN')} đ` });
                if (r.status === 'Completed' && extra > 0 && !r.extraPaid)
                  items.push({ kind: 'Extra', label: `Đã thu phạt vượt cọc · ${extra.toLocaleString('vi-VN')} đ` });
                if (!items.length) return null;
                return (
                  <div className="bg-sky-50 p-4 rounded-lg border border-sky-200 text-xs text-sky-950 space-y-3">
                    <p className="font-medium">Khoản tiền chưa ghi nhận. Chỉ bấm khi tiền đã về tài khoản, đã nhận tiền mặt hoặc đã chuyển trả khách.</p>
                    {r.rentReportedAt && rentDue > 0 && (
                      <p className="text-amber-800">Khách báo đã trả tiền thuê bằng <strong>{r.rentReportedCash ? 'tiền mặt' : 'chuyển khoản'}</strong> lúc {dayjs(r.rentReportedAt).format('HH:mm DD/MM/YYYY')}.</p>
                    )}
                    {items.some((i) => i.kind === 'Refund') && (
                      <p className="text-sky-900">
                        {r.customerRefundAccountNumber
                          ? <>Tài khoản hoàn cọc khách khai: <strong>{r.customerRefundBankName}</strong> · <span className="font-mono">{r.customerRefundAccountNumber}</span> · {r.customerRefundAccountName}</>
                          : 'Khách chưa khai tài khoản hoàn cọc: hoàn vào tài khoản khách đã chuyển cọc, hoặc hẹn khách nhận tiền mặt.'}
                      </p>
                    )}
                    <div className="flex flex-wrap items-end gap-2">
                      <label className="block">
                        <span className="block mb-1">Hình thức</span>
                        <select className="border border-sky-200 rounded-md px-2 py-1.5 bg-white" value={moneyMethod} onChange={(e) => setMoneyMethod(Number(e.target.value) as 1 | 2)}>
                          <option value={2}>Chuyển khoản</option>
                          <option value={1}>Tiền mặt</option>
                        </select>
                      </label>
                      <label className="block flex-1 min-w-[180px]">
                        <span className="block mb-1">Mã giao dịch ngân hàng{moneyMethod === 1 ? ' (không bắt buộc)' : ''}</span>
                        <Input maxLength={100} value={moneyRef} onChange={(e) => setMoneyRef(e.target.value)} />
                      </label>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {items.map((it) => (
                        <Button key={it.kind} size="small" type="primary" loading={moneySaving} onClick={() => handleRecordMoney(r, it.kind, it.label)}>{it.label}</Button>
                      ))}
                      {r.rentReportedAt && rentDue > 0 && <Button size="small" danger onClick={() => handleRejectRentReport(r)}>Chưa nhận được tiền thuê</Button>}
                    </div>
                  </div>
                );
              })()}

              {selectedRental.depositReconcilePending && (
                <div className="bg-amber-50 p-4 rounded-lg border border-amber-200 text-xs text-amber-900 space-y-3">
                  <p>
                    Đơn đã đóng nhưng khách từng báo chuyển cọc {selectedRental.depositAmount.toLocaleString('vi-VN')} đ
                    {selectedRental.depositReportReference ? ` (nội dung ${selectedRental.depositReportReference})` : ''}. Kiểm tra sao kê rồi chọn kết quả.
                  </p>
                  <div>
                    <label htmlFor="reconcile-ref" className="block font-medium mb-1">Mã giao dịch hoàn tiền, hoặc ghi chú đã kiểm tra</label>
                    <Input id="reconcile-ref" maxLength={100} value={reconcileRef} onChange={(e) => setReconcileRef(e.target.value)} />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="small" type="primary" disabled={!reconcileRef.trim()} onClick={() => submitReconcile(true)}>Đã nhận cọc, đã hoàn khách</Button>
                    <Button size="small" disabled={!reconcileRef.trim()} onClick={() => submitReconcile(false)}>Không thấy tiền về</Button>
                  </div>
                </div>
              )}

              {(selectedRental.status === 'Confirmed' || selectedRental.status === 'Deposited') && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-stone-500">Khách không đi nữa hoặc cơ sở không giao được xe:</span>
                  <Input size="small" className="max-w-xs" maxLength={500} aria-label="Lý do huỷ" placeholder="Lý do huỷ (ít nhất 10 ký tự)"
                    value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
                  <Button size="small" danger disabled={cancelReason.trim().length < 10} onClick={() => handleStaffCancel(selectedRental, false)}>{isNoShow(selectedRental) ? 'Khách không đến nhận xe' : 'Huỷ theo chính sách'}</Button>
                  {portalRole === 'ADMIN' && (
                    <Button size="small" disabled={cancelReason.trim().length < 10} onClick={() => handleStaffCancel(selectedRental, true)}>Huỷ do lỗi cơ sở (hoàn đủ cọc)</Button>
                  )}
                </div>
              )}

              {selectedRental.status === 'Confirmed' && (
                <div className="bg-amber-50 p-4 rounded-lg border border-amber-200 text-xs text-amber-900 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-amber-800 flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-amber-600" />
                      Trạng thái: Chờ cọc (Đang đợi khách hàng ký HĐ & thanh toán cọc)
                    </span>
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-200 text-amber-800 font-medium border border-amber-300">
                      Chờ cọc
                    </span>
                  </div>
                  <p className="text-xs text-stone-600 leading-relaxed">
                    Đơn thuê đã được duyệt. Hiện tại hệ thống đang mở để khách hàng thực hiện tuần tự: <strong>Bước 6: Ký điện tử hợp đồng</strong> và <strong>Bước 7: Thanh toán tiền cọc bảo đảm</strong> ({selectedRental.depositAmount?.toLocaleString('vi-VN')} đ). Khách báo chuyển khoản trên trang của mình; nhân viên đối chiếu sao kê và bấm xác nhận thì đơn mới chuyển sang <strong>Đã cọc</strong>.
                  </p>
                  {isRentalContractSigned(selectedRental) && (
                    <div className="pt-2 border-t border-amber-200/60 space-y-2">
                      <div className="text-stone-700">
                        {selectedRental.depositReportedAt
                          ? <>Khách báo đã chuyển khoản lúc {dayjs(selectedRental.depositReportedAt).format('HH:mm DD/MM/YYYY')}, nội dung <span className="font-mono">{selectedRental.depositReportReference}</span>. Đối chiếu sao kê trước khi xác nhận.</>
                          : <>{selectedRental.depositCashRequestedAt ? 'Khách đã chọn đóng cọc tiền mặt tại cơ sở' : 'Khách chưa báo chuyển khoản'}{selectedRental.depositDueAt ? <>, hạn đặt cọc <strong>{dayjs(selectedRental.depositDueAt).format('HH:mm DD/MM/YYYY')}</strong></> : null}. Nếu khách nộp cọc tại quầy, ghi nhận tiền mặt.</>}
                      </div>
                      {selectedRental.hasDepositProof && <DepositProofImage rentalId={selectedRental.id} />}
                      {selectedRental.depositReportedAt && (
                        <label className="block max-w-sm">
                          <span className="block mb-1">Mã giao dịch trên sao kê ngân hàng</span>
                          <Input maxLength={100} value={depositRef} onChange={(e) => setDepositRef(e.target.value)} />
                        </label>
                      )}
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="primary"
                          className="bg-brand-600 hover:bg-brand-700 font-medium"
                          onClick={() => handleConfirmDeposit(selectedRental, selectedRental.depositReportedAt ? 2 : 1)}
                        >
                          {selectedRental.depositReportedAt ? 'Đã nhận được tiền cọc' : 'Ghi nhận cọc tiền mặt'} · {selectedRental.depositAmount?.toLocaleString('vi-VN')} đ
                        </Button>
                        {selectedRental.depositReportedAt && (
                          <Button danger onClick={() => handleRejectDepositReport(selectedRental)}>Chưa nhận được tiền</Button>
                        )}
                      </div>
                    </div>
                  )}
                  <div className="pt-2 border-t border-amber-200/60 flex items-center justify-between text-xs">
                    <span className="text-stone-600">Tiến độ ký kết hợp đồng:</span>
                    {isRentalContractSigned(selectedRental) ? (
                      <span className="text-brand-700 font-medium flex items-center gap-1">
                        Khách đã ký điện tử
                      </span>
                    ) : (
                      <span className="text-amber-700 font-medium">
                        ⏳ Chờ khách ký số điện tử
                      </span>
                    )}
                  </div>
                </div>
              )}

              {(selectedRental.status === 'Deposited' || selectedRental.status === 'InProgress') && (
                <div className="flex items-center gap-2">
                  <Button
                    type="primary"
                    className="bg-brand-600 hover:bg-brand-700 font-medium"
                    onClick={() => {
                      if (isAwaitingReturnCheck(selectedRental)) { openReturnCheck(selectedRental); return; }
                      setHandoverBookingId(selectedRental.id);
                      setActiveTab('handovers');
                      setBookingDetailModalOpen(false);
                    }}
                  >
                    {isAwaitingReturnCheck(selectedRental) ? 'Nghiệm thu trả xe' : 'Mở form biên bản Giao / Nhận xe'}
                  </Button>
                  {isRentalContractSigned(selectedRental) ? (
                    <Button
                      type="primary"
                      icon={<Printer className="w-4 h-4" />}
                      onClick={() => handlePrintContract(selectedRental)}
                      className="bg-stone-600 hover:bg-stone-700 font-medium"
                    >
                      In hợp đồng (Đã ký)
                    </Button>
                  ) : (
                    <div className="flex items-center gap-1.5 text-xs text-amber-700 bg-amber-50 px-3 py-1.5 rounded-lg border border-amber-200 font-medium">
                      <AlertCircle className="w-4 h-4 text-amber-500" />
                      <span>Chờ Bên thuê ký điện tử để in hợp đồng</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Giao xe tại bãi / hoàn tất tại quầy: khách có mặt ký biên bản giấy, nhân viên gõ đúng họ tên người ký */}
      <Modal
        title={onSiteAction === 'activate' ? 'Giao xe tại bãi, khách ký biên bản giấy' : 'Hoàn tất đơn tại quầy, khách ký phiếu nghiệm thu giấy'}
        open={onSiteAction !== null}
        onCancel={() => setOnSiteAction(null)}
        okText={onSiteAction === 'activate' ? 'Giao xe' : 'Hoàn tất đơn'}
        cancelText="Quay lại"
        okButtonProps={{ disabled: !onSiteSigned || onSiteSignerName.trim().length < 2 }}
        onOk={() => (onSiteAction === 'activate'
          ? handleCheckInSubmit(true, onSiteSignerName.trim())
          : handleCheckOutSubmit(true, onSiteSignerName.trim()))}
      >
        <div className="space-y-3 text-sm">
          <p className="text-stone-600">
            {onSiteAction === 'activate'
              ? 'Chỉ dùng khi khách có mặt nhận xe. Cần thu tiền thuê trước (mục Đơn thuê xe, nút Đã thu tiền thuê); hệ thống không tự ghi tiền.'
              : 'Chỉ dùng khi khách có mặt. Hoàn cọc, thu phạt vượt cọc và tiền thuê còn thiếu ghi riêng khi tiền thật sự đã chuyển hoặc đã thu.'}
          </p>
          <Checkbox checked={onSiteSigned} onChange={(e) => setOnSiteSigned(e.target.checked)}>
            Khách đã đọc và ký {onSiteAction === 'activate' ? 'biên bản giao xe' : 'phiếu nghiệm thu'} bản giấy
          </Checkbox>
          <div>
            <label htmlFor="onsite-signer" className="block text-xs font-medium text-stone-700 mb-1">Họ tên người ký (đúng như trên hồ sơ thuê)</label>
            <Input id="onsite-signer" value={onSiteSignerName} maxLength={100} onChange={(e) => setOnSiteSignerName(e.target.value)}
              placeholder={handoverTarget?.customerName ? `Hồ sơ thuê: ${handoverTarget.customerName}` : undefined} />
          </div>
        </div>
      </Modal>

      {/* Sổ quỹ trong ngày: nhân viên đối chiếu tiền mặt trong két với số đã ghi trước khi bàn giao ca */}
      <Modal title={cashLedger ? `Sổ quỹ ngày ${dayjs(cashLedger.date).format('DD/MM/YYYY')}` : ''} open={cashLedger !== null} onCancel={() => setCashLedger(null)} footer={null} width={720}>
        {cashLedger && (
          <div className="space-y-4 text-sm">
            {cashLedgerError && <p className="text-red-700">{cashLedgerError}</p>}
            <p className="text-xs text-stone-500">
              {portalRole === 'ADMIN' ? 'Mọi khoản thu, chi đã ghi trong ngày, gộp theo người ghi.' : 'Các khoản bạn đã ghi hôm nay. Tiền mặt thực có trong két phải khớp dòng Tiền mặt trước khi bàn giao ca.'} Hoàn cọc tính là tiền chi (số âm).
            </p>
            {cashLedger.byStaff.length > 0 && (
              <table className="w-full text-xs">
                <thead><tr className="text-left text-stone-500"><th className="py-1">Người ghi</th><th className="text-right">Tiền mặt</th><th className="text-right">Chuyển khoản</th><th className="text-right">Số khoản</th></tr></thead>
                <tbody>
                  {cashLedger.byStaff.map((s) => (
                    <tr key={String(s.recordedByStaffId)} className="border-t border-stone-100">
                      <td className="py-1.5">{s.staffName}</td>
                      <td className="text-right font-mono">{s.cashNet.toLocaleString('vi-VN')} đ</td>
                      <td className="text-right font-mono">{s.transferNet.toLocaleString('vi-VN')} đ</td>
                      <td className="text-right font-mono">{s.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {cashLedger.data.length === 0 && !cashLedgerError ? (
              <p className="text-stone-600">Chưa có khoản nào được ghi hôm nay.</p>
            ) : (
              <ul className="divide-y divide-stone-100 text-xs max-h-72 overflow-auto">
                {cashLedger.data.map((t) => (
                  <li key={t.transactionCode} className="py-1.5 grid grid-cols-[4rem_1fr_7rem_7rem] gap-2">
                    <span className="font-mono">{dayjs(t.transactionTime + (/Z$/.test(t.transactionTime) ? '' : 'Z')).format('HH:mm')}</span>
                    <span>{t.bookingCode ?? '—'} · {t.method === 'Cash' ? 'Tiền mặt' : 'Chuyển khoản'}{t.referenceCode ? ` · ${t.referenceCode}` : ''}</span>
                    <span className="text-stone-500">{t.staffName ?? ''}</span>
                    <span className={`text-right font-mono ${t.signedAmount < 0 ? 'text-red-700' : ''}`}>{t.signedAmount.toLocaleString('vi-VN')} đ</span>
                  </li>
                ))}
              </ul>
            )}
            <CashClosingPanel isAdmin={portalRole === 'ADMIN'} meId={currentUser?.id}
              todayCash={cashLedger.byStaff.find((s) => s.recordedByStaffId === currentUser?.id)?.cashNet ?? 0} />
          </div>
        )}
      </Modal>

      {/* Standardized Legal Contract Modal (Mẫu số 541 - Thư Viện Pháp Luật) */}
      {selectedContractRental && (
        <LegalContractModal
          open={contractModalOpen}
          onClose={() => setContractModalOpen(false)}
          rental={selectedContractRental}
          currentUser={currentUser}
          onContractSigned={() => {
            fetchData();
          }}
        />
      )}

      <Modal title={`Việc cần xử lý (${todo.length})`} open={todoOpen} onCancel={() => setTodoOpen(false)} footer={null} width={820}>
        <DispatchTodo items={todo} onDone={() => setTodoOpen(false)} />
      </Modal>
      <VehicleFormModal open={carFormOpen} vehicle={selectedCar} isAdmin={portalRole === 'ADMIN'} onClose={() => setCarFormOpen(false)} onSaved={fetchData} />

      {/* Add Staff Modal */}
      <Modal
        title={<span className="font-medium text-base">Thêm tài khoản nhân viên cơ sở</span>}
        open={addUserModalOpen}
        onCancel={() => setAddUserModalOpen(false)}
        onOk={handleAddStaffSubmit}
        okText="Tạo tài khoản"
        cancelText="Hủy"
      >
        <div className="space-y-3 py-2 text-xs">
          <div>
            <label className="block font-medium text-stone-700 mb-1">Tên đăng nhập (Username):</label>
            <Input placeholder="Vd: staff3" value={newUsername} onChange={(e) => setNewUsername(e.target.value)} />
          </div>
          <div>
            <label className="block font-medium text-stone-700 mb-1">Mật khẩu:</label>
            <Input.Password placeholder="Mật khẩu bảo mật..." value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          </div>
          <div>
            <label className="block font-medium text-stone-700 mb-1">Họ và tên nhân viên:</label>
            <Input placeholder="Nguyễn Văn C" value={newFullName} onChange={(e) => setNewFullName(e.target.value)} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-stone-700 mb-1">Số điện thoại:</label>
              <Input placeholder="0988..." value={newPhone} onChange={(e) => setNewPhone(e.target.value)} />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Email:</label>
              <Input placeholder="email@..." value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="block font-medium text-stone-700 mb-1">Vai trò:</label>
            <Select
              className="w-full"
              value={newUserRole}
              onChange={setNewUserRole}
              options={[
                { value: 2, label: 'Nhân viên điều phối & giao nhận (Staff)' },
                { value: 1, label: 'Quản trị viên toàn cơ sở (Admin)' },
              ]}
            />
          </div>
        </div>
      </Modal>

      {/* Partner Settlement Modal */}
      <Modal
        title={<span className="font-medium text-base">Bảng đối soát doanh thu: {selectedPartner?.fullName}</span>}
        open={settlementModalOpen}
        onCancel={() => setSettlementModalOpen(false)}
        footer={null}
        width={680}
      >
        {selectedPartner && (
          <div className="space-y-4 py-2 text-xs">
            <div className="p-4 bg-stone-50 rounded-lg border border-stone-100 flex items-center justify-between">
              <div>
                <div className="font-medium text-stone-900 text-sm">{selectedPartner.fullName}</div>
                <div className="text-stone-500">Tỷ lệ chủ xe hưởng: <strong className="text-stone-700 font-medium">{rateText(selectedPartner.revenueSharePercentage)}</strong></div>
                <div className="text-stone-500">STK thụ hưởng: <strong className="font-mono text-stone-800">{selectedPartner.bankAccountNumber}</strong> ({selectedPartner.bankName})</div>
              </div>
              <Button
                type="primary"
                className="bg-brand-600 hover:bg-brand-700 font-medium"
                onClick={handleCreateSettlementSubmit}
              >
                Lập đối soát tháng {dayjs().subtract(1, 'month').format('MM/YYYY')}
              </Button>
            </div>

            <div className="space-y-2">
              <div className="font-medium text-stone-800">Lịch sử các kỳ đối soát đã lập:</div>
              {settlementList.length > 0 ? (
                <div className="space-y-2">
                  {settlementList.map((st, idx) => (
                    <div key={idx} className="p-3 rounded-lg border border-stone-200 bg-white flex items-center justify-between">
                      <div>
                        <div className="font-mono font-medium text-stone-900">{st.settlementCode}</div>
                        <div className="text-xs text-stone-500">{dayjs(st.startDate).format('DD/MM/YYYY')} - {dayjs(st.endDate).format('DD/MM/YYYY')}</div>
                        {st.paymentReceiptCode && (
                          <div className="text-xs text-brand-700 font-mono">Phiếu chi: {st.paymentReceiptCode}</div>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <div className="text-sm font-medium text-brand-600">{st.netPayable?.toLocaleString('vi-VN')} đ</div>
                          {st.status === 'Draft' ? (
                            <Tag color="gold">Dự thảo</Tag>
                          ) : st.status === 'Confirmed' ? (
                            <Tag color="default">Đã chốt đối soát</Tag>
                          ) : st.status === 'Paid' ? (
                            <Tag color="green">Đã thanh toán</Tag>
                          ) : st.status === 'Cancelled' ? (
                            <Tag color="default">Đã huỷ</Tag>
                          ) : (
                            <Tag color="green">Đã xác nhận</Tag>
                          )}
                        </div>

                        {st.status === 'Draft' && (
                          <Button
                            size="small"
                            type="primary"
                            className="bg-stone-600 hover:bg-stone-500 text-xs font-semibold"
                            onClick={() => handleConfirmPartnerSettlement(st.id)}
                          >
                            Chốt đối soát
                          </Button>
                        )}

                        {st.status === 'Confirmed' && (
                          <Button
                            size="small"
                            type="primary"
                            className="bg-brand-600 hover:bg-brand-500 text-xs font-semibold"
                            onClick={() => handlePayPartnerSettlement(st.id)}
                          >
                            Chi trả hoa hồng
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 text-center text-stone-400 bg-stone-50 rounded-lg">
                  Chưa có kỳ đối soát nào được tạo. Bấm "Tạo quyết toán kỳ này" ở trên để tính toán.
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
