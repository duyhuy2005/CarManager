import React, { useLayoutEffect, useState, useEffect } from 'react';
import type { User, Vehicle } from './types';
import { authApi, vehiclesApi } from './api';
import { Navbar } from './components/customer/Navbar';
import { VehicleCatalog } from './components/customer/VehicleCatalog';
import { CustomerRentals } from './components/customer/CustomerRentals';
import { AdminDashboard } from './components/portal/AdminDashboard';
import { StaffWorkspace } from './components/portal/StaffWorkspace';
import { LoginPage } from './components/customer/LoginPage';
import { VehicleDetailPage } from './components/customer/VehicleDetailPage';
import { CarSearchPage } from './components/customer/CarSearchPage';
import { UserProfilePage } from './components/customer/UserProfilePage';
import { PartnerRegistrationPage } from './components/customer/PartnerRegistrationPage';
import { ResetPasswordPage } from './components/customer/ResetPasswordPage';
import { SiteFooter, PhoneActionBar } from './components/customer/SiteFooter';
import { ConfigProvider, Modal, Button } from 'antd';
import { message, AntdStaticBridge } from './antdStatic';
import viVN from 'antd/locale/vi_VN';
import dayjs, { Dayjs } from 'dayjs';

export const getDefaultRentalRange = (): [Dayjs, Dayjs] => {
  const start = dayjs().add(2, 'hour').second(0).millisecond(0);
  const end = start.add(1, 'day');
  return [start, end];
};

type Tab = 'catalog' | 'search' | 'my-rentals' | 'staff' | 'admin' | 'login' | 'vehicle-detail' | 'profile' | 'partner-registration';

// Mỗi trang có địa chỉ riêng: tải lại trang, gửi đường link và nút Quay lại của trình duyệt đều đúng chỗ.
// Khi triển khai thật, máy chủ web cần trả index.html cho mọi đường dẫn này.
const TAB_PATHS: Record<Exclude<Tab, 'vehicle-detail'>, string> = {
  catalog: '/', search: '/tim-xe', 'my-rentals': '/chuyen-cua-toi', profile: '/tai-khoan', login: '/dang-nhap',
  'partner-registration': '/tro-thanh-chu-xe', staff: '/nhan-vien', admin: '/quan-tri',
};
const pathOf = (tab: Tab, vehicleId?: number) => (tab === 'vehicle-detail' ? `/xe/${vehicleId ?? ''}` : TAB_PATHS[tab]);
const parsePath = (path: string): { tab: Tab; vehicleId?: number } => {
  const m = path.match(/^\/xe\/(\d+)\/?$/);
  if (m) return { tab: 'vehicle-detail', vehicleId: Number(m[1]) };
  const found = (Object.entries(TAB_PATHS) as [Tab, string][]).find(([, p]) => p === path.replace(/\/$/, '') || (p === '/' && path === '/'));
  return { tab: found ? found[0] : 'catalog' };
};

export const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>(() => {
    const { tab } = parsePath(window.location.pathname);
    // Trang cần đăng nhập mà chưa có phiên: mở đăng nhập, đăng nhập xong quay lại
    if ((tab === 'my-rentals' || tab === 'profile' || tab === 'staff' || tab === 'admin') && !localStorage.getItem('carrental_token')) return 'login';
    return tab === 'vehicle-detail' ? 'catalog' : tab;
  });
  const [pendingVehicleId, setPendingVehicleId] = useState<number | null>(() => parsePath(window.location.pathname).vehicleId ?? null);
  const [resetToken, setResetToken] = useState<string | null>(() => new URLSearchParams(window.location.search).get('reset'));
  const [previousTab, setPreviousTab] = useState<'catalog' | 'search'>('catalog');
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loadingVehicles, setLoadingVehicles] = useState<boolean>(true);
  const [selectedRange, setSelectedRange] = useState<[Dayjs | null, Dayjs | null]>(() => getDefaultRentalRange());
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [selectedServiceMode, setSelectedServiceMode] = useState<'self-drive' | 'with-driver' | 'long-term'>('self-drive');
  const [aboutModalOpen, setAboutModalOpen] = useState<boolean>(false);
  const [partnerModalOpen, setPartnerModalOpen] = useState<boolean>(false);

  // Trang cần đăng nhập mà khách đang muốn mở, để quay lại đúng chỗ sau khi đăng nhập
  const [returnTab, setReturnTab] = useState<'my-rentals' | 'profile' | 'vehicle-detail' | null>(() => {
    const { tab } = parsePath(window.location.pathname);
    return (tab === 'my-rentals' || tab === 'profile') && !localStorage.getItem('carrental_token') ? tab : null;
  });

  // Ghi trang đang xem vào địa chỉ; nút Quay lại đọc ngược ra
  useEffect(() => {
    if (resetToken) return;
    if (activeTab === 'vehicle-detail' && !selectedVehicle) return;
    const path = pathOf(activeTab, selectedVehicle?.id);
    if (window.location.pathname !== path) {
      const hash = activeTab === 'login' ? window.location.hash : '';
      window.history.pushState(null, '', path + hash);
    }
  }, [activeTab, selectedVehicle, resetToken]);

  useEffect(() => {
    const onPop = () => {
      const { tab, vehicleId } = parsePath(window.location.pathname);
      if (tab === 'vehicle-detail') setPendingVehicleId(vehicleId ?? null);
      else setActiveTab(tab);
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Mở /xe/:id: tìm trong danh sách đã tải, không có thì hỏi máy chủ
  useEffect(() => {
    if (pendingVehicleId == null) return;
    const found = vehicles.find((v) => v.id === pendingVehicleId);
    if (found) {
      setSelectedVehicle(found);
      setActiveTab('vehicle-detail');
      setPendingVehicleId(null);
      return;
    }
    if (loadingVehicles) return;
    vehiclesApi.getById(pendingVehicleId)
      .then((res) => { setSelectedVehicle(res.data); setActiveTab('vehicle-detail'); })
      .catch(() => { message.warning('Không tìm thấy xe này.'); setActiveTab('catalog'); })
      .finally(() => setPendingVehicleId(null));
  }, [pendingVehicleId, vehicles, loadingVehicles]);

  const openTab = (tab: typeof activeTab) => {
    if (!currentUser && (tab === 'my-rentals' || tab === 'profile')) {
      setReturnTab(tab);
      setActiveTab('login');
      return;
    }
    if (tab !== 'login') setReturnTab(null);
    setActiveTab(tab);
  };

  // Khôi phục phiên từ token đã lưu; token hỏng hoặc hết hạn thì coi như chưa đăng nhập
  const restoreSession = async () => {
    const token = localStorage.getItem('carrental_token');
    if (!token) return;
    try {
      const res = await authApi.me();
      if (localStorage.getItem('carrental_token') !== token) return;
      setCurrentUser(res.user);
      if (res.user.role === 'Admin') setActiveTab('admin');
      else if (res.user.role === 'Staff') setActiveTab('staff');
    } catch (err: any) {
      if (err.response?.status !== 401) message.error('Không kết nối được máy chủ để khôi phục phiên đăng nhập.');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('carrental_token');
    setReturnTab(null);
    setCurrentUser(null);
    setActiveTab('login');
    message.info('Đã đăng xuất.');
  };

  const fetchVehicles = async (filters: any = {}) => {
    try {
      setLoadingVehicles(true);
      const params: any = { ...filters };
      if (selectedRange[0] && selectedRange[1]) {
        params.startDate = selectedRange[0].toISOString();
        params.endDate = selectedRange[1].toISOString();
      }
      const res = await vehiclesApi.getAll(params);
      if (res.success) {
        setVehicles(res.data);
      }
    } catch {
      message.error('Không thể tải danh sách xe từ máy chủ.');
    } finally {
      setLoadingVehicles(false);
    }
  };

  useEffect(() => {
    restoreSession();

    // Phiên hết hạn giữa chừng: đưa về màn hình đăng nhập thay vì để từng thao tác báo lỗi
    const onExpired = () => {
      setCurrentUser((u) => {
        if (u) {
          message.warning({ key: 'session-expired', content: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' });
          setActiveTab('login');
        }
        return null;
      });
    };
    window.addEventListener('carrental:session-expired', onExpired);
    return () => window.removeEventListener('carrental:session-expired', onExpired);
  }, []);

  useEffect(() => {
    fetchVehicles();
  }, [selectedRange]);

  const goToSearch = () => {
    setPreviousTab('catalog');
    setActiveTab('search');
    window.scrollTo({ top: 0 });
  };

  // Đường dẫn đặt lại mật khẩu luôn mở trang đặt mật khẩu, kể cả khi máy đang đăng nhập tài khoản nhân viên
  const isManagementPortal = !resetToken && (activeTab === 'staff' || activeTab === 'admin');

  // Đặt ở gốc trang để hộp thoại và danh sách thả xuống của antd cũng theo màu
  useLayoutEffect(() => {
    document.documentElement.toggleAttribute('data-portal', isManagementPortal);
  }, [isManagementPortal]);

  return (
    <ConfigProvider
      locale={viVN}
      theme={{
        token: {
          colorPrimary: isManagementPortal ? '#155ce6' : '#007a3d',
          borderRadius: 6,
          fontFamily: '"Work Sans", system-ui, sans-serif',
        },
      }}
    >
      <AntdStaticBridge>
      {isManagementPortal ? (
        /* GIAO DIỆN STAFF & ADMIN: KHÔNG CÓ HEADER VÀ FOOTER KHÁCH HÀNG */
        <div className="h-dvh w-full overflow-hidden flex flex-col bg-white">
          {activeTab === 'staff' && (
            <StaffWorkspace
              currentUser={currentUser}
              onLogout={handleLogout}
              onNavigateToAdmin={() => setActiveTab('admin')}
              onBackToHome={() => {
                fetchVehicles();
                setActiveTab('catalog');
              }}
            />
          )}

          {activeTab === 'admin' && (
            <AdminDashboard
              currentUser={currentUser}
              onLogout={handleLogout}
              onNavigateToStaff={() => setActiveTab('staff')}
              onBackToHome={() => {
                fetchVehicles();
                setActiveTab('catalog');
              }}
            />
          )}
        </div>
      ) : (
        /* GIAO DIỆN KHÁCH HÀNG & ĐĂNG NHẬP: ĐẦY ĐỦ NAVBAR VÀ FOOTER */
        <div className="min-h-screen flex flex-col bg-white cr-shell">
          {/* Navigation */}
          <Navbar
            currentUser={currentUser}
            activeTab={activeTab}
            setActiveTab={openTab}
            onLogout={handleLogout}
            onOpenAbout={() => setAboutModalOpen(true)}
            onOpenPartnerModal={() => setPartnerModalOpen(true)}
            onFindCars={goToSearch}
          />

          {/* Main Content Body */}
          <main id="top" className={activeTab === 'catalog' ? 'flex-1 cr-page' : 'flex-1'}>
            {resetToken && (
              <ResetPasswordPage
                token={resetToken}
                onDone={() => {
                  setResetToken(null);
                  window.history.replaceState(null, '', '/dang-nhap');
                  setActiveTab('login');
                }}
              />
            )}
            {!resetToken && activeTab === 'login' && (
              <LoginPage
                onLoginSuccess={(user) => {
                  setCurrentUser(user);
                  if (user.role === 'Admin') {
                    setActiveTab('admin');
                  } else if (user.role === 'Staff') {
                    setActiveTab('staff');
                  } else {
                    setActiveTab(returnTab ?? 'catalog');
                  }
                  setReturnTab(null);
                }}
                onBackToHome={() => setActiveTab('catalog')}
              />
            )}

            {activeTab === 'catalog' && (
              <VehicleCatalog
                vehicles={vehicles}
                loading={loadingVehicles}
                selectedRange={selectedRange}
                onRangeChange={setSelectedRange}
                onSelectVehicle={(v, mode) => {
                  setSelectedVehicle(v);
                  setSelectedServiceMode(mode || 'self-drive');
                  setPreviousTab('catalog');
                  setActiveTab('vehicle-detail');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onFilterChange={(filters) => fetchVehicles(filters)}
                onSearchClick={goToSearch}
                onPartnerClick={() => {
                  setActiveTab('partner-registration');
                  window.scrollTo({ top: 0 });
                }}
              />
            )}

            {activeTab === 'search' && (
              <CarSearchPage
                vehicles={vehicles}
                selectedRange={selectedRange}
                onRangeChange={setSelectedRange}
                onBackToHome={() => {
                  setActiveTab('catalog');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onSelectVehicle={(v) => {
                  setSelectedVehicle(v);
                  setSelectedServiceMode('self-drive');
                  setPreviousTab('search');
                  setActiveTab('vehicle-detail');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            )}

            {activeTab === 'vehicle-detail' && selectedVehicle && (
              <VehicleDetailPage
                vehicle={selectedVehicle}
                currentUser={currentUser}
                initialRange={selectedRange}
                serviceMode={selectedServiceMode}
                allVehicles={vehicles}
                onSelectVehicle={(v) => {
                  setSelectedVehicle(v);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onBackToCatalog={() => {
                  setActiveTab(previousTab);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onBookingSuccess={() => {
                  setActiveTab('my-rentals');
                  fetchVehicles();
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onRequireLogin={() => {
                  setReturnTab('vehicle-detail');
                  setActiveTab('login');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            )}

            {activeTab === 'my-rentals' && <CustomerRentals currentUser={currentUser} />}

            {activeTab === 'profile' && (
              <UserProfilePage
                currentUser={currentUser}
                onNavigateTab={(tab) => {
                  setActiveTab(tab as any);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onLogout={handleLogout}
                onUserUpdated={(u) => setCurrentUser(u)}
                onOpenVehicle={(v) => {
                  setSelectedVehicle(v);
                  setPreviousTab('catalog');
                  setActiveTab('vehicle-detail');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            )}

            {activeTab === 'partner-registration' && (
              <PartnerRegistrationPage
                onBackToHome={() => {
                  setActiveTab('catalog');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            )}
          </main>

          {/* Modal Về CarRental Mỹ Hào */}
          <Modal
            title={<span className="font-bold text-base">Về Cơ sở Cho thuê xe CarRental Mỹ Hào</span>}
            open={aboutModalOpen}
            onCancel={() => setAboutModalOpen(false)}
            footer={null}
            width={600}
          >
            <div className="space-y-3 py-2 text-xs leading-relaxed text-slate-700">
              <p>
                Hệ thống mô phỏng đồ án tốt nghiệp: <strong>“Website quản lý và cho thuê ô tô tại khu vực Mỹ Hào, tỉnh Hưng Yên”</strong>.
              </p>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1.5">
                <div>📍 <strong>Địa chỉ cơ sở:</strong> Đường Nguyễn Văn Linh, phường Bần Yên Nhân, TX Mỹ Hào, Hưng Yên.</div>
                <div>🧭 <strong>Phạm vi phục vụ:</strong> Bán kính khoảng 20 km (TX. Mỹ Hào, Yên Mỹ, Văn Lâm, Khoái Châu, Ân Thi, Cẩm Giàng...).</div>
                <div>🚗 <strong>Quy mô đội xe:</strong> 20 xe gia đình đời mới (12 xe doanh nghiệp sở hữu, 8 xe đối tác ký gửi).</div>
              </div>
              <div className="font-semibold text-slate-900">Nguyên tắc tài chính & Nghiệp vụ cốt lõi:</div>
              <ul className="list-disc pl-5 space-y-1 text-slate-600">
                <li>Lượt thuê sau được nhận xe đúng giờ lượt trước trả xe, không bị tính trùng lịch.</li>
                <li><strong>Tiền cọc là nghĩa vụ nợ phải hoàn trả</strong>, hoàn trả 100% khi thanh lý hợp đồng bàn giao xe, không ghi nhận vào doanh thu.</li>
                <li>Hợp đồng điện tử và biên bản bàn giao xe ghi nhận số km, mức nhiên liệu thực tế và lưu trữ an toàn ngoài <code>wwwroot</code>.</li>
              </ul>
            </div>
          </Modal>

          {/* Modal Trở thành chủ xe */}
          <Modal
            title={<span className="font-bold text-base">Hợp tác Ký gửi xe cùng CarRental Mỹ Hào</span>}
            open={partnerModalOpen}
            onCancel={() => setPartnerModalOpen(false)}
            footer={null}
            width={620}
          >
            <div className="space-y-3 py-2 text-xs leading-relaxed text-slate-700">
              <p>
                Cơ sở Mỹ Hào tiếp nhận xe ô tô gia đình nhàn rỗi từ các chủ xe cá nhân tại khu vực Hưng Yên để khai thác cho thuê tự lái.
              </p>
              <div className="bg-emerald-50 p-3.5 rounded-xl border border-emerald-200 text-emerald-950 space-y-2">
                <div className="font-bold text-sm">Chính sách chia sẻ doanh thu minh bạch:</div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-white p-2.5 rounded-lg border border-emerald-100">
                    <div className="text-slate-500 text-[11px]">Tỷ lệ chủ xe hưởng:</div>
                    <div className="font-extrabold text-emerald-700 text-base">70% – 85%</div>
                    <div className="text-[10px] text-slate-400">Trên doanh thu thuần thực tế</div>
                  </div>
                  <div className="bg-white p-2.5 rounded-lg border border-emerald-100">
                    <div className="text-slate-500 text-[11px]">Cơ sở vận hành:</div>
                    <div className="font-extrabold text-slate-900 text-base">15% – 30%</div>
                    <div className="text-[10px] text-slate-400">Giao nhận, bảo hiểm, hợp đồng</div>
                  </div>
                </div>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div className="font-semibold text-slate-900 mb-1">Lưu ý về phạm vi hệ thống:</div>
                <p className="text-slate-600 text-[11px]">
                  Theo phạm vi đồ án đã chốt, <strong>hệ thống không xây dựng cổng đăng nhập/portal tự phục vụ riêng cho chủ xe</strong>. Admin và Nhân viên tại cơ sở Mỹ Hào quản lý thông tin xe, lập bảng tính và thực hiện đối soát doanh thu chi trả định kỳ cho chủ xe.
                </p>
              </div>
              <Button
                type="primary"
                className="bg-emerald-600 hover:bg-emerald-500 font-semibold w-full mt-2 h-10"
                onClick={() => {
                  setPartnerModalOpen(false);
                  setActiveTab('partner-registration');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                Đăng ký hợp tác cho thuê xe ngay
              </Button>
            </div>
          </Modal>

          <SiteFooter
            closing={activeTab === 'catalog'}
            onFindCars={goToSearch}
            onOpenAbout={() => setAboutModalOpen(true)}
            onNavigate={(t) => {
              if (t === 'my-rentals' || t === 'partner-registration' || t === 'profile') {
                setActiveTab(t);
                window.scrollTo({ top: 0 });
              } else if (activeTab !== 'catalog') {
                setActiveTab('catalog');
                window.setTimeout(() => document.getElementById(t)?.scrollIntoView({ behavior: 'smooth' }), 80);
              } else {
                document.getElementById(t)?.scrollIntoView({ behavior: 'smooth' });
              }
            }}
          />
          {activeTab === 'catalog' && <PhoneActionBar onFindCars={goToSearch} />}
        </div>
      )}
      </AntdStaticBridge>
    </ConfigProvider>
  );
};
