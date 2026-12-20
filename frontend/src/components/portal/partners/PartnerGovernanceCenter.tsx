import React, { useState, useEffect } from 'react';
import { partnersApi, partnerRegistrationsApi, reportsApi } from '../../../api';
import type { SystemUser, Vehicle, Rental } from '../../../types';
import { PartnerRegistrationsTab } from './PartnerRegistrationsTab';
import { PartnerContractsTab } from './PartnerContractsTab';
import { Tag, Button, Modal, Input, Select, Alert, Tabs } from 'antd';
import { message } from '../../../antdStatic';
import { DataTable } from '../DataTable';
import type { VehicleDocumentRow } from '../../../api';
import { currentDocument, DOC_TYPE_LABEL, REQUIRED_DOCS } from '../../../vehicleDocuments';
import {
  ShieldAlert,
  ChevronRight,
  Lock,
  Plus,
  Eye,
  CheckCircle2 as _CheckCircle2,
  AlertTriangle,
  History as _History,
} from 'lucide-react';
import dayjs from 'dayjs';
import { physicalStatusLabel } from '../../../vehicleStatus';

export type PartnerSubSection =
  | 'pg-registrations'
  | 'pg-owners'
  | 'pg-inspections'
  | 'pg-contracts'
  | 'pg-vehicles'
  | 'pg-settlements'
  | 'pg-payments'
  | 'pg-disputes';

interface PartnerGovernanceCenterProps {
  activeSection: PartnerSubSection;
  onChangeSection: (sec: PartnerSubSection) => void;
  portalRole: 'ADMIN' | 'STAFF';
  currentUser?: any;
  users: SystemUser[];
  vehicles: Vehicle[];
  rentals: Rental[];
  /** null khi chưa tải được giấy tờ xe */
  vehicleDocs: VehicleDocumentRow[] | null;
  onRefreshParentData: () => void;
}

export const PartnerGovernanceCenter: React.FC<PartnerGovernanceCenterProps> = ({
  activeSection,
  onChangeSection: _onChangeSection,
  portalRole,
  currentUser,
  users,
  vehicles,
  rentals,
  vehicleDocs,
  onRefreshParentData,
}) => {
  const badPapers = (vehicleId: number) => REQUIRED_DOCS.filter((t) => { const d = currentDocument(vehicleDocs ?? [], vehicleId, t); return !d || d.daysLeft < 0; });
  const [partners, setPartners] = useState<any[]>([]);
  const [inspections, setInspections] = useState<any[]>([]);
  const [allSettlements, setAllSettlements] = useState<any[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [disputes, setDisputes] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  // 360° Owner Drilldown Modal State
  const [owner360Open, setOwner360Open] = useState<boolean>(false);
  const [owner360Data, setOwner360Data] = useState<any | null>(null);
  const [owner360Loading, setOwner360Loading] = useState<boolean>(false);
  const [charterModalOpen, setCharterModalOpen] = useState<boolean>(false);
  const [legalModalOpen, setLegalModalOpen] = useState<boolean>(false);

  // Create Structured Settlement Modal (Điều 8 & Mục 6)
  const [createStOpen, setCreateStOpen] = useState<boolean>(false);
  const [stForm, setStForm] = useState({
    partnerId: undefined as number | undefined,
    period: dayjs().subtract(1, 'month').format('YYYY-MM'),
    deductionVehicleId: undefined as number | undefined,
    advanceAmount: 0,
    advanceVoucherRef: '',
    deductionCategory: 1,
    deductionDesc: '',
    deductionBasis: '',
    deductionAmount: 0,
    deductionVoucher: '',
    notes: '',
  });
  // Phụ lục 03 của từng xe thuộc chủ xe đang chọn: ai chịu bảo dưỡng định kỳ
  const [stVehicles, setStVehicles] = useState<Array<{ id: number; licensePlate: string; payer: 'Owner' | 'Facility' }>>([]);
  const lastClosedMonth = dayjs().subtract(1, 'month').format('YYYY-MM');

  const selectSettlementPartner = async (partnerId: number) => {
    setStForm((f) => ({ ...f, partnerId, deductionVehicleId: undefined }));
    setStVehicles([]);
    try {
      const res = await partnersApi.get360Profile(partnerId);
      const list = (res.data?.vehicles || []).map((v: any) => ({
        id: v.id,
        licensePlate: v.licensePlate,
        payer: v.periodicMaintenancePayer === 'Facility' ? 'Facility' : 'Owner',
      }));
      setStVehicles(list);
      if (list.length > 0 && list.every((v: { payer: string }) => v.payer === 'Facility')) {
        setStForm((f) => (f.deductionCategory === 1 ? { ...f, deductionCategory: 2, deductionBasis: 'Điều 6 và Phụ lục 03 hợp đồng hợp tác' } : f));
      }
    } catch {
      setStVehicles([]);
    }
  };

  const maintenanceScope = stForm.deductionVehicleId
    ? stVehicles.filter((v) => v.id === stForm.deductionVehicleId)
    : stVehicles;
  const maintenanceBlocked = maintenanceScope.length > 0 && maintenanceScope.every((v) => v.payer === 'Facility');

  // View Detailed Settlement Line-Items Modal
  const [detailStOpen, setDetailStOpen] = useState<boolean>(false);
  const [selectedSettlement, setSelectedSettlement] = useState<any | null>(null);

  // Confirm / Lock Settlement Modal
  const [confirmStOpen, setConfirmStOpen] = useState<boolean>(false);
  const [confirmOwnerNote, setConfirmOwnerNote] = useState<string>('');
  const [confirmChannel, setConfirmChannel] = useState<string | undefined>();

  // Pay Settlement Modal (Bắt buộc Mã giao dịch / UNC)
  const [payModalOpen, setPayModalOpen] = useState<boolean>(false);
  const [payForm, setPayForm] = useState({
    paymentMethodName: 'Chuyển khoản ngân hàng',
    receiptReference: '',
    notes: '',
  });

  // Incident Report Modal (Điều 7)
  const [incidentModalOpen, setIncidentModalOpen] = useState<boolean>(false);
  const [incidentForm, setIncidentForm] = useState({
    vehicleId: undefined as number | undefined,
    incidentType: 1,
    summary: '',
    responsibleParty: 'Khách thuê',
    estimatedTotalLoss: 0,
    insuranceCoveredAmount: 0,
    customerCompensatedAmount: 0,
    ownerLiabilityAmount: 0,
    evidenceReference: '',
    notifyOwnerImmediately: true,
  });

  // Dispute & Complaint Modal (Điều 9 & Điều 12)
  const [disputeModalOpen, setDisputeModalOpen] = useState<boolean>(false);
  const [disputeForm, setDisputeForm] = useState({
    partnerId: undefined as number | undefined,
    settlementId: undefined as number | undefined,
    title: '',
    ownerReason: '',
    disputedAmount: 0,
  });

  // Resolve Dispute Modal
  const [resolveModalOpen, setResolveModalOpen] = useState<boolean>(false);
  const [selectedDispute, setSelectedDispute] = useState<any | null>(null);
  const [resolveForm, setResolveForm] = useState({
    isAgreed: true,
    facilityResponse: '',
    resolutionMinutes: '',
    agreedAdjustmentNextPeriod: 0,
  });

  const loadGovernanceData = async () => {
    try {
      setLoading(true);
      const [pRes, inspRes, stRes, incRes, dispRes, logRes] = await Promise.all([
        partnersApi.getAll().catch(() => ({ success: false, data: [] })),
        partnerRegistrationsApi.getInspections().catch(() => ({ success: false, data: [] })),
        portalRole === 'ADMIN' ? partnersApi.getAllSettlements().catch(() => ({ success: false, data: [] })) : { success: false, data: [] },
        partnersApi.getIncidents().catch(() => ({ success: false, data: [] })),
        partnersApi.getDisputes().catch(() => ({ success: false, data: [] })),
        portalRole === 'ADMIN' ? partnersApi.getGovernanceAuditLogs().catch(() => ({ success: false, data: [] })) : { success: false, data: [] },
      ]);

      if (pRes.success) setPartners(pRes.data);
      if (inspRes.success) setInspections(inspRes.data);
      if (stRes.success) setAllSettlements(stRes.data);
      if (incRes.success) setIncidents(incRes.data);
      if (dispRes.success) setDisputes(dispRes.data);
      if (logRes.success) setAuditLogs(logRes.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGovernanceData();
  }, [activeSection]);

  const [active360Tab, setActive360Tab] = useState<string>('360-explain');
  const [selectedExplainStId, setSelectedExplainStId] = useState<number | null>(null);

  const handleOpenOwner360 = async (partnerId: number) => {
    setOwner360Open(true);
    setOwner360Loading(true);
    setActive360Tab(portalRole === 'ADMIN' ? '360-explain' : '360-contracts');
    try {
      const res = await partnersApi.get360Profile(partnerId);
      if (res.success) {
        setOwner360Data(res.data);
        const sts = res.data?.settlements || [];
        const preferred = sts.find((s: any) => (s.details?.length || 0) > 0) || sts[0];
        setSelectedExplainStId(preferred ? preferred.id : null);
      }
    } catch {
      message.error('Không thể tải hồ sơ liên kết 360° của chủ xe.');
    } finally {
      setOwner360Loading(false);
    }
  };

  const handleCreateStructuredSettlement = async () => {
    if (!stForm.partnerId) {
      message.warning('Vui lòng chọn Chủ xe đối tác cần lập đối soát.');
      return;
    }
    if (stForm.deductionAmount > 0 && stForm.deductionCategory === 1 && maintenanceBlocked) {
      message.error('Hợp đồng của xe này ghi cơ sở chịu bảo dưỡng định kỳ, không được trừ vào phần chủ xe');
      return;
    }
    if (stForm.deductionAmount > 0 && (!stForm.deductionVoucher.trim() || !stForm.deductionBasis.trim() || !stForm.deductionDesc.trim())) {
      message.error('Chặn khấu trừ không căn cứ (Điều 8 & Mục 6): Khoản khấu trừ bắt buộc phải có Nội dung, Căn cứ điều khoản HĐ và Mã chứng từ/hóa đơn');
      return;
    }

    if (stForm.advanceAmount > 0 && stForm.advanceVoucherRef.trim().length < 3) {
      message.error('Khoản đã tạm ứng phải kèm số phiếu chi hoặc mã UNC');
      return;
    }
    try {
      const deductionItems =
        stForm.deductionAmount > 0
          ? [
              {
                vehicleId: stForm.deductionVehicleId,
                category: stForm.deductionCategory,
                description: stForm.deductionDesc.trim(),
                contractualBasis: stForm.deductionBasis.trim(),
                amount: stForm.deductionAmount,
                voucherReference: stForm.deductionVoucher.trim(),
              },
            ]
          : [];

      const res = await partnersApi.createSettlement(stForm.partnerId, {
        period: stForm.period,
        advanceAmount: stForm.advanceAmount,
        advanceVoucherRef: stForm.advanceVoucherRef.trim() || undefined,
        deductionItems,
        notes: stForm.notes,
      });

      if (res.success) {
        message.success(res.message);
        setCreateStOpen(false);
        loadGovernanceData();
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi lập bảng đối soát.');
    }
  };

  const handleConfirmSettlement = async () => {
    if (!selectedSettlement) return;
    try {
      const res = await partnersApi.confirmSettlement(selectedSettlement.id, confirmOwnerNote.trim() || undefined, confirmChannel);
      if (res.success) {
        message.success(res.message);
        setConfirmStOpen(false);
        setConfirmOwnerNote('');
        setConfirmChannel(undefined);
        loadGovernanceData();
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi chốt khóa bảng đối soát.');
    }
  };

  const handleCancelSettlement = async (s: any) => {
    const reason = window.prompt(`Lý do huỷ bảng đối soát ${s.settlementCode} (ít nhất 10 ký tự). Các chuyến trong bảng sẽ được mở lại để lập kỳ khác.`);
    if (!reason) return;
    try {
      const res = await partnersApi.cancelSettlement(s.id, reason);
      if (res.success) {
        message.success(res.message);
        loadGovernanceData();
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không huỷ được bảng đối soát.');
    }
  };

  const handlePaySettlement = async () => {
    if (!selectedSettlement) return;
    if (!payForm.receiptReference.trim()) {
      message.error('Bắt buộc nhập Mã giao dịch chuyển khoản (UNC) hoặc Số phiếu chi tiền mặt (quy tắc mục 6)');
      return;
    }
    try {
      const res = await partnersApi.paySettlement(selectedSettlement.id, {
        paymentMethodName: payForm.paymentMethodName,
        receiptReference: payForm.receiptReference.trim(),
        notes: payForm.notes,
      });
      if (res.success) {
        message.success(res.message);
        setPayModalOpen(false);
        setPayForm({ ...payForm, receiptReference: '' });
        loadGovernanceData();
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi xác nhận thanh toán.');
    }
  };

  const handleCreateIncident = async () => {
    if (!incidentForm.vehicleId || !incidentForm.summary.trim()) {
      message.warning('Vui lòng chọn xe đối tác và mô tả chi tiết sự cố/vi phạm.');
      return;
    }
    try {
      const res = await partnersApi.createIncident(incidentForm);
      if (res.success) {
        message.success(res.message);
        setIncidentModalOpen(false);
        loadGovernanceData();
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi lập biên bản sự cố.');
    }
  };

  const handleCreateDispute = async () => {
    if (!disputeForm.partnerId || !disputeForm.title.trim() || !disputeForm.ownerReason.trim()) {
      message.warning('Vui lòng chọn chủ xe và nhập đầy đủ nội dung phản hồi/khiếu nại.');
      return;
    }
    try {
      const res = await partnersApi.createDispute(disputeForm);
      if (res.success) {
        message.success(res.message);
        setDisputeModalOpen(false);
        loadGovernanceData();
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi ghi nhận khiếu nại.');
    }
  };

  const handleResolveDispute = async () => {
    if (!selectedDispute || !resolveForm.facilityResponse.trim() || !resolveForm.resolutionMinutes.trim()) {
      message.warning('Vui lòng nhập giải trình đối chiếu và biên bản thống nhất xử lý.');
      return;
    }
    try {
      const res = await partnersApi.resolveDispute(selectedDispute.id, resolveForm);
      if (res.success) {
        message.success(res.message);
        setResolveModalOpen(false);
        loadGovernanceData();
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi lưu biên bản giải quyết khiếu nại.');
    }
  };

  const partnerVehiclesOnly = vehicles.filter((v) => v.ownershipType === 'Partner');

  const openDisputes = disputes.filter((d) => d.status === 'Open').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 pb-4 border-b border-stone-200">
        <p className="text-[13px] text-stone-600 max-w-3xl leading-5">
          Chủ xe không có tài khoản đăng nhập, mọi xác nhận được lưu bằng văn bản và nhật ký.{' '}
          {portalRole === 'ADMIN' ? 'Bạn có quyền phê duyệt và thanh toán.' : 'Số CCCD, điện thoại và tài khoản được che theo Luật 91/2025/QH15.'}
          {openDisputes > 0 && <span className="text-red-700"> {openDisputes} khiếu nại đang mở.</span>}
        </p>
        <div className="flex items-center gap-4 text-[13px]">
          <button type="button" className="text-stone-700 underline underline-offset-4 decoration-stone-300 hover:decoration-stone-700 cursor-pointer" onClick={() => setLegalModalOpen(true)}>
            Căn cứ pháp lý
          </button>
          <button type="button" className="text-stone-700 underline underline-offset-4 decoration-stone-300 hover:decoration-stone-700 cursor-pointer" onClick={() => setCharterModalOpen(true)}>
            Quyền và trách nhiệm hai bên
          </button>
        </div>
      </div>

      {/* =====================================================================
          PHÂN HỆ 1: ĐĂNG KÝ ĐỐI TÁC
          ===================================================================== */}
      {activeSection === 'pg-registrations' && (
        <PartnerRegistrationsTab
          portalRole={portalRole}
          currentUser={currentUser}
          users={users}
          onRefreshData={() => {
            loadGovernanceData();
            onRefreshParentData();
          }}
        />
      )}

      {/* =====================================================================
          PHÂN HỆ 2: CHỦ XE ĐỐI TÁC & CHUỖI TRUY VẾT 360°
          ===================================================================== */}
      {activeSection === 'pg-owners' && (
        <div className="bg-white p-6 rounded-lg border border-stone-200 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-medium text-stone-900">Hồ sơ chủ xe đối tác & Liên kết chuỗi minh bạch 360°</h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Truy xuất tức thì toàn bộ chuỗi: <strong>Chủ xe → Xe đối tác → Hợp đồng & 05 Phụ lục → Đơn thuê → Doanh thu → Đối soát → Thanh toán</strong>
              </p>
            </div>
            {portalRole === 'STAFF' && (
              <Tag color="gold" className="text-xs">
                Chế độ bảo vệ dữ liệu cá nhân (PDPL): Đã ẩn một phần CCCD & STK ngân hàng
              </Tag>
            )}
          </div>

          <DataTable
            dataSource={partners}
            rowKey="id"
            loading={loading}
            pagination={{ pageSize: 8 }}
            className="text-xs"
            columns={[
              {
                title: 'Chủ xe đối tác',
                key: 'name',
                render: (_, p) => (
                  <div>
                    <div className="font-medium text-stone-900 text-xs">{p.fullName}</div>
                    <div className="text-xs text-stone-500 font-mono">{p.phoneNumber} • CCCD: {p.citizenId}</div>
                  </div>
                ),
              },
              {
                title: 'Tài khoản nhận đối soát',
                key: 'bank',
                render: (_, p) => (
                  <div className="text-xs">
                    <div className="font-mono font-medium text-stone-800">{p.bankAccountNumber}</div>
                    <div className="text-xs text-stone-500">{p.bankName} ({p.bankBranch})</div>
                  </div>
                ),
              },
              {
                title: 'Số xe & Hợp đồng riêng',
                key: 'fleet',
                render: (_, p) => (
                  <div className="text-xs">
                    <Tag color="default" className="font-medium">{p.vehicleCount || p.vehicles?.length || 0} xe đối tác</Tag>
                    <Tag color="green">{p.activeContractCount || 0} HĐ hiệu lực</Tag>
                  </div>
                ),
              },
              {
                title: 'Tỷ lệ gốc',
                dataIndex: 'revenueSharePercentage',
                key: 'rate',
                render: (rate) => rate == null ? <span className="text-xs text-stone-500">Chỉ quản trị xem</span> : <span className="font-medium text-brand-700 text-xs">{rate}% chủ xe</span>,
              },
              // Số đã trả chủ xe chỉ Admin xem
              ...(portalRole === 'ADMIN' ? [{
                title: 'Tổng đã thanh toán',
                dataIndex: 'totalSettledPaid',
                key: 'paid',
                render: (amt: number) => <span className="font-mono font-medium text-stone-900 text-xs">{(amt || 0).toLocaleString('vi-VN')} đ</span>,
              }] : []),
              {
                title: 'Truy vết 360° chống tranh chấp',
                key: 'action',
                render: (_, p) => (
                  <Button
                    type="primary"
                    size="small"
                    className="bg-brand-600 hover:bg-brand-500 text-xs font-medium"
                    icon={<Eye size={13} />}
                    onClick={() => handleOpenOwner360(p.id)}
                  >
                    Mở Hồ sơ 360° (7 tầng dữ liệu)
                  </Button>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* =====================================================================
          PHÂN HỆ 3: KIỂM TRA XE THỰC TẾ
          ===================================================================== */}
      {activeSection === 'pg-inspections' && (
        <div className="bg-white p-6 rounded-lg border border-stone-200 shadow-xs space-y-4">
          <div>
            <h2 className="text-lg font-medium text-stone-900">Biên bản kiểm tra kỹ thuật & Hiện trạng xe trước tiếp nhận</h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Lưu trữ ODO, mức nhiên liệu, phụ kiện đi kèm và các vết xước/hư hỏng có sẵn làm căn cứ pháp lý tại Phụ lục 01
            </p>
          </div>

          <DataTable
            dataSource={inspections}
            rowKey="id"
            loading={loading}
            pagination={{ pageSize: 8 }}
            className="text-xs"
            columns={[
              {
                title: 'Ngày kiểm tra',
                dataIndex: 'inspectionDate',
                render: (d) => <span className="font-mono text-xs">{dayjs(d).format('DD/MM/YYYY HH:mm')}</span>,
              },
              {
                title: 'Hồ sơ & Chủ xe',
                render: (_, i) => (
                  <div>
                    <div className="font-mono font-medium text-stone-800">{i.registrationCode}</div>
                    <div className="text-xs text-stone-500">{i.ownerName}</div>
                  </div>
                ),
              },
              {
                title: 'Phương tiện',
                render: (_, i) => (
                  <div>
                    <span className="font-mono font-medium text-stone-700 bg-stone-50 px-1.5 py-0.5 rounded">{i.licensePlate}</span>
                    <div className="text-xs text-stone-600 mt-0.5">{i.vehicleTitle}</div>
                  </div>
                ),
              },
              {
                title: 'ODO & Nhiên liệu nhận',
                render: (_, i) => (
                  <div className="text-xs font-mono">
                    <div>{i.actualOdometerKm?.toLocaleString('vi-VN')} km</div>
                    <div className="text-stone-500">Xăng/Pin: {i.actualFuelPercent}%</div>
                  </div>
                ),
              },
              {
                title: 'Vết xước / Hư hỏng sẵn có & Phụ kiện (Phụ lục 01)',
                render: (_, i) => (
                  <div className="max-w-md text-xs space-y-0.5">
                    <div><strong>Hiện trạng sẵn có:</strong> {i.existingScratchesAndDamages || i.exteriorStatus}</div>
                    <div className="text-stone-500"><strong>Phụ kiện:</strong> {i.includedAccessories || 'Đầy đủ theo xe'}</div>
                  </div>
                ),
              },
              {
                title: 'Người kiểm định',
                dataIndex: 'inspectorName',
              },
              {
                title: 'Kết luận',
                render: (_, i) =>
                  i.isPassed ? <Tag color="green" className="font-medium">Đạt</Tag> : <Tag color="red" className="font-medium">Không đạt</Tag>,
              },
            ]}
          />
        </div>
      )}

      {/* =====================================================================
          PHÂN HỆ 4: HỢP ĐỒNG HỢP TÁC & 05 PHỤ LỤC
          ===================================================================== */}
      {activeSection === 'pg-contracts' && (
        <PartnerContractsTab
          portalRole={portalRole}
          currentUser={currentUser}
          onRefreshFleet={() => {
            loadGovernanceData();
            onRefreshParentData();
          }}
        />
      )}

      {/* =====================================================================
          PHÂN HỆ 5: XE ĐỐI TÁC & QUẢN LÝ KHAI THÁC
          ===================================================================== */}
      {activeSection === 'pg-vehicles' && (
        <div className="bg-white p-6 rounded-lg border border-stone-200 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-medium text-stone-900">Đội xe đối tác & Điều kiện đưa vào khai thác ({partnerVehiclesOnly.length} xe)</h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Quy tắc Mục 2.7: Xe đối tác chỉ hiển thị cho khách đặt thuê trên Website khi Hợp đồng đang ở trạng thái <code>DANG_HIEU_LUC</code>, trong thời hạn hợp lệ và trạng thái vật lý là <code>SAN_SANG (Available)</code>.
              </p>
            </div>
            <Button
              danger
              icon={<ShieldAlert size={14} />}
              className="font-medium text-xs"
              onClick={() => setIncidentModalOpen(true)}
            >
              Ghi nhận & Thông báo Sự cố / Phạt nguội (Điều 7)
            </Button>
          </div>

          <DataTable
            dataSource={partnerVehiclesOnly}
            rowKey="id"
            pagination={{ pageSize: 10 }}
            className="text-xs"
            columns={[
              {
                title: 'Biển số & Dòng xe',
                render: (_, v) => (
                  <div>
                    <span className="font-mono font-medium text-stone-700 bg-stone-50 px-2 py-0.5 rounded border border-stone-200">{v.licensePlate}</span>
                    <div className="font-medium text-stone-900 mt-1">{v.make} {v.model} ({v.year})</div>
                  </div>
                ),
              },
              {
                title: 'Chủ xe sở hữu',
                dataIndex: 'partnerName',
                render: (name) => <span className="font-semibold text-stone-800">{name || 'Đối tác Mỹ Hào'}</span>,
              },
              {
                title: 'Giá thuê hiện hành',
                dataIndex: 'dailyRate',
                render: (r) => <span className="font-mono font-medium text-brand-700">{r?.toLocaleString('vi-VN')} đ/ngày</span>,
              },
              {
                title: 'ODO hiện tại',
                dataIndex: 'currentOdometerKm',
                render: (odo) => <span className="font-mono">{odo?.toLocaleString('vi-VN')} km</span>,
              },
              {
                title: 'Số chuyến đã khai thác',
                render: (_, v) => {
                  const count = rentals.filter((r) => r.vehicleId === v.id && r.status === 'Completed').length;
                  return <Tag color="default">{count} đơn hoàn thành</Tag>;
                },
              },
              {
                title: 'Giấy tờ xe',
                render: (_, v) => {
                  if (!vehicleDocs) return 'Chưa tải được';
                  const bad = badPapers(v.id);
                  return bad.length === 0 ? 'Còn hạn' : <span className="text-red-700">Thiếu hoặc hết hạn: {bad.map((t) => DOC_TYPE_LABEL[t]).join(', ')}</span>;
                },
              },
              {
                title: 'Trạng thái',
                render: (_, v) => (
                  <div>
                    <div>{physicalStatusLabel(v.physicalStatus)}</div>
                    {v.physicalStatus === 'Available' && vehicleDocs && badPapers(v.id).length > 0 && <div className="text-red-700">Chưa nhận khách vì giấy tờ</div>}
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* =====================================================================
          PHÂN HỆ 6: ĐỐI SOÁT CHỦ XE (BẢNG KÊ TỪNG ĐƠN & CHỨNG TỪ KHẤU TRỪ)
          ===================================================================== */}
      {activeSection === 'pg-settlements' && (
        <div className="bg-white p-6 rounded-lg border border-stone-200 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-medium text-stone-900">Bảng đối soát chủ xe</h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Kê từng đơn đã hoàn tất (không gồm tiền cọc) và chứng từ của từng khoản khấu trừ (Điều 8 hợp đồng hợp tác). Bảng đã chốt không sửa trực tiếp.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button className="text-xs" onClick={() => reportsApi.exportSettlements().catch(() => message.error('Không xuất được tệp.'))}>Xuất Excel</Button>
              <Button
                type="primary"
                icon={<Plus size={14} />}
                className="bg-brand-600 hover:bg-brand-500 font-medium text-xs"
                onClick={() => setCreateStOpen(true)}
              >
                Lập bảng đối soát kỳ mới
              </Button>
            </div>
          </div>

          <DataTable
            dataSource={allSettlements}
            rowKey="id"
            loading={loading}
            pagination={{ pageSize: 8 }}
            className="text-xs"
            scroll={{ x: 1100 }}
            columns={[
              {
                title: 'Mã đối soát & Kỳ',
                fixed: 'left' as const,
                width: 170,
                render: (_, s) => (
                  <div>
                    <div className="font-mono font-medium text-stone-900 flex items-center gap-1">
                      {s.settlementCode}
                      {s.isLocked && <Lock size={11} className="text-brand-700" />}
                    </div>
                    <div className="text-xs text-stone-500">
                      {dayjs(s.periodStartDate).format('DD/MM/YYYY')} → {dayjs(s.periodEndDate).format('DD/MM/YYYY')} ({s.tripCount || 0} đơn)
                    </div>
                  </div>
                ),
              },
              {
                title: 'Chủ xe',
                dataIndex: 'partnerName',
                render: (n) => <span className="font-medium text-stone-800">{n}</span>,
              },
              {
                title: 'DT thuê đủ ĐK chia',
                dataIndex: 'totalRentalRevenue',
                render: (v) => <span className="font-mono font-semibold">{(v || 0).toLocaleString('vi-VN')} đ</span>,
              },
              {
                title: 'Phần Cơ sở / Phần Chủ xe',
                render: (_, s) => (
                  <div className="text-xs font-mono">
                    <div className="text-stone-500">Cơ sở: {(s.companyPortion || 0).toLocaleString('vi-VN')} đ</div>
                    <div className="font-medium text-brand-700">Chủ xe ({s.revenueShareRate}%): {(s.sharedAmount || 0).toLocaleString('vi-VN')} đ</div>
                  </div>
                ),
              },
              {
                title: 'Khấu trừ / Tạm ứng / Điều chỉnh',
                render: (_, s) => (
                  <div className="text-xs font-mono">
                    <div className="text-red-600">Khấu trừ HĐ: -{(s.deductions || 0).toLocaleString('vi-VN')} đ</div>
                    {s.advanceAmount > 0 && <div className="text-amber-700">Tạm ứng: -{s.advanceAmount.toLocaleString('vi-VN')} đ</div>}
                    {s.priorAdjustmentAmount !== 0 && (
                      <div className="text-stone-700">ĐC kỳ trước: {s.priorAdjustmentAmount > 0 ? '+' : ''}{s.priorAdjustmentAmount.toLocaleString('vi-VN')} đ</div>
                    )}
                  </div>
                ),
              },
              {
                title: 'Còn phải thanh toán',
                dataIndex: 'netPayableAmount',
                render: (v) => <span className="font-mono font-medium text-brand-700 text-sm">{(v || 0).toLocaleString('vi-VN')} đ</span>,
              },
              {
                title: 'Trạng thái',
                render: (_, s) =>
                  s.status === 'Draft' ? (
                    <Tag color="gold">Đã gửi chủ xe (Chờ chốt)</Tag>
                  ) : s.status === 'Confirmed' ? (
                    <Tag color="default" className="font-medium">Đã chốt & Khóa sổ</Tag>
                  ) : s.status === 'Cancelled' ? (
                    <Tag color="default" className="text-stone-500">Đã huỷ</Tag>
                  ) : (
                    <Tag color="green" className="font-medium">Đã thanh toán</Tag>
                  ),
              },
              {
                title: 'Thao tác',
                render: (_, s) => (
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="small"
                      className="text-xs"
                      onClick={() => {
                        setSelectedSettlement(s);
                        setDetailStOpen(true);
                      }}
                    >
                      Bảng kê đơn
                    </Button>
                    {portalRole === 'ADMIN' && s.status === 'Draft' && (
                      <Button
                        size="small"
                        type="primary"
                        className="bg-stone-600 text-xs font-semibold"
                        onClick={() => {
                          setSelectedSettlement(s);
                          setConfirmStOpen(true);
                        }}
                      >
                        Chốt khóa sổ
                      </Button>
                    )}
                    {portalRole === 'ADMIN' && (s.status === 'Draft' || s.status === 'Confirmed') && (
                      <Button size="small" danger className="text-xs" onClick={() => handleCancelSettlement(s)}>
                        Huỷ
                      </Button>
                    )}
                    {portalRole === 'ADMIN' && s.status === 'Confirmed' && (
                      <Button
                        size="small"
                        type="primary"
                        className="bg-brand-600 text-xs font-semibold"
                        onClick={() => {
                          setSelectedSettlement(s);
                          setPayForm({ ...payForm, receiptReference: '', notes: '' });
                          setPayModalOpen(true);
                        }}
                      >
                        Thanh toán
                      </Button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* =====================================================================
          PHÂN HỆ 7: THANH TOÁN CHỦ XE & LƯU TRỮ CHỨNG TỪ UNC
          ===================================================================== */}
      {activeSection === 'pg-payments' && (
        <div className="bg-white p-6 rounded-lg border border-stone-200 shadow-xs space-y-4">
          <div>
            <h2 className="text-lg font-medium text-stone-900">Quản lý chi trả thanh toán chủ xe & Chứng từ ngân hàng</h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Theo dõi các bảng đối soát đã chốt chờ thanh toán và lịch sử ủy nhiệm chi (UNC) / phiếu chi đã hoàn tất. Hệ thống bắt buộc có mã giao dịch mới cho phép xác nhận Đã thanh toán.
            </p>
          </div>

          <DataTable
            dataSource={allSettlements.filter((s) => s.status === 'Confirmed' || s.status === 'Paid')}
            rowKey="id"
            loading={loading}
            pagination={{ pageSize: 8 }}
            className="text-xs"
            columns={[
              {
                title: 'Mã kỳ đối soát',
                dataIndex: 'settlementCode',
                render: (c) => <span className="font-mono font-medium text-stone-900">{c}</span>,
              },
              {
                title: 'Chủ xe & Tài khoản thụ hưởng',
                render: (_, s) => (
                  <div>
                    <div className="font-medium text-stone-900">{s.partnerName}</div>
                    <div className="text-xs text-stone-500 font-mono">STK: {s.bankAccountNumber} ({s.bankName})</div>
                  </div>
                ),
              },
              {
                title: 'Số tiền thanh toán',
                dataIndex: 'netPayableAmount',
                render: (v) => <span className="font-mono font-medium text-brand-700 text-sm">{(v || 0).toLocaleString('vi-VN')} đ</span>,
              },
              {
                title: 'Phương thức & Mã chứng từ UNC',
                render: (_, s) =>
                  s.paymentReceiptReference ? (
                    <div>
                      <div className="font-mono font-medium text-brand-800">{s.paymentReceiptReference}</div>
                      <div className="text-xs text-stone-500">{s.paymentMethodName} • {dayjs(s.paidAt).format('DD/MM/YYYY HH:mm')}</div>
                    </div>
                  ) : (
                    <span className="text-amber-600 font-semibold">Chờ giải ngân & nhập mã UNC</span>
                  ),
              },
              {
                title: 'Kiểm soát phê duyệt',
                render: (_, s) => (
                  <div className="text-xs text-stone-600">
                    <div>Lập: {s.createdByName}</div>
                    {s.confirmedByName && <div>Duyệt chốt: {s.confirmedByName}</div>}
                  </div>
                ),
              },
              {
                title: 'Thao tác',
                render: (_, s) =>
                  s.status === 'Paid' ? (
                    <Tag color="green" className="font-medium">Đã chi trả</Tag>
                  ) : portalRole === 'ADMIN' ? (
                    <Button
                      type="primary"
                      size="small"
                      className="bg-brand-600 font-medium text-xs"
                      onClick={() => {
                        setSelectedSettlement(s);
                        setPayForm({ ...payForm, receiptReference: '', notes: '' });
                        setPayModalOpen(true);
                      }}
                    >
                      Xác nhận chuyển khoản & Lưu UNC
                    </Button>
                  ) : (
                    <Tag color="default">Chờ Admin giải ngân</Tag>
                  ),
              },
            ]}
          />
        </div>
      )}

      {/* =====================================================================
          PHÂN HỆ 8: LỊCH SỬ XỬ LÝ, SỰ CỐ XE & GIẢI QUYẾT KHIẾU NẠI (ĐIỀU 7, 9, 12)
          ===================================================================== */}
      {activeSection === 'pg-disputes' && (
        <div className="bg-white p-6 rounded-lg border border-stone-200 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-medium text-stone-900">Khiếu nại đối soát, Hồ sơ sự cố & Nhật ký kiểm toán bất biến</h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Ghi nhận phản hồi đối soát (tạm treo khoản tranh chấp, vẫn chi trả khoản không tranh chấp đúng hạn), biên bản tai nạn/phạt nguội và lịch sử ai đã sửa gì, lúc nào.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="small"
                icon={<AlertTriangle size={13} />}
                className="border-amber-500 text-amber-700 font-semibold text-xs"
                onClick={() => setIncidentModalOpen(true)}
              >
                + Báo cáo Tai nạn / Phạt nguội
              </Button>
              <Button
                type="primary"
                size="small"
                icon={<Plus size={13} />}
                className="bg-stone-600 font-semibold text-xs"
                onClick={() => setDisputeModalOpen(true)}
              >
                + Ghi nhận Khiếu nại / Thắc mắc chủ xe
              </Button>
            </div>
          </div>

          <Tabs
            defaultActiveKey="disputes-tab"
            items={[
              {
                key: 'disputes-tab',
                label: `Khiếu nại & Biên bản thống nhất (${disputes.length})`,
                children: (
                  <DataTable
                    dataSource={disputes}
                    rowKey="id"
                    pagination={{ pageSize: 6 }}
                    className="text-xs"
                    columns={[
                      {
                        title: 'Mã KN',
                        dataIndex: 'disputeCode',
                        render: (c) => <span className="font-mono font-medium">{c}</span>,
                      },
                      {
                        title: 'Chủ xe & Kỳ đối soát',
                        render: (_, d) => (
                          <div>
                            <div className="font-medium">{d.partnerName}</div>
                            {d.settlementCode && <div className="text-xs font-mono text-stone-500">{d.settlementCode}</div>}
                          </div>
                        ),
                      },
                      {
                        title: 'Nội dung chủ xe phản hồi',
                        render: (_, d) => (
                          <div className="max-w-md">
                            <div className="font-medium text-stone-900">{d.title}</div>
                            <div className="text-xs text-stone-600">{d.ownerReason}</div>
                            {d.resolutionMinutes && (
                              <div className="text-xs text-brand-700 mt-1 bg-brand-50 p-1.5 rounded">
                                <strong>Biên bản giải quyết:</strong> {d.resolutionMinutes}
                              </div>
                            )}
                          </div>
                        ),
                      },
                      {
                        title: 'Khoản tranh chấp',
                        dataIndex: 'disputedAmount',
                        render: (v) => <span className="font-mono font-medium text-amber-700">{(v || 0).toLocaleString('vi-VN')} đ</span>,
                      },
                      {
                        title: 'Trạng thái',
                        dataIndex: 'status',
                        render: (st) =>
                          st === 'Open' ? (
                            <Tag color="gold">Đang đối chiếu chứng từ</Tag>
                          ) : st === 'ResolvedAgreed' ? (
                            <Tag color="green">Đã lập biên bản thống nhất</Tag>
                          ) : (
                            <Tag color="red">{st}</Tag>
                          ),
                      },
                      {
                        title: 'Xử lý (Điều 12)',
                        render: (_, d) =>
                          d.status === 'Open' && portalRole === 'ADMIN' ? (
                            <Button
                              size="small"
                              type="primary"
                              className="bg-brand-600 text-xs font-semibold"
                              onClick={() => {
                                setSelectedDispute(d);
                                setResolveForm({
                                  isAgreed: true,
                                  facilityResponse: 'Đã xuất trình hóa đơn gốc Gara & hình ảnh bàn giao đối chiếu cùng chủ xe.',
                                  resolutionMinutes: 'Hai bên thống nhất số liệu đối chiếu; khoản điều chỉnh (nếu có) kết chuyển vào kỳ đối soát tiếp theo.',
                                  agreedAdjustmentNextPeriod: 0,
                                });
                                setResolveModalOpen(true);
                              }}
                            >
                              Lập biên bản giải quyết
                            </Button>
                          ) : (
                            <span className="text-xs text-stone-400">Đã lưu hồ sơ</span>
                          ),
                      },
                    ]}
                  />
                ),
              },
              {
                key: 'incidents-tab',
                label: `Sự cố, Tai nạn & Phạt nguội Điều 7 (${incidents.length})`,
                children: (
                  <DataTable
                    dataSource={incidents}
                    rowKey="id"
                    pagination={{ pageSize: 6 }}
                    className="text-xs"
                    columns={[
                      { title: 'Mã sự cố', dataIndex: 'incidentCode', render: (c) => <span className="font-mono font-medium">{c}</span> },
                      { title: 'Xe & Chủ xe', render: (_, i) => <div><strong className="font-mono text-stone-700">{i.licensePlate}</strong><div className="text-xs text-stone-500">{i.partnerName}</div></div> },
                      { title: 'Loại sự cố', dataIndex: 'incidentType', render: (t) => <Tag color="gold">{t}</Tag> },
                      { title: 'Diễn biến & Bằng chứng', render: (_, i) => <div className="max-w-md"><div>{i.summary}</div><div className="text-xs text-stone-500">Chứng cứ: {i.evidenceReference}</div></div> },
                      { title: 'Bên chịu trách nhiệm', dataIndex: 'responsibleParty', render: (r) => <Tag color="default">{r}</Tag> },
                      { title: 'Đã báo chủ xe (≤ 4h)', dataIndex: 'ownerNotifiedAt', render: (d) => d ? <Tag color="green">Đã thông báo ({dayjs(d).format('DD/MM HH:mm')})</Tag> : <Tag color="red">Chưa báo</Tag> },
                    ]}
                  />
                ),
              },
              {
                key: 'audit-tab',
                label: `Nhật ký lịch sử xử lý Audit Log (${auditLogs.length})`,
                children: (
                  <DataTable
                    dataSource={auditLogs}
                    rowKey="id"
                    pagination={{ pageSize: 8 }}
                    className="text-xs"
                    columns={[
                      { title: 'Thời điểm', dataIndex: 'timestamp', render: (t) => <span className="font-mono text-xs">{dayjs(t).format('DD/MM/YYYY HH:mm:ss')}</span> },
                      { title: 'Người thực hiện', render: (_, a) => <div><span className="font-medium">{a.actorName}</span> <Tag className="ml-1 text-xs">{a.actorRole}</Tag></div> },
                      { title: 'Hành động', dataIndex: 'action', render: (act) => <Tag color="default" className="font-mono text-xs">{act}</Tag> },
                      { title: 'Đối tượng', render: (_, a) => <span className="font-mono text-xs">{a.entityName} #{a.entityId}</span> },
                      { title: 'Dữ liệu thay đổi & Bằng chứng', dataIndex: 'newValues', render: (v) => <div className="max-w-md truncate font-mono text-xs text-stone-600" title={v}>{v}</div> },
                    ]}
                  />
                ),
              },
            ].filter((t) => portalRole === 'ADMIN' || t.key !== 'audit-tab')}
          />
        </div>
      )}

      {/* =====================================================================
          MODAL HỒ SƠ 360° CHỦ XE (7 TẦNG TRUY VẾT MINH BẠCH)
          ===================================================================== */}
      <Modal
        title={
          <div className="flex items-center gap-2">
            <span className="font-medium text-stone-900 text-base">
              Hồ sơ liên kết chuỗi 360° Chủ Xe: {owner360Data?.owner?.fullName}
            </span>
            <Tag color="green">7 Tầng truy vết chống tranh chấp</Tag>
          </div>
        }
        open={owner360Open}
        onCancel={() => setOwner360Open(false)}
        footer={null}
        width={980}
      >
        {owner360Loading ? (
          <div className="py-12 text-center text-xs text-stone-500">Đang tổng hợp chuỗi dữ liệu 360°...</div>
        ) : owner360Data ? (
          <div className="space-y-4 py-2 text-xs max-h-[76vh] overflow-y-auto pr-2">
            {/* Interactive 7-Node Connected Chain (Mục 7: Chủ xe -> Xe đối tác -> Hợp đồng -> Đơn thuê -> Doanh thu -> Đối soát -> Thanh toán) */}
            <div className="p-3 rounded-lg bg-stone-900 text-white space-y-2">
              <div className="text-xs text-brand-400 font-medium">
                Chuỗi liên kết dữ liệu toàn trình của Chủ xe (Bấm vào từng mắt xích để tra cứu ngay):
              </div>
              <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setActive360Tab('360-explain')}
                  className="px-2.5 py-1 rounded-lg bg-brand-600/30 border border-brand-400 text-brand-200 font-medium cursor-pointer hover:bg-brand-600/50"
                >
                  Chủ xe ({owner360Data.owner.fullName})
                </button>
                <ChevronRight size={13} className="text-stone-400" />
                <button
                  type="button"
                  onClick={() => setActive360Tab('360-contracts')}
                  className="px-2.5 py-1 rounded-lg bg-stone-800 border border-stone-700 text-white font-semibold cursor-pointer hover:border-brand-400"
                >
                  Xe đối tác ({owner360Data.vehicles?.length || 0} xe)
                </button>
                <ChevronRight size={13} className="text-stone-400" />
                <button
                  type="button"
                  onClick={() => setActive360Tab('360-contracts')}
                  className="px-2.5 py-1 rounded-lg bg-stone-800 border border-stone-700 text-white font-semibold cursor-pointer hover:border-brand-400"
                >
                  Hợp đồng ({owner360Data.contracts?.length || 0} HĐ)
                </button>
                <ChevronRight size={13} className="text-stone-400" />
                <button
                  type="button"
                  onClick={() => setActive360Tab('360-rentals')}
                  className="px-2.5 py-1 rounded-lg bg-stone-800 border border-stone-700 text-white font-semibold cursor-pointer hover:border-brand-400"
                >
                  Đơn thuê ({owner360Data.rentals?.length || 0} đơn)
                </button>
                {portalRole === 'ADMIN' && (<>
                <ChevronRight size={13} className="text-stone-400" />
                <button
                  type="button"
                  onClick={() => setActive360Tab('360-rentals')}
                  className="px-2.5 py-1 rounded-lg bg-stone-800 border border-stone-700 text-brand-300 font-medium cursor-pointer hover:border-brand-400"
                >
                  Doanh thu ({(owner360Data.financialChainSummary?.totalEligibleRentalRevenue || 0).toLocaleString('vi-VN')}đ)
                </button>
                <ChevronRight size={13} className="text-stone-400" />
                <button
                  type="button"
                  onClick={() => setActive360Tab('360-explain')}
                  className="px-2.5 py-1 rounded-lg bg-stone-800 border border-stone-700 text-stone-300 font-semibold cursor-pointer hover:border-brand-400"
                >
                  Đối soát ({owner360Data.settlements?.length || 0} kỳ)
                </button>
                <ChevronRight size={13} className="text-stone-400" />
                <button
                  type="button"
                  onClick={() => setActive360Tab('360-settlements')}
                  className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400 text-amber-300 font-medium cursor-pointer hover:bg-amber-500/30"
                >
                  Thanh toán ({(owner360Data.financialChainSummary?.totalPaidToOwner || 0).toLocaleString('vi-VN')}đ)
                </button></>)}
              </div>
            </div>

            {/* Thông tin pháp lý & tài khoản Chủ xe (Phân hệ Chủ xe đối tác) */}
            <div className="p-3 rounded-lg bg-stone-50 border border-stone-200 grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
              <div>
                <span className="text-stone-500">Chủ xe & Giấy tờ định danh:</span>
                <div className="font-medium text-stone-900">{owner360Data.owner.fullName} • CCCD: <span className="font-mono">{owner360Data.owner.citizenId}</span></div>
                <div className="text-stone-600">SĐT: <span className="font-mono">{owner360Data.owner.phoneNumber}</span></div>
              </div>
              <div>
                <span className="text-stone-500">Địa chỉ thường trú / liên hệ:</span>
                <div className="font-semibold text-stone-800">{owner360Data.owner.address || 'TX. Mỹ Hào, Hưng Yên'}</div>
                <div className="text-stone-500">Hợp tác từ: {dayjs(owner360Data.owner.createdAt).format('DD/MM/YYYY')}</div>
              </div>
              <div>
                <span className="text-stone-500">Tài khoản thụ hưởng đối soát:</span>
                <div className="font-mono font-medium text-brand-800">{owner360Data.owner.bankAccountNumber}</div>
                <div className="text-stone-600">{owner360Data.owner.bankName} ({owner360Data.owner.bankBranch})</div>
              </div>
            </div>

            {/* Số tiền chia cho chủ xe chỉ Admin xem */}
            {portalRole === 'ADMIN' && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg bg-stone-50 border border-stone-200">
                <div className="text-stone-500 text-xs">Tổng tiền thuê đủ ĐK chia</div>
                <div className="text-base font-medium text-stone-900 font-mono mt-0.5">
                  {(owner360Data.financialChainSummary?.totalEligibleRentalRevenue || 0).toLocaleString('vi-VN')} đ
                </div>
                <div className="text-xs text-stone-400">Đã loại trừ {(owner360Data.financialChainSummary?.totalExcludedDeposits || 0).toLocaleString('vi-VN')}đ tiền cọc</div>
              </div>
              <div className="p-3 rounded-lg bg-brand-50 border border-brand-200">
                <div className="text-brand-800 text-xs font-semibold">Phần chủ xe được hưởng</div>
                <div className="text-base font-medium text-brand-700 font-mono mt-0.5">
                  {(owner360Data.financialChainSummary?.totalOwnerGrossShare || 0).toLocaleString('vi-VN')} đ
                </div>
                <div className="text-xs text-brand-600">Tính theo snapshot từng đơn thuê</div>
              </div>
              <div className="p-3 rounded-lg bg-red-50 border border-red-200">
                <div className="text-red-800 text-xs font-semibold">Tổng khấu trừ có chứng từ</div>
                <div className="text-base font-medium text-red-700 font-mono mt-0.5">
                  {(owner360Data.financialChainSummary?.totalDeductions || 0).toLocaleString('vi-VN')} đ
                </div>
                <div className="text-xs text-red-500">Theo Phụ lục 03 & hóa đơn</div>
              </div>
              <div className="p-3 rounded-lg bg-stone-50 border border-stone-200">
                <div className="text-stone-800 text-xs font-semibold">Thực tế đã giải ngân</div>
                <div className="text-base font-medium text-stone-700 font-mono mt-0.5">
                  {(owner360Data.financialChainSummary?.totalPaidToOwner || 0).toLocaleString('vi-VN')} đ
                </div>
                <div className="text-xs text-stone-600">STK: {owner360Data.owner.bankAccountNumber}</div>
              </div>
            </div>)}

            <Tabs
              activeKey={active360Tab}
              onChange={setActive360Tab}
              items={[
                {
                  key: '360-explain',
                  label: 'Giải trình kỳ đối soát ("Tại sao tháng này nhận số tiền này?")',
                  children: (() => {
                    const sts = owner360Data.settlements || [];
                    const currentSt = sts.find((x: any) => x.id === selectedExplainStId) || sts[0];
                    if (!currentSt) {
                      return (
                        <div className="p-6 text-center text-stone-500 bg-stone-50 rounded-lg border border-stone-200">
                          Chủ xe chưa phát sinh kỳ đối soát nào. Các đơn thuê hoàn thành sẽ được tổng hợp vào đầu kỳ đối soát hàng tháng.
                        </div>
                      );
                    }
                    return (
                      <div className="space-y-3.5">
                        <div className="p-3 rounded-lg bg-brand-50 border border-brand-200 flex flex-col md:flex-row md:items-center justify-between gap-2">
                          <div>
                            <div className="font-medium text-brand-950 text-xs">
                              Phiếu giải trình thu nhập chủ xe — Trả lời câu hỏi: “Tại sao kỳ này tôi nhận được {(currentSt.netPayableAmount || 0).toLocaleString('vi-VN')} đ?”
                            </div>
                            <div className="text-xs text-brand-800">
                              Chỉ rõ từng đơn thuê, khoản thu thực tế, tỷ lệ chia theo hợp đồng, từng khoản khấu trừ kèm hóa đơn và mã chứng từ thanh toán UNC.
                            </div>
                          </div>
                          <Select
                            value={currentSt.id}
                            onChange={(v) => setSelectedExplainStId(v)}
                            className="w-64 text-xs"
                            options={sts.map((s: any) => ({
                              value: s.id,
                              label: `${s.settlementCode} (${dayjs(s.periodStartDate).format('MM/YYYY')}) — ${(s.netPayableAmount || 0).toLocaleString('vi-VN')}đ`,
                            }))}
                          />
                        </div>

                        {/* Bước 1: Từng đơn thuê cấu thành doanh thu kỳ này */}
                        <div className="p-3 rounded-lg border border-stone-200 bg-white space-y-1.5">
                          <div className="font-medium text-stone-900">
                            1. Từng đơn thuê hoàn thành trong kỳ & Tỷ lệ phân chia đã chốt ({currentSt.details?.length || 0} đơn):
                          </div>
                          <DataTable
                            size="small"
                            dataSource={currentSt.details || []}
                            rowKey="id"
                            pagination={false}
                            locale={{ emptyText: 'Kỳ này là bút toán chi phí/điều chỉnh riêng, không có đơn thuê mới' }}
                            columns={[
                              { title: 'Mã đơn thuê', dataIndex: 'bookingCode', render: (c) => <span className="font-mono font-medium text-stone-900">{c}</span> },
                              { title: 'Xe khai thác', dataIndex: 'licensePlate', render: (p) => <Tag color="default" className="font-mono m-0">{p}</Tag> },
                              { title: 'Khoản thu đủ ĐK chia', dataIndex: 'rentalRevenue', render: (v) => <span className="font-mono font-semibold">{(v || 0).toLocaleString('vi-VN')} đ</span> },
                              { title: 'Phần Chủ xe hưởng', dataIndex: 'sharedAmount', render: (v) => <span className="font-mono font-medium text-brand-700">{(v || 0).toLocaleString('vi-VN')} đ</span> },
                              { title: 'Căn cứ Hợp đồng & Tỷ lệ chia (Loại trừ cọc)', dataIndex: 'notes', render: (n) => <span className="text-xs text-stone-600">{n}</span> },
                            ]}
                          />
                        </div>

                        {/* Bước 2: Từng khoản khấu trừ kèm hóa đơn/chứng từ */}
                        <div className="p-3 rounded-lg border border-stone-200 bg-white space-y-1.5">
                          <div className="font-medium text-stone-900">
                            2. Các khoản khấu trừ chi phí hợp lệ & Hóa đơn chứng từ gốc ({currentSt.deductionItems?.length || 0} khoản):
                          </div>
                          <DataTable
                            size="small"
                            dataSource={currentSt.deductionItems || []}
                            rowKey="id"
                            pagination={false}
                            locale={{ emptyText: 'Không có khoản khấu trừ chi phí nào trong kỳ' }}
                            columns={[
                              { title: 'Loại chi phí', dataIndex: 'category' },
                              { title: 'Nội dung chi phí', dataIndex: 'description' },
                              { title: 'Căn cứ Điều khoản Hợp đồng', dataIndex: 'contractualBasis' },
                              { title: 'Mã hóa đơn / Chứng từ', dataIndex: 'voucherReference', render: (v) => <Tag color="gold" className="font-mono m-0">{v}</Tag> },
                              { title: 'Số tiền khấu trừ', dataIndex: 'amount', render: (v) => <span className="font-mono font-medium text-red-600">-{(v || 0).toLocaleString('vi-VN')} đ</span> },
                            ]}
                          />
                        </div>

                        {/* Bước 3: Bảng tổng hợp dòng tiền & Chứng từ thanh toán UNC */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div className="p-3 rounded-lg bg-stone-50 border border-stone-200 space-y-1 text-xs">
                            <div className="font-medium text-stone-900 mb-1">3. Công thức đối chiếu ra số tiền thực nhận:</div>
                            <div className="flex justify-between"><span>• Tổng tiền thuê đủ điều kiện tính chia:</span><strong className="font-mono">{(currentSt.totalRentalRevenue || 0).toLocaleString('vi-VN')} đ</strong></div>
                            <div className="flex justify-between"><span>• Phần Cơ sở hưởng ({100 - (currentSt.revenueShareRate || 70)}%):</span><span className="font-mono">{((currentSt.totalRentalRevenue || 0) - (currentSt.sharedAmount || 0)).toLocaleString('vi-VN')} đ</span></div>
                            <div className="flex justify-between text-brand-800"><span>• Phần Chủ xe được hưởng ({currentSt.revenueShareRate}%):</span><strong className="font-mono">+{(currentSt.sharedAmount || 0).toLocaleString('vi-VN')} đ</strong></div>
                            {(currentSt.damageCompensationAmount || 0) > 0 && (
                              <div className="flex justify-between text-brand-800"><span>• Bồi thường hư hỏng thu của khách:</span><strong className="font-mono">+{(currentSt.damageCompensationAmount || 0).toLocaleString('vi-VN')} đ</strong></div>
                            )}
                            <div className="flex justify-between text-red-600"><span>• Trừ chi phí hợp lệ có chứng từ:</span><span className="font-mono">-{(currentSt.deductions || 0).toLocaleString('vi-VN')} đ</span></div>
                            <div className="flex justify-between text-amber-700"><span>• Trừ khoản đã tạm ứng trong kỳ:</span><span className="font-mono">-{(currentSt.advanceAmount || 0).toLocaleString('vi-VN')} đ</span></div>
                            {currentSt.priorAdjustmentAmount !== 0 && (
                              <div className="flex justify-between text-stone-700"><span>• Bút toán điều chỉnh kỳ trước:</span><span className="font-mono">{currentSt.priorAdjustmentAmount > 0 ? '+' : ''}{(currentSt.priorAdjustmentAmount || 0).toLocaleString('vi-VN')} đ</span></div>
                            )}
                            <div className="flex justify-between pt-1.5 border-t border-stone-300 text-xs font-medium text-brand-800">
                              <span>Số tiền chủ xe thực nhận</span>
                              <span className="font-mono">{(currentSt.netPayableAmount || 0).toLocaleString('vi-VN')} đ</span>
                            </div>
                          </div>

                          <div className="p-3 rounded-lg bg-stone-50/60 border border-stone-200 space-y-1.5 text-xs">
                            <div className="font-medium text-stone-950">4. Chứng từ Thanh toán & Bằng chứng Xác nhận Chủ xe:</div>
                            <div>• Trạng thái kỳ đối soát: <Tag color={currentSt.status === 'Paid' ? 'green' : 'blue'} className="font-medium">{currentSt.status === 'Paid' ? 'ĐÃ THANH TOÁN ĐỦ' : currentSt.status}</Tag></div>
                            <div>• Phương thức chi trả: <strong>{currentSt.paymentMethodName || 'Chuyển khoản ngân hàng'}</strong></div>
                            <div>• Mã giao dịch / Chứng từ UNC: {currentSt.paymentReceiptReference ? <Tag color="green" className="font-mono font-medium">{currentSt.paymentReceiptReference}</Tag> : <span className="text-amber-700 font-semibold">Chờ giải ngân</span>}</div>
                            {currentSt.paidAt && <div>• Thời điểm thanh toán: <strong>{dayjs(currentSt.paidAt).format('DD/MM/YYYY HH:mm')}</strong></div>}
                            <div>• Bằng chứng gửi & xác nhận của Chủ xe: <em className="text-stone-700">{currentSt.ownerConfirmationNote || 'Đã gửi bảng kê chi tiết ngày 04-05 hàng tháng'}</em></div>
                          </div>
                        </div>
                      </div>
                    );
                  })(),
                },
                {
                  key: '360-rentals',
                  label: `Từng Đơn thuê & Tỷ lệ Snapshot (${owner360Data.rentals?.length || 0})`,
                  children: (
                    <DataTable
                      size="small"
                      dataSource={owner360Data.rentals}
                      rowKey="id"
                      pagination={{ pageSize: 5 }}
                      columns={[
                        { title: 'Mã đơn', dataIndex: 'bookingCode', render: (c) => <span className="font-mono font-medium">{c}</span> },
                        { title: 'Xe & Hợp đồng', render: (_: any, r: any) => <div><div className="font-mono font-medium text-stone-700">{r.licensePlate}</div><div className="text-xs font-mono text-stone-500">{r.contractCode}</div></div> },
                        { title: 'Thời gian thuê', render: (_: any, r: any) => <span>{dayjs(r.startDate).format('DD/MM/YY')} → {dayjs(r.endDate).format('DD/MM/YY')}</span> },
                        { title: 'Tiền thuê thực thu', dataIndex: 'baseRentalFee', render: (v) => <span className="font-mono font-semibold">{(v || 0).toLocaleString('vi-VN')} đ</span> },
                        { title: 'Tiền cọc (Loại trừ)', dataIndex: 'depositAmount', render: (v) => <span className="font-mono text-stone-400">{(v || 0).toLocaleString('vi-VN')} đ</span> },
                        // Tỷ lệ chốt và phần chủ xe: máy chủ chỉ gửi cho quản trị
                        ...(currentUser?.role === 'Admin' ? [
                        { title: 'Tỷ lệ chốt', dataIndex: 'commissionRateSnapshot', render: (v: any) => <Tag color="default">{v}%</Tag> },
                        { title: 'Phần chủ xe', dataIndex: 'partnerShareAmount', render: (v: any) => <span className="font-mono font-medium text-brand-700">{(v || 0).toLocaleString('vi-VN')} đ</span> },
                        ] : []),
                        { title: 'Đối soát', dataIndex: 'isSettledWithPartner', render: (st) => st ? <Tag color="green">Đã đưa vào ĐS</Tag> : <Tag>Chờ kỳ ĐS</Tag> },
                      ]}
                    />
                  ),
                },
                {
                  key: '360-contracts',
                  label: `Hồ sơ & Bộ 05 Phụ lục riêng từng xe (${owner360Data.vehicles?.length || 0} xe)`,
                  children: (
                    <div className="space-y-3">
                      <Alert
                        type="info"
                        showIcon
                        title={`Mô hình 01 Hồ sơ Chủ xe (${owner360Data.owner?.fullName}) — Quản lý ${owner360Data.vehicles?.length || 0} Phương tiện & ${owner360Data.contracts?.length || 0} Bộ Phụ lục độc lập`}
                        description="Mỗi chiếc xe có thông tin nhận dạng, Biên bản bàn giao Phụ lục 01, Bảng giá Phụ lục 02 và Điều kiện khai thác riêng biệt; tuyệt đối không dùng một biên bản chung gây nhầm lẫn tình trạng hoặc thỏa thuận giữa các xe."
                      />
                      {(owner360Data.vehicles || []).map((v: any) => (
                        <div key={v.id} className="p-3.5 rounded-lg border border-stone-200 bg-white space-y-2 shadow-2xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-medium text-stone-700 bg-stone-50 px-2 py-0.5 rounded border border-stone-200 text-xs">
                                {v.licensePlate}
                              </span>
                              <span className="font-medium text-stone-900 text-xs">
                                {v.make} {v.model} ({v.year}) • Màu {v.color}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <Tag color="default" className="m-0 font-mono text-xs">{v.contractCode} (v{v.contractVersion || 1})</Tag>
                              <Tag color={v.physicalStatus === 'Available' ? 'green' : 'gold'} className="m-0 font-medium text-xs">{physicalStatusLabel(v.physicalStatus)}</Tag>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 bg-stone-50 p-2 rounded-lg border border-stone-100 text-xs">
                            <div>ODO & Nhiên liệu riêng:<div className="font-mono font-semibold">{(v.currentOdometerKm || 0).toLocaleString('vi-VN')} km • {v.fuelLevelPercent ?? 100}%</div></div>
                            <div>Giá thuê riêng (PL02):<div className="font-mono font-medium text-stone-900">{(v.agreedWeekdayRate || v.dailyRate || 0).toLocaleString('vi-VN')} đ/ngày</div></div>
                            <div>Tỷ lệ chia riêng (PL02):<div className="font-semibold text-brand-700">{v.commissionRate == null ? 'Chỉ quản trị xem' : `Chủ xe ${v.commissionRate}% / Cơ sở ${v.companyRate}%`}</div></div>
                            <div>Chế độ lưu giữ xe:<div className="font-medium">Giữ tại bãi cơ sở Mỹ Hào</div></div>
                            <div>Bảo dưỡng định kỳ:<div className="font-medium">{v.periodicMaintenancePayer === 'Facility' ? 'Cơ sở chịu' : 'Chủ xe chịu'}</div></div>
                          </div>

                          <div>
                            <div className="text-xs font-medium text-stone-700 mb-1">
                              Bộ {v.appendices?.length || 0} Phụ lục gắn riêng cho xe {v.licensePlate}:
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                              {(v.appendices || []).map((ap: any) => (
                                <div key={ap.id} className="px-2.5 py-1.5 rounded-lg bg-brand-50/50 border border-brand-200 flex items-center justify-between gap-2 text-xs">
                                  <span className="font-medium text-stone-800 truncate">{ap.title}</span>
                                  <Tag color="default" className="m-0 font-mono text-xs shrink-0">{ap.appendixCode}</Tag>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ),
                },
                {
                  key: '360-settlements',
                  label: `Kỳ Đối soát & Chứng từ UNC (${owner360Data.settlements?.length || 0})`,
                  children: (
                    <DataTable
                      size="small"
                      dataSource={owner360Data.settlements}
                      rowKey="id"
                      pagination={{ pageSize: 5 }}
                      columns={[
                        { title: 'Mã ĐS', dataIndex: 'settlementCode', render: (c) => <span className="font-mono font-medium">{c}</span> },
                        { title: 'DT tính chia', dataIndex: 'totalRentalRevenue', render: (v) => <span className="font-mono">{(v || 0).toLocaleString('vi-VN')} đ</span> },
                        { title: 'Phần chủ xe', dataIndex: 'sharedAmount', render: (v) => <span className="font-mono text-brand-700 font-semibold">{(v || 0).toLocaleString('vi-VN')} đ</span> },
                        { title: 'Khấu trừ HĐ', dataIndex: 'deductions', render: (v) => <span className="font-mono text-red-600">-{(v || 0).toLocaleString('vi-VN')} đ</span> },
                        { title: 'Thực nhận', dataIndex: 'netPayableAmount', render: (v) => <span className="font-mono font-medium">{(v || 0).toLocaleString('vi-VN')} đ</span> },
                        { title: 'Chứng từ thanh toán', dataIndex: 'paymentReceiptReference', render: (r) => r ? <Tag color="green" className="font-mono">{r}</Tag> : <Tag color="gold">Chưa giải ngân</Tag> },
                      ]}
                    />
                  ),
                },
              ].filter((t) => portalRole === 'ADMIN' || !['360-explain', '360-settlements'].includes(t.key))}
            />
          </div>
        ) : null}
      </Modal>

      {/* =====================================================================
          MODAL LẬP BẢNG ĐỐI SOÁT CHI TIẾT & CHỨNG TỪ KHẤU TRỪ (ĐIỀU 8 & MỤC 6)
          ===================================================================== */}
      <Modal
        title="Lập bảng đối soát doanh thu chủ xe (Bảng kê từng đơn & Chứng từ khấu trừ)"
        open={createStOpen}
        onCancel={() => setCreateStOpen(false)}
        onOk={handleCreateStructuredSettlement}
        okText={`Lập đối soát tháng ${dayjs(stForm.period + '-01').format('MM/YYYY')}`}
        cancelText="Hủy"
        width={680}
      >
        <div className="space-y-3 py-2 text-xs">
          <Alert
            type="info"
            showIcon
            title="Công thức chuẩn Điều 8: Còn phải thanh toán = Phần chủ xe hưởng - Chi phí hợp lệ có chứng từ - Đã tạm ứng + Điều chỉnh kỳ trước"
            description="Hệ thống tự động gom từng đơn thuê Hoàn thành chưa đối soát trong kỳ (dùng đúng tỷ lệ snapshot của từng đơn, loại trừ 100% tiền cọc)."
          />

          <div>
            <label className="block font-medium text-stone-700 mb-1">Chọn Chủ xe đối tác:</label>
            <Select
              className="w-full text-xs"
              placeholder="Chọn chủ xe..."
              value={stForm.partnerId}
              onChange={(v) => selectSettlementPartner(v)}
              options={partners.map((p) => ({
                value: p.id,
                label: `${p.fullName}${p.revenueSharePercentage != null ? ` — Tỷ lệ gốc ${p.revenueSharePercentage}%` : ''} (${p.vehicleCount || 0} xe)`,
              }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="st-period" className="block font-medium text-stone-700 mb-1">Tháng đối soát</label>
              <Input
                id="st-period"
                type="month"
                max={lastClosedMonth}
                value={stForm.period}
                onChange={(e) => setStForm({ ...stForm, period: e.target.value })}
                className="text-xs"
              />
              <div className="text-stone-500 mt-1">
                Gồm các đơn hoàn thành từ 01/{dayjs(stForm.period + '-01').format('MM/YYYY')} đến {dayjs(stForm.period + '-01').endOf('month').format('DD/MM/YYYY')}. Chỉ lập cho tháng đã kết thúc.
              </div>
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Đã tạm ứng trong kỳ (đ):</label>
              <Input type="number" min={0} value={stForm.advanceAmount} onChange={(e) => setStForm({ ...stForm, advanceAmount: Math.max(0, Number(e.target.value)) })} className="font-mono text-xs" />
              {stForm.advanceAmount > 0 && (
                <Input value={stForm.advanceVoucherRef} onChange={(e) => setStForm({ ...stForm, advanceVoucherRef: e.target.value })} placeholder="Số phiếu chi hoặc UNC tạm ứng" aria-label="Chứng từ tạm ứng" className="font-mono text-xs mt-1" />
              )}
            </div>
          </div>

          <div className="p-3 bg-amber-50/70 rounded-lg border border-amber-200 space-y-2">
            <div className="font-medium text-amber-950">Khoản khấu trừ chi phí chủ xe chịu (Bắt buộc căn cứ HĐ & mã chứng từ nếu Số tiền &gt; 0)</div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Loại chi phí:</label>
                <Select
                  className="w-full text-xs"
                  value={stForm.deductionCategory}
                  onChange={(v) => setStForm({ ...stForm, deductionCategory: v })}
                  options={[
                    { value: 1, label: maintenanceBlocked ? 'Bảo dưỡng định kỳ (hợp đồng ghi cơ sở chịu)' : 'Bảo dưỡng định kỳ (chủ xe chịu)', disabled: maintenanceBlocked },
                    { value: 2, label: '2. Sửa chữa khẩn cấp trong hạn mức' },
                    { value: 3, label: '3. Thay thế phụ tùng có báo giá' },
                    { value: 4, label: '4. Miễn thường bảo hiểm thuộc chủ xe' },
                    { value: 5, label: '5. Phạt vi phạm ngoài thời gian cho thuê' },
                  ]}
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Số tiền khấu trừ (VNĐ):</label>
                <Input type="number" min={0} value={stForm.deductionAmount} onChange={(e) => setStForm({ ...stForm, deductionAmount: Math.max(0, Number(e.target.value)) })} className="font-mono text-xs" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Nội dung chi phí:</label>
                <Input value={stForm.deductionDesc} onChange={(e) => setStForm({ ...stForm, deductionDesc: e.target.value })} placeholder="VD: Thay dầu máy & lọc nhớt định kỳ 20.000km" className="text-xs" />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Mã hóa đơn / Chứng từ Gara (Bắt buộc):</label>
                <Input value={stForm.deductionVoucher} onChange={(e) => setStForm({ ...stForm, deductionVoucher: e.target.value })} placeholder="Số hoá đơn của gara" className="font-mono text-xs" />
              </div>
            </div>
            <div>
              <label className="block font-semibold text-stone-700 mb-1">Xe phát sinh chi phí</label>
              <Select
                className="w-full text-xs"
                allowClear
                placeholder={stVehicles.length ? 'Chọn xe' : 'Chọn chủ xe trước'}
                value={stForm.deductionVehicleId}
                onChange={(v) => setStForm({ ...stForm, deductionVehicleId: v, deductionCategory: v && stVehicles.find((x) => x.id === v)?.payer === 'Facility' && stForm.deductionCategory === 1 ? 2 : stForm.deductionCategory })}
                options={stVehicles.map((v) => ({ value: v.id, label: `${v.licensePlate} · bảo dưỡng: ${v.payer === 'Facility' ? 'cơ sở chịu' : 'chủ xe chịu'}` }))}
              />
              {maintenanceBlocked && (
                <div className="text-stone-500 mt-1">Phụ lục 03 ghi cơ sở chịu bảo dưỡng định kỳ, nên mục này bị khoá.</div>
              )}
            </div>
            <div>
              <label className="block font-semibold text-stone-700 mb-1">Căn cứ điều khoản hợp đồng:</label>
              <Input value={stForm.deductionBasis} onChange={(e) => setStForm({ ...stForm, deductionBasis: e.target.value })} placeholder="Ví dụ: Điều 6.1 và Phụ lục 03 của hợp đồng" className="text-xs" />
            </div>
          </div>
        </div>
      </Modal>

      {/* MODAL CHI TIẾT BẢNG KÊ TỪNG ĐƠN THUÊ TRONG ĐỐI SOÁT */}
      <Modal
        title={`Bảng kê chi tiết đối soát: ${selectedSettlement?.settlementCode} — Chủ xe: ${selectedSettlement?.partnerName}`}
        open={detailStOpen}
        onCancel={() => setDetailStOpen(false)}
        footer={null}
        width={780}
      >
        {selectedSettlement && (
          <div className="space-y-4 py-2 text-xs">
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2 bg-stone-50 p-3.5 rounded-lg border border-stone-200">
              <div>Tổng tiền thuê đủ ĐK tính chia:<div className="font-medium font-mono text-sm">{(selectedSettlement.totalRentalRevenue || 0).toLocaleString('vi-VN')} đ</div></div>
              <div>Phần Cơ sở hưởng:<div className="font-medium font-mono text-sm text-stone-700">{(selectedSettlement.companyPortion || 0).toLocaleString('vi-VN')} đ</div></div>
              <div>Phần Chủ xe hưởng ({selectedSettlement.revenueShareRate}%):<div className="font-medium font-mono text-sm text-brand-700">{(selectedSettlement.sharedAmount || 0).toLocaleString('vi-VN')} đ</div></div>
              <div>Bồi thường hư hỏng trả chủ xe:<div className="font-medium font-mono text-sm text-brand-700">+{(selectedSettlement.damageCompensationAmount || 0).toLocaleString('vi-VN')} đ</div></div>
              <div>Chi phí hợp lệ chủ xe chịu:<div className="font-medium font-mono text-red-600">-{(selectedSettlement.deductions || 0).toLocaleString('vi-VN')} đ</div></div>
              <div>Đã tạm ứng / ĐC kỳ trước:<div className="font-medium font-mono text-amber-700">-{((selectedSettlement.advanceAmount || 0) - (selectedSettlement.priorAdjustmentAmount || 0)).toLocaleString('vi-VN')} đ</div></div>
              <div>Còn phải thanh toán:<div className="font-medium font-mono text-base text-brand-700">{(selectedSettlement.netPayableAmount || 0).toLocaleString('vi-VN')} đ</div></div>
            </div>

            <div>
              <div className="font-medium text-stone-900 mb-1.5">1. Bảng kê từng đơn thuê đủ điều kiện trong kỳ:</div>
              <DataTable
                size="small"
                dataSource={selectedSettlement.details || []}
                rowKey="id"
                pagination={false}
                locale={{ emptyText: 'Không phát sinh đơn hoàn thành mới trong khoảng ngày này' }}
                columns={[
                  { title: 'Đơn thuê', dataIndex: 'bookingCode', render: (c) => <span className="font-mono font-medium">{c}</span> },
                  { title: 'Biển số', dataIndex: 'licensePlate', render: (p) => <span className="font-mono">{p}</span> },
                  { title: 'DT thuê thực thu', dataIndex: 'rentalRevenue', render: (v) => <span className="font-mono">{(v || 0).toLocaleString('vi-VN')} đ</span> },
                  { title: 'Phần chủ xe', dataIndex: 'sharedAmount', render: (v) => <span className="font-mono font-medium text-brand-700">{(v || 0).toLocaleString('vi-VN')} đ</span> },
                  { title: 'Chi tiết snapshot', dataIndex: 'notes' },
                ]}
              />
            </div>

            <div>
              <div className="font-medium text-stone-900 mb-1.5">2. Chứng từ khấu trừ & Bút toán điều chỉnh:</div>
              <DataTable
                size="small"
                dataSource={selectedSettlement.deductionItems || []}
                rowKey="id"
                pagination={false}
                locale={{ emptyText: 'Không có khoản khấu trừ chi phí nào trong kỳ' }}
                columns={[
                  { title: 'Hạng mục', dataIndex: 'category' },
                  { title: 'Nội dung', dataIndex: 'description' },
                  { title: 'Căn cứ Hợp đồng', dataIndex: 'contractualBasis' },
                  { title: 'Mã chứng từ', dataIndex: 'voucherReference', render: (v) => <Tag color="default" className="font-mono">{v}</Tag> },
                  { title: 'Số tiền', dataIndex: 'amount', render: (v) => <span className="font-mono font-medium text-red-600">{(v || 0).toLocaleString('vi-VN')} đ</span> },
                ]}
              />
            </div>

            {/* 3. Ảnh chụp Snapshot công thức & Khóa cấm sửa trực tiếp sau khi chốt (Mục 6) */}
            <div className="p-3.5 rounded-lg border border-stone-200 bg-stone-50/40 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-medium text-stone-950">
                  3. Trạng thái Khóa Sổ & Ảnh chụp dữ liệu giao dịch / Công Thức Tính (Mục 6):
                </div>
                {selectedSettlement.isLocked ? (
                  <Tag color="default" className="m-0 font-medium">Đã khoá, không sửa trực tiếp</Tag>
                ) : (
                  <Tag color="gold" className="m-0">Chờ chủ xe phản hồi trước khi khoá</Tag>
                )}
              </div>
              {selectedSettlement.calculationSnapshotJson ? (
                <pre className="p-2.5 rounded-lg bg-stone-900 text-brand-300 font-mono text-xs overflow-x-auto whitespace-pre-wrap">
                  {selectedSettlement.calculationSnapshotJson}
                </pre>
              ) : (
                <div className="text-xs text-stone-600">
                  Khi Admin bấm <strong>Chốt khóa sổ</strong>, hệ thống sẽ chụp Snapshot toàn bộ số liệu đơn thuê, chứng từ khấu trừ và công thức tính tại đúng thời điểm chốt.
                </div>
              )}
              {selectedSettlement.isLocked && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-xs text-stone-900">
                    Phát sinh sai lệch sau khi khóa sổ? Tuyệt đối không sửa trực tiếp kỳ này — lập biên bản điều chỉnh vào kỳ tiếp theo:
                  </span>
                  <Button
                    size="small"
                    className="text-xs border-stone-500 text-stone-700 font-semibold"
                    onClick={() => {
                      setDisputeForm({
                        partnerId: selectedSettlement.partnerId,
                        settlementId: selectedSettlement.id,
                        title: `Đề xuất bút toán điều chỉnh kỳ sau cho ĐS ${selectedSettlement.settlementCode}`,
                        ownerReason: '',
                        disputedAmount: 0,
                      });
                      setDetailStOpen(false);
                      setDisputeModalOpen(true);
                    }}
                  >
                    + Lập bút toán điều chỉnh sang kỳ sau
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL CHỐT & KHÓA SỔ ĐỐI SOÁT */}
      <Modal
        title={`Chốt & Khóa sổ bảng đối soát: ${selectedSettlement?.settlementCode}`}
        open={confirmStOpen}
        onCancel={() => setConfirmStOpen(false)}
        onOk={handleConfirmSettlement}
        okText="Xác nhận Chốt & Khóa bất biến"
        cancelText="Hủy"
      >
        <div className="space-y-3 py-2 text-xs">
          <Alert
            type="warning"
            showIcon
            title="Quy tắc khóa sổ đối soát (Mục 6)"
            description="Sau khi chốt, hệ thống lưu ảnh chụp dữ liệu giao dịch và khóa bảng đối soát. Không ai được phép sửa trực tiếp bảng đã khóa; mọi điều chỉnh phát sinh về sau phải lập bút toán điều chỉnh ở kỳ tiếp theo."
          />
          <div className="text-stone-600">
            Người lập bảng không tự chốt được. Hạn chủ xe phản hồi: <strong>{selectedSettlement?.feedbackDeadlineAt ? dayjs(String(selectedSettlement.feedbackDeadlineAt).endsWith('Z') ? selectedSettlement.feedbackDeadlineAt : selectedSettlement.feedbackDeadlineAt + 'Z').format('DD/MM/YYYY') : 'chưa đặt'}</strong>.
            Chưa hết hạn thì phải ghi lại chủ xe đã xác nhận qua kênh nào. Hết hạn mà chủ xe không khiếu nại thì có thể chốt không cần xác nhận (Điều 8).
          </div>
          <div>
            <label className="block font-medium text-stone-700 mb-1">Chủ xe xác nhận qua</label>
            <Select className="w-full text-xs" allowClear placeholder="Chưa có xác nhận (chỉ chốt được khi đã quá hạn)" value={confirmChannel} onChange={setConfirmChannel}
              options={['Zalo', 'Điện thoại', 'Trực tiếp', 'Email', 'Văn bản'].map((c) => ({ value: c, label: c }))} />
          </div>
          <div>
            <label htmlFor="st-owner-note" className="block font-medium text-stone-700 mb-1">Nội dung xác nhận của chủ xe</label>
            <Input.TextArea id="st-owner-note" rows={3} maxLength={1000} value={confirmOwnerNote} onChange={(e) => setConfirmOwnerNote(e.target.value)} className="text-xs"
              placeholder="Ai xác nhận, lúc nào, nói gì. Ví dụ: chủ xe nhắn Zalo lúc 9 giờ ngày 03/12 đồng ý toàn bộ số liệu" />
          </div>
        </div>
      </Modal>

      {/* MODAL XÁC NHẬN THANH TOÁN (BẮT BUỘC CHỨNG TỪ UNC) */}
      <Modal
        title={`Xác nhận thanh toán chủ xe: ${selectedSettlement?.settlementCode}`}
        open={payModalOpen}
        onCancel={() => setPayModalOpen(false)}
        onOk={handlePaySettlement}
        okText="Lưu chứng từ & Xác nhận Đã thanh toán"
        cancelText="Hủy"
        okButtonProps={{ className: 'bg-brand-600 font-medium' }}
      >
        <div className="space-y-3 py-2 text-xs">
          <div className="p-3 rounded-lg bg-brand-50 border border-brand-200">
            <div>Chủ xe thụ hưởng: <strong>{selectedSettlement?.partnerName}</strong></div>
            <div>Tài khoản nhận: <strong className="font-mono">{selectedSettlement?.bankAccountNumber}</strong> ({selectedSettlement?.bankName})</div>
            <div>Số tiền thanh toán: <strong className="text-brand-700 text-base font-mono">{(selectedSettlement?.netPayableAmount || 0).toLocaleString('vi-VN')} VNĐ</strong></div>
          </div>
          <div>
            <label className="block font-medium text-stone-700 mb-1">Phương thức thanh toán:</label>
            <Select
              className="w-full text-xs"
              value={payForm.paymentMethodName}
              onChange={(v) => setPayForm({ ...payForm, paymentMethodName: v })}
              options={[
                { value: 'Chuyển khoản ngân hàng', label: 'Chuyển khoản ngân hàng (Ủy nhiệm chi UNC)' },
                { value: 'Tiền mặt tại quầy cơ sở Mỹ Hào', label: 'Tiền mặt có ký Phiếu chi tại cơ sở Mỹ Hào' },
              ]}
            />
          </div>
          <div>
            <label className="block font-medium text-red-700 mb-1">Mã giao dịch ngân hàng / Số chứng từ UNC (Bắt buộc):</label>
            <Input
              value={payForm.receiptReference}
              onChange={(e) => setPayForm({ ...payForm, receiptReference: e.target.value })}
              placeholder="Nhập mã FT/UNC ngân hàng hoặc số phiếu chi..."
              className="font-mono text-xs"
            />
          </div>
          <div>
            <label className="block font-medium text-stone-700 mb-1">Ghi chú thanh toán:</label>
            <Input value={payForm.notes} onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })} className="text-xs" />
          </div>
        </div>
      </Modal>

      {/* MODAL GHI NHẬN SỰ CỐ / TAI NẠN / PHẠT NGUỘI (ĐIỀU 7) */}
      <Modal
        title="Lập biên bản sự cố, Tai nạn hoặc vi phạm giao thông (Điều 7)"
        open={incidentModalOpen}
        onCancel={() => setIncidentModalOpen(false)}
        onOk={handleCreateIncident}
        okText="Lưu hồ sơ sự cố & Ghi nhận đã thông báo chủ xe"
        cancelText="Hủy"
      >
        <div className="space-y-3 py-2 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-stone-700 mb-1">Phương tiện đối tác:</label>
              <Select
                className="w-full text-xs"
                placeholder="Chọn xe đối tác..."
                value={incidentForm.vehicleId}
                onChange={(v) => setIncidentForm({ ...incidentForm, vehicleId: v })}
                options={partnerVehiclesOnly.map((v) => ({ value: v.id, label: `${v.licensePlate} - ${v.make} ${v.model}` }))}
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Phân loại sự kiện:</label>
              <Select
                className="w-full text-xs"
                value={incidentForm.incidentType}
                onChange={(v) => setIncidentForm({ ...incidentForm, incidentType: v })}
                options={[
                  { value: 1, label: 'Tai nạn / Va chạm giao thông' },
                  { value: 2, label: 'Hư hỏng kỹ thuật phát sinh' },
                  { value: 3, label: 'Vi phạm giao thông / Phạt nguội CSGT' },
                  { value: 5, label: 'Cảnh báo hạn Đăng kiểm / Bảo hiểm' },
                ]}
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-stone-700 mb-1">Mô tả diễn biến, thời điểm & người điều khiển:</label>
            <Input.TextArea rows={2} value={incidentForm.summary} onChange={(e) => setIncidentForm({ ...incidentForm, summary: e.target.value })} className="text-xs" placeholder="Ghi rõ thời gian, đơn thuê liên quan, hiện trạng..." />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-stone-700 mb-1">Bên chịu trách nhiệm chính:</label>
              <Select
                className="w-full text-xs"
                value={incidentForm.responsibleParty}
                onChange={(v) => setIncidentForm({ ...incidentForm, responsibleParty: v })}
                options={[
                  { value: 'Khách thuê', label: 'Khách thuê xe (Theo hợp đồng thuê)' },
                  { value: 'Bảo hiểm & Khách thuê', label: 'Bảo hiểm chi trả + Khách chịu miễn thường' },
                  { value: 'Cơ sở Mỹ Hào', label: 'Lỗi vận hành của Cơ sở Mỹ Hào' },
                  { value: 'Chủ xe đối tác', label: 'Hao mòn kỹ thuật thuộc trách nhiệm Chủ xe' },
                ]}
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Tài liệu / Biên bản chứng minh:</label>
              <Input value={incidentForm.evidenceReference} onChange={(e) => setIncidentForm({ ...incidentForm, evidenceReference: e.target.value })} placeholder="Số biên bản CSGT / Giám định BH / Ảnh hiện trường" className="text-xs" />
            </div>
          </div>
        </div>
      </Modal>

      {/* MODAL GHI NHẬN KHIẾU NẠI ĐỐI SOÁT (ĐIỀU 9) */}
      <Modal
        title="Ghi nhận phản hồi / Khiếu nại đối soát Của Chủ Xe (Điều 9)"
        open={disputeModalOpen}
        onCancel={() => setDisputeModalOpen(false)}
        onOk={handleCreateDispute}
        okText="Lưu hồ sơ khiếu nại"
        cancelText="Hủy"
      >
        <div className="space-y-3 py-2 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-stone-700 mb-1">Chủ xe gửi phản hồi:</label>
              <Select
                className="w-full text-xs"
                value={disputeForm.partnerId}
                onChange={(v) => setDisputeForm({ ...disputeForm, partnerId: v })}
                options={partners.map((p) => ({ value: p.id, label: p.fullName }))}
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Kỳ đối soát liên quan (nếu có):</label>
              <Select
                allowClear
                className="w-full text-xs"
                value={disputeForm.settlementId}
                onChange={(v) => setDisputeForm({ ...disputeForm, settlementId: v })}
                options={allSettlements
                  .filter((s) => !disputeForm.partnerId || s.partnerId === disputeForm.partnerId)
                  .map((s) => ({ value: s.id, label: `${s.settlementCode} (${s.netPayableAmount?.toLocaleString('vi-VN')}đ)` }))}
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-stone-700 mb-1">Tiêu đề phản hồi / khiếu nại:</label>
            <Input value={disputeForm.title} onChange={(e) => setDisputeForm({ ...disputeForm, title: e.target.value })} placeholder="VD: Đề nghị kiểm tra lại hóa đơn thay lốp xe..." className="text-xs" />
          </div>
          <div>
            <label className="block font-medium text-stone-700 mb-1">Nội dung chi tiết chủ xe yêu cầu giải thích:</label>
            <Input.TextArea rows={3} value={disputeForm.ownerReason} onChange={(e) => setDisputeForm({ ...disputeForm, ownerReason: e.target.value })} className="text-xs" />
          </div>
          <div>
            <label className="block font-medium text-stone-700 mb-1">Số tiền đang tranh chấp tạm giữ (Khoản không tranh chấp vẫn thanh toán đúng hạn):</label>
            <Input type="number" min={0} value={disputeForm.disputedAmount} onChange={(e) => setDisputeForm({ ...disputeForm, disputedAmount: Number(e.target.value) })} className="font-mono text-xs" />
          </div>
        </div>
      </Modal>

      {/* MODAL GIẢI QUYẾT KHIẾU NẠI & BÚT TOÁN ĐIỀU CHỈNH KỲ SAU (ĐIỀU 12) */}
      <Modal
        title={`Lập biên bản giải quyết khiếu nại: ${selectedDispute?.disputeCode}`}
        open={resolveModalOpen}
        onCancel={() => setResolveModalOpen(false)}
        onOk={handleResolveDispute}
        okText="Lưu biên bản thống nhất & Tạo bút toán điều chỉnh kỳ sau"
        cancelText="Hủy"
      >
        <div className="space-y-3 py-2 text-xs">
          <div>
            <label className="block font-medium text-stone-700 mb-1">Giải trình và chứng từ đối chiếu của Cơ sở Mỹ Hào:</label>
            <Input.TextArea rows={2} value={resolveForm.facilityResponse} onChange={(e) => setResolveForm({ ...resolveForm, facilityResponse: e.target.value })} className="text-xs" />
          </div>
          <div>
            <label className="block font-medium text-stone-700 mb-1">Nội dung Biên bản thống nhất hai bên (Điều 12.2):</label>
            <Input.TextArea rows={2} value={resolveForm.resolutionMinutes} onChange={(e) => setResolveForm({ ...resolveForm, resolutionMinutes: e.target.value })} className="text-xs" />
          </div>
          <div>
            <label className="block font-medium text-stone-700 mb-1">Bút toán điều chỉnh cộng/trừ sang kỳ đối soát tiếp theo (VNĐ - Không sửa kỳ đã khóa):</label>
            <Input
              type="number"
              value={resolveForm.agreedAdjustmentNextPeriod}
              onChange={(e) => setResolveForm({ ...resolveForm, agreedAdjustmentNextPeriod: Number(e.target.value) })}
              className="font-mono text-xs"
            />
            <span className="text-xs text-stone-500">Nhập số dương (+) nếu cộng bù thêm cho chủ xe ở kỳ tới; nhập 0 nếu giữ nguyên số liệu.</span>
          </div>
        </div>
      </Modal>

      {/* MODAL QUY CHẾ PHÂN ĐỊNH QUYỀN & TRÁCH NHIỆM HAI BÊN (10+10 ĐIỀU) */}
      <Modal
        title={<span className="font-medium text-stone-900 text-base">Phân Định Quyền & Trách nhiệm pháp lý giữa cơ sở Mỹ Hào (Bên A) và chủ xe đối tác (Bên B)</span>}
        open={charterModalOpen}
        onCancel={() => setCharterModalOpen(false)}
        footer={[
          <Button key="close" type="primary" className="bg-brand-600 font-medium" onClick={() => setCharterModalOpen(false)}>
            Đã hiểu & Áp dụng trên toàn hệ thống
          </Button>,
        ]}
        width={900}
      >
        <div className="space-y-4 py-2 text-xs text-stone-700 max-h-[70vh] overflow-y-auto pr-2">
          <Alert
            type="info"
            showIcon
            title="Nguyên tắc cốt lõi: Chủ xe không cần tài khoản đăng nhập — Hệ thống lưu toàn bộ bằng chứng gửi & xác nhận"
            description="Mọi thỏa thuận, biên bản kiểm tra xe (Phụ lục 01), dự thảo hợp đồng, bảng đối soát từng đơn thuê, thông báo sự cố và chứng từ thanh toán đều lưu thời điểm gửi và bằng chứng xác nhận của Chủ xe trên cơ sở dữ liệu & Audit Log."
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-lg border border-stone-200 bg-stone-50 space-y-2">
              <div className="font-medium text-stone-900 text-sm">BÊN A – CƠ SỞ KINH DOANH (DO ADMIN ĐẠI DIỆN)</div>
              <p className="text-xs text-stone-500">Admin không phải chủ sở hữu xe đối tác; đại diện cơ sở tiếp nhận xe, quản lý khai thác và thực hiện nghĩa vụ hợp đồng:</p>
              <ol className="list-decimal pl-4 space-y-1 leading-relaxed">
                <li>Tiếp nhận hồ sơ chủ xe và hồ sơ pháp lý của xe (Phân hệ 1).</li>
                <li>Xác minh danh tính chủ xe, quyền sở hữu hoặc quyền hợp pháp đưa xe vào khai thác.</li>
                <li>Tổ chức kiểm tra tình trạng xe, lập biên bản và lưu hình ảnh trước khi nhận xe (Phân hệ 3 & Phụ lục 01).</li>
                <li>Thỏa thuận với chủ xe về bảng giá thuê, tỷ lệ phân chia doanh thu, thời hạn hợp tác và chi phí (Phụ lục 02 & 03).</li>
                <li>Lập hợp đồng, gửi chủ xe kiểm tra (`CHO_XAC_NHAN`) và lưu xác nhận trước khi ký (Phân hệ 4).</li>
                <li>Chỉ đưa xe vào khai thác sau khi hợp đồng có hiệu lực (`DANG_HIEU_LUC`) và xe đủ điều kiện `SAN_SANG` (Phân hệ 5).</li>
                <li>Quản lý lịch đặt xe, khách thuê, hợp đồng thuê, bàn giao và nhận lại xe.</li>
                <li>Ghi nhận doanh thu thực thu, chi phí có hóa đơn và lập bảng đối soát từng đơn cho chủ xe (Phân hệ 6).</li>
                <li>Thanh toán đúng số tiền, đúng thời hạn và lưu mã giao dịch / chứng từ UNC (Phân hệ 7).</li>
                <li>Thông báo cho chủ xe trong thời hạn cam kết khi xảy ra tai nạn, hư hỏng, phạt nguội (Phân hệ 8).</li>
              </ol>
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs font-semibold">
                Chốt chặn hệ thống đối với Bên A: Hệ thống khóa bất biến hợp đồng đã ký — ngăn Admin tự ý đổi tỷ lệ chia, sửa giá vượt biên độ, tự ý tạo xe đối tác tắt hoặc khấu trừ tiền không có mã chứng từ.
              </div>
            </div>

            <div className="p-4 rounded-lg border border-brand-200 bg-brand-50/40 space-y-2">
              <div className="font-medium text-brand-950 text-sm">BÊN B – CHỦ XE ĐỐI TÁC</div>
              <p className="text-xs text-stone-500">Chủ sở hữu hợp pháp hoặc người có giấy ủy quyền hợp pháp đưa phương tiện vào cho thuê:</p>
              <ol className="list-decimal pl-4 space-y-1 leading-relaxed">
                <li>Cung cấp thông tin cá nhân chính xác, trung thực.</li>
                <li>Cung cấp giấy tờ chứng minh quyền sở hữu hoặc quyền khai thác hợp pháp chiếc xe.</li>
                <li>Cam kết xe không có tranh chấp, không bị kê biên hoặc hạn chế quyền sử dụng theo pháp luật.</li>
                <li>Cung cấp giấy đăng ký xe, giấy chứng nhận kiểm định, bảo hiểm còn hiệu lực.</li>
                <li>Bàn giao xe đúng tình trạng đã được ghi nhận trong biên bản Phụ lục 01.</li>
                <li>Thông báo cho Admin khi xe có thay đổi về tình trạng pháp lý, bảo hiểm, kiểm định hoặc khả năng khai thác.</li>
                <li>Không tự ý rút xe khỏi khai thác khi còn đơn thuê đã xác nhận hoặc nghĩa vụ tài chính chưa tất toán.</li>
                <li>Phối hợp xử lý khi xảy ra tai nạn, hư hỏng hoặc khiếu nại liên quan đến xe.</li>
                <li>Cung cấp thông tin tài khoản nhận tiền đối soát chính xác (Phụ lục 04).</li>
                <li>Thực hiện đầy đủ các nghĩa vụ đã thống nhất trong hợp đồng.</li>
              </ol>
              <div className="p-2.5 rounded-lg bg-brand-100/80 border border-brand-300 text-brand-950 text-xs font-semibold">
                Quyền được bảo đảm của Bên B: Được xem bảng đối soát chi tiết từng đơn thuê, yêu cầu giải thích khoản thu/khấu trừ (Phân hệ 8), nhận thanh toán phần không tranh chấp đúng hạn và yêu cầu tạm dừng khai thác xe theo thời hạn báo trước.
              </div>
            </div>
          </div>
        </div>
      </Modal>

      {/* MODAL KHUNG PHÁP LÝ ĐẶC BIỆT CHÚ Ý: LUẬT BVDLCN 91/2025/QH15, ĐIỀU 78 LUẬT ĐƯỜNG BỘ 2024 & KHUYẾN CÁO ĐỒ ÁN (MỤC 8) */}
      <Modal
        title="Khung tuân thủ pháp lý: Luật bảo vệ dữ liệu cá nhân 91/2025/QH15 & Điều 78 Luật Đường Bộ 2024 (Mục 8)"
        open={legalModalOpen}
        onCancel={() => setLegalModalOpen(false)}
        footer={[
          <Button key="ok" type="primary" className="bg-brand-600 font-medium" onClick={() => setLegalModalOpen(false)}>
            Đã rà soát khung tuân thủ pháp lý
          </Button>,
        ]}
        width={880}
      >
        <div className="space-y-4 py-2 text-xs text-stone-700 leading-relaxed max-h-[74vh] overflow-y-auto pr-2">
          {/* 1. Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 */}
          <div className="p-4 rounded-lg border border-stone-200 bg-stone-50/40 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-medium text-stone-950 text-sm">
                1. BẢO VỆ DỮ LIỆU CÁ NHÂN ĐỐI TÁC (LUẬT SỐ 91/2025/QH15 — HIỆU LỰC TỪ 01/01/2026)
              </div>
              <Tag color="default" className="m-0 font-medium">Đủ 05 Nội dung Thông báo & Phân quyền Che Dữ liệu</Tag>
            </div>
            <p className="text-xs text-stone-600">
              Hệ thống thu thập CCCD, số điện thoại, địa chỉ, giấy tờ phương tiện và tài khoản ngân hàng nhận tiền của chủ xe, nên tuyệt đối không thiết kế theo hướng ai trong hệ thống cũng xem được toàn bộ CCCD và giấy tờ gốc:
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
              <div className="p-2.5 rounded-lg bg-white border border-stone-100">
                <strong>① Mục đích thu thập:</strong> Xác minh danh tính chủ xe, quyền sở hữu/quyền khai thác hợp pháp chiếc xe, giao kết Hợp đồng hợp tác khai thác xe ô tô và thực hiện thanh toán đối soát định kỳ.
              </div>
              <div className="p-2.5 rounded-lg bg-white border border-stone-100">
                <strong>② Phạm vi sử dụng:</strong> Chỉ sử dụng nội bộ trong quy trình quản trị hợp tác – kế toán tại Cơ sở CarRental Mỹ Hào và cung cấp cho cơ quan nhà nước có thẩm quyền / bảo hiểm khi giải quyết sự cố pháp lý; không chia sẻ thương mại bên thứ ba.
              </div>
              <div className="p-2.5 rounded-lg bg-white border border-stone-100">
                <strong>③ Thời gian lưu trữ:</strong> Trong suốt thời hạn hợp đồng hợp tác và lưu trữ kiểm toán tối thiểu <strong>05 – 10 năm</strong> sau khi chấm dứt hợp tác theo quy định pháp luật về kế toán, thuế và thời hiệu giải quyết tranh chấp dân sự.
              </div>
              <div className="p-2.5 rounded-lg bg-white border border-stone-100">
                <strong>⑤ Biện pháp kỹ thuật bảo vệ dữ liệu:</strong> Che mặt nạ dữ liệu tự động từ Backend API (<code>Role-based Data Masking</code>), lưu trữ chứng từ ngoài <code>wwwroot</code> (<code>secure://...</code>), băm toàn vẹn <code>SHA-256</code>, xác thực JWT RBAC và lưu vết <code>AuditLogs</code>.
              </div>
            </div>
            <div className="p-3 rounded-lg bg-white border border-stone-200 text-xs space-y-1">
              <div className="font-medium text-stone-900">④ Phân quyền Người được quyền truy cập dữ liệu nhạy cảm:</div>
              <div>• <strong>Admin (Đại diện cơ sở):</strong> Được truy cập đầy đủ số CCCD, SĐT, STK nhận tiền và giấy tờ gốc để ký hợp đồng & giải ngân; mọi lượt mở hồ sơ nhạy cảm 360° đều ghi nhận <code>ACCESS_SENSITIVE_PARTNER_PII_360</code> vào Nhật ký kiểm toán.</div>
              <div>• <strong>Nhân viên (Staff):</strong> Hệ thống tự động che một phần số CCCD (<code>033*****111</code>), SĐT (<code>090*****233</code>), STK ngân hàng (<code>190*****344</code>) và khóa đường dẫn giấy tờ gốc (<code>PDPL_RESTRICTED</code>) đối với các hồ sơ không thuộc phạm vi phân công xác minh trực tiếp.</div>
              <div>• <strong>Khách hàng / Công khai:</strong> Bị chặn 100% quyền truy cập thông tin cá nhân, giấy tờ và hợp đồng của chủ xe đối tác.</div>
            </div>
          </div>

          {/* 2. Điều 78 Luật Đường bộ 2024 */}
          <div className="p-4 rounded-lg border border-brand-200 bg-brand-50/40 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-medium text-brand-950 text-sm">
                2. ĐIỀU KIỆN KINH DOANH & CHO THUÊ XE TỰ LÁI (ĐIỀU 78 LUẬT ĐƯỜNG BỘ 2024)
              </div>
              <Tag color="green" className="m-0 font-medium">Kiểm soát Pháp lý Phương tiện & GPLX Người thuê</Tag>
            </div>
            <ul className="list-disc pl-4 space-y-1 text-xs">
              <li><strong>Điều kiện phương tiện đưa vào cho thuê:</strong> Hệ thống chặn phê duyệt nếu xe thiếu Giấy đăng ký xe, Giấy chứng nhận kiểm định ATKT & BVMT hoặc Bảo hiểm bắt buộc TNDS còn thời hạn hiệu lực, hoặc chưa đạt biên bản kiểm tra kỹ thuật thực tế (<code>SAN_SANG</code>).</li>
              <li><strong>Ràng buộc khi cho thuê xe tự lái:</strong> Cơ sở kinh doanh chỉ được bàn giao phương tiện để tự lái khi người thuê có <strong>Giấy phép lái xe (GPLX) còn hiệu lực, còn điểm và phù hợp với loại xe thuê</strong> (API bàn giao <code>HandoverDelivery</code> tự động chặn nếu khách thuê tự lái chưa có GPLX hợp lệ) và bắt buộc ký kết Hợp đồng cho thuê phương tiện bằng văn bản kèm biên bản bàn giao hiện trạng.</li>
            </ul>
          </div>

          {/* 3. Tuyên bố giới hạn & Khuyến cáo thẩm định pháp lý trước vận hành thực tế */}
          <div className="p-4 rounded-lg border border-amber-300 bg-amber-50 text-amber-950 space-y-1.5">
            <div className="font-medium text-sm">
              3. Khuyến cáo Giới hạn Pháp lý của Mô hình Đồ án Trước Khi Sử dụng Ngoài Thực tế
            </div>
            <p className="text-xs leading-relaxed">
              Toàn bộ quy trình nghiệp vụ 08 bước, cấu trúc 12 điều khoản hợp đồng và bộ 05 phụ lục trên hệ thống là <strong>khung nghiệp vụ quản trị và điều khoản mẫu xây dựng cho phạm vi Đồ án</strong>, chưa phải là hợp đồng pháp lý thương mại hoàn chỉnh để ký kết áp dụng ngay ngoài thực tế.
            </p>
            <p className="text-xs leading-relaxed font-semibold">
              Trước khi đưa vào khai thác kinh doanh thực tế, đơn vị vận hành cần để luật sư / người có chuyên môn pháp lý rà soát cụ thể: (1) Tư cách pháp lý chủ thể ký kết (Doanh nghiệp / Hộ kinh doanh); (2) Bản chất mô hình hợp tác khai thác tài sản; (3) Nghĩa vụ kê khai & khấu trừ thuế (GTGT, TNCN); (4) Điều khoản loại trừ của bảo hiểm kinh doanh xe tự lái; và (5) Trách nhiệm bồi thường dân sự/hình sự liên đới khi xảy ra tai nạn giao thông.
            </p>
          </div>
        </div>
      </Modal>
    </div>
  );
};
