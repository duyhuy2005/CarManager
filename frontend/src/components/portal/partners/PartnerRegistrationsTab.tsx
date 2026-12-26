import React, { useState, useEffect } from 'react';
import { partnerRegistrationsApi, photoUrl } from '../../../api';
import type { SystemUser } from '../../../types';
import { Tag, Button, Modal, Input, Select, Alert, Badge, Steps } from 'antd';
import { message, modal } from '../../../antdStatic';
import { DataTable } from '../DataTable';
import {
  UserCheck,
  CheckCircle2,
  ShieldCheck,
  Car,
  Search,
  Eye,
  FileSignature,
  Plus,
  FileCheck2
} from 'lucide-react';
import dayjs from 'dayjs';
import { rateText } from '../../../revenueSplit';

import { useFacility, facilityAddress } from '../../../facility';
interface PartnerRegistrationsTabProps {
  portalRole: 'ADMIN' | 'STAFF';
  currentUser?: any;
  users: SystemUser[];
  onRefreshData?: () => void;
}

export const PartnerRegistrationsTab: React.FC<PartnerRegistrationsTabProps> = ({
  portalRole,
  currentUser,
  users,
  onRefreshData,
}) => {
  const facility = useFacility();
  const [registrations, setRegistrations] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchKeyword, setSearchKeyword] = useState<string>('');

  // Selected Detail Modal
  const [selectedRegId, setSelectedRegId] = useState<number | null>(null);
  const [detailData, setDetailData] = useState<any | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [detailModalOpen, setDetailModalOpen] = useState<boolean>(false);

  // Action Modals State
  const [assignStaffModalOpen, setAssignStaffModalOpen] = useState<boolean>(false);
  const [selectedStaffId, setSelectedStaffId] = useState<number | undefined>(undefined);

  const [supplementModalOpen, setSupplementModalOpen] = useState<boolean>(false);
  const [supplementNotes, setSupplementNotes] = useState<string>('');

  // Modal xác nhận bổ sung đủ giấy tờ pháp lý (Bước 2)
  const [supplementDocsModalOpen, setSupplementDocsModalOpen] = useState<boolean>(false);
  const [supplementDocsForm, setSupplementDocsForm] = useState({
    inspectionExpiryDate: '',
    insuranceExpiryDate: '',
    confirmationNotes: '',
  });

  // Modal tiếp nhận đăng ký trực tiếp tại cơ sở Mỹ Hào (Bước 1 - Nguồn: Trực tiếp tại cơ sở)
  const [walkInModalOpen, setWalkInModalOpen] = useState<boolean>(false);
  const [walkInForm, setWalkInForm] = useState({
    fullName: '',
    phoneNumber: '',
    citizenId: '',
    // Thông tin chủ xe và xe nhập theo giấy tờ thật chủ xe mang tới, không điền sẵn xe mẫu
    permanentAddress: '',
    bankAccountNumber: '',
    bankName: '',
    bankBranch: '',
    make: '',
    model: '',
    variant: '',
    licensePlate: '',
    yearOfManufacture: 2023,
    seats: 5,
    transmission: 'Tự động',
    fuelType: 'Xăng',
    currentOdometerKm: 0,
    expectedRentalPricePerDay: 0,
    hasFullDocsAtCounter: true,
  });

  const [scheduleModalOpen, setScheduleModalOpen] = useState<boolean>(false);
  const [scheduleNotes, setScheduleNotes] = useState<string>('');

  const [inspectionModalOpen, setInspectionModalOpen] = useState<boolean>(false);
  // Biên bản kiểm tra ghi đúng những gì nhân viên thấy trên xe: không điền sẵn kết quả "đạt"
  const [inspectionForm, setInspectionForm] = useState({
    actualOdo: 0,
    actualFuel: 0,
    exteriorStatus: '',
    interiorStatus: '',
    tireStatus: '',
    engineStatus: '',
    electricalStatus: '',
    airConditioningStatus: '',
    safetyStatus: '',
    existingScratchesAndDamages: '',
    includedAccessories: '',
    ownerConfirmationNote: '',
    isPassed: false,
    overallEvaluation: '',
    recommendations: '',
  });

  const [createContractModalOpen, setCreateContractModalOpen] = useState<boolean>(false);
  const [contractForm, setContractForm] = useState({
    businessEntityName: 'Cơ sở Kinh doanh & Cho thuê Ô tô CarRental Mỹ Hào',
    businessRegistrationCode: 'HKD-89F8001268',
    representativeName: 'Nguyễn minh quản trị',
    representativeTitle: 'Chủ cơ sở / Đại diện hợp pháp',
    authorizationBasis: 'Giấy chứng nhận ĐK HKD số 89F8001268 do UBND TX. Mỹ Hào cấp',
    ownerPowerOfAttorneyRef: '',
    custodyMode: 'FacilityCustody',
    periodicMaintenancePayer: 'Owner' as 'Owner' | 'Facility',
    agreedWeekdayRate: 850000,
    agreedWeekendRate: 950000,
    agreedHolidayRate: 1200000,
    agreedHourlyRate: 120000,
    maxAdminDiscountPercent: 10,
    emergencyRepairLimit: 1000000,
    startDate: dayjs().format('YYYY-MM-DD'),
    endDate: dayjs().add(1, 'year').format('YYYY-MM-DD'),
    commissionRate: 80, // 80% cho chủ xe - 20% cơ sở
    termsAndConditions: 'HỢP ĐỒNG HỢP TÁC KHAI THÁC XE Ô TÔ (12 Điều khoản & 05 Phụ lục): Doanh thu tính chia là tiền thuê thực thu (loại trừ 100% tiền đặt cọc). Mọi khoản khấu trừ phải có chứng từ hợp lệ. Khóa bất biến sau khi ký, sửa đổi phải lập Phụ lục.',
    notes: 'Hợp đồng hợp tác khai thác xe ô tô 01 năm tại TX. Mỹ Hào, Hưng Yên.',
  });

  const [signModalOpen, setSignModalOpen] = useState<boolean>(false);
  const [ownerSignEvidence, setOwnerSignEvidence] = useState<string>('');
  const [signedScanFile, setSignedScanFile] = useState<File | null>(null);
  const [signing, setSigning] = useState<boolean>(false);

  const [rejectModalOpen, setRejectModalOpen] = useState<boolean>(false);
  const [rejectionReason, setRejectionReason] = useState<string>('');

  // Fetch registrations
  const fetchRegistrations = async () => {
    try {
      setLoading(true);
      const params: any = {};
      if (statusFilter !== 'ALL') params.status = statusFilter;
      if (searchKeyword.trim()) params.search = searchKeyword.trim();

      const res = await partnerRegistrationsApi.getAll(params);
      if (res.success) {
        setRegistrations(res.data);
      }
    } catch {
      message.error('Không thể tải danh sách hồ sơ đăng ký đối tác.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRegistrations();
  }, [statusFilter]);

  // Open Detail
  const handleOpenDetail = async (id: number) => {
    setSelectedRegId(id);
    setDetailModalOpen(true);
    setDetailLoading(true);
    try {
      const res = await partnerRegistrationsApi.getDetail(id);
      if (res.success) {
        setDetailData(res.data);
      }
    } catch {
      message.error('Không thể tải chi tiết hồ sơ đối tác.');
    } finally {
      setDetailLoading(false);
    }
  };

  // Assign staff
  const handleAssignStaff = async () => {
    if (!selectedRegId || !selectedStaffId) {
      message.warning('Vui lòng chọn nhân viên phụ trách.');
      return;
    }
    try {
      const res = await partnerRegistrationsApi.assignStaff(selectedRegId, selectedStaffId);
      if (res.success) {
        message.success(res.message);
        setAssignStaffModalOpen(false);
        handleOpenDetail(selectedRegId);
        fetchRegistrations();
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi phân công nhân viên.');
    }
  };

  // Nhân viên tự nhận hồ sơ chưa có người phụ trách (quản trị viên mới phân công người khác)
  const handleClaim = async () => {
    if (!selectedRegId || !currentUser?.id) return;
    try {
      const res = await partnerRegistrationsApi.assignStaff(selectedRegId, currentUser.id);
      message.success(res.message);
      handleOpenDetail(selectedRegId);
      fetchRegistrations();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không nhận được hồ sơ.');
    }
  };

  const [uploadingDoc, setUploadingDoc] = useState<string | null>(null);
  const uploadLegalDoc = async (kind: 'Registration' | 'Inspection' | 'Insurance' | 'Ownership', file?: File) => {
    if (!selectedRegId || !file) return;
    setUploadingDoc(kind);
    try {
      const res = await partnerRegistrationsApi.uploadLegalDoc(selectedRegId, kind, file);
      message.success(res.message);
      handleOpenDetail(selectedRegId);
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không tải được bản scan.');
    } finally {
      setUploadingDoc(null);
    }
  };
  const openLegalDoc = async (kind: 'Registration' | 'Inspection' | 'Insurance' | 'Ownership') => {
    if (!selectedRegId) return;
    try {
      await partnerRegistrationsApi.openLegalDoc(selectedRegId, kind);
    } catch {
      message.error('Không mở được bản scan. Hồ sơ chưa có bản scan loại này trong kho, hoặc bạn không phụ trách hồ sơ.');
    }
  };

  // Request supplement
  const handleRequestSupplement = async () => {
    if (!selectedRegId || !supplementNotes.trim()) {
      message.warning('Vui lòng nhập nội dung cần bổ sung.');
      return;
    }
    try {
      const res = await partnerRegistrationsApi.requestSupplement(selectedRegId, supplementNotes.trim());
      if (res.success) {
        message.success(res.message);
        setSupplementModalOpen(false);
        setSupplementNotes('');
        handleOpenDetail(selectedRegId);
        fetchRegistrations();
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi gửi yêu cầu bổ sung.');
    }
  };

  // Confirm supplemented legal documents (Bước 2: Bổ sung đủ giấy tờ)
  const handleConfirmSupplementDocs = async () => {
    if (!selectedRegId) return;
    if (!supplementDocsForm.inspectionExpiryDate || !supplementDocsForm.insuranceExpiryDate) {
      message.warning('Nhập ngày hết hạn ghi trên sổ đăng kiểm và giấy bảo hiểm.');
      return;
    }
    try {
      const res = await partnerRegistrationsApi.supplementDocs(selectedRegId, {
        inspectionExpiryDate: dayjs(supplementDocsForm.inspectionExpiryDate).toISOString(),
        insuranceExpiryDate: dayjs(supplementDocsForm.insuranceExpiryDate).toISOString(),
        confirmationNotes: supplementDocsForm.confirmationNotes,
      });
      if (res.success) {
        message.success(res.message);
        setSupplementDocsModalOpen(false);
        handleOpenDetail(selectedRegId);
        fetchRegistrations();
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi cập nhật bổ sung giấy tờ.');
    }
  };

  // Submit Walk-in Direct Registration at Facility Counter (Bước 1)
  const handleWalkInSubmit = async () => {
    if (!walkInForm.fullName.trim() || !walkInForm.phoneNumber.trim() || !walkInForm.citizenId.trim() || walkInForm.licensePlate.trim().length < 6) {
      message.warning('Vui lòng nhập đầy đủ Họ tên, SĐT, CCCD 12 số và Biển số xe.');
      return;
    }
    if (!walkInForm.make.trim() || !walkInForm.model.trim() || walkInForm.currentOdometerKm <= 0 || walkInForm.expectedRentalPricePerDay <= 0) {
      message.warning('Nhập hãng, dòng xe, số km trên đồng hồ và giá thuê chủ xe mong muốn theo xe thật.');
      return;
    }
    try {
      const res = await partnerRegistrationsApi.submit({
        registrationSource: 'Trực tiếp tại cơ sở Mỹ Hào',
        confirmNoDisputeOrLien: true,
        fullName: walkInForm.fullName.trim(),
        phoneNumber: walkInForm.phoneNumber.trim(),
        citizenId: walkInForm.citizenId.trim(),
        permanentAddress: walkInForm.permanentAddress,
        contactAddress: walkInForm.permanentAddress,
        bankAccountNumber: walkInForm.bankAccountNumber,
        bankName: walkInForm.bankName,
        bankBranch: walkInForm.bankBranch,
        make: walkInForm.make,
        model: walkInForm.model,
        variant: walkInForm.variant,
        licensePlate: walkInForm.licensePlate.trim().toUpperCase(),
        yearOfManufacture: walkInForm.yearOfManufacture,
        seats: walkInForm.seats,
        transmission: walkInForm.transmission,
        fuelType: walkInForm.fuelType,
        currentOdometerKm: walkInForm.currentOdometerKm,
        expectedRentalPricePerDay: walkInForm.expectedRentalPricePerDay,
        // Ảnh xe và bản scan giấy tờ không lấy ảnh mẫu: nhân viên phụ trách tải bản scan thật ở bước bổ sung giấy tờ
        agreeTerms: true,
        agreeDataProcessing: true,
      });
      if (res.success) {
        message.success(`Đã tiếp nhận hồ sơ trực tiếp tại quầy, mã hồ sơ ${res.registrationCode}`);
        setWalkInModalOpen(false);
        fetchRegistrations();
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi tạo hồ sơ trực tiếp tại cơ sở.');
    }
  };

  // Schedule inspection
  const handleScheduleInspection = async () => {
    if (!selectedRegId || !scheduleNotes.trim()) {
      message.warning('Vui lòng nhập thông tin lịch hẹn kiểm tra.');
      return;
    }
    try {
      const res = await partnerRegistrationsApi.scheduleInspection(selectedRegId, scheduleNotes.trim());
      if (res.success) {
        message.success(res.message);
        setScheduleModalOpen(false);
        setScheduleNotes('');
        handleOpenDetail(selectedRegId);
        fetchRegistrations();
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi hẹn lịch kiểm tra.');
    }
  };

  // Record inspection
  const handleRecordInspection = async () => {
    if (!selectedRegId) return;
    try {
      const payload = {
        actualOdometerKm: inspectionForm.actualOdo,
        actualFuelPercent: inspectionForm.actualFuel,
        exteriorStatus: inspectionForm.exteriorStatus,
        interiorStatus: inspectionForm.interiorStatus,
        tireStatus: inspectionForm.tireStatus,
        engineAndTransmissionStatus: inspectionForm.engineStatus,
        electricalAndLightingStatus: inspectionForm.electricalStatus,
        airConditioningStatus: inspectionForm.airConditioningStatus,
        safetyEquipmentStatus: inspectionForm.safetyStatus,
        existingScratchesAndDamages: inspectionForm.existingScratchesAndDamages,
        includedAccessories: inspectionForm.includedAccessories,
        ownerConfirmationNote: inspectionForm.ownerConfirmationNote,
        isPassed: inspectionForm.isPassed,
        overallEvaluation: inspectionForm.overallEvaluation,
        recommendations: inspectionForm.recommendations,
      };
      const res = await partnerRegistrationsApi.recordInspection(selectedRegId, payload);
      if (res.success) {
        message.success(res.message);
        setInspectionModalOpen(false);
        handleOpenDetail(selectedRegId);
        fetchRegistrations();
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi lập biên bản kiểm tra.');
    }
  };

  // Create contract (12 Điều khoản + Tự động khởi tạo 05 Phụ lục)
  const handleCreateContract = async () => {
    if (!selectedRegId) return;
    if (contractForm.commissionRate < 50 || contractForm.commissionRate > 95) {
      message.warning('Tỷ lệ phân chia chủ xe hưởng thông thường từ 70% đến 85%.');
      return;
    }
    try {
      const payload = {
        businessEntityName: contractForm.businessEntityName,
        businessRegistrationCode: contractForm.businessRegistrationCode,
        representativeName: contractForm.representativeName,
        representativeTitle: contractForm.representativeTitle,
        custodyMode: 'FacilityCustody',
        periodicMaintenancePayer: contractForm.periodicMaintenancePayer,
        agreedWeekdayRate: contractForm.agreedWeekdayRate,
        agreedWeekendRate: contractForm.agreedWeekendRate,
        agreedHolidayRate: contractForm.agreedHolidayRate,
        maxAdminDiscountPercent: contractForm.maxAdminDiscountPercent,
        emergencyRepairLimit: contractForm.emergencyRepairLimit,
        startDate: dayjs(contractForm.startDate).toISOString(),
        endDate: dayjs(contractForm.endDate).toISOString(),
        commissionRate: contractForm.commissionRate,
        termsAndConditions: contractForm.termsAndConditions,
        notes: contractForm.notes,
      };
      const res = await partnerRegistrationsApi.createContract(selectedRegId, payload);
      if (res.success) {
        message.success('Đã lập Hợp đồng 12 Điều khoản & Bộ 05 Phụ lục tiêu chuẩn (Trạng thái: Đã gửi chủ xe xác nhận)');
        setCreateContractModalOpen(false);
        handleOpenDetail(selectedRegId);
        fetchRegistrations();
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi lập hợp đồng hợp tác.');
    }
  };

  // Sign contract with Owner Confirmation Evidence & Immutable Lock
  const handleSignContract = async () => {
    if (!selectedRegId) return;
    if (!signedScanFile) {
      message.warning('Chọn tệp PDF bản scan hợp đồng đã có chữ ký hai bên');
      return;
    }
    setSigning(true);
    try {
      const res = await partnerRegistrationsApi.signContract(selectedRegId, signedScanFile, ownerSignEvidence.trim());
      if (res.success) {
        message.success(res.message);
        setSignModalOpen(false);
        setSignedScanFile(null);
        handleOpenDetail(selectedRegId);
        fetchRegistrations();
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi ký hợp đồng.');
    } finally {
      setSigning(false);
    }
  };

  // Approve & Activate Vehicle
  const handleApprove = async () => {
    if (!selectedRegId) return;
    modal.confirm({
      title: 'Phê duyệt chính thức & Tạo xe vào hệ thống khai thác',
      content: (
        <div className="space-y-2 text-xs text-stone-700">
          <p>
            Hệ thống sẽ thực hiện giao dịch nguyên tử (Atomic Database Transaction):
          </p>
          <ul className="list-disc pl-4 space-y-1 text-stone-600">
            <li>Tạo hồ sơ Chủ xe chính thức (Bảng Partners) nếu chưa có.</li>
            <li><strong>Tạo phương tiện mới vào Bảng Xe (Vehicles)</strong> với phân loại <code>OwnershipType = Partner</code>.</li>
            <li>Gắn hợp đồng hợp tác có hiệu lực và kích hoạt xe ở trạng thái <code>Sẵn sàng cho thuê</code>.</li>
            <li>Đánh dấu hồ sơ đăng ký thành <code>Đã phê duyệt (Approved)</code>.</li>
          </ul>
          <p className="font-semibold text-brand-700 mt-2">
            Thao tác này chỉ được thực hiện bởi Admin và có cơ chế bảo vệ chống duyệt trùng lặp.
          </p>
        </div>
      ),
      okText: 'Phê duyệt & Đưa xe vào khai thác',
      cancelText: 'Xem lại',
      okButtonProps: { className: 'bg-brand-600 hover:bg-brand-700 font-medium' },
      width: 520,
      onOk: async () => {
        try {
          const res = await partnerRegistrationsApi.approve(selectedRegId);
          if (res.success) {
            message.success(`Đã duyệt. Xe biển số ${res.licensePlate} đã chính thức được đưa vào đội xe của cơ sở.`);
            setDetailModalOpen(false);
            fetchRegistrations();
            if (onRefreshData) onRefreshData();
          }
        } catch (err: any) {
          message.error(err.response?.data?.message || 'Lỗi khi phê duyệt hồ sơ.');
        }
      },
    });
  };

  // Reject
  const handleReject = async () => {
    if (!selectedRegId || !rejectionReason.trim()) {
      message.warning('Vui lòng nhập lý do từ chối.');
      return;
    }
    try {
      const res = await partnerRegistrationsApi.reject(selectedRegId, rejectionReason.trim());
      if (res.success) {
        message.success(res.message);
        setRejectModalOpen(false);
        setRejectionReason('');
        handleOpenDetail(selectedRegId);
        fetchRegistrations();
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi từ chối hồ sơ.');
    }
  };

  // Status tag renderer
  const renderStatusTag = (status: string, statusText?: string) => {
    switch (status) {
      case 'Pending':
        return <Tag color="gold" className="font-semibold">{statusText || 'Chờ tiếp nhận'}</Tag>;
      case 'Verifying':
        return <Tag color="default" className="font-semibold">{statusText || 'Đang xác minh'}</Tag>;
      case 'SupplementRequired':
        return <Tag color="gold" className="font-semibold">{statusText || 'Cần bổ sung'}</Tag>;
      case 'PendingInspection':
        return <Tag color="default" className="font-semibold">{statusText || 'Chờ kiểm tra xe'}</Tag>;
      case 'Inspected':
        return <Tag color="default" className="font-semibold">{statusText || 'Đã kiểm tra xe'}</Tag>;
      case 'PendingContract':
        return <Tag color="default" className="font-semibold">{statusText || 'Chờ ký HĐ'}</Tag>;
      case 'ContractSigned':
        return <Tag color="default" className="font-semibold">{statusText || 'Đã ký HĐ'}</Tag>;
      case 'Approved':
        return <Tag color="green" className="font-medium">{statusText || 'Đã phê duyệt'}</Tag>;
      case 'Rejected':
        return <Tag color="red" className="font-semibold">{statusText || 'Từ chối'}</Tag>;
      case 'Cancelled':
        return <Tag color="default">{statusText || 'Đã hủy'}</Tag>;
      default:
        return <Tag>{status}</Tag>;
    }
  };

  // Columns for registrations table
  const columns = [
    {
      title: 'Mã hồ sơ & Nguồn',
      dataIndex: 'registrationCode',
      key: 'registrationCode',
      render: (code: string, r: any) => (
        <div>
          <div className="font-mono font-medium text-stone-800 text-xs">{code}</div>
          <Tag color={r.registrationSource?.includes('Trực tiếp') ? 'purple' : 'cyan'} className="m-0 mt-0.5 text-xs">
            {r.registrationSource || 'Website'}
          </Tag>
        </div>
      ),
    },
    {
      title: 'Chủ xe',
      key: 'owner',
      render: (_: any, r: any) => (
        <div>
          <div className="font-medium text-stone-900 text-xs">{r.fullName}</div>
          <div className="text-xs text-stone-500 font-mono">{r.phoneNumber} • {r.citizenId}</div>
        </div>
      ),
    },
    {
      title: 'Phương tiện đề xuất',
      key: 'vehicle',
      render: (_: any, r: any) => (
        <div>
          <div className="font-medium text-stone-800 text-xs">{r.carTitle}</div>
          <div className="inline-block bg-stone-100 text-stone-700 font-mono text-xs font-medium px-1.5 py-0.5 rounded border border-stone-200 mt-0.5">
            {r.licensePlate}
          </div>
        </div>
      ),
    },
    {
      title: 'Giá mong muốn',
      dataIndex: 'expectedRentalPricePerDay',
      key: 'price',
      render: (p: number) => <span className="font-semibold text-brand-700 text-xs">{p?.toLocaleString('vi-VN')} đ/ngày</span>,
    },
    {
      title: 'Trạng thái',
      key: 'status',
      render: (_: any, r: any) => renderStatusTag(r.status, r.statusText),
    },
    {
      title: 'Nhân viên',
      dataIndex: 'assignedStaffName',
      key: 'staff',
      render: (s: string) => s ? <span className="text-xs text-stone-700">{s}</span> : <span className="text-xs text-stone-400 italic">Chưa phân công</span>,
    },
    {
      title: 'Ngày nộp',
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (d: string) => <span className="text-xs text-stone-500">{dayjs(d).format('DD/MM/YYYY HH:mm')}</span>,
    },
    {
      title: 'Thao tác',
      key: 'actions',
      render: (_: any, r: any) => (
        <Button
          type="primary"
          size="small"
          icon={<Eye size={12} />}
          className="bg-brand-600 hover:bg-brand-500 text-xs font-semibold"
          onClick={() => handleOpenDetail(r.id)}
        >
          Chi tiết
        </Button>
      ),
    },
  ];

  const staffOptions = users
    .filter((u) => u.role === 'Staff' || u.role === 'Admin')
    .map((u) => ({
      value: u.id,
      label: `${u.fullName} (${u.role === 'Admin' ? 'Admin' : 'Nhân viên'})`,
    }));

  // Ánh xạ trạng thái hồ sơ sang Bước hiện tại trong Quy trình 8 Bước chuẩn (Mục 2)
  const getCurrent8StepIndex = (status?: string) => {
    switch (status) {
      case 'Pending':
        return 0; // Bước 1: Tiếp nhận đăng ký
      case 'Verifying':
      case 'SupplementRequired':
        return 1; // Bước 2: Xác minh chủ xe & giấy tờ
      case 'PendingInspection':
        return 2; // Bước 3: Kiểm tra xe thực tế
      case 'Inspected':
        return 3; // Bước 4: Admin thỏa thuận hợp tác
      case 'PendingContract':
      case 'ContractSigned':
        return 4; // Bước 5: Lập và ký hợp đồng
      case 'Approved':
        return 6; // Đã qua Bước 6 (Phê duyệt) & đang ở Bước 7 (Đưa xe vào khai thác SAN_SANG) -> sẵn sàng Bước 8
      default:
        return 0;
    }
  };

  return (
    <div className="space-y-5">
      {/* Quy trình 8 Bước chuẩn Mục 2 & Chốt chặn chống đưa xe lên Website sớm */}
      <div className="bg-brand-50/70 p-4 rounded-lg border border-brand-200 space-y-2.5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
          <div className="text-xs font-medium text-brand-950">
            Quy trình 08 bước chuẩn tiếp nhận & đưa xe đối tác vào khai thác (Chống bỏ bước)
          </div>
          <span className="text-xs font-semibold text-red-700 bg-red-50 px-2.5 py-0.5 rounded-full border border-red-200">
            Chốt chặn cứng: Nghiêm cấm bỏ qua Kiểm tra xe & Ký hợp đồng để đưa xe lên Website trước!
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 text-xs">
          {[
            '1. Tiếp nhận ĐK (Web / Tại quầy)',
            '2. Xác minh chủ xe & giấy tờ',
            '3. Kiểm tra xe thực tế (Ảnh/Vết xước)',
            '4. Admin thỏa thuận giá & tỷ lệ',
            '5. Lập & ký HĐ 12 Điều + 5 PL',
            '6. Admin phê duyệt xe đối tác',
            '7. Khai thác (HĐ hiệu lực + SAN_SANG)',
            '8. Đối soát từng đơn & Thanh toán',
          ].map((stepLabel, idx) => (
            <div key={idx} className="bg-white p-2 rounded-lg border border-brand-100 font-semibold text-stone-700 leading-snug">
              {stepLabel}
            </div>
          ))}
        </div>
      </div>

      {/* Header Banner */}
      <div className="bg-white p-6 rounded-lg border border-stone-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-medium text-stone-900">Quản lý hồ sơ đăng ký đối tác</h2>
            <Badge count={registrations.filter((r) => r.status === 'Pending').length} overflowCount={99} />
          </div>
          <p className="text-xs text-stone-500 mt-0.5">
            Hồ sơ chưa đủ giấy tờ hoặc chưa ký hợp đồng bắt buộc giữ ở trạng thái chờ — không được coi là xe đối tác đã phê duyệt
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="primary"
            icon={<Plus size={14} />}
            className="bg-brand-600 hover:bg-brand-500 text-xs font-medium rounded-lg"
            onClick={() => setWalkInModalOpen(true)}
          >
            Tiếp nhận trực tiếp tại cơ sở
          </Button>
          <Input
            placeholder="Tìm theo mã, tên, SĐT, biển số, đủ 12 số CCCD"
            value={searchKeyword}
            onChange={(e) => setSearchKeyword(e.target.value)}
            onPressEnter={fetchRegistrations}
            prefix={<Search size={14} className="text-stone-400" />}
            className="w-64 text-xs rounded-lg"
          />
          <Select
            value={statusFilter}
            onChange={setStatusFilter}
            className="w-44 text-xs"
            options={[
              { value: 'ALL', label: 'Tất cả trạng thái' },
              { value: 'Pending', label: 'Chờ tiếp nhận' },
              { value: 'Verifying', label: 'Đang xác minh' },
              { value: 'SupplementRequired', label: 'Cần bổ sung hồ sơ' },
              { value: 'PendingInspection', label: 'Chờ kiểm tra xe' },
              { value: 'Inspected', label: 'Đã kiểm tra xe' },
              { value: 'PendingContract', label: 'Chờ ký hợp đồng' },
              { value: 'ContractSigned', label: 'Đã ký hợp đồng' },
              { value: 'Approved', label: 'Đã phê duyệt khai thác' },
              { value: 'Rejected', label: 'Từ chối' },
            ]}
          />
          <Button onClick={fetchRegistrations} className="text-xs rounded-lg font-medium">
            Làm mới
          </Button>
        </div>
      </div>

      {/* Main Table */}
      <div className="bg-white rounded-lg border border-stone-200 shadow-xs overflow-hidden">
        <DataTable
          columns={columns}
          dataSource={registrations}
          rowKey="id"
          loading={loading}
          pagination={{ pageSize: 10, showTotal: (t) => `Tổng ${t} hồ sơ` }}
          className="text-xs"
        />
      </div>

      {/* DETAIL DRAWER / MODAL */}
      <Modal
        title={
          <div className="flex items-center justify-between pr-6">
            <div className="flex items-center gap-2">
              <span className="font-medium text-stone-900 text-base">Hồ Sơ: {detailData?.registrationCode}</span>
              {detailData && renderStatusTag(detailData.status, detailData.statusText)}
            </div>
            <div className="text-xs text-stone-400 font-mono">
              Ngày gửi: {dayjs(detailData?.createdAt).format('DD/MM/YYYY HH:mm')}
            </div>
          </div>
        }
        open={detailModalOpen}
        onCancel={() => setDetailModalOpen(false)}
        footer={null}
        width={920}
      >
        {detailLoading ? (
          <div className="py-12 text-center text-stone-500 text-xs">Đang tải dữ liệu hồ sơ...</div>
        ) : detailData ? (
          <div className="space-y-5 py-2 text-xs">
            {/* 8-Step Live Stepper inside Detail Modal */}
            <div className="p-3 bg-stone-50 rounded-lg border border-stone-200">
              <div className="flex items-center justify-between mb-2 text-xs text-stone-600">
                <span>Nguồn tiếp nhận: <strong className="text-stone-900">{detailData.registrationSource || 'Website'}</strong></span>
                <span>Cam kết không tranh chấp / không kê biên: <strong className="text-brand-700">{detailData.confirmNoDisputeOrLien !== false ? 'Đã cam kết hợp lệ' : 'Chưa xác nhận'}</strong></span>
              </div>
              <Steps
                size="small"
                current={getCurrent8StepIndex(detailData.status)}
                status={detailData.status === 'Rejected' ? 'error' : detailData.status === 'SupplementRequired' ? 'process' : undefined}
                items={[
                  { title: '1. Tiếp nhận' },
                  { title: '2. Xác minh GT' },
                  { title: '3. Kiểm tra xe' },
                  { title: '4. Thỏa thuận' },
                  { title: '5. Ký HĐ & 5 PL' },
                  { title: '6. Phê duyệt' },
                  { title: '7. Khai thác' },
                  { title: '8. Đối soát' },
                ]}
              />
            </div>

            {/* Workflow Alert */}
            {detailData.status === 'Pending' && (
              <Alert
                title="Hồ sơ mới nộp"
                description="Chủ xe vừa gửi hồ sơ đăng ký hợp tác. Vui lòng tiếp nhận và phân công nhân viên cơ sở liên hệ xác minh thông tin."
                type="warning"
                showIcon
              />
            )}
            {detailData.status === 'SupplementRequired' && (
              <Alert
                title="Hồ sơ đang yêu cầu bổ sung"
                description={`Lý do: ${detailData.supplementNotes || 'Cần bổ sung hình ảnh hoặc giấy tờ còn thiếu.'}`}
                type="warning"
                showIcon
              />
            )}
            {detailData.status === 'Approved' && (
              <Alert
                title="Xe đã được phê duyệt chính thức"
                description={`Xe biển số [${detailData.licensePlate}] đã được tạo thành công trong danh mục xe khai thác của cơ sở Mỹ Hào và liên kết hợp đồng đối tác.`}
                type="success"
                showIcon
              />
            )}
            {detailData.status === 'Rejected' && (
              <Alert
                title="Hồ sơ đã bị từ chối"
                description={`Lý do: ${detailData.rejectionReason || 'Không đáp ứng điều kiện tiếp nhận xe của cơ sở.'}`}
                type="error"
                showIcon
              />
            )}

            {/* Grid 2 Columns: Owner & Vehicle */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Chủ xe */}
              <div className="bg-stone-50 p-4 rounded-lg border border-stone-200 space-y-2">
                <div className="font-medium text-stone-900 text-sm flex items-center gap-1.5 text-brand-800">
                  <UserCheck size={16} /> Thông tin chủ xe
                </div>
                <div className="space-y-1 text-stone-700">
                  <div><strong>Họ và tên:</strong> {detailData.fullName}</div>
                  <div><strong>Số điện thoại:</strong> <span className="font-mono">{detailData.phoneNumber}</span></div>
                  <div><strong>Số CCCD:</strong> <span className="font-mono">{detailData.citizenId}</span> {detailData.citizenIdIssueDate ? `(Cấp ${dayjs(detailData.citizenIdIssueDate).format('DD/MM/YYYY')} tại ${detailData.citizenIdIssuePlace || 'C06'})` : ''}</div>
                  {detailData.email && <div><strong>Email:</strong> {detailData.email}</div>}
                  <div><strong>Địa chỉ liên hệ:</strong> {detailData.contactAddress || detailData.permanentAddress || 'Chưa cung cấp'}</div>
                  {detailData.bankAccountNumber && (
                    <div className="mt-2 pt-2 border-t border-stone-200">
                      <div><strong>Tài khoản thụ hưởng:</strong> <span className="font-mono font-medium text-stone-800">{detailData.bankAccountNumber}</span> ({detailData.bankName} - CN {detailData.bankBranch || 'Hưng Yên'})</div>
                    </div>
                  )}
                </div>
              </div>

              {/* Xe */}
              <div className="bg-stone-50 p-4 rounded-lg border border-stone-200 space-y-2">
                <div className="font-medium text-stone-900 text-sm flex items-center gap-1.5 text-stone-800">
                  <Car size={16} /> Thông tin phương tiện
                </div>
                <div className="space-y-1 text-stone-700">
                  <div><strong>Hãng & Dòng xe:</strong> {detailData.make} {detailData.model} {detailData.variant || ''}</div>
                  <div><strong>Biển số xe:</strong> <span className="font-mono font-medium text-stone-700 bg-white px-2 py-0.5 rounded border border-stone-200">{detailData.licensePlate}</span></div>
                  <div><strong>Năm sản xuất / Màu:</strong> {detailData.yearOfManufacture} • {detailData.color}</div>
                  <div><strong>Thông số:</strong> {detailData.seats} chỗ • Hộp số {detailData.transmission} • Nhiên liệu {detailData.fuelType}</div>
                  <div><strong>Số ODO hiện tại:</strong> <span className="font-mono font-semibold">{detailData.currentOdometerKm?.toLocaleString('vi-VN')} km</span></div>
                  <div><strong>Giá thuê mong muốn:</strong> <span className="font-medium text-brand-700">{detailData.expectedRentalPricePerDay?.toLocaleString('vi-VN')} đ/ngày</span></div>
                  <div><strong>Thời gian hợp tác dự kiến:</strong> {detailData.expectedCooperationDuration || '1 năm'}</div>
                </div>
              </div>
            </div>

            {/* Ảnh xe thực tế & Giấy tờ an toàn */}
            <div className="bg-stone-50 p-4 rounded-lg border border-stone-200 space-y-3">
              <div className="font-medium text-stone-900 text-sm flex items-center gap-1.5">
                <ShieldCheck size={16} className="text-brand-600" /> Ảnh Phương Tiện & Tài liệu pháp lý
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {detailData.frontPhotoUrl && (
                  <div className="rounded-lg border border-stone-200 bg-white p-1 text-center">
                    <img src={photoUrl(detailData.frontPhotoUrl)} alt="Đầu xe" className="w-full h-24 object-cover rounded" />
                    <div className="text-xs text-stone-500 mt-1">Đầu xe</div>
                  </div>
                )}
                {detailData.rearPhotoUrl && (
                  <div className="rounded-lg border border-stone-200 bg-white p-1 text-center">
                    <img src={photoUrl(detailData.rearPhotoUrl)} alt="Đuôi xe" className="w-full h-24 object-cover rounded" />
                    <div className="text-xs text-stone-500 mt-1">Đuôi xe</div>
                  </div>
                )}
                {detailData.interiorPhotoUrl && (
                  <div className="rounded-lg border border-stone-200 bg-white p-1 text-center">
                    <img src={photoUrl(detailData.interiorPhotoUrl)} alt="Nội thất" className="w-full h-24 object-cover rounded" />
                    <div className="text-xs text-stone-500 mt-1">Nội thất xe</div>
                  </div>
                )}
                {detailData.odometerPhotoUrl && (
                  <div className="rounded-lg border border-stone-200 bg-white p-1 text-center">
                    <img src={photoUrl(detailData.odometerPhotoUrl)} alt="Taplo ODO" className="w-full h-24 object-cover rounded" />
                    <div className="text-xs text-stone-500 mt-1">Taplo / ODO</div>
                  </div>
                )}
              </div>

              {/* Giấy tờ & Phân quyền truy cập PDPL Luật 91/2025/QH15 */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-200 text-xs">
                <span className="font-semibold text-stone-700">Tài liệu đã nộp:</span>
                {(detailData.hasRegistrationDoc ?? Boolean(detailData.registrationDocUrl)) ? <Tag color="green">Đăng ký xe</Tag> : <Tag color="default">Chưa có Đăng ký xe</Tag>}
                {(detailData.hasInspectionDoc ?? Boolean(detailData.inspectionCertificateUrl)) ? <Tag color="green">Sổ đăng kiểm</Tag> : <Tag color="default">Chưa có Đăng kiểm</Tag>}
                {(detailData.hasInsuranceDoc ?? Boolean(detailData.insuranceDocUrl)) ? <Tag color="green">Bảo hiểm xe</Tag> : <Tag color="default">Chưa có Bảo hiểm</Tag>}
                {(detailData.hasOwnershipDoc ?? Boolean(detailData.proofOfOwnershipDocUrl)) && <Tag color="default">Giấy tờ chứng minh sở hữu</Tag>}
                {detailData.canAccessFullLegalDocs === false ? (
                  <Tag color="gold" className="font-semibold">
                    Luật BVDLCN 91/2025/QH15: Đã ẩn file giấy tờ gốc & che CCCD/SĐT/STK đối với Nhân viên không trực tiếp thẩm định
                  </Tag>
                ) : (
                  <Tag color="default">Quyền xem giấy tờ gốc hợp lệ (Admin / NV được phân công)</Tag>
                )}
              </div>
            </div>

            {/* Biên bản kiểm tra xe thực tế nếu có */}
            {detailData.inspections && detailData.inspections.length > 0 && (
              <div className="bg-stone-50 p-4 rounded-lg border border-stone-200 space-y-3">
                <div className="font-medium text-stone-900 text-sm flex items-center gap-1.5">
                  <CheckCircle2 size={16} className="text-stone-700" /> Kết quả kiểm tra xe thực tế tại cơ sở
                </div>
                {detailData.inspections.map((insp: any) => (
                  <div key={insp.id} className="bg-white p-3 rounded-lg border border-stone-100 space-y-1.5 text-xs text-stone-700">
                    <div className="flex items-center justify-between">
                      <div className="font-semibold text-stone-900">
                        Biên bản ngày {dayjs(insp.inspectionDate).format('DD/MM/YYYY HH:mm')} — Người kiểm định: {insp.inspectorStaffName || 'Nhân viên cơ sở'}
                      </div>
                      {insp.isPassed ? <Tag color="green" className="font-medium">Đạt</Tag> : <Tag color="red" className="font-medium">KHÔNG ĐẠT</Tag>}
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs text-stone-600 bg-stone-50 p-2 rounded">
                      <div>• Động cơ & hộp số: {insp.engineAndTransmissionStatus}</div>
                      <div>• Ngoại thất & thân vỏ: {insp.exteriorStatus}</div>
                      <div>• Nội thất & taplo: {insp.interiorStatus}</div>
                      <div>• Tình trạng lốp xe: {insp.tireStatus}</div>
                      <div>• Hệ thống điện & đèn: {insp.electricalAndLightingStatus}</div>
                      <div>• Điều hòa nhiệt độ: {insp.airConditioningStatus}</div>
                    </div>
                    <div><strong>Đánh giá chung:</strong> {insp.overallEvaluation}</div>
                    {insp.recommendations && <div><strong>Khuyến nghị:</strong> {insp.recommendations}</div>}
                  </div>
                ))}
              </div>
            )}

            {/* Hợp đồng hợp tác nếu đã lập */}
            {detailData.contract && (
              <div className="bg-brand-50 p-4 rounded-lg border border-brand-200 space-y-2">
                <div className="font-medium text-brand-950 text-sm flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <FileSignature size={16} className="text-brand-700" /> Hợp đồng hợp tác: {detailData.contract.contractCode}
                  </div>
                  {detailData.contract.status === 'Active' ? (
                    <Tag color="green" className="font-medium">Đã ký, đang hiệu lực</Tag>
                  ) : (
                    <Tag color="default" className="font-semibold">Dự thảo chờ ký</Tag>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs text-stone-700">
                  <div><strong>Tỷ lệ chủ xe hưởng:</strong> <span className="font-medium text-brand-700">{rateText(detailData.contract.commissionRate)}</span></div>
                  <div><strong>Tỷ lệ cơ sở giữ lại:</strong> <span className="font-medium text-stone-800">{rateText(detailData.contract.companyRate)}</span></div>
                  <div><strong>Thời hạn hợp đồng:</strong> {dayjs(detailData.contract.startDate).format('DD/MM/YYYY')} → {dayjs(detailData.contract.endDate).format('DD/MM/YYYY')}</div>
                  <div><strong>Chu kỳ đối soát:</strong> {detailData.contract.paymentCycle}</div>
                </div>
              </div>
            )}

            {/* ACTION BUTTONS BAR - Dynamic by Status and Role */}
            <div className="pt-4 border-t border-stone-200 flex flex-wrap items-center justify-between gap-2">
              <div className="text-stone-500 text-xs">
                Nhân viên phụ trách: <strong>{detailData.assignedStaffName || 'Chưa phân công'}</strong>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* 1. Tiếp nhận & Phân công nhân viên */}
                {detailData.status === 'Pending' && portalRole === 'STAFF' && !detailData.assignedStaffId && (
                  <Button type="primary" onClick={handleClaim}>Nhận xử lý hồ sơ này</Button>
                )}
                {detailData.status === 'Pending' && portalRole === 'ADMIN' && (
                  <Button
                    type="primary"
                    className="bg-stone-600 hover:bg-stone-500 font-semibold"
                    onClick={() => {
                      setSelectedStaffId(detailData.assignedStaffId || undefined);
                      setAssignStaffModalOpen(true);
                    }}
                  >
                    Tiếp nhận & Phân công nhân viên
                  </Button>
                )}

                {/* 2. Yêu cầu bổ sung hồ sơ */}
                {(detailData.status === 'Pending' || detailData.status === 'Verifying') && (
                  <Button
                    className="border-amber-500 text-amber-600 hover:bg-amber-50 font-semibold"
                    onClick={() => setSupplementModalOpen(true)}
                  >
                    Yêu cầu bổ sung hồ sơ
                  </Button>
                )}

                {/* 2B. Xác nhận đã bổ sung đủ giấy tờ pháp lý (Bước 2) */}
                {(detailData.status === 'SupplementRequired' ||
                  !detailData.registrationDocUrl ||
                  !detailData.inspectionCertificateUrl ||
                  !detailData.insuranceDocUrl) &&
                  detailData.status !== 'Approved' &&
                  detailData.status !== 'Rejected' && (
                    <Button
                      type="primary"
                      icon={<FileCheck2 size={14} />}
                      className="bg-amber-600 hover:bg-amber-500 font-semibold"
                      onClick={() => setSupplementDocsModalOpen(true)}
                    >
                      Cập nhật đã bổ sung đủ giấy tờ hợp lệ
                    </Button>
                  )}

                {/* 3. Lên lịch kiểm tra xe thực tế (Chỉ khi không bị treo Yêu cầu bổ sung) */}
                {detailData.status === 'Verifying' && (
                  <Button
                    type="primary"
                    className="bg-stone-600 hover:bg-stone-500 font-semibold"
                    onClick={() => setScheduleModalOpen(true)}
                  >
                    Hẹn lịch kiểm tra xe thực tế
                  </Button>
                )}

                {/* 4. Lập biên bản kiểm định xe */}
                {detailData.status === 'PendingInspection' && (
                  <Button
                    type="primary"
                    className="bg-stone-600 hover:bg-stone-500 font-semibold"
                    onClick={() => setInspectionModalOpen(true)}
                  >
                    Lập biên bản kiểm tra xe
                  </Button>
                )}

                {/* 5. Lập hợp đồng hợp tác (Admin Only) */}
                {detailData.status === 'Inspected' && portalRole === 'ADMIN' && (
                  <Button
                    type="primary"
                    className="bg-stone-600 hover:bg-stone-500 font-semibold"
                    onClick={() => {
                      if (detailData.expectedRentalPricePerDay > 0) {
                        setContractForm((prev) => ({
                          ...prev,
                          agreedWeekdayRate: detailData.expectedRentalPricePerDay,
                          agreedWeekendRate: detailData.expectedRentalPricePerDay + 100000,
                          agreedHolidayRate: detailData.expectedRentalPricePerDay + 300000,
                        }));
                      }
                      setCreateContractModalOpen(true);
                    }}
                  >
                    Lập Hợp đồng 12 Điều khoản & 05 Phụ lục
                  </Button>
                )}

                {/* 6. Ký hợp đồng hợp tác (Admin Only) */}
                {detailData.status === 'PendingContract' && portalRole === 'ADMIN' && (
                  <Button
                    type="primary"
                    className="bg-brand-600 hover:bg-brand-500 font-semibold"
                    onClick={() => setSignModalOpen(true)}
                  >
                    Ghi nhận chữ ký & Khóa bất biến HĐ
                  </Button>
                )}

                {/* 7. Phê duyệt chính thức & Tạo xe vào hệ thống (Admin Only) */}
                {detailData.status === 'ContractSigned' && portalRole === 'ADMIN' && (
                  <Button
                    type="primary"
                    className="bg-brand-700 hover:bg-brand-600 font-medium h-10 px-5 text-sm"
                    onClick={handleApprove}
                  >
                    Phê duyệt chính thức & Tạo xe khai thác
                  </Button>
                )}

                {/* Từ chối hồ sơ (Trước khi phê duyệt) */}
                {detailData.status !== 'Approved' && detailData.status !== 'Rejected' && portalRole === 'ADMIN' && (
                  <Button
                    danger
                    onClick={() => setRejectModalOpen(true)}
                  >
                    Từ chối hồ sơ
                  </Button>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* MODAL 1: Phân công nhân viên */}
      <Modal
        title="Phân công nhân viên xử lý hồ sơ"
        open={assignStaffModalOpen}
        onCancel={() => setAssignStaffModalOpen(false)}
        onOk={handleAssignStaff}
        okText="Xác nhận phân công"
        cancelText="Hủy"
      >
        <div className="space-y-3 py-2 text-xs">
          <p className="text-stone-600">
            Chọn nhân viên cơ sở Mỹ Hào chịu trách nhiệm liên hệ chủ xe, xác minh thông tin giấy tờ và kiểm tra xe thực tế:
          </p>
          <Select
            className="w-full"
            placeholder="Chọn nhân viên..."
            value={selectedStaffId}
            onChange={setSelectedStaffId}
            options={staffOptions}
          />
        </div>
      </Modal>

      {/* MODAL 2: Yêu cầu bổ sung hồ sơ */}
      <Modal
        title="Yêu cầu bổ sung thông tin hoặc tài liệu"
        open={supplementModalOpen}
        onCancel={() => setSupplementModalOpen(false)}
        onOk={handleRequestSupplement}
        okText="Gửi yêu cầu"
        cancelText="Hủy"
      >
        <div className="space-y-3 py-2 text-xs">
          <p className="text-stone-600">
            Nhập chi tiết các mục cần chủ xe bổ sung (ví dụ: ảnh đăng kiểm bị mờ, thiếu giấy chứng nhận bảo hiểm):
          </p>
          <Input.TextArea
            rows={4}
            value={supplementNotes}
            onChange={(e) => setSupplementNotes(e.target.value)}
            placeholder="Ghi rõ tài liệu hoặc thông số xe cần cung cấp lại..."
          />
        </div>
      </Modal>

      {/* MODAL 3: Hẹn lịch kiểm tra xe */}
      <Modal
        title="Lên lịch hẹn kiểm tra xe thực tế"
        open={scheduleModalOpen}
        onCancel={() => setScheduleModalOpen(false)}
        onOk={handleScheduleInspection}
        okText="Xác nhận lịch hẹn"
        cancelText="Hủy"
      >
        <div className="space-y-3 py-2 text-xs">
          <p className="text-stone-600">
            Địa điểm kiểm tra: <strong>{facility?.facilityName || 'Cơ sở Mỹ Hào'} ({facilityAddress(facility)})</strong>.
          </p>
          <Input.TextArea
            rows={3}
            value={scheduleNotes}
            onChange={(e) => setScheduleNotes(e.target.value)}
            placeholder="Ví dụ: Hẹn chủ xe mang xe qua cơ sở lúc 09:30 sáng ngày 01/12 để nhân viên kỹ thuật kiểm tra ngoại quan và khoang máy."
          />
        </div>
      </Modal>

      {/* MODAL 4: Lập biên bản kiểm tra xe thực tế */}
      <Modal
        title="Lập biên bản kiểm tra kỹ thuật xe thực tế"
        open={inspectionModalOpen}
        onCancel={() => setInspectionModalOpen(false)}
        onOk={handleRecordInspection}
        okText="Lưu biên bản kiểm định"
        cancelText="Hủy"
        width={700}
      >
        <div className="space-y-3 py-2 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-stone-700 mb-1">Số ODO thực tế ghi nhận (km):</label>
              <Input
                type="number"
                value={inspectionForm.actualOdo}
                onChange={(e) => setInspectionForm({ ...inspectionForm, actualOdo: Number(e.target.value) })}
                className="font-mono text-xs"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Mức nhiên liệu hiện tại (%):</label>
              <Input
                type="number"
                value={inspectionForm.actualFuel}
                onChange={(e) => setInspectionForm({ ...inspectionForm, actualFuel: Number(e.target.value) })}
                className="font-mono text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-stone-700 mb-1">Động cơ & Hộp số:</label>
            <Input
              value={inspectionForm.engineStatus}
              onChange={(e) => setInspectionForm({ ...inspectionForm, engineStatus: e.target.value })}
              className="text-xs"
            />
          </div>

          <div>
            <label className="block font-medium text-stone-700 mb-1">Ngoại thất & Thân vỏ:</label>
            <Input
              value={inspectionForm.exteriorStatus}
              onChange={(e) => setInspectionForm({ ...inspectionForm, exteriorStatus: e.target.value })}
              className="text-xs"
            />
          </div>

          <div>
            <label className="block font-medium text-stone-700 mb-1">Nội thất xe:</label>
            <Input
              value={inspectionForm.interiorStatus}
              onChange={(e) => setInspectionForm({ ...inspectionForm, interiorStatus: e.target.value })}
              className="text-xs"
            />
          </div>

          <div>
            <label className="block font-medium text-stone-700 mb-1">Tình trạng lốp xe & Lốp dự phòng:</label>
            <Input
              value={inspectionForm.tireStatus}
              onChange={(e) => setInspectionForm({ ...inspectionForm, tireStatus: e.target.value })}
              className="text-xs"
            />
          </div>

          <div>
            <label className="block font-medium text-amber-800 mb-1">Các vết xước, móp, hư hỏng có sẵn trước khi nhận xe (Điều 2 & Phụ lục 01):</label>
            <Input.TextArea
              rows={2}
              value={inspectionForm.existingScratchesAndDamages}
              onChange={(e) => setInspectionForm({ ...inspectionForm, existingScratchesAndDamages: e.target.value })}
              className="text-xs"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-stone-700 mb-1">Danh mục phụ kiện bàn giao kèm theo:</label>
              <Input
                value={inspectionForm.includedAccessories}
                onChange={(e) => setInspectionForm({ ...inspectionForm, includedAccessories: e.target.value })}
                className="text-xs"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Bằng chứng chủ xe xác nhận biên bản:</label>
              <Input
                value={inspectionForm.ownerConfirmationNote}
                onChange={(e) => setInspectionForm({ ...inspectionForm, ownerConfirmationNote: e.target.value })}
                className="text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-stone-700 mb-1">Đánh giá chung chất lượng xe:</label>
            <Input.TextArea
              rows={2}
              value={inspectionForm.overallEvaluation}
              onChange={(e) => setInspectionForm({ ...inspectionForm, overallEvaluation: e.target.value })}
              className="text-xs"
            />
          </div>

          <div className="p-3 bg-stone-50 rounded-lg border border-stone-200">
            <label className="block font-medium text-stone-900 mb-1.5">Kết luận thẩm định kỹ thuật:</label>
            <Select
              className="w-full text-xs"
              value={inspectionForm.isPassed}
              onChange={(v) => setInspectionForm({ ...inspectionForm, isPassed: v })}
              options={[
                { value: true, label: 'Đạt, đủ điều kiện nhận ký gửi' },
                { value: false, label: 'Không đạt tiêu chuẩn an toàn kỹ thuật' },
              ]}
            />
          </div>
        </div>
      </Modal>

      {/* MODAL 5: Lập hợp đồng hợp tác 12 Điều khoản & 05 Phụ lục */}
      <Modal
        title="Lập hợp đồng hợp tác khai thác xe (12 điều, 5 phụ lục)"
        open={createContractModalOpen}
        onCancel={() => setCreateContractModalOpen(false)}
        onOk={handleCreateContract}
        okText="Tạo Hợp đồng & Gửi chủ xe kiểm tra (CHO_XAC_NHAN)"
        cancelText="Hủy"
        width={780}
      >
        <div className="space-y-3 py-2 text-xs">
          <div className="p-3 bg-stone-50 rounded-lg border border-stone-200 space-y-2">
            <div className="font-medium text-stone-900">Điều 1 & Điều 3: Chủ thể pháp lý Đơn vị kinh doanh & Quyền lưu giữ khai thác</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-stone-600 mb-1">Đơn vị kinh doanh (Bên A):</label>
                <Input value={contractForm.businessEntityName} onChange={(e) => setContractForm({ ...contractForm, businessEntityName: e.target.value })} className="text-xs" />
              </div>
              <div>
                <label className="block font-semibold text-stone-600 mb-1">Mã số HKD / Doanh nghiệp:</label>
                <Input value={contractForm.businessRegistrationCode} onChange={(e) => setContractForm({ ...contractForm, businessRegistrationCode: e.target.value })} className="text-xs font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-stone-600 mb-1">Người đại diện hợp pháp (Bên A):</label>
                <Input value={contractForm.representativeName} onChange={(e) => setContractForm({ ...contractForm, representativeName: e.target.value })} className="text-xs" />
              </div>
              <div>
                <label className="block font-semibold text-stone-600 mb-1">Phương thức lưu giữ xe:</label>
                <div className="h-8 px-3 flex items-center rounded-md border border-stone-200 bg-stone-50 text-stone-800">
                  Chủ xe bàn giao xe, cơ sở giữ tại bãi Mỹ Hào
                </div>
              </div>
              <div>
                <label className="block font-semibold text-stone-600 mb-1">Căn cứ thẩm quyền đại diện (Bên A):</label>
                <Input value={contractForm.authorizationBasis} onChange={(e) => setContractForm({ ...contractForm, authorizationBasis: e.target.value })} className="text-xs" />
              </div>
              <div>
                <label className="block font-semibold text-stone-600 mb-1">Giấy ủy quyền Bên B (nếu người ký không đứng tên xe):</label>
                <Input value={contractForm.ownerPowerOfAttorneyRef} onChange={(e) => setContractForm({ ...contractForm, ownerPowerOfAttorneyRef: e.target.value })} placeholder="Để trống nếu chính chủ đứng tên cà-vẹt ký" className="text-xs" />
              </div>
            </div>
          </div>

          <div className="p-3 bg-stone-50/60 rounded-lg border border-stone-200 space-y-2">
            <div className="font-medium text-stone-950">Điều 4 & Phụ lục 02: Bảng giá thuê niêm yết (Ngày thường / Cuối tuần / Lễ / Giờ) & Giới hạn giảm giá</div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Ngày thường (đ):</label>
                <Input type="number" value={contractForm.agreedWeekdayRate} onChange={(e) => setContractForm({ ...contractForm, agreedWeekdayRate: Number(e.target.value) })} className="font-mono text-xs" />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Cuối tuần (đ):</label>
                <Input type="number" value={contractForm.agreedWeekendRate} onChange={(e) => setContractForm({ ...contractForm, agreedWeekendRate: Number(e.target.value) })} className="font-mono text-xs" />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Ngày lễ (đ):</label>
                <Input type="number" value={contractForm.agreedHolidayRate} onChange={(e) => setContractForm({ ...contractForm, agreedHolidayRate: Number(e.target.value) })} className="font-mono text-xs" />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Theo giờ (đ):</label>
                <Input type="number" value={contractForm.agreedHourlyRate} onChange={(e) => setContractForm({ ...contractForm, agreedHourlyRate: Number(e.target.value) })} className="font-mono text-xs" />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Giảm tối đa (%):</label>
                <Input type="number" min={0} max={30} value={contractForm.maxAdminDiscountPercent} onChange={(e) => setContractForm({ ...contractForm, maxAdminDiscountPercent: Number(e.target.value) })} className="font-mono text-xs" />
              </div>
            </div>
          </div>

          <div className="p-3 bg-brand-50/70 rounded-lg border border-brand-200 space-y-2">
            <div className="font-medium text-brand-950">Điều 5, Điều 6 & Điều 8: Tỷ lệ phân chia doanh thu thuần & Hạn mức sửa chữa</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-medium text-stone-700 mb-1">Chủ xe hưởng (%):</label>
                <Input
                  type="number"
                  min={50}
                  max={95}
                  value={contractForm.commissionRate}
                  onChange={(e) => setContractForm({ ...contractForm, commissionRate: Number(e.target.value) })}
                  className="font-mono text-xs font-medium text-brand-700"
                />
              </div>
              <div>
                <label className="block font-medium text-stone-700 mb-1">Cơ sở hưởng (%):</label>
                <Input
                  disabled
                  value={`${100 - contractForm.commissionRate}%`}
                  className="font-mono text-xs font-medium text-stone-700 bg-white"
                />
              </div>
              <div>
                <label className="block font-medium text-stone-700 mb-1">Hạn mức sửa khẩn cấp (đ):</label>
                <Input
                  type="number"
                  value={contractForm.emergencyRepairLimit}
                  onChange={(e) => setContractForm({ ...contractForm, emergencyRepairLimit: Number(e.target.value) })}
                  className="font-mono text-xs"
                />
              </div>
            </div>
            <div className="text-xs text-brand-900">
              Minh họa đơn 2.000.000đ đủ điều kiện tính chia: Cơ sở hưởng <strong>{((2000000 * (100 - contractForm.commissionRate)) / 100).toLocaleString('vi-VN')}đ</strong> — Chủ xe hưởng <strong>{((2000000 * contractForm.commissionRate) / 100).toLocaleString('vi-VN')}đ</strong> (Loại trừ 100% tiền đặt cọc).
            </div>
            <div className="pt-2 border-t border-brand-200/70">
              <div className="font-medium text-stone-800 mb-1.5">Phụ lục 03: bên chịu bảo dưỡng định kỳ</div>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Bên chịu bảo dưỡng định kỳ">
                {([
                  { value: 'Owner', title: 'Chủ xe chịu', note: 'Thường đi với tỷ lệ chủ xe 80–85%. Được trừ khi đối soát, kèm mã hóa đơn gara.' },
                  { value: 'Facility', title: 'Cơ sở chịu', note: 'Thường đi với tỷ lệ cơ sở 30–35%. Phần mềm chặn trừ phí bảo dưỡng vào tiền chủ xe.' },
                ] as const).map((o) => {
                  const on = contractForm.periodicMaintenancePayer === o.value;
                  return (
                    <button
                      key={o.value}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setContractForm({ ...contractForm, periodicMaintenancePayer: o.value })}
                      className={`text-left p-2.5 rounded-md border transition-colors cursor-pointer ${on ? 'bg-white border-brand-600 ring-1 ring-brand-600' : 'bg-white/60 border-stone-200 hover:border-stone-400'}`}
                    >
                      <div className="font-medium text-stone-900">{o.title}</div>
                      <div className="text-stone-500 mt-0.5 leading-snug">{o.note}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-stone-700 mb-1">Ngày bắt đầu hiệu lực:</label>
              <Input
                type="date"
                value={contractForm.startDate}
                onChange={(e) => setContractForm({ ...contractForm, startDate: e.target.value })}
                className="text-xs"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Ngày hết hạn hợp đồng:</label>
              <Input
                type="date"
                value={contractForm.endDate}
                onChange={(e) => setContractForm({ ...contractForm, endDate: e.target.value })}
                className="text-xs"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Chu kỳ đối soát (Điều 8):</label>
              <div className="min-h-8 px-3 py-1.5 rounded-md border border-stone-200 bg-stone-50 text-stone-800 leading-snug">
                Hàng tháng: tổng hợp 01–03, gửi bảng kê 04–05, chủ xe phản hồi trong 5 ngày làm việc
              </div>
            </div>
          </div>

          <div>
            <label className="block font-medium text-stone-700 mb-1">Ghi chú & Thỏa thuận đặc thù (Hệ thống sẽ tự động sinh kèm Bộ 05 Phụ lục riêng cho xe này):</label>
            <Input.TextArea
              rows={2}
              value={contractForm.termsAndConditions}
              onChange={(e) => setContractForm({ ...contractForm, termsAndConditions: e.target.value })}
              className="text-xs"
            />
          </div>
        </div>
      </Modal>

      {/* MODAL 5B: Ký xác nhận hợp đồng & Khóa bất biến */}
      <Modal
        title="Lưu hợp đồng đã ký"
        open={signModalOpen}
        onCancel={() => setSignModalOpen(false)}
        onOk={handleSignContract}
        confirmLoading={signing}
        okText="Lưu bản scan và khoá hợp đồng"
        cancelText="Hủy"
        okButtonProps={{ className: 'bg-brand-600 font-medium' }}
      >
        <div className="space-y-3 py-2 text-xs">
          <Alert
            type="info"
            showIcon
            title="In hợp đồng, hai bên ký trực tiếp, rồi tải bản scan lên"
            description="Hệ thống tính mã SHA-256 của tệp PDF, lưu ngoài thư mục web và khoá bất biến. Bản đã lưu không thể ghi đè; thay đổi về sau phải lập phụ lục."
          />
          <div>
            <label htmlFor="signed-scan" className="block font-medium text-stone-800 mb-1">Bản scan PDF có chữ ký hai bên</label>
            <input
              id="signed-scan"
              type="file"
              accept="application/pdf,.pdf"
              onChange={(e) => setSignedScanFile(e.target.files?.[0] ?? null)}
              className="block w-full text-xs text-stone-700 file:mr-3 file:h-8 file:px-3 file:rounded-md file:border file:border-stone-300 file:bg-white file:text-stone-800 file:cursor-pointer"
            />
            {signedScanFile && (
              <div className="mt-1 text-stone-500">{signedScanFile.name} · {(signedScanFile.size / 1024).toLocaleString('vi-VN', { maximumFractionDigits: 0 })} KB</div>
            )}
          </div>
          <div>
            <label className="block font-medium text-stone-800 mb-1">Ghi chú nơi lưu bản giấy</label>
            <Input.TextArea
              rows={3}
              value={ownerSignEvidence}
              onChange={(e) => setOwnerSignEvidence(e.target.value)}
              placeholder="Nhập số biên bản, vị trí lưu trữ bản giấy có chữ ký hai bên hoặc tài liệu xác nhận..."
            />
          </div>
        </div>
      </Modal>

      {/* MODAL 6: Từ chối hồ sơ */}
      <Modal
        title="Từ chối hồ sơ đăng ký đối tác"
        open={rejectModalOpen}
        onCancel={() => setRejectModalOpen(false)}
        onOk={handleReject}
        okText="Xác nhận từ chối"
        cancelText="Hủy"
        okButtonProps={{ danger: true }}
      >
        <div className="space-y-3 py-2 text-xs">
          <p className="text-stone-600">
            Vui lòng nhập lý do từ chối hồ sơ đăng ký hợp tác này:
          </p>
          <Input.TextArea
            rows={3}
            value={rejectionReason}
            onChange={(e) => setRejectionReason(e.target.value)}
            placeholder="Ví dụ: Xe sản xuất quá lâu đời, không đạt tiêu chuẩn kỹ thuật an toàn của cơ sở."
          />
        </div>
      </Modal>

      {/* MODAL 7: Xác nhận chủ xe đã bổ sung đủ giấy tờ pháp lý (Bước 2) */}
      <Modal
        title="Cập nhật đã tiếp nhận bổ sung đầy đủ giấy tờ pháp lý (Bước 2)"
        open={supplementDocsModalOpen}
        onCancel={() => setSupplementDocsModalOpen(false)}
        onOk={handleConfirmSupplementDocs}
        okText="Lưu giấy tờ bổ sung & Chuyển sang Xác minh đạt"
        cancelText="Hủy"
      >
        <div className="space-y-3 py-2 text-xs">
          <Alert
            type="info"
            showIcon
            title="Scan bản gốc chủ xe mang tới và tải lên đủ 3 giấy tờ bắt buộc: đăng ký xe, sổ đăng kiểm, bảo hiểm còn hạn"
          />
          <ul className="divide-y divide-stone-100 border border-stone-200 rounded">
            {([
              ['Registration', 'Đăng ký xe', Boolean(detailData?.hasRegistrationDoc)],
              ['Inspection', 'Sổ đăng kiểm', Boolean(detailData?.hasInspectionDoc)],
              ['Insurance', 'Bảo hiểm xe', Boolean(detailData?.hasInsuranceDoc)],
              ['Ownership', 'Giấy tờ sở hữu (nếu có)', Boolean(detailData?.hasOwnershipDoc)],
            ] as const).map(([kind, label, has]) => (
              <li key={kind} className="flex items-center gap-2 px-3 py-2">
                <span className="flex-1">{label}</span>
                {has ? <Tag color="green" className="m-0">Đã có</Tag> : <Tag className="m-0">Chưa có</Tag>}
                {has && <Button size="small" onClick={() => openLegalDoc(kind)}>Xem</Button>}
                <label className="cursor-pointer inline-flex items-center border border-stone-300 rounded px-2 h-6 focus-within:outline focus-within:outline-2">
                  {uploadingDoc === kind ? 'Đang tải...' : has ? 'Thay bản scan' : 'Tải bản scan'}
                  <input type="file" accept=".pdf,.jpg,.jpeg,.png" className="sr-only" disabled={uploadingDoc !== null}
                    onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; uploadLegalDoc(kind, f); }} />
                </label>
              </li>
            ))}
          </ul>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-stone-700 mb-1">Hạn hiệu lực Sổ đăng kiểm:</label>
              <Input
                type="date"
                value={supplementDocsForm.inspectionExpiryDate}
                onChange={(e) => setSupplementDocsForm({ ...supplementDocsForm, inspectionExpiryDate: e.target.value })}
                className="text-xs"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Hạn hiệu lực Bảo hiểm xe:</label>
              <Input
                type="date"
                value={supplementDocsForm.insuranceExpiryDate}
                onChange={(e) => setSupplementDocsForm({ ...supplementDocsForm, insuranceExpiryDate: e.target.value })}
                className="text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-stone-700 mb-1">Biên nhận / Ghi chú xác minh giấy tờ:</label>
            <Input.TextArea
              rows={3}
              value={supplementDocsForm.confirmationNotes}
              onChange={(e) => setSupplementDocsForm({ ...supplementDocsForm, confirmationNotes: e.target.value })}
              className="text-xs"
            />
          </div>
        </div>
      </Modal>

      {/* MODAL 8: Tiếp nhận đăng ký trực tiếp tại quầy cơ sở Mỹ Hào (Bước 1) */}
      <Modal
        title="Tiếp nhận hồ sơ chủ xe đăng ký trực tiếp tại cơ sở Mỹ Hào (Bước 1)"
        open={walkInModalOpen}
        onCancel={() => setWalkInModalOpen(false)}
        onOk={handleWalkInSubmit}
        okText="Tạo mã hồ sơ chờ thẩm định (Chưa tạo xe trên Web)"
        cancelText="Hủy"
        width={680}
      >
        <div className="space-y-3 py-2 text-xs">
          <Alert
            type="warning"
            showIcon
            title="Nguồn đăng ký: Trực tiếp tại cơ sở Mỹ Hào"
            description="Hệ thống sẽ sinh mã hồ sơ DKDT... ở trạng thái Chờ tiếp nhận/Xác minh. Xe tuyệt đối chưa xuất hiện trên Website cho đến khi hoàn tất Kiểm tra xe thực tế, Ký Hợp đồng 12 Điều khoản và Admin phê duyệt."
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-stone-700 mb-1">Họ tên chủ xe:</label>
              <Input value={walkInForm.fullName} onChange={(e) => setWalkInForm({ ...walkInForm, fullName: e.target.value })} placeholder="VD: Đặng Văn Minh" />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Số điện thoại:</label>
              <Input value={walkInForm.phoneNumber} onChange={(e) => setWalkInForm({ ...walkInForm, phoneNumber: e.target.value })} placeholder="098..." />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Số CCCD (12 số):</label>
              <Input maxLength={12} value={walkInForm.citizenId} onChange={(e) => setWalkInForm({ ...walkInForm, citizenId: e.target.value })} placeholder="0330..." />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-stone-700 mb-1">Số tài khoản nhận tiền:</label>
              <Input value={walkInForm.bankAccountNumber} onChange={(e) => setWalkInForm({ ...walkInForm, bankAccountNumber: e.target.value })} placeholder="STK ngân hàng" />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Ngân hàng:</label>
              <Input value={walkInForm.bankName} onChange={(e) => setWalkInForm({ ...walkInForm, bankName: e.target.value })} />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Địa chỉ chủ xe:</label>
              <Input value={walkInForm.permanentAddress} onChange={(e) => setWalkInForm({ ...walkInForm, permanentAddress: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-medium text-stone-700 mb-1">Hãng xe:</label>
              <Select className="w-full" value={walkInForm.make} onChange={(v) => setWalkInForm({ ...walkInForm, make: v })} options={['Toyota', 'Hyundai', 'Honda', 'Mazda', 'Kia', 'Ford', 'Mitsubishi', 'VinFast'].map((m) => ({ value: m, label: m }))} />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Dòng xe:</label>
              <Input value={walkInForm.model} onChange={(e) => setWalkInForm({ ...walkInForm, model: e.target.value })} />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Biển số xe:</label>
              <Input value={walkInForm.licensePlate} onChange={(e) => setWalkInForm({ ...walkInForm, licensePlate: e.target.value })} className="font-mono" />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Giá mong muốn/ngày:</label>
              <Input type="number" value={walkInForm.expectedRentalPricePerDay} onChange={(e) => setWalkInForm({ ...walkInForm, expectedRentalPricePerDay: Number(e.target.value) })} className="font-mono" />
            </div>
          </div>
          <div>
            <label className="block font-medium text-stone-700 mb-1">Tình trạng hồ sơ giấy tờ nộp tại quầy:</label>
            <Select
              className="w-full"
              value={walkInForm.hasFullDocsAtCounter}
              onChange={(v) => setWalkInForm({ ...walkInForm, hasFullDocsAtCounter: v })}
              options={[
                { value: true, label: 'Chủ xe mang đủ bản gốc: nhân viên phụ trách scan và tải lên ở bước bổ sung giấy tờ' },
                { value: false, label: 'Hồ sơ tạm thiếu giấy tờ (Giữ ở trạng thái chờ bổ sung, chưa được duyệt)' },
              ]}
            />
          </div>
        </div>
      </Modal>
    </div>
  );
};
