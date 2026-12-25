using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CarRental.Api.Migrations
{
    /// <inheritdoc />
    public partial class BookingRulesAndMoneyGuards : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "DepositDueAt",
                table: "RentalSettlements",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "DepositHoldHours",
                table: "FacilityPolicies",
                type: "int",
                nullable: false,
                defaultValue: 24);

            migrationBuilder.AddColumn<int>(
                name: "TurnaroundHours",
                table: "FacilityPolicies",
                type: "int",
                nullable: false,
                defaultValue: 2);

            // Ngoài mô hình EF: giới hạn hai mốc mới, giống FacilityPolicy.Problem()
            migrationBuilder.Sql(@"ALTER TABLE [FacilityPolicies] WITH CHECK ADD CONSTRAINT [CK_FacilityPolicies_Booking] CHECK ([DepositHoldHours] BETWEEN 1 AND 168 AND [TurnaroundHours] BETWEEN 0 AND 24);");

            // Phạt vượt cọc (5) cũng chỉ thu một lần mỗi đơn. Tiền thuê (1) thu được nhiều lần vì có gia hạn, chống ghi trùng bằng RowVersion
            migrationBuilder.Sql(@"DROP INDEX [UX_FinancialTransactions_OncePerRental] ON [FinancialTransactions];");
            migrationBuilder.Sql(@"CREATE UNIQUE INDEX [UX_FinancialTransactions_OncePerRental] ON [FinancialTransactions] ([RentalId], [TransactionType]) WHERE (([TransactionType] IN ((2), (3), (4), (5))) AND [VoidedAt] IS NULL);");

            // EF chọn nhầm bảng tách RentalCharges làm bảng cha; đơn thuê gốc nằm ở Rentals như mọi khoá ngoại khác
            migrationBuilder.Sql(@"ALTER TABLE [ShiftHandoverItems] DROP CONSTRAINT [FK_ShiftHandoverItems_RentalCharges_RentalId];");
            migrationBuilder.Sql(@"ALTER TABLE [ShiftHandoverItems] WITH CHECK ADD CONSTRAINT [FK_ShiftHandoverItems_Rentals_RentalId] FOREIGN KEY ([RentalId]) REFERENCES [Rentals] ([Id]);");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"ALTER TABLE [ShiftHandoverItems] DROP CONSTRAINT [FK_ShiftHandoverItems_Rentals_RentalId];");
            migrationBuilder.Sql(@"ALTER TABLE [ShiftHandoverItems] WITH CHECK ADD CONSTRAINT [FK_ShiftHandoverItems_RentalCharges_RentalId] FOREIGN KEY ([RentalId]) REFERENCES [RentalCharges] ([Id]);");
            migrationBuilder.Sql(@"DROP INDEX [UX_FinancialTransactions_OncePerRental] ON [FinancialTransactions];");
            migrationBuilder.Sql(@"CREATE UNIQUE INDEX [UX_FinancialTransactions_OncePerRental] ON [FinancialTransactions] ([RentalId], [TransactionType]) WHERE (([TransactionType] IN ((2), (3), (4))) AND [VoidedAt] IS NULL);");
            migrationBuilder.Sql(@"ALTER TABLE [FacilityPolicies] DROP CONSTRAINT [CK_FacilityPolicies_Booking];");

            migrationBuilder.DropColumn(
                name: "DepositDueAt",
                table: "RentalSettlements");

            migrationBuilder.DropColumn(
                name: "DepositHoldHours",
                table: "FacilityPolicies");

            migrationBuilder.DropColumn(
                name: "TurnaroundHours",
                table: "FacilityPolicies");
        }
    }
}
