import { RentalFeeLines } from '../shared/RentalFeeLines';
import { photoUrl } from '../../api';
import { HandoverPhoto } from '../shared/HandoverPhoto';
import React, { useState, useEffect } from 'react';
import type { Rental, User } from '../../types';
import { rentalsApi, vehiclesApi } from '../../api';
import type { Vehicle } from '../../types';
import { photosOf } from '../../vehiclePhotos';
import { VehiclePhotoViewer } from '../shared/VehiclePhotoViewer';
import { Tag, Button, Empty, Modal, Spin, Image, Input, Segmented } from 'antd';
import { message, modal } from '../../antdStatic';
import {
  Clock,
  MapPin,
  CheckCircle2,
  XCircle,
  FileText,
  ShieldCheck,
  Calendar,
  ArrowRight,
  Car,
  Receipt,
  UserCheck,
  Sparkles,
  Gauge,
  Fuel,
  Camera,
  Check,
  RotateCcw,
} from 'lucide-react';
import dayjs from 'dayjs';
import { physicalStatusLabel } from '../../vehicleStatus';
import { RENTAL_PROCESS_STEPS } from '../../rentalProcess';
import { LegalContractModal } from '../shared/LegalContractModal';
import { ExtensionRequest } from './ExtensionRequest';
import { DepositProofUpload } from '../shared/DepositProof';
import { RentalAfterTrip } from './RentalAfterTrip';
import { SettlementStep } from './rentals/SettlementStep';
import { useFacility, useRentalFees, facilityAddress } from '../../facility';
import { vietQrPayload, transferNote } from '../../vietqr';
import { QRCode } from 'antd';

const TX_LABEL: Record<string, string> = {
  RentalPayment: 'Tiền thuê', DepositPayment: 'Nhận cọc', DepositRefund: 'Hoàn cọc', DepositDeduction: 'Trừ cọc',
  ExtraFeePayment: 'Phụ phí', DamageCompensation: 'Bồi thường',
};

export const CustomerRentals: React.FC<{ currentUser?: User | null }> = ({ currentUser }) => {
  const facility = useFacility();
  const [rentals, setRentals] = useState<Rental[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedRental, setSelectedRental] = useState<any | null>(null);
  const signedFees = useRentalFees(selectedRental?.id);
  const [detailModalOpen, setDetailModalOpen] = useState<boolean>(false);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [activeFilterTab, setActiveFilterTab] = useState<string>('all');
  const [legalContractOpen, setLegalContractOpen] = useState<boolean>(false);
  const [contractTargetRental, setContractTargetRental] = useState<Rental | null>(null);
  const [depositing, setDepositing] = useState<boolean>(false);
  // Cách đặt cọc khách chọn cho từng đơn; chưa chọn thì theo việc đã báo, mặc định là chuyển khoản
  const [depositPick, setDepositPick] = useState<{ id: number; method: 'bank' | 'cash' } | null>(null);
  const depositMethod = depositPick && depositPick.id === selectedRental?.id ? depositPick.method
    : selectedRental?.depositCashRequestedAt ? 'cash' : 'bank';
  const [handoverActionLoading, setHandoverActionLoading] = useState<boolean>(false);
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeReason, setDisputeReason] = useState('');
  const [returnModalOpen, setReturnModalOpen] = useState<boolean>(false);
  const [returnRequestedRentals, setReturnRequestedRentals] = useState<Record<number, boolean>>({});
  const [returnCustomerNote, setReturnCustomerNote] = useState<string>('Đã mang xe về bàn giao tại sân cơ sở CarRental Mỹ Hào.');

  const [photoCar, setPhotoCar] = useState<Vehicle | null>(null);
  const openCarPhotos = async (vehicleId: number) => {
    try {
      const car = (await vehiclesApi.getById(vehicleId)).data;
      if (photosOf(car).length === 0) message.info('Xe này chưa có ảnh.');
      else setPhotoCar(car);
    } catch {
      message.error('Không tải được ảnh xe. Thử lại sau.');
    }
  };

  const getCarInspectionPhotos = (rental: any) => {
    const plate = rental?.vehicle?.licensePlate || rental?.vehiclePlate || '89A-203.56';
    const delivery = rental?.handovers?.find((h: any) => h.type === 'Delivery' || h.Type === 'Delivery' || h.handoverType === 'Delivery' || h.HandoverType === 'Delivery');

    return [
      {
        title: '1. Đầu xe & Cản trước',
        badge: 'Mặt trước',
        desc: `Biển số ${plate} - Đèn pha, ca-lăng, cản trước`,
        url: delivery?.frontImageUrl || '',
        isDynamic: !!(delivery?.frontImageUrl || delivery?.FrontImageUrl),
      },
      {
        title: '2. Đuôi xe & Cản sau',
        badge: 'Mặt sau',
        desc: `Biển số ${plate} - Đèn hậu, cốp sau xe`,
        url: delivery?.rearImageUrl || '',
        isDynamic: !!(delivery?.rearImageUrl || delivery?.RearImageUrl),
      },
      {
        title: '3. Sườn xe bên trái',
        badge: 'Sườn trái',
        desc: 'Cửa trước, cửa sau, vành lốp & gương trái',
        url: delivery?.leftSideImageUrl || '',
        isDynamic: !!(delivery?.leftSideImageUrl || delivery?.LeftSideImageUrl),
      },
      {
        title: '4. Sườn xe bên phải',
        badge: 'Sườn phải',
        desc: 'Cánh cửa phải, vành lốp phải, tay nắm cửa',
        url: delivery?.rightSideImageUrl || '',
        isDynamic: !!(delivery?.rightSideImageUrl || delivery?.RightSideImageUrl),
      },
      {
        title: '5. Táp-lô Odometer & Kim xăng',
        badge: 'Táp-lô ODO',
        desc: `Mặt đồng hồ ODO (${delivery?.odometerKm != null ? delivery.odometerKm.toLocaleString('vi-VN') : '...'} km) & Xăng (${delivery?.fuelLevelPercent || 100}%)`,
        url: delivery?.dashboardImageUrl || '',
        isDynamic: !!(delivery?.dashboardImageUrl || delivery?.DashboardImageUrl),
      },
    ];
  };

  // Handler: Khách hàng xem hồ sơ xe do bên cho thuê cung cấp và bấm Xác nhận nhận xe để sử dụng (Bước 8 -> Bước 9)
  const handleConfirmDeliveryHandover = async () => {
    if (!selectedRental) return;
    try {
      setHandoverActionLoading(true);
      const res = await rentalsApi.confirmDeliveryHandover(selectedRental.id);
      if (res.success) {
        message.success(res.message);
        const updated = await rentalsApi.getById(selectedRental.id);
        if (updated.success) setSelectedRental(updated.data);
        fetchRentals();
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi xác nhận nhận xe.');
    } finally {
      setHandoverActionLoading(false);
    }
  };

  // Handler 3: Mở modal xác nhận bàn giao trả xe cho bên cho thuê
  const handleOpenReturnModal = () => {
    if (!selectedRental) return;
    setReturnCustomerNote('Đã mang xe về bàn giao tại sân cơ sở CarRental Mỹ Hào, gửi chìa khóa cho nhân viên trực.');
    setReturnModalOpen(true);
  };

  // Handler 4: Khách hàng xác nhận đã mang xe về điểm trả (Bước 9 -> Bước 10: Chờ bên cho thuê nghiệm thu)
  const handleCustomerConfirmReturn = async () => {
    if (!selectedRental) return;
    try {
      setHandoverActionLoading(true);
      // Báo lên máy chủ để cơ sở thấy đơn đang chờ nghiệm thu
      await rentalsApi.notifyReturn(selectedRental.id, returnCustomerNote.trim() || undefined);
      setReturnRequestedRentals((prev) => ({ ...prev, [selectedRental.id]: true }));
      try {
        localStorage.setItem(`car_return_requested_${selectedRental.id}`, 'true');
      } catch {}
      setReturnModalOpen(false);
      message.success('Đã gửi thông báo bàn giao trả xe thành công! Vui lòng đợi bên cho thuê (nhân viên cơ sở) kiểm tra xe và lập phiếu nghiệm thu.');
      const updated = await rentalsApi.getById(selectedRental.id);
      if (updated.success) setSelectedRental(updated.data);
      fetchRentals();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi gửi thông báo trả xe.');
    } finally {
      setHandoverActionLoading(false);
    }
  };

  // Handler 5: Khách hàng xác nhận thanh toán phụ phí / quyết toán hoàn tất (Bước 11 -> Bước 12)
  const handleConfirmSettlement = async () => {
    if (!selectedRental) return;
    try {
      setHandoverActionLoading(true);
      const res = await rentalsApi.confirmSettlement(selectedRental.id);
      if (res.success) {
        message.success(res.message);
        const updated = await rentalsApi.getById(selectedRental.id);
        if (updated.success) setSelectedRental(updated.data);
        fetchRentals();
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi xác nhận quyết toán.');
    } finally {
      setHandoverActionLoading(false);
    }
  };

  // Khách không đồng ý phiếu nghiệm thu: gửi lý do, cơ sở đối chiếu lại trước khi thu tiền hay hoàn cọc
  const handleDisputeSettlement = async () => {
    if (!selectedRental) return;
    const reason = disputeReason.trim();
    if (reason.length < 10) {
      message.error('Nêu rõ điểm bạn không đồng ý (ít nhất 10 ký tự)');
      return;
    }
    try {
      setHandoverActionLoading(true);
      const res = await rentalsApi.disputeSettlement(selectedRental.id, reason);
      message.success(res.message);
      setDisputeOpen(false);
      const updated = await rentalsApi.getById(selectedRental.id);
      if (updated.success) setSelectedRental(updated.data);
      fetchRentals();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Chưa gửi được khiếu nại.');
    } finally {
      setHandoverActionLoading(false);
    }
  };

  const fetchRentals = async () => {
    try {
      setLoading(true);
      const res = await rentalsApi.getAll();
      if (res.success) {
        setRentals(res.data);
      }
    } catch {
      message.error('Không thể tải danh sách đơn thuê của bạn.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRentals();
  }, []);

  const handleViewDetail = async (id: number) => {
    try {
      setDetailLoading(true);
      setDetailModalOpen(true);
      const res = await rentalsApi.getById(id);
      if (res.success) {
        setSelectedRental(res.data);
      }
    } catch {
      message.error('Không thể tải chi tiết đơn.');
    } finally {
      setDetailLoading(false);
    }
  };

  const CANCEL_REASONS = ['Đổi kế hoạch di chuyển', 'Đặt nhầm ngày hoặc giờ', 'Muốn đổi sang xe khác', 'Tìm được phương án khác'];

  /** Huỷ đơn: khách chọn hoặc ghi lý do; đơn đã có cọc thì hiện thêm phí huỷ theo chính sách */
  const handleCancelRental = async (id: number) => {
    const target = rentals.find((x) => x.id === id);
    let policyText = '';
    if (target?.status === 'Deposited' || (target?.status === 'Confirmed' && target.depositReportedAt)) {
      try {
        const p = await rentalsApi.cancelPreview(id);
        policyText = `${p.awaitingReconcile ? `Khoản cọc ${p.heldDeposit.toLocaleString('vi-VN')} đ bạn báo đã chuyển đang chờ đối chiếu. Khi nhân viên thấy tiền về, cơ sở xử lý theo chính sách dưới đây.` : `Cọc đã nộp ${p.heldDeposit.toLocaleString('vi-VN')} đ.`} Theo chính sách (${p.rule}): phí huỷ ${p.fee.toLocaleString('vi-VN')} đ, hoàn lại ${p.refund.toLocaleString('vi-VN')} đ vào tài khoản hoàn cọc bạn khai, chưa khai thì vào tài khoản đã chuyển cọc.`;
      } catch (err: any) {
        message.error(err.response?.data?.message || 'Không tính được phí huỷ.');
        return;
      }
    }
    let reason = CANCEL_REASONS[0];
    let other = '';
    modal.confirm({
      title: policyText ? 'Huỷ đơn đã đặt cọc?' : 'Huỷ đơn đặt xe?',
      content: (
        <div className="space-y-3 text-sm">
          {policyText && <p>{policyText}</p>}
          <fieldset className="space-y-1.5">
            <legend className="text-xs font-semibold text-slate-700 mb-1">Lý do huỷ</legend>
            {[...CANCEL_REASONS, 'Lý do khác'].map((r, i) => (
              <label key={r} className="flex items-center gap-2 text-sm">
                <input type="radio" name="cancel-reason" defaultChecked={i === 0} onChange={() => { reason = r; }} /> {r}
              </label>
            ))}
          </fieldset>
          <Input.TextArea rows={2} maxLength={200} placeholder="Ghi thêm nếu chọn lý do khác" onChange={(e) => { other = e.target.value; }} aria-label="Lý do khác" />
        </div>
      ),
      okText: 'Xác nhận huỷ',
      okButtonProps: { danger: true },
      cancelText: 'Giữ đơn',
      onOk: async () => {
        const text = reason === 'Lý do khác' ? other.trim() : (other.trim() ? `${reason}: ${other.trim()}` : reason);
        if (text.length < 3) { message.error('Ghi lý do huỷ.'); throw new Error('reason'); }
        await doCancel(id, text);
      },
    });
  };

  const doCancel = async (id: number, reason: string) => {
    try {
      const res = await rentalsApi.cancel(id, reason);
      if (res.success) {
        message.success(res.message);
        fetchRentals();
        if (detailModalOpen) setDetailModalOpen(false);
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể hủy đơn thuê.');
    }
  };

  const handlePayDeposit = async () => {
    if (!selectedRental) return;
    try {
      setDepositing(true);
      const res = await rentalsApi.recordDeposit(selectedRental.id, {
        paymentMethod: 2, // BankTransferManual
        referenceCode: `COC ${selectedRental.bookingCode}`,
      });
      if (res.success) {
        message.success(res.message);
        const updated = await rentalsApi.getById(selectedRental.id);
        if (updated.success) setSelectedRental(updated.data);
        fetchRentals();
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể xác nhận đặt cọc.');
    } finally {
      setDepositing(false);
    }
  };

  /** Khách báo đã trả tiền thuê: nhân viên xác nhận xong thì nút nhận xe mở */
  const handleReportRent = async (rental: Rental, cash: boolean) => {
    try {
      const res = await rentalsApi.reportRent(rental.id, cash);
      message.success(res.message);
      const updated = await rentalsApi.getById(rental.id);
      if (updated.success) setSelectedRental(updated.data);
      fetchRentals();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Chưa báo được cho cơ sở.');
    }
  };

  /** Khách chọn đóng cọc tiền mặt: chỉ báo cơ sở, tiền ghi khi nhân viên nhận đủ */
  const handleCashDeposit = (rental: Rental) => {
    modal.confirm({
      title: 'Đặt cọc tiền mặt?',
      content: `Bạn mang ${rental.depositAmount.toLocaleString('vi-VN')} đ đến cơ sở${rental.depositDueAt ? ` trước ${dayjs(rental.depositDueAt).format('HH:mm DD/MM/YYYY')}` : ''}. Quá hạn này cơ sở chưa nhận được tiền thì đơn tự huỷ.`,
      okText: 'Đặt cọc tiền mặt',
      cancelText: 'Để sau',
      onOk: async () => {
        try {
          const res = await rentalsApi.requestCashDeposit(rental.id);
          message.success(res.message);
          const updated = await rentalsApi.getById(rental.id);
          if (updated.success) setSelectedRental(updated.data);
          fetchRentals();
        } catch (err: any) {
          message.error(err.response?.data?.message || 'Chưa báo được cho cơ sở.');
        }
      },
    });
  };

  /** Tình trạng cọc theo giao dịch đã ghi nhận thật, không suy từ trạng thái đơn */
  const depositStatusText = (r: Rental) => {
    const refund = r.depositRefundAmount ?? 0;
    if (r.status === 'Completed' || r.status === 'Cancelled') {
      if (r.refundPaid) return <strong className="text-emerald-700">Đã hoàn {refund.toLocaleString('vi-VN')} đ</strong>;
      if (refund > 0) return <strong className="text-amber-700">Cơ sở đang hoàn {refund.toLocaleString('vi-VN')} đ, chưa ghi nhận đã chuyển</strong>;
      if (r.depositPaid) return <strong className="text-slate-700">Đã đối trừ hết vào phụ phí</strong>;
      return <strong className="text-slate-700">Không có cọc cần hoàn</strong>;
    }
    if (r.depositPaid) return <strong className="text-slate-700">Cơ sở đang giữ, hoàn khi thanh lý hợp đồng</strong>;
    if (r.depositReportedAt) return <strong className="text-amber-700">Đã báo chuyển khoản, chờ cơ sở đối soát</strong>;
    return <strong className="text-slate-700">{r.depositCashRequestedAt ? 'Chờ bạn đóng tiền mặt' : 'Chưa nộp cọc'}{r.depositDueAt ? `, hạn ${dayjs(r.depositDueAt).format('HH:mm DD/MM/YYYY')}` : ''}</strong>;
  };

  const getStatusTag = (status: string) => {
    switch (status) {
      case 'PendingConfirmation':
        return (
          <span className="bg-amber-50 text-amber-700 border border-amber-200 text-xs font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
            <Clock className="w-3 h-3" /> Chờ xác nhận
          </span>
        );
      case 'Confirmed':
        return (
          <span className="bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" /> Đã duyệt (Giữ lịch)
          </span>
        );
      case 'Deposited':
        return (
          <span className="bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" /> Đã đặt cọc
          </span>
        );
      case 'InProgress':
        return (
          <span className="bg-emerald-50 text-[#00a550] border border-emerald-200 text-xs font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
            <Car className="w-3 h-3" /> Đang thuê xe
          </span>
        );
      case 'Completed':
        return (
          <span className="bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-slate-500" /> Hoàn tất
          </span>
        );
      case 'Rejected':
        return (
          <span className="bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
            <XCircle className="w-3 h-3" /> Bị từ chối
          </span>
        );
      case 'Cancelled':
        return (
          <span className="bg-slate-100 text-slate-500 border border-slate-200 text-xs font-medium px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
            Đã hủy
          </span>
        );
      default:
        return <Tag>{status}</Tag>;
    }
  };

  const getCurrentStepNumber = (
    status: string,
    isSigned?: boolean,
    hasDeliveryHandover?: boolean,
    hasReturnHandover?: boolean,
    isReturnNotified?: boolean
  ) => {
    switch (status) {
      case 'PendingConfirmation':
        return 4; // Bước 4: Tiếp nhận & Chờ bên cho thuê duyệt đơn
      case 'Confirmed':
        return isSigned ? 7 : 6; // Đã duyệt đơn: Chưa ký -> Bước 6: Ký HĐ; Đã ký -> Bước 7: Thanh toán cọc
      case 'Deposited':
        return hasDeliveryHandover ? 8 : 7; // Khi cọc xong giữ nguyên ở Bước 7; khi bên cho thuê cung cấp ảnh, ODO, xăng -> Bước 8: Nhận xe
      case 'InProgress':
        if (hasReturnHandover) return 11; // Bên cho thuê đã lập nghiệm thu -> Bước 11: Thanh toán và quyết toán
        if (isReturnNotified) return 10; // Khách đã bàn giao trả xe -> Bước 10: Khách hàng trả xe (Chờ nghiệm thu)
        return 9; // Bước 9: Khách hàng sử dụng xe
      case 'Completed':
        return 12; // Bước 12: Hoàn tất hợp đồng & hoàn cọc 100%
      case 'Rejected':
      case 'Cancelled':
        return 5;
      default:
        return 3;
    }
  };

  const filteredRentals = rentals.filter((r) => {
    if (activeFilterTab === 'all') return true;
    if (activeFilterTab === 'pending') return r.status === 'PendingConfirmation';
    if (activeFilterTab === 'active') return r.status === 'Confirmed' || r.status === 'Deposited' || r.status === 'InProgress';
    if (activeFilterTab === 'completed') return r.status === 'Completed';
    if (activeFilterTab === 'cancelled') return r.status === 'Cancelled' || r.status === 'Rejected';
    return true;
  });

  const hasDeliveryHandover = selectedRental?.handovers?.some((h: any) => h.type === 'Delivery' || h.Type === 'Delivery' || h.handoverType === 'Delivery' || h.HandoverType === 'Delivery');
  const hasReturnHandover = selectedRental?.handovers?.some((h: any) => h.type === 'Return' || h.Type === 'Return' || h.handoverType === 'Return' || h.HandoverType === 'Return');
  const isReturnNotified = !!(
    selectedRental && (
      selectedRental.returnNotifiedAt ||
      returnRequestedRentals[selectedRental.id] ||
      (typeof window !== 'undefined' && localStorage.getItem(`car_return_requested_${selectedRental.id}`) === 'true')
    )
  );
  const isContractSigned = !!(
    selectedRental?.contract?.signedAt ||
    selectedRental?.contract?.customerSignedAt ||
    selectedRental?.customerSignedAt ||
    selectedRental?.contract?.status === 'Active' ||
    selectedRental?.contract?.status === 'Completed' ||
    selectedRental?.contract?.status === 'Signed'
  );
  const currentStepNumber = selectedRental ? getCurrentStepNumber(selectedRental.status, isContractSigned, hasDeliveryHandover, hasReturnHandover, isReturnNotified) : 1;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-slate-200 gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">Chuyến của tôi</h1>
          <p className="text-xs text-slate-500 mt-1">
            Quản lý lịch trình, hợp đồng điện tử và trạng thái hoàn trả tiền cọc bảo đảm
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button onClick={fetchRentals} loading={loading} className="rounded-lg h-9 text-xs font-medium">
            Làm mới
          </Button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2 mb-6">
        {[
          { key: 'all', label: `Tất cả (${rentals.length})` },
          { key: 'pending', label: `Chờ duyệt (${rentals.filter((r) => r.status === 'PendingConfirmation').length})` },
          { key: 'active', label: `Đang giữ lịch / Đang đi (${rentals.filter((r) => ['Confirmed', 'Deposited', 'InProgress'].includes(r.status)).length})` },
          { key: 'completed', label: `Hoàn tất (${rentals.filter((r) => r.status === 'Completed').length})` },
          { key: 'cancelled', label: `Đã hủy (${rentals.filter((r) => ['Cancelled', 'Rejected'].includes(r.status)).length})` },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveFilterTab(tab.key)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
              activeFilterTab === tab.key
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:border-slate-400'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Trip List */}
      {loading ? (
        <div className="text-center py-24 bg-white rounded-2xl border border-slate-200">
          <Spin description="Đang tải danh sách chuyến đi của bạn..." />
        </div>
      ) : filteredRentals.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-16 text-center">
          <Empty description="Không có chuyến đi nào trong mục này." />
        </div>
      ) : (
        <div className="space-y-4">
          {filteredRentals.map((r) => {
            const canCancel = r.status === 'PendingConfirmation' || r.status === 'Confirmed' || r.status === 'Deposited';
            return (
              <div
                key={r.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:border-[#00a550] transition flex flex-col lg:flex-row lg:items-center justify-between gap-5"
              >
                {/* Left: Car Snapshot & Code */}
                <div className="flex items-start gap-4">
                  <img
                    src={
                      photoUrl(r.vehicleThumbnail) ||
                      'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=800&q=80'
                    }
                    alt={r.vehicleName}
                    className="w-28 h-20 object-cover rounded-xl border border-slate-200 shrink-0 hidden sm:block"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <span className="font-mono font-bold text-slate-900 text-xs px-2 py-0.5 bg-slate-100 rounded">
                        #{r.bookingCode}
                      </span>
                      {getStatusTag(r.status)}
                      {r.status === 'InProgress' && dayjs().isAfter(dayjs(r.endDate)) && (
                        <Tag color="red" className="font-bold">Quá giờ trả xe</Tag>
                      )}
                      <span className="text-[11px] text-slate-400">
                        Đặt lúc: {dayjs(r.createdAt).format('DD/MM/YYYY HH:mm')}
                      </span>
                    </div>

                    <h3 className="font-extrabold text-slate-900 text-base uppercase tracking-tight">
                      {r.vehicleName}
                    </h3>

                    {/* Schedule Timeframe */}
                    <div className="text-xs text-slate-600 flex flex-wrap items-center gap-y-1 gap-x-4 mt-2">
                      <div className="flex items-center gap-1.5 font-medium">
                        <Calendar className="w-3.5 h-3.5 text-[#00a550]" />
                        <span>{dayjs(r.startDate).format('DD/MM HH:mm')}</span>
                        <ArrowRight className="w-3 h-3 text-slate-400" />
                        <span>{dayjs(r.endDate).format('DD/MM/YYYY HH:mm')}</span>
                        <span className="font-bold text-slate-900">({r.rentalDays} ngày)</span>
                      </div>

                      <div className="flex items-center gap-1.5 text-slate-500">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        <span>
                          {r.deliveryMethod === 'SelfPickup'
                            ? 'Nhận tại Cơ sở Mỹ Hào (Miễn phí)'
                            : `Giao tận nơi (${r.deliveryDistanceKm} km) - ${r.deliveryAddress || ''}`}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right: Pricing & Actions */}
                <div className="flex items-center justify-between lg:justify-end gap-6 border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-100">
                  <div className="text-left lg:text-right">
                    <div className="text-[11px] text-slate-400">Tổng tiền thuê:</div>
                    <div className="font-black text-[#00a550] text-lg leading-tight">
                      {r.totalAmount.toLocaleString('vi-VN')} đ
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Cọc: <strong className="text-slate-800">{r.depositAmount.toLocaleString('vi-VN')} đ</strong>
                      {(r.status === 'Completed' || r.status === 'Cancelled') && r.isDepositRefunded ? (
                        <span className="text-emerald-700 ml-1 font-semibold">(Đã hoàn {(r.depositRefundAmount ?? 0).toLocaleString('vi-VN')} đ)</span>
                      ) : r.depositReconcilePending ? (
                        <span className="text-amber-700 ml-1 font-semibold">(Chờ đối chiếu để hoàn)</span>
                      ) : r.status === 'Cancelled' || r.status === 'Rejected' ? (
                        <span className="text-slate-400 ml-1">(Không phát sinh cọc)</span>
                      ) : (
                        <span className="text-slate-400 ml-1">(Hoàn lại khi trả xe)</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      type="primary"
                      onClick={() => handleViewDetail(r.id)}
                      className="rounded-lg h-9 px-4 font-bold text-xs bg-[#00a550] hover:bg-[#008f45]"
                    >
                      Chi tiết
                    </Button>

                    {canCancel && (
                      <Button danger className="rounded-lg h-9 px-3 text-xs" onClick={() => handleCancelRental(r.id)}>
                        Hủy đơn
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Rental Detail Modal */}
      <Modal
        title={
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 pr-6">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-slate-900 text-base">
                Chi tiết chuyến #{selectedRental?.bookingCode}
              </span>
            </div>
            {selectedRental && getStatusTag(selectedRental.status)}
          </div>
        }
        open={detailModalOpen}
        onCancel={() => setDetailModalOpen(false)}
        footer={null}
        width={720}
        destroyOnHidden
        centered
      >
        {detailLoading ? (
          <div className="text-center py-16">
            <Spin description="Đang tải chi tiết..." />
          </div>
        ) : selectedRental ? (
          <div className="py-2 space-y-4 text-xs">
            {/* 1. Tổng quan quy trình thuê xe 12 bước Stepper */}
            <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
              <div className="flex items-center justify-between mb-2">
                <span className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#00a550]" />
                  Tiến độ theo Quy trình thuê xe (12 bước):
                </span>
                <span className="text-[11px] font-bold text-[#00a550]">
                  Bước {currentStepNumber}/12:{' '}
                  {RENTAL_PROCESS_STEPS.find((s) => s.id === currentStepNumber)?.title}
                </span>
              </div>

              {/* Horizontal Stepper */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
                {RENTAL_PROCESS_STEPS.map((s) => {
                  const isDone = s.id < currentStepNumber;
                  const isCurrent = s.id === currentStepNumber;

                  return (
                    <div
                      key={s.id}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-xl text-[10px] font-bold shrink-0 transition-all ${
                        isCurrent
                          ? 'bg-[#00a550] text-white shadow-xs'
                          : isDone
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-white text-slate-400 border border-slate-200'
                      }`}
                      title={`${s.id}. ${s.title}: ${s.desc}`}
                    >
                      <span>{isDone ? '✓' : s.stepNum}</span>
                      <span className="truncate max-w-[110px]">
                        {s.title.replace(/^Khách hàng |^Nhân viên\/Admin /, '')}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {photoCar && <VehiclePhotoViewer title={`${photoCar.make} ${photoCar.model}`} photos={photosOf(photoCar)} onClose={() => setPhotoCar(null)} />}

            {/* Vehicle Snapshot */}
            <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 flex items-center justify-between">
              <div>
                <h4 className="font-black text-slate-900 text-sm uppercase">
                  {selectedRental.vehicle?.make} {selectedRental.vehicle?.model}
                </h4>
                <div className="text-slate-500 text-[11px] mt-0.5">
                  Biển số: <strong className="text-slate-800">{selectedRental.vehicle?.licensePlate}</strong> • {selectedRental.vehicle?.seats} chỗ • {selectedRental.vehicle?.transmission} • {selectedRental.vehicle?.fuelType}
                </div>
                <Button size="small" className="mt-2" icon={<Camera className="w-3.5 h-3.5" />} onClick={() => openCarPhotos(selectedRental.vehicle?.id ?? selectedRental.vehicleId)}>Xem ảnh chi tiết xe</Button>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-slate-400">Trạng thái xe thực tế:</div>
                <Tag color={selectedRental.vehicle?.physicalStatus === 'Available' ? 'green' : 'orange'}>
                  {selectedRental.vehicle?.physicalStatus === 'Available' ? 'Tại cơ sở' : physicalStatusLabel(selectedRental.vehicle?.physicalStatus)}
                </Tag>
              </div>
            </div>

            {/* Schedule & Delivery Box */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="border border-slate-200 rounded-xl p-3 bg-white">
                <span className="text-slate-400 text-[11px] block mb-1">Thời gian thuê:</span>
                <div className="font-bold text-slate-900 text-xs">
                  {dayjs(selectedRental.startDate).format('DD/MM/YYYY HH:mm')}
                </div>
                <div className="text-slate-400 text-[11px] my-0.5">đến</div>
                <div className="font-bold text-slate-900 text-xs">
                  {dayjs(selectedRental.endDate).format('DD/MM/YYYY HH:mm')}
                </div>
                <div className="text-[#00a550] font-semibold text-[11px] mt-1">
                  Tổng thời gian: {selectedRental.rentalDays} ngày
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl p-3 bg-white">
                <span className="text-slate-400 text-[11px] block mb-1">Hình thức & Địa điểm nhận xe:</span>
                <div className="font-bold text-slate-900 text-xs">
                  {selectedRental.deliveryMethod === 'SelfPickup'
                    ? 'Nhận trực tiếp tại Cơ sở Mỹ Hào'
                    : 'Giao xe tận nơi trong 20km'}
                </div>
                <div className="text-slate-600 text-[11px] mt-1">
                  {selectedRental.deliveryAddress || facilityAddress(facility)}
                </div>
                {selectedRental.deliveryDistanceKm > 0 && (
                  <div className="text-slate-500 text-[11px] mt-1">
                    Khoảng cách: {selectedRental.deliveryDistanceKm} km (Phí: {selectedRental.deliveryFee?.toLocaleString('vi-VN')} đ)
                  </div>
                )}
              </div>
            </div>

            {/* Financial Ledger (Doanh thu thuần vs Tiền cọc hoàn trả) */}
            <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50 space-y-2">
              <div className="font-bold text-slate-900 border-b border-slate-200 pb-2 flex justify-between">
                <span>Khoản mục tài chính</span>
                <span className="text-slate-400 font-normal">Chi tiết thanh toán</span>
              </div>

              <RentalFeeLines rental={selectedRental} />

              <div className="flex justify-between font-bold text-slate-900 pt-1.5 border-t border-slate-200">
                <span className="text-sm">Tổng tiền thuê xe:</span>
                <span className="text-base text-[#00a550]">
                  {selectedRental.totalAmount?.toLocaleString('vi-VN')} đ
                </span>
              </div>

              <div className="pt-2 border-t border-slate-200 bg-emerald-50/60 -mx-4 -mb-4 p-3 rounded-b-2xl">
                <div className="flex justify-between font-semibold text-slate-900">
                  <span>Tiền cọc thế chấp bảo đảm:</span>
                  <span className="font-bold text-slate-900">
                    {selectedRental.depositAmount?.toLocaleString('vi-VN')} đ
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  * Trạng thái cọc:{' '}
                  {depositStatusText(selectedRental)}
                </div>
              </div>
            </div>

            {/* 6. HỢP ĐỒNG ĐIỆN TỬ & CÁC BƯỚC TIẾP THEO THEO QUY TRÌNH (INTERACTIVE WORKFLOW AREA) */}
            <div className="space-y-3 pt-1">
              {/* BƯỚC 4: NẾU ĐƠN CHỜ DUYỆT (PendingConfirmation) -> HIỂN THỊ ĐANG CHỜ BÊN CHO THUÊ DUYỆT ĐƠN */}
              {selectedRental.status === 'PendingConfirmation' ? (
                <div className="border border-blue-200 bg-blue-50/60 rounded-2xl p-4 space-y-3 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-black text-sm">
                        4
                      </div>
                      <div>
                        <h5 className="font-extrabold text-slate-900 text-xs sm:text-sm">
                          Bước 4: Tiếp nhận & Chờ bên cho thuê duyệt đơn
                        </h5>
                        <p className="text-[11px] text-slate-500">
                          Cơ sở CarRental Mỹ Hào đang tiếp nhận thông tin và kiểm tra lịch xe.
                        </p>
                      </div>
                    </div>
                    <Tag color="blue" className="font-bold">Đang chờ duyệt</Tag>
                  </div>

                  <div className="bg-white p-3.5 rounded-xl border border-blue-100 text-xs text-slate-700 space-y-2">
                    <div className="flex items-center gap-2 text-blue-800 font-semibold">
                      <Clock className="w-4 h-4 text-blue-600 shrink-0" />
                      <span>⏳ Vui lòng đợi bên cho thuê duyệt đơn:</span>
                    </div>
                    <p className="text-[11px] text-slate-500 pl-6 leading-relaxed">
                      Đơn thuê xe của Quý khách đang được nhân viên cơ sở Mỹ Hào kiểm tra kỹ thuật và điều phối lịch xe. Ngay sau khi bên cho thuê duyệt đơn thành công, hợp đồng thuê xe điện tử (Mẫu số 541) sẽ tự động xuất hiện tại đây để Quý khách kiểm tra và tiến hành ký số.
                    </p>
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                      <span>Mã đơn: <strong className="text-slate-800">{selectedRental.bookingCode}</strong></span>
                      {facility?.hotline && <span>Điện thoại cơ sở: <strong className="text-slate-800">{facility.hotline}</strong></span>}
                    </div>
                  </div>
                </div>
              ) : (
                /* KHI BÊN CHO THUÊ ĐÃ DUYỆT (Confirmed, Deposited, InProgress, Completed) -> MỚI HIỆN HỢP ĐỒNG ĐIỆN TỬ */
                <div className="border border-emerald-300 bg-emerald-50/60 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
                  <div>
                    <div className="font-extrabold text-slate-900 text-xs sm:text-sm flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-[#00a550]" />
                      Hợp đồng điện tử: #{selectedRental.contract?.contractCode || `HĐTX-${selectedRental.bookingCode}`}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      Mẫu số 541 (Bộ Luật Dân Sự 2015 - 08 Điều khoản) • Trạng thái:{' '}
                      <strong className={isContractSigned ? 'text-[#00a550]' : 'text-amber-700'}>
                        {isContractSigned
                          ? `Đã ký điện tử (${dayjs(selectedRental.contract?.signedAt || selectedRental.contract?.customerSignedAt || selectedRental.customerSignedAt).format('DD/MM/YYYY HH:mm')})`
                          : 'Chưa ký điện tử (Cần ký để tiếp tục)'}
                      </strong>
                    </div>
                  </div>
                  <Button
                    type="primary"
                    onClick={() => {
                      setContractTargetRental(selectedRental);
                      setLegalContractOpen(true);
                    }}
                    className={`font-bold text-xs h-9 px-4 rounded-lg shadow-xs ${
                      isContractSigned
                        ? 'bg-emerald-700 hover:bg-emerald-800'
                        : 'bg-[#00a550] hover:bg-[#008f45]'
                    }`}
                  >
                    {isContractSigned ? 'Xem & In Hợp đồng' : 'Xem & Ký điện tử ngay (Bước 6)'}
                  </Button>
                </div>
              )}

              {/* BƯỚC 7: NẾU ĐÃ KÝ HỢP ĐỒNG MÀ CHƯA CỌC (Confirmed & isContractSigned) -> TIẾP TỤC QUY TRÌNH THANH TOÁN CỌC */}
              {selectedRental.status === 'Confirmed' && isContractSigned && (
                <div className="border-2 border-emerald-500 bg-gradient-to-br from-emerald-50 to-teal-50/40 rounded-2xl p-4 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-[#00a550] text-white flex items-center justify-center font-black text-sm shadow-xs">
                        7
                      </div>
                      <div>
                        <h5 className="font-black text-slate-900 text-xs sm:text-sm">
                          Bước 7: Đặt cọc bảo đảm
                        </h5>
                        <p className="text-[11px] text-slate-500">
                          Hợp đồng đã ký hợp pháp! Vui lòng hoàn tất tiền cọc để chuyển tiếp quy trình.
                        </p>
                      </div>
                    </div>
                    <Tag color="green" className="font-bold">Đã ký HĐ ✓</Tag>
                  </div>

                  <div className="bg-white p-3.5 rounded-xl border border-emerald-200/80 space-y-3">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-slate-600 font-medium">Số tiền đặt cọc quy định:</span>
                      <strong className="text-lg font-black text-[#00a550]">
                        {selectedRental.depositAmount?.toLocaleString('vi-VN')} đ
                      </strong>
                    </div>
                    <div className="text-[11px] text-slate-500 bg-emerald-50/70 p-2 rounded-lg leading-relaxed border border-emerald-100">
                      Tiền cọc bảo đảm cho hợp đồng (Điều 2). Cơ sở hoàn lại sau khi nhận xe và đối chiếu, trừ phụ phí, hư hỏng có biên bản và phí huỷ theo thời điểm huỷ.
                    </div>

                    {selectedRental.depositDueAt && !selectedRental.depositReportedAt && (
                      <div className="text-[12px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5 leading-relaxed">
                        Xe được giữ đến <strong>{dayjs(selectedRental.depositDueAt).format('HH:mm DD/MM/YYYY')}</strong>. Quá hạn này chưa đặt cọc, đơn tự huỷ.
                      </div>
                    )}

                    {/* Tài khoản nhận cọc lấy từ cài đặt của cơ sở; mã QR tạo ngay trên trang, không gửi dữ liệu ra ngoài */}
                    {!facility || selectedRental.depositReportedAt ? null : (
                      <Segmented block value={depositMethod} onChange={(v) => setDepositPick({ id: selectedRental.id, method: v as 'bank' | 'cash' })}
                        options={[{ value: 'bank', label: 'Chuyển khoản' }, { value: 'cash', label: 'Tiền mặt' }]} />
                    )}
                    {!facility || selectedRental.depositReportedAt || depositMethod === 'cash' ? null : !facility.hasDepositAccount ? (
                      <div className="text-[12px] text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-2.5 leading-relaxed">
                        Cơ sở chưa đăng số tài khoản ở đây. Hỏi nhân viên số tài khoản nhận cọc trước khi chuyển, ghi nội dung <strong className="font-mono">{transferNote(`COC ${selectedRental.bookingCode}`)}</strong>, chuyển xong tải ảnh biên lai. Cơ sở nhận được tiền sẽ báo lại cho bạn.
                      </div>
                    ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs items-center">
                      <div className="space-y-1.5 text-[11px] text-slate-600">
                        {facility.depositBankName && <div>Ngân hàng: <strong>{facility.depositBankName}</strong></div>}
                        <div>Số tài khoản: <strong className="font-mono text-slate-900 text-sm">{facility.depositAccountNumber}</strong></div>
                        <div>Chủ tài khoản: <strong>{facility.depositAccountName}</strong></div>
                        <div>Nội dung chuyển khoản: <strong className="font-mono text-[#00a550] text-xs">{transferNote(`COC ${selectedRental.bookingCode}`)}</strong></div>
                      </div>
                      <div className="flex flex-col items-center justify-center p-2.5 bg-slate-50 rounded-xl border border-slate-200 text-center">
                        <QRCode
                          value={vietQrPayload(facility.depositBankBin!, facility.depositAccountNumber!, selectedRental.depositAmount || 0, `COC ${selectedRental.bookingCode}`)}
                          size={120}
                          bordered={false}
                        />
                        <span className="text-[10px] text-slate-500 mt-1 font-medium">Quét bằng ứng dụng ngân hàng, số tiền và nội dung điền sẵn</span>
                      </div>
                    </div>
                    )}

                    {selectedRental.depositReportedAt ? (
                      <div className="text-[12px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5 leading-relaxed">
                        Bạn đã báo chuyển khoản lúc {dayjs(selectedRental.depositReportedAt).format('HH:mm DD/MM/YYYY')}. Nhân viên đang đối chiếu sao kê; đơn chuyển sang Đã đặt cọc sau khi được xác nhận.
                      </div>
                    ) : depositMethod === 'cash' ? null : (
                    <>
                    <DepositProofUpload rentalId={selectedRental.id} hasProof={!!selectedRental.hasDepositProof}
                      onUploaded={async () => { const u = await rentalsApi.getById(selectedRental.id); if (u.success) setSelectedRental(u.data); }} />
                    <Button
                      type="primary"
                      block
                      loading={depositing}
                      disabled={!selectedRental.hasDepositProof}
                      onClick={handlePayDeposit}
                      className="bg-[#00a550] hover:bg-[#008f45] font-black text-xs h-10 mt-1 rounded-xl shadow-xs"
                    >
                      Tôi đã chuyển khoản cọc {selectedRental.depositAmount?.toLocaleString('vi-VN')} đ
                    </Button>
                    </>
                    )}
                    {!facility || selectedRental.depositReportedAt || depositMethod === 'bank' ? null : selectedRental.depositCashRequestedAt ? (
                      <div className="text-[12px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 leading-relaxed">
                        Đã báo đặt cọc tiền mặt. Mang tiền đến cơ sở và đọc mã đơn {selectedRental.bookingCode} để nhân viên ghi nhận.
                      </div>
                    ) : (
                      <>
                      <div className="text-[12px] text-slate-700 leading-relaxed">
                        Mang tiền đến cơ sở ({facilityAddress(facility)}); nhân viên ghi nhận và cấp phiếu thu cho bạn.
                      </div>
                      <Button block type="primary" onClick={() => handleCashDeposit(selectedRental)} className="text-xs h-10 rounded-xl">
                        Đặt cọc {selectedRental.depositAmount?.toLocaleString('vi-VN')} đ tiền mặt
                      </Button>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* BƯỚC 7 (HOÀN TẤT THANH TOÁN CỌC): ĐÃ CỌC (Deposited) NHƯNG CHƯA CÓ HỒ SƠ XE -> GIỮ NGUYÊN Ở BƯỚC 7 */}
              {selectedRental.status === 'Deposited' && !hasDeliveryHandover && (
                <div className="border-2 border-emerald-500 bg-gradient-to-br from-emerald-50 via-teal-50/40 to-slate-50 rounded-2xl p-4 shadow-sm space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-[#00a550] text-white flex items-center justify-center font-black text-sm shadow-xs">
                        7
                      </div>
                      <div>
                        <h5 className="font-black text-slate-900 text-xs sm:text-sm flex items-center gap-2">
                          Bước 7: Thanh toán Tiền đặt cọc bảo đảm
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                            ĐÃ THANH TOÁN THÀNH CÔNG ✓
                          </span>
                        </h5>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          Quý khách đã thanh toán thành công khoản tiền cọc bảo đảm:{' '}
                          <strong className="text-emerald-700 font-bold">{selectedRental.depositAmount?.toLocaleString('vi-VN')} đ</strong>.
                        </p>
                      </div>
                    </div>
                    <Tag color="green" className="font-bold">Đã thanh toán cọc ✓</Tag>
                  </div>

                  <div className="bg-white p-3.5 rounded-xl border border-emerald-200/90 space-y-3 text-xs text-slate-700">
                    <div className="flex items-start gap-3 bg-emerald-50/70 p-3 rounded-lg border border-emerald-100">
                      <div className="w-7 h-7 rounded-full bg-emerald-100 text-[#00a550] flex items-center justify-center shrink-0 mt-0.5 font-bold text-sm">
                        ✓
                      </div>
                      <div className="space-y-1">
                        <div className="font-extrabold text-emerald-950 text-xs sm:text-sm">
                          Thanh toán tiền cọc thành công! Hệ thống đang giữ nguyên ở quy trình thanh toán xong
                        </div>
                        <p className="text-[11px] text-slate-600 leading-relaxed">
                          Hợp đồng và khoản cọc bảo đảm đã được hệ thống ghi nhận hợp pháp. Hiện tại xe đang được bên cho thuê (CarRental Mỹ Hào) tiến hành kiểm tra kỹ thuật, vệ sinh nội ngoại thất và lập hồ sơ hiện trạng xe.
                        </p>
                        <p className="text-[11px] text-indigo-700 font-semibold leading-relaxed">
                          ⏳ Vui lòng đợi bên cho thuê cung cấp hình ảnh hiện trạng 5 góc quanh xe, số công-tơ-mét (ODO) và số nhiên liệu để chuyển sang <strong>Bước 8: Nhận xe</strong>.
                        </p>
                      </div>
                    </div>

                  </div>
                </div>
              )}

              {/* BƯỚC 8: NHẬN XE - ĐÃ CÓ HỒ SƠ 5 GÓC, ODO, XĂNG DO BÊN CHO THUÊ CUNG CẤP */}
              {selectedRental.status === 'Deposited' && hasDeliveryHandover && (() => {
                const deliveryHandover = selectedRental.handovers?.find((h: any) => h.type === 'Delivery' || h.Type === 'Delivery');
                if (!deliveryHandover) return null;
                const inspectionPhotos = getCarInspectionPhotos(selectedRental);

                return (
                  <div className="border border-indigo-200 bg-indigo-50/50 rounded-2xl p-4 space-y-3.5 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-indigo-600 text-white flex items-center justify-center font-black text-sm">
                          8
                        </div>
                        <div>
                          <h5 className="font-extrabold text-slate-900 text-xs sm:text-sm">
                            Bước 8: Nhận xe
                          </h5>
                          <p className="text-[11px] text-slate-500">
                            Bên cho thuê đã chụp ảnh 5 góc xung quanh xe, chốt số Odometer và kim xăng. Quý khách vui lòng kiểm tra và xác nhận nhận xe.
                          </p>
                        </div>
                      </div>
                      <Tag color="green" className="font-bold">Bên cho thuê đã cung cấp hồ sơ ✓</Tag>
                    </div>

                    <div className="space-y-3">
                      {/* 5 Photos Gallery */}
                      <div className="bg-white p-3 rounded-xl border border-indigo-100 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-800 flex items-center gap-1.5">
                            <Camera className="w-4 h-4 text-indigo-600" />
                            Ảnh chụp 5 góc quanh xe do Bên cho thuê cung cấp:
                          </span>
                          <span className="text-[10px] text-slate-400">Nhấp vào từng ảnh để xem phóng to</span>
                        </div>

                        <Image.PreviewGroup>
                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                            {inspectionPhotos.map((p, idx) => (
                              <div key={idx} className="relative rounded-lg overflow-hidden border border-slate-200 group bg-slate-100 text-center">
                                {p.url ? (
                                  <HandoverPhoto rentalId={selectedRental.id} path={p.url} alt={p.title} className="object-cover h-20 w-full" preview />
                                ) : (
                                  <div className="h-20 w-full flex items-center justify-center text-[11px] text-slate-500">Chưa có ảnh</div>
                                )}
                                <div className="bg-slate-900/80 text-white text-[10px] py-0.5 px-1 font-bold truncate">
                                  {p.badge}
                                </div>
                              </div>
                            ))}
                          </div>
                        </Image.PreviewGroup>
                      </div>

                      {/* Handover Metrics */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="bg-white p-3 rounded-xl border border-indigo-100 flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-black">
                            <Gauge className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="text-[11px] text-slate-500 font-medium">Số công-tơ-mét (ODO) xuất phát:</div>
                            <div className="text-base font-black text-slate-900 font-mono">
                              {deliveryHandover.odometerKm?.toLocaleString('vi-VN')} km
                            </div>
                          </div>
                        </div>

                        <div className="bg-white p-3 rounded-xl border border-indigo-100 flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-black">
                            <Fuel className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="text-[11px] text-slate-500 font-medium">Số nhiên liệu còn lại:</div>
                            <div className="text-base font-black text-slate-900 font-mono">
                              {deliveryHandover.fuelLevelPercent}% (Bình nhiên liệu)
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Condition Note & Accessories */}
                      <div className="bg-white p-3 rounded-xl border border-indigo-100 text-xs text-slate-700 space-y-1.5 leading-relaxed">
                        <div>• <strong>Hiện trạng thân vỏ & nội thất:</strong> {deliveryHandover.vehicleConditionNote}</div>
                        <div>• <strong>Phụ kiện bàn giao:</strong> {deliveryHandover.includedAccessories || 'Giấy đăng ký xe sao y, Giấy chứng nhận bảo hiểm TNDS, Chìa khóa thông minh, Lốp dự phòng, Bộ kích lốp.'}</div>
                        <div>• <strong>Bên cho thuê cam kết:</strong> {deliveryHandover.staffSignatureNote || 'Cơ sở CarRental Mỹ Hào đã kiểm tra kỹ thuật, vệ sinh xe và cung cấp hồ sơ xe.'}</div>
                      </div>

                      {/* Customer Confirmation Action */}
                      <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 space-y-2.5">
                        <div className="text-xs text-emerald-900 font-semibold flex items-center gap-1.5">
                          <Check className="w-4 h-4 text-[#00a550]" />
                          Xác nhận nhận xe của Bên thuê:
                        </div>
                        <p className="text-[11px] text-slate-600 leading-relaxed">
                          Bằng việc nhấn nút xác nhận bên dưới, Quý khách xác nhận đã kiểm tra đối chiếu trực tiếp xe thực tế, đồng ý với số công-tơ-mét ({deliveryHandover.odometerKm?.toLocaleString('vi-VN')} km), mức xăng ({deliveryHandover.fuelLevelPercent}%) và 5 ảnh chụp ngoại quan do bên cho thuê cung cấp.
                        </p>
                        {!selectedRental.rentPaid && (
                          <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-800">
                            Thanh toán tiền thuê {selectedRental.totalAmount?.toLocaleString('vi-VN')} đ cho nhân viên khi nhận xe (tiền mặt hoặc chuyển khoản nội dung THUE {selectedRental.bookingCode}).
                            {selectedRental.rentReportedAt ? (
                              <strong className="block mt-1">Bạn đã báo trả {selectedRental.rentReportedCash ? 'tiền mặt' : 'chuyển khoản'} lúc {dayjs(selectedRental.rentReportedAt).format('HH:mm DD/MM/YYYY')}, chờ nhân viên xác nhận.</strong>
                            ) : (
                              <div className="flex flex-wrap gap-2 mt-2">
                                <Button size="small" onClick={() => handleReportRent(selectedRental, true)}>Tôi đã trả tiền mặt</Button>
                                <Button size="small" onClick={() => handleReportRent(selectedRental, false)}>Tôi đã chuyển khoản</Button>
                              </div>
                            )}
                          </div>
                        )}
                        <Button
                          type="primary"
                          block
                          disabled={!selectedRental.rentPaid}
                          loading={handoverActionLoading}
                          onClick={handleConfirmDeliveryHandover}
                          className="bg-[#00a550] hover:bg-[#008f45] font-black text-xs sm:text-sm h-11 rounded-xl shadow-xs"
                        >
                          ✓ Tôi đã xem hình ảnh, kiểm tra xe & Xác nhận nhận xe để sử dụng (Bắt đầu chuyến đi)
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* BƯỚC 9: ĐANG SỬ DỤNG XE (InProgress) */}
              {selectedRental.status === 'InProgress' && (() => {
                const delivery = selectedRental.handovers?.find((h: any) => h.type === 'Delivery' || h.Type === 'Delivery' || h.handoverType === 'Delivery' || h.HandoverType === 'Delivery');
                return (
                  <div className="border border-emerald-300 bg-emerald-50/60 rounded-2xl p-4 space-y-3 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-[#00a550] text-white flex items-center justify-center font-black text-sm">
                          9
                        </div>
                        <div>
                          <h5 className="font-extrabold text-slate-900 text-xs sm:text-sm">
                            Bước 9: Khách hàng đang sử dụng xe
                          </h5>
                          <p className="text-[11px] text-slate-500">
                            Hợp đồng đang có hiệu lực lưu hành. Chúc Quý khách có hành trình an toàn, thuận lợi!
                          </p>
                        </div>
                      </div>
                      <Tag color="green" className="font-bold">Đang lưu hành</Tag>
                    </div>

                    {dayjs().isAfter(dayjs(selectedRental.endDate)) && (
                      <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                        Đã quá giờ trả xe {dayjs().diff(dayjs(selectedRental.endDate), 'hour') >= 24
                          ? `${Math.floor(dayjs().diff(dayjs(selectedRental.endDate), 'hour') / 24)} ngày`
                          : `${dayjs().diff(dayjs(selectedRental.endDate), 'hour')} giờ`}. Phụ phí trả trễ được tính theo giờ đến khi cơ sở nhận lại xe.
                        Hãy trả xe ngay hoặc gửi yêu cầu gia hạn bên dưới.
                      </div>
                    )}

                    <div className="bg-white p-3 rounded-xl border border-emerald-100 text-xs text-slate-700 space-y-2">
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div>• ODO xuất phát: <strong>{delivery?.odometerKm != null ? `${delivery.odometerKm.toLocaleString('vi-VN')} km` : 'chưa ghi'}</strong></div>
                        <div>• Xăng xuất phát: <strong>{delivery?.fuelLevelPercent != null ? `${delivery.fuelLevelPercent}%` : 'chưa ghi'}</strong></div>
                        <div>• Định mức vận hành: <strong>{(signedFees?.kmLimitPerDay ?? facility?.kmLimitPerDay ?? 350).toLocaleString('vi-VN')} km/ngày</strong></div>
                        <div>• Hẹn trả: <strong>{dayjs(selectedRental.endDate).format('HH:mm DD/MM')}</strong></div>
                      </div>
                      {facility?.hotline && (
                        <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                          Điện thoại cơ sở (cả khi cần cứu hộ): <strong className="text-slate-800">{facility.hotline}</strong>
                        </div>
                      )}
                    </div>

                    {!hasReturnHandover && (
                      <ExtensionRequest rental={selectedRental} onSent={async () => { const u = await rentalsApi.getById(selectedRental.id); if (u.success) setSelectedRental(u.data); fetchRentals(); }} />
                    )}

                    {!isReturnNotified && !hasReturnHandover ? (
                      <Button
                        type="primary"
                        block
                        onClick={handleOpenReturnModal}
                        className="bg-blue-600 hover:bg-blue-700 font-bold text-xs h-10 rounded-xl shadow-xs flex items-center justify-center gap-1.5"
                      >
                        <RotateCcw className="w-4 h-4" />
                        Bàn giao trả xe cho bên cho thuê (Chuyển sang Bước 10)
                      </Button>
                    ) : (
                      <div className="bg-blue-50 border border-blue-200 rounded-xl p-2.5 text-xs text-blue-900 flex items-center gap-2 font-medium">
                        <Clock className="w-4 h-4 text-blue-600 shrink-0" />
                        <span>✓ Quý khách đã bàn giao trả xe. Đang chuyển sang Bước 10 để nhân viên cơ sở kiểm tra và lập phiếu nghiệm thu.</span>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* BƯỚC 10: KHÁCH HÀNG TRẢ XE — CHỜ BÊN CHO THUÊ LẬP PHIẾU NGHIỆM THU */}
              {selectedRental.status === 'InProgress' && isReturnNotified && !hasReturnHandover && (
                <div className="border border-amber-300 bg-amber-50/60 rounded-2xl p-4 space-y-3 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-amber-600 text-white flex items-center justify-center font-black text-xs">
                        10
                      </div>
                      <div>
                        <h5 className="font-extrabold text-slate-900 text-xs sm:text-sm">
                          Bước 10: Khách hàng trả xe — Đang chờ bên cho thuê nghiệm thu xe
                        </h5>
                        <p className="text-[11px] text-slate-500">
                          Khách hàng chỉ thực hiện trả xe. Bên cho thuê (nhân viên cơ sở) chịu trách nhiệm kiểm tra xe và lập phiếu nghiệm thu.
                        </p>
                      </div>
                    </div>
                    <Tag color="orange" className="font-bold">Đang chờ nghiệm thu</Tag>
                  </div>

                  <div className="bg-white p-3.5 rounded-xl border border-amber-200 text-xs text-slate-700 space-y-2">
                    <div className="flex items-center gap-2 text-amber-800 font-semibold">
                      <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Nhân viên kỹ thuật cơ sở CarRental Mỹ Hào đang thực hiện:</span>
                    </div>
                    <div className="text-[11px] text-slate-500 space-y-1 pl-6">
                      <div>• Kiểm tra tình trạng thân vỏ, gương kính và nội thất</div>
                      <div>• Chốt số Odometer (công-tơ-mét) và lượng xăng thực tế lúc nhận lại</div>
                      <div>• Lập phiếu nghiệm thu xe và bảng kê quyết toán phụ phí (nếu có)</div>
                    </div>
                    <div className="mt-2 p-2.5 bg-slate-50 rounded-lg text-[11px] text-slate-600 border border-slate-200 leading-relaxed">
                      ℹ️ <strong>Quy định minh bạch:</strong> Khách hàng chỉ có quyền bàn giao trả xe chứ không thể tự lập phiếu nghiệm thu. Sau khi nhân viên cơ sở hoàn tất lập phiếu nghiệm thu, hệ thống sẽ tự động chuyển sang <strong>Bước 11: Thanh toán & Quyết toán</strong> để Quý khách đối soát và nhận lại tiền cọc.
                    </div>
                  </div>
                </div>
              )}

              {/* BƯỚC 11: THANH TOÁN VÀ QUYẾT TOÁN (BÊN CHO THUÊ ĐÃ LẬP PHIẾU NGHIỆM THU) */}
              <SettlementStep rental={selectedRental} facility={facility && signedFees ? { ...facility, ...signedFees } : facility} loading={handoverActionLoading}
                onConfirm={handleConfirmSettlement} onDispute={() => { setDisputeReason(''); setDisputeOpen(true); }} />

              {selectedRental.status === 'Completed' && (
                <RentalAfterTrip key={`after-${selectedRental.id}`} rental={selectedRental}
                  onReviewed={async () => { const u = await rentalsApi.getById(selectedRental.id); if (u.success) setSelectedRental(u.data); fetchRentals(); }} />
              )}

              {/* BƯỚC 12: HOÀN TẤT & HOÀN CỌC 100% (Completed) */}
              {selectedRental.status === 'Completed' && (
                <div className="border border-emerald-400 bg-emerald-50 rounded-2xl p-4 space-y-2.5 shadow-2xs">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-[#00a550] text-white flex items-center justify-center font-black text-sm">
                      12
                    </div>
                    <div>
                      <h5 className="font-extrabold text-slate-900 text-xs sm:text-sm">
                        Bước 12: Hoàn tất hợp đồng
                      </h5>
                      <p className="text-[11px] text-slate-500">
                        Chuyến đi đã hoàn tất tốt đẹp. Cảm ơn Quý khách đã tin tưởng dịch vụ CarRental Mỹ Hào!
                      </p>
                    </div>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-emerald-200 text-xs text-slate-700 space-y-1">
                    <div className="font-bold">Cọc: {depositStatusText(selectedRental)}</div>
                    {(selectedRental.totalPenaltyAmount ?? 0) > (selectedRental.depositAmount ?? 0) && (
                      <div className="font-bold">
                        Phạt vượt cọc: {selectedRental.extraPaid ? <span className="text-emerald-700">đã thanh toán</span> : <span className="text-amber-700">chưa ghi nhận thanh toán</span>}
                      </div>
                    )}
                    <div className="text-[11px] text-slate-500">Lịch sử giao dịch, biên bản bàn giao và phiếu phạt nghiệm thu xe đã được lưu trữ an toàn trong hồ sơ của bạn.</div>
                  </div>
                </div>
              )}
            </div>

            {/* Handover Inspection Records */}
            {selectedRental.handovers && selectedRental.handovers.length > 0 && (
              <div>
                <h5 className="font-bold text-slate-900 mb-2 flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-[#00a550]" />
                  Biên bản kiểm tra & Bàn giao xe
                </h5>
                <div className="space-y-2">
                  {selectedRental.handovers.map((h: any) => (
                    <div key={h.id} className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1">
                      <div className="flex justify-between font-bold text-slate-900">
                        <span>
                          {h.type === 'Delivery' ? 'Biên bản Giao xe khi nhận' : 'Biên bản Thu hồi khi trả xe'}
                        </span>
                        <span className="text-slate-500 text-[11px]">
                          {dayjs(h.handoverTime).format('DD/MM/YYYY HH:mm')}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-slate-600 text-[11px] pt-1">
                        <div>
                          Công-tơ-mét: <strong>{h.odometerKm?.toLocaleString('vi-VN')} km</strong>
                        </div>
                        <div>
                          Mức nhiên liệu: <strong>{h.fuelLevelPercent}%</strong>
                        </div>
                      </div>
                      <div className="text-slate-700 text-[11px] pt-1 border-t border-slate-200/60">
                        Tình trạng: {h.vehicleConditionNote?.replace(/\[PENALTY_SLIP\][\s\S]*?\[\/PENALTY_SLIP\]/, '').trim() || 'Xe hoạt động bình thường, máy êm.'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Financial Transactions Log */}
            {selectedRental.transactions && selectedRental.transactions.length > 0 && (
              <div>
                <h5 className="font-bold text-slate-900 mb-2 flex items-center gap-1.5">
                  <Receipt className="w-3.5 h-3.5 text-[#00a550]" />
                  Lịch sử thanh toán & Hoàn cọc
                </h5>
                <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
                  {selectedRental.transactions.map((t: any) => (
                    <div key={t.id} className="p-2.5 flex justify-between items-center bg-white text-xs">
                      <div>
                        <div className="font-semibold text-slate-900">
                          {t.transactionCode} — {TX_LABEL[t.type] ?? t.type}
                        </div>
                        <div className="text-[11px] text-slate-500">{t.notes}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-slate-900">{t.amount?.toLocaleString('vi-VN')} đ</div>
                        <div className="text-[10px] text-slate-400">
                          {dayjs(t.transactionTime).format('DD/MM/YYYY HH:mm')}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      {/* Standardized Legal Contract Modal (Mẫu số 541 - Thư Viện Pháp Luật) */}
      {contractTargetRental && (
        <LegalContractModal
          open={legalContractOpen}
          onClose={() => setLegalContractOpen(false)}
          rental={contractTargetRental}
          currentUser={currentUser || null}
          onContractSigned={() => {
            fetchRentals();
            if (selectedRental) {
              handleViewDetail(selectedRental.id);
            }
          }}
        />
      )}

      {/* Customer Return Car Confirmation Modal */}
      {selectedRental && (
        <Modal
          open={returnModalOpen}
          onCancel={() => setReturnModalOpen(false)}
          footer={null}
          width={540}
          centered
          className="rounded-2xl"
        >
          <div className="p-2 space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-black">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900">
                  Bàn Giao Trả Xe Cho Bên Cho Thuê
                </h3>
                <p className="text-xs text-slate-500">
                  Đơn thuê: <strong className="text-slate-800">{selectedRental.bookingCode}</strong> — {selectedRental.vehicleName || selectedRental.vehicle?.model}
                </p>
              </div>
            </div>

            <div className="space-y-3 text-xs text-slate-700">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">Phương tiện trả:</span>
                  <strong className="text-slate-900">{selectedRental.vehicleName || selectedRental.vehicle?.model} ({selectedRental.vehiclePlate || selectedRental.vehicle?.licensePlate})</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Địa điểm bàn giao trả xe:</span>
                  <strong className="text-slate-900">{facility?.facilityName || 'Cơ sở CarRental Mỹ Hào'} ({facilityAddress(facility)})</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Thời gian trả xe:</span>
                  <strong className="text-slate-900">{dayjs().format('HH:mm - DD/MM/YYYY')}</strong>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Ghi chú cho bên cho thuê (Tùy chọn):
                </label>
                <Input.TextArea
                  rows={2}
                  value={returnCustomerNote}
                  maxLength={300}
                  onChange={(e) => setReturnCustomerNote(e.target.value)}
                  placeholder="Ví dụ: Đã đỗ xe tại bãi cơ sở, gửi chìa khóa cho nhân viên trực..."
                  className="rounded-xl text-xs"
                />
              </div>

              <div className="bg-amber-50 p-3 rounded-xl border border-amber-200 text-amber-900 text-[11px] leading-relaxed">
                ℹ️ <strong>Lưu ý quan trọng:</strong> Khách hàng chỉ thực hiện bàn giao trả lại xe. Việc kiểm tra tình trạng thân vỏ, chốt số Odometer, đo lượng nhiên liệu và lập phiếu nghiệm thu sẽ do <strong>bên cho thuê (nhân viên cơ sở)</strong> thực hiện. Sau khi nhân viên lập xong phiếu nghiệm thu, hệ thống sẽ gửi bảng quyết toán hoàn cọc để Quý khách đối soát và nhận lại tiền cọc.
              </div>
            </div>

            <div className="flex gap-2.5 pt-2">
              <Button
                block
                onClick={() => setReturnModalOpen(false)}
                className="rounded-xl h-10 font-bold text-xs"
              >
                Hủy bỏ
              </Button>
              <Button
                type="primary"
                block
                loading={handoverActionLoading}
                onClick={handleCustomerConfirmReturn}
                className="bg-blue-600 hover:bg-blue-700 rounded-xl h-10 font-black text-xs text-white shadow-xs"
              >
                ✓ Xác nhận đã trả xe & Gửi bên cho thuê nghiệm thu
              </Button>
            </div>
          </div>
        </Modal>
      )}
      <Modal
        title="Khiếu nại phiếu nghiệm thu"
        open={disputeOpen}
        onCancel={() => setDisputeOpen(false)}
        onOk={handleDisputeSettlement}
        okText="Gửi khiếu nại"
        cancelText="Đóng"
        confirmLoading={handoverActionLoading}
      >
        <p className="mb-2 text-xs text-slate-600">Ghi rõ khoản bạn không đồng ý (số ODO, mức xăng, phí vệ sinh, hư hỏng...). Cơ sở đối chiếu ảnh bàn giao và liên hệ lại; trong lúc đó chưa thu phạt và chưa chốt hoàn cọc.</p>
        <Input.TextArea rows={4} maxLength={500} showCount value={disputeReason} onChange={(e) => setDisputeReason(e.target.value)} />
      </Modal>
    </div>
  );
};
