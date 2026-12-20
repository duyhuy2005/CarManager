using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CarRental.Api.Migrations
{
    /// <inheritdoc />
    /// <summary>
    /// Tách bảng Rentals (58 cột) thành Rentals và ba bảng 1-1 cùng khoá Id: RentalCharges (giao xe, dịch vụ thêm),
    /// RentalSettlements (cọc, phạt, quyết toán, khiếu nại), RentalPartnerShares (chia doanh thu chủ xe).
    /// Dữ liệu được chép sang trước khi bỏ cột; Down chép ngược lại.
    /// </summary>
    public partial class SplitRentals : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // 1. Ba bảng 1-1 cùng khoá Id với Rentals

            migrationBuilder.CreateTable(
                name: "RentalCharges",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false),
                    DeliveryAddress = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: true),
                    DeliveryDistanceKm = table.Column<decimal>(type: "decimal(6,2)", precision: 6, scale: 2, nullable: false),
                    DeliveryFee = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    AddOnPassengerInsurance = table.Column<bool>(type: "bit", nullable: false),
                    AddOnChildSeat = table.Column<bool>(type: "bit", nullable: false),
                    AddOnExtendedDistanceKm = table.Column<int>(type: "int", nullable: false),
                    InsuranceFee = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    ExtraServiceFee = table.Column<decimal>(type: "decimal(18,2)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RentalCharges", x => x.Id);
                    table.ForeignKey(
                        name: "FK_RentalCharges_Rentals_Id",
                        column: x => x.Id,
                        principalTable: "Rentals",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "RentalPartnerShares",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false),
                    IsPartnerVehicle = table.Column<bool>(type: "bit", nullable: false),
                    PartnerCommissionRateSnapshot = table.Column<decimal>(type: "decimal(5,2)", precision: 5, scale: 2, nullable: true),
                    PartnerShareAmount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    CompanyShareAmount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    IsSettledWithPartner = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RentalPartnerShares", x => x.Id);
                    table.ForeignKey(
                        name: "FK_RentalPartnerShares_Rentals_Id",
                        column: x => x.Id,
                        principalTable: "Rentals",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "RentalSettlements",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false),
                    DepositAmount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    TotalPenaltyAmount = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    DepositRefundAmount = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    DepositDeductedAmount = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    IsDepositRefunded = table.Column<bool>(type: "bit", nullable: false),
                    DepositReportedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    DepositReportReference = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    DepositReconcilePending = table.Column<bool>(type: "bit", nullable: false),
                    CancelFeeRate = table.Column<decimal>(type: "decimal(5,4)", nullable: false),
                    SettlementDueAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    SettlementDisputedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    SettlementDisputeReason = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    DisputeResolvedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    DisputeResolvedByUserId = table.Column<int>(type: "int", nullable: true),
                    DisputeResolution = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    ReturnNotifiedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    OverdueEscalatedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RentalSettlements", x => x.Id);
                    table.ForeignKey(
                        name: "FK_RentalSettlements_Rentals_Id",
                        column: x => x.Id,
                        principalTable: "Rentals",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            // 2. Chép dữ liệu đang có sang bảng mới trước khi bỏ cột

            migrationBuilder.Sql(@"INSERT INTO [RentalCharges] ([Id], [DeliveryAddress], [DeliveryDistanceKm], [DeliveryFee], [AddOnPassengerInsurance], [AddOnChildSeat], [AddOnExtendedDistanceKm], [InsuranceFee], [ExtraServiceFee]) SELECT [Id], [DeliveryAddress], [DeliveryDistanceKm], [DeliveryFee], [AddOnPassengerInsurance], [AddOnChildSeat], [AddOnExtendedDistanceKm], [InsuranceFee], [ExtraServiceFee] FROM [Rentals];");

            migrationBuilder.Sql(@"INSERT INTO [RentalSettlements] ([Id], [DepositAmount], [TotalPenaltyAmount], [DepositRefundAmount], [DepositDeductedAmount], [IsDepositRefunded], [DepositReportedAt], [DepositReportReference], [DepositReconcilePending], [CancelFeeRate], [SettlementDueAt], [SettlementDisputedAt], [SettlementDisputeReason], [DisputeResolvedAt], [DisputeResolvedByUserId], [DisputeResolution], [ReturnNotifiedAt], [OverdueEscalatedAt]) SELECT [Id], [DepositAmount], [TotalPenaltyAmount], [DepositRefundAmount], [DepositDeductedAmount], [IsDepositRefunded], [DepositReportedAt], [DepositReportReference], [DepositReconcilePending], [CancelFeeRate], [SettlementDueAt], [SettlementDisputedAt], [SettlementDisputeReason], [DisputeResolvedAt], [DisputeResolvedByUserId], [DisputeResolution], [ReturnNotifiedAt], [OverdueEscalatedAt] FROM [Rentals];");

            migrationBuilder.Sql(@"INSERT INTO [RentalPartnerShares] ([Id], [IsPartnerVehicle], [PartnerCommissionRateSnapshot], [PartnerShareAmount], [CompanyShareAmount], [IsSettledWithPartner]) SELECT [Id], [IsPartnerVehicle], [PartnerCommissionRateSnapshot], [PartnerShareAmount], [CompanyShareAmount], [IsSettledWithPartner] FROM [Rentals];");

            // 3. Gỡ ràng buộc cũ trên các cột sắp chuyển đi

            migrationBuilder.Sql(@"IF OBJECT_ID('CK_Rentals_Fees') IS NOT NULL ALTER TABLE [Rentals] DROP CONSTRAINT [CK_Rentals_Fees];
IF OBJECT_ID('CK_Rentals_Deposit') IS NOT NULL ALTER TABLE [Rentals] DROP CONSTRAINT [CK_Rentals_Deposit];
IF OBJECT_ID('CK_Rentals_Share') IS NOT NULL ALTER TABLE [Rentals] DROP CONSTRAINT [CK_Rentals_Share];
IF OBJECT_ID('CK_Rentals_Dispute') IS NOT NULL ALTER TABLE [Rentals] DROP CONSTRAINT [CK_Rentals_Dispute];
IF OBJECT_ID('CK_Rentals_ExtraFee') IS NOT NULL ALTER TABLE [Rentals] DROP CONSTRAINT [CK_Rentals_ExtraFee];
IF OBJECT_ID('FK_Rentals_DisputeResolvedBy') IS NOT NULL ALTER TABLE [Rentals] DROP CONSTRAINT [FK_Rentals_DisputeResolvedBy];");

            // 4. Bỏ cột đã chuyển, cùng DiscountAmount và PromoCode chưa từng dùng

            migrationBuilder.DropColumn(
                name: "AddOnChildSeat",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "AddOnExtendedDistanceKm",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "AddOnPassengerInsurance",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "CancelFeeRate",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "CompanyShareAmount",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "DeliveryAddress",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "DeliveryDistanceKm",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "DeliveryFee",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "DepositAmount",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "DepositDeductedAmount",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "DepositReconcilePending",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "DepositRefundAmount",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "DepositReportReference",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "DepositReportedAt",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "DiscountAmount",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "DisputeResolution",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "DisputeResolvedAt",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "DisputeResolvedByUserId",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "ExtraServiceFee",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "InsuranceFee",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "IsDepositRefunded",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "IsPartnerVehicle",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "IsSettledWithPartner",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "OverdueEscalatedAt",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "PartnerCommissionRateSnapshot",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "PartnerShareAmount",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "PromoCode",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "ReturnNotifiedAt",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "SettlementDisputeReason",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "SettlementDisputedAt",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "SettlementDueAt",
                table: "Rentals");

            migrationBuilder.DropColumn(
                name: "TotalPenaltyAmount",
                table: "Rentals");

            // 5. Ràng buộc theo bảng mới

            migrationBuilder.Sql(@"ALTER TABLE [Rentals] WITH CHECK ADD CONSTRAINT [CK_Rentals_Fees] CHECK ([DailyRateSnapshot] >= 0 AND [BaseRentalFee] >= 0 AND [TotalAmount] >= 0);");

            migrationBuilder.Sql(@"ALTER TABLE [RentalCharges] WITH CHECK ADD CONSTRAINT [CK_RentalCharges_Values] CHECK ([DeliveryFee] >= 0 AND [InsuranceFee] >= 0 AND [ExtraServiceFee] >= 0 AND [AddOnExtendedDistanceKm] >= 0 AND [DeliveryDistanceKm] >= 0);");

            migrationBuilder.Sql(@"ALTER TABLE [RentalSettlements] WITH CHECK ADD CONSTRAINT [CK_RentalSettlements_Deposit] CHECK ([DepositAmount] >= 0 AND [DepositRefundAmount] >= 0 AND [DepositDeductedAmount] >= 0 AND [DepositRefundAmount] + [DepositDeductedAmount] <= [DepositAmount] AND [TotalPenaltyAmount] >= 0 AND [CancelFeeRate] BETWEEN 0 AND 1);");

            migrationBuilder.Sql(@"ALTER TABLE [RentalSettlements] WITH CHECK ADD CONSTRAINT [CK_RentalSettlements_Dispute] CHECK (([DisputeResolvedAt] IS NULL AND [DisputeResolvedByUserId] IS NULL AND [DisputeResolution] IS NULL) OR ([DisputeResolvedAt] IS NOT NULL AND [DisputeResolvedByUserId] IS NOT NULL AND LEN([DisputeResolution]) >= 15 AND [SettlementDisputedAt] IS NOT NULL));");

            migrationBuilder.Sql(@"ALTER TABLE [RentalSettlements] WITH CHECK ADD CONSTRAINT [FK_RentalSettlements_DisputeResolvedBy] FOREIGN KEY ([DisputeResolvedByUserId]) REFERENCES [Users] ([Id]);");

            migrationBuilder.Sql(@"ALTER TABLE [RentalPartnerShares] WITH CHECK ADD CONSTRAINT [CK_RentalPartnerShares_Values] CHECK ([PartnerShareAmount] >= 0 AND [CompanyShareAmount] >= 0 AND ([PartnerCommissionRateSnapshot] IS NULL OR [PartnerCommissionRateSnapshot] BETWEEN 0 AND 100));");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "AddOnChildSeat",
                table: "Rentals",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<int>(
                name: "AddOnExtendedDistanceKm",
                table: "Rentals",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<bool>(
                name: "AddOnPassengerInsurance",
                table: "Rentals",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<decimal>(
                name: "CancelFeeRate",
                table: "Rentals",
                type: "decimal(5,4)",
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<decimal>(
                name: "CompanyShareAmount",
                table: "Rentals",
                type: "decimal(18,2)",
                precision: 18,
                scale: 2,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<string>(
                name: "DeliveryAddress",
                table: "Rentals",
                type: "nvarchar(255)",
                maxLength: 255,
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "DeliveryDistanceKm",
                table: "Rentals",
                type: "decimal(6,2)",
                precision: 6,
                scale: 2,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<decimal>(
                name: "DeliveryFee",
                table: "Rentals",
                type: "decimal(18,2)",
                precision: 18,
                scale: 2,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<decimal>(
                name: "DepositAmount",
                table: "Rentals",
                type: "decimal(18,2)",
                precision: 18,
                scale: 2,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<decimal>(
                name: "DepositDeductedAmount",
                table: "Rentals",
                type: "decimal(18,2)",
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<bool>(
                name: "DepositReconcilePending",
                table: "Rentals",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<decimal>(
                name: "DepositRefundAmount",
                table: "Rentals",
                type: "decimal(18,2)",
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<string>(
                name: "DepositReportReference",
                table: "Rentals",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "DepositReportedAt",
                table: "Rentals",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "DiscountAmount",
                table: "Rentals",
                type: "decimal(18,2)",
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<string>(
                name: "DisputeResolution",
                table: "Rentals",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "DisputeResolvedAt",
                table: "Rentals",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "DisputeResolvedByUserId",
                table: "Rentals",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "ExtraServiceFee",
                table: "Rentals",
                type: "decimal(18,2)",
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<decimal>(
                name: "InsuranceFee",
                table: "Rentals",
                type: "decimal(18,2)",
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<bool>(
                name: "IsDepositRefunded",
                table: "Rentals",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "IsPartnerVehicle",
                table: "Rentals",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "IsSettledWithPartner",
                table: "Rentals",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<DateTime>(
                name: "OverdueEscalatedAt",
                table: "Rentals",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "PartnerCommissionRateSnapshot",
                table: "Rentals",
                type: "decimal(5,2)",
                precision: 5,
                scale: 2,
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "PartnerShareAmount",
                table: "Rentals",
                type: "decimal(18,2)",
                precision: 18,
                scale: 2,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<string>(
                name: "PromoCode",
                table: "Rentals",
                type: "nvarchar(50)",
                maxLength: 50,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "ReturnNotifiedAt",
                table: "Rentals",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "SettlementDisputeReason",
                table: "Rentals",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "SettlementDisputedAt",
                table: "Rentals",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "SettlementDueAt",
                table: "Rentals",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "TotalPenaltyAmount",
                table: "Rentals",
                type: "decimal(18,2)",
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.Sql(@"UPDATE r SET r.[DeliveryAddress] = s.[DeliveryAddress], r.[DeliveryDistanceKm] = s.[DeliveryDistanceKm], r.[DeliveryFee] = s.[DeliveryFee], r.[AddOnPassengerInsurance] = s.[AddOnPassengerInsurance], r.[AddOnChildSeat] = s.[AddOnChildSeat], r.[AddOnExtendedDistanceKm] = s.[AddOnExtendedDistanceKm], r.[InsuranceFee] = s.[InsuranceFee], r.[ExtraServiceFee] = s.[ExtraServiceFee] FROM [Rentals] r JOIN [RentalCharges] s ON s.[Id] = r.[Id];");

            migrationBuilder.Sql(@"UPDATE r SET r.[DepositAmount] = s.[DepositAmount], r.[TotalPenaltyAmount] = s.[TotalPenaltyAmount], r.[DepositRefundAmount] = s.[DepositRefundAmount], r.[DepositDeductedAmount] = s.[DepositDeductedAmount], r.[IsDepositRefunded] = s.[IsDepositRefunded], r.[DepositReportedAt] = s.[DepositReportedAt], r.[DepositReportReference] = s.[DepositReportReference], r.[DepositReconcilePending] = s.[DepositReconcilePending], r.[CancelFeeRate] = s.[CancelFeeRate], r.[SettlementDueAt] = s.[SettlementDueAt], r.[SettlementDisputedAt] = s.[SettlementDisputedAt], r.[SettlementDisputeReason] = s.[SettlementDisputeReason], r.[DisputeResolvedAt] = s.[DisputeResolvedAt], r.[DisputeResolvedByUserId] = s.[DisputeResolvedByUserId], r.[DisputeResolution] = s.[DisputeResolution], r.[ReturnNotifiedAt] = s.[ReturnNotifiedAt], r.[OverdueEscalatedAt] = s.[OverdueEscalatedAt] FROM [Rentals] r JOIN [RentalSettlements] s ON s.[Id] = r.[Id];");

            migrationBuilder.Sql(@"UPDATE r SET r.[IsPartnerVehicle] = s.[IsPartnerVehicle], r.[PartnerCommissionRateSnapshot] = s.[PartnerCommissionRateSnapshot], r.[PartnerShareAmount] = s.[PartnerShareAmount], r.[CompanyShareAmount] = s.[CompanyShareAmount], r.[IsSettledWithPartner] = s.[IsSettledWithPartner] FROM [Rentals] r JOIN [RentalPartnerShares] s ON s.[Id] = r.[Id];");

            migrationBuilder.Sql(@"ALTER TABLE [Rentals] DROP CONSTRAINT [CK_Rentals_Fees];");

            migrationBuilder.DropTable(
                name: "RentalCharges");

            migrationBuilder.DropTable(
                name: "RentalPartnerShares");

            migrationBuilder.DropTable(
                name: "RentalSettlements");

            migrationBuilder.Sql(@"ALTER TABLE [Rentals] WITH CHECK ADD CONSTRAINT [CK_Rentals_Fees] CHECK ([DailyRateSnapshot]>=(0) AND [BaseRentalFee]>=(0) AND [DeliveryFee]>=(0) AND [InsuranceFee]>=(0) AND [DiscountAmount]>=(0) AND [TotalAmount]>=(0) AND [TotalPenaltyAmount]>=(0));");

            migrationBuilder.Sql(@"ALTER TABLE [Rentals] WITH CHECK ADD CONSTRAINT [CK_Rentals_Deposit] CHECK ([DepositAmount]>=(0) AND [DepositRefundAmount]>=(0) AND [DepositDeductedAmount]>=(0) AND ([DepositRefundAmount]+[DepositDeductedAmount])<=[DepositAmount]);");

            migrationBuilder.Sql(@"ALTER TABLE [Rentals] WITH CHECK ADD CONSTRAINT [CK_Rentals_Share] CHECK ([PartnerShareAmount]>=(0) AND [CompanyShareAmount]>=(0) AND ([PartnerCommissionRateSnapshot] IS NULL OR [PartnerCommissionRateSnapshot]>=(0) AND [PartnerCommissionRateSnapshot]<=(100)) AND ([CancelFeeRate]>=(0) AND [CancelFeeRate]<=(1)));");

            migrationBuilder.Sql(@"ALTER TABLE [Rentals] WITH CHECK ADD CONSTRAINT [CK_Rentals_Dispute] CHECK ([DisputeResolvedAt] IS NULL AND [DisputeResolvedByUserId] IS NULL AND [DisputeResolution] IS NULL OR [DisputeResolvedAt] IS NOT NULL AND [DisputeResolvedByUserId] IS NOT NULL AND len([DisputeResolution])>=(15) AND [SettlementDisputedAt] IS NOT NULL);");

            migrationBuilder.Sql(@"ALTER TABLE [Rentals] WITH CHECK ADD CONSTRAINT [CK_Rentals_ExtraFee] CHECK ([ExtraServiceFee]>=(0) AND [AddOnExtendedDistanceKm]>=(0) AND [DeliveryDistanceKm]>=(0));");

            migrationBuilder.Sql(@"ALTER TABLE [Rentals] WITH CHECK ADD CONSTRAINT [FK_Rentals_DisputeResolvedBy] FOREIGN KEY ([DisputeResolvedByUserId]) REFERENCES [Users] ([Id]);");
        }
    }
}
