using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CarRental.Api.Migrations
{
    /// <inheritdoc />
    /// <summary>
    /// Các quy tắc nằm ngoài mô hình EF: CHECK, chỉ mục có điều kiện, trigger và khoá ngoại tới người thao tác.
    /// Mỗi câu lệnh đều kiểm tra tồn tại trước, nên chạy được trên cả CSDL mới lẫn CSDL cũ đã có sẵn.
    /// </summary>
    public partial class SchemaRules : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Chỉ mục nghiệp vụ (duy nhất có điều kiện, chỉ mục báo cáo)
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'UX_CashShiftClosings_StaffDay' AND object_id = OBJECT_ID('CashShiftClosings')) CREATE UNIQUE INDEX [UX_CashShiftClosings_StaffDay] ON [CashShiftClosings] ([StaffId], [BusinessDate]) WHERE ([Status] IN ((1), (2)));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Notifications_EmailQueue' AND object_id = OBJECT_ID('Notifications')) CREATE INDEX [IX_Notifications_EmailQueue] ON [Notifications] ([CreatedAt]) WHERE ([EmailStatus]=(1));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Notifications_Rental_Kind' AND object_id = OBJECT_ID('Notifications')) CREATE INDEX [IX_Notifications_Rental_Kind] ON [Notifications] ([RentalId], [Kind]);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'UX_Users_Email' AND object_id = OBJECT_ID('Users')) CREATE UNIQUE INDEX [UX_Users_Email] ON [Users] ([Email]) WHERE ([Email] IS NOT NULL);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'UX_Users_CitizenId' AND object_id = OBJECT_ID('Users')) CREATE UNIQUE INDEX [UX_Users_CitizenId] ON [Users] ([CitizenId]) WHERE ([CitizenId] IS NOT NULL);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'UX_Users_DrivingLicenseNumber' AND object_id = OBJECT_ID('Users')) CREATE UNIQUE INDEX [UX_Users_DrivingLicenseNumber] ON [Users] ([DrivingLicenseNumber]) WHERE ([DrivingLicenseNumber] IS NOT NULL);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'UX_Users_Phone' AND object_id = OBJECT_ID('Users')) CREATE UNIQUE INDEX [UX_Users_Phone] ON [Users] ([PhoneNumber]) WHERE ([PhoneNumber] IS NOT NULL);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'UX_PartnerSettlements_PaymentRef' AND object_id = OBJECT_ID('PartnerSettlements')) CREATE UNIQUE INDEX [UX_PartnerSettlements_PaymentRef] ON [PartnerSettlements] ([PaymentReceiptReference]) WHERE ([PaymentReceiptReference] IS NOT NULL);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_PartnerContracts_Status' AND object_id = OBJECT_ID('PartnerContracts')) CREATE INDEX [IX_PartnerContracts_Status] ON [PartnerContracts] ([Status]);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'UX_PartnerContracts_ActiveVehicle' AND object_id = OBJECT_ID('PartnerContracts')) CREATE UNIQUE INDEX [UX_PartnerContracts_ActiveVehicle] ON [PartnerContracts] ([VehicleId]) WHERE ([VehicleId] IS NOT NULL AND [Status]=(2));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Rentals_Status_CreatedAt' AND object_id = OBJECT_ID('Rentals')) CREATE INDEX [IX_Rentals_Status_CreatedAt] ON [Rentals] ([Status], [CreatedAt]);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_FinancialTransactions_TransactionTime' AND object_id = OBJECT_ID('FinancialTransactions')) CREATE INDEX [IX_FinancialTransactions_TransactionTime] ON [FinancialTransactions] ([TransactionTime]) INCLUDE ([TransactionType], [Amount]);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'UX_FinancialTransactions_OncePerRental' AND object_id = OBJECT_ID('FinancialTransactions')) CREATE UNIQUE INDEX [UX_FinancialTransactions_OncePerRental] ON [FinancialTransactions] ([RentalId], [TransactionType]) WHERE (([TransactionType] IN ((2), (3), (4))) AND [VoidedAt] IS NULL);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'UX_Handover_RentalType' AND object_id = OBJECT_ID('VehicleHandoverRecords')) CREATE UNIQUE INDEX [UX_Handover_RentalType] ON [VehicleHandoverRecords] ([RentalId], [HandoverType]);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'UX_OperatingExpenses_Code' AND object_id = OBJECT_ID('OperatingExpenses')) CREATE UNIQUE INDEX [UX_OperatingExpenses_Code] ON [OperatingExpenses] ([ExpenseCode]);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'UX_OperatingExpenses_Settlement' AND object_id = OBJECT_ID('OperatingExpenses')) CREATE UNIQUE INDEX [UX_OperatingExpenses_Settlement] ON [OperatingExpenses] ([PartnerSettlementId]) WHERE ([PartnerSettlementId] IS NOT NULL AND [VoidedAt] IS NULL);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'UX_OperatingExpenses_Block' AND object_id = OBJECT_ID('OperatingExpenses')) CREATE UNIQUE INDEX [UX_OperatingExpenses_Block] ON [OperatingExpenses] ([MaintenanceBlockId]) WHERE ([MaintenanceBlockId] IS NOT NULL AND [VoidedAt] IS NULL);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_OperatingExpenses_Date' AND object_id = OBJECT_ID('OperatingExpenses')) CREATE INDEX [IX_OperatingExpenses_Date] ON [OperatingExpenses] ([ExpenseDate]) INCLUDE ([Category], [Amount], [VehicleId], [VoidedAt]);");

            // Khoá ngoại tới người thao tác, không có điều hướng trong mô hình
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_OperatingExpenses_VoidedBy') ALTER TABLE [OperatingExpenses] WITH CHECK ADD CONSTRAINT [FK_OperatingExpenses_VoidedBy] FOREIGN KEY ([VoidedByUserId]) REFERENCES [Users] ([Id]);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_FinancialTransactions_VoidedBy') ALTER TABLE [FinancialTransactions] WITH CHECK ADD CONSTRAINT [FK_FinancialTransactions_VoidedBy] FOREIGN KEY ([VoidedByUserId]) REFERENCES [Users] ([Id]);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_RentalContracts_PrintedByStaffId') ALTER TABLE [RentalContracts] WITH CHECK ADD CONSTRAINT [FK_RentalContracts_PrintedByStaffId] FOREIGN KEY ([PrintedByStaffId]) REFERENCES [Users] ([Id]);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_Rentals_DisputeResolvedBy') ALTER TABLE [Rentals] WITH CHECK ADD CONSTRAINT [FK_Rentals_DisputeResolvedBy] FOREIGN KEY ([DisputeResolvedByUserId]) REFERENCES [Users] ([Id]);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_PartnerSettlementDeductions_CreatedByUserId') ALTER TABLE [PartnerSettlementDeductions] WITH CHECK ADD CONSTRAINT [FK_PartnerSettlementDeductions_CreatedByUserId] FOREIGN KEY ([CreatedByUserId]) REFERENCES [Users] ([Id]);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_PartnerVehicleIncidents_CreatedByUserId') ALTER TABLE [PartnerVehicleIncidents] WITH CHECK ADD CONSTRAINT [FK_PartnerVehicleIncidents_CreatedByUserId] FOREIGN KEY ([CreatedByUserId]) REFERENCES [Users] ([Id]);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_PartnerDisputeRecords_HandledByAdminId') ALTER TABLE [PartnerDisputeRecords] WITH CHECK ADD CONSTRAINT [FK_PartnerDisputeRecords_HandledByAdminId] FOREIGN KEY ([HandledByAdminId]) REFERENCES [Users] ([Id]);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_VehicleDocuments_CreatedByUserId') ALTER TABLE [VehicleDocuments] WITH CHECK ADD CONSTRAINT [FK_VehicleDocuments_CreatedByUserId] FOREIGN KEY ([CreatedByUserId]) REFERENCES [Users] ([Id]);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_FacilityPolicies_Users') ALTER TABLE [FacilityPolicies] WITH CHECK ADD CONSTRAINT [FK_FacilityPolicies_Users] FOREIGN KEY ([UpdatedByUserId]) REFERENCES [Users] ([Id]);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_VehicleDocuments_VerifiedBy') ALTER TABLE [VehicleDocuments] WITH CHECK ADD CONSTRAINT [FK_VehicleDocuments_VerifiedBy] FOREIGN KEY ([VerifiedByUserId]) REFERENCES [Users] ([Id]);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_PartnerSettlements_CarryForwardAppliedInId') ALTER TABLE [PartnerSettlements] WITH CHECK ADD CONSTRAINT [FK_PartnerSettlements_CarryForwardAppliedInId] FOREIGN KEY ([CarryForwardAppliedInId]) REFERENCES [PartnerSettlements] ([Id]);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_PartnerContracts_PreviousContractId') ALTER TABLE [PartnerContracts] WITH CHECK ADD CONSTRAINT [FK_PartnerContracts_PreviousContractId] FOREIGN KEY ([PreviousContractId]) REFERENCES [PartnerContracts] ([Id]);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_PartnerRegistrations_PartnerContractId') ALTER TABLE [PartnerRegistrations] WITH CHECK ADD CONSTRAINT [FK_PartnerRegistrations_PartnerContractId] FOREIGN KEY ([PartnerContractId]) REFERENCES [PartnerContracts] ([Id]);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_OperatingExpenses_Blocks') ALTER TABLE [OperatingExpenses] WITH CHECK ADD CONSTRAINT [FK_OperatingExpenses_Blocks] FOREIGN KEY ([MaintenanceBlockId]) REFERENCES [VehicleBlockedSchedules] ([Id]);");

            // Ràng buộc CHECK cho số liệu và trạng thái
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_OperatingExpenses_Values') ALTER TABLE [OperatingExpenses] WITH CHECK ADD CONSTRAINT [CK_OperatingExpenses_Values] CHECK ([Amount]>(0) AND ([Category]=(9) OR [Category]=(6) OR [Category]=(5) OR [Category]=(4) OR [Category]=(3) OR [Category]=(2) OR [Category]=(1)) AND ([PaymentMethod]=(2) OR [PaymentMethod]=(1)) AND len([ReferenceCode])>=(3) AND len([Description])>=(5));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_OperatingExpenses_Payout') ALTER TABLE [OperatingExpenses] WITH CHECK ADD CONSTRAINT [CK_OperatingExpenses_Payout] CHECK ([Category]=(5) AND [PartnerSettlementId] IS NOT NULL OR [Category]<>(5) AND [PartnerSettlementId] IS NULL);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_OperatingExpenses_Void') ALTER TABLE [OperatingExpenses] WITH CHECK ADD CONSTRAINT [CK_OperatingExpenses_Void] CHECK ([VoidedAt] IS NULL AND [VoidedByUserId] IS NULL AND [VoidReason] IS NULL OR [VoidedAt] IS NOT NULL AND [VoidedByUserId] IS NOT NULL AND len([VoidReason])>=(10));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_Rentals_Time') ALTER TABLE [Rentals] WITH CHECK ADD CONSTRAINT [CK_Rentals_Time] CHECK ([EndDate]>[StartDate] AND [RentalDays]>=(1));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_Rentals_Status') ALTER TABLE [Rentals] WITH CHECK ADD CONSTRAINT [CK_Rentals_Status] CHECK ([Status]>=(1) AND [Status]<=(7));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_Rentals_Fees') ALTER TABLE [Rentals] WITH CHECK ADD CONSTRAINT [CK_Rentals_Fees] CHECK ([DailyRateSnapshot]>=(0) AND [BaseRentalFee]>=(0) AND [DeliveryFee]>=(0) AND [InsuranceFee]>=(0) AND [DiscountAmount]>=(0) AND [TotalAmount]>=(0) AND [TotalPenaltyAmount]>=(0));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_Rentals_Deposit') ALTER TABLE [Rentals] WITH CHECK ADD CONSTRAINT [CK_Rentals_Deposit] CHECK ([DepositAmount]>=(0) AND [DepositRefundAmount]>=(0) AND [DepositDeductedAmount]>=(0) AND ([DepositRefundAmount]+[DepositDeductedAmount])<=[DepositAmount]);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_Rentals_Share') ALTER TABLE [Rentals] WITH CHECK ADD CONSTRAINT [CK_Rentals_Share] CHECK ([PartnerShareAmount]>=(0) AND [CompanyShareAmount]>=(0) AND ([PartnerCommissionRateSnapshot] IS NULL OR [PartnerCommissionRateSnapshot]>=(0) AND [PartnerCommissionRateSnapshot]<=(100)) AND ([CancelFeeRate]>=(0) AND [CancelFeeRate]<=(1)));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_FinancialTransactions_Amount') ALTER TABLE [FinancialTransactions] WITH CHECK ADD CONSTRAINT [CK_FinancialTransactions_Amount] CHECK ([Amount]>(0));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_FinancialTransactions_Type') ALTER TABLE [FinancialTransactions] WITH CHECK ADD CONSTRAINT [CK_FinancialTransactions_Type] CHECK ([TransactionType]>=(1) AND [TransactionType]<=(6) AND ([PaymentMethod]=(2) OR [PaymentMethod]=(1)));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_FinancialTransactions_Void') ALTER TABLE [FinancialTransactions] WITH CHECK ADD CONSTRAINT [CK_FinancialTransactions_Void] CHECK ([VoidedAt] IS NULL AND [VoidedByUserId] IS NULL AND [VoidReason] IS NULL OR [VoidedAt] IS NOT NULL AND [VoidedByUserId] IS NOT NULL AND len([VoidReason])>=(10));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_FacilityPolicies_Operations') ALTER TABLE [FacilityPolicies] WITH CHECK ADD CONSTRAINT [CK_FacilityPolicies_Operations] CHECK ([SettlementResponseHours]>=(12) AND [SettlementResponseHours]<=(168) AND ([NoShowGraceHours]>=(1) AND [NoShowGraceHours]<=(48)) AND ([OverdueEscalationHours]>=(2) AND [OverdueEscalationHours]<=(168)) AND ([OverdueContactEveryHours]>=(2) AND [OverdueContactEveryHours]<=(48)));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_Rentals_Dispute') ALTER TABLE [Rentals] WITH CHECK ADD CONSTRAINT [CK_Rentals_Dispute] CHECK ([DisputeResolvedAt] IS NULL AND [DisputeResolvedByUserId] IS NULL AND [DisputeResolution] IS NULL OR [DisputeResolvedAt] IS NOT NULL AND [DisputeResolvedByUserId] IS NOT NULL AND len([DisputeResolution])>=(15) AND [SettlementDisputedAt] IS NOT NULL);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_RentalFollowUps_Values') ALTER TABLE [RentalFollowUps] WITH CHECK ADD CONSTRAINT [CK_RentalFollowUps_Values] CHECK ([Kind]>=(1) AND [Kind]<=(7) AND len([Note])>=(5) AND ([Kind]<>(1) OR [Channel] IS NOT NULL AND ([Outcome]='Promised' OR [Outcome]='Refused' OR [Outcome]='NoAnswer' OR [Outcome]='Reached')) AND (NOT ([Kind]=(5) OR [Kind]=(4)) OR [NewEndDate] IS NOT NULL) AND ([Kind]<>(5) OR [OldEndDate] IS NOT NULL AND [NewEndDate]>[OldEndDate] AND [Amount]>=(0)) AND ([Kind]=(6) OR [CreatedByUserId] IS NOT NULL));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_CashShiftClosings_Values') ALTER TABLE [CashShiftClosings] WITH CHECK ADD CONSTRAINT [CK_CashShiftClosings_Values] CHECK ([CountedCash]>=(0) AND [Difference]=([CountedCash]-[ExpectedCash]) AND [TransactionCount]>=(0) AND ([Status]=(3) OR [Status]=(2) OR [Status]=(1)) AND ([Difference]=(0) OR len([Note])>=(10)) AND ([Status]=(1) AND [ReviewedByUserId] IS NULL AND [ReviewedAt] IS NULL OR ([Status]=(3) OR [Status]=(2)) AND [ReviewedByUserId] IS NOT NULL AND [ReviewedAt] IS NOT NULL) AND ([Status]<>(3) OR len([ReviewNote])>=(10)) AND ([ReviewedByUserId] IS NULL OR [ReviewedByUserId]<>[StaffId]));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_Users_LicenseStatus') ALTER TABLE [Users] WITH CHECK ADD CONSTRAINT [CK_Users_LicenseStatus] CHECK ([DrivingLicenseStatus]=N'Từ chối' OR [DrivingLicenseStatus]=N'Đã xác thực' OR [DrivingLicenseStatus]=N'Chờ duyệt' OR [DrivingLicenseStatus]=N'Chưa xác thực');");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_Notifications_Values') ALTER TABLE [Notifications] WITH CHECK ADD CONSTRAINT [CK_Notifications_Values] CHECK ([EmailStatus]>=(0) AND [EmailStatus]<=(3) AND ([EmailAttempts]>=(0) AND [EmailAttempts]<=(10)) AND len([Title])>(0) AND len([Body])>(0) AND ([ReadAt] IS NULL OR [ReadAt]>=[CreatedAt]) AND ([EmailStatus]=(2) AND [EmailedAt] IS NOT NULL OR [EmailStatus]<>(2) AND [EmailedAt] IS NULL));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_Users_Role') ALTER TABLE [Users] WITH CHECK ADD CONSTRAINT [CK_Users_Role] CHECK ([Role]>=(1) AND [Role]<=(3));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_Rentals_ServiceMode') ALTER TABLE [Rentals] WITH CHECK ADD CONSTRAINT [CK_Rentals_ServiceMode] CHECK ([ServiceMode]='WithDriver' OR [ServiceMode]='SelfDrive');");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_Rentals_ExtraFee') ALTER TABLE [Rentals] WITH CHECK ADD CONSTRAINT [CK_Rentals_ExtraFee] CHECK ([ExtraServiceFee]>=(0) AND [AddOnExtendedDistanceKm]>=(0) AND [DeliveryDistanceKm]>=(0));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_Rentals_DeliveryMethod') ALTER TABLE [Rentals] WITH CHECK ADD CONSTRAINT [CK_Rentals_DeliveryMethod] CHECK ([DeliveryMethod]=(2) OR [DeliveryMethod]=(1));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_Vehicles_Status') ALTER TABLE [Vehicles] WITH CHECK ADD CONSTRAINT [CK_Vehicles_Status] CHECK ([PhysicalStatus]>=(1) AND [PhysicalStatus]<=(6) AND ([OwnershipType]=(2) OR [OwnershipType]=(1)));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_Handover_Values') ALTER TABLE [VehicleHandoverRecords] WITH CHECK ADD CONSTRAINT [CK_Handover_Values] CHECK (([HandoverType]=(2) OR [HandoverType]=(1)) AND [OdometerKm]>=(0) AND ([FuelLevelPercent]>=(0) AND [FuelLevelPercent]<=(100)));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_PartnerContracts_Rates') ALTER TABLE [PartnerContracts] WITH CHECK ADD CONSTRAINT [CK_PartnerContracts_Rates] CHECK ([CommissionRate]>=(0) AND [CommissionRate]<=(100) AND ([CommissionRate]+[CompanyRate])=(100));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_PartnerContracts_Dates') ALTER TABLE [PartnerContracts] WITH CHECK ADD CONSTRAINT [CK_PartnerContracts_Dates] CHECK ([EndDate]>[StartDate]);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_PartnerSettlements_Period') ALTER TABLE [PartnerSettlements] WITH CHECK ADD CONSTRAINT [CK_PartnerSettlements_Period] CHECK ([PeriodEndDate]>=[PeriodStartDate] AND ([Status]>=(1) AND [Status]<=(4)));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_PartnerIncidents_Status') ALTER TABLE [PartnerVehicleIncidents] WITH CHECK ADD CONSTRAINT [CK_PartnerIncidents_Status] CHECK ([Status]='Resolved' OR [Status]='Investigating' OR [Status]='Open');");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_VehicleDamages_Values') ALTER TABLE [VehicleDamages] WITH CHECK ADD CONSTRAINT [CK_VehicleDamages_Values] CHECK ([SeverityLevel]>=(1) AND [SeverityLevel]<=(3) AND ([Status]>=(1) AND [Status]<=(4)) AND [EstimatedRepairCost]>=(0) AND [ActualRepairCost]>=(0) AND [CompensationChargedToCustomer]>=(0));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_FacilityPolicies_Single') ALTER TABLE [FacilityPolicies] WITH CHECK ADD CONSTRAINT [CK_FacilityPolicies_Single] CHECK ([Id]=(1));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_FacilityPolicies_Values') ALTER TABLE [FacilityPolicies] WITH CHECK ADD CONSTRAINT [CK_FacilityPolicies_Values] CHECK ([KmLimitPerDay]>=(50) AND [KmLimitPerDay]<=(2000) AND ([TankLitres]>=(20) AND [TankLitres]<=(150)) AND [ExcessKmRate]>=(0) AND [FuelPricePerLitre]>=(0) AND [FuelServiceFee]>=(0) AND [LateFeePerHour]>=(0) AND [CleaningFeeMin]>=(0) AND [CleaningFeeMax]>=[CleaningFeeMin] AND [DeodorizeFee]>=(0) AND [DamageStaffLimit]>=(0) AND [MaintenanceStaffLimit]>=(0));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_Vehicles_Odometer') ALTER TABLE [Vehicles] WITH CHECK ADD CONSTRAINT [CK_Vehicles_Odometer] CHECK ([CurrentOdometerKm]>=(0));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_Vehicles_Fuel') ALTER TABLE [Vehicles] WITH CHECK ADD CONSTRAINT [CK_Vehicles_Fuel] CHECK ([FuelLevelPercent]>=(0) AND [FuelLevelPercent]<=(100));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_Vehicles_Money') ALTER TABLE [Vehicles] WITH CHECK ADD CONSTRAINT [CK_Vehicles_Money] CHECK ([DailyRate]>(0) AND [RequiredDeposit]>=(0));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_Vehicles_YearSeats') ALTER TABLE [Vehicles] WITH CHECK ADD CONSTRAINT [CK_Vehicles_YearSeats] CHECK ([Year]>=(1990) AND [Year]<=(2100) AND ([Seats]>=(2) AND [Seats]<=(50)));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_BlockedSchedules_Time') ALTER TABLE [VehicleBlockedSchedules] WITH CHECK ADD CONSTRAINT [CK_BlockedSchedules_Time] CHECK ([EndTime]>[StartTime]);");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_BlockedSchedules_Cost') ALTER TABLE [VehicleBlockedSchedules] WITH CHECK ADD CONSTRAINT [CK_BlockedSchedules_Cost] CHECK ([EstimatedCost]>=(0) AND [ActualCost]>=(0));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_PartnerSettlements_Amounts') ALTER TABLE [PartnerSettlements] WITH CHECK ADD CONSTRAINT [CK_PartnerSettlements_Amounts] CHECK ([TotalRentalRevenue]>=(0) AND [SharedAmount]>=(0) AND [Deductions]>=(0) AND [AdvanceAmount]>=(0) AND [DisputedHoldAmount]>=(0) AND [DamageCompensationAmount]>=(0) AND [NetPayableAmount]>=(0) AND [CarryForwardAmount]<=(0) AND ([RevenueShareRate]>=(0) AND [RevenueShareRate]<=(100)));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_PartnerSettlementDeductions_Amount') ALTER TABLE [PartnerSettlementDeductions] WITH CHECK ADD CONSTRAINT [CK_PartnerSettlementDeductions_Amount] CHECK ([Amount]>(0) OR [Category]=(7));");
            migrationBuilder.Sql(@"IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_VehicleDocuments_Type') ALTER TABLE [VehicleDocuments] WITH CHECK ADD CONSTRAINT [CK_VehicleDocuments_Type] CHECK ([DocumentType]=(3) OR [DocumentType]=(2) OR [DocumentType]=(1));");

            // Trigger: chống trùng lịch, luồng trạng thái đơn, nhật ký chỉ ghi thêm
            migrationBuilder.Sql(@"IF OBJECT_ID('TR_Rentals_NoOverlap', 'TR') IS NULL EXEC(N'CREATE   TRIGGER [TR_Rentals_NoOverlap] ON [Rentals] AFTER INSERT, UPDATE AS
BEGIN
    SET NOCOUNT ON;
    IF NOT (UPDATE([Status]) OR UPDATE([VehicleId]) OR UPDATE([StartDate]) OR UPDATE([EndDate])) RETURN;
    IF EXISTS (
        SELECT 1 FROM inserted i
        JOIN [Rentals] r WITH (READCOMMITTEDLOCK) ON r.[VehicleId] = i.[VehicleId] AND r.[Id] <> i.[Id]
            AND r.[StartDate] < i.[EndDate] AND i.[StartDate] < r.[EndDate]
        WHERE i.[Status] IN (2, 3, 4) AND r.[Status] IN (2, 3, 4))
        THROW 51001, N''Xe đã có đơn khác giữ lịch trong khoảng thời gian này.'', 1;
    IF EXISTS (
        SELECT 1 FROM inserted i
        JOIN [VehicleBlockedSchedules] b WITH (READCOMMITTEDLOCK) ON b.[VehicleId] = i.[VehicleId]
            AND b.[StartTime] < i.[EndDate] AND i.[StartDate] < b.[EndTime]
        WHERE i.[Status] IN (2, 3) AND b.[Status] IN (1, 2))
        THROW 51002, N''Xe có lịch bảo dưỡng hoặc sửa chữa trong khoảng thời gian này.'', 1;
END');");
            migrationBuilder.Sql(@"IF OBJECT_ID('TR_RentalFollowUps_AppendOnly', 'TR') IS NULL EXEC(N'CREATE TRIGGER [TR_RentalFollowUps_AppendOnly] ON [RentalFollowUps] AFTER DELETE AS BEGIN RAISERROR(N''Nhật ký xử lý đơn không được xoá.'', 16, 1); ROLLBACK TRANSACTION; END');");
            migrationBuilder.Sql(@"IF OBJECT_ID('TR_Rentals_StatusFlow', 'TR') IS NULL EXEC(N'CREATE TRIGGER [TR_Rentals_StatusFlow] ON [Rentals] AFTER UPDATE AS
BEGIN
    SET NOCOUNT ON;
    IF UPDATE([Status]) AND EXISTS (
        SELECT 1 FROM inserted i JOIN deleted d ON d.[Id] = i.[Id]
        WHERE i.[Status] <> d.[Status] AND NOT (
               (d.[Status] = 1 AND i.[Status] IN (2, 6, 7))
            OR (d.[Status] = 2 AND i.[Status] IN (3, 6, 7))
            OR (d.[Status] = 3 AND i.[Status] IN (2, 4, 6))
            OR (d.[Status] = 4 AND i.[Status] = 5)))
    BEGIN
        RAISERROR(N''Chuyển trạng thái đơn thuê không hợp lệ (ví dụ nhảy từ chờ duyệt sang hoàn tất, hoặc mở lại đơn đã đóng).'', 16, 1);
        ROLLBACK TRANSACTION;
    END
END');");
            migrationBuilder.Sql(@"IF OBJECT_ID('TR_PartnerSettlements_NoOverlap', 'TR') IS NULL EXEC(N'CREATE   TRIGGER [TR_PartnerSettlements_NoOverlap] ON [PartnerSettlements] AFTER INSERT, UPDATE AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (
        SELECT 1 FROM inserted i
        JOIN [PartnerSettlements] s WITH (READCOMMITTEDLOCK) ON s.[PartnerId] = i.[PartnerId] AND s.[Id] <> i.[Id]
            AND s.[PeriodStartDate] <= i.[PeriodEndDate] AND i.[PeriodStartDate] <= s.[PeriodEndDate]
        WHERE i.[Status] <> 4 AND s.[Status] <> 4)
        THROW 51003, N''Chủ xe đã có bảng kết toán khác trùng kỳ.'', 1;
END');");
            migrationBuilder.Sql(@"IF OBJECT_ID('TR_AuditLogs_AppendOnly', 'TR') IS NULL EXEC(N'CREATE   TRIGGER [TR_AuditLogs_AppendOnly] ON [AuditLogs] AFTER UPDATE, DELETE AS
BEGIN
    SET NOCOUNT ON;
    THROW 51004, N''Nhật ký thao tác không được sửa hoặc xoá.'', 1;
END');");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"IF OBJECT_ID('TR_AuditLogs_AppendOnly', 'TR') IS NOT NULL DROP TRIGGER [TR_AuditLogs_AppendOnly];");
            migrationBuilder.Sql(@"IF OBJECT_ID('TR_PartnerSettlements_NoOverlap', 'TR') IS NOT NULL DROP TRIGGER [TR_PartnerSettlements_NoOverlap];");
            migrationBuilder.Sql(@"IF OBJECT_ID('TR_Rentals_StatusFlow', 'TR') IS NOT NULL DROP TRIGGER [TR_Rentals_StatusFlow];");
            migrationBuilder.Sql(@"IF OBJECT_ID('TR_RentalFollowUps_AppendOnly', 'TR') IS NOT NULL DROP TRIGGER [TR_RentalFollowUps_AppendOnly];");
            migrationBuilder.Sql(@"IF OBJECT_ID('TR_Rentals_NoOverlap', 'TR') IS NOT NULL DROP TRIGGER [TR_Rentals_NoOverlap];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_VehicleDocuments_Type') IS NOT NULL ALTER TABLE [VehicleDocuments] DROP CONSTRAINT [CK_VehicleDocuments_Type];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_PartnerSettlementDeductions_Amount') IS NOT NULL ALTER TABLE [PartnerSettlementDeductions] DROP CONSTRAINT [CK_PartnerSettlementDeductions_Amount];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_PartnerSettlements_Amounts') IS NOT NULL ALTER TABLE [PartnerSettlements] DROP CONSTRAINT [CK_PartnerSettlements_Amounts];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_BlockedSchedules_Cost') IS NOT NULL ALTER TABLE [VehicleBlockedSchedules] DROP CONSTRAINT [CK_BlockedSchedules_Cost];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_BlockedSchedules_Time') IS NOT NULL ALTER TABLE [VehicleBlockedSchedules] DROP CONSTRAINT [CK_BlockedSchedules_Time];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_Vehicles_YearSeats') IS NOT NULL ALTER TABLE [Vehicles] DROP CONSTRAINT [CK_Vehicles_YearSeats];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_Vehicles_Money') IS NOT NULL ALTER TABLE [Vehicles] DROP CONSTRAINT [CK_Vehicles_Money];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_Vehicles_Fuel') IS NOT NULL ALTER TABLE [Vehicles] DROP CONSTRAINT [CK_Vehicles_Fuel];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_Vehicles_Odometer') IS NOT NULL ALTER TABLE [Vehicles] DROP CONSTRAINT [CK_Vehicles_Odometer];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_FacilityPolicies_Values') IS NOT NULL ALTER TABLE [FacilityPolicies] DROP CONSTRAINT [CK_FacilityPolicies_Values];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_FacilityPolicies_Single') IS NOT NULL ALTER TABLE [FacilityPolicies] DROP CONSTRAINT [CK_FacilityPolicies_Single];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_VehicleDamages_Values') IS NOT NULL ALTER TABLE [VehicleDamages] DROP CONSTRAINT [CK_VehicleDamages_Values];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_PartnerIncidents_Status') IS NOT NULL ALTER TABLE [PartnerVehicleIncidents] DROP CONSTRAINT [CK_PartnerIncidents_Status];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_PartnerSettlements_Period') IS NOT NULL ALTER TABLE [PartnerSettlements] DROP CONSTRAINT [CK_PartnerSettlements_Period];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_PartnerContracts_Dates') IS NOT NULL ALTER TABLE [PartnerContracts] DROP CONSTRAINT [CK_PartnerContracts_Dates];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_PartnerContracts_Rates') IS NOT NULL ALTER TABLE [PartnerContracts] DROP CONSTRAINT [CK_PartnerContracts_Rates];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_Handover_Values') IS NOT NULL ALTER TABLE [VehicleHandoverRecords] DROP CONSTRAINT [CK_Handover_Values];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_Vehicles_Status') IS NOT NULL ALTER TABLE [Vehicles] DROP CONSTRAINT [CK_Vehicles_Status];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_Rentals_DeliveryMethod') IS NOT NULL ALTER TABLE [Rentals] DROP CONSTRAINT [CK_Rentals_DeliveryMethod];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_Rentals_ExtraFee') IS NOT NULL ALTER TABLE [Rentals] DROP CONSTRAINT [CK_Rentals_ExtraFee];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_Rentals_ServiceMode') IS NOT NULL ALTER TABLE [Rentals] DROP CONSTRAINT [CK_Rentals_ServiceMode];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_Users_Role') IS NOT NULL ALTER TABLE [Users] DROP CONSTRAINT [CK_Users_Role];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_Notifications_Values') IS NOT NULL ALTER TABLE [Notifications] DROP CONSTRAINT [CK_Notifications_Values];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_Users_LicenseStatus') IS NOT NULL ALTER TABLE [Users] DROP CONSTRAINT [CK_Users_LicenseStatus];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_CashShiftClosings_Values') IS NOT NULL ALTER TABLE [CashShiftClosings] DROP CONSTRAINT [CK_CashShiftClosings_Values];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_RentalFollowUps_Values') IS NOT NULL ALTER TABLE [RentalFollowUps] DROP CONSTRAINT [CK_RentalFollowUps_Values];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_Rentals_Dispute') IS NOT NULL ALTER TABLE [Rentals] DROP CONSTRAINT [CK_Rentals_Dispute];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_FacilityPolicies_Operations') IS NOT NULL ALTER TABLE [FacilityPolicies] DROP CONSTRAINT [CK_FacilityPolicies_Operations];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_FinancialTransactions_Void') IS NOT NULL ALTER TABLE [FinancialTransactions] DROP CONSTRAINT [CK_FinancialTransactions_Void];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_FinancialTransactions_Type') IS NOT NULL ALTER TABLE [FinancialTransactions] DROP CONSTRAINT [CK_FinancialTransactions_Type];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_FinancialTransactions_Amount') IS NOT NULL ALTER TABLE [FinancialTransactions] DROP CONSTRAINT [CK_FinancialTransactions_Amount];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_Rentals_Share') IS NOT NULL ALTER TABLE [Rentals] DROP CONSTRAINT [CK_Rentals_Share];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_Rentals_Deposit') IS NOT NULL ALTER TABLE [Rentals] DROP CONSTRAINT [CK_Rentals_Deposit];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_Rentals_Fees') IS NOT NULL ALTER TABLE [Rentals] DROP CONSTRAINT [CK_Rentals_Fees];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_Rentals_Status') IS NOT NULL ALTER TABLE [Rentals] DROP CONSTRAINT [CK_Rentals_Status];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_Rentals_Time') IS NOT NULL ALTER TABLE [Rentals] DROP CONSTRAINT [CK_Rentals_Time];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_OperatingExpenses_Void') IS NOT NULL ALTER TABLE [OperatingExpenses] DROP CONSTRAINT [CK_OperatingExpenses_Void];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_OperatingExpenses_Payout') IS NOT NULL ALTER TABLE [OperatingExpenses] DROP CONSTRAINT [CK_OperatingExpenses_Payout];");
            migrationBuilder.Sql(@"IF OBJECT_ID('CK_OperatingExpenses_Values') IS NOT NULL ALTER TABLE [OperatingExpenses] DROP CONSTRAINT [CK_OperatingExpenses_Values];");
            migrationBuilder.Sql(@"IF OBJECT_ID('FK_OperatingExpenses_Blocks') IS NOT NULL ALTER TABLE [OperatingExpenses] DROP CONSTRAINT [FK_OperatingExpenses_Blocks];");
            migrationBuilder.Sql(@"IF OBJECT_ID('FK_PartnerRegistrations_PartnerContractId') IS NOT NULL ALTER TABLE [PartnerRegistrations] DROP CONSTRAINT [FK_PartnerRegistrations_PartnerContractId];");
            migrationBuilder.Sql(@"IF OBJECT_ID('FK_PartnerContracts_PreviousContractId') IS NOT NULL ALTER TABLE [PartnerContracts] DROP CONSTRAINT [FK_PartnerContracts_PreviousContractId];");
            migrationBuilder.Sql(@"IF OBJECT_ID('FK_PartnerSettlements_CarryForwardAppliedInId') IS NOT NULL ALTER TABLE [PartnerSettlements] DROP CONSTRAINT [FK_PartnerSettlements_CarryForwardAppliedInId];");
            migrationBuilder.Sql(@"IF OBJECT_ID('FK_VehicleDocuments_VerifiedBy') IS NOT NULL ALTER TABLE [VehicleDocuments] DROP CONSTRAINT [FK_VehicleDocuments_VerifiedBy];");
            migrationBuilder.Sql(@"IF OBJECT_ID('FK_FacilityPolicies_Users') IS NOT NULL ALTER TABLE [FacilityPolicies] DROP CONSTRAINT [FK_FacilityPolicies_Users];");
            migrationBuilder.Sql(@"IF OBJECT_ID('FK_VehicleDocuments_CreatedByUserId') IS NOT NULL ALTER TABLE [VehicleDocuments] DROP CONSTRAINT [FK_VehicleDocuments_CreatedByUserId];");
            migrationBuilder.Sql(@"IF OBJECT_ID('FK_PartnerDisputeRecords_HandledByAdminId') IS NOT NULL ALTER TABLE [PartnerDisputeRecords] DROP CONSTRAINT [FK_PartnerDisputeRecords_HandledByAdminId];");
            migrationBuilder.Sql(@"IF OBJECT_ID('FK_PartnerVehicleIncidents_CreatedByUserId') IS NOT NULL ALTER TABLE [PartnerVehicleIncidents] DROP CONSTRAINT [FK_PartnerVehicleIncidents_CreatedByUserId];");
            migrationBuilder.Sql(@"IF OBJECT_ID('FK_PartnerSettlementDeductions_CreatedByUserId') IS NOT NULL ALTER TABLE [PartnerSettlementDeductions] DROP CONSTRAINT [FK_PartnerSettlementDeductions_CreatedByUserId];");
            migrationBuilder.Sql(@"IF OBJECT_ID('FK_Rentals_DisputeResolvedBy') IS NOT NULL ALTER TABLE [Rentals] DROP CONSTRAINT [FK_Rentals_DisputeResolvedBy];");
            migrationBuilder.Sql(@"IF OBJECT_ID('FK_RentalContracts_PrintedByStaffId') IS NOT NULL ALTER TABLE [RentalContracts] DROP CONSTRAINT [FK_RentalContracts_PrintedByStaffId];");
            migrationBuilder.Sql(@"IF OBJECT_ID('FK_FinancialTransactions_VoidedBy') IS NOT NULL ALTER TABLE [FinancialTransactions] DROP CONSTRAINT [FK_FinancialTransactions_VoidedBy];");
            migrationBuilder.Sql(@"IF OBJECT_ID('FK_OperatingExpenses_VoidedBy') IS NOT NULL ALTER TABLE [OperatingExpenses] DROP CONSTRAINT [FK_OperatingExpenses_VoidedBy];");
            migrationBuilder.Sql(@"IF EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_OperatingExpenses_Date' AND object_id = OBJECT_ID('OperatingExpenses')) DROP INDEX [IX_OperatingExpenses_Date] ON [OperatingExpenses];");
            migrationBuilder.Sql(@"IF EXISTS (SELECT * FROM sys.indexes WHERE name = 'UX_OperatingExpenses_Block' AND object_id = OBJECT_ID('OperatingExpenses')) DROP INDEX [UX_OperatingExpenses_Block] ON [OperatingExpenses];");
            migrationBuilder.Sql(@"IF EXISTS (SELECT * FROM sys.indexes WHERE name = 'UX_OperatingExpenses_Settlement' AND object_id = OBJECT_ID('OperatingExpenses')) DROP INDEX [UX_OperatingExpenses_Settlement] ON [OperatingExpenses];");
            migrationBuilder.Sql(@"IF EXISTS (SELECT * FROM sys.indexes WHERE name = 'UX_OperatingExpenses_Code' AND object_id = OBJECT_ID('OperatingExpenses')) DROP INDEX [UX_OperatingExpenses_Code] ON [OperatingExpenses];");
            migrationBuilder.Sql(@"IF EXISTS (SELECT * FROM sys.indexes WHERE name = 'UX_Handover_RentalType' AND object_id = OBJECT_ID('VehicleHandoverRecords')) DROP INDEX [UX_Handover_RentalType] ON [VehicleHandoverRecords];");
            migrationBuilder.Sql(@"IF EXISTS (SELECT * FROM sys.indexes WHERE name = 'UX_FinancialTransactions_OncePerRental' AND object_id = OBJECT_ID('FinancialTransactions')) DROP INDEX [UX_FinancialTransactions_OncePerRental] ON [FinancialTransactions];");
            migrationBuilder.Sql(@"IF EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_FinancialTransactions_TransactionTime' AND object_id = OBJECT_ID('FinancialTransactions')) DROP INDEX [IX_FinancialTransactions_TransactionTime] ON [FinancialTransactions];");
            migrationBuilder.Sql(@"IF EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Rentals_Status_CreatedAt' AND object_id = OBJECT_ID('Rentals')) DROP INDEX [IX_Rentals_Status_CreatedAt] ON [Rentals];");
            migrationBuilder.Sql(@"IF EXISTS (SELECT * FROM sys.indexes WHERE name = 'UX_PartnerContracts_ActiveVehicle' AND object_id = OBJECT_ID('PartnerContracts')) DROP INDEX [UX_PartnerContracts_ActiveVehicle] ON [PartnerContracts];");
            migrationBuilder.Sql(@"IF EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_PartnerContracts_Status' AND object_id = OBJECT_ID('PartnerContracts')) DROP INDEX [IX_PartnerContracts_Status] ON [PartnerContracts];");
            migrationBuilder.Sql(@"IF EXISTS (SELECT * FROM sys.indexes WHERE name = 'UX_PartnerSettlements_PaymentRef' AND object_id = OBJECT_ID('PartnerSettlements')) DROP INDEX [UX_PartnerSettlements_PaymentRef] ON [PartnerSettlements];");
            migrationBuilder.Sql(@"IF EXISTS (SELECT * FROM sys.indexes WHERE name = 'UX_Users_Phone' AND object_id = OBJECT_ID('Users')) DROP INDEX [UX_Users_Phone] ON [Users];");
            migrationBuilder.Sql(@"IF EXISTS (SELECT * FROM sys.indexes WHERE name = 'UX_Users_DrivingLicenseNumber' AND object_id = OBJECT_ID('Users')) DROP INDEX [UX_Users_DrivingLicenseNumber] ON [Users];");
            migrationBuilder.Sql(@"IF EXISTS (SELECT * FROM sys.indexes WHERE name = 'UX_Users_CitizenId' AND object_id = OBJECT_ID('Users')) DROP INDEX [UX_Users_CitizenId] ON [Users];");
            migrationBuilder.Sql(@"IF EXISTS (SELECT * FROM sys.indexes WHERE name = 'UX_Users_Email' AND object_id = OBJECT_ID('Users')) DROP INDEX [UX_Users_Email] ON [Users];");
            migrationBuilder.Sql(@"IF EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Notifications_Rental_Kind' AND object_id = OBJECT_ID('Notifications')) DROP INDEX [IX_Notifications_Rental_Kind] ON [Notifications];");
            migrationBuilder.Sql(@"IF EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Notifications_EmailQueue' AND object_id = OBJECT_ID('Notifications')) DROP INDEX [IX_Notifications_EmailQueue] ON [Notifications];");
            migrationBuilder.Sql(@"IF EXISTS (SELECT * FROM sys.indexes WHERE name = 'UX_CashShiftClosings_StaffDay' AND object_id = OBJECT_ID('CashShiftClosings')) DROP INDEX [UX_CashShiftClosings_StaffDay] ON [CashShiftClosings];");
        }
    }
}
