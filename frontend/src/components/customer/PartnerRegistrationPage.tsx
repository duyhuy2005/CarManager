import React, { useState } from 'react';
import { Steps, Form, Input, InputNumber, Select, DatePicker, Checkbox, Button, Upload, Tag, Modal, Result, Image } from 'antd';
import { message } from '../../antdStatic';
import {
  Car,
  FileText,
  UserCheck,
  ShieldCheck,
  UploadCloud,
  CheckCircle2,
  Search,
  ChevronRight,
  ArrowLeft,
  AlertCircle,
  Clock,
  MapPin,
  Percent,
  Banknote,
} from 'lucide-react';
import { partnerRegistrationsApi } from '../../api';
import { shrinkImage } from '../../shrinkImage';
import dayjs from 'dayjs';
import { findVehiclePhotos, SLOT_ORDER, type PhotoCredit } from '../../vehiclePhotoSearch';

const { Option } = Select;
const { TextArea } = Input;

interface PartnerRegistrationPageProps {
  onBackToHome: () => void;
}

// Ảnh xem trước ngay dưới nút chọn ảnh; bấm vào để phóng to
const PhotoPreview = ({ url, credit, onRemove }: { url?: string; credit?: PhotoCredit; onRemove: () => void }) => {
  if (!url) return null;
  return (
    <div>
    <div className="mt-2 relative w-full aspect-[4/3] overflow-hidden rounded-lg border border-slate-200 bg-white">
      <Image
        src={url}
        alt="Ảnh xe đã chọn"
        width="100%"
        height="100%"
        rootClassName="!block w-full h-full"
        className="!w-full !h-full object-cover"
        fallback="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='4' height='3'/%3E"
      />
      <button
        type="button"
        onClick={onRemove}
        className="absolute top-1.5 right-1.5 rounded-md bg-white/90 px-2 py-0.5 text-[11px] font-medium text-slate-700 shadow-sm hover:bg-white hover:text-red-600"
        aria-label="Bỏ ảnh này"
      >
        Bỏ ảnh
      </button>
    </div>
    {credit && (
      <a href={credit.pageUrl} target="_blank" rel="noreferrer" title={credit.author + " · " + credit.license} className="mt-1 block truncate text-[10px] text-slate-500 hover:text-slate-700 hover:underline">
        Ảnh minh hoạ: {credit.author} · {credit.license}
      </a>
    )}
    </div>
  );
};

export const PartnerRegistrationPage: React.FC<PartnerRegistrationPageProps> = ({ onBackToHome }) => {
  const [currentStep, setCurrentStep] = useState(0);
  const [form] = Form.useForm();
  const [formData, setFormData] = useState<any>({});
  const [submitting, setSubmitting] = useState(false);
  const [submittedData, setSubmittedData] = useState<{ code: string; createdAt: string } | null>(null);

  // Tra cứu mã hồ sơ
  const [searchCode, setSearchCode] = useState('');
  const [searchPhone, setSearchPhone] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<any>(null);
  const [statusModalOpen, setStatusModalOpen] = useState(false);

  // File Upload Handlers (chuyển sang base64 data URL)
  const [fileUrls, setFileUrls] = useState<{ [key: string]: string }>({});
  const [photoCredits, setPhotoCredits] = useState<{ [key: string]: PhotoCredit }>({});
  const [findingPhotos, setFindingPhotos] = useState(false);

  const handleCustomUpload = (fileKey: string) => async (options: any) => {
    const { file, onSuccess, onError } = options;
    const isPdf = file.type === 'application/pdf' && /DocUrl$|CertificateUrl$/.test(fileKey);
    let blob: Blob;
    try {
      if (isPdf && file.size > 5_000_000) throw new Error('size');
      blob = isPdf ? file : await shrinkImage(file);
    } catch (err: any) {
      message.error(isPdf ? 'Tệp PDF tối đa 5 MB.' : 'Không đọc được ảnh này. Chọn ảnh JPG, PNG hoặc WebP.');
      onError(err);
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      setFileUrls((prev) => ({ ...prev, [fileKey]: dataUrl }));
      setPhotoCredits(({ [fileKey]: _drop, ...rest }) => rest);
      form.setFieldsValue({ [fileKey]: dataUrl });
      onSuccess('ok');
      message.success(`Đã tải tệp lên thành công!`);
    };
    reader.readAsDataURL(blob);
  };

  const clearPhoto = (fileKey: string) => {
    setFileUrls((prev) => {
      const next = { ...prev };
      delete next[fileKey];
      return next;
    });
    setPhotoCredits(({ [fileKey]: _drop, ...rest }) => rest);
    form.setFieldsValue({ [fileKey]: undefined });
  };

  const handleQuickFillCarPhotos = async () => {
    const { make, model, yearOfManufacture, color } = form.getFieldsValue(['make', 'model', 'yearOfManufacture', 'color']);
    if (!make || !model?.trim()) {
      message.warning('Chọn hãng xe và nhập dòng xe trước, để tìm ảnh đúng chiếc xe của bạn.');
      return;
    }
    setFindingPhotos(true);
    try {
      const found = await findVehiclePhotos({ make, model, year: yearOfManufacture, color });
      const slots = SLOT_ORDER.filter((k) => found[k]);
      if (!slots.length) {
        message.warning(`Không tìm thấy ảnh của ${make} ${model}. Kiểm tra lại tên dòng xe hoặc tự chọn ảnh từ máy.`);
        return;
      }
      const urls = Object.fromEntries(slots.map((k) => [k, found[k]!.url]));
      setFileUrls((prev) => ({ ...prev, ...urls }));
      setPhotoCredits((prev) => ({ ...prev, ...Object.fromEntries(slots.map((k) => [k, found[k]!])) }));
      form.setFieldsValue(urls);
      const missing = SLOT_ORDER.length - slots.length;
      if (missing) message.info(`Đã tìm được ${slots.length}/6 ảnh của ${make} ${model}. ${missing} góc còn lại bạn tự chọn ảnh.`);
      else message.success(`Đã tìm 6 ảnh minh hoạ của ${make} ${model}${yearOfManufacture ? ' ' + yearOfManufacture : ''}.`);
    } catch {
      message.error('Không tải được ảnh gợi ý. Kiểm tra kết nối mạng hoặc tự chọn ảnh từ máy.');
    } finally {
      setFindingPhotos(false);
    }
  };

  const handleQuickFillDocs = () => {
    const sampleDocs = {
      registrationDocUrl: 'https://images.unsplash.com/photo-1589829545856-d10d557cf95f?auto=format&fit=crop&w=800&q=80',
      inspectionCertificateUrl: 'https://images.unsplash.com/photo-1450133064473-71024230f91b?auto=format&fit=crop&w=800&q=80',
      proofOfOwnershipDocUrl: 'https://images.unsplash.com/photo-1589829545856-d10d557cf95f?auto=format&fit=crop&w=800&q=80',
      insuranceDocUrl: 'https://images.unsplash.com/photo-1450133064473-71024230f91b?auto=format&fit=crop&w=800&q=80',
    };
    setFileUrls((prev) => ({ ...prev, ...sampleDocs }));
    form.setFieldsValue(sampleDocs);
    message.success('Đã nạp bộ 4 giấy tờ xe mẫu hợp lệ!');
  };

  const handleNext = async () => {
    try {
      if (currentStep === 0) {
        await form.validateFields([
          'fullName',
          'citizenId',
          'phoneNumber',
          'permanentAddress',
        ]);
      } else if (currentStep === 1) {
        await form.validateFields([
          'make',
          'model',
          'licensePlate',
          'yearOfManufacture',
          'seats',
          'transmission',
          'fuelType',
          'currentOdometerKm',
          'expectedRentalPricePerDay',
        ]);
      }
      const currentValues = form.getFieldsValue(true);
      setFormData((prev: any) => ({ ...prev, ...currentValues }));
      setCurrentStep((prev) => prev + 1);
      window.scrollTo({ top: 400, behavior: 'smooth' });
    } catch {
      message.error('Vui lòng điền đầy đủ các trường thông tin bắt buộc trước khi tiếp tục.');
    }
  };

  const handlePrev = () => {
    const currentValues = form.getFieldsValue(true);
    setFormData((prev: any) => ({ ...prev, ...currentValues }));
    setCurrentStep((prev) => prev - 1);
    window.scrollTo({ top: 400, behavior: 'smooth' });
  };

  const handleSubmit = async () => {
    try {
      await form.validateFields(['agreeTerms', 'agreeDataProcessing']);
      const currentValues = form.getFieldsValue(true);
      const allValues = { ...formData, ...currentValues };

      if (!allValues.fullName || !allValues.phoneNumber || !allValues.citizenId) {
        message.error('Vui lòng nhập đầy đủ thông tin chủ xe (Họ tên, SĐT, Số CCCD).');
        setCurrentStep(0);
        return;
      }

      if (!allValues.make || !allValues.model || !allValues.licensePlate) {
        message.error('Vui lòng nhập đầy đủ thông tin xe (Hãng, Dòng xe, Biển số xe).');
        setCurrentStep(1);
        return;
      }

      setSubmitting(true);
      const payload = {
        ...allValues,
        ...fileUrls,
        contactAddress: allValues.contactAddress || allValues.permanentAddress,
        dateOfBirth: allValues.dateOfBirth ? dayjs(allValues.dateOfBirth).toISOString() : null,
        citizenIdIssueDate: allValues.citizenIdIssueDate ? dayjs(allValues.citizenIdIssueDate).toISOString() : null,
      };

      const res = await partnerRegistrationsApi.submit(payload);
      if (res.success) {
        setSubmittedData({
          code: res.registrationCode,
          createdAt: res.createdAt,
        });
        message.success('Gửi hồ sơ đăng ký đối tác thành công!');
        window.scrollTo({ top: 300, behavior: 'smooth' });
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể gửi hồ sơ. Vui lòng kiểm tra lại thông tin.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSearchStatus = async () => {
    if (!searchCode.trim() || !searchPhone.trim()) {
      message.warning('Nhập mã hồ sơ và số điện thoại đã dùng khi đăng ký.');
      return;
    }
    try {
      setSearching(true);
      const res = await partnerRegistrationsApi.checkStatus(searchCode.trim(), searchPhone.trim());
      if (res.success) {
        setSearchResult(res.data);
        setStatusModalOpen(true);
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không tìm thấy hồ sơ khớp mã và số điện thoại đã nhập.');
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="bg-slate-50 min-h-screen pb-16">
      {/* Top Banner / Hero Header */}
      <div className="bg-gradient-to-r from-emerald-800 via-emerald-700 to-teal-800 text-white py-14 px-4 sm:px-6 lg:px-8 shadow-md">
        <div className="max-w-6xl mx-auto space-y-4">
          <button
            onClick={onBackToHome}
            className="inline-flex items-center gap-1.5 text-xs text-emerald-100 hover:text-white bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> Quay lại trang chủ xem xe
          </button>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pt-2">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/30 text-emerald-200 text-xs font-semibold mb-3 border border-emerald-400/30">
                <Percent className="w-3.5 h-3.5" /> Chương trình Đối tác Ký gửi Ô tô Cá nhân tại TX. Mỹ Hào
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
                Đăng ký trở thành Đối tác Cho thuê xe
              </h1>
              <p className="text-emerald-100 text-sm sm:text-base max-w-2xl mt-2 leading-relaxed">
                Biến ô tô nhàn rỗi thành nguồn thu nhập minh bạch. Cơ sở Mỹ Hào đảm nhận toàn bộ việc tìm kiếm khách hàng, giao nhận xe, kiểm tra an toàn và đối soát thanh toán định kỳ.
              </p>
            </div>

            {/* Quick Status Lookup Box */}
            <div className="bg-white/10 backdrop-blur-md p-4 rounded-2xl border border-white/20 max-w-sm w-full space-y-2">
              <div className="text-xs font-bold text-emerald-100 flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5" /> Tra cứu tiến độ hồ sơ đã nộp
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
                <Input
                  placeholder="Nhập mã DKDT..."
                  value={searchCode}
                  onChange={(e) => setSearchCode(e.target.value.toUpperCase())}
                  className="bg-white text-slate-800 text-xs uppercase"
                  onPressEnter={handleSearchStatus}
                  aria-label="Mã hồ sơ"
                />
                <Input
                  placeholder="Số điện thoại đăng ký"
                  value={searchPhone}
                  onChange={(e) => setSearchPhone(e.target.value)}
                  inputMode="tel"
                  className="bg-white text-slate-800 text-xs"
                  onPressEnter={handleSearchStatus}
                  aria-label="Số điện thoại đăng ký"
                />
                <Button
                  type="primary"
                  className="bg-white text-emerald-800 hover:bg-emerald-50 font-bold text-xs"
                  loading={searching}
                  onClick={handleSearchStatus}
                >
                  Tra cứu
                </Button>
              </div>
              <div className="text-[11px] text-emerald-200/80">Nhập mã hồ sơ (ví dụ DKDT2026118899) và số điện thoại đã khai khi đăng ký</div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Container */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 -mt-6">
        {/* Value Proposition Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-2">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#00a550] flex items-center justify-center font-bold">
              <Percent className="w-5 h-5" />
            </div>
            <div className="font-bold text-slate-900 text-sm">Hoa hồng 70% – 85%</div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Chủ xe nhận tỷ lệ chia sẻ cố định trên doanh thu thuê thuần thực tế. Loại trừ tuyệt đối tiền cọc.
            </p>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-2">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="font-bold text-slate-900 text-sm">Quản lý chuyên nghiệp</div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Cơ sở thẩm định kỹ thông tin người thuê, lập hợp đồng điện tử và biên bản bàn giao xe chi tiết.
            </p>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-2">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
              <Clock className="w-5 h-5" />
            </div>
            <div className="font-bold text-slate-900 text-sm">Đối soát ngày 05 hàng tháng</div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Kế toán cơ sở chốt số liệu minh bạch từng cuốc xe và chuyển khoản thanh toán đúng hạn cho chủ xe.
            </p>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-2">
            <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
              <MapPin className="w-5 h-5" />
            </div>
            <div className="font-bold text-slate-900 text-sm">Địa bàn TX. Mỹ Hào</div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Cơ sở đặt tại P. Bần Yên Nhân, tiếp nhận và phục vụ khách hàng uy tín trong bán kính 20km.
            </p>
          </div>
        </div>

        {/* Quy trình hợp tác 4 bước */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs mb-8 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#00a550]">Quy trình hợp tác</div>
              <h2 className="text-lg font-bold text-slate-900">4 Bước đưa xe vào khai thác an toàn</h2>
            </div>
            <span className="text-xs text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
              Cơ sở Quản lý & Cho thuê ô tô Mỹ Hào
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1.5">
              <span className="font-extrabold text-emerald-700 text-sm">01. Gửi hồ sơ</span>
              <div className="font-semibold text-slate-800">Điền biểu mẫu trực tuyến</div>
              <div className="text-slate-500">Cung cấp thông tin xe, ảnh thực tế và giấy tờ phương tiện.</div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1.5">
              <span className="font-extrabold text-emerald-700 text-sm">02. Thẩm định sơ bộ</span>
              <div className="font-semibold text-slate-800">Nhân viên liên hệ xác minh</div>
              <div className="text-slate-500">Kiểm tra tính hợp lệ của giấy tờ và thống nhất lịch hẹn.</div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1.5">
              <span className="font-extrabold text-emerald-700 text-sm">03. Kiểm tra xe thực tế</span>
              <div className="font-semibold text-slate-800">Kiểm định tại cơ sở Mỹ Hào</div>
              <div className="text-slate-500">Đánh giá máy móc, lốp, nội thất, số km ODO thực tế.</div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1.5">
              <span className="font-extrabold text-emerald-700 text-sm">04. Ký HĐ & Khai thác</span>
              <div className="font-semibold text-slate-800">Admin phê duyệt chính thức</div>
              <div className="text-slate-500">Ký hợp đồng hợp tác, kích hoạt xe trên website để nhận khách.</div>
            </div>
          </div>
        </div>

        {/* Biểu mẫu đăng ký (Nếu đã gửi thành công thì hiển thị Result) */}
        {submittedData ? (
          <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-xs">
            <Result
              status="success"
              title={<span className="text-xl font-bold text-slate-900">Nộp hồ sơ đăng ký hợp tác thành công!</span>}
              subTitle={
                <div className="space-y-3 max-w-xl mx-auto text-xs text-slate-600">
                  <p>
                    Hồ sơ của bạn đã được tiếp nhận vào hệ thống quản lý cơ sở Mỹ Hào. Vui lòng lưu lại mã hồ sơ bên dưới để tra cứu tiến độ xử lý.
                  </p>
                  <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-xl text-center space-y-1">
                    <div className="text-[11px] uppercase tracking-wider text-emerald-800 font-bold">Mã hồ sơ của bạn</div>
                    <div className="text-2xl font-black font-mono text-[#00a550] tracking-wider select-all">
                      {submittedData.code}
                    </div>
                    <div className="text-[11px] text-slate-500">Thời gian gửi: {dayjs(submittedData.createdAt).format('HH:mm - DD/MM/YYYY')}</div>
                  </div>
                </div>
              }
              extra={[
                <Button
                  key="check"
                  type="primary"
                  className="bg-[#00a550] hover:bg-emerald-700 font-bold"
                  onClick={() => {
                    setSearchCode(submittedData.code);
                    handleSearchStatus();
                  }}
                >
                  Xem tiến độ hồ sơ
                </Button>,
                <Button key="home" onClick={onBackToHome}>
                  Về trang chủ xem xe
                </Button>,
              ]}
            />
          </div>
        ) : (
          <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-xs space-y-6">
            <div className="border-b border-slate-100 pb-4">
              <div className="text-xs font-bold uppercase tracking-wider text-[#00a550]">Biểu mẫu trực tuyến</div>
              <h2 className="text-xl font-bold text-slate-900">Đăng ký tham gia đội xe đối tác CarRental Mỹ Hào</h2>
              <p className="text-xs text-slate-500 mt-1">
                Vui lòng cung cấp thông tin trung thực để cơ sở tiến hành thẩm định và hỗ trợ sớm nhất.
              </p>
            </div>

            {/* Stepper Header */}
            <Steps
              current={currentStep}
              className="py-2"
              items={[
                { title: 'Chủ xe', content: 'Thông tin cá nhân' },
                { title: 'Phương tiện', content: 'Thông số & Ảnh xe' },
                { title: 'Giấy tờ', content: 'Cà-vẹt & Đăng kiểm' },
                { title: 'Mong muốn', content: 'Xác nhận hợp tác' },
              ]}
            />

            <Form form={form} preserve={true} layout="vertical" initialValues={{ seats: 5, yearOfManufacture: 2023, agreeTerms: false, agreeDataProcessing: false }}>
              {/* BƯỚC 1: THÔNG TIN CHỦ XE */}
              {currentStep === 0 && (
                <div className="space-y-4 pt-4">
                  <div className="font-bold text-slate-900 text-sm flex items-center gap-2 border-b border-slate-100 pb-2">
                    <UserCheck className="w-4 h-4 text-[#00a550]" /> Bước A – Thông tin cá nhân chủ xe
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Form.Item
                      name="fullName"
                      label={<span className="text-xs font-semibold">Họ và tên chủ xe</span>}
                      rules={[{ required: true, message: 'Vui lòng nhập họ và tên' }]}
                    >
                      <Input placeholder="Ví dụ: Nguyễn Văn Hùng" />
                    </Form.Item>

                    <Form.Item
                      name="phoneNumber"
                      label={<span className="text-xs font-semibold">Số điện thoại liên hệ</span>}
                      rules={[
                        { required: true, message: 'Vui lòng nhập số điện thoại' },
                        { pattern: /^0[0-9]{9}$/, message: 'Số điện thoại gồm 10 chữ số, bắt đầu bằng 0' },
                      ]}
                    >
                      <Input placeholder="10 chữ số, bắt đầu bằng 0" inputMode="numeric" maxLength={10} />
                    </Form.Item>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <Form.Item
                      name="citizenId"
                      label={<span className="text-xs font-semibold">Số CCCD / Định danh</span>}
                      rules={[
                        { required: true, message: 'Vui lòng nhập số CCCD' },
                        { pattern: /^[0-9]{12}$/, message: 'CCCD gồm 12 chữ số' },
                      ]}
                    >
                      <Input placeholder="12 chữ số trên thẻ CCCD gắn chip" maxLength={12} />
                    </Form.Item>

                    <Form.Item name="dateOfBirth" label={<span className="text-xs font-semibold">Ngày sinh</span>}>
                      <DatePicker placeholder="Chọn ngày sinh" className="w-full" format="DD/MM/YYYY" />
                    </Form.Item>

                    <Form.Item name="email" label={<span className="text-xs font-semibold">Email nhận thông báo</span>}>
                      <Input placeholder="vidu@example.com" type="email" />
                    </Form.Item>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Form.Item
                      name="permanentAddress"
                      label={<span className="text-xs font-semibold">Địa chỉ thường trú (theo CCCD)</span>}
                      rules={[{ required: true, message: 'Vui lòng nhập địa chỉ thường trú' }]}
                    >
                      <Input placeholder="Ví dụ: Phường Bần Yên Nhân, TX. Mỹ Hào, Hưng Yên" />
                    </Form.Item>

                    <Form.Item
                      name="contactAddress"
                      label={<span className="text-xs font-semibold">Địa chỉ hiện tại / Nơi đỗ xe (Để trống sẽ lấy theo thường trú)</span>}
                    >
                      <Input placeholder="Ví dụ: Số 12 Đường Nguyễn Thiện Thuật, TX. Mỹ Hào" />
                    </Form.Item>
                  </div>

                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                    <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Banknote className="w-4 h-4 text-[#00a550]" /> Thông tin tài khoản nhận tiền đối soát định kỳ
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <Form.Item name="bankAccountNumber" label={<span className="text-xs">Số tài khoản ngân hàng</span>} className="mb-0">
                        <Input placeholder="Số tài khoản" />
                      </Form.Item>
                      <Form.Item name="bankName" label={<span className="text-xs">Tên ngân hàng</span>} className="mb-0">
                        <Input placeholder="Ví dụ: Vietcombank, Techcombank..." />
                      </Form.Item>
                      <Form.Item name="bankBranch" label={<span className="text-xs">Chi nhánh</span>} className="mb-0">
                        <Input placeholder="Ví dụ: Chi nhánh Mỹ Hào" />
                      </Form.Item>
                    </div>
                  </div>
                </div>
              )}

              {/* BƯỚC 2: THÔNG TIN PHƯƠNG TIỆN */}
              {currentStep === 1 && (
                <div className="space-y-4 pt-4">
                  <div className="font-bold text-slate-900 text-sm flex items-center gap-2 border-b border-slate-100 pb-2">
                    <Car className="w-4 h-4 text-[#00a550]" /> Bước B – Thông số phương tiện & Ảnh chụp thực tế
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <Form.Item
                      name="make"
                      label={<span className="text-xs font-semibold">Hãng xe</span>}
                      rules={[{ required: true, message: 'Chọn hãng xe' }]}
                    >
                      <Select placeholder="Chọn hãng">
                        <Option value="Toyota">Toyota</Option>
                        <Option value="Hyundai">Hyundai</Option>
                        <Option value="Kia">Kia</Option>
                        <Option value="Honda">Honda</Option>
                        <Option value="Mazda">Mazda</Option>
                        <Option value="VinFast">VinFast</Option>
                        <Option value="Ford">Ford</Option>
                        <Option value="Mitsubishi">Mitsubishi</Option>
                        <Option value="Khác">Hãng khác</Option>
                      </Select>
                    </Form.Item>

                    <Form.Item
                      name="model"
                      label={<span className="text-xs font-semibold">Dòng xe</span>}
                      rules={[{ required: true, message: 'Nhập dòng xe' }]}
                    >
                      <Input placeholder="Ví dụ: Vios, Accent, CX-5..." />
                    </Form.Item>

                    <Form.Item name="variant" label={<span className="text-xs font-semibold">Phiên bản</span>}>
                      <Input placeholder="Ví dụ: 1.5G, Premium, Luxury" />
                    </Form.Item>

                    <Form.Item
                      name="licensePlate"
                      label={<span className="text-xs font-semibold">Biển số xe</span>}
                      rules={[{ required: true, message: 'Nhập biển số xe' }]}
                    >
                      <Input placeholder="Ví dụ: 89A-123.45" className="uppercase" />
                    </Form.Item>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <Form.Item
                      name="yearOfManufacture"
                      label={<span className="text-xs font-semibold">Năm sản xuất</span>}
                      rules={[{ required: true, message: 'Nhập năm' }]}
                    >
                      <InputNumber min={2018} max={2026} className="w-full" />
                    </Form.Item>

                    <Form.Item name="color" label={<span className="text-xs font-semibold">Màu sắc</span>}>
                      <Input placeholder="Trắng, Đen, Đỏ, Bạc..." />
                    </Form.Item>

                    <Form.Item name="seats" label={<span className="text-xs font-semibold">Số chỗ ngồi</span>}>
                      <Select>
                        <Option value={4}>4 chỗ</Option>
                        <Option value={5}>5 chỗ</Option>
                        <Option value={7}>7 chỗ</Option>
                        <Option value={8}>8 chỗ</Option>
                      </Select>
                    </Form.Item>

                    <Form.Item name="transmission" label={<span className="text-xs font-semibold">Hộp số</span>}>
                      <Select>
                        <Option value="Tự động">Tự động</Option>
                        <Option value="Số sàn">Số sàn</Option>
                      </Select>
                    </Form.Item>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <Form.Item name="fuelType" label={<span className="text-xs font-semibold">Nhiên liệu</span>}>
                      <Select>
                        <Option value="Xăng">Xăng</Option>
                        <Option value="Dầu (Diesel)">Dầu (Diesel)</Option>
                        <Option value="Điện">Điện</Option>
                        <Option value="Hybrid">Hybrid</Option>
                      </Select>
                    </Form.Item>

                    <Form.Item
                      name="currentOdometerKm"
                      label={<span className="text-xs font-semibold">Số km hiện tại (ODO)</span>}
                      rules={[{ required: true, message: 'Nhập số ODO' }]}
                    >
                      <InputNumber min={0} className="w-full" placeholder="Ví dụ: 35000" />
                    </Form.Item>

                    <Form.Item
                      name="expectedRentalPricePerDay"
                      label={<span className="text-xs font-semibold">Giá thuê mong muốn/ngày (VNĐ)</span>}
                      rules={[{ required: true, message: 'Nhập giá mong muốn' }]}
                    >
                      <InputNumber
                        min={500000}
                        step={50000}
                        className="w-full"
                        formatter={(val) => `${val}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                        placeholder="800,000"
                      />
                    </Form.Item>
                  </div>

                  <Form.Item name="vehicleDescription" label={<span className="text-xs font-semibold">Mô tả tình trạng xe</span>}>
                    <TextArea rows={2} placeholder="Ví dụ: Xe gia đình đi giữ gìn, lốp mới thay, bảo dưỡng định kỳ đầy đủ tại hãng, dán sẵn thẻ VETC..." />
                  </Form.Item>

                  {/* Upload 6 góc ảnh xe */}
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <UploadCloud className="w-4 h-4 text-[#00a550]" /> Tải lên ảnh xe thực tế (Đầu, Đuôi, 2 Bên, Nội thất, ODO)
                      </div>
                      {import.meta.env.DEV && (
                      <Button
                        size="small"
                        type="dashed"
                        className="text-xs text-[#00a550] border-emerald-400 font-semibold"
                        onClick={handleQuickFillCarPhotos}
                        loading={findingPhotos}
                      >
                        {findingPhotos ? 'Đang tìm ảnh theo xe…' : 'Nạp ảnh mẫu (chỉ bản thử)'}
                      </Button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                      <div>
                        <div className="text-[11px] font-semibold text-slate-600 mb-1">1. Ảnh đầu xe</div>
                        <Upload accept="image/*" customRequest={handleCustomUpload('frontPhotoUrl')} maxCount={1} showUploadList={{ showPreviewIcon: false }}>
                          <Button size="small" icon={<UploadCloud className="w-3.5 h-3.5" />}>Chọn ảnh</Button>
                        </Upload>
                        <PhotoPreview url={fileUrls.frontPhotoUrl} credit={photoCredits.frontPhotoUrl} onRemove={() => clearPhoto('frontPhotoUrl')} />
                      </div>

                      <div>
                        <div className="text-[11px] font-semibold text-slate-600 mb-1">2. Ảnh đuôi xe</div>
                        <Upload accept="image/*" customRequest={handleCustomUpload('rearPhotoUrl')} maxCount={1} showUploadList={{ showPreviewIcon: false }}>
                          <Button size="small" icon={<UploadCloud className="w-3.5 h-3.5" />}>Chọn ảnh</Button>
                        </Upload>
                        <PhotoPreview url={fileUrls.rearPhotoUrl} credit={photoCredits.rearPhotoUrl} onRemove={() => clearPhoto('rearPhotoUrl')} />
                      </div>

                      <div>
                        <div className="text-[11px] font-semibold text-slate-600 mb-1">3. Thân xe bên trái</div>
                        <Upload accept="image/*" customRequest={handleCustomUpload('leftSidePhotoUrl')} maxCount={1} showUploadList={{ showPreviewIcon: false }}>
                          <Button size="small" icon={<UploadCloud className="w-3.5 h-3.5" />}>Chọn ảnh</Button>
                        </Upload>
                        <PhotoPreview url={fileUrls.leftSidePhotoUrl} credit={photoCredits.leftSidePhotoUrl} onRemove={() => clearPhoto('leftSidePhotoUrl')} />
                      </div>

                      <div>
                        <div className="text-[11px] font-semibold text-slate-600 mb-1">4. Thân xe bên phải</div>
                        <Upload accept="image/*" customRequest={handleCustomUpload('rightSidePhotoUrl')} maxCount={1} showUploadList={{ showPreviewIcon: false }}>
                          <Button size="small" icon={<UploadCloud className="w-3.5 h-3.5" />}>Chọn ảnh</Button>
                        </Upload>
                        <PhotoPreview url={fileUrls.rightSidePhotoUrl} credit={photoCredits.rightSidePhotoUrl} onRemove={() => clearPhoto('rightSidePhotoUrl')} />
                      </div>

                      <div>
                        <div className="text-[11px] font-semibold text-slate-600 mb-1">5. Khoang nội thất</div>
                        <Upload accept="image/*" customRequest={handleCustomUpload('interiorPhotoUrl')} maxCount={1} showUploadList={{ showPreviewIcon: false }}>
                          <Button size="small" icon={<UploadCloud className="w-3.5 h-3.5" />}>Chọn ảnh</Button>
                        </Upload>
                        <PhotoPreview url={fileUrls.interiorPhotoUrl} credit={photoCredits.interiorPhotoUrl} onRemove={() => clearPhoto('interiorPhotoUrl')} />
                      </div>

                      <div>
                        <div className="text-[11px] font-semibold text-slate-600 mb-1">6. Bảng đồng hồ ODO</div>
                        <Upload accept="image/*" customRequest={handleCustomUpload('odometerPhotoUrl')} maxCount={1} showUploadList={{ showPreviewIcon: false }}>
                          <Button size="small" icon={<UploadCloud className="w-3.5 h-3.5" />}>Chọn ảnh</Button>
                        </Upload>
                        <PhotoPreview url={fileUrls.odometerPhotoUrl} credit={photoCredits.odometerPhotoUrl} onRemove={() => clearPhoto('odometerPhotoUrl')} />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* BƯỚC 3: GIẤY TỜ PHƯƠNG TIỆN */}
              {currentStep === 2 && (
                <div className="space-y-4 pt-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[#00a550]" /> Bước C – Giấy tờ pháp lý phương tiện
                    </div>
                    {import.meta.env.DEV && (
                    <Button
                      size="small"
                      type="dashed"
                      className="text-xs text-[#00a550] border-emerald-400 font-semibold"
                      onClick={handleQuickFillDocs}
                    >
                      Nạp giấy tờ mẫu (chỉ bản thử)
                    </Button>
                    )}
                  </div>

                  <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl text-amber-900 text-xs flex gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                    <div>
                      <strong>Quy định bảo mật & An toàn dữ liệu:</strong> Toàn bộ giấy tờ tải lên được lưu trữ độc quyền trong hệ thống bảo mật nội bộ ngoài thư mục web, chỉ phục vụ mục đích xác minh của cơ sở Mỹ Hào và tuyệt đối không chia sẻ cho bên thứ ba.
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                      <div className="font-bold text-xs text-slate-900">1. Giấy đăng ký xe (Cà-vẹt)</div>
                      <p className="text-[11px] text-slate-500">Chụp rõ nét mặt trước và mặt sau của Giấy đăng ký xe bản gốc.</p>
                      <Upload accept="image/*,application/pdf" customRequest={handleCustomUpload('registrationDocUrl')} maxCount={1} showUploadList={{ showPreviewIcon: false }}>
                        <Button icon={<UploadCloud className="w-4 h-4" />}>Tải ảnh Cà-vẹt xe</Button>
                      </Upload>
                      {fileUrls.registrationDocUrl && <span className="text-xs text-emerald-600 font-bold">✓ Đã tải ảnh lên</span>}
                    </div>

                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                      <div className="font-bold text-xs text-slate-900">2. Giấy chứng nhận kiểm định (Sổ đăng kiểm)</div>
                      <p className="text-[11px] text-slate-500">Trang ghi thông số kỹ thuật và hạn đăng kiểm còn hiệu lực.</p>
                      <Upload accept="image/*,application/pdf" customRequest={handleCustomUpload('inspectionCertificateUrl')} maxCount={1} showUploadList={{ showPreviewIcon: false }}>
                        <Button icon={<UploadCloud className="w-4 h-4" />}>Tải ảnh Đăng kiểm</Button>
                      </Upload>
                      {fileUrls.inspectionCertificateUrl && <span className="text-xs text-emerald-600 font-bold">✓ Đã tải ảnh lên</span>}
                    </div>

                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                      <div className="font-bold text-xs text-slate-900">3. Giấy tờ chứng minh quyền khai thác (nếu có)</div>
                      <p className="text-[11px] text-slate-500">Hợp đồng mua bán ủy quyền công chứng nếu người đăng ký không đứng tên trên cà-vẹt.</p>
                      <Upload accept="image/*,application/pdf" customRequest={handleCustomUpload('proofOfOwnershipDocUrl')} maxCount={1} showUploadList={{ showPreviewIcon: false }}>
                        <Button icon={<UploadCloud className="w-4 h-4" />}>Tải giấy tờ ủy quyền</Button>
                      </Upload>
                      {fileUrls.proofOfOwnershipDocUrl && <span className="text-xs text-emerald-600 font-bold">✓ Đã tải ảnh lên</span>}
                    </div>

                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                      <div className="font-bold text-xs text-slate-900">4. Giấy chứng nhận bảo hiểm</div>
                      <p className="text-[11px] text-slate-500">Bảo hiểm trách nhiệm dân sự bắt buộc hoặc bảo hiểm vật chất xe (thân vỏ).</p>
                      <Upload accept="image/*,application/pdf" customRequest={handleCustomUpload('insuranceDocUrl')} maxCount={1} showUploadList={{ showPreviewIcon: false }}>
                        <Button icon={<UploadCloud className="w-4 h-4" />}>Tải ảnh Bảo hiểm</Button>
                      </Upload>
                      {fileUrls.insuranceDocUrl && <span className="text-xs text-emerald-600 font-bold">✓ Đã tải ảnh lên</span>}
                    </div>
                  </div>
                </div>
              )}

              {/* BƯỚC 4: MONG MUỐN HỢP TÁC & CAM KẾT */}
              {currentStep === 3 && (
                <div className="space-y-4 pt-4">
                  <div className="font-bold text-slate-900 text-sm flex items-center gap-2 border-b border-slate-100 pb-2">
                    <ShieldCheck className="w-4 h-4 text-[#00a550]" /> Bước D – Nguyện vọng hợp tác & Cam kết xác thực
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Form.Item name="expectedCooperationDuration" label={<span className="text-xs font-semibold">Thời gian hợp tác dự kiến</span>}>
                      <Select placeholder="Chọn thời hạn">
                        <Option value="6 tháng">6 tháng</Option>
                        <Option value="1 năm">1 năm (Khuyến nghị)</Option>
                        <Option value="2 năm">2 năm</Option>
                        <Option value="Lâu dài">Hợp tác lâu dài</Option>
                      </Select>
                    </Form.Item>

                    <Form.Item name="specialRequests" label={<span className="text-xs font-semibold">Yêu cầu riêng (nếu có)</span>}>
                      <Input placeholder="Ví dụ: Chỉ cho thuê trong tuần, cuối tuần chủ xe tự dùng..." />
                    </Form.Item>
                  </div>

                  <Form.Item name="notes" label={<span className="text-xs font-semibold">Ghi chú bổ sung cho cơ sở Mỹ Hào</span>}>
                    <TextArea rows={2} placeholder="Nêu thêm thời gian thuận tiện để nhân viên liên hệ hoặc mang xe đến cơ sở..." />
                  </Form.Item>

                  <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-[11px] text-slate-700 space-y-1">
                    <div className="font-bold text-slate-900">Thông báo Bảo vệ Dữ liệu Cá nhân & Điều kiện Pháp lý (Luật số 91/2025/QH15 hiệu lực 01/01/2026 & Điều 78 Luật Đường bộ 2024):</div>
                    <div>• <strong>1. Mục đích thu thập:</strong> Xác minh danh tính chủ xe, quyền sở hữu/khai thác hợp pháp phương tiện, giao kết Hợp đồng hợp tác khai thác xe ô tô và chuyển khoản thanh toán đối soát.</div>
                    <div>• <strong>2. Phạm vi sử dụng:</strong> Nội bộ quản trị hợp tác – kế toán tại Cơ sở Mỹ Hào và cung cấp cho cơ quan có thẩm quyền/bảo hiểm khi xử lý sự cố pháp lý theo luật; tuyệt đối không chia sẻ thương mại bên thứ ba.</div>
                    <div>• <strong>3. Thời gian lưu trữ:</strong> Trong suốt thời hạn hợp đồng và tối thiểu 05 – 10 năm sau khi chấm dứt hợp tác phục vụ kế toán, thuế và thời hiệu giải quyết tranh chấp.</div>
                    <div>• <strong>4. Người được quyền truy cập:</strong> Chỉ Admin có thẩm quyền được xem đầy đủ; Nhân viên nghiệp vụ chỉ xem dữ liệu đã che một phần (masked CCCD/SĐT/STK) và không xem được giấy tờ gốc ngoài phạm vi thẩm định được giao.</div>
                    <div>• <strong>5. Biện pháp bảo vệ & Điều 78 Luật Đường bộ 2024:</strong> Lưu trữ tách biệt ngoài thư mục web công khai, khóa băm SHA-256, ghi AuditLog; phương tiện tự lái chỉ đưa vào khai thác khi đủ Đăng kiểm/Bảo hiểm còn hạn và chỉ bàn giao cho khách có GPLX hợp lệ.</div>
                    <div className="pt-1 text-amber-800 italic">
                      * Ghi chú Đồ án: Khung điều khoản hợp tác trên hệ thống phục vụ mô hình nghiệp vụ đồ án; trước khi ký kết thương mại thực tế cần người có chuyên môn pháp lý rà soát chủ thể ký, thuế, bảo hiểm và trách nhiệm tai nạn.
                    </div>
                  </div>

                  <div className="bg-emerald-50/70 p-4 rounded-xl border border-emerald-200 text-xs space-y-2 text-slate-700">
                    <div className="font-bold text-emerald-900">Cam kết pháp lý của Chủ xe (Bên B) & Đồng thuận xử lý dữ liệu:</div>
                    <Form.Item name="agreeTerms" valuePropName="checked" className="mb-1" rules={[{ validator: (_, v) => v ? Promise.resolve() : Promise.reject(new Error('Bắt buộc xác nhận cam đoan')) }]}>
                      <Checkbox>
                        Tôi cam đoan thông tin cá nhân, tài khoản nhận tiền là chính xác; phương tiện thuộc quyền sở hữu/khai thác hợp pháp, <strong>không có tranh chấp, không bị kê biên hoặc hạn chế quyền sử dụng</strong> theo quy định pháp luật.
                      </Checkbox>
                    </Form.Item>
                    <Form.Item name="agreeDataProcessing" valuePropName="checked" className="mb-0" rules={[{ validator: (_, v) => v ? Promise.resolve() : Promise.reject(new Error('Bắt buộc đồng ý xử lý dữ liệu')) }]}>
                      <Checkbox>
                        Tôi đã đọc Thông báo Bảo vệ dữ liệu cá nhân (Luật số 91/2025/QH15) và đồng ý để Cơ sở Cho thuê xe Mỹ Hào liên hệ xác minh, thẩm định kỹ thuật phương tiện.
                      </Checkbox>
                    </Form.Item>
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex justify-between items-center pt-6 border-t border-slate-100">
                {currentStep > 0 ? (
                  <Button onClick={handlePrev} className="font-semibold text-xs">
                    Quay lại
                  </Button>
                ) : (
                  <div />
                )}

                {currentStep < 3 ? (
                  <Button type="primary" onClick={handleNext} className="bg-[#00a550] hover:bg-emerald-700 font-bold text-xs flex items-center gap-1">
                    Tiếp tục <ChevronRight className="w-4 h-4" />
                  </Button>
                ) : (
                  <Button
                    type="primary"
                    loading={submitting}
                    onClick={handleSubmit}
                    className="bg-[#00a550] hover:bg-emerald-700 font-bold text-xs px-6 h-9"
                  >
                    Gửi hồ sơ đăng ký hợp tác
                  </Button>
                )}
              </div>
            </Form>
          </div>
        )}
      </div>

      {/* Modal hiển thị kết quả tra cứu tiến độ */}
      <Modal
        title={
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 text-[#00a550]" />
            <span className="font-bold text-sm">Tiến độ Hồ sơ Đăng ký Đối tác</span>
          </div>
        }
        open={statusModalOpen}
        onCancel={() => setStatusModalOpen(false)}
        footer={[
          <Button key="close" onClick={() => setStatusModalOpen(false)}>
            Đóng
          </Button>,
        ]}
      >
        {searchResult && (
          <div className="space-y-3 py-2 text-xs">
            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Mã hồ sơ:</span>
                <span className="font-mono font-bold text-[#00a550] text-sm">{searchResult.registrationCode}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Chủ xe:</span>
                <span className="font-semibold text-slate-900">{searchResult.fullName}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Phương tiện:</span>
                <span className="font-semibold text-slate-900">{searchResult.carTitle} ({searchResult.licensePlate})</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Trạng thái hiện tại:</span>
                <Tag color={searchResult.status === 'Approved' ? 'green' : searchResult.status === 'Rejected' ? 'red' : 'blue'}>
                  {searchResult.statusText || searchResult.status}
                </Tag>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Ngày gửi hồ sơ:</span>
                <span>{dayjs(searchResult.createdAt).format('HH:mm - DD/MM/YYYY')}</span>
              </div>
            </div>

            {searchResult.assignedStaffName && (
              <div className="p-3 bg-blue-50 border border-blue-100 rounded-xl text-blue-900">
                <strong>Nhân viên phụ trách:</strong> {searchResult.assignedStaffName} (Cơ sở Mỹ Hào)
              </div>
            )}

            {searchResult.supplementNotes && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900">
                <strong>Yêu cầu bổ sung từ cơ sở:</strong> {searchResult.supplementNotes}
              </div>
            )}

            {searchResult.rejectionReason && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-900">
                <strong>Lý do từ chối:</strong> {searchResult.rejectionReason}
              </div>
            )}

            {searchResult.status === 'Approved' && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <div>
                  <strong>Hồ sơ đã được phê duyệt chính thức!</strong> Xe đã được đưa vào danh sách xe cho thuê của cơ sở Mỹ Hào.
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
