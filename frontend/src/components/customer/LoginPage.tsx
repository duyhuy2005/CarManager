import React, { useState } from 'react';
import { authApi } from '../../api';
import type { User } from '../../types';
import { Input, Button, ConfigProvider, Modal } from 'antd';
import { message } from '../../antdStatic';
import {
  User as UserIcon,
  Lock,
  Phone,
  Mail,
  FileText,
  Car,
  ChevronLeft,
  ShieldCheck
} from 'lucide-react';

/** Lối khách hàng hay lối quản trị (Admin và nhân viên) */
type Door = 'customer' | 'staff';
const STAFF_ROLES = ['Admin', 'Staff'];

interface LoginPageProps {
  onLoginSuccess: (user: User, token: string) => void;
  onBackToHome?: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess, onBackToHome }) => {
  // Mở thẳng lối quản trị bằng địa chỉ có #quan-tri
  const [door, setDoor] = useState<Door>(() => (window.location.hash === '#quan-tri' ? 'staff' : 'customer'));
  const [isRegisterMode, setIsRegisterMode] = useState<boolean>(false);
  const isStaffDoor = door === 'staff';
  const accent = isStaffDoor ? 'bg-[#155ce6] hover:bg-[#0f4bc4]' : 'bg-[#00a550] hover:bg-emerald-700';
  const chooseDoor = (next: Door) => {
    setDoor(next);
    setIsRegisterMode(false);
    setPassword('');
  };
  const [loading, setLoading] = useState<boolean>(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSending, setForgotSending] = useState(false);
  const [forgotDone, setForgotDone] = useState<string | null>(null);
  const sendForgot = async () => {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(forgotEmail.trim())) {
      message.error('Nhập email đã khai trong tài khoản.');
      return;
    }
    setForgotSending(true);
    try {
      const res = await authApi.forgotPassword(forgotEmail.trim());
      setForgotDone(res.message);
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Chưa gửi được yêu cầu. Thử lại sau.');
    } finally {
      setForgotSending(false);
    }
  };

  // Login form state
  const [username, setUsername] = useState<string>('');
  const [password, setPassword] = useState<string>('');

  // Register form state (for customer)
  const [regUsername, setRegUsername] = useState<string>('');
  const [regPassword, setRegPassword] = useState<string>('');
  const [regPassword2, setRegPassword2] = useState<string>('');
  const [regFullName, setRegFullName] = useState<string>('');
  const [regPhone, setRegPhone] = useState<string>('');
  const [regEmail, setRegEmail] = useState<string>('');
  const [regAddress, setRegAddress] = useState<string>('');
  const [regCitizenId, setRegCitizenId] = useState<string>('');
  const [regLicense, setRegLicense] = useState<string>('');
  const [regAgree, setRegAgree] = useState(false);

  const handleLogin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!username.trim() || !password.trim()) {
      message.error('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.');
      return;
    }

    try {
      setLoading(true);
      const res = await authApi.login(username.trim(), password);
      if (res.success && res.user) {
        // Mỗi lối chỉ nhận đúng loại tài khoản; sai lối thì không giữ phiên đăng nhập
        const isStaffAccount = STAFF_ROLES.includes(res.user.role);
        if (isStaffAccount !== isStaffDoor) {
          message.error(isStaffAccount
            ? 'Đây là tài khoản quản trị. Chọn "Quản trị và nhân viên" để đăng nhập.'
            : 'Đây là tài khoản khách hàng. Chọn "Khách hàng" để đăng nhập.');
          return;
        }
        localStorage.setItem('carrental_token', res.token);
        message.success(`Đã đăng nhập: ${res.user.fullName}`);
        onLoginSuccess(res.user, res.token);
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!regUsername.trim() || !regPassword.trim() || !regFullName.trim() || !regPhone.trim()) {
      message.error('Vui lòng điền đầy đủ tên đăng nhập, mật khẩu, họ tên và số điện thoại.');
      return;
    }
    // Cùng quy tắc với máy chủ, báo sớm để khách sửa ngay
    if (!/^[A-Za-z0-9_.]{4,50}$/.test(regUsername.trim())) {
      message.error('Tên đăng nhập 4 đến 50 ký tự, chỉ gồm chữ không dấu, số, dấu chấm hoặc gạch dưới.');
      return;
    }
    if (regPassword.length < 8 || !/[A-Za-zÀ-ỹ]/.test(regPassword) || !/[0-9]/.test(regPassword)) {
      message.error('Mật khẩu ít nhất 8 ký tự, có cả chữ và số.');
      return;
    }
    if (regPassword !== regPassword2) {
      message.error('Nhập lại mật khẩu chưa khớp.');
      return;
    }
    if (!/^0[0-9]{9}$/.test(regPhone.trim())) {
      message.error('Số điện thoại gồm 10 chữ số, bắt đầu bằng 0.');
      return;
    }
    if (regCitizenId.trim() && !/^[0-9]{12}$/.test(regCitizenId.trim())) {
      message.error('Số CCCD gồm 12 chữ số.');
      return;
    }
    if (regLicense.trim() && !/^[0-9]{12}$/.test(regLicense.trim())) {
      message.error('Số GPLX gồm 12 chữ số.');
      return;
    }
    if (!regAgree) {
      message.error('Đọc và đồng ý điều khoản sử dụng trước khi tạo tài khoản.');
      return;
    }

    try {
      setLoading(true);
      const res = await authApi.register({
        username: regUsername.trim(),
        password: regPassword,
        fullName: regFullName.trim(),
        phoneNumber: regPhone.trim(),
        email: regEmail.trim() || undefined,
        address: regAddress.trim(),
        citizenId: regCitizenId.trim() || undefined,
        drivingLicenseNumber: regLicense.trim() || undefined,
        acceptTerms: regAgree,
      });

      if (res.success && res.user) {
        localStorage.setItem('carrental_token', res.token);
        message.success(`Đăng ký tài khoản thành công! Chào mừng ${res.user.fullName}`);
        onLoginSuccess(res.user, res.token);
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Đăng ký thất bại. Tên đăng nhập có thể đã tồn tại.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-80px)] bg-slate-50 flex flex-col justify-center items-center py-12 px-4 sm:px-6 lg:px-8">
      {/* Lối quản trị dùng màu xanh dương của khu quản trị */}
      <ConfigProvider theme={isStaffDoor ? { token: { colorPrimary: '#155ce6' } } : undefined}>
      <div className={`w-full ${isRegisterMode && !isStaffDoor ? 'max-w-xl' : 'max-w-md'} transition-all duration-300`}>
        {/* Top Back Link */}
        {onBackToHome && (
          <button
            onClick={onBackToHome}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-[#00a550] transition mb-6 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" /> Quay lại trang chủ xem xe
          </button>
        )}

        {/* Main Card */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8">
          {/* Logo & Header */}
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center gap-2 mb-2">
              {/* Logo: để trống theo yêu cầu để người dùng tự thêm ảnh sau */}
              <span className="font-black text-2xl tracking-tighter text-[#1f2937]">CarRental</span>
            </div>
            <p className="text-xs text-slate-500 font-medium">Cơ sở Cho thuê Xe Ô tô Mỹ Hào</p>
          </div>

          {/* Chọn lối đăng nhập: khách hàng hay quản trị */}
          <div role="radiogroup" aria-label="Loại tài khoản" className="grid grid-cols-2 gap-2 mb-6">
            {([
              ['customer', 'Khách hàng', 'Thuê xe, xem đơn của bạn', UserIcon],
              ['staff', 'Quản trị và nhân viên', 'Tài khoản do cơ sở cấp', ShieldCheck],
            ] as const).map(([key, title, hint, Icon]) => {
              const on = door === key;
              const tone = key === 'staff' ? 'border-[#155ce6] bg-[#eef4ff] text-[#0f3d99]' : 'border-[#00a550] bg-emerald-50 text-emerald-900';
              return (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => chooseDoor(key)}
                  className={`min-h-11 p-3 rounded-xl border-2 text-left transition-colors cursor-pointer ${on ? tone : 'border-slate-200 text-slate-700 hover:border-slate-300'}`}
                >
                  <span className="flex items-center gap-2 text-sm font-bold"><Icon className="w-4 h-4 shrink-0" aria-hidden="true" />{title}</span>
                  <span className="block mt-0.5 text-[11px] font-medium opacity-80">{hint}</span>
                </button>
              );
            })}
          </div>

          {isStaffDoor && (
            <p className="mb-5 px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
              Dành cho Admin và nhân viên cơ sở Mỹ Hào. Chưa có tài khoản thì nhờ Admin tạo trong mục Nhân viên cơ sở.
            </p>
          )}

          {/* Tab Switcher: Đăng nhập / Đăng ký (chỉ ở lối khách hàng) */}
          {!isStaffDoor && <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl mb-6">
            <button
              type="button"
              onClick={() => setIsRegisterMode(false)}
              className={`py-2 text-xs font-bold rounded-lg transition cursor-pointer ${
                !isRegisterMode ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => setIsRegisterMode(true)}
              className={`py-2 text-xs font-bold rounded-lg transition cursor-pointer ${
                isRegisterMode ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Đăng ký tài khoản
            </button>
          </div>}

          {/* Form */}
          {!isRegisterMode || isStaffDoor ? (
            /* Login Form */
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Tên đăng nhập:
                </label>
                <Input
                  size="large"
                  prefix={<UserIcon className="w-4 h-4 text-slate-400" />}
                  placeholder={isStaffDoor ? 'Tên đăng nhập do cơ sở cấp' : 'Nhập tên đăng nhập'}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="rounded-xl"
                  autoFocus
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    Mật khẩu:
                  </label>
                  <button
                    type="button"
                    onClick={() => { setForgotOpen(true); setForgotDone(null); }}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-900 hover:underline cursor-pointer"
                  >
                    Quên mật khẩu?
                  </button>
                </div>
                <Input.Password
                  size="large"
                  prefix={<Lock className="w-4 h-4 text-slate-400" />}
                  placeholder="Nhập mật khẩu..."
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="rounded-xl"
                />
              </div>

              <div className="pt-2">
                <Button
                  type="primary"
                  htmlType="submit"
                  size="large"
                  loading={loading}
                  className={`w-full h-11 rounded-xl font-bold text-sm border-0 ${accent}`}
                >
                  {isStaffDoor ? 'Đăng nhập quản trị' : 'Đăng nhập'}
                </Button>
              </div>

              <Modal
                open={forgotOpen}
                title="Đặt lại mật khẩu"
                onCancel={() => setForgotOpen(false)}
                footer={forgotDone ? [<Button key="close" onClick={() => setForgotOpen(false)}>Đóng</Button>] : [
                  <Button key="cancel" onClick={() => setForgotOpen(false)}>Huỷ</Button>,
                  <Button key="send" type="primary" loading={forgotSending} onClick={sendForgot} className={accent}>Gửi đường dẫn</Button>,
                ]}
              >
                {forgotDone ? (
                  <p className="text-sm text-slate-700 leading-relaxed">{forgotDone}</p>
                ) : (
                  <div className="space-y-3">
                    <p className="text-sm text-slate-600">Nhập email đã khai trong tài khoản. Cơ sở gửi đường dẫn đặt mật khẩu mới, dùng được 30 phút.</p>
                    <label className="block">
                      <span className="block text-xs font-bold text-slate-700 mb-1.5">Email</span>
                      <Input type="email" autoComplete="email" maxLength={100} value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)} onPressEnter={sendForgot} />
                    </label>
                    <p className="text-xs text-slate-500">Tài khoản chưa có email: liên hệ cơ sở để nhân viên đặt lại mật khẩu sau khi đối chiếu giấy tờ.</p>
                  </div>
                )}
              </Modal>

              {!isStaffDoor && <div className="text-center pt-2 text-xs text-slate-500">
                Chưa có tài khoản?{' '}
                <button
                  type="button"
                  onClick={() => setIsRegisterMode(true)}
                  className="font-bold text-[#00a550] hover:underline cursor-pointer"
                >
                  Đăng ký ngay
                </button>
              </div>}
            </form>
          ) : (
            /* Register Form */
            <form onSubmit={handleRegister} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tên đăng nhập:
                  </label>
                  <Input
                    placeholder="vd: tranvanb"
                    value={regUsername}
                    onChange={(e) => setRegUsername(e.target.value)}
                    className="rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Mật khẩu:
                  </label>
                  <Input.Password
                    placeholder="Ít nhất 8 ký tự, có chữ và số"
                    autoComplete="new-password"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    className="rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nhập lại mật khẩu:
                  </label>
                  <Input.Password
                    placeholder="Nhập lại mật khẩu"
                    autoComplete="new-password"
                    value={regPassword2}
                    onChange={(e) => setRegPassword2(e.target.value)}
                    className="rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Họ và tên khách hàng:
                </label>
                <Input
                  prefix={<UserIcon className="w-4 h-4 text-slate-400" />}
                  placeholder="Nguyễn Văn B"
                  value={regFullName}
                  onChange={(e) => setRegFullName(e.target.value)}
                  className="rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Số điện thoại:
                  </label>
                  <Input
                    prefix={<Phone className="w-4 h-4 text-slate-400" />}
                    placeholder="10 chữ số, bắt đầu bằng 0" inputMode="numeric" maxLength={10}
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    className="rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Email liên hệ:
                  </label>
                  <Input
                    prefix={<Mail className="w-4 h-4 text-slate-400" />}
                    placeholder="khachhang@example.com"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    className="rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Số CCCD gắn chip:
                  </label>
                  <Input
                    prefix={<FileText className="w-4 h-4 text-slate-400" />}
                    placeholder="033201009876"
                    value={regCitizenId}
                    onChange={(e) => setRegCitizenId(e.target.value)}
                    className="rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Số Giấy phép lái xe (GPLX):
                  </label>
                  <Input
                    prefix={<Car className="w-4 h-4 text-slate-400" />}
                    placeholder="B2-890123456"
                    value={regLicense}
                    onChange={(e) => setRegLicense(e.target.value)}
                    className="rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Địa chỉ thường trú:
                </label>
                <Input
                  placeholder="Xã/Phường, Thị xã Mỹ Hào, Hưng Yên"
                  value={regAddress}
                  onChange={(e) => setRegAddress(e.target.value)}
                  className="rounded-lg"
                />
              </div>

              <div className="text-xs text-slate-700 space-y-1.5">
                <label className="flex items-start gap-2">
                  <input type="checkbox" className="mt-0.5" checked={regAgree} onChange={(e) => setRegAgree(e.target.checked)} />
                  <span>Tôi đã đọc và đồng ý điều khoản sử dụng, chính sách đặt cọc, huỷ đơn và xử lý dữ liệu cá nhân của cơ sở.</span>
                </label>
                <details className="pl-6">
                  <summary className="cursor-pointer font-semibold text-slate-600">Xem tóm tắt điều khoản</summary>
                  <ul className="list-disc pl-4 mt-1 space-y-1 text-slate-600">
                    <li>Người thuê phải có GPLX hạng B trở lên còn hạn và trực tiếp nhận xe.</li>
                    <li>Đơn được giữ khi nhân viên duyệt và khách đặt cọc; cọc hoàn lại sau khi trả xe và trừ phụ phí, hư hỏng có biên bản.</li>
                    <li>Huỷ trước giờ nhận xe từ 72 giờ được hoàn đủ cọc, 24 đến 72 giờ hoàn một nửa, dưới 24 giờ không hoàn.</li>
                    <li>CCCD, GPLX được mã hoá, chỉ nhân viên xử lý đơn được xem và mọi lần xem đều ghi nhật ký. Bạn có thể tải bản sao dữ liệu hoặc yêu cầu xoá tài khoản trong trang Tài khoản.</li>
                  </ul>
                </details>
              </div>

              <div className="pt-2">
                <Button
                  type="primary"
                  htmlType="submit"
                  size="large"
                  loading={loading}
                  className="w-full h-11 rounded-xl font-bold text-sm bg-[#00a550] hover:bg-emerald-700 border-0"
                >
                  Tạo tài khoản khách hàng
                </Button>
              </div>

              <div className="text-center pt-2 text-xs text-slate-500">
                Đã có tài khoản?{' '}
                <button
                  type="button"
                  onClick={() => setIsRegisterMode(false)}
                  className="font-bold text-[#00a550] hover:underline cursor-pointer"
                >
                  Đăng nhập
                </button>
              </div>
            </form>
          )}

          {/* Bottom Security Note */}
          <div className="mt-6 pt-4 border-t border-slate-100 text-center text-[11px] text-slate-400">
            Hệ thống quản lý và cho thuê ô tô tại Mỹ Hào, Hưng Yên
          </div>
        </div>
      </div>
      </ConfigProvider>
    </div>
  );
};
