export type Role = 'Admin' | 'Staff' | 'Customer';
export type LicenceStatus = 'None' | 'Pending' | 'Verified' | 'Rejected';

export interface User {
  id: number;
  username: string;
  fullName: string;
  phoneNumber?: string;
  email?: string;
  role: Role;
  address?: string;
  citizenId?: string;
  dateOfBirth?: string;
  gender?: string;
  isPhoneVerified?: boolean;
  isEmailVerified?: boolean;
  drivingLicenseNumber?: string;
  drivingLicenseName?: string;
  drivingLicenseDob?: string;
  drivingLicenseClass?: string;
  drivingLicenseExpiry?: string;
  drivingLicenseFrontImageUrl?: string;
  drivingLicenseStatus?: LicenceStatus;
  refundBankName?: string;
  refundAccountNumber?: string;
  refundAccountName?: string;
  createdAt?: string;
}

export interface VehiclePhoto {
  url: string;
  group: 'exterior' | 'interior' | 'trunk' | 'damage';
  note?: string;
}

export type PhysicalStatus = 'Available' | 'Rented' | 'InMaintenance' | 'UnderRepair' | 'Decommissioned' | 'WithOwner';

export interface Vehicle {
  id: number;
  completedTrips?: number;
  licensePlate: string;
  make: string;
  model: string;
  year: number;
  color?: string;
  seats: number;
  transmission: string;
  fuelType: string;
  currentOdometerKm: number;
  fuelLevelPercent: number;
  dailyRate: number;
  requiredDeposit: number;
  ownershipType: 'Company' | 'Partner';
  physicalStatus: PhysicalStatus;
  thumbnailUrl?: string;
  photos?: VehiclePhoto[];
  featuresJson?: string;
  description?: string;
  /** Chỉ có khi hỏi kèm khoảng thời gian thuê */
  isAvailableForPeriod?: boolean;
  unavailableReason?: string;
}

export type RentalStatus = 'PendingConfirmation' | 'Confirmed' | 'Deposited' | 'InProgress' | 'Completed' | 'Cancelled' | 'Rejected';

export interface Penalty {
  excessKm: number;
  excessKmPenalty: number;
  fuelShortagePercent: number;
  fuelPenalty: number;
  lateHours: number;
  latePenalty: number;
  cleaningPenalty: number;
  damagePenalty: number;
  totalPenalty: number;
}

export interface RentalDamage { id: number; description: string; cost: number; repairQuoteRef?: string; photos: string[] }

export interface Handover {
  id: number;
  type: 'Delivery' | 'Return';
  handoverTime: string;
  recipientName?: string;
  recipientPhone?: string;
  odometerKm: number;
  fuelLevelPercent: number;
  vehicleConditionNote?: string;
  includedAccessories?: string;
  staffSignatureNote?: string;
  customerSignatureNote?: string;
  frontImageUrl?: string;
  rearImageUrl?: string;
  leftSideImageUrl?: string;
  rightSideImageUrl?: string;
  dashboardImageUrl?: string;
  penalty?: Penalty;
}

export interface Transaction {
  id: number;
  transactionCode: string;
  type: 'RentalPayment' | 'DepositPayment' | 'DepositRefund' | 'DepositDeduction' | 'ExtraFeePayment' | 'DamageCompensation';
  amount: number;
  paymentMethod: 'Cash' | 'BankTransferManual';
  referenceCode?: string;
  notes?: string;
  transactionTime: string;
}

export interface Rental {
  id: number;
  bookingCode: string;
  status: RentalStatus;
  customerId: number;
  /** Danh sách trả customerName, chi tiết trả customer.fullName: đọc qua customerOf() */
  customerName?: string;
  customerPhone?: string;
  customerPhoneVerified?: boolean;
  customerRiskLevel?: number;
  customerRiskNote?: string;
  customer?: {
    id: number;
    fullName: string;
    phoneNumber?: string;
    email?: string;
    citizenId?: string;
    drivingLicenseNumber?: string;
    drivingLicenseStatus?: LicenceStatus;
    hasLicensePhoto?: boolean;
  };
  vehicleId: number;
  vehicleName?: string;
  vehiclePlate?: string;
  vehicleThumbnail?: string;
  vehicleOdometerKm?: number;
  vehicle?: Partial<Vehicle>;
  lastVehicleReturn?: { handoverTime: string; odometerKm: number; fuelLevelPercent: number; bookingCode: string };
  lastVehicleAccessories?: string;
  startDate: string;
  endDate: string;
  deliveryMethod: 'SelfPickup' | 'DoorDelivery';
  deliveryAddress?: string;
  deliveryDistanceKm: number;
  deliveryFee: number;
  rentalDays: number;
  dailyRateSnapshot: number;
  baseRentalFee: number;
  insuranceFee?: number;
  extraServiceFee?: number;
  addOnPassengerInsurance?: boolean;
  addOnChildSeat?: boolean;
  addOnExtendedDistanceKm?: number;
  totalAmount: number;
  depositAmount: number;
  /** Hạn đặt cọc của đơn đã duyệt; quá hạn đơn tự huỷ */
  depositDueAt?: string;
  depositCashRequestedAt?: string;
  depositReportedAt?: string;
  depositReportReference?: string;
  hasDepositProof?: boolean;
  depositPaid?: boolean;
  rentPaid?: boolean;
  rentPaidAmount?: number;
  /** Khách báo đã trả tiền thuê, chờ nhân viên xác nhận */
  rentReportedAt?: string;
  rentReportedCash?: boolean;
  refundPaid?: boolean;
  extraPaid?: boolean;
  totalPenaltyAmount: number;
  depositDeductedAmount: number;
  depositRefundAmount: number;
  depositReconcilePending?: boolean;
  customerRefundBankName?: string;
  customerRefundAccountNumber?: string;
  customerRefundAccountName?: string;
  settlementDisputedAt?: string;
  settlementDisputeReason?: string;
  disputeResolvedAt?: string;
  disputeResolution?: string;
  settlementDueAt?: string;
  overdueEscalatedAt?: string;
  assignedStaffId?: number;
  assignedStaffName?: string;
  lastContactAt?: string;
  extensionRequestedTo?: string;
  customerNotes?: string;
  staffNotes?: string;
  rejectionReason?: string;
  myReviewRating?: number;
  hasInvoice?: boolean;
  returnNotifiedAt?: string;
  createdAt: string;
  confirmedAt?: string;
  depositedAt?: string;
  startedAt?: string;
  completedAt?: string;
  cancelledAt?: string;
  contract?: { id: number; contractCode: string; status: string; signedAt?: string };
  damages?: RentalDamage[];
  handovers?: Handover[];
  transactions?: Transaction[];
}

export interface FacilityPolicy {
  kmLimitPerDay: number;
  excessKmRate: number;
  tankLitres: number;
  fuelPricePerLitre: number;
  fuelServiceFee: number;
  lateFeePerHour: number;
  cleaningFeeMin: number;
  cleaningFeeMax: number;
  deodorizeFee: number;
  damageStaffLimit?: number;
  maintenanceStaffLimit?: number;
  facilityName?: string;
  representativeName?: string;
  representativeTitle?: string;
  businessRegistration?: string;
  facilityAddress?: string;
  hotline?: string;
  depositBankBin?: string;
  depositBankName?: string;
  depositAccountNumber?: string;
  depositAccountName?: string;
  hasDepositAccount: boolean;
}

export interface ContractParty {
  fullName?: string;
  phoneNumber?: string;
  citizenId?: string;
  drivingLicenseNumber?: string;
  address?: string;
  drivingLicenseStatus?: LicenceStatus;
  hasLicensePhoto?: boolean;
}

/** Bản chụp lúc ký giữ nguyên tên trường kiểu C# */
export interface ContractSnapshot {
  BookingCode: string;
  Vehicle: { LicensePlate?: string; Make?: string; Model?: string };
  StartDate: string;
  EndDate: string;
  RentalDays: number;
  DailyRateSnapshot: number;
  BaseRentalFee: number;
  DeliveryFee: number;
  DeliveryAddress?: string;
  TotalAmount: number;
  DepositAmount: number;
  Customer: { FullName?: string; PhoneNumber?: string; CitizenId?: string; DrivingLicenseNumber?: string; Address?: string };
  Facility?: {
    Name?: string;
    RepresentativeName?: string;
    RepresentativeTitle?: string;
    BusinessRegistration?: string;
    Address?: string;
    Hotline?: string;
    DepositAccount?: { BankName?: string; AccountNumber: string; AccountName: string } | null;
  };
  TypedSignature?: string;
  SignedAtUtc?: string;
}

/** Mức phí ở Điều 3 hợp đồng: đơn đã ký thì là mức lúc ký, chưa ký thì là mức hiện tại */
export interface ContractFees {
  kmLimitPerDay: number; excessKmRate: number; lateFeePerHour: number; fuelServiceFee: number;
  cleaningFeeMin: number; cleaningFeeMax: number; deodorizeFee: number; stamp: string;
}
export interface ContractContent {
  fees: ContractFees;
  legalBases: string[];
  contractCode?: string;
  signedAt?: string;
  signatureSha256?: string;
  intact?: boolean;
  snapshot?: ContractSnapshot;
  customer: ContractParty;
  appendices?: { createdAt: string; oldEndDate: string; newEndDate: string; amount: number; channel?: string; note?: string; by?: string }[];
}

export interface CancelPreview {
  awaitingReconcile: boolean;
  heldDeposit: number;
  fee: number;
  refund: number;
  rule: string;
}

export interface Invoice {
  invoiceNo: string;
  issuedAt: string;
  buyerName: string;
  buyerTaxCode?: string;
  buyerAddress?: string;
  buyerEmail?: string;
  description?: string;
  amountBeforeTax: number;
  vatRate: number;
  vatAmount: number;
  totalAmount: number;
  bookingCode: string;
  vehicle?: string;
  seller: { name?: string; address?: string; businessRegistration?: string; hotline?: string };
}

export interface AppNotification {
  id: number;
  rentalId?: number;
  kind: string;
  title: string;
  body: string;
  createdAt: string;
  readAt?: string;
}

export interface Review {
  id: number;
  rating: number;
  comment?: string;
  createdAt: string;
  reviewer?: string;
}

export interface BlockedInterval {
  start: string;
  end: string;
  reason: string;
  type: string;
}

export interface FollowUp {
  id: number;
  kind: string;
  channel?: string;
  outcome?: string;
  note?: string;
  promisedAt?: string;
  newEndDate?: string;
  amount?: number;
  createdAt: string;
  createdBy: string;
}

export interface CustomerRow extends User {
  hasLicensePhoto?: boolean;
  isActive: boolean;
  riskLevel?: number;
  riskNote?: string;
}

export interface TimelineVehicle {
  id: number;
  licensePlate: string;
  make: string;
  model: string;
  physicalStatus: PhysicalStatus;
  thumbnailUrl?: string;
  currentOdometerKm: number;
  fuelLevelPercent: number;
  seats: number;
  rentals: { id: number; bookingCode: string; customerName: string; startDate: string; endDate: string; status: RentalStatus }[];
  maintenanceBlocks: { id: number; startTime: string; endTime: string; blockType: string; reason: string; status: string }[];
}

export interface MaintenanceRow {
  id: number;
  vehicleId: number;
  vehicleName: string;
  licensePlate: string;
  blockType: 'Maintenance' | 'Repair' | 'Inspection' | 'Other';
  startTime: string;
  endTime: string;
  reason: string;
  description?: string;
  serviceProvider?: string;
  estimatedCost?: number;
  actualCost?: number;
  odometerAtService?: number;
  status: 'Scheduled' | 'InProgress' | 'Completed' | 'Cancelled';
}

export interface CashLedger {
  date: string;
  byStaff: { recordedByStaffId?: number; staffName: string; cashNet: number; transferNet: number; count: number }[];
  data: { transactionCode: string; transactionTime: string; type: Transaction['type']; method: Transaction['paymentMethod']; signedAmount: number; referenceCode?: string; bookingCode: string; recordedByStaffId?: number; staffName?: string }[];
}

export interface CashClosing {
  id: number;
  staffId: number;
  staffName: string;
  businessDate: string;
  expectedCash: number;
  countedCash: number;
  difference: number;
  transactionCount: number;
  note?: string;
  status: 'Submitted' | 'Confirmed' | 'Reopened';
  submittedAt: string;
  reviewNote?: string;
  reviewedBy?: string;
}

export interface ShiftSummary {
  pendingConfirmation: number;
  overdue: number;
  pickupsToday: number;
  returnsToday: number;
  unassigned: number;
  cashTransactionsToday: number;
  cashClosed: boolean;
}

export interface ShiftPreview {
  receivers: { id: number; fullName: string; role: Role }[];
  rentals: { id: number; bookingCode: string; status: RentalStatus; startDate: string; endDate: string; customerName: string; vehiclePlate: string }[];
  summary: ShiftSummary;
  pendingFromMe?: { id: number; handoverCode: string; toStaffName: string };
  incomingPending: number;
}

export interface ShiftHandover {
  id: number;
  handoverCode: string;
  fromStaffId: number;
  fromStaffName: string;
  toStaffId: number;
  toStaffName: string;
  note: string;
  cashClosed: boolean;
  status: 'Pending' | 'Accepted' | 'Rejected' | 'Cancelled';
  createdAt: string;
  respondedAt?: string;
  responseNote?: string;
  items: { rentalId: number; bookingCode: string; customerName: string; vehiclePlate: string; currentStatus: string; note?: string; transferred: boolean }[];
}
