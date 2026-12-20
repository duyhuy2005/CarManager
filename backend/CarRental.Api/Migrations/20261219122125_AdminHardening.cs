using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CarRental.Api.Migrations
{
    /// <inheritdoc />
    public partial class AdminHardening : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Partners_CitizenIdLookup",
                table: "Partners");

            migrationBuilder.AddColumn<bool>(
                name: "MustChangePassword",
                table: "Users",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateIndex(
                name: "UX_Partners_CitizenIdLookup",
                table: "Partners",
                column: "CitizenIdLookup",
                unique: true,
                filter: "[CitizenIdLookup] IS NOT NULL");

            // Mã đăng nhập quản trị là loại mã thứ ba
            migrationBuilder.Sql("ALTER TABLE [UserTokens] DROP CONSTRAINT [CK_UserTokens_Values];");
            migrationBuilder.Sql("ALTER TABLE [UserTokens] ADD CONSTRAINT [CK_UserTokens_Values] CHECK ([Purpose] IN (1, 2, 3) AND [FailedAttempts] >= 0 AND [ExpiresAt] > [CreatedAt]);");

            // Trạng thái chỉ nhận giá trị có trong mã
            migrationBuilder.Sql("ALTER TABLE [PartnerRegistrations] ADD CONSTRAINT [CK_PartnerRegistrations_Status] CHECK ([Status] BETWEEN 1 AND 10);");
            migrationBuilder.Sql("ALTER TABLE [RentalContracts] ADD CONSTRAINT [CK_RentalContracts_Status] CHECK ([Status] BETWEEN 1 AND 4);");
            migrationBuilder.Sql("ALTER TABLE [PartnerDisputeRecords] ADD CONSTRAINT [CK_PartnerDisputeRecords_Status] CHECK ([Status] BETWEEN 1 AND 4 AND [DisputedAmount] >= 0);");
            migrationBuilder.Sql("ALTER TABLE [VehicleInspectionRecords] ADD CONSTRAINT [CK_VehicleInspectionRecords_Result] CHECK ([Result] BETWEEN 1 AND 3);");
            // Đã chi phải có ngày chi và số chứng từ; đã huỷ phải có ngày huỷ
            migrationBuilder.Sql("ALTER TABLE [PartnerSettlements] ADD CONSTRAINT [CK_PartnerSettlements_Paid] CHECK ([Status] <> 3 OR ([PaidAt] IS NOT NULL AND [PaymentReceiptReference] IS NOT NULL));");
            migrationBuilder.Sql("ALTER TABLE [PartnerSettlements] ADD CONSTRAINT [CK_PartnerSettlements_Cancelled] CHECK ([Status] <> 4 OR [CancelledAt] IS NOT NULL);");

            // Sổ thu chi: chỉ thêm dòng mới hoặc huỷ một lần (điền ba cột huỷ). Không xoá, không sửa số tiền,
            // dòng đã huỷ không đổi gì nữa. Chặn cả khi sửa thẳng bằng SQL, không chỉ trong mã.
            migrationBuilder.Sql(@"
CREATE TRIGGER [TR_FinancialTransactions_Immutable] ON [FinancialTransactions] AFTER UPDATE, DELETE AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM inserted) AND EXISTS (SELECT 1 FROM deleted)
        THROW 51010, N'Giao dịch đã ghi sổ không được xoá. Dùng chức năng huỷ giao dịch kèm lý do.', 1;
    IF EXISTS (SELECT 1 FROM deleted WHERE [VoidedAt] IS NOT NULL)
        THROW 51011, N'Giao dịch đã huỷ không được sửa.', 1;
    IF EXISTS (
        SELECT [Id], [TransactionCode], [RentalId], [TransactionType], [Amount], [PaymentMethod], [ReferenceCode], [Notes], [RecordedByStaffId], [TransactionTime], [CreatedAt] FROM inserted
        EXCEPT
        SELECT [Id], [TransactionCode], [RentalId], [TransactionType], [Amount], [PaymentMethod], [ReferenceCode], [Notes], [RecordedByStaffId], [TransactionTime], [CreatedAt] FROM deleted)
        THROW 51012, N'Giao dịch đã ghi sổ chỉ được huỷ, không được sửa nội dung.', 1;
END");
            migrationBuilder.Sql(@"
CREATE TRIGGER [TR_OperatingExpenses_Immutable] ON [OperatingExpenses] AFTER UPDATE, DELETE AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM inserted) AND EXISTS (SELECT 1 FROM deleted)
        THROW 51013, N'Khoản chi đã ghi sổ không được xoá. Dùng chức năng huỷ khoản chi kèm lý do.', 1;
    IF EXISTS (SELECT 1 FROM deleted WHERE [VoidedAt] IS NOT NULL)
        THROW 51014, N'Khoản chi đã huỷ không được sửa.', 1;
    IF EXISTS (
        SELECT [Id], [ExpenseCode], [Category], [Amount], [PaymentMethod], [ReferenceCode], [Description], [VehicleId], [PartnerSettlementId], [MaintenanceBlockId], [ExpenseDate], [RecordedByUserId], [CreatedAt] FROM inserted
        EXCEPT
        SELECT [Id], [ExpenseCode], [Category], [Amount], [PaymentMethod], [ReferenceCode], [Description], [VehicleId], [PartnerSettlementId], [MaintenanceBlockId], [ExpenseDate], [RecordedByUserId], [CreatedAt] FROM deleted)
        THROW 51015, N'Khoản chi đã ghi sổ chỉ được huỷ, không được sửa nội dung.', 1;
END");

            // Bảng đối soát chủ xe: dự thảo sửa tự do; đã chốt thì khoá số tiền và chỉ đi tiếp sang Đã chi hoặc Huỷ;
            // đã chi, đã huỷ thì khoá cả phiếu, trừ dấu kết chuyển số âm sang kỳ sau (CarryForwardAppliedInId).
            migrationBuilder.Sql(@"
CREATE TRIGGER [TR_PartnerSettlements_Locked] ON [PartnerSettlements] AFTER UPDATE, DELETE AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM inserted) AND EXISTS (SELECT 1 FROM deleted WHERE [Status] <> 1)
        THROW 51020, N'Chỉ xoá được bảng đối soát còn dự thảo.', 1;
    IF EXISTS (SELECT 1 FROM deleted d JOIN inserted i ON i.[Id] = d.[Id]
               WHERE (d.[Status] = 2 AND i.[Status] NOT IN (2, 3, 4)) OR (d.[Status] IN (3, 4) AND i.[Status] <> d.[Status]))
        THROW 51021, N'Bảng đối soát đã chốt không quay lại được trạng thái trước.', 1;
    IF EXISTS (
        SELECT [Id], [SettlementCode], [PartnerId], [PeriodStartDate], [PeriodEndDate], [TotalRentalRevenue], [RevenueShareRate], [SharedAmount], [Deductions], [NetPayableAmount],
               [AdvanceAmount], [PriorAdjustmentAmount], [DisputedHoldAmount], [CarryForwardAmount], [DamageCompensationAmount], [CreatedByUserId], [ConfirmedByAdminId], [CalculationSnapshotJson], [CreatedAt]
        FROM inserted WHERE [Id] IN (SELECT [Id] FROM deleted WHERE [Status] <> 1)
        EXCEPT
        SELECT [Id], [SettlementCode], [PartnerId], [PeriodStartDate], [PeriodEndDate], [TotalRentalRevenue], [RevenueShareRate], [SharedAmount], [Deductions], [NetPayableAmount],
               [AdvanceAmount], [PriorAdjustmentAmount], [DisputedHoldAmount], [CarryForwardAmount], [DamageCompensationAmount], [CreatedByUserId], [ConfirmedByAdminId], [CalculationSnapshotJson], [CreatedAt]
        FROM deleted WHERE [Status] <> 1)
        THROW 51022, N'Số liệu bảng đối soát đã chốt không được sửa. Điều chỉnh ở kỳ sau.', 1;
    IF EXISTS (
        SELECT [Id], [Status], [PaidAt], [PaidByStaffId], [PaymentReceiptReference], [Notes], [IsLocked], [SentToOwnerAt], [FeedbackDeadlineAt], [OwnerConfirmationNote],
               [PaymentMethodName], [PaymentVoucherUrl], [CancelledAt], [CancellationReason], [OwnerResponseChannel], [OwnerRespondedAt]
        FROM inserted WHERE [Id] IN (SELECT [Id] FROM deleted WHERE [Status] IN (3, 4))
        EXCEPT
        SELECT [Id], [Status], [PaidAt], [PaidByStaffId], [PaymentReceiptReference], [Notes], [IsLocked], [SentToOwnerAt], [FeedbackDeadlineAt], [OwnerConfirmationNote],
               [PaymentMethodName], [PaymentVoucherUrl], [CancelledAt], [CancellationReason], [OwnerResponseChannel], [OwnerRespondedAt]
        FROM deleted WHERE [Status] IN (3, 4))
        THROW 51023, N'Bảng đối soát đã chi hoặc đã huỷ không được sửa.', 1;
END");

            // Dòng chi tiết và khoản khấu trừ của bảng đã chi, đã huỷ cũng bị khoá
            migrationBuilder.Sql(@"
CREATE TRIGGER [TR_PartnerSettlementDetails_Locked] ON [PartnerSettlementDetails] AFTER INSERT, UPDATE, DELETE AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (SELECT 1 FROM (SELECT [SettlementId] FROM inserted UNION SELECT [SettlementId] FROM deleted) x
               JOIN [PartnerSettlements] s ON s.[Id] = x.[SettlementId] WHERE s.[Status] = 3)
        THROW 51024, N'Chi tiết của bảng đối soát đã chi không được thay đổi.', 1;
    IF EXISTS (SELECT 1 FROM inserted x JOIN [PartnerSettlements] s ON s.[Id] = x.[SettlementId] WHERE s.[Status] <> 1)
        THROW 51025, N'Chỉ thêm, sửa chi tiết khi bảng đối soát còn dự thảo.', 1;
END");
            migrationBuilder.Sql(@"
CREATE TRIGGER [TR_PartnerSettlementDeductions_Locked] ON [PartnerSettlementDeductions] AFTER INSERT, UPDATE, DELETE AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (SELECT 1 FROM (SELECT [SettlementId] FROM inserted UNION SELECT [SettlementId] FROM deleted) x
               JOIN [PartnerSettlements] s ON s.[Id] = x.[SettlementId] WHERE s.[Status] IN (3, 4))
        THROW 51026, N'Khoản khấu trừ của bảng đối soát đã chi hoặc đã huỷ không được thay đổi.', 1;
END");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            foreach (var t in new[] { "TR_PartnerSettlementDeductions_Locked", "TR_PartnerSettlementDetails_Locked", "TR_PartnerSettlements_Locked", "TR_OperatingExpenses_Immutable", "TR_FinancialTransactions_Immutable" })
                migrationBuilder.Sql($"DROP TRIGGER IF EXISTS [{t}];");
            foreach (var (table, ck) in new[] { ("PartnerSettlements", "CK_PartnerSettlements_Cancelled"), ("PartnerSettlements", "CK_PartnerSettlements_Paid"),
                ("VehicleInspectionRecords", "CK_VehicleInspectionRecords_Result"), ("PartnerDisputeRecords", "CK_PartnerDisputeRecords_Status"),
                ("RentalContracts", "CK_RentalContracts_Status"), ("PartnerRegistrations", "CK_PartnerRegistrations_Status") })
                migrationBuilder.Sql($"ALTER TABLE [{table}] DROP CONSTRAINT [{ck}];");
            migrationBuilder.Sql("DELETE FROM [UserTokens] WHERE [Purpose] = 3;");
            migrationBuilder.Sql("ALTER TABLE [UserTokens] DROP CONSTRAINT [CK_UserTokens_Values];");
            migrationBuilder.Sql("ALTER TABLE [UserTokens] ADD CONSTRAINT [CK_UserTokens_Values] CHECK ([Purpose] IN (1, 2) AND [FailedAttempts] >= 0 AND [ExpiresAt] > [CreatedAt]);");

            migrationBuilder.DropIndex(
                name: "UX_Partners_CitizenIdLookup",
                table: "Partners");

            migrationBuilder.DropColumn(
                name: "MustChangePassword",
                table: "Users");

            migrationBuilder.CreateIndex(
                name: "IX_Partners_CitizenIdLookup",
                table: "Partners",
                column: "CitizenIdLookup");
        }
    }
}
