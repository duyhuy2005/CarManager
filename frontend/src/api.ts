import type { DrivingLicenseStatus } from './licenceStatus';
import axios from 'axios';
import type { User, Vehicle, Rental, FinancialSummary, SystemUser, VehicleTimelineItem, VehiclePhoto } from './types';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5050/api';

/** Ảnh xe tải lên được máy chủ trả về dạng /api/...; ảnh ngoài giữ nguyên */
export const photoUrl = (src?: string) => (src?.startsWith('/api/') ? new URL(src, API_BASE_URL).href : src);

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('carrental_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Máy chủ từ chối token (hết hạn, tài khoản bị khoá): xoá phiên và báo cho giao diện
api.interceptors.response.use(undefined, (error) => {
  const sent = error.config?.headers?.Authorization;
  const token = localStorage.getItem('carrental_token');
  if (error.response?.status === 401 && !error.config?.url?.includes('/auth/login') && token && sent === `Bearer ${token}`) {
    localStorage.removeItem('carrental_token');
    window.dispatchEvent(new Event('carrental:session-expired'));
  }
  return Promise.reject(error);
});

export const authApi = {
  login: async (username: string, password: string) => {
    const res = await api.post<{ success: boolean; token: string; user: User; message?: string }>('/auth/login', { username, password });
    return res.data;
  },
  register: async (data: any) => {
    const res = await api.post<{ success: boolean; token: string; user: User; message?: string }>('/auth/register', data);
    return res.data;
  },
  me: async () => {
    const res = await api.get<{ success: boolean; user: User }>('/auth/me');
    return res.data;
  },
  /** Bản sao dữ liệu cá nhân (JSON) của khách đang đăng nhập */
  exportMyData: () => downloadFile('/auth/me/export', undefined, 'du-lieu-ca-nhan.json'),
  updateRefundAccount: async (data: { bankName?: string; accountNumber?: string; accountName?: string }) => {
    const res = await api.put<{ success: boolean; message: string; user: User }>('/auth/profile/refund-account', data);
    return res.data;
  },
  updateProfile: async (data: { fullName?: string; dateOfBirth?: string; gender?: string; address?: string }) => {
    const res = await api.put<{ success: boolean; message: string; user: any }>('/auth/profile', data);
    return res.data;
  },
  updatePhone: async (phoneNumber: string) => {
    const res = await api.put<{ success: boolean; message: string; phoneNumber: string; isPhoneVerified: boolean }>('/auth/profile/phone', { phoneNumber });
    return res.data;
  },
  updateEmail: async (email: string) => {
    const res = await api.put<{ success: boolean; message: string; email: string; isEmailVerified: boolean }>('/auth/profile/email', { email });
    return res.data;
  },
  updateSocial: async (data: { facebookUrl?: string; googleId?: string }) => {
    const res = await api.put<{ success: boolean; message: string; facebookUrl?: string; googleId?: string }>('/auth/profile/social', data);
    return res.data;
  },
  changePassword: async (currentPassword: string, newPassword: string) => {
    const res = await api.put<{ success: boolean; message: string; token: string }>('/auth/password', { currentPassword, newPassword });
    return res.data;
  },
  updateLicense: async (data: { drivingLicenseNumber?: string; drivingLicenseName?: string; drivingLicenseDob?: string; drivingLicenseClass?: string; drivingLicenseExpiry?: string }) => {
    const res = await api.put<{
      success: boolean;
      message: string;
      drivingLicenseNumber?: string;
      drivingLicenseName?: string;
      drivingLicenseDob?: string;
      drivingLicenseClass?: string;
      drivingLicenseExpiry?: string;
      drivingLicenseFrontImageUrl?: string;
      drivingLicenseStatus?: DrivingLicenseStatus;
    }>('/auth/profile/license', data);
    return res.data;
  },
  // Ảnh GPLX tải lên dạng tệp; máy chủ lưu trong kho bảo mật và chuyển hồ sơ sang chờ duyệt
  uploadLicensePhoto: async (file: File) => {
    const form = new FormData();
    form.append('file', file);
    const res = await api.post<{ success: boolean; message: string; drivingLicenseStatus: DrivingLicenseStatus; hasLicensePhoto: boolean }>('/auth/profile/license-photo', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },
  getLicensePhoto: async (userId: number) => {
    const res = await api.get<Blob>(`/auth/users/${userId}/license-photo`, { responseType: 'blob' });
    return res.data;
  },
  /** Gửi đường dẫn đặt lại mật khẩu; máy chủ luôn trả cùng một câu để không lộ email nào có tài khoản */
  forgotPassword: async (email: string) => {
    const res = await api.post<{ success: boolean; message: string }>('/auth/forgot-password', { email });
    return res.data;
  },
  resetPassword: async (token: string, newPassword: string) => {
    const res = await api.post<{ success: boolean; message: string }>('/auth/reset-password', { token, newPassword });
    return res.data;
  },
  sendEmailCode: async () => {
    const res = await api.post<{ success: boolean; message: string }>('/auth/email/send-code');
    return res.data;
  },
  verifyEmail: async (code: string) => {
    const res = await api.post<{ success: boolean; message: string; isEmailVerified: boolean }>('/auth/email/verify', { code });
    return res.data;
  },
  logoutAll: async () => {
    const res = await api.post<{ success: boolean; message: string; token: string }>('/auth/logout-all');
    return res.data;
  },
  deleteAccount: async (password: string, reason?: string) => {
    const res = await api.post<{ success: boolean; message: string }>('/auth/delete-account', { password, reason });
    return res.data;
  },
  getFavorites: async () => {
    const res = await api.get<{ success: boolean; data: { vehicleId: number; createdAt: string }[] }>('/auth/favorites');
    return res.data.data;
  },
  addFavorite: async (vehicleId: number) => {
    const res = await api.post<{ success: boolean; message: string }>(`/auth/favorites/${vehicleId}`);
    return res.data;
  },
  removeFavorite: async (vehicleId: number) => {
    const res = await api.delete<{ success: boolean; message: string }>(`/auth/favorites/${vehicleId}`);
    return res.data;
  },
};

export const vehiclesApi = {
  getAll: async (params?: {
    seats?: number;
    transmission?: string;
    fuelType?: string;
    maxDailyRate?: number;
    startDate?: string;
    endDate?: string;
  }) => {
    const res = await api.get<{ success: boolean; total: number; data: Vehicle[] }>('/vehicles', { params });
    return res.data;
  },
  getById: async (id: number) => {
    const res = await api.get<{ success: boolean; data: Vehicle }>(`/vehicles/${id}`);
    return res.data;
  },
  getReviews: async (id: number) =>
    (await api.get<{ success: boolean; count: number; average: number; data: VehicleReviewRow[] }>(`/vehicles/${id}/reviews`)).data,
  hideReview: async (reviewId: number, reason: string) =>
    (await api.post<{ success: boolean; message: string }>(`/vehicles/reviews/${reviewId}/hide`, { reason })).data,
  getAvailability: async (id: number, fromDate?: string, toDate?: string) => {
    const res = await api.get(`/vehicles/${id}/availability`, { params: { fromDate, toDate } });
    return res.data;
  },
  getTimeline: async (fromDate?: string, toDate?: string) => {
    const res = await api.get<{ success: boolean; fromDate: string; toDate: string; totalVehicles: number; data: VehicleTimelineItem[] }>('/vehicles/schedule-timeline', {
      params: { fromDate, toDate }
    });
    return res.data;
  },
  create: async (dto: any) => {
    const res = await api.post<{ success: boolean; message: string; data: any }>('/vehicles', dto);
    return res.data;
  },
  update: async (id: number, dto: any) => {
    const res = await api.put<{ success: boolean; message: string; data: any }>(`/vehicles/${id}`, dto);
    return res.data;
  },
  /** Lưu cả bộ ảnh theo đúng thứ tự; ảnh có blob là ảnh mới */
  savePhotos: async (id: number, photos: (VehiclePhoto & { blob?: Blob })[]) => {
    const form = new FormData();
    let added = 0;
    const list = photos.map(({ url, group, note, angles, blob }) => {
      if (!blob) return { url, group, note, angles };
      form.append('files', blob, `photo-${added}.jpg`);
      added += 1;
      return { url: `new:${added - 1}`, group, note, angles };
    });
    form.append('photos', JSON.stringify(list));
    const res = await api.put<{ success: boolean; message: string; data: VehiclePhoto[] }>(`/vehicles/${id}/photos`, form, { headers: { 'Content-Type': 'multipart/form-data' } });
    return res.data;
  },
  scheduleMaintenance: async (id: number, dto: { startTime: string; endTime: string; blockType: number; reason: string; serviceProvider?: string; estimatedCost: number }) => {
    const res = await api.post<{ success: boolean; message: string }>(`/vehicles/${id}/maintenance`, dto);
    return res.data;
  },
  getMaintenance: async () => {
    const res = await api.get<{ success: boolean; data: MaintenanceRow[]; lastServices: { vehicleId: number; odometerKm: number; completedAt?: string }[] }>('/vehicles/maintenance');
    return res.data;
  },
  startMaintenance: async (blockId: number) => {
    const res = await api.post<{ success: boolean; message: string }>(`/vehicles/maintenance/${blockId}/start`);
    return res.data;
  },
  completeMaintenance: async (blockId: number, dto: { actualCost: number | null; odometerKm: number | null; note?: string; invoiceRef?: string; paidByCash?: boolean }) => {
    const res = await api.post<{ success: boolean; message: string }>(`/vehicles/maintenance/${blockId}/complete`, dto);
    return res.data;
  },
  cancelMaintenance: async (blockId: number, reason: string) => {
    const res = await api.post<{ success: boolean; message: string }>(`/vehicles/maintenance/${blockId}/cancel`, { reason });
    return res.data;
  },
};

export const rentalsApi = {
  getAll: async (status?: string) => {
    const res = await api.get<{ success: boolean; total: number; data: Rental[] }>('/rentals', { params: { status } });
    return res.data;
  },
  getById: async (id: number) => {
    const res = await api.get<{ success: boolean; data: any }>(`/rentals/${id}`);
    return res.data;
  },
  create: async (data: {
    vehicleId: number;
    startDate: string;
    endDate: string;
    deliveryMethod: 'SelfPickup' | 'DoorDelivery';
    deliveryAddress?: string;
    deliveryDistanceKm: number;
    customerNotes?: string;
    addOnPassengerInsurance?: boolean;
    addOnChildSeat?: boolean;
    addOnExtendedDistanceKm?: number;
  }) => {
    const res = await api.post<{ success: boolean; message: string; bookingCode: string; rentalId: number }>('/rentals', data);
    return res.data;
  },
  confirm: async (id: number, staffNotes?: string) => {
    const res = await api.post<{ success: boolean; message: string }>(`/rentals/${id}/confirm`, { staffNotes });
    return res.data;
  },
  reject: async (id: number, reason: string) => {
    const res = await api.post<{ success: boolean; message: string }>(`/rentals/${id}/reject`, { reason });
    return res.data;
  },
  reconcileDeposit: async (id: number, received: boolean, reference: string) => {
    const res = await api.post<{ success: boolean; message: string }>(`/rentals/${id}/reconcile-deposit`, { received, reference });
    return res.data;
  },
  /** Bảng phụ phí áp dụng cho riêng đơn này (theo hợp đồng đã ký) */
  getFees: async (id: number) => {
    const res = await api.get<{ success: boolean; data: ContractFees }>(`/rentals/${id}/fees`);
    return res.data.data;
  },
  getContractContent: async (id: number) => {
    const res = await api.get<ContractContent>(`/rentals/${id}/contract-content`);
    return res.data;
  },
  getHistory: async (id: number) => {
    const res = await api.get<{ success: boolean; data: RentalHistoryRow[] }>(`/rentals/${id}/history`);
    return res.data;
  },
  cancelPreview: async (id: number, facilityFault = false) => {
    const res = await api.get<{ success: boolean; awaitingReconcile: boolean; heldDeposit: number; fee: number; refund: number; rule: string }>(`/rentals/${id}/cancel-preview`, { params: { facilityFault } });
    return res.data;
  },
  getContracts: async () => {
    const res = await api.get<{ success: boolean; total: number; data: RentalContractRow[] }>('/rentals/contracts');
    return res.data;
  },
  verifyContract: async (contractId: number) => {
    const res = await api.get<{ success: boolean; intact: boolean; message: string }>(`/rentals/contracts/${contractId}/verify`);
    return res.data;
  },
  cancel: async (id: number, reason?: string, facilityFault = false) => {
    const res = await api.post<{ success: boolean; message: string }>(`/rentals/${id}/cancel`, { reason, facilityFault });
    return res.data;
  },
  /** Nhân viên không thấy tiền cọc trên sao kê: gỡ báo chuyển khoản của khách */
  review: async (id: number, rating: number, comment?: string) =>
    (await api.post<{ success: boolean; message: string }>(`/rentals/${id}/review`, { rating, comment })).data,
  getInvoice: async (id: number) => (await api.get<{ success: boolean; data: RentalInvoice }>(`/rentals/${id}/invoice`)).data,
  uploadDepositProof: async (id: number, file: File) => {
    const form = new FormData();
    form.append('file', file);
    const res = await api.post<{ success: boolean; message: string }>(`/rentals/${id}/deposit-proof`, form);
    return res.data;
  },
  getDepositProof: async (id: number) => {
    const res = await api.get<Blob>(`/rentals/${id}/deposit-proof`, { responseType: 'blob' });
    return res.data;
  },
  reportRent: async (id: number, cash: boolean) => (await api.post<{ success: boolean; message: string }>(`/rentals/${id}/rent-report`, { cash })).data,
  rejectRentReport: async (id: number, reason: string) => (await api.post<{ success: boolean; message: string }>(`/rentals/${id}/reject-rent-report`, { reason })).data,
  requestCashDeposit: async (id: number) => (await api.post<{ success: boolean; message: string }>(`/rentals/${id}/deposit-cash-request`)).data,
  rejectDepositReport: async (id: number, reason: string) => {
    const res = await api.post<{ success: boolean; message: string }>(`/rentals/${id}/reject-deposit-report`, { reason });
    return res.data;
  },
  recordDeposit: async (id: number, data: { amount?: number; paymentMethod?: number; referenceCode?: string; notes?: string }) => {
    const res = await api.post<{ success: boolean; message: string; transactionCode: string | null }>(`/rentals/${id}/record-deposit`, data);
    return res.data;
  },
  handoverDelivery: async (id: number, data: {
    recipientName?: string;
    recipientPhone?: string;
    odometerKm: number | null;
    fuelLevelPercent: number | null;
    vehicleConditionNote?: string;
    includedAccessories?: string;
    /** Kích hoạt hợp đồng ngay tại quầy: cần đã thu tiền thuê và khách đã ký biên bản giấy */
    autoActivate?: boolean;
    customerSignedOnPaper?: boolean;
    customerSignerName?: string;
    correctionReason?: string;
    frontImageUrl?: string;
    rearImageUrl?: string;
    leftSideImageUrl?: string;
    rightSideImageUrl?: string;
    dashboardImageUrl?: string;
  }) => {
    const res = await api.post<{ success: boolean; message: string; handoverId?: number }>(`/rentals/${id}/handover-delivery`, data);
    return res.data;
  },
  uploadHandoverPhoto: async (id: number, file: File) => {
    const form = new FormData();
    form.append('file', file);
    const res = await api.post<{ success: boolean; path: string; message?: string }>(`/rentals/${id}/handover-photo`, form, { headers: { 'Content-Type': 'multipart/form-data' } });
    return res.data;
  },
  /** Dùng ảnh trong hồ sơ của xe làm ảnh mẫu cho biên bản */
  useHandoverSample: async (id: number, url: string) => (await api.post<{ success: boolean; path: string }>(`/rentals/${id}/handover-photo-sample`, { url })).data,
  getHandoverPhoto: async (id: number, path: string) => {
    const res = await api.get(`/rentals/${id}/handover-photo`, { params: { path }, responseType: 'blob' });
    return res.data as Blob;
  },
  notifyReturn: async (id: number, note?: string) => {
    const res = await api.post<{ success: boolean; message: string }>(`/rentals/${id}/notify-return`, { note });
    return res.data;
  },
  /** Nhân viên xác nhận tiền đã đi thật: Rent = đã thu tiền thuê, Refund = đã hoàn cọc, Extra = đã thu phạt vượt cọc */
  voidTransaction: async (id: number, txId: number, reason: string) => {
    const res = await api.post<{ success: boolean; message: string }>(`/rentals/${id}/transactions/${txId}/void`, { reason });
    return res.data;
  },
  extend: async (id: number, newEndDate: string, reason: string, channel: string) => {
    const res = await api.post<{ success: boolean; message: string; rentOutstanding: number }>(`/rentals/${id}/extend`, { newEndDate, reason, channel });
    return res.data;
  },
  followUps: async (id: number) => {
    const res = await api.get<{ success: boolean; data: FollowUpRow[] }>(`/rentals/${id}/follow-ups`);
    return res.data.data;
  },
  addFollowUp: async (id: number, body: { kind: 'Contact' | 'Escalation' | 'Recovery'; channel?: string; outcome?: string; note: string; promisedAt?: string }) => {
    const res = await api.post<{ success: boolean; message: string }>(`/rentals/${id}/follow-ups`, body);
    return res.data;
  },
  resolveDispute: async (id: number, note: string) => {
    const res = await api.post<{ success: boolean; message: string }>(`/rentals/${id}/resolve-dispute`, { note });
    return res.data;
  },
  requestExtension: async (id: number, newEndDate: string, note?: string) => {
    const res = await api.post<{ success: boolean; message: string }>(`/rentals/${id}/extension-request`, { newEndDate, note });
    return res.data;
  },
  declineExtension: async (id: number, note: string) => {
    const res = await api.post<{ success: boolean; message: string }>(`/rentals/${id}/extension-request/decline`, { note });
    return res.data;
  },
  assign: async (id: number, staffId: number | null) => {
    const res = await api.post<{ success: boolean; message: string }>(`/rentals/${id}/assign`, { staffId });
    return res.data;
  },
  cashClosings: async () => {
    const res = await api.get<{ success: boolean; data: CashClosingRow[]; unclosed: { staffId: number; staffName: string; businessDate: string }[] }>('/rentals/cash-closings');
    return res.data;
  },
  closeCash: async (date: string, countedCash: number, note?: string) => {
    const res = await api.post<{ success: boolean; message: string }>('/rentals/cash-closings', { date, countedCash, note });
    return res.data;
  },
  reviewCash: async (closingId: number, decision: 'confirm' | 'reopen', note?: string) => {
    const res = await api.post<{ success: boolean; message: string }>(`/rentals/cash-closings/${closingId}/${decision}`, { note });
    return res.data;
  },
  recordMoney: async (id: number, kind: 'Rent' | 'Refund' | 'Extra', paymentMethod: 1 | 2, reference?: string) => {
    const res = await api.post<{ success: boolean; message: string; transactionCode: string }>(`/rentals/${id}/record-money`, { kind, paymentMethod, reference });
    return res.data;
  },
  disputeSettlement: async (id: number, reason: string) => {
    const res = await api.post<{ success: boolean; message: string }>(`/rentals/${id}/dispute-settlement`, { reason });
    return res.data;
  },
  confirmDeliveryHandover: async (id: number) => {
    const res = await api.post<{ success: boolean; message: string }>(`/rentals/${id}/confirm-delivery-handover`);
    return res.data;
  },
  handoverReturn: async (id: number, data: {
    recipientName?: string;
    recipientPhone?: string;
    odometerKm: number | null;
    fuelLevelPercent: number | null;
    vehicleConditionNote?: string;
    /** Phụ phí khử mùi theo bảng phụ phí (cộng vào tiền vệ sinh) */
    deodorize?: boolean;
    /** Từng hư hỏng kèm ảnh; máy chủ tự cộng thành tiền bồi thường */
    damages?: { description: string; cost: number; photoPath: string }[];
    customerSignedOnPaper?: boolean;
    customerSignerName?: string;
    excessKm?: number;
    excessKmPenalty?: number;
    fuelShortagePercent?: number;
    fuelPenalty?: number;
    lateHours?: number;
    latePenalty?: number;
    cleaningPenalty?: number;
    damagePenalty?: number;
    totalPenalty?: number;
    depositRefundAmount?: number;
    customerMustPayAmount?: number;
    refundPaymentMethod?: number;
    notes?: string;
    finalizeNow?: boolean;
    correctionReason?: string;
    frontImageUrl?: string;
    rearImageUrl?: string;
    leftSideImageUrl?: string;
    rightSideImageUrl?: string;
    dashboardImageUrl?: string;
  }) => {
    const res = await api.post<{ success: boolean; message: string; handoverId?: number }>(`/rentals/${id}/handover-return`, data);
    return res.data;
  },
  /** Sổ quỹ trong ngày (giờ Việt Nam): nhân viên thấy phần mình ghi, quản trị viên thấy tất cả */
  cashLedger: async (date?: string) => {
    const res = await api.get<{ success: boolean; date: string; byStaff: CashLedgerStaff[]; data: CashLedgerRow[] }>('/rentals/cash-ledger', { params: { date } });
    return res.data;
  },
  confirmSettlement: async (id: number) => {
    const res = await api.post<{ success: boolean; message: string }>(`/rentals/${id}/confirm-settlement`);
    return res.data;
  },
  signContract: async (id: number, data: {
    signatureDataUrl?: string;
    citizenId?: string;
    drivingLicenseNumber?: string;
    address?: string;
    customerNotes?: string;
    feesStamp?: string;
  }) => {
    const res = await api.post<{ success: boolean; message: string; contractCode: string; signedAt: string }>(`/rentals/${id}/sign-contract`, data);
    return res.data;
  },
};

export const partnersApi = {
  getAll: async () => {
    const res = await api.get<{ success: boolean; total: number; data: any[] }>('/partners');
    return res.data;
  },
  get360Profile: async (partnerId: number) => {
    const res = await api.get<{ success: boolean; data: any }>(`/partners/${partnerId}/360`);
    return res.data;
  },
  getAllSettlements: async () => {
    const res = await api.get<{ success: boolean; total: number; data: any[] }>('/partners/all-settlements');
    return res.data;
  },
  getSettlements: async (partnerId: number) => {
    const res = await api.get<{ success: boolean; partnerName: string; data: any[] }>(`/partners/${partnerId}/settlements`);
    return res.data;
  },
  createSettlement: async (partnerId: number, data: {
    period: string; // yyyy-MM, tháng đã kết thúc
    startDate?: string;
    endDate?: string;
    deductions?: number;
    deductionBasis?: string;
    deductionVoucherRef?: string;
    advanceAmount?: number;
    advanceVoucherRef?: string;
    priorAdjustmentAmount?: number;
    disputedHoldAmount?: number;
    deductionItems?: Array<{
      vehicleId?: number;
      category: number;
      description: string;
      contractualBasis: string;
      amount: number;
      voucherReference: string;
      voucherDocumentUrl?: string;
    }>;
    notes?: string;
  }) => {
    const res = await api.post<{ success: boolean; message: string; settlementCode: string; totalRentalRevenue: number; sharedAmount: number; netPayable: number }>(`/partners/${partnerId}/create-settlement`, data);
    return res.data;
  },
  confirmSettlement: async (settlementId: number, ownerConfirmationNote?: string, ownerResponseChannel?: string) => {
    const res = await api.post<{ success: boolean; message: string }>(`/partners/settlements/${settlementId}/confirm`, { ownerConfirmationNote, ownerResponseChannel });
    return res.data;
  },
  cancelSettlement: async (settlementId: number, reason: string) => {
    const res = await api.post<{ success: boolean; message: string }>(`/partners/settlements/${settlementId}/cancel`, { reason });
    return res.data;
  },
  paySettlement: async (settlementId: number, data: { paymentMethodName?: string; receiptReference: string; paymentVoucherUrl?: string; notes?: string }) => {
    const res = await api.post<{ success: boolean; message: string; receiptCode: string; paidAt: string }>(`/partners/settlements/${settlementId}/pay`, data);
    return res.data;
  },
  getIncidents: async () => {
    const res = await api.get<{ success: boolean; total: number; data: any[] }>('/partners/incidents');
    return res.data;
  },
  createIncident: async (data: any) => {
    const res = await api.post<{ success: boolean; message: string; incidentCode: string }>('/partners/incidents', data);
    return res.data;
  },
  getDisputes: async () => {
    const res = await api.get<{ success: boolean; total: number; data: any[] }>('/partners/disputes');
    return res.data;
  },
  createDispute: async (data: any) => {
    const res = await api.post<{ success: boolean; message: string; disputeCode: string }>('/partners/disputes', data);
    return res.data;
  },
  resolveDispute: async (disputeId: number, data: { isAgreed: boolean; facilityResponse: string; resolutionMinutes: string; agreedAdjustmentNextPeriod: number }) => {
    const res = await api.put<{ success: boolean; message: string }>(`/partners/disputes/${disputeId}/resolve`, data);
    return res.data;
  },
  getGovernanceAuditLogs: async () => {
    const res = await api.get<{ success: boolean; total: number; data: any[] }>('/partners/governance-audit-logs');
    return res.data;
  },
};

export const partnerRegistrationsApi = {
  submit: async (data: any) => {
    const res = await api.post<{ success: boolean; message: string; registrationCode: string; status: string; createdAt: string }>('/partner-registrations/submit', data);
    return res.data;
  },
  checkStatus: async (code: string, phone: string) => {
    const res = await api.get<{ success: boolean; data: any }>(`/partner-registrations/status/${encodeURIComponent(code)}`, { params: { phone } });
    return res.data;
  },
  getAll: async (params?: { status?: string; search?: string }) => {
    const res = await api.get<{ success: boolean; total: number; data: any[] }>('/partner-registrations', { params });
    return res.data;
  },
  getDetail: async (id: number) => {
    const res = await api.get<{ success: boolean; data: any }>(`/partner-registrations/${id}`);
    return res.data;
  },
  assignStaff: async (id: number, staffId: number) => {
    const res = await api.put<{ success: boolean; message: string; status: string }>(`/partner-registrations/${id}/assign-staff`, { staffId });
    return res.data;
  },
  requestSupplement: async (id: number, notes: string) => {
    const res = await api.post<{ success: boolean; message: string; status: string }>(`/partner-registrations/${id}/request-supplement`, { notes });
    return res.data;
  },
  /** Tải bản scan giấy tờ của chủ xe vào kho bảo mật (JPG, PNG hoặc PDF, tối đa 10 MB) */
  uploadLegalDoc: async (id: number, kind: 'Registration' | 'Inspection' | 'Insurance' | 'Ownership', file: File) => {
    const form = new FormData();
    form.append('kind', kind);
    form.append('file', file);
    const res = await api.post<{ success: boolean; message: string }>(`/partner-registrations/${id}/legal-doc`, form, { headers: { 'Content-Type': 'multipart/form-data' } });
    return res.data;
  },
  openLegalDoc: async (id: number, kind: 'Registration' | 'Inspection' | 'Insurance' | 'Ownership') => {
    const res = await api.get<Blob>(`/partner-registrations/${id}/legal-doc/${kind}`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },
  supplementDocs: async (id: number, data: {
    inspectionExpiryDate?: string;
    insuranceExpiryDate?: string;
    confirmationNotes?: string;
  }) => {
    const res = await api.put<{ success: boolean; message: string; status: string }>(`/partner-registrations/${id}/supplement-docs`, data);
    return res.data;
  },
  scheduleInspection: async (id: number, notes: string) => {
    const res = await api.post<{ success: boolean; message: string; status: string }>(`/partner-registrations/${id}/schedule-inspection`, { notes });
    return res.data;
  },
  recordInspection: async (id: number, data: any) => {
    const res = await api.post<{ success: boolean; message: string; status: string; inspectionId: number }>(`/partner-registrations/${id}/inspection`, data);
    return res.data;
  },
  getInspections: async () => {
    const res = await api.get<{ success: boolean; total: number; data: any[] }>('/partner-registrations/inspections');
    return res.data;
  },
  createContract: async (id: number, data: any) => {
    const res = await api.post<{ success: boolean; message: string; contractId: number; contractCode: string; status: string }>(`/partner-registrations/${id}/create-contract`, data);
    return res.data;
  },
  signContract: async (id: number, signedScan: File, ownerConfirmationEvidence?: string) => {
    const form = new FormData();
    form.append('signedScan', signedScan);
    if (ownerConfirmationEvidence) form.append('ownerConfirmationEvidence', ownerConfirmationEvidence);
    const res = await api.post<{ success: boolean; message: string; status: string; contractCode: string; documentHash: string }>(
      `/partner-registrations/${id}/sign-contract`, form, { headers: { 'Content-Type': 'multipart/form-data' } });
    return res.data;
  },
  attachSignedScan: async (contractId: number, signedScan: File) => {
    const form = new FormData();
    form.append('signedScan', signedScan);
    const res = await api.post<{ success: boolean; message: string; documentHash: string }>(
      `/partner-registrations/contracts/${contractId}/signed-scan`, form, { headers: { 'Content-Type': 'multipart/form-data' } });
    return res.data;
  },
  openSignedScan: async (contractId: number) => {
    const res = await api.get<Blob>(`/partner-registrations/contracts/${contractId}/signed-scan`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },
  verifySignedScan: async (contractId: number) => {
    const res = await api.get<{ success: boolean; intact: boolean; message: string; storedHash: string; currentHash?: string }>(
      `/partner-registrations/contracts/${contractId}/verify-scan`);
    return res.data;
  },
  approve: async (id: number) => {
    const res = await api.post<{ success: boolean; message: string; vehicleId: number; licensePlate: string; partnerId: number; status: string }>(`/partner-registrations/${id}/approve`);
    return res.data;
  },
  reject: async (id: number, reason: string) => {
    const res = await api.post<{ success: boolean; message: string; status: string }>(`/partner-registrations/${id}/reject`, { reason });
    return res.data;
  },
  getContracts: async () => {
    const res = await api.get<{ success: boolean; total: number; data: any[] }>('/partner-registrations/contracts');
    return res.data;
  },
  updateContractStatus: async (contractId: number, data: { status: string; notes?: string; ownerConfirmationEvidence?: string; forceAfterFinalReconciliation?: boolean }) => {
    const res = await api.put<{ success: boolean; message: string; status: string }>(`/partner-registrations/contracts/${contractId}/status`, data);
    return res.data;
  },
  createAppendix: async (contractId: number, data: {
    title?: string;
    contentSummary: string;
    newCommissionRate?: number;
    newWeekdayRate?: number;
    newEndDate?: string;
    ownerConfirmationEvidence: string;
  }) => {
    const res = await api.post<{ success: boolean; message: string; appendixCode: string; versionNumber: number }>(`/partner-registrations/contracts/${contractId}/appendices`, data);
    return res.data;
  },
  createHandoverRecoveryAppendix: async (contractId: number, data: {
    eventType: string;
    handoverTime?: string;
    odometerKm: number;
    fuelPercent: number;
    conditionSummary: string;
    accessoriesSummary: string;
    arisingIssues?: string;
    ownerConfirmationEvidence: string;
  }) => {
    const res = await api.post<{ success: boolean; message: string; appendixCode: string; contractStatus: string }>(`/partner-registrations/contracts/${contractId}/handover-recovery`, data);
    return res.data;
  },
};

export interface RevenueMonth { year: number; month: number; company: number; partner: number }

/** Tải tệp do máy chủ trả về (CSV) bằng tên tệp máy chủ đặt */
const downloadFile = async (url: string, params: Record<string, unknown> | undefined, fallback: string) => {
  const res = await api.get<Blob>(url, { params, responseType: 'blob' });
  const name = /filename\*?=(?:UTF-8'')?"?([^";]+)/i.exec(res.headers['content-disposition'] ?? '')?.[1] ?? fallback;
  const href = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = href; a.download = decodeURIComponent(name); a.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
};

export interface DepositHeldRow {
  rentalId: number; bookingCode: string; customerName: string; customerPhone: string; licensePlate: string; status: string;
  startDate: string; endDate: string; completedAt?: string; received: number; refunded: number; deducted: number; held: number;
  overdue: boolean; daysSinceEnd: number;
}
export interface DepreciationRow {
  vehicleId: number; licensePlate: string; name: string; purchasePrice?: number; purchaseDate?: string; usefulLifeMonths: number;
  residualValue: number; accumulated: number; bookValue?: number; thisMonth: number;
}
export interface StaffPerformanceRow {
  userId: number; fullName: string; username: string; role: string; isActive: boolean; assignedRentals: number; completedRentals: number;
  medianConfirmMinutes?: number; deliveries: number; returns: number; transactions: number; amountRecorded: number; voidedTransactions: number;
  cashClosings: number; cashDifference: number; shiftHandovers: number; actions: number;
}
export interface SalesInvoiceRow {
  id: number; invoiceNo: string; issuedAt: string; rentalId: number; bookingCode: string; buyerName: string; buyerTaxCode?: string; buyerAddress?: string;
  buyerEmail?: string; description: string; amountBeforeTax: number; vatRate: number; vatAmount: number; totalAmount: number; status: 'Issued' | 'Cancelled';
  cancelledAt?: string; cancelReason?: string; issuedBy: string;
}
export interface InvoicePendingRow { id: number; bookingCode: string; completedAt?: string; customerName: string; plate: string; billable: number }

export const invoicesApi = {
  list: async (from: string, to: string) => {
    const res = await api.get<{ success: boolean; data: SalesInvoiceRow[]; pending: InvoicePendingRow[]; totals: { count: number; beforeTax: number; vat: number; total: number } }>('/invoices', { params: { from, to } });
    return res.data;
  },
  issue: async (dto: { rentalId: number; buyerName?: string; buyerTaxCode?: string; buyerAddress?: string; buyerEmail?: string; vatRate: number }) => {
    const res = await api.post<{ success: boolean; message: string; id: number; invoiceNo: string }>('/invoices', dto);
    return res.data;
  },
  cancel: async (id: number, reason: string) => {
    const res = await api.post<{ success: boolean; message: string }>(`/invoices/${id}/cancel`, { reason });
    return res.data;
  },
  exportCsv: (from: string, to: string) => downloadFile('/invoices/export', { from, to }, 'hoa-don.csv'),
};

export const reportsApi = {
  getRevenueByMonth: async () => {
    const res = await api.get<{ success: boolean; data: RevenueMonth[] }>('/reports/revenue-by-month');
    return res.data;
  },
  getBackup: async () => {
    const res = await api.get<{ success: boolean; lastAt?: string; failed: boolean; stale: boolean; mirrorConfigured: boolean; mirrorLastAt?: string; mirrorFailed: boolean }>('/reports/backup');
    return res.data;
  },
  getTransactions: async (params?: LedgerQuery & { page?: number; pageSize?: number }) => {
    const res = await api.get<{ success: boolean; total: number; page: number; pageSize: number; totals: { rentRevenue: number; feeRevenue: number; depositIn: number; depositRefunded: number; depositDeducted: number; holdingNow: number }; data: LedgerRow[] }>('/reports/transactions', { params });
    return res.data;
  },
  /** Tải tệp CSV của sổ giao dịch theo bộ lọc */
  exportTransactions: async (params?: LedgerQuery) => {
    const res = await api.get<Blob>('/reports/transactions/export', { params, responseType: 'blob' });
    const name = /filename\*?=(?:UTF-8'')?"?([^";]+)/i.exec(res.headers['content-disposition'] ?? '')?.[1] ?? 'so-giao-dich.csv';
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url; a.download = decodeURIComponent(name); a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  exportProfitLoss: (from: string, to: string) => downloadFile('/reports/profit-loss/export', { from, to }, 'lai-lo.csv'),
  exportSettlements: () => downloadFile('/reports/settlements/export', undefined, 'doi-soat-chu-xe.csv'),
  exportVehicles: () => downloadFile('/reports/vehicles/export', undefined, 'doi-xe.csv'),
  exportDepositsHeld: () => downloadFile('/reports/deposits-held/export', undefined, 'tien-coc-dang-giu.csv'),
  getDepositsHeld: async () => {
    const res = await api.get<{ success: boolean; total: number; activeTotal: number; overdueTotal: number; overdueCount: number; negative: string[]; data: DepositHeldRow[] }>('/reports/deposits-held');
    return res.data;
  },
  getDepreciation: async () => {
    const res = await api.get<{ success: boolean; data: DepreciationRow[] }>('/reports/depreciation');
    return res.data;
  },
  setDepreciation: async (vehicleId: number, dto: { purchasePrice: number | null; purchaseDate: string | null; usefulLifeMonths: number; residualValue: number }) => {
    const res = await api.put<{ success: boolean; message: string }>(`/reports/depreciation/${vehicleId}`, dto);
    return res.data;
  },
  getStaffPerformance: async (from: string, to: string) => {
    const res = await api.get<{ success: boolean; period: { from: string; to: string }; data: StaffPerformanceRow[] }>('/reports/staff-performance', { params: { from, to } });
    return res.data;
  },
  getProfitLoss: async (from: string, to: string) => {
    const res = await api.get<ProfitLoss>('/reports/profit-loss', { params: { from, to } });
    return res.data;
  },
  getAuditLogs: async (params: { from?: string; to?: string; userId?: number; action?: string; entityName?: string; entityId?: number; page?: number; pageSize?: number }) => {
    const res = await api.get<{ success: boolean; total: number; page: number; pageSize: number; actions: string[]; entities: string[]; data: AuditLogRow[] }>('/reports/audit-logs', { params });
    return res.data;
  },
  getSummary: async (range?: { from?: string; to?: string }) => {
    const res = await api.get<{
      success: boolean;
      facility: string;
      fleet: { totalVehicles: number; companyVehicles: number; partnerVehicles: number };
      orders: { pendingBookings: number; confirmedBookings: number; activeRentals: number; depositReportsWaiting: number; overdueVehicles: number; vehiclesOut: number; depositReconcileWaiting: number; noShows: number; bookingsInPeriod: number; cancelledInPeriod: number };
      financialSummary: FinancialSummary;
    }>('/reports/summary', { params: range });
    return res.data;
  },
};

export const usersApi = {
  verifyPhone: async (id: number) => (await api.post<{ success: boolean; message: string }>(`/auth/users/${id}/verify-phone`)).data,
  reviewLicense: async (id: number, approve: boolean, note?: string) => {
    const res = await api.post<{ success: boolean; message: string; drivingLicenseStatus: DrivingLicenseStatus }>(`/auth/users/${id}/license-review`, { approve, note });
    return res.data;
  },
  getAll: async () => {
    const res = await api.get<{ success: boolean; total: number; data: SystemUser[] }>('/auth/users');
    return res.data;
  },
  create: async (dto: any) => {
    const res = await api.post<{ success: boolean; message: string; data: any }>('/auth/users', dto);
    return res.data;
  },
  toggleStatus: async (id: number, reason: string) => {
    const res = await api.put<{ success: boolean; message: string; data: any }>(`/auth/users/${id}/toggle-status`, { reason });
    return res.data;
  },
  resetPassword: async (id: number, newPassword: string, reason: string) => {
    const res = await api.put<{ success: boolean; message: string }>(`/auth/users/${id}/reset-password`, { newPassword, reason });
    return res.data;
  },
  /** Đánh dấu khách: 0 bỏ đánh dấu, 1 cần lưu ý, 2 chặn đặt xe mới */
  setRisk: async (id: number, level: 0 | 1 | 2, note?: string) => {
    const res = await api.put<{ success: boolean; message: string }>(`/auth/users/${id}/risk`, { level, note });
    return res.data;
  },
  changeRole: async (id: number, role: 'Staff' | 'Admin', reason: string) => {
    const res = await api.put<{ success: boolean; message: string }>(`/auth/users/${id}/role`, { role: role === 'Admin' ? 1 : 2, reason });
    return res.data;
  },
};

export interface RentalContractRow {
  id: number; contractCode: string; status: string; signedAt?: string; closedAt?: string; signatureSha256?: string; hasSnapshot: boolean;
  customerIpAddress?: string; rentalId: number; bookingCode: string; rentalStatus: string; customerName: string; licensePlate: string;
  vehicleName: string; startDate: string; endDate: string; totalAmount: number; depositAmount: number;
}

export interface LedgerRow {
  id: number; transactionCode: string; type: string; amount: number; paymentMethod: string; referenceCode?: string; notes?: string;
  transactionTime: string; rentalId: number; bookingCode: string; licensePlate?: string; customerName: string; recordedBy?: string;
  voidedAt?: string; voidReason?: string;
}

export interface LedgerQuery { from?: string; to?: string; type?: number; staffId?: number; vehicleId?: number; includeVoided?: boolean }

export interface ProfitLoss {
  success: boolean;
  period: { from: string; to: string };
  revenue: { rent: number; fees: number; total: number };
  partnerShare: number;
  partnerDamage: number;
  expenses: { category: string; name: string; amount: number; count: number }[];
  operatingCost: number;
  depreciation: number;
  missingPurchasePrice: string[];
  profit: number;
  cash: { cashIn: number; cashOut: number; net: number; depositRefunds: number; partnerPayouts: number };
  partnerPayable: { confirmedUnpaid: number; draftSettlements: number };
  byVehicle: { vehicleId: number; licensePlate: string; name: string; partner: boolean; trips: number; revenue: number; partnerShare: number; cost: number; depreciation: number; profit: number }[];
}

export interface AuditLogRow {
  id: number; timestamp: string; action: string; entityName: string; entityId?: number; userId?: number; userName?: string; userRole?: string;
  oldValues?: string; newValues?: string; ipAddress?: string;
}

export interface ExpenseRow {
  id: number; expenseCode: string; category: string; categoryId: number; amount: number; paymentMethod: string; referenceCode: string; description: string;
  vehicleId?: number; licensePlate?: string; partnerSettlementId?: number; settlementCode?: string; maintenanceBlockId?: number;
  expenseDate: string; recordedBy?: string; voidedAt?: string; voidReason?: string;
}

/** Sổ chi của cơ sở (chỉ quản trị viên) */
export const expensesApi = {
  list: async (params: { from?: string; to?: string; category?: number; vehicleId?: number; includeVoided?: boolean }) => {
    const res = await api.get<{ success: boolean; total: number; count: number; data: ExpenseRow[] }>('/expenses', { params });
    return res.data;
  },
  create: async (dto: { category: number; amount: number; paymentMethod: number; referenceCode: string; description: string; vehicleId?: number; expenseDate?: string }) => {
    const res = await api.post<{ success: boolean; message: string }>('/expenses', dto);
    return res.data;
  },
  void: async (id: number, reason: string) => {
    const res = await api.post<{ success: boolean; message: string }>(`/expenses/${id}/void`, { reason });
    return res.data;
  },
};

/** Bản chụp lúc ký do máy chủ lưu (khoá viết hoa vì JSON gốc được băm nguyên văn) */
export interface ContractSnapshot {
  BookingCode: string; Vehicle: { LicensePlate?: string; Make?: string; Model?: string };
  StartDate: string; EndDate: string; RentalDays: number; DailyRateSnapshot: number; BaseRentalFee: number; DeliveryFee: number;
  DeliveryAddress?: string; TotalAmount: number; DepositAmount: number; SignedAtUtc: string;
  Customer: { FullName?: string; PhoneNumber?: string; CitizenId: string; DrivingLicenseNumber: string; Address: string };
  /** Bên A lúc ký; hợp đồng ký trước khi có cài đặt này thì không có */
  Facility?: {
    Name?: string; RepresentativeName?: string | null; RepresentativeTitle?: string | null; BusinessRegistration?: string | null;
    Address?: string; Hotline?: string | null;
    DepositAccount?: { BankName?: string | null; AccountNumber: string; AccountName: string } | null;
  };
}

/** Mức phí ở Điều 3 hợp đồng: đơn đã ký thì là mức lúc ký, chưa ký thì là mức hiện tại */
export interface ContractFees {
  kmLimitPerDay: number; excessKmRate: number; lateFeePerHour: number; fuelServiceFee: number;
  cleaningFeeMin: number; cleaningFeeMax: number; deodorizeFee: number; stamp: string;
}
export interface ContractContent {
  fees: ContractFees; legalBases: string[];
  success: boolean; contractCode?: string; signedAt?: string; signatureSha256?: string; intact?: boolean; snapshot?: ContractSnapshot;
  appendices?: { createdAt: string; oldEndDate: string; newEndDate: string; amount: number; channel?: string; note: string; by?: string }[];
  customer: { fullName?: string; phoneNumber?: string; citizenId?: string; drivingLicenseNumber?: string; address?: string; drivingLicenseStatus?: DrivingLicenseStatus; hasLicensePhoto?: boolean };
}

export interface MaintenanceRow {
  id: number; vehicleId: number; vehicleName: string; licensePlate: string; blockType: string; startTime: string; endTime: string;
  reason: string; description?: string; serviceProvider?: string; estimatedCost: number; actualCost: number; odometerAtService?: number;
  status: 'Scheduled' | 'InProgress' | 'Completed' | 'Cancelled'; completedAt?: string;
}

export type VehicleDocumentType = 'Inspection' | 'CivilInsurance' | 'HullInsurance';

export interface VehicleDocumentRow {
  id: number; vehicleId: number; documentType: VehicleDocumentType; documentNumber?: string; expiryDate: string; daysLeft: number;
  hasScan: boolean; note?: string; createdAt: string; voidedAt?: string; voidReason?: string;
  /** null: nhân viên nhập, chờ quản trị viên xác nhận; chưa tính là giấy tờ hợp lệ */
  verifiedAt?: string | null;
}

export const vehicleDocumentsApi = {
  getAll: async () => {
    const res = await api.get<{ success: boolean; data: VehicleDocumentRow[] }>('/vehicle-documents');
    return res.data;
  },
  add: async (dto: { vehicleId: number; documentType: number; documentNumber?: string; expiryDate: string; scan?: File | null }) => {
    const form = new FormData();
    form.append('vehicleId', String(dto.vehicleId));
    form.append('documentType', String(dto.documentType));
    form.append('expiryDate', dto.expiryDate);
    if (dto.documentNumber) form.append('documentNumber', dto.documentNumber);
    if (dto.scan) form.append('scan', dto.scan);
    const res = await api.post<{ success: boolean; message: string }>('/vehicle-documents', form, { headers: { 'Content-Type': 'multipart/form-data' } });
    return res.data;
  },
  attachScan: async (id: number, scan: File) => {
    const form = new FormData();
    form.append('scan', scan);
    const res = await api.post<{ success: boolean; message: string }>(`/vehicle-documents/${id}/scan`, form, { headers: { 'Content-Type': 'multipart/form-data' } });
    return res.data;
  },
  openScan: async (id: number) => {
    const res = await api.get<Blob>(`/vehicle-documents/${id}/scan`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },
  /** Quản trị viên xác nhận giấy tờ nhân viên nhập (đã xem bản scan); chỉ giấy đã xác nhận mới mở khoá xe */
  verify: async (id: number) => {
    const res = await api.post<{ success: boolean; message: string }>(`/vehicle-documents/${id}/verify`);
    return res.data;
  },
  voidDocument: async (id: number, reason: string) => {
    const res = await api.post<{ success: boolean; message: string }>(`/vehicle-documents/${id}/void`, { reason });
    return res.data;
  },
};

export interface RentalHistoryRow {
  id: number; action: string; timestamp: string; by?: string;
}

export interface CashLedgerStaff { recordedByStaffId: number | null; staffName: string; cashNet: number; transferNet: number; count: number }
export interface CashLedgerRow { transactionCode: string; transactionTime: string; type: string; method: string; signedAmount: number; referenceCode?: string; bookingCode?: string; recordedByStaffId?: number; staffName?: string }

export interface FollowUpRow {
  id: number; kind: 'Contact' | 'Escalation' | 'Recovery' | 'ExtensionRequest' | 'Extension' | 'AutoSettlement' | 'DisputeResolution';
  channel?: string; outcome?: string; note: string; promisedAt?: string; oldEndDate?: string; newEndDate?: string; amount?: number;
  handledAt?: string; createdAt: string; createdBy: string;
}
export interface CashClosingRow {
  id: number; staffId: number; staffName: string; businessDate: string; expectedCash: number; countedCash: number; difference: number;
  transactionCount: number; note?: string; status: 'Submitted' | 'Confirmed' | 'Reopened'; submittedAt: string; reviewedAt?: string; reviewNote?: string; reviewedBy?: string;
}

/** Bảng phụ phí của cơ sở: dùng chung cho phiếu nghiệm thu, trang hợp đồng và trang thiết lập */
export interface VehicleReviewRow {
  id: number; rating: number; comment?: string | null; createdAt: string; reviewer: string; hidden: boolean; hiddenReason?: string | null;
}
export interface RentalInvoice {
  invoiceNo: string; issuedAt: string; buyerName: string; buyerTaxCode?: string | null; buyerAddress?: string | null; buyerEmail?: string | null;
  description: string; amountBeforeTax: number; vatRate: number; vatAmount: number; totalAmount: number; bookingCode: string; vehicle?: string | null;
  seller: { name: string; address: string; businessRegistration?: string | null; hotline?: string | null };
}

export interface FacilityPolicy {
  kmLimitPerDay: number; excessKmRate: number; tankLitres: number; fuelPricePerLitre: number; fuelServiceFee: number;
  lateFeePerHour: number; cleaningFeeMin: number; cleaningFeeMax: number; deodorizeFee: number;
  damageStaffLimit?: number | null; maintenanceStaffLimit?: number | null; updatedAt?: string | null;
  depositHoldHours?: number; turnaroundHours?: number;
  settlementResponseHours?: number; noShowGraceHours?: number; overdueEscalationHours?: number; overdueContactEveryHours?: number;
  facilityName?: string; representativeName?: string | null; representativeTitle?: string | null; businessRegistration?: string | null;
  facilityAddress?: string; hotline?: string | null;
  depositBankBin?: string | null; depositBankName?: string | null; depositAccountNumber?: string | null; depositAccountName?: string | null;
  hasDepositAccount?: boolean;
}
export const settingsApi = {
  getPolicy: async () => {
    const res = await api.get<{ success: boolean; data: FacilityPolicy }>('/settings/policy');
    return res.data.data;
  },
  updatePolicy: async (p: FacilityPolicy) => {
    const res = await api.put<{ success: boolean; message: string }>('/settings/policy', p);
    return res.data;
  },
};

export interface NotificationRow {
  id: number; rentalId?: number; kind: string; title: string; body: string; createdAt: string; readAt?: string;
  emailStatus: 'None' | 'Queued' | 'Sent' | 'Failed';
}

export const notificationsApi = {
  list: async (take = 30) => {
    const res = await api.get<{ success: boolean; unread: number; data: NotificationRow[] }>('/notifications', { params: { take } });
    return res.data;
  },
  read: async (id: number) => (await api.post<{ success: boolean }>(`/notifications/${id}/read`)).data,
  readAll: async () => (await api.post<{ success: boolean; count: number }>('/notifications/read-all')).data,
};

// ===== Bàn giao ca =====
export interface HandoverSummary {
  pendingConfirmation: number; overdue: number; pickupsToday: number; returnsToday: number;
  unassigned: number; cashTransactionsToday: number; cashClosed: boolean;
}
export interface HandoverRentalOption {
  id: number; bookingCode: string; status: string; startDate: string; endDate: string; customerName: string; vehiclePlate: string;
}
export interface HandoverPreview {
  receivers: { id: number; fullName: string; role: string }[];
  rentals: HandoverRentalOption[];
  summary: HandoverSummary;
  pendingFromMe?: { id: number; handoverCode: string; toStaffName: string } | null;
  incomingPending: number;
}
export interface ShiftHandoverRow {
  id: number; handoverCode: string; fromStaffId: number; fromStaffName: string; toStaffId: number; toStaffName: string;
  note: string; summary?: HandoverSummary | null; cashClosed: boolean;
  status: 'Pending' | 'Accepted' | 'Rejected' | 'Cancelled';
  createdAt: string; respondedAt?: string; responseNote?: string;
  items: { rentalId: number; bookingCode: string; customerName: string; vehiclePlate: string; statusAtHandover: string; currentStatus: string; note?: string; transferred: boolean }[];
}

export const shiftHandoversApi = {
  preview: async () => (await api.get<{ success: boolean } & HandoverPreview>('/shift-handovers/preview')).data,
  list: async (days = 30) => (await api.get<{ success: boolean; data: ShiftHandoverRow[] }>('/shift-handovers', { params: { days } })).data,
  create: async (body: { toStaffId: number; note: string; items: { rentalId: number; note?: string }[] }) =>
    (await api.post<{ success: boolean; message: string; id: number }>('/shift-handovers', body)).data,
  accept: async (id: number, note?: string) => (await api.post<{ success: boolean; message: string }>(`/shift-handovers/${id}/accept`, { note })).data,
  reject: async (id: number, note: string) => (await api.post<{ success: boolean; message: string }>(`/shift-handovers/${id}/reject`, { note })).data,
  cancel: async (id: number) => (await api.post<{ success: boolean; message: string }>(`/shift-handovers/${id}/cancel`)).data,
};
