import type { DrivingLicenseStatus } from '../../licenceStatus';
import React, { useState, useEffect, useMemo } from 'react';
import { Modal, Button, Input } from 'antd';
import { message } from '../../antdStatic';
import type { Rental, User } from '../../types';
import { rentalsApi, authApi } from '../../api';
import type { ContractContent } from '../../api';
import { useFacility, DEFAULT_FACILITY_NAME, DEFAULT_FACILITY_ADDRESS } from '../../facility';
import dayjs from 'dayjs';
import {
  FileText,
  Printer,
  CheckCircle2,
  ShieldAlert,
  Car,
  Coins,
  Scale,
  AlertTriangle,
  Building2,
  UserCheck,
  AlertCircle,
} from 'lucide-react';

// Dữ liệu do khách nhập được ghi thẳng vào cửa sổ in, nên phải thoát ký tự HTML
/** Giờ máy chủ (UTC) hiển thị theo giờ Việt Nam */
const fmtVn = (v: string) => dayjs(/Z$|[+-]\d\d:\d\d$/.test(v) ? v : v + 'Z').format('HH:mm DD/MM/YYYY');
const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

const MISSING = 'Chưa cung cấp';

interface LegalContractModalProps {
  open: boolean;
  onClose: () => void;
  rental: Rental;
  currentUser: User | null;
  onContractSigned?: () => void;
}

export const LegalContractModal: React.FC<LegalContractModalProps> = ({
  open,
  onClose,
  rental: liveRental,
  currentUser,
  onContractSigned,
}) => {
  const [content, setContent] = useState<ContractContent | null>(null);
  const liveFacility = useFacility();
  // Bên A: hợp đồng đã ký dùng bản chụp lúc ký; chưa ký (hoặc ký trước khi có cài đặt này) dùng cài đặt hiện tại
  const partyA = useMemo(() => {
    const f = content?.snapshot?.Facility;
    if (f) return { name: f.Name || DEFAULT_FACILITY_NAME, rep: f.RepresentativeName, title: f.RepresentativeTitle, reg: f.BusinessRegistration, address: f.Address || DEFAULT_FACILITY_ADDRESS, hotline: f.Hotline, account: f.DepositAccount ?? null };
    const p = liveFacility;
    return {
      name: p?.facilityName || DEFAULT_FACILITY_NAME, rep: p?.representativeName, title: p?.representativeTitle, reg: p?.businessRegistration,
      address: p?.facilityAddress || DEFAULT_FACILITY_ADDRESS, hotline: p?.hotline,
      account: p?.hasDepositAccount ? { BankName: p.depositBankName, AccountNumber: p.depositAccountNumber!, AccountName: p.depositAccountName! } : null,
    };
  }, [content, liveFacility]);
  const BLANK = '..........................................';
  const accountText = partyA.account
    ? `${partyA.account.AccountNumber} (${partyA.account.AccountName})${partyA.account.BankName ? ' tại ' + partyA.account.BankName : ''}`
    : 'Không nhận chuyển khoản; Bên B đóng cọc trực tiếp tại cơ sở và nhận phiếu thu';
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!open) return;
    let stale = false;
    setContent(null);
    setLoadError(false);
    rentalsApi.getContractContent(liveRental.id)
      .then((r) => { if (!stale) setContent(r); })
      .catch(() => { if (!stale) setLoadError(true); });
    return () => { stale = true; };
  }, [open, liveRental.id, reloadKey]);

  // Hợp đồng đã ký: hiển thị và in đúng bản chụp lúc ký, không lấy dữ liệu đã đổi sau đó
  const snapshot = content?.snapshot;
  const rental = useMemo<Rental>(() => snapshot ? {
    ...liveRental,
    bookingCode: snapshot.BookingCode,
    startDate: snapshot.StartDate,
    endDate: snapshot.EndDate,
    rentalDays: snapshot.RentalDays,
    dailyRateSnapshot: snapshot.DailyRateSnapshot,
    baseRentalFee: snapshot.BaseRentalFee,
    deliveryFee: snapshot.DeliveryFee,
    deliveryAddress: snapshot.DeliveryAddress,
    totalAmount: snapshot.TotalAmount,
    depositAmount: snapshot.DepositAmount,
    customerName: snapshot.Customer.FullName ?? liveRental.customerName,
    customerPhone: snapshot.Customer.PhoneNumber ?? liveRental.customerPhone,
    vehicleName: `${snapshot.Vehicle.Make ?? ''} ${snapshot.Vehicle.Model ?? ''}`.trim(),
    vehiclePlate: snapshot.Vehicle.LicensePlate,
  } : liveRental, [liveRental, snapshot]);

  const isAlreadySigned = !!(
    rental.contract?.signedAt ||
    rental.contract?.customerSignedAt ||
    rental.customerSignedAt ||
    rental.contract?.status === 'Active' ||
    rental.contract?.status === 'Completed' ||
    rental.contract?.status === 'Signed'
  );
  const [signing, setSigning] = useState(false);
  const [signedState, setSignedState] = useState<boolean>(isAlreadySigned);
  const [signedAtTime, setSignedAtTime] = useState<string | null>(
    rental.contract?.signedAt || rental.contract?.customerSignedAt || rental.customerSignedAt || null
  );

  // Auto-filled customer fields with editable capability
  const [citizenId, setCitizenId] = useState<string>('');
  const [drivingLicense, setDrivingLicense] = useState<string>('');
  const [customerAddress, setCustomerAddress] = useState<string>('');
  const [editCustomerInfo, setEditCustomerInfo] = useState<boolean>(false);

  // Safely extract vehicle model and plate cleanly
  const rawVehicleName = rental.vehicleName || (rental.vehicle ? `${rental.vehicle.make} ${rental.vehicle.model}` : 'Xe ô tô du lịch gia đình');
  const plateMatch = rawVehicleName.match(/\(([^)]+)\)/);
  const vehiclePlate = rental.vehiclePlate || (plateMatch ? plateMatch[1].trim() : (rental.vehicle?.licensePlate || 'Chưa rõ biển số'));
  const vehicleModelName = rawVehicleName.replace(/\s*\([^)]+\)/g, '').trim() || (rental.vehicle ? `${rental.vehicle.make} ${rental.vehicle.model}` : 'Xe ô tô du lịch gia đình');

  const customerDisplayName = rental.customerName || content?.customer.fullName || 'Khách hàng';
  const customerFullNameUpper = customerDisplayName.toUpperCase();
  const isStaffOrAdmin = currentUser?.role === 'Staff' || currentUser?.role === 'Admin';

  const customerPhone = rental.customerPhone || content?.customer.phoneNumber || MISSING;
  const idValid = /^(\d{9}|\d{12})$/.test(citizenId.trim());
  const infoComplete = idValid && !!drivingLicense.trim() && !!customerAddress.trim();

  // Giấy tờ của bên B: lấy từ bản chụp lúc ký, hoặc hồ sơ của chính khách thuê (không phải người đang mở)
  useEffect(() => {
    if (!content) return;
    const src = content.snapshot?.Customer;
    const id = src?.CitizenId ?? content.customer.citizenId ?? '';
    const licence = src?.DrivingLicenseNumber ?? content.customer.drivingLicenseNumber ?? '';
    const address = src?.Address ?? content.customer.address ?? '';
    setCitizenId(id);
    setDrivingLicense(licence);
    setCustomerAddress(address);
    setEditCustomerInfo(!content.signedAt && !isStaffOrAdmin && !(id && licence && address));
  }, [content, isStaffOrAdmin]);

  // Sync state when modal opens or rental changes
  useEffect(() => {
    // Nội dung hợp đồng tải từ máy chủ là nguồn đúng; danh sách đơn có thể chưa kèm hợp đồng
    const isContractSigned = !!(
      content?.signedAt ||
      rental.contract?.signedAt ||
      rental.contract?.customerSignedAt ||
      rental.customerSignedAt ||
      rental.contract?.status === 'Active' ||
      rental.contract?.status === 'Completed' ||
      rental.contract?.status === 'Signed'
    );
    if (isContractSigned) {
      setSignedState(true);
      setSignedAtTime(snapshot?.SignedAtUtc || content?.signedAt || rental.contract?.signedAt || rental.contract?.customerSignedAt || rental.customerSignedAt || null);
    } else {
      setSignedState(false);
      setSignedAtTime(null);
    }
  }, [open, rental, snapshot, content]);

  // GPLX: khách ký được khi đã nộp ảnh (chờ duyệt hoặc đã duyệt); nhân viên duyệt trước khi giao xe
  const [licenceStatus, setLicenceStatus] = useState<DrivingLicenseStatus | undefined>(undefined);
  const [hasLicencePhoto, setHasLicencePhoto] = useState(false);
  const [uploadingLicence, setUploadingLicence] = useState(false);
  useEffect(() => {
    setLicenceStatus(content?.customer.drivingLicenseStatus);
    setHasLicencePhoto(!!content?.customer.hasLicensePhoto);
  }, [content]);
  const licenceReady = hasLicencePhoto && (licenceStatus === 'Pending' || licenceStatus === 'Verified');
  const handleLicenceFile = async (file?: File) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { message.error('Ảnh GPLX tối đa 10MB.'); return; }
    setUploadingLicence(true);
    try {
      const res = await authApi.uploadLicensePhoto(file);
      setLicenceStatus(res.drivingLicenseStatus);
      setHasLicencePhoto(res.hasLicensePhoto);
      message.success('Đã tải ảnh GPLX. Bạn ký hợp đồng được ngay, cơ sở duyệt ảnh trước khi giao xe.');
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Không tải được ảnh GPLX.');
    } finally {
      setUploadingLicence(false);
    }
  };

  // Submit electronic text signature (standard document signing)
  const handleSignContract = async () => {
    try {
      setSigning(true);
      const sigData = `SIGNED_TEXT_NORMAL_${customerFullNameUpper}_CCCD_${citizenId.trim()}`;
      const res = await rentalsApi.signContract(rental.id, {
        signatureDataUrl: sigData,
        citizenId: citizenId.trim(),
        drivingLicenseNumber: drivingLicense.trim(),
        address: customerAddress.trim(),
      });

      if (res.success) {
        message.success(`Đã ký điện tử hợp đồng cho ${customerDisplayName}`);
        setSignedState(true);
        setSignedAtTime(new Date().toISOString());
        setReloadKey((k) => k + 1);
        if (onContractSigned) onContractSigned();
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi ký hợp đồng.');
    } finally {
      setSigning(false);
    }
  };

  // Print standardized legal contract (Mẫu 541 Thư Viện Pháp Luật - 8 Điều khoản chặt chẽ)
  const handlePrint = () => {
    const printWindow = window.open('', '_blank', 'width=920,height=1150');
    if (!printWindow) {
      window.print();
      return;
    }

    const isSigned = signedState || !!(
      content?.signedAt ||
      rental.contract?.signedAt ||
      rental.contract?.customerSignedAt ||
      rental.contract?.status === 'Active' ||
      rental.contract?.status === 'Completed' ||
      rental.contract?.status === 'Signed'
    );
    const signedDate = signedAtTime
      ? dayjs(signedAtTime).format('HH:mm [ngày] DD/MM/YYYY')
      : 'không rõ thời điểm';

    const html = `
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <title>Hợp đồng thuê xe tự lái ${rental.bookingCode} - Mẫu 541 Thư Viện Pháp Luật</title>
  <style>
    @page { size: A4; margin: 16mm 14mm; }
    body { font-family: 'Times New Roman', Times, serif; font-size: 12.5pt; line-height: 1.45; color: #111; margin: 0; padding: 15px; }
    .header-national { text-align: center; margin-bottom: 16px; }
    .header-national h2 { margin: 0; font-size: 12.5pt; font-weight: bold; text-transform: ; }
    .header-national h3 { margin: 3px 0; font-size: 12.5pt; font-weight: bold; }
    .national-divider { width: 160px; height: 1.5px; background: #000; margin: 5px auto 14px; }
    .contract-title { font-size: 15pt; font-weight: bold; text-align: center; text-transform: ; margin: 12px 0 3px; }
    .contract-code { text-align: center; font-size: 10.5pt; font-style: italic; margin-bottom: 15px; }
    .legal-basis { font-size: 11pt; font-style: italic; margin: 0 0 3px; line-height: 1.4; }
    .party-title { font-weight: bold; text-transform: ; margin-top: 12px; margin-bottom: 3px; color: #000; font-size: 12pt; }
    .party-info { margin-left: 12px; font-size: 11.5pt; }
    .party-info div { margin-bottom: 2.5px; }
    .article-title { font-weight: bold; text-transform: ; margin-top: 14px; margin-bottom: 5px; font-size: 12pt; border-bottom: 1px solid #222; padding-bottom: 2px; }
    table.contract-table { width: 100%; border-collapse: collapse; margin: 8px 0; font-size: 11.5pt; }
    table.contract-table th, table.contract-table td { border: 1px solid #333; padding: 5px 8px; text-align: left; }
    table.contract-table th { background-color: #f7f7f7; font-weight: bold; }
    .sub-item { margin-left: 14px; margin-bottom: 3px; }
    .signatures-section { display: flex; justify-content: space-between; margin-top: 28px; page-break-inside: avoid; }
    .sig-col { width: 48%; text-align: center; }
    .sig-title { font-weight: bold; font-size: 11.5pt; text-transform: ; }
    .sig-sub { font-style: italic; font-size: 9.5pt; margin-top: 2px; margin-bottom: 6px; }
    .sig-space { min-height: 80px; display: flex; flex-direction: column; align-items: center; justify-content: center; }
    .sig-name { font-weight: bold; font-size: 12pt; text-transform: ; }
    .stamp-box {
      width: 115px; height: 115px; border: 2.5px solid #d9251d; border-radius: 50%; color: #d9251d;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      margin: 4px auto 6px; transform: rotate(-7deg); text-transform: ; font-size: 7.5pt; font-weight: bold;
    }
  </style>
</head>
<body>
  <div class="header-national">
    <h2>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</h2>
    <h3>Độc lập – Tự do – Hạnh phúc</h3>
    <div class="national-divider"></div>
  </div>

  <div class="contract-title">HỢP ĐỒNG CHO THUÊ XE Ô TÔ TỰ LÁI DÀNH CHO CÁ NHÂN</div>
  <div class="contract-code">
    Số: <strong>HĐTX-${rental.bookingCode}</strong> • Mẫu số 541 (Ban hành theo quy định Bộ luật Dân sự 2015)
  </div>

  <p class="legal-basis">- Căn cứ Bộ luật Dân sự số 91/2015/QH13 được Quốc hội nước CHXHCN Việt Nam thông qua ngày 24/11/2015;</p>
  <p class="legal-basis">- Căn cứ Luật Giao thông đường bộ số 23/2008/QH12 và các quy chuẩn kỹ thuật an toàn đường bộ hiện hành;</p>
  <p class="legal-basis">- Căn cứ Luật Giao dịch điện tử số 20/2023/QH15 về giá trị pháp lý của chứng từ và chữ ký điện tử;</p>
  <p class="legal-basis">- Căn cứ Nghị định 100/2019/NĐ-CP và Nghị định 123/2021/NĐ-CP của Chính phủ về xử phạt vi phạm hành chính lĩnh vực giao thông;</p>
  <p class="legal-basis">- Căn cứ nhu cầu đi lại thực tế và sự thỏa thuận tự nguyện, bình đẳng, đúng pháp luật giữa hai bên;</p>

  <p style="margin-top: 12px;">Hôm nay, ngày ${dayjs(rental.createdAt).format('DD')} tháng ${dayjs(rental.createdAt).format('MM')} năm ${dayjs(rental.createdAt).format('YYYY')}, tại Văn phòng Cơ sở Cho thuê Ô tô CarRental Mỹ Hào, chúng tôi gồm có:</p>

  <div class="party-title">BÊN CHO THUÊ (BÊN A): ${esc(partyA.name.toUpperCase())}</div>
  <div class="party-info">
    <div>- Đại diện: <strong>${esc(partyA.rep || BLANK)}</strong> — Chức vụ: ${esc(partyA.title || BLANK)}</div>
    <div>- Giấy chứng nhận đăng ký kinh doanh số: <strong>${esc(partyA.reg || BLANK)}</strong></div>
    <div>- Địa chỉ cơ sở: <strong>${esc(partyA.address)}</strong></div>
    <div>- Phạm vi phục vụ tiêu chuẩn: Bán kính <strong>20 km</strong> (Mỹ Hào, Yên Mỹ, Văn Lâm, Phố Nối...)</div>
    <div>- Điện thoại cơ sở (cả khi cần cứu hộ): <strong>${esc(partyA.hotline || BLANK)}</strong></div>
    <div>- Tài khoản nhận cọc: <strong>${esc(accountText)}</strong></div>
  </div>

  <div class="party-title" style="margin-top: 12px;">BÊN THUÊ XE (BÊN B): ÔNG / BÀ ${esc(customerFullNameUpper)}</div>
  <div class="party-info">
    <div>- Họ và tên: <strong>${esc(customerFullNameUpper)}</strong></div>
    <div>- Số CCCD / CMND: <strong>${esc(citizenId || MISSING)}</strong> (Bên B khai, nhân viên đối chiếu bản gốc khi giao xe)</div>
    <div>- Giấy phép lái xe hạng B1/B2 số: <strong>${esc(drivingLicense || MISSING)}</strong> (Bên B cam kết còn hiệu lực)</div>
    <div>- Địa chỉ thường trú: <strong>${esc(customerAddress || MISSING)}</strong></div>
    <div>- Số điện thoại liên hệ: <strong>${esc(customerPhone)}</strong></div>
    <div>- Địa điểm bàn giao xe: <strong>${esc(rental.deliveryAddress) || 'Tại cơ sở số 68 Đường Nguyễn Văn Linh, TX. Mỹ Hào'}</strong></div>
  </div>

  <p style="margin-top: 10px;"><em>Sau khi bàn bạc và thống nhất, Hai bên cùng thỏa thuận ký kết Hợp đồng với 08 Điều khoản chi tiết như sau:</em></p>

  <div class="article-title">ĐIỀU 1: PHƯƠNG TIỆN CHO THUÊ, MỤC ĐÍCH VÀ THỜI HẠN THUÊ</div>
  <table class="contract-table">
    <tr>
      <th style="width: 28%">Dòng xe / Nhãn hiệu</th>
      <td><strong>${esc(vehicleModelName)}</strong></td>
      <th style="width: 22%">Biển kiểm soát (BKS)</th>
      <td><strong style="color: #0044cc; font-family: monospace; font-size: 13pt;">${esc(vehiclePlate)}</strong></td>
    </tr>
    <tr>
      <th>Quy ước thời gian thuê</th>
      <td colspan="3">Áp dụng nguyên tắc nửa mở <code>[Bắt đầu, Kết thúc)</code>. Lượt thuê nối tiếp kế tiếp không bị trùng giờ phút.</td>
    </tr>
    <tr>
      <th>Thời hạn thuê xe</th>
      <td colspan="3">
        Tổng cộng: <strong>${rental.rentalDays} ngày</strong>. Bắt đầu từ <strong>${dayjs(rental.startDate).format('HH:mm [ngày] DD/MM/YYYY')}</strong> đến <strong>${dayjs(rental.endDate).format('HH:mm [ngày] DD/MM/YYYY')}</strong>.
      </td>
    </tr>
    <tr>
      <th>Thiết bị & Phụ kiện giao kèm</th>
      <td colspan="3">Giấy tờ xe công chứng hợp lệ, Giấy chứng nhận bảo hiểm TNDS, Thẻ ETC (VETC/ePass), Lốp dự phòng, Bộ kích nâng, Gói Car Kit tiêu chuẩn.</td>
    </tr>
  </table>
  <div class="sub-item">• <strong>Mục đích thuê xe:</strong> Bên B thuê xe tự lái phục vụ nhu cầu đi lại cá nhân, công tác hoặc du lịch gia đình hợp pháp.</div>
  <div class="sub-item">• <strong>Cam kết nghiêm cấm:</strong> Bên B cam kết tuyệt đối không sử dụng xe vào mục đích phi pháp (vận chuyển ma túy, vũ khí, hàng cấm, buôn lậu, chở người vượt biên trái phép); tuyệt đối không đem xe đi cầm cố, thế chấp, gán nợ, bán hoặc cho bên thứ ba thuê lại dưới bất kỳ hình thức nào.</div>

  <div class="article-title">ĐIỀU 2: GIÁ THUÊ XE, TIỀN CỌC BẢO ĐẢM VÀ QUY CHUẨN HOÀN TRẢ</div>
  <table class="contract-table">
    <tr>
      <th style="width: 35%">1. Đơn giá thuê ngày</th>
      <td>${rental.dailyRateSnapshot?.toLocaleString('vi-VN')} đ/ngày</td>
    </tr>
    <tr>
      <th>2. Tiền thuê xe thuần (Base Rental)</th>
      <td><strong>${rental.baseRentalFee?.toLocaleString('vi-VN')} đ</strong> (Doanh thu vận hành Bên A)</td>
    </tr>
    <tr>
      <th>3. Tiền đặt cọc bảo đảm (Deposit)</th>
      <td>
        <strong style="color: #b45309">${rental.depositAmount?.toLocaleString('vi-VN')} đ</strong>
        <br><small><em>(Là khoản nợ bảo đảm theo Điều 292 & Điều 328 BLDS 2015. Bên A cam kết hoàn 100% khi nghiệm thu xe nguyên vẹn)</em></small>
      </td>
    </tr>
    <tr>
      <th>4. Tổng số tiền thanh toán đơn thuê</th>
      <td><strong style="color: #00a550; font-size: 13.5pt">${rental.totalAmount?.toLocaleString('vi-VN')} đ</strong></td>
    </tr>
  </table>
  <div class="sub-item">• <strong>Quy chuẩn hoàn tiền cọc:</strong> Ngay sau khi Bên B hoàn trả xe và hai bên ký kết Biên bản nghiệm thu xe nguyên vẹn, Bên A có trách nhiệm hoàn trả 100% tiền đặt cọc cho Bên B (đối trừ tiền phụ phí xăng, rửa xe, vượt km nếu có).</div>

  <div class="article-title">ĐIỀU 3: ĐỊNH MỨC VẬN HÀNH VÀ CÁC PHỤ PHÍ PHÁT SINH</div>
  <div class="sub-item">• <strong>Định mức quãng đường di chuyển:</strong> Giới hạn <strong>350 km/ngày</strong> (lũy kế theo số ngày thuê). Phụ phí vượt định mức: <strong>3.000 đ/km</strong> căn cứ theo đồng hồ Odometer chuẩn của xe.</div>
  <div class="sub-item">• <strong>Phụ phí trả xe quá giờ:</strong> Mức <strong>70.000 đ/giờ</strong> đối với trường hợp trễ dưới 5 giờ (miễn phí 60 phút đầu). Trễ từ 5 giờ trở lên tính tròn thành 01 ngày thuê mới theo giá niêm yết hợp đồng.</div>
  <div class="sub-item">• <strong>Quy định về nhiên liệu:</strong> Xe được bàn giao với mức nhiên liệu vạch nào thì Bên B hoàn trả tương ứng vạch đó. Thiếu hụt thu theo giá thị trường thời điểm trả + 50.000 đ phí hỗ trợ; thừa nhiên liệu cấn trừ công bằng cho Bên B.</div>
  <div class="sub-item">• <strong>Phụ phí vệ sinh xe:</strong> Mức <strong>70.000 đ – 150.000 đ</strong> áp dụng khi xe hoàn trả có nhiều bùn đất sình lầy, cát biển, rác hoặc vấy bẩn khoang lái.</div>
  <div class="sub-item">• <strong>Cấm hút thuốc & Phụ phí khử mùi:</strong> Nghiêm cấm hút thuốc lá, xì gà, vape, chở động vật sống hoặc hải sản, sầu riêng nặng mùi trong khoang xe. Vi phạm chịu phí khử mùi công nghệ Ozone: <strong>500.000 đ – 1.000.000 đ</strong>.</div>

  <div class="article-title">ĐIỀU 4: TRÁCH NHIỆM XỬ LÝ VI PHẠM GIAO THÔNG VÀ PHẠT NGUỘI</div>
  <div class="sub-item">• <strong>Chịu trách nhiệm pháp luật:</strong> Bên B chịu hoàn toàn trách nhiệm hành chính và hình sự trước pháp luật đối với mọi lỗi vi phạm giao thông (vượt đèn đỏ, chạy quá tốc độ, đi sai làn, lấn tuyến, đỗ sai quy định...) phát sinh trong suốt thời gian thuê xe.</div>
  <div class="sub-item">• <strong>Quy trình xử lý phạt nguội:</strong> Khi nhận được thông báo phạt nguội hoặc hình ảnh trích xuất từ camera giám sát của cơ quan Công an liên quan đến khung giờ thuê của Bên B, Bên A sẽ thông báo bằng văn bản/tin nhắn kèm quyết định vi phạm cho Bên B. Bên B có nghĩa vụ nộp phạt trực tiếp hoặc chuyển khoản tiền phạt cho Bên A nộp thay trong vòng <strong>03 ngày làm việc</strong>. Nếu Bên B trốn tránh, Bên A có quyền chuyển toàn bộ hồ sơ cho cơ quan Công an thụ lý.</div>
  <div class="sub-item">• <strong>Trường hợp xe bị tạm giữ:</strong> Nếu xe bị cơ quan chức năng tạm giữ do lỗi của Bên B (vi phạm nồng độ cồn, ma túy, chạy quá tốc độ nguy hiểm...), Bên B vẫn phải trả đủ tiền thuê xe theo đơn giá ngày cho đến khi xe được bàn giao lại cho Bên A, đồng thời chịu toàn bộ tiền phạt, chi phí bến bãi, cứu hộ.</div>

  <div class="article-title">ĐIỀU 5: QUYỀN VÀ NGHĨA VỤ CỦA BÊN CHO THUÊ (BÊN A)</div>
  <div class="sub-item">• Bàn giao xe đúng chủng loại, đúng thời gian và địa điểm đã giao kết; xe vận hành an toàn, đã đăng kiểm và có bảo hiểm bắt buộc TNDS còn hạn.</div>
  <div class="sub-item">• Cung cấp số điện thoại cứu hộ SOS và hỗ trợ kỹ thuật 24/7 khi xe gặp sự cố kỹ thuật dọc đường.</div>
  <div class="sub-item">• <strong>Quyền thu hồi xe khẩn cấp:</strong> Bên A có quyền đơn phương chấm dứt hợp đồng và kích hoạt biện pháp thu hồi phương tiện ngay lập tức mà không phải bồi thường nếu phát hiện Bên B vi phạm nghiêm trọng: có dấu hiệu mang xe đi cầm cố, gán nợ, sử dụng xe phạm tội, điều khiển xe khi say rượu bia/ma túy, hoặc cố tình ngắt định vị GPS của xe.</div>

  <div class="article-title">ĐIỀU 6: NGHĨA VỤ VÀ CAM KẾT BẢO VỆ TÀI SẢN CỦA BÊN THUÊ (BÊN B)</div>
  <div class="sub-item">• Người trực tiếp điều khiển xe phải có Giấy phép lái xe hợp lệ; tuyệt đối không giao xe cho người không đủ điều kiện theo luật định.</div>
  <div class="sub-item">• <strong>Cam kết bảo quản & Phòng chống thủy kích:</strong> Tuyệt đối không điều khiển xe vào các vùng ngập nước sâu, bùn lầy nguy hiểm. Nghiêm cấm nổ máy khởi động lại khi xe bị ngập nước chết máy. Trường hợp vi phạm dẫn đến thủy kích vỡ lốc máy, cong tay biên, Bên B chịu 100% chi phí phục hồi chính hãng và thiệt hại phát sinh.</div>
  <div class="sub-item">• <strong>Quy trình khi xảy ra va chạm, tai nạn:</strong> Bên B phải giữ nguyên hiện trường, gọi điện ngay cho Bên A và cơ quan chức năng / công ty bảo hiểm để lập biên bản giám định. Bên B chịu chi phí sửa chữa khắc phục (hoặc thanh toán mức miễn thường bảo hiểm tối đa 2.000.000 đ/vụ nếu xe có bảo hiểm vật chất) và bồi thường thiệt hại ngày xe nằm xưởng sửa chữa tính bằng 70% đơn giá thuê ngày.</div>

  <div class="article-title">ĐIỀU 7: SỰ KIỆN BẤT KHẢ KHÁNG VÀ CHẤM DỨT HỢP ĐỒNG</div>
  <div class="sub-item">• Sự kiện bất khả kháng (thiên tai, bão lũ bất thường, lệnh phong tỏa khẩn cấp của Nhà nước...) khiến hợp đồng không thể tiếp tục thực hiện thì hai bên được miễn trừ một phần trách nhiệm bồi thường nhưng phải thông báo kịp thời trong vòng 06 giờ để cùng tìm phương án tối ưu.</div>
  <div class="sub-item">• <strong>Huỷ đơn sau khi đặt cọc:</strong> Bên B huỷ trước giờ nhận xe từ 72 giờ được hoàn 100% cọc; từ 24 đến dưới 72 giờ được hoàn 50%; dưới 24 giờ hoặc không đến nhận xe thì không được hoàn cọc. Bên A không giao được xe thì hoàn 100% cọc.</div>
  <div class="sub-item">• Hợp đồng chấm dứt sau khi hai bên hoàn thành xong việc bàn giao nghiệm thu xe, thanh toán đầy đủ các khoản phụ phí và ký biên bản thanh lý hợp đồng.</div>

  <div class="article-title">ĐIỀU 8: GIÁ TRỊ PHÁP LÝ ĐIỆN TỬ VÀ CƠ QUAN GIẢI QUYẾT TRANH CHẤP</div>
  <div class="sub-item">• Hợp đồng này được xác lập bằng phương thức giao dịch điện tử theo Luật Giao dịch điện tử số 20/2023/QH15, có giá trị pháp lý ràng buộc quyền và nghĩa vụ tương đương bản văn bản giấy truyền thống.</div>
  <div class="sub-item">• Mọi tranh chấp nếu không thương lượng được sẽ đưa ra Tòa án nhân dân có thẩm quyền tại Thị xã Mỹ Hào, Tỉnh Hưng Yên để giải quyết theo quy định của pháp luật Việt Nam. Án phí và chi phí hợp lý khác do bên có lỗi chịu.</div>
  <div class="sub-item">• Hợp đồng gồm 08 Điều khoản chi tiết. Hai bên xác nhận đã đọc kỹ, hiểu rõ toàn bộ quyền, nghĩa vụ và trách nhiệm pháp lý trước khi ký tên xác nhận điện tử dưới đây:</div>

  <div class="signatures-section">
    <div class="sig-col">
      <div class="sig-title">ĐẠI DIỆN BÊN A (BÊN CHO THUÊ)</div>
      <div class="sig-sub">(Ký, đóng dấu và ghi rõ họ tên)</div>
      <div style="height: 90px;"></div>
      <div class="sig-name">${esc((partyA.rep || BLANK).toUpperCase())}</div>
      
    </div>

    <div class="sig-col">
      <div class="sig-title">ĐẠI DIỆN BÊN B (BÊN THUÊ XE)</div>
      <div class="sig-sub">(Ký và ghi rõ họ tên)</div>
      <div class="sig-space">
        ${
          isSigned
            ? `<div style="text-align: center;">
                 <div style="font-size: 10pt; color: #0044cc; font-weight: bold; margin-bottom: 3px;">(Đã ký điện tử)</div>
                 <div style="font-size: 14pt; color: #111; font-weight: 600; font-family: 'Times New Roman', serif;">
                   ${esc(customerDisplayName)}
                 </div>
                 <div style="font-size: 9pt; color: #00a550; margin-top: 3px;">
                   ✓ Xác thực: ${signedDate}
                 </div>
               </div>`
            : '<span style="color: #999; font-style: italic;">(Chưa ký tên)</span>'
        }
      </div>
      <div style="font-size: 10pt; color: #555; margin-bottom: 2px;">Họ và tên:</div>
      <div class="sig-name">${esc(customerFullNameUpper)}</div>
      <div style="font-size: 9.5pt; color: #555; margin-top: 3px;">Số CCCD: ${esc(citizenId || MISSING)}</div>
    </div>
  </div>
  ${(content?.appendices ?? []).map((a, i) => `
  <div class="article-title">PHỤ LỤC GIA HẠN SỐ ${i + 1}</div>
  <div class="sub-item">• Lập lúc ${esc(fmtVn(a.createdAt))}, bên thuê yêu cầu qua ${esc(a.channel ?? '')}; người lập: ${esc(a.by ?? '')}.</div>
  <div class="sub-item">• Giờ trả xe đổi từ ${esc(fmtVn(a.oldEndDate))} sang ${esc(fmtVn(a.newEndDate))}. Tiền thuê thêm: ${esc(a.amount.toLocaleString('vi-VN'))} đ, tính theo đơn giá đã thỏa thuận trong hợp đồng.</div>
  <div class="sub-item">• Lý do: ${esc(a.note)}. Các điều khoản khác của hợp đồng giữ nguyên.</div>`).join('')}
  <div style="margin-top: 18px; font-size: 9pt; color: #444; word-break: break-all;">
    ${content?.signatureSha256
      ? `Bản in lấy từ nội dung lưu lúc ký. Mã băm nội dung: ${esc(content.signatureSha256)}`
      : 'Hợp đồng ký trước khi hệ thống lưu nội dung lúc ký: bản in lấy theo dữ liệu hiện tại, không có mã băm để đối chiếu.'}
  </div>
</body>
</html>
    `;

    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
    }, 500);
  };

  const isSigned = signedState || !!(
    content?.signedAt ||
    rental.contract?.signedAt ||
    rental.contract?.customerSignedAt ||
    rental.contract?.status === 'Active' ||
    rental.contract?.status === 'Completed' ||
    rental.contract?.status === 'Signed'
  );

  return (
    <Modal
      open={open}
      onCancel={onClose}
      width={900}
      footer={null}
      title={
        <div className="flex items-center justify-between pr-8 border-b border-stone-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-medium text-stone-900 text-sm">
                Hợp đồng thuê xe cá nhân tự lái — Mẫu số 541 (Bộ Luật Dân Sự 2015)
              </h3>
              <p className="text-xs text-stone-400">
                Mã HĐ: <strong>HĐTX-{rental.bookingCode}</strong> • 08 Điều khoản pháp lý chặt chẽ • Ký điện tử
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isSigned ? (
              <Button
                type="primary"
                icon={<Printer className="w-3.5 h-3.5" />}
                onClick={handlePrint}
                disabled={!content}
                className="bg-brand-600 hover:bg-brand-700 text-xs h-8 font-semibold shadow-xs"
              >
                In Hợp đồng (A4)
              </Button>
            ) : (
              <div className="flex items-center gap-1.5 px-3 py-1 bg-amber-50 border border-amber-200 rounded-lg text-amber-700 text-xs font-semibold">
                <AlertCircle className="w-3.5 h-3.5 text-amber-500" />
                <span>Chờ Bên thuê ký điện tử để in</span>
              </div>
            )}
          </div>
        </div>
      }
    >
      <div className="max-h-[78vh] overflow-y-auto px-1 py-3 space-y-5 text-xs text-stone-800">
        {loadError && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800">
            Không tải được nội dung hợp đồng nên chưa thể ký hoặc in. Đóng cửa sổ và mở lại.
          </div>
        )}
        {content?.intact === false && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 font-medium">
            Nội dung hợp đồng không khớp mã băm lúc ký. Không dùng bản này, báo quản trị viên kiểm tra.
          </div>
        )}
        {content?.signedAt && !content.snapshot && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
            Hợp đồng ký trước khi hệ thống lưu nội dung lúc ký. Thông tin bên dưới lấy theo dữ liệu hiện tại.
          </div>
        )}
        {/* National Header */}
        <div className="text-center space-y-1 border-b border-stone-200 pb-4">
          <div className="font-medium text-xs text-stone-900">
            CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
          </div>
          <div className="font-medium text-xs text-stone-700">Độc lập – Tự do – Hạnh phúc</div>
          <div className="w-24 h-0.5 bg-stone-400 mx-auto mt-1" />
          <h2 className="text-base sm:text-lg font-medium text-stone-900 mt-4">
            HỢP ĐỒNG CHO THUÊ XE Ô TÔ TỰ LÁI DÀNH CHO CÁ NHÂN
          </h2>
          <div className="text-xs text-stone-500 italic">
            Số: <strong>HĐTX-{rental.bookingCode}</strong> • Mẫu số 541 Thư Viện Pháp Luật (Bộ luật Dân sự 2015)
          </div>
        </div>

        {/* Legal bases notice */}
        <div className="bg-stone-50 rounded-lg p-3 border border-stone-200/80 text-xs text-stone-600 space-y-1">
          <p>• <em>Căn cứ Bộ luật Dân sự số 91/2015/QH13 của Quốc hội nước CHXHCN Việt Nam;</em></p>
          <p>• <em>Căn cứ Luật Giao thông đường bộ số 23/2008/QH12 và các quy chuẩn kỹ thuật an toàn;</em></p>
          <p>• <em>Căn cứ Luật Giao dịch điện tử số 20/2023/QH15 về giá trị pháp lý của chữ ký và chứng từ điện tử;</em></p>
          <p>• <em>Căn cứ Nghị định 100/2019/NĐ-CP và Nghị định 123/2021/NĐ-CP của Chính phủ về xử phạt vi phạm giao thông;</em></p>
          <p>• <em>Căn cứ nhu cầu sử dụng thực tế và sự thỏa thuận tự nguyện, bình đẳng giữa hai bên;</em></p>
        </div>

        {/* 2 Parties Info */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Party A */}
          <div className="border border-stone-200 rounded-lg p-4 bg-white shadow-2xs space-y-2">
            <div className="flex items-center justify-between border-b border-stone-100 pb-2">
              <span className="font-medium text-stone-900 text-xs text-brand-600 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5" />
                Bên Cho Thuê (Bên A)
              </span>
              <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-200">
                Ký, đóng dấu trên bản in
              </span>
            </div>
            <div className="text-xs space-y-1 text-stone-600">
              <div><strong>Đơn vị:</strong> {partyA.name}</div>
              <div><strong>Đại diện:</strong> {partyA.rep || 'Cơ sở chưa khai báo'}{partyA.title ? ` — ${partyA.title}` : ''}</div>
              <div><strong>Đăng ký kinh doanh:</strong> {partyA.reg || 'Cơ sở chưa khai báo'}</div>
              <div><strong>Địa chỉ:</strong> {partyA.address}</div>
              {partyA.hotline && <div><strong>Điện thoại:</strong> {partyA.hotline}</div>}
              <div><strong>Tài khoản nhận cọc:</strong> {accountText}</div>
            </div>
          </div>

          {/* Party B (Customer - Auto Filled) */}
          <div className="border border-stone-200 rounded-lg p-4 bg-white shadow-2xs space-y-2">
            <div className="flex items-center justify-between border-b border-stone-100 pb-2">
              <span className="font-medium text-stone-900 text-xs text-stone-700 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5" />
                Bên Thuê Xe (Bên B)
              </span>
              {!isSigned && !isStaffOrAdmin && (
                <button
                  type="button"
                  onClick={() => setEditCustomerInfo(!editCustomerInfo)}
                  className="text-xs text-brand-600 hover:underline font-medium cursor-pointer"
                >
                  {editCustomerInfo ? 'Đóng chỉnh sửa' : 'Bổ sung thông tin'}
                </button>
              )}
            </div>
            {editCustomerInfo && !isSigned ? (
              <div className="space-y-2 pt-1">
                <div>
                  <label className="text-xs font-medium text-stone-600">Số CCCD / CMND:</label>
                  <Input
                    size="small"
                    value={citizenId}
                    onChange={(e) => setCitizenId(e.target.value)}
                    placeholder="Nhập 12 số CCCD"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-stone-600">Số GPLX (B1/B2):</label>
                  <Input
                    size="small"
                    value={drivingLicense}
                    onChange={(e) => setDrivingLicense(e.target.value)}
                    placeholder="Nhập số giấy phép lái xe"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-stone-600">Địa chỉ thường trú:</label>
                  <Input
                    size="small"
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    placeholder="Địa chỉ hộ khẩu / thường trú"
                  />
                </div>
              </div>
            ) : (
              <div className="text-xs space-y-1 text-stone-600">
                <div><strong>Họ và tên:</strong> {customerFullNameUpper}</div>
                <div><strong>Số điện thoại:</strong> {customerPhone}</div>
                <div><strong>Số CCCD:</strong> <span className="font-mono font-medium text-stone-800">{citizenId || MISSING}</span> (đối chiếu bản gốc khi giao xe)</div>
                <div><strong>GPLX Hạng B1/B2:</strong> <span className="font-mono font-medium text-stone-800">{drivingLicense || MISSING}</span></div>
                <div><strong>Thường trú:</strong> {customerAddress || MISSING}</div>
                <div><strong>Điểm nhận xe:</strong> {rental.deliveryAddress || `Tại cơ sở, ${partyA.address}`}</div>
              </div>
            )}
          </div>
        </div>

        {/* ĐIỀU 1: PHƯƠNG TIỆN CHO THUÊ VÀ THỜI HẠN */}
        <div className="space-y-2">
          <h4 className="font-medium text-xs text-stone-900 border-b border-stone-100 pb-1 flex items-center gap-1.5">
            <Car className="w-3.5 h-3.5 text-brand-600" />
            Điều 1: Phương tiện cho thuê, Mục đích và Thời hạn thuê
          </h4>
          <div className="bg-stone-50 border border-stone-200 rounded-lg p-3 text-xs grid grid-cols-2 sm:grid-cols-4 gap-3 items-center">
            <div>
              <span className="text-stone-400 block mb-0.5">Dòng xe:</span>
              <div className="font-medium text-stone-900 text-xs sm:text-sm">{vehicleModelName}</div>
            </div>
            <div>
              <span className="text-stone-400 block mb-0.5">Biển số xe:</span>
              <div className="inline-block px-2.5 py-0.5 rounded font-mono font-medium text-xs sm:text-sm text-stone-700 bg-stone-50 border border-stone-200">
                {vehiclePlate}
              </div>
            </div>
            <div>
              <span className="text-stone-400 block mb-0.5">Quy ước thuê:</span>
              <div className="font-semibold text-stone-800">Nửa mở [Start, End)</div>
            </div>
            <div>
              <span className="text-stone-400 block mb-0.5">Thời gian thuê:</span>
              <div className="font-medium text-brand-700">{rental.rentalDays} ngày</div>
            </div>
            <div className="col-span-2 sm:col-span-4 pt-2 border-t border-stone-200/60 flex flex-wrap justify-between text-stone-600">
              <span>Bắt đầu: <strong>{dayjs(rental.startDate).format('HH:mm DD/MM/YYYY')}</strong></span>
              <span>Kết thúc: <strong>{dayjs(rental.endDate).format('HH:mm DD/MM/YYYY')}</strong></span>
            </div>
          </div>
          <div className="text-xs text-stone-600 bg-white p-2.5 rounded-lg border border-stone-100 space-y-1">
            <p>• <strong>Mục đích:</strong> Bên B thuê xe phục vụ đi lại cá nhân, công tác, du lịch chính đáng.</p>
            <p>• <strong>Điều cấm tuyệt đối:</strong> Tuyệt đối không chở hàng cấm, vũ khí, ma túy, chất cháy nổ; không cầm cố, thế chấp, gán nợ, bán hoặc cho bên thứ ba thuê lại dưới bất kỳ hình thức nào.</p>
          </div>
        </div>

        {/* ĐIỀU 2: GIÁ THUÊ & TIỀN CỌC BẢO ĐẢM */}
        <div className="space-y-2">
          <h4 className="font-medium text-xs text-stone-900 border-b border-stone-100 pb-1 flex items-center gap-1.5">
            <Coins className="w-3.5 h-3.5 text-brand-600" />
            Điều 2: Giá thuê, Tiền cọc bảo đảm (Deposit) và Quy chuẩn hoàn trả
          </h4>
          <div className="border border-stone-200 rounded-lg p-3 space-y-2 text-xs bg-white">
            <div className="flex justify-between items-center">
              <span>Đơn giá ngày:</span>
              <strong>{rental.dailyRateSnapshot?.toLocaleString('vi-VN')} đ/ngày</strong>
            </div>
            <div className="flex justify-between items-center">
              <span>Tiền thuê thuần (Base Rental):</span>
              <strong>{rental.baseRentalFee?.toLocaleString('vi-VN')} đ</strong>
            </div>
            <div className="flex justify-between items-center bg-amber-50/70 p-2.5 rounded-lg border border-amber-200">
              <div>
                <span className="font-medium text-amber-900">Tiền đặt cọc bảo đảm (Deposit):</span>
                <p className="text-xs text-amber-700">Biện pháp bảo đảm theo Đ292 & Đ328 BLDS 2015 — Hoàn 100% khi nghiệm thu xe nguyên vẹn</p>
              </div>
              <strong className="text-amber-800 text-xs font-mono">{rental.depositAmount?.toLocaleString('vi-VN')} đ</strong>
            </div>
            <div className="flex justify-between items-center pt-1 border-t border-stone-100 text-xs">
              <span className="font-medium text-stone-900">Tổng thanh toán đơn thuê:</span>
              <strong className="text-brand-600 text-sm">{rental.totalAmount?.toLocaleString('vi-VN')} đ</strong>
            </div>
          </div>
        </div>

        {/* ĐIỀU 3: ĐỊNH MỨC VẬN HÀNH & PHỤ PHÍ */}
        <div className="space-y-2">
          <h4 className="font-medium text-xs text-stone-900 border-b border-stone-100 pb-1 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
            Điều 3: Định mức vận hành và Biểu phí phụ trội minh bạch
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <div className="p-2.5 rounded-lg border border-stone-200 bg-stone-50/60 space-y-1">
              <span className="font-medium text-stone-900">1. Giới hạn quãng đường & Quá giờ</span>
              <p>• Định mức: <strong>350 km/ngày</strong> (lũy kế). Vượt mức tính: <strong>3.000 đ/km</strong>.</p>
              <p>• Miễn phí 60 phút đầu. Trả trễ &lt; 5 giờ: <strong>70.000 đ/giờ</strong>; trễ &ge; 5 giờ: tính tròn 01 ngày thuê.</p>
            </div>
            <div className="p-2.5 rounded-lg border border-stone-200 bg-stone-50/60 space-y-1">
              <span className="font-medium text-stone-900">2. Nhiên liệu, Vệ sinh & Khử mùi</span>
              <p>• Nhiên liệu: Hoàn trả đúng vạch khi nhận. Thiếu thu theo giá thị trường + 50k phí nạp.</p>
              <p>• Vệ sinh xe bẩn: <strong>70.000 đ – 150.000 đ</strong>.</p>
              <p>• Cấm hút thuốc, cấm chở hải sản/sầu riêng: Phụ phí khử mùi Ozone: <strong>500.000 đ</strong>.</p>
            </div>
          </div>
        </div>

        {/* ĐIỀU 4: TRÁCH NHIỆM VI PHẠM GIAO THÔNG & PHẠT NGUỘI */}
        <div className="space-y-1.5 text-xs text-stone-700 leading-relaxed bg-red-50/50 p-3.5 rounded-lg border border-red-200/80">
          <div className="font-medium text-red-900 text-xs flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-red-600" />
            Điều 4: Trách nhiệm xử lý vi phạm trật tự an toàn giao thông và Phạt nguội
          </div>
          <p>• <strong>Chịu trách nhiệm pháp luật:</strong> Bên B hoàn toàn chịu trách nhiệm hành chính và hình sự trước cơ quan chức năng đối với mọi hành vi vi phạm trật tự an toàn giao thông phát sinh trong suốt thời gian thuê.</p>
          <p>• <strong>Xử lý thông báo phạt nguội:</strong> Khi có thông báo phạt nguội từ Công an/CSGT trong khung giờ thuê của Bên B, Bên A sẽ chuyển tiếp bằng chứng hình ảnh và quyết định xử phạt. Bên B có nghĩa vụ tự nộp phạt hoặc chuyển tiền cho Bên A nộp thay trong vòng <strong>03 ngày làm việc</strong>. Trường hợp trốn tránh, Bên A được chuyển toàn bộ hồ sơ cho cơ quan Công an thụ lý.</p>
          <p>• <strong>Trường hợp xe bị tạm giữ:</strong> Nếu xe bị tạm giữ do lỗi Bên B (nồng độ cồn, ma túy, quá tốc độ...), Bên B vẫn phải trả đủ tiền thuê xe theo đơn giá ngày cho đến khi nhận lại xe, đồng thời chịu toàn bộ tiền phạt, bến bãi, cứu hộ.</p>
        </div>

        {/* ĐIỀU 5 & ĐIỀU 6: QUYỀN HẠN BÊN A & CAM KẾT BẢO VỆ TÀI SẢN BÊN B */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="border border-stone-200 rounded-lg p-3 bg-white space-y-1.5">
            <div className="font-medium text-stone-900 text-xs text-brand-600">
              Điều 5: Quyền & Nghĩa vụ của Bên Cho Thuê (Bên A)
            </div>
            <p>• Bàn giao xe đạt chuẩn an toàn, sạch sẽ, đầy đủ giấy tờ hợp lệ và bảo hiểm TNDS.</p>
            <p>• Hỗ trợ kỹ thuật và cứu hộ SOS 24/7 khi xe gặp sự cố dọc đường.</p>
            <p>• <strong>Quyền thu hồi xe khẩn cấp:</strong> Đơn phương chấm dứt hợp đồng và kích hoạt thu hồi xe ngay lập tức nếu phát hiện Bên B có hành vi vi phạm nghiêm trọng: say xỉn, mang xe đi cầm cố, dùng xe phạm pháp, hoặc ngắt định vị GPS của xe.</p>
          </div>

          <div className="border border-stone-200 rounded-lg p-3 bg-white space-y-1.5">
            <div className="font-medium text-stone-900 text-xs text-stone-700">
              Điều 6: Nghĩa vụ & Cam kết bảo vệ xe của Bên Thuê (Bên B)
            </div>
            <p>• Trực tiếp lái xe phải có GPLX hợp lệ; không giao xe cho người không đủ điều kiện.</p>
            <p>• <strong>Phòng chống thủy kích:</strong> Tuyệt đối không lái xe vào vùng ngập sâu; cấm nổ máy lại khi xe bị ngập nước chết máy. Vi phạm dẫn đến thủy kích, Bên B chịu 100% chi phí đại tu sửa chữa chính hãng.</p>
            <p>• <strong>Va chạm / Tai nạn:</strong> Giữ nguyên hiện trường, báo ngay cho Bên A và cơ quan chức năng / bảo hiểm. Chịu chi phí sửa chữa (hoặc mức miễn thường 2.000.000 đ/vụ nếu có BH vật chất) và tiền lưu xe xưởng sửa chữa tính bằng 70% đơn giá thuê ngày.</p>
          </div>
        </div>

        {/* ĐIỀU 7 & ĐIỀU 8: BẤT KHẢ KHÁNG, GIÁ TRỊ PHÁP LÝ & GIẢI QUYẾT TRANH CHẤP */}
        <div className="p-3 rounded-lg border border-stone-200 bg-stone-50/80 space-y-1.5 text-xs text-stone-600">
          <div className="font-medium text-stone-900 text-xs flex items-center gap-1.5">
            <Scale className="w-3.5 h-3.5 text-stone-700" />
            Điều 7 & Điều 8: Giá trị pháp lý điện tử và Cơ quan giải quyết tranh chấp
          </div>
          <p>• <strong>Bất khả kháng & Chấm dứt:</strong> Sự kiện thiên tai, bão lũ bất thường, lệnh phong tỏa được xem xét miễn trừ một phần trách nhiệm bồi thường nếu thông báo trong vòng 06 giờ. Hợp đồng chấm dứt sau khi hoàn tất bàn giao xe, đối trừ công nợ và hoàn cọc.</p>
          <p>• <strong>Huỷ đơn sau khi đặt cọc:</strong> Từ 72 giờ trước giờ nhận xe hoàn 100% cọc; từ 24 đến dưới 72 giờ hoàn 50%; dưới 24 giờ hoặc không đến nhận xe thì không hoàn cọc. Bên A không giao được xe thì hoàn 100%.</p>
          <p>• <strong>Giá trị pháp lý:</strong> Xác lập bằng giao dịch điện tử theo Luật Giao dịch điện tử số 20/2023/QH15, có giá trị ràng buộc tương đương văn bản giấy truyền thống.</p>
          <p>• <strong>Cơ quan giải quyết tranh chấp:</strong> Tranh chấp không thể tự hòa giải sẽ được đưa ra Tòa án nhân dân có thẩm quyền tại Thị xã Mỹ Hào, Tỉnh Hưng Yên giải quyết. Hai bên đã đọc kỹ, hiểu rõ toàn bộ quyền và nghĩa vụ trước khi ký điện tử.</p>
        </div>

        {(content?.appendices ?? []).length > 0 && (
          <div className="p-3 rounded-lg border border-stone-200 bg-white space-y-2 text-xs text-stone-700">
            <div className="font-medium text-stone-900">Phụ lục gia hạn (lập sau khi ký, bản hợp đồng đã ký giữ nguyên)</div>
            {content!.appendices!.map((a, i) => (
              <p key={i}>
                <strong>Phụ lục {i + 1}</strong>, lập {fmtVn(a.createdAt)} qua {a.channel}: giờ trả {fmtVn(a.oldEndDate)} → {fmtVn(a.newEndDate)}, thêm {a.amount.toLocaleString('vi-VN')} đ. Lý do: {a.note}
              </p>
            ))}
          </div>
        )}

        {/* PHẦN KÝ ĐIỆN TỬ (ELECTRONIC SIGNATURE SECTION) */}
        <div className="border-t-2 border-stone-200 pt-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            {/* Signature Bên A */}
            <div className="text-center p-4 border border-stone-200 rounded-lg bg-white shadow-2xs space-y-2">
              <div className="font-medium text-stone-900 text-xs">ĐẠI DIỆN BÊN A (BÊN CHO THUÊ)</div>
              <div className="text-xs text-stone-400 italic">(Ký, đóng dấu và ghi rõ họ tên)</div>
              
              {/* Bên A ký và đóng dấu thật trên bản in; màn hình không vẽ con dấu hay chữ ký thay */}
              <div className="h-24 my-2 rounded-lg border border-dashed border-stone-300 flex items-center justify-center text-xs text-stone-400">
                Ký và đóng dấu trên bản in
              </div>
              <div className="text-xs text-stone-400 italic mb-0.5">Họ và tên:</div>
              <div className="font-medium text-xs text-stone-900">{(partyA.rep || 'Cơ sở chưa khai báo').toUpperCase()}</div>
            </div>

            {/* Signature Bên B (Khách hàng) */}
            <div className="text-center p-4 border border-stone-200 rounded-lg bg-white shadow-2xs space-y-3">
              <div className="font-medium text-stone-900 text-xs">ĐẠI DIỆN BÊN B (BÊN THUÊ XE)</div>
              <div className="text-xs text-stone-400 italic">(Ký và ghi rõ họ tên)</div>

              {isSigned ? (
                /* Đã ký: Hiển thị chữ ký văn bản chuẩn pháp lý */
                <div className="py-3 px-4 bg-brand-50/70 border border-brand-300 rounded-lg space-y-2">
                  <div className="inline-flex items-center gap-1.5 text-brand-600 font-medium text-xs px-2.5 py-0.5 rounded-full bg-brand-100/70 border border-brand-300">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>ĐÃ KÝ ĐIỆN TỬ HỢP PHÁP</span>
                  </div>

                  {/* Chữ ký ghi tên người đó như văn bản bình thường */}
                  <div className="py-2 border-y border-brand-200/60 bg-white/60 rounded-lg">
                    <div className="text-xs text-stone-400 italic mb-0.5">(Chữ ký điện tử)</div>
                    <div className="text-xl font-medium text-stone-900 font-serif">
                      {customerDisplayName}
                    </div>
                  </div>

                  <div className="text-xs text-stone-600">
                    Thời gian ký: <strong>{dayjs(signedAtTime || new Date()).format('HH:mm [ngày] DD/MM/YYYY')}</strong>
                  </div>
                  <div className="text-[9.5px] text-brand-800 font-mono">
                    {content?.signatureSha256 ? `Mã băm nội dung: ${content.signatureSha256.slice(0, 28)}…` : 'Ký trước khi hệ thống lưu nội dung lúc ký'}
                  </div>
                </div>
              ) : isStaffOrAdmin ? (
                /* Nhân viên / Quản lý đang xem: Không được quyền ký thay khách */
                <div className="py-4 px-3.5 bg-amber-50/90 border border-amber-300 rounded-lg space-y-2 text-center">
                  <div className="inline-flex items-center gap-1.5 text-amber-800 font-medium text-xs">
                    <AlertCircle className="w-4 h-4 text-amber-600" />
                    <span>CHỜ KHÁCH THUÊ XE KÝ ĐIỆN TỬ</span>
                  </div>
                  <p className="text-xs text-amber-800 leading-relaxed">
                    Hợp đồng cần được chính Bên thuê (<strong>{customerDisplayName}</strong>) xác nhận chữ ký điện tử trên ứng dụng của khách hàng.
                  </p>
                  <div className="text-xs text-amber-700 font-semibold bg-amber-100/80 py-1 px-2.5 rounded-md inline-block">
                    Nhân viên cơ sở không được quyền xác nhận ký thay Bên thuê
                  </div>
                  <div className="text-[10.5px] text-stone-500 italic mt-1">
                    (Nút in hợp đồng sẽ tự động xuất hiện ngay khi khách hàng xác nhận ký số)
                  </div>
                </div>
              ) : (
                /* Khách thuê xe (Bên B) đang xem: Được quyền xác nhận ký điện tử */
                <div className="py-4 px-3 bg-stone-50/80 border border-stone-200 rounded-lg space-y-3">
                  <div className="text-xs text-stone-600">
                    Người ký: <strong className="text-stone-900">{customerDisplayName}</strong>
                    <span className="mx-1.5">•</span>
                    CCCD: <strong className="text-stone-900 font-mono">{citizenId || MISSING}</strong>
                  </div>
                  <p className="text-xs text-stone-500 italic">
                    Bằng việc nhấn xác nhận bên dưới, Bên B xác nhận ký điện tử hợp đồng thuê xe theo quy định văn bản & Luật Giao dịch điện tử.
                  </p>
                  {content && (licenceReady ? (
                    <p className={`text-xs ${licenceStatus === 'Verified' ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {licenceStatus === 'Verified' ? 'GPLX đã được cơ sở duyệt.' : 'Ảnh GPLX đang chờ cơ sở duyệt. Bạn vẫn ký được, cơ sở duyệt trước khi giao xe.'}
                    </p>
                  ) : (
                    <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 space-y-2">
                      <p>{licenceStatus === 'Rejected' ? 'Ảnh GPLX bị cơ sở từ chối. Tải lại ảnh mặt trước GPLX rõ nét để ký.' : 'Tải ảnh mặt trước GPLX để ký hợp đồng xe tự lái.'}</p>
                      <label className={`inline-flex items-center gap-1.5 rounded-md bg-white border border-amber-300 px-3 py-1.5 font-medium cursor-pointer hover:bg-amber-100 ${uploadingLicence ? 'opacity-60 pointer-events-none' : ''}`}>
                        {uploadingLicence ? 'Đang tải ảnh lên…' : 'Chọn ảnh GPLX'}
                        <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { handleLicenceFile(e.target.files?.[0]); e.target.value = ''; }} />
                      </label>
                    </div>
                  ))}
                  <Button
                    type="primary"
                    loading={signing}
                    disabled={!infoComplete || !content || !licenceReady}
                    onClick={handleSignContract}
                    className="bg-brand-600 hover:bg-brand-700 font-medium text-xs h-9 px-6 rounded-lg shadow-sm"
                  >
                    ✓ Xác nhận ký điện tử: {customerDisplayName}
                  </Button>
                  {content && !infoComplete && (
                    <p className="text-xs text-red-700">
                      {citizenId.trim() && !idValid ? 'Số CCCD phải gồm 12 chữ số (CMND cũ 9 chữ số).' : 'Bổ sung số CCCD, giấy phép lái xe và địa chỉ ở phần Bên Thuê Xe trước khi ký.'}
                    </p>
                  )}
                </div>
              )}

              <div className="pt-1">
                <div className="text-xs text-stone-400 italic mb-0.5">Họ và tên:</div>
                <div className="font-medium text-sm text-stone-900">
                  {customerFullNameUpper}
                </div>
                <div className="text-xs text-stone-500 mt-0.5">Số CCCD: {citizenId || MISSING}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
};
