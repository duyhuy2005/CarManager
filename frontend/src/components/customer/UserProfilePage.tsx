import React, { useState, useEffect, useRef } from 'react';
import type { User, Vehicle } from '../../types';
import { authApi, vehiclesApi, photoUrl } from '../../api';
import { Modal, Button, Input, Empty } from 'antd';
import { modal } from '../../antdStatic';
import {
  User as UserIcon,
  Car,
  Heart,
  Luggage,
  Share2,
  ShieldCheck,
  Lock,
  Trash2,
  LogOut,
  Pencil,
  Info,
  UploadCloud,
  Link as LinkIcon,
  HelpCircle,
  X,
  Check,
  MailCheck,
  MonitorSmartphone,
  AlertCircle,
  CheckCircle2,
  Landmark,
} from 'lucide-react';
import { RefundAccountCard } from './RefundAccountCard';
import { PrivacyPolicySection } from './profile/PrivacyPolicySection';

interface UserProfilePageProps {
  currentUser: User | null;
  onNavigateTab?: (tab: string) => void;
  onLogout?: () => void;
  onUserUpdated?: (user: User) => void;
  /** Mở trang chi tiết một xe (từ danh sách yêu thích) */
  onOpenVehicle?: (vehicle: Vehicle) => void;
}

export const UserProfilePage: React.FC<UserProfilePageProps> = ({
  currentUser,
  onNavigateTab,
  onLogout,
  onUserUpdated,
  onOpenVehicle,
}) => {
  // Navigation & Sub-tabs
  const [activeMenu, setActiveMenu] = useState<string>('profile');

  // Local User State to allow instant reactive updates
  const [user, setUser] = useState<User | null>(currentUser);
  // Xe yêu thích
  const [favorites, setFavorites] = useState<Vehicle[] | null>(null);
  const loadFavorites = async () => {
    try {
      const [ids, all] = await Promise.all([authApi.getFavorites(), vehiclesApi.getAll()]);
      const byId = new Map(all.data.map((v) => [v.id, v]));
      setFavorites(ids.map((f) => byId.get(f.vehicleId)).filter((v): v is Vehicle => !!v));
    } catch {
      setFavorites([]);
    }
  };
  // Xác minh email
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyNote, setVerifyNote] = useState<string | null>(null);
  // Xoá tài khoản
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Notification Toast
  const [toastMessage, setToastMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToastMessage({ type, text });
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Sync user state with props or API
  useEffect(() => {
    if (currentUser) {
      setUser(currentUser);
    }
    fetchLatestUserData();
  }, [currentUser]);

  const fetchLatestUserData = async () => {
    try {
      const res = await authApi.me();
      if (res.success && res.user) {
        setUser(res.user);
        if (onUserUpdated) onUserUpdated(res.user);
      }
    } catch {
      // Ignore if unauthorized
    }
  };


  // Modals visibility
  const [showEditProfileModal, setShowEditProfileModal] = useState<boolean>(false);
  const [showPhoneModal, setShowPhoneModal] = useState<boolean>(false);
  const [showEmailModal, setShowEmailModal] = useState<boolean>(false);
  const [showSocialModal, setShowSocialModal] = useState<boolean>(false);

  // Form States for Modals
  const [profileForm, setProfileForm] = useState({
    fullName: user?.fullName || '',
    dateOfBirth: user?.dateOfBirth ? user.dateOfBirth.substring(0, 10) : '',
    gender: user?.gender || '',
  });

  const [phoneInput, setPhoneInput] = useState<string>(user?.phoneNumber || '');
  const [emailInput, setEmailInput] = useState<string>(user?.email || '');
  const [facebookInput, setFacebookInput] = useState<string>(user?.facebookUrl || '');
  const [googleInput, setGoogleInput] = useState<string>(user?.googleId || user?.fullName || '');

  // Giấy phép lái xe State
  const [isEditingLicense, setIsEditingLicense] = useState<boolean>(false);
  const [licenseNumber, setLicenseNumber] = useState<string>(user?.drivingLicenseNumber || '');
  const [licenseName, setLicenseName] = useState<string>(user?.drivingLicenseName || user?.fullName || '');
  const [licenseDob, setLicenseDob] = useState<string>(user?.drivingLicenseDob ? user.drivingLicenseDob.substring(0, 10) : '');
  const [licenseClass, setLicenseClass] = useState<string>(user?.drivingLicenseClass || '');
  const [licenseExpiry, setLicenseExpiry] = useState<string>(user?.drivingLicenseExpiry ? user.drivingLicenseExpiry.substring(0, 10) : '');

  // Đổi mật khẩu
  const [pwForm, setPwForm] = useState({ current: '', next: '', confirm: '' });
  const [pwSaving, setPwSaving] = useState(false);
  // Ảnh GPLX xem trước: tải từ máy chủ (có đăng nhập) thành đường dẫn tạm trong trình duyệt
  const [licenseImagePreview, setLicenseImagePreview] = useState<string | null>(null);
  const [uploadingLicense, setUploadingLicense] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);


  // Keep modal states in sync on initial mount or when user id changes
  useEffect(() => {
    if (user) {
      if (!profileForm.fullName) {
        setProfileForm({
          fullName: user.fullName || '',
          dateOfBirth: user.dateOfBirth ? user.dateOfBirth.substring(0, 10) : '1998-05-15',
          gender: user.gender || '',
        });
      }
      if (!phoneInput) setPhoneInput(user.phoneNumber || '');
      if (!emailInput) setEmailInput(user.email || '');
      if (!facebookInput) setFacebookInput(user.facebookUrl || '');
      if (!googleInput) setGoogleInput(user.googleId || user.fullName || '');
      if (!licenseNumber) setLicenseNumber(user.drivingLicenseNumber || '');
      if (!licenseName) setLicenseName(user.drivingLicenseName || user.fullName || '');
    }
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id || !user.drivingLicenseFrontImageUrl || user.drivingLicenseFrontImageUrl.startsWith('blob:')) return;
    let url: string | null = null;
    let cancelled = false;
    authApi.getLicensePhoto(user.id)
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setLicenseImagePreview(url);
      })
      .catch(() => { /* chưa có ảnh hoặc ảnh cũ không còn */ });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [user?.id, user?.drivingLicenseFrontImageUrl]);

  // Handle Profile Update
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authApi.updateProfile({
        fullName: profileForm.fullName,
        dateOfBirth: profileForm.dateOfBirth ? new Date(profileForm.dateOfBirth).toISOString() : undefined,
        gender: profileForm.gender,
      });
      if (res.success) {
        const updated = {
          ...user!,
          fullName: profileForm.fullName,
          dateOfBirth: profileForm.dateOfBirth ? new Date(profileForm.dateOfBirth).toISOString() : undefined,
          gender: profileForm.gender,
        };
        setUser(updated);
        if (onUserUpdated) onUserUpdated(updated);
        setShowEditProfileModal(false);
        showToast('Cập nhật thông tin tài khoản thành công!');
      }
    } catch {
      showToast('Không thể cập nhật thông tin tài khoản.', 'error');
    }
  };

  // Handle Phone Update
  const handleSavePhone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneInput.trim()) {
      showToast('Vui lòng nhập số điện thoại.', 'error');
      return;
    }
    try {
      const res = await authApi.updatePhone(phoneInput.trim());
      if (res.success) {
        const updated = {
          ...user!,
          phoneNumber: res.phoneNumber ?? phoneInput.trim(),
          isPhoneVerified: res.isPhoneVerified,
        };
        setUser(updated);
        if (onUserUpdated) onUserUpdated(updated);
        setShowPhoneModal(false);
        showToast(res.message || 'Đã cập nhật số điện thoại');
      }
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Lỗi khi cập nhật số điện thoại.', 'error');
    }
  };

  // Handle Email Update
  const handleSaveEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailInput.trim()) {
      showToast('Vui lòng nhập email.', 'error');
      return;
    }
    try {
      const res = await authApi.updateEmail(emailInput.trim());
      if (res.success) {
        const updated = {
          ...user!,
          email: res.email ?? emailInput.trim(),
          isEmailVerified: res.isEmailVerified,
        };
        setUser(updated);
        if (onUserUpdated) onUserUpdated(updated);
        setShowEmailModal(false);
        showToast(res.message);
      }
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Lỗi khi cập nhật email.', 'error');
    }
  };

  // Handle Social Update
  const handleSaveSocial = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authApi.updateSocial({
        facebookUrl: facebookInput.trim(),
        googleId: googleInput.trim(),
      });
      if (res.success) {
        const updated = {
          ...user!,
          facebookUrl: facebookInput.trim(),
          googleId: googleInput.trim(),
        };
        setUser(updated);
        if (onUserUpdated) onUserUpdated(updated);
        setShowSocialModal(false);
        showToast('Cập nhật liên kết thành công!');
      }
    } catch {
      showToast('Lỗi khi cập nhật liên kết mạng xã hội.', 'error');
    }
  };

  // Handle Save GPLX
  const handleSaveLicense = async () => {
    try {
      const res = await authApi.updateLicense({
        drivingLicenseNumber: licenseNumber,
        drivingLicenseName: licenseName,
        drivingLicenseDob: licenseDob || undefined,
        drivingLicenseClass: licenseClass || undefined,
        drivingLicenseExpiry: licenseExpiry || undefined,
      });
      if (res.success) {
        const updated = {
          ...user!,
          drivingLicenseNumber: res.drivingLicenseNumber ?? licenseNumber,
          drivingLicenseName: res.drivingLicenseName ?? licenseName,
          drivingLicenseDob: res.drivingLicenseDob ?? user?.drivingLicenseDob,
          drivingLicenseClass: res.drivingLicenseClass ?? user?.drivingLicenseClass,
          drivingLicenseExpiry: res.drivingLicenseExpiry ?? user?.drivingLicenseExpiry,
          drivingLicenseStatus: res.drivingLicenseStatus ?? user?.drivingLicenseStatus,
        };
        setUser(updated);
        if (onUserUpdated) onUserUpdated(updated);
        setIsEditingLicense(false);
        showToast(res.message);
      }
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Lỗi khi lưu thông tin GPLX.', 'error');
    }
  };

  // Handle GPLX File Upload
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('Vui lòng chọn file hình ảnh (JPG, PNG).', 'error');
      return;
    }

    e.target.value = '';
    if (file.size > 10 * 1024 * 1024) {
      showToast('Ảnh GPLX tối đa 10MB.', 'error');
      return;
    }
    const previous = licenseImagePreview;
    const localUrl = URL.createObjectURL(file);
    setLicenseImagePreview(localUrl);
    setUploadingLicense(true);
    try {
      const res = await authApi.uploadLicensePhoto(file);
      if (res.success) {
        setUser((prev) => prev ? { ...prev, drivingLicenseFrontImageUrl: localUrl, drivingLicenseStatus: res.drivingLicenseStatus } : null);
        showToast(res.message);
      }
    } catch (err: any) {
      URL.revokeObjectURL(localUrl);
      setLicenseImagePreview(previous);
      showToast(err?.response?.data?.message || 'Không tải được ảnh GPLX.', 'error');
    } finally {
      setUploadingLicense(false);
    }
  };


  // Compute initials and displays
  const displayName = user?.fullName || 'Khách hàng';
  const initialLetter = displayName.trim().split(' ').pop()?.charAt(0).toUpperCase() || 'K';
  const displayEmail = user?.email || '';
  const displayPhone = user?.phoneNumber || '';
  const displayDob = user?.dateOfBirth
    ? new Date(user.dateOfBirth).toLocaleDateString('vi-VN')
    : '--/--/----';
  const displayGender = user?.gender || 'Chưa khai';
  const displayTrips = user?.completedTripsCount || 0;
  const isPhoneVerified = user?.isPhoneVerified ?? false;
  const isEmailVerified = user?.isEmailVerified ?? false;
  const displayGplxStatus = user?.drivingLicenseStatus ?? 'None';

  return (
    <div className="bg-[#f9fafb] min-h-screen py-10">
      {/* Toast Notification Banner */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 transition-all transform animate-bounce">
          <div
            className={`px-4 py-3 rounded-xl shadow-lg border flex items-center gap-3 text-sm font-semibold ${
              toastMessage.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                : toastMessage.type === 'error'
                ? 'bg-rose-50 text-rose-800 border-rose-300'
                : 'bg-blue-50 text-blue-800 border-blue-300'
            }`}
          >
            {toastMessage.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            )}
            <span>{toastMessage.text}</span>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="text-slate-400 hover:text-slate-700 ml-2"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row gap-8 items-start">
          {/* =========================================================================
              LEFT SIDEBAR: HEADER "Xin chào bạn!" & 12 MENU ITEMS
              (Giữ nguyên các button ở menu như yêu cầu để sau thêm các trang sau)
              ========================================================================= */}
          <aside className="w-full lg:w-72 shrink-0">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mb-6 tracking-tight">
              Tài khoản
            </h1>

            <nav className="space-y-1 text-sm font-medium" aria-label="Tài khoản">
              {([
                ['profile', 'Tài khoản của tôi', UserIcon],
                ['become-owner', 'Trở thành chủ xe', Car],
                ['favorites', 'Xe yêu thích', Heart],
                ['my-rentals', 'Chuyến của tôi', Luggage],
                ['refund-account', 'Tài khoản hoàn cọc', Landmark],
                ['privacy-policy', 'Chính sách bảo vệ dữ liệu', ShieldCheck],
                ['change-password', 'Mật khẩu và đăng nhập', Lock],
                ['delete-account', 'Xoá tài khoản', Trash2],
              ] as const).map(([key, label, Icon]) => (
                <button
                  key={key}
                  type="button"
                  aria-current={activeMenu === key ? 'page' : undefined}
                  onClick={() => {
                    if (key === 'become-owner') { onNavigateTab?.('partner-registration'); return; }
                    if (key === 'my-rentals' && onNavigateTab) { onNavigateTab('my-rentals'); return; }
                    setActiveMenu(key);
                    if (key === 'favorites') loadFavorites();
                    if (key === 'change-password') setPwForm({ current: '', next: '', confirm: '' });
                    if (key === 'delete-account') { setDeletePassword(''); setDeleteReason(''); }
                  }}
                  className={`w-full flex items-center gap-3.5 px-3 py-2.5 rounded-lg transition text-left cursor-pointer ${
                    activeMenu === key
                      ? 'border-l-4 border-[#00a550] bg-white text-slate-900 font-bold shadow-2xs'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4 text-slate-700 shrink-0" />
                  <span>{label}</span>
                </button>
              ))}
              <div className="pt-2 border-t border-slate-200 mt-2">
                <button
                  type="button"
                  onClick={onLogout}
                  className="w-full flex items-center gap-3.5 px-3 py-2.5 rounded-lg transition text-left cursor-pointer text-rose-600 hover:bg-rose-50 font-medium"
                >
                  <LogOut className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>Đăng xuất</span>
                </button>
              </div>
            </nav>
          </aside>

          {/* =========================================================================
              RIGHT MAIN CONTENT: 4 SECTIONS IN STRICT ORDER FROM USER'S 4 IMAGES
              ========================================================================= */}
          <main className="flex-1 w-full space-y-6">
            {activeMenu === 'change-password' && (
              <form
                className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-7 shadow-xs space-y-4"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (pwForm.next.length < 8 || !/[A-Za-zÀ-ỹ]/.test(pwForm.next) || !/[0-9]/.test(pwForm.next)) {
                    showToast('Mật khẩu mới ít nhất 8 ký tự, có cả chữ và số.', 'error');
                    return;
                  }
                  if (pwForm.next !== pwForm.confirm) {
                    showToast('Nhập lại mật khẩu mới chưa khớp.', 'error');
                    return;
                  }
                  setPwSaving(true);
                  try {
                    const res = await authApi.changePassword(pwForm.current, pwForm.next);
                    localStorage.setItem('carrental_token', res.token);
                    setPwForm({ current: '', next: '', confirm: '' });
                    showToast(res.message);
                  } catch (err: any) {
                    showToast(err?.response?.data?.message || 'Chưa đổi được mật khẩu.', 'error');
                  } finally {
                    setPwSaving(false);
                  }
                }}
              >
                <h2 className="text-lg sm:text-xl font-bold text-slate-900">Đổi mật khẩu</h2>
                <p className="text-xs text-slate-500">Mật khẩu mới ít nhất 8 ký tự, có cả chữ và số. Sau khi đổi, các thiết bị khác phải đăng nhập lại.</p>
                {([
                  ['current', 'Mật khẩu hiện tại', 'current-password'],
                  ['next', 'Mật khẩu mới', 'new-password'],
                  ['confirm', 'Nhập lại mật khẩu mới', 'new-password'],
                ] as const).map(([key, label, auto]) => (
                  <label key={key} className="block max-w-sm">
                    <span className="block text-xs font-semibold text-slate-700 mb-1">{label}</span>
                    <input
                      type="password"
                      required
                      autoComplete={auto}
                      maxLength={100}
                      value={pwForm[key]}
                      onChange={(e) => setPwForm({ ...pwForm, [key]: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 focus:outline-none focus:border-[#00a550]"
                    />
                  </label>
                ))}
                <button
                  type="submit"
                  disabled={pwSaving}
                  className="px-5 py-2.5 rounded-xl bg-[#00a550] text-white text-xs font-bold hover:bg-[#008f45] disabled:opacity-60 cursor-pointer"
                >
                  {pwSaving ? 'Đang lưu' : 'Đổi mật khẩu'}
                </button>
              </form>
            )}
            {activeMenu === 'profile' && (<>
            {/* ---------------------------------------------------------------------
                SECTION 1: THÔNG TIN TÀI KHOẢN (IMAGE 1)
                --------------------------------------------------------------------- */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-7 shadow-xs">
              {/* Header */}
              <div className="flex items-center justify-between pb-5 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                    Thông tin tài khoản
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowEditProfileModal(true)}
                    className="w-7 h-7 rounded-full bg-slate-50 hover:bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 transition cursor-pointer"
                    title="Chỉnh sửa thông tin"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-200 bg-white text-xs font-bold text-[#00a550]">
                  <Luggage className="w-4 h-4 text-[#00a550]" />
                  <span>{displayTrips} chuyến</span>
                </div>
              </div>

              {/* Body */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-6 items-center">
                {/* Left: Avatar & Star Points */}
                <div className="md:col-span-4 flex flex-col items-center justify-center text-center pb-4 md:pb-0 md:border-r md:border-slate-100">
                  <div className="w-24 h-24 rounded-full bg-[#8c6b5e] text-white flex items-center justify-center font-bold text-4xl shadow-sm">
                    {initialLetter}
                  </div>
                  <h3 className="font-bold text-slate-900 text-base mt-3">
                    {displayName}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Tham gia: {user?.createdAt ? new Date(user.createdAt).toLocaleDateString('vi-VN') : '—'}
                  </p>
                </div>

                {/* Right: Personal Details (5 Rows) */}
                <div className="md:col-span-8 space-y-3.5 text-xs">
                  {/* Row 1: Ngày sinh & Giới tính */}
                  <div className="bg-slate-50/70 p-3 rounded-xl border border-slate-100 flex items-center justify-between">
                    <div>
                      <span className="text-slate-400 block mb-0.5">Ngày sinh</span>
                      <strong className="text-slate-800">{displayDob}</strong>
                    </div>
                    <div className="text-right">
                      <span className="text-slate-400 block mb-0.5">Giới tính</span>
                      <strong className="text-slate-800">{displayGender}</strong>
                    </div>
                  </div>

                  {/* Row 2: Số điện thoại */}
                  <div className="flex items-center justify-between py-2 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-600 font-medium">Số điện thoại</span>
                      {isPhoneVerified ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-[#00a550] border border-emerald-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#00a550]"></span> Đã xác thực
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span> Chưa xác thực
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPhoneModal(true)}
                      className="text-slate-700 hover:text-slate-900 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <span>{displayPhone ? displayPhone : 'Thêm số điện thoại'}</span>
                      <Pencil className="w-3.5 h-3.5 text-slate-400" />
                    </button>
                  </div>

                  {/* Row 3: Email */}
                  <div className="flex items-center justify-between py-2 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-600 font-medium">Email</span>
                      {isEmailVerified ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-[#00a550] border border-emerald-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#00a550]"></span> Đã xác thực
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span> Chưa xác thực
                        </span>
                      )}
                      {displayEmail && !isEmailVerified && (
                        <button type="button" onClick={() => { setVerifyOpen(true); setVerifyCode(''); setVerifyNote(null); }}
                          className="text-[11px] font-bold text-[#00a550] hover:underline cursor-pointer">
                          Xác minh
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowEmailModal(true)}
                      className="text-slate-700 hover:text-slate-900 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <span>{displayEmail || 'Thêm email'}</span>
                      <Pencil className="w-3.5 h-3.5 text-slate-400" />
                    </button>
                  </div>

                  {/* Row 4: Facebook */}
                  <div className="flex items-center justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-600 font-medium">Facebook</span>
                    <button
                      type="button"
                      onClick={() => setShowSocialModal(true)}
                      className="text-slate-700 hover:text-slate-900 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <span>{user?.facebookUrl ? user.facebookUrl : 'Thêm liên kết'}</span>
                      <LinkIcon className="w-3.5 h-3.5 text-slate-400" />
                    </button>
                  </div>

                  {/* Row 5: Google */}
                  <div className="flex items-center justify-between py-2">
                    <span className="text-slate-600 font-medium">Google</span>
                    <button
                      type="button"
                      onClick={() => setShowSocialModal(true)}
                      className="text-slate-700 hover:text-slate-900 font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>{user?.googleId || 'Thêm liên kết'}</span>
                      <Share2 className="w-3.5 h-3.5 text-slate-400" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* ---------------------------------------------------------------------
                SECTION 2: GIẤY PHÉP LÁI XE (IMAGE 1 & IMAGE 2)
                --------------------------------------------------------------------- */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-7 shadow-xs">
              {/* Header */}
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                    Giấy phép lái xe
                  </h2>
                  {displayGplxStatus === 'Verified' ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-[#00a550] border border-emerald-200">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#00a550]"></span> Đã xác thực
                    </span>
                  ) : displayGplxStatus === 'Pending' ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span> Chờ cơ sở duyệt
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span> {displayGplxStatus === 'Rejected' ? 'Bị từ chối, cần tải lại ảnh' : 'Chưa xác thực'}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {isEditingLicense ? (
                    <>
                      <button
                        type="button"
                        onClick={handleSaveLicense}
                        className="px-3.5 py-1.5 bg-[#00a550] hover:bg-[#008f45] text-white rounded-xl text-xs font-bold transition flex items-center gap-1 cursor-pointer shadow-xs"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Lưu thay đổi</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsEditingLicense(false)}
                        className="px-3 py-1.5 border border-slate-300 text-slate-600 hover:bg-slate-100 rounded-xl text-xs font-medium transition cursor-pointer"
                      >
                        Hủy
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsEditingLicense(true)}
                      className="px-4 py-1.5 border border-slate-900 hover:bg-slate-900 hover:text-white rounded-xl text-xs font-bold text-slate-900 transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>Chỉnh sửa</span>
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Alert Notice 1 (Peach/Orange) */}
              <div className="mt-4 p-3.5 rounded-xl bg-[#fff7ed] border border-[#ffedd5] text-[#9a3412] text-xs leading-relaxed flex items-start gap-2">
                <Info className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
                <div>
                  Khách thuê cần xác thực GPLX <strong>chính chủ</strong> đồng thời phải là người <strong>trực tiếp làm thủ tục khi nhận xe</strong>. <details className="mt-1"><summary className="underline font-bold cursor-pointer inline-flex items-center gap-1">Vì sao phải xác thực GPLX? <HelpCircle className="w-3.5 h-3.5 text-orange-600" /></summary><p className="mt-1">Luật giao thông chỉ cho người có giấy phép lái xe đúng hạng điều khiển ô tô. Cơ sở đối chiếu GPLX với người nhận xe để hợp đồng và bảo hiểm có hiệu lực; nếu người lái không đúng người thuê, bảo hiểm có thể từ chối bồi thường và khách phải tự chịu thiệt hại.</p></details>
                </div>
              </div>

              {/* Alert Notice 2 (Mint/Green) */}
              <div className="mt-2.5 p-3.5 rounded-xl bg-[#f0fdf4] border border-[#dcfce7] text-[#166534] text-xs leading-relaxed flex items-start gap-2">
                <Info className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  Hình chụp cần thấy được <strong>Ảnh chân dung</strong> và <strong>Số GPLX</strong>. Bạn có thể sử dụng hình chụp <strong>GPLX bản gốc</strong> (thẻ PET) hoặc <strong>GPLX điện tử</strong> (xem trên VNeID hoặc VN-eTraffic) <HelpCircle className="w-3.5 h-3.5 inline ml-0.5 text-emerald-600" />
                </div>
              </div>

              {/* Two-Column Form (Ảnh mặt trước GPLX & Thông tin chung) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
                {/* Column Left: Upload GPLX Front Photo */}
                <div>
                  <label className="block text-xs font-bold text-slate-900 mb-2">
                    Ảnh mặt trước GPLX
                  </label>
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileUpload}
                    accept="image/*"
                    className="hidden"
                  />

                  {licenseImagePreview ? (
                    <div className="relative border-2 border-emerald-400 rounded-2xl h-44 overflow-hidden group bg-slate-900 flex items-center justify-center">
                      <img
                        src={licenseImagePreview}
                        alt="Mặt trước GPLX"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="px-3 py-1.5 rounded-lg bg-white/90 hover:bg-white text-slate-800 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" /> Đổi ảnh
                        </button>
                      </div>
                      {uploadingLicense && (
                        <div className="absolute inset-0 bg-black/50 flex items-center justify-center text-white text-xs font-bold">Đang tải ảnh lên…</div>
                      )}
                    </div>
                  ) : (
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      className="border border-dashed border-slate-300 rounded-2xl h-44 bg-slate-50/60 hover:bg-slate-100/60 transition flex flex-col items-center justify-center cursor-pointer group"
                    >
                      <div className="w-14 h-14 rounded-full bg-emerald-50 text-[#00a550] flex items-center justify-center mb-1 group-hover:scale-105 transition">
                        <UploadCloud className="w-7 h-7" />
                      </div>
                      <span className="text-xs text-slate-500 font-medium group-hover:text-slate-800">
                        Bấm để tải ảnh GPLX (JPG, PNG)
                      </span>
                    </div>
                  )}
                </div>

                {/* Column Right: Thông tin chung */}
                <div className="space-y-3.5">
                  <div className="text-xs font-bold text-slate-900 mb-1">
                    Thông tin chung
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Số GPLX
                    </label>
                    <input
                      type="text"
                      disabled={!isEditingLicense}
                      value={licenseNumber}
                      onChange={(e) => setLicenseNumber(e.target.value)}
                      placeholder="Nhập số GPLX đã cấp"
                      className={`w-full rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 placeholder-slate-400 focus:outline-none ${
                        isEditingLicense
                          ? 'bg-white border-2 border-[#00a550]'
                          : 'bg-slate-50 border border-slate-200'
                      }`}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Họ và tên
                    </label>
                    <input
                      type="text"
                      disabled={!isEditingLicense}
                      value={licenseName}
                      onChange={(e) => setLicenseName(e.target.value)}
                      placeholder="Nhập đầy đủ họ tên"
                      className={`w-full rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 placeholder-slate-400 focus:outline-none ${
                        isEditingLicense
                          ? 'bg-white border-2 border-[#00a550]'
                          : 'bg-slate-50 border border-slate-200'
                      }`}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Ngày sinh
                    </label>
                    <input
                      type="date"
                      disabled={!isEditingLicense}
                      value={licenseDob}
                      onChange={(e) => setLicenseDob(e.target.value)}
                      className={`w-full rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:outline-none ${
                        isEditingLicense
                          ? 'bg-white border-2 border-[#00a550]'
                          : 'bg-slate-50 border border-slate-200'
                      }`}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Hạng GPLX
                    </label>
                    <select
                      disabled={!isEditingLicense}
                      value={licenseClass}
                      onChange={(e) => setLicenseClass(e.target.value)}
                      className={`w-full rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:outline-none ${
                        isEditingLicense
                          ? 'bg-white border-2 border-[#00a550]'
                          : 'bg-slate-50 border border-slate-200'
                      }`}
                    >
                      <option value="">Chọn hạng</option>
                      {['B', 'B1', 'B2', 'C1', 'C', 'D1', 'D2', 'D', 'BE', 'C1E', 'CE', 'D1E', 'D2E', 'DE', 'E', 'FB2', 'FC', 'FD', 'FE'].map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Có giá trị đến
                    </label>
                    <input
                      type="date"
                      disabled={!isEditingLicense}
                      value={licenseExpiry}
                      onChange={(e) => setLicenseExpiry(e.target.value)}
                      className={`w-full rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:outline-none ${
                        isEditingLicense
                          ? 'bg-white border-2 border-[#00a550]'
                          : 'bg-slate-50 border border-slate-200'
                      }`}
                    />
                  </div>
                </div>
              </div>
            </div>

            </>)}

            {activeMenu === 'refund-account' && currentUser && <RefundAccountCard user={currentUser} onUserUpdated={onUserUpdated} />}

            {activeMenu === 'favorites' && (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-7 shadow-xs space-y-4">
                <h2 className="text-lg sm:text-xl font-bold text-slate-900">Xe yêu thích</h2>
                {favorites === null ? (
                  <p className="text-sm text-slate-500">Đang tải danh sách</p>
                ) : favorites.length === 0 ? (
                  <Empty description="Chưa có xe yêu thích. Bấm biểu tượng trái tim ở trang chi tiết xe để lưu lại." />
                ) : (
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {favorites.map((v) => (
                      <li key={v.id} className="border border-slate-200 rounded-xl overflow-hidden flex flex-col">
                        {v.thumbnailUrl && <img src={photoUrl(v.thumbnailUrl)} alt={`${v.make} ${v.model}`} className="w-full h-36 object-cover" loading="lazy" />}
                        <div className="p-3.5 space-y-1 flex-1">
                          <div className="font-bold text-slate-900 text-sm">{v.make} {v.model} {v.year}</div>
                          <div className="text-xs text-slate-500">{v.seats} chỗ · {v.transmission} · {v.fuelType}</div>
                          <div className="text-sm font-bold text-[#00a550]">{Number(v.dailyRate).toLocaleString('vi-VN')} đ/ngày</div>
                        </div>
                        <div className="flex border-t border-slate-100">
                          <button type="button" onClick={() => onOpenVehicle?.(v)} className="flex-1 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer">
                            Xem xe và đặt
                          </button>
                          <button type="button" className="flex-1 py-2.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 border-l border-slate-100 cursor-pointer"
                            onClick={async () => {
                              try {
                                await authApi.removeFavorite(v.id);
                                setFavorites((list) => (list ?? []).filter((x) => x.id !== v.id));
                              } catch {
                                showToast('Chưa bỏ được xe khỏi danh sách.', 'error');
                              }
                            }}>
                            Bỏ yêu thích
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {activeMenu === 'privacy-policy' && <PrivacyPolicySection />}

            {activeMenu === 'change-password' && (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-7 shadow-xs space-y-3">
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2"><MonitorSmartphone className="w-5 h-5 text-slate-600" />Thiết bị đang đăng nhập</h2>
                <p className="text-xs text-slate-500">Quên đăng xuất trên máy khác hoặc nghi ngờ người khác dùng tài khoản: đăng xuất tất cả, chỉ giữ máy này.</p>
                <button type="button"
                  className="px-5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
                  onClick={() => modal.confirm({
                    title: 'Đăng xuất mọi thiết bị khác?',
                    content: 'Các máy khác phải đăng nhập lại. Máy này vẫn giữ phiên.',
                    okText: 'Đăng xuất thiết bị khác',
                    cancelText: 'Huỷ',
                    onOk: async () => {
                      try {
                        const res = await authApi.logoutAll();
                        localStorage.setItem('carrental_token', res.token);
                        showToast(res.message);
                      } catch (err: any) {
                        showToast(err?.response?.data?.message || 'Chưa đăng xuất được.', 'error');
                      }
                    },
                  })}>
                  Đăng xuất mọi thiết bị khác
                </button>
              </div>
            )}

            {activeMenu === 'delete-account' && (
              <form
                className="bg-white rounded-2xl border border-rose-200 p-6 sm:p-7 shadow-xs space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!deletePassword) { showToast('Nhập mật khẩu để xác nhận.', 'error'); return; }
                  modal.confirm({
                    title: 'Xoá tài khoản?',
                    content: 'Bạn sẽ không đăng nhập lại được bằng tài khoản này. Việc này không hoàn tác được.',
                    okText: 'Xoá tài khoản',
                    okButtonProps: { danger: true },
                    cancelText: 'Giữ tài khoản',
                    onOk: async () => {
                      setDeleteBusy(true);
                      try {
                        const res = await authApi.deleteAccount(deletePassword, deleteReason || undefined);
                        modal.success({ title: 'Đã xoá tài khoản', content: res.message, onOk: () => onLogout?.() });
                      } catch (err: any) {
                        showToast(err?.response?.data?.message || 'Chưa xoá được tài khoản.', 'error');
                      } finally {
                        setDeleteBusy(false);
                      }
                    },
                  });
                }}
              >
                <h2 className="text-lg sm:text-xl font-bold text-slate-900">Xoá tài khoản</h2>
                <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-5">
                  <li>Cần huỷ hoặc hoàn tất mọi đơn thuê đang mở trước.</li>
                  <li>Đã từng thuê xe: hợp đồng, biên bản và chứng từ thanh toán vẫn được cơ sở lưu theo Luật Kế toán; tài khoản bị khoá, liên kết mạng xã hội bị xoá.</li>
                  <li>Chưa từng thuê xe: xoá luôn CCCD, giấy phép lái xe, ảnh giấy phép, địa chỉ và email.</li>
                </ul>
                <label className="block max-w-sm">
                  <span className="block text-xs font-semibold text-slate-700 mb-1">Mật khẩu hiện tại</span>
                  <Input.Password autoComplete="current-password" maxLength={100} value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} />
                </label>
                <label className="block max-w-xl">
                  <span className="block text-xs font-semibold text-slate-700 mb-1">Lý do (không bắt buộc)</span>
                  <Input.TextArea rows={2} maxLength={300} value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} />
                </label>
                <Button danger htmlType="submit" loading={deleteBusy}>Xoá tài khoản</Button>
              </form>
            )}
          </main>
        </div>
      </div>

      {/* =========================================================================
          MODALS FOR EDITING PROFILE, PHONE, EMAIL, SOCIAL, PAYMENT CARDS
          ========================================================================= */}

      {/* 1. Modal Chỉnh sửa thông tin tài khoản */}
      {showEditProfileModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">
                Chỉnh sửa thông tin tài khoản
              </h3>
              <button
                type="button"
                onClick={() => setShowEditProfileModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4 pt-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Họ và tên
                </label>
                <input
                  type="text"
                  required
                  value={profileForm.fullName}
                  onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                  placeholder="Nhập họ và tên"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:outline-none focus:border-[#00a550]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ngày sinh
                </label>
                <input
                  type="date"
                  value={profileForm.dateOfBirth}
                  onChange={(e) => setProfileForm({ ...profileForm, dateOfBirth: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:outline-none focus:border-[#00a550]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Giới tính
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {['Nam', 'Nữ', 'Khác'].map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setProfileForm({ ...profileForm, gender: g })}
                      className={`py-2 rounded-xl text-xs font-bold transition border cursor-pointer ${
                        profileForm.gender === g
                          ? 'border-[#00a550] bg-emerald-50 text-[#00a550]'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowEditProfileModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-[#00a550] hover:bg-[#008f45] text-white transition cursor-pointer shadow-xs"
                >
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2. Modal Cập nhật Số điện thoại */}
      {showPhoneModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">
                Cập nhật số điện thoại
              </h3>
              <button
                type="button"
                onClick={() => setShowPhoneModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePhone} className="space-y-4 pt-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Số điện thoại
                </label>
                <input
                  type="tel"
                  required
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="Ví dụ: 0912345678"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:outline-none focus:border-[#00a550]"
                />
                <p className="text-[11px] text-slate-500 mt-1.5">
                  Số điện thoại được sử dụng để liên hệ giao nhận xe và gửi hợp đồng thuê.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowPhoneModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-[#00a550] hover:bg-[#008f45] text-white transition cursor-pointer shadow-xs"
                >
                  Cập nhật & Xác thực
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 3. Modal Cập nhật Email */}
      {showEmailModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">
                Cập nhật Email
              </h3>
              <button
                type="button"
                onClick={() => setShowEmailModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEmail} className="space-y-4 pt-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Địa chỉ Email
                </label>
                <input
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="Ví dụ: ban@example.com"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:outline-none focus:border-[#00a550]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowEmailModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-[#00a550] hover:bg-[#008f45] text-white transition cursor-pointer shadow-xs"
                >
                  Cập nhật Email
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. Modal Liên kết Facebook & Google */}
      {showSocialModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">
                Liên kết tài khoản mạng xã hội
              </h3>
              <button
                type="button"
                onClick={() => setShowSocialModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSocial} className="space-y-4 pt-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Đường dẫn Facebook cá nhân
                </label>
                <input
                  type="text"
                  value={facebookInput}
                  onChange={(e) => setFacebookInput(e.target.value)}
                  placeholder="https://facebook.com/duyhuy2812"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-medium text-slate-800 focus:outline-none focus:border-[#00a550]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tài khoản Google liên kết
                </label>
                <input
                  type="text"
                  value={googleInput}
                  onChange={(e) => setGoogleInput(e.target.value)}
                  placeholder="Tên tài khoản Google hoặc ID"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-medium text-slate-800 focus:outline-none focus:border-[#00a550]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowSocialModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-[#00a550] hover:bg-[#008f45] text-white transition cursor-pointer shadow-xs"
                >
                  Lưu liên kết
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. Xác minh email bằng mã 6 số */}
      <Modal
        open={verifyOpen}
        title={<span className="flex items-center gap-2"><MailCheck className="w-5 h-5 text-[#00a550]" />Xác minh email</span>}
        onCancel={() => setVerifyOpen(false)}
        footer={[
          <Button key="send" disabled={verifyBusy} onClick={async () => {
            setVerifyBusy(true);
            try { const res = await authApi.sendEmailCode(); setVerifyNote(res.message); }
            catch (err: any) { setVerifyNote(err?.response?.data?.message || 'Chưa gửi được mã.'); }
            finally { setVerifyBusy(false); }
          }}>Gửi mã</Button>,
          <Button key="ok" type="primary" loading={verifyBusy} className="bg-[#00a550] hover:bg-[#008f45]" onClick={async () => {
            setVerifyBusy(true);
            try {
              const res = await authApi.verifyEmail(verifyCode);
              showToast(res.message);
              setVerifyOpen(false);
              fetchLatestUserData();
            } catch (err: any) { setVerifyNote(err?.response?.data?.message || 'Mã không đúng.'); }
            finally { setVerifyBusy(false); }
          }}>Xác minh</Button>,
        ]}
      >
        <div className="space-y-3">
          <p className="text-sm text-slate-600">Bấm Gửi mã, cơ sở gửi mã 6 số tới <strong>{displayEmail}</strong>. Mã dùng được 15 phút.</p>
          <Input inputMode="numeric" maxLength={6} placeholder="Mã 6 số" value={verifyCode}
            onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, ''))} className="font-mono tracking-widest max-w-40" />
          {verifyNote && <p className="text-xs text-slate-700" role="status">{verifyNote}</p>}
        </div>
      </Modal>
    </div>
  );
};
