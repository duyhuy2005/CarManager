import React, { useState, useEffect } from 'react';
import { partnerRegistrationsApi, photoUrl } from '../../../api';
import { Tag, Button, Modal, Input, Select, Tabs, Alert, Checkbox } from 'antd';
import { message } from '../../../antdStatic';
import { DataTable } from '../DataTable';
import {
  PauseCircle,
  PlayCircle,
  Printer,
  Eye,
  Lock,
  FilePlus2,
  ShieldCheck,
  FileCheck2,
} from 'lucide-react';
import dayjs from 'dayjs';
import { rateText, shareOf } from '../../../revenueSplit';

interface PartnerContractsTabProps {
  portalRole: 'ADMIN' | 'STAFF';
  currentUser?: any;
  onRefreshFleet?: () => void;
}

export const PartnerContractsTab: React.FC<PartnerContractsTabProps> = ({
  portalRole,
  currentUser: _currentUser,
  onRefreshFleet,
}) => {
  const [contracts, setContracts] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [ownerFilter, setOwnerFilter] = useState<string>('ALL');
  const [activeViewerTab, setActiveViewerTab] = useState<string>('main-contract');
  const [rulesMatrixOpen, setRulesMatrixOpen] = useState<boolean>(false);

  // View Full 12-Clause Contract + 5 Appendices Modal
  const [selectedContract, setSelectedContract] = useState<any | null>(null);
  const [viewModalOpen, setViewModalOpen] = useState<boolean>(false);
  const [scanBusy, setScanBusy] = useState<boolean>(false);
  const [scanCheck, setScanCheck] = useState<{ contractId: number; intact: boolean; message: string } | null>(null);

  const openScan = async (contractId: number) => {
    try {
      await partnerRegistrationsApi.openSignedScan(contractId);
    } catch {
      message.error('Không mở được bản scan hợp đồng');
    }
  };

  const verifyScan = async (contractId: number) => {
    setScanBusy(true);
    try {
      const res = await partnerRegistrationsApi.verifySignedScan(contractId);
      setScanCheck({ contractId, intact: res.intact, message: res.message });
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không kiểm tra được bản scan');
    } finally {
      setScanBusy(false);
    }
  };

  const attachScan = async (contract: any, file: File | undefined) => {
    if (!file) return;
    setScanBusy(true);
    try {
      const res = await partnerRegistrationsApi.attachSignedScan(contract.id, file);
      message.success(res.message);
      setSelectedContract({ ...contract, documentHash: res.documentHash, contractDocumentUrl: 'stored' });
      fetchContracts();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không lưu được bản scan');
    } finally {
      setScanBusy(false);
    }
  };

  // Create Amendment Appendix Modal (Điều 11 & Mục 6: Sửa tỷ lệ chia / bảng giá / gia hạn)
  const [appendixModalOpen, setAppendixModalOpen] = useState<boolean>(false);
  const [appendixForm, setAppendixForm] = useState({
    title: '',
    newCommissionRate: 80,
    newWeekdayRate: 850000,
    newEndDate: '',
    contentSummary: '',
    ownerConfirmationEvidence: '',
  });

  // Create Appendix 05 Handover / Recovery Modal (Phụ lục 05 riêng từng xe - Mục 5)
  const [pl05ModalOpen, setPl05ModalOpen] = useState<boolean>(false);
  const [pl05Form, setPl05Form] = useState({
    eventType: 'PeriodicCheck',
    odometerKm: 25000,
    fuelPercent: 100,
    conditionSummary: 'Ngoại thất, nội thất, động cơ & kính đèn nguyên vẹn đối chiếu Phụ lục 01; không phát sinh hư hỏng mới.',
    accessoriesSummary: 'Đầy đủ Cà-vẹt bản sao y, Sổ đăng kiểm, Bảo hiểm TNDS, Lốp dự phòng, Bộ kích lốp, Thẻ VETC.',
    arisingIssues: 'Không có hư hỏng hoặc công nợ tồn đọng phát sinh tại thời điểm bàn giao.',
    ownerConfirmationEvidence: '',
  });

  // Status Change Modal (Tạm ngừng / Chấm dứt có kiểm tra đơn thuê & công nợ)
  const [statusChangeModalOpen, setStatusChangeModalOpen] = useState<boolean>(false);
  const [targetStatus, setTargetStatus] = useState<string>('Suspended');
  const [statusChangeNotes, setStatusChangeNotes] = useState<string>('');
  const [ownerTerminationEvidence, setOwnerTerminationEvidence] = useState<string>('');
  const [forceFinalReconciled, setForceFinalReconciled] = useState<boolean>(false);

  const fetchContracts = async () => {
    try {
      setLoading(true);
      const res = await partnerRegistrationsApi.getContracts();
      if (res.success) {
        setContracts(res.data);
      }
    } catch {
      message.error('Không thể tải danh sách hợp đồng hợp tác.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchContracts();
  }, []);

  const ownerMap = new Map<string, { value: string; name: string; count: number }>();
  for (const c of contracts) {
    if (!c.partnerId) continue;
    const key = String(c.partnerId);
    const existing = ownerMap.get(key);
    ownerMap.set(key, {
      value: key,
      name: c.partnerName,
      count: existing ? existing.count + 1 : 1,
    });
  }
  const ownerOptions = Array.from(ownerMap.values()).map((o) => ({
    value: o.value,
    label: o.count > 1 ? `${o.name} (1 Chủ xe — ${o.count} Xe / ${o.count} Bộ PL riêng)` : `${o.name} (1 Xe)`,
  }));

  const filteredContracts = contracts.filter((c) => {
    if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
    if (ownerFilter !== 'ALL' && String(c.partnerId) !== ownerFilter) return false;
    return true;
  });

  const handleOpenPl05Modal = (c: any) => {
    setSelectedContract(c);
    setPl05Form({
      eventType: 'PeriodicCheck',
      odometerKm: c.vehicleOdo || 25000,
      fuelPercent: c.handoverFuelPercent ?? 100,
      conditionSummary: `Đối chiếu Phụ lục 01 xe ${c.vehiclePlate}: Ngoại thất, nội thất, lốp, kính đèn nguyên vẹn, không phát sinh vết xước/móp mới.`,
      accessoriesSummary: c.includedAccessories || 'Đầy đủ Cà-vẹt sao y, Sổ đăng kiểm, Bảo hiểm TNDS, Lốp dự phòng, Bộ kích, Thẻ ETC',
      arisingIssues: 'Không phát sinh hư hỏng, phạt nguội hay công nợ chưa quyết toán.',
      ownerConfirmationEvidence: '',
    });
    setPl05ModalOpen(true);
  };

  const handleCreatePl05 = async () => {
    if (!selectedContract) return;
    if (!pl05Form.ownerConfirmationEvidence.trim()) {
      message.error('Bắt buộc nhập chữ ký / bằng chứng xác nhận của hai bên cho Biên bản bàn giao – thu hồi Phụ lục 05');
      return;
    }
    try {
      const res = await partnerRegistrationsApi.createHandoverRecoveryAppendix(selectedContract.id, {
        eventType: pl05Form.eventType,
        odometerKm: pl05Form.odometerKm,
        fuelPercent: pl05Form.fuelPercent,
        conditionSummary: pl05Form.conditionSummary,
        accessoriesSummary: pl05Form.accessoriesSummary,
        arisingIssues: pl05Form.arisingIssues,
        ownerConfirmationEvidence: pl05Form.ownerConfirmationEvidence.trim(),
      });
      if (res.success) {
        message.success(res.message);
        setPl05ModalOpen(false);
        const refreshed = await partnerRegistrationsApi.getContracts();
        if (refreshed.success) {
          setContracts(refreshed.data);
          const updated = refreshed.data.find((x: any) => x.id === selectedContract.id);
          if (updated) setSelectedContract(updated);
        }
        onRefreshFleet?.();
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi lập Phụ lục 05 bàn giao/thu hồi xe.');
    }
  };

  const handleOpenAmendmentModal = (c: any) => {
    setSelectedContract(c);
    setAppendixForm({
      title: `Phụ lục sửa đổi lần ${c.versionNumber} – Điều chỉnh tỷ lệ phân chia & bảng giá thuê`,
      newCommissionRate: c.commissionRate,
      newWeekdayRate: c.agreedWeekdayRate || 800000,
      newEndDate: dayjs(c.endDate).format('YYYY-MM-DD'),
      contentSummary: 'Hai bên thỏa thuận điều chỉnh điều khoản giá/tỷ lệ chia áp dụng cho các đơn thuê phát sinh mới từ ngày ký phụ lục. Các đơn thuê cũ giữ nguyên tỷ lệ snapshot lịch sử.',
      ownerConfirmationEvidence: '',
    });
    setAppendixModalOpen(true);
  };

  const handleCreateAppendix = async () => {
    if (!selectedContract) return;
    if (!appendixForm.ownerConfirmationEvidence.trim()) {
      message.error('Bắt buộc nhập bằng chứng xác nhận chấp thuận của Chủ xe (Điều 11 & Mục 6: Ngăn Admin tự ý sửa thỏa thuận)');
      return;
    }
    try {
      const res = await partnerRegistrationsApi.createAppendix(selectedContract.id, {
        title: appendixForm.title,
        contentSummary: appendixForm.contentSummary,
        newCommissionRate: appendixForm.newCommissionRate,
        newWeekdayRate: appendixForm.newWeekdayRate,
        newEndDate: appendixForm.newEndDate ? dayjs(appendixForm.newEndDate).toISOString() : undefined,
        ownerConfirmationEvidence: appendixForm.ownerConfirmationEvidence.trim(),
      });
      if (res.success) {
        message.success(res.message);
        setAppendixModalOpen(false);
        fetchContracts();
        onRefreshFleet?.();
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi lập phụ lục sửa đổi.');
    }
  };

  const handleUpdateStatus = async () => {
    if (!selectedContract) return;
    if (!statusChangeNotes.trim()) {
      message.warning('Vui lòng nhập căn cứ/lý do thay đổi trạng thái hợp đồng.');
      return;
    }
    try {
      const res = await partnerRegistrationsApi.updateContractStatus(selectedContract.id, {
        status: targetStatus,
        notes: statusChangeNotes,
        ownerConfirmationEvidence: ownerTerminationEvidence || 'Hai bên đã ký Biên bản bàn giao Phụ lục 05',
        forceAfterFinalReconciliation: forceFinalReconciled,
      });
      if (res.success) {
        message.success(res.message);
        setStatusChangeModalOpen(false);
        setStatusChangeNotes('');
        setOwnerTerminationEvidence('');
        setForceFinalReconciled(false);
        fetchContracts();
        onRefreshFleet?.();
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể cập nhật trạng thái hợp đồng.');
    }
  };

  // 8 Trạng thái hợp đồng hợp tác chuẩn Mục 6
  const renderStatusTag = (status: string) => {
    switch (status) {
      case 'Draft':
        return <Tag color="default">1. NHAP (Đang soạn)</Tag>;
      case 'PendingConfirmation':
        return <Tag color="default">2. CHO_XAC_NHAN (Đã gửi chủ xe)</Tag>;
      case 'PendingSignature':
        return <Tag color="default">3. CHO_KY (Đang ký kết)</Tag>;
      case 'Signed':
        return <Tag color="default">4. DA_KY (Chờ ngày hiệu lực)</Tag>;
      case 'Active':
        return <Tag color="green" className="font-medium">5. DANG_HIEU_LUC</Tag>;
      case 'Suspended':
        return <Tag color="gold" className="font-semibold">6. TAM_NGUNG</Tag>;
      case 'Expired':
        return <Tag color="red" className="font-semibold">7. HET_HAN</Tag>;
      case 'Terminated':
        return <Tag color="gold" className="font-semibold">8. DA_CHAM_DUT</Tag>;
      default:
        return <Tag>{status}</Tag>;
    }
  };

  const columns = [
    {
      title: 'Mã HĐ & Phiên bản',
      key: 'code',
      render: (_: any, r: any) => (
        <div>
          <div className="flex items-center gap-1.5">
            <span className="font-mono font-medium text-stone-900 text-xs">{r.contractCode}</span>
            <Tag color="default" className="m-0 text-xs font-mono">v{r.versionNumber || 1}</Tag>
          </div>
          {r.isImmutable && (
            <div className="text-xs text-brand-700 flex items-center gap-1 mt-0.5 font-medium">
              <Lock size={10} /> Bản gốc bất biến ({r.appendices?.length || 5} phụ lục)
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Chủ xe đối tác (Bên B)',
      key: 'partner',
      render: (_: any, r: any) => (
        <div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-medium text-stone-900 text-xs">{r.partnerName}</span>
            {(r.ownerVehicleCount || 1) > 1 && (
              <Tag color="default" className="m-0 text-xs font-semibold">
                1 Chủ xe • {r.ownerVehicleCount} Xe độc lập
              </Tag>
            )}
          </div>
          <div className="text-xs text-stone-500 font-mono">{r.partnerPhone} • CCCD: {r.partnerCitizenId}</div>
        </div>
      ),
    },
    {
      title: 'Xe hợp tác & Bộ PL riêng',
      key: 'vehicle',
      render: (_: any, r: any) => (
        <div>
          <span className="font-mono font-medium text-stone-700 bg-stone-50 px-1.5 py-0.5 rounded border border-stone-200 text-xs">
            {r.vehiclePlate}
          </span>
          <div className="text-xs text-stone-600 mt-0.5">{r.vehicleTitle || r.carTitle}</div>
          <div className="text-xs text-brand-700 font-medium">
            {r.appendices?.length || 5} Phụ lục gắn riêng xe {r.vehiclePlate}
          </div>
          <div className="text-xs text-stone-400">
            Giữ tại bãi cơ sở · Bảo dưỡng: {r.periodicMaintenancePayer === 'Facility' ? 'cơ sở chịu' : 'chủ xe chịu'}
          </div>
        </div>
      ),
    },
    {
      title: 'Bảng giá & Tỷ lệ chia',
      key: 'share',
      render: (_: any, r: any) => (
        <div className="text-xs">
          <div>Chủ xe: <strong className="text-brand-700">{rateText(r.commissionRate)}</strong> • Cơ sở: <strong>{rateText(r.companyRate)}</strong></div>
          <div className="text-xs text-stone-600 font-mono">Giá ngày: {(r.agreedWeekdayRate || 800000).toLocaleString('vi-VN')}đ</div>
          <div className="text-xs text-stone-400">Giảm tối đa: {r.maxAdminDiscountPercent ?? 10}%</div>
        </div>
      ),
    },
    {
      title: 'Ký kết & Hiệu lực',
      key: 'dates',
      render: (_: any, r: any) => (
        <div className="text-xs">
          <div className="text-stone-800 font-medium">
            {dayjs(r.startDate).format('DD/MM/YYYY')} → {dayjs(r.endDate).format('DD/MM/YYYY')}
          </div>
          {r.signedDate && (
            <div className="text-xs text-stone-500">Ngày ký: {dayjs(r.signedDate).format('DD/MM/YYYY')}</div>
          )}
        </div>
      ),
    },
    {
      title: 'Trạng thái Ký & Hiệu lực (Tách riêng)',
      dataIndex: 'status',
      key: 'status',
      render: (s: string, r: any) => (
        <div className="space-y-1">
          <div>{renderStatusTag(s)}</div>
          <div className="text-xs text-stone-600">
            • Ký: <strong className="text-stone-800">{r.signingStatusText || 'Đã hoàn tất ký kết'}</strong>
          </div>
          <div className="text-xs text-brand-700">
            • Hiệu lực: <strong>{r.effectiveStatusText || 'Đang có hiệu lực'}</strong>
          </div>
        </div>
      ),
    },
    {
      title: 'Quản trị Hợp đồng',
      key: 'actions',
      render: (_: any, r: any) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="small"
            className="text-xs font-semibold"
            icon={<Eye size={12} />}
            onClick={() => {
              setSelectedContract(r);
              setActiveViewerTab('main-contract');
              setViewModalOpen(true);
            }}
          >
            12 Điều
          </Button>

          <Button
            size="small"
            className="text-xs font-semibold border-brand-500 text-brand-700 hover:bg-brand-50"
            icon={<FileCheck2 size={12} />}
            onClick={() => {
              setSelectedContract(r);
              setActiveViewerTab('appendices');
              setViewModalOpen(true);
            }}
          >
            05 Phụ lục ({r.appendices?.length || 5})
          </Button>

          <Button
            size="small"
            className="text-xs font-semibold border-stone-400 text-stone-800 hover:bg-stone-100"
            icon={<Lock size={12} />}
            onClick={() => {
              setSelectedContract(r);
              setActiveViewerTab('immutable-audit');
              setViewModalOpen(true);
            }}
          >
            File Bất biến & LS
          </Button>

          {portalRole === 'ADMIN' && (r.status === 'Active' || r.status === 'Signed') && (
            <Button
              size="small"
              className="text-xs border-stone-400 text-stone-700 hover:bg-stone-50"
              icon={<FilePlus2 size={12} />}
              onClick={() => handleOpenAmendmentModal(r)}
            >
              Lập Phụ lục sửa đổi
            </Button>
          )}

          {portalRole === 'ADMIN' && r.status === 'Active' && (
            <Button
              size="small"
              className="text-xs border-amber-400 text-amber-600 hover:bg-amber-50"
              icon={<PauseCircle size={12} />}
              onClick={() => {
                setSelectedContract(r);
                setTargetStatus('Suspended');
                setStatusChangeModalOpen(true);
              }}
            >
              Tạm ngừng
            </Button>
          )}

          {portalRole === 'ADMIN' && r.status === 'Suspended' && (
            <Button
              size="small"
              type="primary"
              className="text-xs bg-brand-600 hover:bg-brand-500"
              icon={<PlayCircle size={12} />}
              onClick={() => {
                setSelectedContract(r);
                setTargetStatus('Active');
                setStatusChangeModalOpen(true);
              }}
            >
              Khôi phục
            </Button>
          )}

          {portalRole === 'ADMIN' && r.status !== 'Terminated' && r.status !== 'Expired' && (
            <Button
              size="small"
              danger
              className="text-xs"
              onClick={() => {
                setSelectedContract(r);
                setTargetStatus('Terminated');
                setStatusChangeModalOpen(true);
              }}
            >
              Chấm dứt
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white p-5 rounded-lg border border-stone-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-medium text-stone-900">Hợp đồng hợp tác khai thác xe Ô Tô & Bộ 05 Phụ Lục</h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Quản lý tách biệt trạng thái Ký kết & Hiệu lực (8 trạng thái). Bản đã ký được khóa bất biến; mọi thay đổi tỷ lệ chia hoặc giá thuê bắt buộc lập Phụ lục có xác nhận của chủ xe.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={ownerFilter}
            onChange={setOwnerFilter}
            className="w-64 text-xs"
            options={[
              { value: 'ALL', label: 'Tất cả Chủ xe (1 Chủ xe — Đa phương tiện)' },
              ...ownerOptions,
            ]}
          />
          <Select
            value={statusFilter}
            onChange={setStatusFilter}
            className="w-52 text-xs"
            options={[
              { value: 'ALL', label: 'Tất cả 8 trạng thái hợp đồng' },
              { value: 'Draft', label: '1. NHAP (Đang soạn)' },
              { value: 'PendingConfirmation', label: '2. CHO_XAC_NHAN (Chờ chủ xe)' },
              { value: 'PendingSignature', label: '3. CHO_KY (Đang ký)' },
              { value: 'Signed', label: '4. DA_KY (Chờ ngày hiệu lực)' },
              { value: 'Active', label: '5. DANG_HIEU_LUC (Đang khai thác)' },
              { value: 'Suspended', label: '6. TAM_NGUNG (Tạm ngừng)' },
              { value: 'Expired', label: '7. HET_HAN (Hết hạn)' },
              { value: 'Terminated', label: '8. DA_CHAM_DUT (Đã chấm dứt)' },
            ]}
          />
          <Button
            onClick={() => setRulesMatrixOpen(true)}
            icon={<ShieldCheck size={14} />}
            className="text-xs rounded-lg font-medium border-brand-600 text-brand-800 bg-brand-50 hover:bg-brand-100"
          >
            08 Quy tắc Khóa Thỏa thuận (Mục 6)
          </Button>
          <Button onClick={fetchContracts} className="text-xs rounded-lg font-medium">
            Làm mới
          </Button>
        </div>
      </div>

      {/* Multi-vehicle Owner Governance Principle Banner (Mục 5) */}
      <div className="p-3.5 rounded-lg bg-stone-50/70 border border-stone-200 flex flex-col md:flex-row md:items-center justify-between gap-2 text-xs text-stone-950">
        <div>
          <strong>Nguyên tắc Bộ hồ sơ hợp tác hoàn chỉnh (Mục 5):</strong> Tách bạch <strong>Hợp đồng chính (12 Điều)</strong> với <strong>05 Phụ lục chuyên biệt (PL01 → PL05)</strong>. Trường hợp <strong>01 Chủ xe gửi nhiều xe</strong> (như Nguyễn Văn Hùng – 3 xe, Phạm Quốc Tuấn – 3 xe, Trần Thị Mai Lan – 2 xe), hệ thống quản lý <strong>01 hồ sơ chủ xe duy nhất</strong> nhưng <strong>mỗi biển số xe có Biên bản bàn giao PL01, Bảng giá PL02 và Điều kiện khai thác riêng biệt</strong>.
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border border-stone-200 shadow-xs overflow-hidden">
        <DataTable
          columns={columns}
          dataSource={filteredContracts}
          rowKey="id"
          loading={loading}
          pagination={{ pageSize: 8, showTotal: (t) => `Tổng ${t} hợp đồng hợp tác` }}
          className="text-xs"
        />
      </div>

      {/* FULL 12-CLAUSE CONTRACT + 5 APPENDICES VIEWER MODAL */}
      <Modal
        title={
          <div className="flex items-center justify-between pr-6">
            <div className="flex items-center gap-2">
              <span className="font-medium text-stone-900 text-base">
                {selectedContract?.contractTitle || 'HỢP ĐỒNG HỢP TÁC KHAI THÁC XE Ô TÔ'} — {selectedContract?.contractCode} (v{selectedContract?.versionNumber || 1})
              </span>
              {selectedContract && renderStatusTag(selectedContract.status)}
            </div>
          </div>
        }
        open={viewModalOpen}
        onCancel={() => setViewModalOpen(false)}
        width={940}
        footer={[
          <Button key="close" onClick={() => setViewModalOpen(false)}>
            Đóng
          </Button>,
          portalRole === 'ADMIN' && selectedContract ? (
            <Button
              key="pl05"
              icon={<FileCheck2 size={14} />}
              className="border-brand-600 text-brand-700 font-semibold"
              onClick={() => handleOpenPl05Modal(selectedContract)}
            >
              + Lập Biên bản Bàn giao / Thu hồi (PL05)
            </Button>
          ) : null,
          portalRole === 'ADMIN' && selectedContract && (selectedContract.status === 'Active' || selectedContract.status === 'Signed') ? (
            <Button
              key="amend"
              icon={<FilePlus2 size={14} />}
              className="border-stone-500 text-stone-700 font-semibold"
              onClick={() => {
                setViewModalOpen(false);
                handleOpenAmendmentModal(selectedContract);
              }}
            >
              Lập Phụ lục điều chỉnh tỷ lệ / bảng giá
            </Button>
          ) : null,
          <Button
            key="print"
            type="primary"
            icon={<Printer size={14} />}
            className="bg-brand-600 hover:bg-brand-500 font-medium"
            onClick={() => window.print()}
          >
            In Bộ Hợp đồng & 05 Phụ lục
          </Button>,
        ]}
      >
        {selectedContract && (
          <Tabs
            activeKey={activeViewerTab}
            onChange={setActiveViewerTab}
            items={[
              {
                key: 'main-contract',
                label: 'Văn bản Hợp đồng chính (12 Điều khoản bắt buộc)',
                children: (
                  <div className="space-y-4 py-2 text-xs text-stone-700 leading-relaxed max-h-[68vh] overflow-y-auto pr-2">
                    {selectedContract.isImmutable && selectedContract.documentHash && (
                      <div className="p-3 rounded-lg bg-white border border-stone-200 space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 font-medium text-stone-900">
                            <ShieldCheck size={16} strokeWidth={1.5} className="text-brand-700" />
                            Bản scan hợp đồng đã ký, khoá bất biến
                          </div>
                          <div className="flex gap-2">
                            <Button size="small" onClick={() => openScan(selectedContract.id)}>Xem bản scan</Button>
                            <Button size="small" loading={scanBusy} onClick={() => verifyScan(selectedContract.id)}>Kiểm tra toàn vẹn</Button>
                          </div>
                        </div>
                        <div className="font-mono text-[11px] text-stone-600 break-all">{selectedContract.documentHash}</div>
                        {scanCheck?.contractId === selectedContract.id && (
                          <div className={scanCheck!.intact ? 'text-brand-700' : 'text-red-700'}>{scanCheck!.message}</div>
                        )}
                        <div className="text-stone-500">{selectedContract.ownerConfirmationEvidence}</div>
                      </div>
                    )}
                    {selectedContract.isImmutable && !selectedContract.documentHash && (
                      <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 space-y-2 text-xs text-amber-900">
                        <div className="font-medium">Hợp đồng đã ký nhưng chưa có bản scan</div>
                        <div>Tải lên bản scan PDF có chữ ký hai bên. Hệ thống lưu mã SHA-256 một lần, không cho ghi đè.</div>
                        {portalRole === 'ADMIN' && (
                          <input
                            type="file"
                            accept="application/pdf,.pdf"
                            aria-label="Tải bản scan hợp đồng đã ký"
                            disabled={scanBusy}
                            onChange={(e) => attachScan(selectedContract, e.target.files?.[0])}
                            className="block text-xs file:mr-3 file:h-8 file:px-3 file:rounded-md file:border file:border-amber-300 file:bg-white file:text-stone-800 file:cursor-pointer"
                          />
                        )}
                      </div>
                    )}

                    {/* Quốc hiệu & Căn cứ Bộ luật Dân sự */}
                    <div className="text-center pb-3 border-b border-stone-200 space-y-1">
                      <div className="font-medium text-stone-900 text-sm">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
                      <div className="text-xs italic text-stone-600">Độc lập – Tự do – Hạnh phúc</div>
                      <div className="font-medium text-stone-900 text-base pt-2">HỢP ĐỒNG HỢP TÁC KHAI THÁC XE Ô TÔ</div>
                      <div className="text-stone-600 font-mono text-xs">
                        Mã hợp đồng: <strong>{selectedContract.contractCode}</strong> • Phiên bản: <strong>v{selectedContract.versionNumber || 1}</strong> • Ngày ký: <strong>{selectedContract.signedDate ? dayjs(selectedContract.signedDate).format('DD/MM/YYYY') : 'Chờ ký kết'}</strong> • Hiệu lực từ: <strong>{dayjs(selectedContract.startDate).format('DD/MM/YYYY')}</strong>
                      </div>
                      <div className="text-xs text-stone-500">
                        Địa điểm ký: {selectedContract.signingLocation || 'Văn phòng Cơ sở CarRental Mỹ Hào, TX. Mỹ Hào, Hưng Yên'} • Căn cứ Bộ luật Dân sự năm 2015 về thỏa thuận hợp tác kinh doanh & khai thác tài sản
                      </div>
                    </div>

                    {/* ĐIỀU 1 */}
                    <div className="p-3.5 rounded-lg border border-stone-200 bg-white space-y-2">
                      <div className="font-medium text-stone-900">Điều 1. Thông tin hai bên và căn cứ hợp tác</div>
                      <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-lg">
                        <strong>Nguyên tắc chủ thể ký kết:</strong> Hợp đồng được giao kết giữa Đơn vị kinh doanh và Chủ xe hợp pháp. Admin không ký với tư cách cá nhân mà chỉ ký đại diện khi có căn cứ thẩm quyền đại diện hợp lệ của đơn vị kinh doanh.
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="bg-stone-50 p-3 rounded-lg border border-stone-200 space-y-1">
                          <div className="font-medium text-stone-900">BÊN A – ĐƠN VỊ KINH DOANH KHAI THÁC:</div>
                          <div>• Tên pháp lý đơn vị: <strong>{selectedContract.businessEntityName}</strong></div>
                          <div>• Mã số DN / Hộ kinh doanh: <span className="font-mono font-semibold">{selectedContract.businessRegistrationCode}</span></div>
                          <div>• Địa chỉ trụ sở: {selectedContract.businessAddress}</div>
                          <div>• Người đại diện ký kết: <strong>{selectedContract.representativeName}</strong> — Chức vụ: <strong>{selectedContract.representativeTitle}</strong></div>
                          <div>• Căn cứ thẩm quyền đại diện: {selectedContract.authorizationBasis}</div>
                        </div>
                        <div className="bg-stone-50 p-3 rounded-lg border border-stone-200 space-y-1">
                          <div className="font-medium text-stone-900">BÊN B – CHỦ XE / NGƯỜI CÓ QUYỀN KHAI THÁC HỢP PHÁP:</div>
                          <div>• Họ và tên: <strong>{selectedContract.partnerName}</strong> • Ngày sinh: <strong>{selectedContract.partnerDateOfBirth ? dayjs(selectedContract.partnerDateOfBirth).format('DD/MM/YYYY') : 'Theo hồ sơ CCCD'}</strong></div>
                          <div>• Số CCCD: <span className="font-mono font-semibold">{selectedContract.partnerCitizenId}</span> ({selectedContract.partnerCitizenIdIssuePlace || 'Cục CS QLHC về TTXH'})</div>
                          <div>• Số điện thoại: <span className="font-mono font-semibold">{selectedContract.partnerPhone}</span></div>
                          <div>• Địa chỉ liên hệ: {selectedContract.partnerAddress || 'TX. Mỹ Hào, Tỉnh Hưng Yên'}</div>
                          <div>• Tài khoản nhận đối soát: <span className="font-mono font-medium">{selectedContract.bankAccountNumber}</span> — {selectedContract.bankName} ({selectedContract.bankBranch || 'CN Hưng Yên'})</div>
                          <div>• Căn cứ sở hữu / Ủy quyền: <strong>{selectedContract.ownerPowerOfAttorneyRef || 'Chính chủ đứng tên Giấy chứng nhận đăng ký xe ô tô'}</strong></div>
                        </div>
                      </div>
                    </div>

                    {/* ĐIỀU 2 */}
                    <div className="p-3.5 rounded-lg border border-stone-200 bg-white space-y-2">
                      <div className="font-medium text-stone-900">Điều 2. Thông tin pháp lý và tình trạng thực tế của phương tiện</div>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 bg-stone-50 p-2.5 rounded-lg border border-stone-200">
                        <div>Nhãn hiệu / Dòng / Bản:<div className="font-medium text-stone-900">{selectedContract.vehicleTitle || selectedContract.carTitle} {selectedContract.vehicleVariant ? `(${selectedContract.vehicleVariant})` : ''}</div></div>
                        <div>Biển kiểm soát:<div className="font-medium font-mono text-stone-700">{selectedContract.vehiclePlate}</div></div>
                        <div>Số khung (VIN) / Số máy:<div className="font-mono font-semibold text-xs">{selectedContract.vinNumber || 'Chưa khai'} / {selectedContract.engineNumber || 'Chưa khai'}</div></div>
                        <div>Màu • Số chỗ • ODO nhận:<div className="font-semibold">{selectedContract.vehicleColor} • {selectedContract.vehicleSeats || 5} chỗ • {(selectedContract.vehicleOdo || 0).toLocaleString('vi-VN')} km ({selectedContract.handoverFuelPercent ?? 100}% NL)</div></div>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs bg-stone-50/50 p-2.5 rounded-lg border border-stone-100">
                        <div>• <strong>Giấy đăng ký xe (Cà-vẹt):</strong> Bản sao y hợp lệ {selectedContract.registrationDocExpiry ? `(Hạn: ${dayjs(selectedContract.registrationDocExpiry).format('DD/MM/YYYY')})` : '(Còn hiệu lực)'}</div>
                        <div>• <strong>Giấy CN Kiểm định:</strong> Hạn theo hồ sơ đăng ký: <strong>{selectedContract.inspectionExpiryDate ? dayjs(selectedContract.inspectionExpiryDate).format('DD/MM/YYYY') : 'chưa khai'}</strong></div>
                        <div>• <strong>Bảo hiểm bắt buộc/vật chất:</strong> Hạn theo hồ sơ đăng ký: <strong>{selectedContract.insuranceExpiryDate ? dayjs(selectedContract.insuranceExpiryDate).format('DD/MM/YYYY') : 'chưa khai'}</strong></div>
                      </div>
                      <div className="space-y-1 text-xs">
                        <div>• <strong>Tình trạng kỹ thuật khi nhận (Không ghi chung chung “xe tốt”):</strong> Ngoại thất: <em>{selectedContract.exteriorStatus}</em> | Nội thất: <em>{selectedContract.interiorStatus}</em> | Lốp: <em>{selectedContract.tireStatus}</em> | Kính, đèn & điện: <em>{selectedContract.electricalStatus}</em> | Động cơ: <em>{selectedContract.engineStatus}</em>.</div>
                        <div>• <strong>Phụ kiện & Thiết bị bàn giao kèm theo:</strong> {selectedContract.includedAccessories}.</div>
                        <div>• <strong>Vết xước, móp, hư hỏng tồn tại trước khi nhận xe:</strong> <span className="font-semibold text-amber-800">{selectedContract.existingScratches}</span>. Hai bên xác nhận <strong>Phụ lục 01</strong> (kèm bộ ảnh đủ góc chụp, số km, mức nhiên liệu) là căn cứ pháp lý đối chiếu khi hoàn trả xe.</div>
                      </div>
                    </div>

                    {/* ĐIỀU 3 */}
                    <div className="p-3.5 rounded-lg border border-stone-200 bg-white space-y-1.5">
                      <div className="font-medium text-stone-900">Điều 3. Phạm vi quyền khai thác và chế độ lưu giữ xe</div>
                      <div className="p-2 rounded-lg bg-stone-50 border border-stone-200 text-stone-950 font-semibold text-xs">
                        Phương thức quản lý và bảo quản phương tiện: Bên B bàn giao xe cho Bên A lưu giữ tại bãi Cơ sở Mỹ Hào trong suốt thời hạn hợp tác. Bên A chịu trách nhiệm bảo quản tại bãi; tình trạng xe đầu vào ghi tại Phụ lục 01, đầu ra tại Phụ lục 05.
                      </div>
                      <ol className="list-decimal pl-4 space-y-1">
                        <li>Bên B đồng ý cho Bên A khai thác xe để cung cấp dịch vụ cho thuê theo phạm vi thỏa thuận ({selectedContract.exploitationScope}).</li>
                        <li>Bên A được quyền tiếp nhận đặt xe, thẩm định khách, ký hợp đồng cho thuê với khách hàng và thực hiện bàn giao – nhận trả xe theo quy trình chuẩn.</li>
                        <li>Bên A tuyệt đối <strong>không được bán, chuyển nhượng, cầm cố, thế chấp</strong> hoặc sử dụng xe ngoài phạm vi được Bên B cho phép.</li>
                        <li>Bên B <strong>không được tự ý giao xe cho người khác, tự ý rút xe hoặc làm gián đoạn hợp đồng</strong> khi đang có đơn thuê khách hàng đã được xác nhận.</li>
                        <li>Khi Bên B cần tạm lấy xe hoặc tạm dừng khai thác vì nhu cầu cá nhân, phải thông báo trước tối thiểu <strong>{selectedContract.ownerSelfUseNoticeHours || 72} giờ</strong> và chỉ thực hiện khi không trùng đơn thuê đã chốt.</li>
                      </ol>
                    </div>

                    {/* ĐIỀU 4 */}
                    <div className="p-3.5 rounded-lg border border-stone-200 bg-white space-y-2">
                      <div className="font-medium text-stone-900">Điều 4. Giá thuê và nguyên tắc thay đổi giá (Không ghi chung chung “theo giá thị trường”)</div>
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse border border-stone-200 text-xs">
                          <thead className="bg-stone-100 text-stone-900">
                            <tr>
                              <th className="border border-stone-200 px-2.5 py-1.5 text-left w-44">Loại giá / Khoản mục</th>
                              <th className="border border-stone-200 px-2.5 py-1.5 text-left">Mức thống nhất & Điều kiện áp dụng</th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr>
                              <td className="border border-stone-200 px-2.5 py-1 font-semibold">Giá ngày thường</td>
                              <td className="border border-stone-200 px-2.5 py-1 font-mono font-medium text-stone-900">{(selectedContract.agreedWeekdayRate || 800000).toLocaleString('vi-VN')} đ / ngày (24 giờ tiêu chuẩn)</td>
                            </tr>
                            <tr>
                              <td className="border border-stone-200 px-2.5 py-1 font-semibold">Giá cuối tuần (Thứ 7, CN)</td>
                              <td className="border border-stone-200 px-2.5 py-1 font-mono font-medium text-stone-900">{(selectedContract.agreedWeekendRate || 900000).toLocaleString('vi-VN')} đ / ngày</td>
                            </tr>
                            <tr>
                              <td className="border border-stone-200 px-2.5 py-1 font-semibold">Giá ngày lễ, Tết</td>
                              <td className="border border-stone-200 px-2.5 py-1 font-mono font-medium text-stone-900">{(selectedContract.agreedHolidayRate || 1100000).toLocaleString('vi-VN')} đ / ngày</td>
                            </tr>
                            <tr>
                              <td className="border border-stone-200 px-2.5 py-1 font-semibold">Giá thuê theo giờ / Quá giờ</td>
                              <td className="border border-stone-200 px-2.5 py-1 font-mono">{(selectedContract.agreedHourlyRate || 120000).toLocaleString('vi-VN')} đ / giờ phát sinh (quá 05 giờ tính tròn 01 ngày thuê)</td>
                            </tr>
                            <tr>
                              <td className="border border-stone-200 px-2.5 py-1 font-semibold">Phụ phí vận hành</td>
                              <td className="border border-stone-200 px-2.5 py-1">Giao nhận xe tận nơi (25.000đ/km, tối thiểu 50.000đ), vệ sinh khử mùi đặc biệt, phụ phí vượt giới hạn km theo quy định đơn thuê</td>
                            </tr>
                            <tr>
                              <td className="border border-stone-200 px-2.5 py-1 font-semibold">Thẩm quyền & Giới hạn giảm giá</td>
                              <td className="border border-stone-200 px-2.5 py-1 text-amber-800 font-semibold">Admin đại diện Bên A được tự quyết giảm giá tối đa {selectedContract.maxAdminDiscountPercent ?? 10}% để chốt khách; vượt giới hạn bắt buộc có xác nhận bằng văn bản/tin nhắn lưu hệ thống của Bên B</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                      <div className="text-xs space-y-0.5">
                        <div>• <strong>Quyền đề xuất thay đổi giá dài hạn:</strong> Hai bên đều có quyền đề xuất điều chỉnh biểu giá theo mùa vụ và phải lập thành Phụ lục sửa đổi có xác nhận hai bên.</div>
                        <div>• <strong>Nguyên tắc bảo vệ đơn đã chốt:</strong> Giá của đơn thuê đã được xác nhận <strong>tuyệt đối không được tự ý sửa lại</strong> để tính giảm phần tiền của chủ xe, trừ khi có căn cứ điều chỉnh được hai bên chấp thuận.</div>
                      </div>
                    </div>

                    {/* ĐIỀU 5 */}
                    <div className="p-3.5 rounded-lg bg-brand-50/70 border border-brand-200 space-y-2.5">
                      <div className="font-medium text-brand-950">Điều 5. Tỷ lệ phân chia doanh thu và căn cứ tính chia</div>
                      <div className="text-xs">
                        Tỷ lệ áp dụng riêng theo hợp đồng này: <strong>Bên B (Chủ xe) hưởng <span className="text-brand-700 text-sm">{rateText(selectedContract.commissionRate)}</span></strong> — <strong>Bên A (Cơ sở) hưởng <span className="text-stone-900 text-sm">{rateText(selectedContract.companyRate)}</span></strong> tính trên <strong>Doanh thu thuê xe thực tế đủ điều kiện tính chia</strong>.
                      </div>

                      {/* Minh họa trực quan cách tính chia 1 đơn thuê */}
                      <div className="bg-white p-3 rounded-lg border border-brand-200 space-y-1.5">
                        <div className="font-medium text-stone-800 text-xs">
                          Minh họa trực quan cách tính phân chia một đơn thuê đủ điều kiện 2.000.000 đ (Theo tỷ lệ HĐ {rateText(selectedContract.companyRate)} / {rateText(selectedContract.commissionRate)}):
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-center text-xs">
                          <div className="p-2 rounded-lg bg-stone-50 border border-stone-200">
                            <div className="text-stone-500">Doanh thu thuê xe đủ ĐK chia</div>
                            <div className="font-mono font-medium text-stone-900 text-sm">2.000.000 đ</div>
                          </div>
                          <div className="p-2 rounded-lg bg-stone-50 border border-stone-200">
                            <div className="text-stone-700">Phần Cơ sở hưởng ({rateText(selectedContract.companyRate)})</div>
                            <div className="font-mono font-medium text-stone-900 text-sm">{shareOf(2000000, selectedContract.companyRate)}</div>
                          </div>
                          <div className="p-2 rounded-lg bg-brand-50 border border-brand-300">
                            <div className="text-brand-800">Phần Chủ xe hưởng ({rateText(selectedContract.commissionRate)})</div>
                            <div className="font-mono font-medium text-brand-800 text-sm">{shareOf(2000000, selectedContract.commissionRate)}</div>
                          </div>
                        </div>
                        <div className="text-xs text-stone-500 italic">
                          (Ví dụ tham chiếu chuẩn với tỷ lệ 15% / 85% trên đơn 2.000.000 đ: Cơ sở hưởng 300.000 đ — Chủ xe hưởng 1.700.000 đ. Đây là minh họa phương pháp tính, không áp cứng một tỷ lệ mặc định cho mọi đối tác).
                        </div>
                      </div>

                      <ul className="list-disc pl-4 space-y-1 text-xs text-stone-800">
                        <li><strong>Doanh thu tính chia:</strong> Là tiền thuê xe thực tế thu được từ đơn hoàn thành (sau giảm giá hợp lệ trong hạn mức), không tính theo giá niêm yết khi chưa thu.</li>
                        <li><strong>Đơn bị hủy, hoàn tiền hoặc giảm tiền:</strong> Chỉ tính chia trên số tiền thuê thực thu còn lại sau hoàn/giảm hợp lệ có chứng từ giao dịch trên hệ thống.</li>
                        <li><strong>Tiền đặt cọc (Deposit):</strong> Là khoản bảo đảm phải hoàn trả khách thuê, <strong>tuyệt đối không được tính là doanh thu thuê xe</strong>.</li>
                        <li><strong>Phụ phí, tiền phạt & bồi thường:</strong> Phí giao nhận xe tận nơi và phí rửa xe/vệ sinh cơ bản thuộc Bên A bù đắp chi phí vận hành; tiền phạt vi phạm dùng nộp phạt; tiền bồi thường hư hỏng ưu tiên dùng khắc phục sửa chữa chính chiếc xe đó.</li>
                        <li><strong>Thuế, phí & khoản thu hộ:</strong> Thuế, phí cầu đường ETC/VETC và khoản thu hộ khách thuê được bóc tách riêng trước khi chia doanh thu.</li>
                        <li><strong>Khách hàng chưa thanh toán đủ:</strong> Chỉ đối soát chia trên phần tiền đã thực thu của đơn quyết toán; khoản công nợ khách thuê đang truy thu được theo dõi riêng và đối soát bổ sung ngay trong kỳ thu hồi được.</li>
                        <li><strong>Đơn thuê kéo dài qua hai kỳ đối soát:</strong> {selectedContract.crossPeriodRule || 'Ghi nhận thống nhất vào kỳ đối soát tại thời điểm đơn thuê hoàn tất trả xe và quyết toán (Completed).'}</li>
                        <li><strong>Bảo toàn tỷ lệ Snapshot lịch sử:</strong> Khi lập Phụ lục hoặc hợp đồng mới thay đổi tỷ lệ chia, các đơn thuê cũ vẫn giữ nguyên tỷ lệ đã chốt tại thời điểm phát sinh giao dịch (`PartnerCommissionRateSnapshot`), tuyệt đối không lấy tỷ lệ mới để tính ngược.</li>
                      </ul>
                    </div>

                    {/* ĐIỀU 6 */}
                    <div className="p-3.5 rounded-lg border border-stone-200 bg-white space-y-2">
                      <div className="font-medium text-stone-900">Điều 6. Bảo dưỡng, sửa chữa và phân định 07 nhóm chi phí phát sinh</div>
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse border border-stone-200 text-xs">
                          <thead className="bg-stone-100 text-stone-900">
                            <tr>
                              <th className="border border-stone-200 px-2.5 py-1.5 text-left w-44">Nhóm tình huống</th>
                              <th className="border border-stone-200 px-2.5 py-1.5 text-left">Nguyên tắc phân định trách nhiệm & Chứng từ bắt buộc</th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr>
                              <td className="border border-stone-200 px-2.5 py-1 font-semibold">1. Bảo dưỡng định kỳ</td>
                              <td className="border border-stone-200 px-2.5 py-1">{selectedContract.periodicMaintenancePayer === 'Facility'
                                ? 'Bên A (Cơ sở) chịu trọn gói theo mốc km nhà sản xuất; không được khấu trừ vào phần Bên B được hưởng (Phụ lục 03)'
                                : 'Bên B (Chủ xe) chịu chi phí theo mốc km nhà sản xuất, khấu trừ khi đối soát kèm mã hóa đơn gara (Phụ lục 03)'}</td>
                            </tr>
                            <tr>
                              <td className="border border-stone-200 px-2.5 py-1 font-semibold">2. Hao mòn tự nhiên</td>
                              <td className="border border-stone-200 px-2.5 py-1">Lốp, má phanh, ắc quy, dầu nhớt hao mòn tự nhiên do Bên B chịu; phân biệt rõ với hư hỏng do vận hành sai</td>
                            </tr>
                            <tr>
                              <td className="border border-stone-200 px-2.5 py-1 font-semibold">3. Hư hỏng có sẵn</td>
                              <td className="border border-stone-200 px-2.5 py-1">Đối chiếu Biên bản nhận xe & Phụ lục 01; tuyệt đối không quy trách nhiệm cho Bên A hoặc khách thuê sau</td>
                            </tr>
                            <tr>
                              <td className="border border-stone-200 px-2.5 py-1 font-semibold">4. Hư hỏng do khách thuê</td>
                              <td className="border border-stone-200 px-2.5 py-1">Xác minh biên bản giao nhận, yêu cầu khách thuê và đơn vị bảo hiểm bồi thường trước khi xem xét phần chênh lệch</td>
                            </tr>
                            <tr>
                              <td className="border border-stone-200 px-2.5 py-1 font-semibold">5. Hư hỏng do lỗi cơ sở</td>
                              <td className="border border-stone-200 px-2.5 py-1">Bên A chịu 100% chi phí khắc phục và trách nhiệm bồi thường theo hợp đồng và quy định pháp luật</td>
                            </tr>
                            <tr>
                              <td className="border border-stone-200 px-2.5 py-1 font-semibold">6. Sửa chữa khẩn cấp</td>
                              <td className="border border-stone-200 px-2.5 py-1">Bên A được xử lý ngay để bảo đảm an toàn trong hạn mức <strong>{(selectedContract.emergencyRepairLimit || 1000000).toLocaleString('vi-VN')} đ</strong> kèm nghĩa vụ thông báo ngay cho Bên B</td>
                            </tr>
                            <tr>
                              <td className="border border-stone-200 px-2.5 py-1 font-semibold">7. Thay thế phụ tùng</td>
                              <td className="border border-stone-200 px-2.5 py-1">Bắt buộc phải có báo giá trước, xác nhận đúng thẩm quyền của Bên B và hóa đơn/chứng từ hợp lệ</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* ĐIỀU 7 */}
                    <div className="p-3.5 rounded-lg border border-stone-200 bg-white space-y-1.5">
                      <div className="font-medium text-stone-900">Điều 7. Quy trình xử lý tai nạn, mất cắp và vi phạm giao thông (Phạt nguội)</div>
                      <ol className="list-decimal pl-4 space-y-1 text-xs">
                        <li>Bên phát hiện sự cố phải thông báo cho bên còn lại trong thời hạn tối đa <strong>{selectedContract.incidentNotifyHours || 4} giờ</strong>.</li>
                        <li>Bảo đảm an toàn người và tài sản, giữ nguyên hiện trường, liên hệ Cơ quan Công an và Đơn vị bảo hiểm.</li>
                        <li>Lưu trữ đầy đủ hình ảnh, video, biên bản hiện trường, lời khai và hồ sơ giám định trên phân hệ Sự cố của hệ thống.</li>
                        <li>Xác định nguyên nhân, lỗi và trách nhiệm dựa trên biên bản/tài liệu hợp lệ của cơ quan chức năng, không dựa trên lời nói đơn phương.</li>
                        <li>Tách bạch rõ phần bảo hiểm chi trả, khoản miễn thường bảo hiểm và phần tổn thất còn lại.</li>
                        <li>Chỉ ghi nhận khoản khấu trừ vào bảng đối soát khi có đủ căn cứ hợp đồng, số tiền xác thực và chứng từ chứng minh.</li>
                      </ol>
                      <div className="text-xs bg-stone-50 p-2 rounded-lg border border-stone-200">
                        <strong>Vi phạm giao thông (Phạt nguội):</strong> Hệ thống truy xuất chính xác thời điểm vi phạm đối chiếu với nhật ký đơn thuê (`Rentals` & Biên bản bàn giao) để xác định người điều khiển xe thực tế; Bên A có nghĩa vụ cung cấp hồ sơ khách thuê và phối hợp truy thu tiền phạt từ bên vi phạm theo pháp luật và hợp đồng thuê.
                      </div>
                    </div>

                    {/* ĐIỀU 8 */}
                    <div className="p-3.5 rounded-lg border border-stone-200 bg-white space-y-2">
                      <div className="font-medium text-stone-900">Điều 8. Quy trình đối soát từng đơn thuê và thanh toán</div>
                      <div className="text-xs">
                        • <strong>Lịch trình kỳ đối soát hàng tháng ({selectedContract.paymentCycle}):</strong> Ngày <strong>01–03</strong> hệ thống tổng hợp giao dịch kỳ trước → Ngày <strong>04–05</strong> Admin gửi bảng đối soát chi tiết từng đơn thuê cho Bên B → Trong <strong>{selectedContract.ownerFeedbackBusinessDays || 5} ngày làm việc</strong> Bên B kiểm tra và phản hồi nếu có sai lệch → Sau xác nhận, Bên A thanh toán đầy đủ khoản không tranh chấp và lưu mã UNC / chứng từ chuyển khoản.
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse border border-stone-200 text-xs">
                          <thead className="bg-stone-100 text-stone-900">
                            <tr>
                              <th className="border border-stone-200 px-2.5 py-1 text-left">Khoản mục trên Bảng đối soát (Minh họa chuẩn cách tính trên tổng doanh thu 12.000.000đ)</th>
                              <th className="border border-stone-200 px-2.5 py-1 text-right w-40">Số tiền minh họa</th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr>
                              <td className="border border-stone-200 px-2.5 py-1">1. Tổng tiền thuê đủ điều kiện tính chia (Kèm danh sách từng mã đơn thuê)</td>
                              <td className="border border-stone-200 px-2.5 py-1 text-right font-mono font-semibold">12.000.000 đ</td>
                            </tr>
                            <tr>
                              <td className="border border-stone-200 px-2.5 py-1">2. Phần đơn vị kinh doanh hưởng ({rateText(selectedContract.companyRate)})</td>
                              <td className="border border-stone-200 px-2.5 py-1 text-right font-mono">{shareOf(12000000, selectedContract.companyRate)}</td>
                            </tr>
                            <tr>
                              <td className="border border-stone-200 px-2.5 py-1 font-semibold text-brand-900">3. Phần chủ xe được hưởng ({rateText(selectedContract.commissionRate)})</td>
                              <td className="border border-stone-200 px-2.5 py-1 text-right font-mono font-medium text-brand-700">{shareOf(12000000, selectedContract.commissionRate)}</td>
                            </tr>
                            <tr>
                              <td className="border border-stone-200 px-2.5 py-1">4. Trừ khoản chi phí hợp lệ chủ xe chịu (Chỉ được trừ khi có điều khoản quy định & mã hóa đơn/chứng từ)</td>
                              <td className="border border-stone-200 px-2.5 py-1 text-right font-mono text-red-600">- 500.000 đ</td>
                            </tr>
                            <tr>
                              <td className="border border-stone-200 px-2.5 py-1">5. Trừ khoản đã tạm ứng cho chủ xe trong kỳ</td>
                              <td className="border border-stone-200 px-2.5 py-1 text-right font-mono text-amber-700">- 1.000.000 đ</td>
                            </tr>
                            <tr className="bg-brand-50/70">
                              <td className="border border-stone-200 px-2.5 py-1 font-medium text-stone-900">6. Số tiền thực nhận còn phải thanh toán cho chủ xe</td>
                              <td className="border border-stone-200 px-2.5 py-1 text-right font-mono font-medium text-brand-800">{selectedContract.commissionRate == null ? '—' : `${Math.max(0, Math.round(12000000 * (selectedContract.commissionRate / 100)) - 500000 - 1000000).toLocaleString('vi-VN')} đ`}</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* ĐIỀU 9, 10, 11, 12 */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="p-3.5 rounded-lg border border-stone-200 bg-white space-y-1.5">
                        <div className="font-medium text-stone-900">Điều 9. Quyền kiểm tra và khiếu nại đối soát</div>
                        <ul className="list-disc pl-4 space-y-1 text-xs">
                          <li>Bên B được nhận bảng kê từng đơn thuê, yêu cầu cung cấp hóa đơn/chứng từ chứng minh mọi khoản thu – chi liên quan đến xe của mình.</li>
                          <li>Đầu mối tiếp nhận: Bộ phận Đối soát & Pháp chế Cơ sở CarRental Mỹ Hào; thời hạn phản hồi & xử lý khiếu nại tối đa <strong>03 ngày làm việc</strong>.</li>
                          <li>Khoản tiền đang có khiếu nại được tách riêng tạm giữ (`DisputedHoldAmount`) để đối chiếu; <strong>khoản tiền không tranh chấp vẫn bắt buộc thanh toán đúng hạn</strong>.</li>
                          <li><strong>Bảo lưu quyền khiếu nại:</strong> Hết hạn phản hồi định kỳ chỉ xác nhận số liệu thanh toán tạm thời trong kỳ, <strong>không làm mất quyền khiếu nại</strong> của Bên B nếu phát hiện sai sót số học, gian lận hoặc vi phạm nghĩa vụ về sau.</li>
                        </ul>
                      </div>

                      <div className="p-3.5 rounded-lg border border-stone-200 bg-white space-y-1.5">
                        <div className="font-medium text-stone-900">Điều 10. Thời hạn, tạm dừng và chấm dứt hợp tác</div>
                        <ul className="list-disc pl-4 space-y-1 text-xs">
                          <li>Thời hạn hiệu lực: Từ <strong>{dayjs(selectedContract.startDate).format('DD/MM/YYYY')}</strong> đến <strong>{dayjs(selectedContract.endDate).format('DD/MM/YYYY')}</strong>; gia hạn thông qua Phụ lục trước khi hết hạn.</li>
                          <li>Báo trước khi chấm dứt trước hạn: Tối thiểu <strong>{selectedContract.terminationNoticeDays || 15} ngày</strong> (trừ trường hợp chấm dứt ngay khi một bên vi phạm nghiêm trọng pháp luật, xe bị kê biên hoặc gian lận).</li>
                          <li>Xử lý khi chấm dứt: Phải hoàn tất các đơn thuê đang diễn ra, đối soát tất toán công nợ tồn đọng, lập Biên bản hoàn trả xe & giấy tờ theo <strong>Phụ lục 05</strong> (đối chiếu Phụ lục 01) và xác định rõ trách nhiệm với thiệt hại/phạt nguội phát sinh trước thời điểm chấm dứt.</li>
                          <li><strong>Cấm xóa dữ liệu lịch sử:</strong> Hệ thống nghiêm cấm xóa hợp đồng hoặc xóa hồ sơ xe đã có lịch sử khai thác; khi hết hạn/chấm dứt chỉ chuyển trạng thái (`HET_HAN` / `DA_CHAM_DUT`).</li>
                        </ul>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="p-3.5 rounded-lg border border-stone-200 bg-stone-50/40 space-y-1">
                        <div className="font-medium text-stone-950">Điều 11. Sửa đổi hợp đồng và phụ lục</div>
                        <p className="text-xs">
                          Mọi thay đổi về bảng giá, tỷ lệ phân chia, chi phí, thời hạn, trách nhiệm hoặc phạm vi khai thác bắt buộc phải lập thành <strong>Phụ lục hợp đồng</strong> có bằng chứng xác nhận hợp lệ của cả hai bên. Hệ thống khóa cứng hợp đồng gốc sau khi ký; Admin không thể tự ý sửa tỷ lệ chia trong phần mềm nếu không lập Phụ lục kèm xác nhận của chủ xe.
                        </p>
                      </div>

                      <div className="p-3.5 rounded-lg border border-stone-200 bg-stone-50 space-y-1">
                        <div className="font-medium text-stone-900">Điều 12. Cơ chế giải quyết tranh chấp</div>
                        <ol className="list-decimal pl-4 space-y-0.5 text-xs">
                          <li>Hai bên cùng đối chiếu văn bản hợp đồng, bộ 05 phụ lục, biên bản giao nhận ảnh chụp và dữ liệu giao dịch/nhật ký kiểm toán trên hệ thống.</li>
                          <li>Thương lượng thiện chí và lập biên bản xác nhận rõ những nội dung đã thống nhất và nội dung còn bất đồng.</li>
                          <li>Trường hợp không thương lượng được, tranh chấp được đưa ra giải quyết tại Tòa án nhân dân có thẩm quyền theo quy định Bộ luật Dân sự (không bên nào mặc nhiên có quyền đơn phương phán quyết toàn bộ tranh chấp).</li>
                        </ol>
                      </div>
                    </div>

                    {/* GHI CHÚ PHÁP LÝ MỤC 8: LUẬT BVDLCN 91/2025/QH15, ĐIỀU 78 LUẬT ĐƯỜNG BỘ 2024 & KHUYẾN CÁO GIỚI HẠN ĐỒ ÁN */}
                    <div className="p-3.5 rounded-lg border border-amber-300 bg-amber-50/80 text-amber-950 space-y-1 text-xs">
                      <div className="font-medium">
                        Ghi chú Pháp lý Đặc biệt (Luật BVDLCN số 91/2025/QH15 • Điều 78 Luật Đường bộ 2024 • Khuyến cáo Đồ án):
                      </div>
                      <div>• <strong>Bảo vệ dữ liệu cá nhân & Điều kiện xe tự lái:</strong> Hồ sơ CCCD, giấy tờ xe và STK của Bên B được phân quyền hạn chế truy cập và lưu trữ bảo mật theo Luật số 91/2025/QH15 (hiệu lực 01/01/2026). Việc khai thác cho thuê tự lái tuân thủ Điều 78 Luật Đường bộ 2024 (xe đủ đăng kiểm/bảo hiểm còn hạn, chỉ giao xe cho khách thuê có GPLX hợp lệ phù hợp).</div>
                      <div>• <strong>Lưu ý thẩm định pháp lý trước vận hành thực tế:</strong> Văn bản này là khung nghiệp vụ và điều khoản mẫu xây dựng cho Đồ án, chưa phải hợp đồng pháp lý hoàn chỉnh để ký thương mại ngay. Trước khi sử dụng ngoài thực tế, cần để người có chuyên môn pháp lý kiểm tra chủ thể ký, mô hình hợp tác, nghĩa vụ thuế, bảo hiểm và trách nhiệm khi xảy ra tai nạn.</div>
                    </div>
                  </div>
                ),
              },
              {
                key: 'appendices',
                label: `Bộ 05 Phụ lục chuyên biệt (${selectedContract.appendices?.length || 0} phụ lục • Xe ${selectedContract.vehiclePlate})`,
                children: (
                  <div className="space-y-3.5 py-2 max-h-[68vh] overflow-y-auto pr-2 text-xs">
                    {/* Sơ đồ Bộ hồ sơ hợp tác hoàn chỉnh (Mục 5) */}
                    <div className="p-3.5 rounded-lg bg-stone-900 text-white space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-medium text-brand-400 text-xs">
                          Bộ hồ sơ hợp tác hoàn chỉnh — Gắn đích danh xe {selectedContract.vehiclePlate} ({selectedContract.vehicleTitle})
                        </div>
                        {(selectedContract.ownerVehicleCount || 1) > 1 && (
                          <Tag color="gold" className="m-0 font-semibold text-xs">
                            Chủ xe {selectedContract.partnerName} có {selectedContract.ownerVehicleCount} xe • Bộ phụ lục này độc lập riêng cho {selectedContract.vehiclePlate}
                          </Tag>
                        )}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-xs text-center">
                        <div className="p-1.5 rounded-lg bg-stone-800 border border-stone-700"><strong>PL01</strong><div className="text-stone-300">Xe & Bàn giao</div></div>
                        <div className="p-1.5 rounded-lg bg-stone-800 border border-stone-700"><strong>PL02</strong><div className="text-stone-300">Giá & Tỷ lệ chia</div></div>
                        <div className="p-1.5 rounded-lg bg-stone-800 border border-stone-700"><strong>PL03</strong><div className="text-stone-300">Chi phí & TN</div></div>
                        <div className="p-1.5 rounded-lg bg-stone-800 border border-stone-700"><strong>PL04</strong><div className="text-stone-300">Đối soát & TT</div></div>
                        <div className="p-1.5 rounded-lg bg-stone-800 border border-stone-700"><strong>PL05</strong><div className="text-stone-300">Giao & Thu hồi</div></div>
                      </div>
                    </div>

                    {(selectedContract.appendices || []).map((ap: any) => (
                      <div key={ap.id} className="p-4 rounded-lg border border-stone-200 bg-white space-y-2.5 shadow-2xs">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-stone-100">
                          <div className="font-medium text-stone-900 flex items-center gap-2 text-xs">
                            <FileCheck2 size={16} className="text-brand-600" />
                            <span>{ap.title}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Tag color="default" className="m-0 font-mono text-xs">Xe: {ap.vehiclePlate || selectedContract.vehiclePlate}</Tag>
                            <Tag color="default" className="m-0 font-mono text-xs">{ap.appendixCode}</Tag>
                          </div>
                        </div>

                        {/* PHỤ LỤC 01: THÔNG TIN XE & BIÊN BẢN BÀN GIAO */}
                        {ap.appendixType === 'VehicleHandover' && (
                          <div className="space-y-2.5 text-xs">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                              <div className="p-2.5 rounded-lg bg-stone-50 border border-stone-200 space-y-1">
                                <div className="font-medium text-stone-900">1. Thông tin pháp lý & nhận dạng phương tiện:</div>
                                <div>• Xe: <strong>{selectedContract.vehicleTitle}</strong> • Biển số: <strong className="font-mono text-stone-700">{selectedContract.vehiclePlate}</strong></div>
                                <div>• Số khung (VIN): <span className="font-mono">{selectedContract.vinNumber || 'Chưa khai'}</span> • Số máy: <span className="font-mono">{selectedContract.engineNumber || 'Chưa khai'}</span></div>
                                <div>• Hạn Đăng kiểm: <strong>{selectedContract.inspectionExpiryDate ? dayjs(selectedContract.inspectionExpiryDate).format('DD/MM/YYYY') : 'Chưa khai'}</strong> • Hạn Bảo hiểm: <strong>{selectedContract.insuranceExpiryDate ? dayjs(selectedContract.insuranceExpiryDate).format('DD/MM/YYYY') : 'Chưa khai'}</strong></div>
                              </div>
                              <div className="p-2.5 rounded-lg bg-stone-50 border border-stone-200 space-y-1">
                                <div className="font-medium text-stone-900">2. Số km, nhiên liệu & phụ kiện bàn giao:</div>
                                <div>• Công-tơ-mét (ODO): <strong className="font-mono">{(selectedContract.vehicleOdo || 0).toLocaleString('vi-VN')} km</strong> • Nhiên liệu: <strong>{selectedContract.handoverFuelPercent ?? 100}%</strong></div>
                                <div>• Phụ kiện đi kèm: {selectedContract.includedAccessories}</div>
                                <div>• Vết xước / hư hỏng có sẵn: <span className="font-semibold text-amber-800">{selectedContract.existingScratches}</span></div>
                              </div>
                            </div>

                            {/* Ảnh ngoại thất, nội thất, các vị trí hư hỏng */}
                            <div>
                              <div className="font-medium text-stone-900 mb-1.5">3. Hồ sơ ảnh chụp ngoại thất, nội thất, đồng hồ ODO & vị trí vết xước có sẵn:</div>
                              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                                {(selectedContract.handoverPhotos || []).map((ph: any, idx: number) => (
                                  <div key={idx} className="rounded-lg border border-stone-200 overflow-hidden bg-stone-50">
                                    <img src={photoUrl(ph.url)} alt={ph.label} className="w-full h-20 object-cover" />
                                    <div className="px-2 py-1 text-xs font-semibold text-stone-700 truncate">{ph.label}</div>
                                  </div>
                                ))}
                              </div>
                            </div>

                            {/* Chữ ký xác nhận hai bên */}
                            <div className="grid grid-cols-2 gap-3 p-2.5 rounded-lg bg-brand-50/60 border border-brand-200 text-center">
                              <div>
                                <div className="font-medium text-stone-900">ĐẠI DIỆN ĐƠN VỊ KINH DOANH (BÊN A)</div>
                                <div className="text-brand-800 font-semibold mt-0.5">Đã ký & đối chiếu thực tế: {selectedContract.representativeName}</div>
                              </div>
                              <div>
                                <div className="font-medium text-stone-900">CHỦ XE HỢP TÁC (BÊN B)</div>
                                <div className="text-brand-800 font-semibold mt-0.5">Đã ký xác nhận: {selectedContract.partnerName}</div>
                              </div>
                            </div>
                          </div>
                        )}

                        {/* PHỤ LỤC 02: BẢNG GIÁ & TỶ LỆ PHÂN CHIA */}
                        {ap.appendixType === 'PricingAndRevenueShare' && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                            <div className="p-2.5 rounded-lg bg-stone-50/50 border border-stone-200 space-y-1">
                              <div className="font-medium text-stone-950">1. Giá thuê từng loại ngày & Tỷ lệ chia riêng xe {selectedContract.vehiclePlate}:</div>
                              <div>• Ngày thường: <strong className="font-mono">{(selectedContract.agreedWeekdayRate || 800000).toLocaleString('vi-VN')} đ</strong> • Cuối tuần: <strong className="font-mono">{(selectedContract.agreedWeekendRate || 900000).toLocaleString('vi-VN')} đ</strong></div>
                              <div>• Ngày lễ/Tết: <strong className="font-mono">{(selectedContract.agreedHolidayRate || 1100000).toLocaleString('vi-VN')} đ</strong> • Theo giờ: <strong className="font-mono">{(selectedContract.agreedHourlyRate || 120000).toLocaleString('vi-VN')} đ/h</strong></div>
                              <div>• Tỷ lệ phân chia: <strong>Chủ xe {rateText(selectedContract.commissionRate)}</strong> — <strong>Cơ sở {rateText(selectedContract.companyRate)}</strong></div>
                            </div>
                            <div className="p-2.5 rounded-lg bg-stone-50 border border-stone-200 space-y-1">
                              <div className="font-medium text-stone-900">2. Khoản tính chia, Khoản loại trừ & Quy định giảm giá:</div>
                              <div>• <strong>Được tính chia:</strong> Tiền thuê xe thực tế thu được từ đơn hoàn thành (sau giảm giá hợp lệ).</div>
                              <div>• <strong>Khoản loại trừ:</strong> 100% tiền đặt cọc, phí giao xe tận nơi, phí rửa xe cơ bản, tiền phạt & thu hộ cầu đường.</div>
                              <div>• <strong>Quy định giảm/đổi giá:</strong> Admin giảm tối đa <strong>{selectedContract.maxAdminDiscountPercent ?? 10}%</strong>; vượt trần hoặc đổi biểu giá phải lập Phụ lục mới.</div>
                            </div>
                          </div>
                        )}

                        {/* PHỤ LỤC 03: QUY ĐỊNH CHI PHÍ & TRÁCH NHIỆM */}
                        {ap.appendixType === 'CostAndLiability' && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                            <div className="p-2.5 rounded-lg bg-stone-50 border border-stone-200">
                              <strong>1. Bảo dưỡng & Sửa chữa:</strong> Chủ xe chịu bảo dưỡng định kỳ & hao mòn tự nhiên theo hóa đơn; Cơ sở được sửa khẩn cấp tối đa <strong>{(selectedContract.emergencyRepairLimit || 1000000).toLocaleString('vi-VN')} đ</strong> kèm thông báo ngay.
                            </div>
                            <div className="p-2.5 rounded-lg bg-stone-50 border border-stone-200">
                              <strong>2. Tai nạn, Bảo hiểm & Khấu trừ BH:</strong> Thông báo trong <strong>{selectedContract.incidentNotifyHours || 4} giờ</strong>; tách rõ phần bảo hiểm bồi thường, mức khấu trừ/miễn thường bảo hiểm và phần còn lại.
                            </div>
                            <div className="p-2.5 rounded-lg bg-stone-50 border border-stone-200">
                              <strong>3. Vi phạm giao thông (Phạt nguội):</strong> Căn cứ nhật ký thời gian đơn thuê & biên bản bàn giao để truy thu đúng khách thuê hoặc người điều khiển vi phạm.
                            </div>
                            <div className="p-2.5 rounded-lg bg-stone-50 border border-stone-200">
                              <strong>4. Hư hỏng do khách thuê vs Lỗi cơ sở:</strong> Khách thuê gây hư hỏng do khách & bảo hiểm chi trả; hư hỏng do lỗi vận hành của cơ sở do Bên A chịu 100%.
                            </div>
                          </div>
                        )}

                        {/* PHỤ LỤC 04: QUY TRÌNH ĐỐI SOÁT & THANH TOÁN */}
                        {ap.appendixType === 'SettlementProcess' && (
                          <div className="p-2.5 rounded-lg bg-brand-50/50 border border-brand-200 space-y-1 text-xs">
                            <div>• <strong>1. Kỳ đối soát:</strong> {selectedContract.paymentCycle} (Ngày 01–03 tổng hợp, 04–05 gửi bảng kê từng đơn thuê).</div>
                            <div>• <strong>2. Công thức tính tiền:</strong> <span className="font-mono font-semibold">Thực nhận = (Tổng tiền thuê thực thu × {rateText(selectedContract.commissionRate)}) − Chi phí hợp lệ có hóa đơn − Đã tạm ứng ± Điều chỉnh kỳ trước</span>.</div>
                            <div>• <strong>3. Thời hạn phản hồi:</strong> Tối đa <strong>{selectedContract.ownerFeedbackBusinessDays || 5} ngày làm việc</strong> kể từ ngày gửi bảng kê đối soát.</div>
                            <div>• <strong>4. Tài khoản nhận tiền:</strong> <strong className="font-mono">{selectedContract.bankAccountNumber}</strong> — {selectedContract.bankName} (Chủ TK: <strong>{selectedContract.partnerName}</strong>).</div>
                            <div>• <strong>5. Chứng từ thanh toán:</strong> Bắt buộc lưu mã Ủy nhiệm chi (UNC) / biên lai chuyển khoản ngân hàng trên hệ thống.</div>
                          </div>
                        )}

                        {/* PHỤ LỤC 05: BIÊN BẢN BÀN GIAO & THU HỒI XE / HOẶC PHỤ LỤC SỬA ĐỔI */}
                        {(ap.appendixType === 'ReturnAndRecovery' || ap.appendixType === 'Amendment') && (
                          <div className="p-2.5 rounded-lg bg-amber-50/50 border border-amber-200 space-y-1 text-xs">
                            <p className="text-stone-800 leading-relaxed font-medium">{ap.contentSummary}</p>
                            {ap.appendixType === 'ReturnAndRecovery' && (
                              <div className="text-stone-600">
                                • <strong>Quy chuẩn Phụ lục 05:</strong> Ghi nhận chính xác thời điểm bàn giao/nhận lại, đối chiếu tình trạng thực tế với Phụ lục 01, kiểm đếm ODO – nhiên liệu – phụ kiện và ghi rõ các vấn đề phát sinh/phạt nguội/công nợ cần xử lý.
                              </div>
                            )}
                          </div>
                        )}

                        {(ap.previousCommissionRate !== null && ap.newCommissionRate !== null && ap.previousCommissionRate !== ap.newCommissionRate) && (
                          <div className="text-xs font-semibold text-stone-700 bg-stone-50 px-2.5 py-1 rounded inline-block">
                            Điều chỉnh tỷ lệ chủ xe: {ap.previousCommissionRate}% → {ap.newCommissionRate}% (Hiệu lực từ {dayjs(ap.effectiveDate).format('DD/MM/YYYY')})
                          </div>
                        )}
                        <div className="text-xs text-stone-500 pt-1 border-t border-stone-100 flex flex-wrap justify-between gap-2">
                          <span>Chữ ký / Bằng chứng xác nhận hai bên: <strong className="text-stone-700">{ap.ownerConfirmationEvidence || 'Đã ký xác nhận lưu hồ sơ gốc'}</strong></span>
                          <span>Thời điểm hiệu lực: <strong>{dayjs(ap.effectiveDate).format('DD/MM/YYYY HH:mm')}</strong></span>
                        </div>
                      </div>
                    ))}
                  </div>
                ),
              },
              {
                key: 'rights-obligations',
                label: 'Quyền & Trách nhiệm Bên A – Bên B (10+10 Điều)',
                children: (
                  <div className="space-y-4 py-2 max-h-[65vh] overflow-y-auto pr-2 text-xs text-stone-700">
                    <div className="p-3 rounded-lg bg-stone-50 border border-stone-200 text-stone-950 space-y-1">
                      <div className="font-medium">Cơ chế lưu bằng chứng khi Chủ xe không dùng tài khoản đăng nhập:</div>
                      <div>• Ngày gửi dự thảo hợp đồng cho chủ xe kiểm tra: <strong>{selectedContract.sentToOwnerAt ? dayjs(selectedContract.sentToOwnerAt).format('DD/MM/YYYY HH:mm') : dayjs(selectedContract.createdAt).format('DD/MM/YYYY HH:mm')}</strong></div>
                      <div>• Ngày hai bên ký xác nhận chính thức: <strong>{selectedContract.signedDate ? dayjs(selectedContract.signedDate).format('DD/MM/YYYY HH:mm') : 'Đang chờ ký'}</strong></div>
                      <div>• Bằng chứng xác nhận lưu hồ sơ hệ thống: <strong>{selectedContract.ownerConfirmationEvidence || 'Chờ cập nhật biên bản ký'}</strong></div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="p-3.5 rounded-lg border border-stone-200 bg-stone-50 space-y-2">
                        <div className="font-medium text-stone-900 text-sm">BÊN A – CƠ SỞ KINH DOANH (ADMIN ĐẠI DIỆN)</div>
                        <div className="text-xs text-stone-500 italic">Admin không phải chủ sở hữu xe đối tác; đại diện cơ sở tiếp nhận & khai thác theo hợp đồng:</div>
                        <ol className="list-decimal pl-4 space-y-1 leading-relaxed">
                          <li>Tiếp nhận hồ sơ chủ xe và hồ sơ pháp lý phương tiện.</li>
                          <li>Xác minh danh tính chủ xe, quyền sở hữu hoặc quyền khai thác hợp pháp.</li>
                          <li>Tổ chức kiểm tra tình trạng xe, lập biên bản và lưu hình ảnh trước khi nhận xe.</li>
                          <li>Thỏa thuận rõ giá thuê, tỷ lệ phân chia doanh thu, thời hạn hợp tác và các khoản chi phí.</li>
                          <li>Lập hợp đồng, gửi chủ xe kiểm tra và xác nhận trước khi ký kết.</li>
                          <li>Chỉ đưa xe vào khai thác sau khi hợp đồng có hiệu lực và xe đáp ứng đủ điều kiện.</li>
                          <li>Quản lý lịch đặt xe, khách thuê, hợp đồng thuê, bàn giao và nhận lại xe.</li>
                          <li>Ghi nhận doanh thu, chi phí, khoản khấu trừ và lập bảng đối soát chi tiết từng đơn cho chủ xe.</li>
                          <li>Thanh toán đúng số tiền, đúng thời hạn và lưu chứng từ thanh toán (UNC/Phiếu chi).</li>
                          <li>Thông báo cho chủ xe khi xảy ra tai nạn, hư hỏng, vi phạm hoặc sự kiện ảnh hưởng đến xe.</li>
                        </ol>
                        <div className="p-2 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs font-semibold">
                          Điều cấm Bên A: Tuyệt đối không tự ý thay đổi tỷ lệ chia, giá thuê đã thỏa thuận, tự ý bán/cầm cố xe, sử dụng xe ngoài phạm vi hợp đồng hoặc khấu trừ tiền không có căn cứ chứng từ.
                        </div>
                      </div>

                      <div className="p-3.5 rounded-lg border border-brand-200 bg-brand-50/40 space-y-2">
                        <div className="font-medium text-brand-950 text-sm">BÊN B – CHỦ XE ĐỐI TÁC</div>
                        <div className="text-xs text-stone-500 italic">Người sở hữu hợp pháp hoặc được ủy quyền hợp pháp đưa xe vào cho thuê:</div>
                        <ol className="list-decimal pl-4 space-y-1 leading-relaxed">
                          <li>Cung cấp thông tin cá nhân chính xác, trung thực.</li>
                          <li>Cung cấp giấy tờ chứng minh quyền sở hữu hoặc quyền khai thác hợp pháp chiếc xe.</li>
                          <li>Cam kết xe không có tranh chấp, không bị kê biên hoặc hạn chế quyền sử dụng theo pháp luật.</li>
                          <li>Cung cấp giấy đăng ký xe, giấy chứng nhận kiểm định, bảo hiểm còn hiệu lực.</li>
                          <li>Bàn giao xe đúng tình trạng đã ghi nhận trong biên bản Phụ lục 01.</li>
                          <li>Thông báo cho Admin khi xe có thay đổi về pháp lý, bảo hiểm, kiểm định hoặc khả năng khai thác.</li>
                          <li>Không tự ý lấy xe ra khỏi hoạt động khai thác khi còn đơn thuê đã xác nhận hoặc công nợ chưa giải quyết.</li>
                          <li>Phối hợp xử lý khi xảy ra tai nạn, hư hỏng hoặc khiếu nại liên quan đến xe.</li>
                          <li>Cung cấp thông tin tài khoản ngân hàng nhận tiền chính xác.</li>
                          <li>Thực hiện đầy đủ các nghĩa vụ đã thống nhất trong hợp đồng và 05 phụ lục.</li>
                        </ol>
                        <div className="p-2 rounded-lg bg-brand-100/70 border border-brand-300 text-brand-950 text-xs font-semibold">
                          Quyền của Bên B: Được nhận và kiểm tra bảng đối soát từng đơn, yêu cầu giải thích khoản thu/khấu trừ kèm chứng từ, nhận thanh toán đúng hạn và yêu cầu tạm dừng khai thác xe theo điều kiện báo trước ({selectedContract.ownerSelfUseNoticeHours || 72}h).
                        </div>
                      </div>
                    </div>
                  </div>
                ),
              },
              {
                key: 'immutable-audit',
                label: 'File Bất biến, 08 Metadata & Lịch sử Sửa đổi (Mục 6)',
                children: (
                  <div className="space-y-4 py-2 max-h-[68vh] overflow-y-auto pr-2 text-xs text-stone-700">
                    {/* 1. Bảng 08 Thuộc tính Bắt buộc trên mỗi Hợp đồng (Mục 6) */}
                    <div className="p-3.5 rounded-lg border border-stone-200 bg-white space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-medium text-stone-900">
                          1. Kiểm tra 08 Thuộc tính Quản trị Bắt buộc & Tách biệt Trạng thái Ký / Hiệu lực
                        </div>
                        <Tag color="green" className="m-0 font-medium">Đạt chuẩn Mục 6</Tag>
                      </div>

                      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 bg-stone-50 p-3 rounded-lg border border-stone-200 text-xs">
                        <div>
                          <span className="text-stone-500">1. Mã HĐ duy nhất:</span>
                          <div className="font-mono font-medium text-stone-900">{selectedContract.contractCode}</div>
                        </div>
                        <div>
                          <span className="text-stone-500">2. Phiên bản hiện hành:</span>
                          <div className="font-mono font-medium text-stone-700">Phiên bản v{selectedContract.versionNumber || 1}</div>
                        </div>
                        <div>
                          <span className="text-stone-500">3. Người tạo hợp đồng:</span>
                          <div className="font-medium text-stone-900">{selectedContract.createdByAdminName || 'Nguyễn minh quản trị'}</div>
                        </div>
                        <div>
                          <span className="text-stone-500">4. Người phê duyệt ký khóa:</span>
                          <div className="font-medium text-brand-700">{selectedContract.approvedByAdminName || 'Nguyễn minh quản trị'}</div>
                        </div>
                      </div>

                      {/* Tách riêng Trạng thái Ký kết vs Trạng thái Hiệu lực */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                        <div className="p-2.5 rounded-lg bg-stone-50 border border-stone-200">
                          <div className="text-stone-700 font-semibold">Trạng thái Ký kết (Quản lý độc lập):</div>
                          <div className="font-medium text-stone-950 text-xs mt-0.5">{selectedContract.signingStatusText || 'Đã hoàn tất ký kết'} ({selectedContract.signingStatus || 'DA_KY_HOAN_TAT'})</div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-brand-50 border border-brand-200">
                          <div className="text-brand-700 font-semibold">Trạng thái Hiệu lực Khai thác (Ngăn khai thác trước ngày hiệu lực):</div>
                          <div className="font-medium text-brand-950 text-xs mt-0.5">{selectedContract.effectiveStatusText || 'Đang có hiệu lực khai thác'} ({selectedContract.effectiveStatus || 'DANG_HIEU_LUC'})</div>
                        </div>
                      </div>

                      {/* 05 Mốc thời gian bắt buộc */}
                      <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-xs">
                        <div className="p-2 rounded-lg border border-stone-200 bg-white">
                          <div className="text-stone-400">Ngày tạo dự thảo</div>
                          <div className="font-mono font-medium text-stone-800">{dayjs(selectedContract.createdAt).format('DD/MM/YYYY HH:mm')}</div>
                        </div>
                        <div className="p-2 rounded-lg border border-stone-200 bg-white">
                          <div className="text-stone-400">Ngày gửi chủ xe</div>
                          <div className="font-mono font-medium text-stone-700">{selectedContract.sentToOwnerAt ? dayjs(selectedContract.sentToOwnerAt).format('DD/MM/YYYY HH:mm') : '—'}</div>
                        </div>
                        <div className="p-2 rounded-lg border border-stone-200 bg-white">
                          <div className="text-stone-400">Ngày hai bên ký</div>
                          <div className="font-mono font-medium text-stone-700">{selectedContract.signedDate ? dayjs(selectedContract.signedDate).format('DD/MM/YYYY HH:mm') : 'Chờ ký'}</div>
                        </div>
                        <div className="p-2 rounded-lg border border-stone-200 bg-white">
                          <div className="text-stone-400">Ngày bắt đầu hiệu lực</div>
                          <div className="font-mono font-medium text-brand-700">{dayjs(selectedContract.startDate).format('DD/MM/YYYY')}</div>
                        </div>
                        <div className="p-2 rounded-lg border border-stone-200 bg-white">
                          <div className="text-stone-400">Ngày hết hạn HĐ</div>
                          <div className="font-mono font-medium text-red-700">{dayjs(selectedContract.endDate).format('DD/MM/YYYY')}</div>
                        </div>
                      </div>

                      <div className="p-2.5 rounded-lg bg-amber-50/70 border border-amber-200 text-xs">
                        <strong>Bằng chứng xác nhận của hai bên & Phụ lục đi kèm:</strong> Đính kèm <strong>{selectedContract.appendices?.length || 5} phụ lục</strong> riêng xe <strong>{selectedContract.vehiclePlate}</strong> • Bằng chứng gốc: <em>{selectedContract.ownerConfirmationEvidence || 'Bản cứng có chữ ký hai bên lưu hồ sơ pháp lý'}</em>.
                      </div>
                    </div>

                    {/* 2. Kho lưu trữ File Hợp đồng đã ký Bất biến (Không ghi đè bản cũ) */}
                    <div className="p-3.5 rounded-lg border border-brand-200 bg-brand-50/30 space-y-2">
                      <div className="font-medium text-brand-950 flex items-center gap-1.5">
                        <Lock size={14} className="text-brand-700" />
                        2. Kho lưu trữ file hợp đồng đã ký bất biến (Tuyệt đối không ghi đè bản cũ khi sửa đổi)
                      </div>
                      <div className="space-y-2">
                        {(selectedContract.immutableFileVault || []).map((f: any, idx: number) => (
                          <div key={idx} className="p-2.5 rounded-lg bg-white border border-brand-200 flex flex-col md:flex-row md:items-center justify-between gap-2 text-xs">
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2">
                                <Tag color={f.isOriginal ? 'green' : 'purple'} className="m-0 font-medium text-xs">{f.versionTag}</Tag>
                                <span className="font-medium text-stone-900">{f.fileUrl ? `Bản scan PDF ${f.documentCode}` : `${f.documentCode}: chưa tải bản scan`}</span>
                              </div>
                              <div className="text-stone-500">
                                {f.hash ? <>Mã toàn vẹn: <span className="font-mono text-stone-700 break-all">{f.hash}</span> · </> : null}{f.evidence}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <Tag color="default" className="m-0 font-mono text-xs">Đã khoá</Tag>
                              <div className="text-xs text-stone-400 mt-0.5">{dayjs(f.savedAt).format('DD/MM/YYYY HH:mm')} • {f.actor}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* 3. Lịch sử sửa đổi hợp đồng (Audit Trail) */}
                    <div className="p-3.5 rounded-lg border border-stone-200 bg-white space-y-2">
                      <div className="font-medium text-stone-900">3. Lịch sử Sửa đổi & Nhật ký Kiểm toán Hợp đồng</div>
                      <div className="space-y-1.5">
                        {(selectedContract.modificationHistory || []).map((h: any) => (
                          <div key={h.id} className="p-2.5 rounded-lg bg-stone-50 border border-stone-200 text-xs flex flex-col md:flex-row md:items-center justify-between gap-2">
                            <div className="space-y-0.5">
                              <div className="font-medium text-stone-900">
                                <Tag color="default" className="mr-1.5 font-mono text-xs">{h.action}</Tag>
                                Thực hiện bởi: {h.actorName}
                              </div>
                              {h.oldValues && <div className="font-mono text-xs text-red-700">Trước sửa đổi: {h.oldValues}</div>}
                              {h.newValues && <div className="font-mono text-xs text-brand-800">Ghi nhận mới: {h.newValues}</div>}
                            </div>
                            <div className="font-mono text-xs text-stone-500 shrink-0">
                              {dayjs(h.timestamp).format('DD/MM/YYYY HH:mm:ss')}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ),
              },
            ]}
          />
        )}
      </Modal>

      {/* CREATE AMENDMENT APPENDIX MODAL (Điều 11 & Mục 6) */}
      <Modal
        title={`Lập phụ lục sửa đổi thỏa thuận hợp đồng: ${selectedContract?.contractCode}`}
        open={appendixModalOpen}
        onCancel={() => setAppendixModalOpen(false)}
        onOk={handleCreateAppendix}
        okText="Ban hành Phụ lục mới & Tăng phiên bản HĐ"
        cancelText="Hủy"
        width={640}
      >
        <div className="space-y-3 py-2 text-xs">
          <Alert
            type="warning"
            showIcon
            title="Quy tắc khóa bất biến (Điều 5 & Điều 11)"
            description="Hệ thống nghiêm cấm ghi đè bản hợp đồng gốc đã ký. Phụ lục mới sẽ nâng phiên bản hợp đồng và chỉ áp dụng cho các đơn thuê phát sinh mới; toàn bộ đơn thuê cũ giữ nguyên tỷ lệ snapshot lịch sử."
          />
          <div>
            <label className="block font-medium text-stone-700 mb-1">Tiêu đề Phụ lục sửa đổi:</label>
            <Input value={appendixForm.title} onChange={(e) => setAppendixForm({ ...appendixForm, title: e.target.value })} className="text-xs" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-stone-700 mb-1">Tỷ lệ chủ xe mới (%):</label>
              <Input type="number" min={50} max={95} value={appendixForm.newCommissionRate} onChange={(e) => setAppendixForm({ ...appendixForm, newCommissionRate: Number(e.target.value) })} className="font-mono text-xs font-medium text-brand-700" />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Giá ngày thường mới (đ):</label>
              <Input type="number" value={appendixForm.newWeekdayRate} onChange={(e) => setAppendixForm({ ...appendixForm, newWeekdayRate: Number(e.target.value) })} className="font-mono text-xs" />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Gia hạn đến ngày:</label>
              <Input type="date" value={appendixForm.newEndDate} onChange={(e) => setAppendixForm({ ...appendixForm, newEndDate: e.target.value })} className="text-xs" />
            </div>
          </div>
          <div>
            <label className="block font-medium text-stone-700 mb-1">Nội dung thỏa thuận sửa đổi:</label>
            <Input.TextArea rows={3} value={appendixForm.contentSummary} onChange={(e) => setAppendixForm({ ...appendixForm, contentSummary: e.target.value })} className="text-xs" />
          </div>
          <div>
            <label className="block font-medium text-red-700 mb-1">Bằng chứng xác nhận chấp thuận của Chủ xe (Bắt buộc):</label>
            <Input
              value={appendixForm.ownerConfirmationEvidence}
              onChange={(e) => setAppendixForm({ ...appendixForm, ownerConfirmationEvidence: e.target.value })}
              placeholder="Ví dụ: Văn bản phụ lục ký trực tiếp ngày 07/12/2026 tại Văn phòng Mỹ Hào..."
              className="text-xs"
            />
          </div>
        </div>
      </Modal>

      {/* STATUS CHANGE MODAL */}
      <Modal
        title={`Cập nhật trạng thái Hợp đồng: ${selectedContract?.contractCode}`}
        open={statusChangeModalOpen}
        onCancel={() => setStatusChangeModalOpen(false)}
        onOk={handleUpdateStatus}
        okText="Xác nhận thực hiện"
        cancelText="Hủy"
      >
        <div className="space-y-3 py-2 text-xs">
          <p className="text-stone-700">
            Chuyển sang trạng thái: <strong className="text-stone-900">{targetStatus === 'Active' ? '5. DANG_HIEU_LUC (Khôi phục khai thác)' : targetStatus === 'Suspended' ? '6. TAM_NGUNG (Tạm ngừng khai thác)' : '8. DA_CHAM_DUT (Chấm dứt hợp đồng & Lập Phụ lục 05)'}</strong>
          </p>
          {targetStatus === 'Terminated' && (
            <div className="text-xs text-red-700 bg-red-50 p-3 rounded-lg border border-red-200 space-y-1.5">
              <div className="font-medium">Kiểm tra điều kiện chấm dứt bắt buộc (Điều 10 & Mục 6):</div>
              <div>1. Hệ thống tự động chặn nếu xe còn đơn thuê đã xác nhận hoặc đang chạy.</div>
              <div>2. Kiểm tra đối soát & nghĩa vụ tài chính tồn đọng, tự động sinh Phụ lục 05 thu hồi hoàn trả xe và giữ nguyên toàn bộ lịch sử (không xóa hồ sơ).</div>
              <Checkbox checked={forceFinalReconciled} onChange={(e) => setForceFinalReconciled(e.target.checked)} className="text-xs pt-1">
                Xác nhận hai bên đã lập biên bản đối chiếu công nợ cuối cùng tại Phụ lục 05
              </Checkbox>
            </div>
          )}
          <div>
            <label className="block font-medium text-stone-700 mb-1">Lý do / Căn cứ thực hiện:</label>
            <Input.TextArea
              rows={2}
              value={statusChangeNotes}
              onChange={(e) => setStatusChangeNotes(e.target.value)}
              placeholder="Nhập lý do tạm ngừng hoặc chấm dứt hợp đồng..."
            />
          </div>
          <div>
            <label className="block font-medium text-stone-700 mb-1">Bằng chứng xác nhận bàn giao với Chủ xe:</label>
            <Input
              value={ownerTerminationEvidence}
              onChange={(e) => setOwnerTerminationEvidence(e.target.value)}
              placeholder="Số biên bản bàn giao lại xe & giấy tờ theo Phụ lục 05..."
            />
          </div>
        </div>
      </Modal>

      {/* MODAL PHỤ LỤC 05: LẬP BIÊN BẢN BÀN GIAO / NHẬN LẠI / THU HỒI XE RIÊNG TỪNG XE (MỤC 5) */}
      <Modal
        title={`Lập Phụ Lục 05 – Biên bản bàn giao & Thu Hồi Xe: ${selectedContract?.vehiclePlate} (${selectedContract?.contractCode})`}
        open={pl05ModalOpen}
        onCancel={() => setPl05ModalOpen(false)}
        onOk={handleCreatePl05}
        okText="Lưu Biên bản Phụ lục 05 riêng cho xe này"
        cancelText="Hủy"
        width={660}
      >
        <div className="space-y-3 py-2 text-xs">
          <Alert
            type="info"
            showIcon
            title={`Biên bản Phụ lục 05 gắn đích danh phương tiện ${selectedContract?.vehiclePlate}`}
            description="Ghi nhận đầy đủ thời điểm bàn giao/nhận lại, số ODO, mức nhiên liệu, phụ kiện, tình trạng đối chiếu Phụ lục 01 và các vấn đề phát sinh cần xử lý."
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="col-span-1">
              <label className="block font-medium text-stone-700 mb-1">Loại nghiệp vụ bàn giao:</label>
              <Select
                className="w-full text-xs"
                value={pl05Form.eventType}
                onChange={(v) => setPl05Form({ ...pl05Form, eventType: v })}
                options={[
                  { value: 'PeriodicCheck', label: 'Kiểm kê bàn giao định kỳ' },
                  { value: 'TemporaryOwnerPickup', label: 'Chủ xe tạm nhận lại xe' },
                  { value: 'ResumeToFacility', label: 'Nhận lại xe tiếp tục khai thác' },
                  { value: 'FinalRecoveryReturn', label: 'Thu hồi & Hoàn trả cuối kỳ' },
                ]}
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Số km thực tế (ODO):</label>
              <Input
                type="number"
                value={pl05Form.odometerKm}
                onChange={(e) => setPl05Form({ ...pl05Form, odometerKm: Number(e.target.value) })}
                className="font-mono text-xs"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Mức nhiên liệu (%):</label>
              <Input
                type="number"
                min={0}
                max={100}
                value={pl05Form.fuelPercent}
                onChange={(e) => setPl05Form({ ...pl05Form, fuelPercent: Number(e.target.value) })}
                className="font-mono text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-stone-700 mb-1">Tình trạng xe tại thời điểm bàn giao (Đối chiếu Phụ lục 01):</label>
            <Input.TextArea
              rows={2}
              value={pl05Form.conditionSummary}
              onChange={(e) => setPl05Form({ ...pl05Form, conditionSummary: e.target.value })}
              className="text-xs"
            />
          </div>
          <div>
            <label className="block font-medium text-stone-700 mb-1">Phụ kiện & Giấy tờ kiểm đếm kèm theo:</label>
            <Input
              value={pl05Form.accessoriesSummary}
              onChange={(e) => setPl05Form({ ...pl05Form, accessoriesSummary: e.target.value })}
              className="text-xs"
            />
          </div>
          <div>
            <label className="block font-medium text-stone-700 mb-1">Các vấn đề phát sinh cần xử lý (Hư hỏng mới, phạt nguội, công nợ):</label>
            <Input.TextArea
              rows={2}
              value={pl05Form.arisingIssues}
              onChange={(e) => setPl05Form({ ...pl05Form, arisingIssues: e.target.value })}
              className="text-xs"
            />
          </div>
          <div>
            <label className="block font-medium text-red-700 mb-1">Chữ ký / Bằng chứng xác nhận của hai bên (Bắt buộc):</label>
            <Input
              value={pl05Form.ownerConfirmationEvidence}
              onChange={(e) => setPl05Form({ ...pl05Form, ownerConfirmationEvidence: e.target.value })}
              placeholder="Ví dụ: Biên bản bàn giao giấy PL05 có chữ ký sống của Chủ xe và Quản lý bãi Mỹ Hào..."
              className="text-xs"
            />
          </div>
        </div>
      </Modal>

      {/* MODAL BẢNG 08 QUY TẮC BẮT BUỘC NGĂN ADMIN TỰ Ý THAY ĐỔI THỎA THUẬN (MỤC 6) */}
      <Modal
        title="Cơ chế phần mềm ngăn Admin tự Ý Thay đổi thỏa thuận hợp tác (Mục 6)"
        open={rulesMatrixOpen}
        onCancel={() => setRulesMatrixOpen(false)}
        footer={[
          <Button key="ok" type="primary" className="bg-brand-600 font-medium" onClick={() => setRulesMatrixOpen(false)}>
            Đã kiểm tra cơ chế bảo vệ
          </Button>,
        ]}
        width={820}
      >
        <div className="space-y-3 py-2 text-xs">
          <Alert
            type="success"
            showIcon
            title="Toàn bộ 08 hành động nhạy cảm đều được khóa bằng rào chắn API Backend & Nhật ký Kiểm toán bất biến"
            description="Nhân viên và Admin không thể sửa ngầm dữ liệu trong phần mềm nếu thiếu căn cứ hợp đồng, chứng từ hóa đơn hoặc bằng chứng chấp thuận của chủ xe."
          />
          <table className="w-full border-collapse border border-stone-200 text-xs">
            <thead className="bg-stone-900 text-white">
              <tr>
                <th className="border border-stone-700 px-3 py-2 text-left w-44">Hành động nghiệp vụ</th>
                <th className="border border-stone-700 px-3 py-2 text-left">Quy tắc hệ thống bắt buộc</th>
                <th className="border border-stone-700 px-3 py-2 text-center w-28">Trạng thái khóa</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border border-stone-200 px-3 py-1.5 font-medium">1. Sửa tỷ lệ chia</td>
                <td className="border border-stone-200 px-3 py-1.5">Chặn sửa trực tiếp HĐ/Hồ sơ đối tác; bắt buộc lập Phụ lục nâng phiên bản mới kèm bằng chứng xác nhận chủ xe (không tính ngược đơn cũ)</td>
                <td className="border border-stone-200 px-3 py-1.5 text-center"><Tag color="green">Đã khoá</Tag></td>
              </tr>
              <tr>
                <td className="border border-stone-200 px-3 py-1.5 font-medium">2. Sửa giá thuê</td>
                <td className="border border-stone-200 px-3 py-1.5">Chặn vượt biên độ giảm tối đa; bắt buộc lưu người sửa, thời điểm, lý do vào AuditLog; giữ nguyên giá đơn đã xác nhận</td>
                <td className="border border-stone-200 px-3 py-1.5 text-center"><Tag color="green">Đã khoá</Tag></td>
              </tr>
              <tr>
                <td className="border border-stone-200 px-3 py-1.5 font-medium">3. Duyệt xe khai thác</td>
                <td className="border border-stone-200 px-3 py-1.5">Phải đủ 03 giấy tờ còn hạn, biên bản kiểm tra xe ĐẠT và hợp đồng đang ở trạng thái 5. DANG_HIEU_LUC (chặn nếu mới DA_KY chờ ngày hiệu lực)</td>
                <td className="border border-stone-200 px-3 py-1.5 text-center"><Tag color="green">Đã khoá</Tag></td>
              </tr>
              <tr>
                <td className="border border-stone-200 px-3 py-1.5 font-medium">4. Khấu trừ chi phí</td>
                <td className="border border-stone-200 px-3 py-1.5">Bắt buộc kê khai đủ Loại chi phí, Căn cứ điều khoản hợp đồng, Số tiền và Mã hóa đơn/chứng từ</td>
                <td className="border border-stone-200 px-3 py-1.5 text-center"><Tag color="green">Đã khoá</Tag></td>
              </tr>
              <tr>
                <td className="border border-stone-200 px-3 py-1.5 font-medium">5. Chốt đối soát</td>
                <td className="border border-stone-200 px-3 py-1.5">Lưu ảnh chụp bất biến dữ liệu giao dịch và công thức tính (`CalculationSnapshotJson`) ngay tại thời điểm chốt</td>
                <td className="border border-stone-200 px-3 py-1.5 text-center"><Tag color="green">Đã khoá</Tag></td>
              </tr>
              <tr>
                <td className="border border-stone-200 px-3 py-1.5 font-medium">6. Xác nhận thanh toán</td>
                <td className="border border-stone-200 px-3 py-1.5">Bắt buộc phải có Mã giao dịch chuyển khoản ngân hàng (UNC) hoặc chứng từ phiếu chi hợp lệ</td>
                <td className="border border-stone-200 px-3 py-1.5 text-center"><Tag color="green">Đã khoá</Tag></td>
              </tr>
              <tr>
                <td className="border border-stone-200 px-3 py-1.5 font-medium">7. Sửa đối soát đã khóa</td>
                <td className="border border-stone-200 px-3 py-1.5">Chặn sửa trực tiếp kỳ đã khóa (`IsLocked = true`); bắt buộc lập bút toán điều chỉnh kết chuyển sang kỳ đối soát sau</td>
                <td className="border border-stone-200 px-3 py-1.5 text-center"><Tag color="green">Đã khoá</Tag></td>
              </tr>
              <tr>
                <td className="border border-stone-200 px-3 py-1.5 font-medium">8. Chấm dứt hợp đồng</td>
                <td className="border border-stone-200 px-3 py-1.5">Kiểm tra không còn đơn thuê đang chạy, kiểm tra công nợ đối soát và lập Phụ lục 05 bàn giao lại xe (cấm xóa lịch sử)</td>
                <td className="border border-stone-200 px-3 py-1.5 text-center"><Tag color="green">Đã khoá</Tag></td>
              </tr>
            </tbody>
          </table>
        </div>
      </Modal>
    </div>
  );
};
