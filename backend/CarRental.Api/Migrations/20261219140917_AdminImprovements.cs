using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CarRental.Api.Migrations
{
    /// <inheritdoc />
    public partial class AdminImprovements : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Partners_PhoneNumber",
                table: "Partners");

            migrationBuilder.AddColumn<DateTime>(
                name: "PurchaseDate",
                table: "Vehicles",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "PurchasePrice",
                table: "Vehicles",
                type: "decimal(18,2)",
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "ResidualValue",
                table: "Vehicles",
                type: "decimal(18,2)",
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<int>(
                name: "UsefulLifeMonths",
                table: "Vehicles",
                type: "int",
                nullable: false,
                defaultValue: 96);

            migrationBuilder.AddColumn<DateTime>(
                name: "RiskFlaggedAt",
                table: "Users",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "RiskFlaggedByUserId",
                table: "Users",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "RiskLevel",
                table: "Users",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<string>(
                name: "RiskNote",
                table: "Users",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "SalesInvoices",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    InvoiceNo = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    RentalId = table.Column<int>(type: "int", nullable: false),
                    IssuedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    BuyerName = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    BuyerTaxCode = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: true),
                    BuyerAddress = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: true),
                    BuyerEmail = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    Description = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    AmountBeforeTax = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    VatRate = table.Column<int>(type: "int", nullable: false),
                    VatAmount = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    TotalAmount = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    Status = table.Column<int>(type: "int", nullable: false),
                    CancelledAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CancelReason = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                    IssuedByUserId = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SalesInvoices", x => x.Id);
                    table.CheckConstraint("CK_SalesInvoices_Amounts", "[AmountBeforeTax] > 0 AND [VatRate] IN (0, 5, 8, 10) AND [VatAmount] >= 0 AND [TotalAmount] = [AmountBeforeTax] + [VatAmount]");
                    table.CheckConstraint("CK_SalesInvoices_Status", "([Status] = 1 AND [CancelledAt] IS NULL AND [CancelReason] IS NULL) OR ([Status] = 2 AND [CancelledAt] IS NOT NULL AND LEN([CancelReason]) >= 10)");
                    table.ForeignKey(
                        name: "FK_SalesInvoices_Rentals_RentalId",
                        column: x => x.RentalId,
                        principalTable: "Rentals",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_SalesInvoices_Users_IssuedByUserId",
                        column: x => x.IssuedByUserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.AddCheckConstraint(
                name: "CK_Vehicles_Depreciation",
                table: "Vehicles",
                sql: "([PurchasePrice] IS NULL OR ([PurchasePrice] > 0 AND [PurchaseDate] IS NOT NULL AND [ResidualValue] >= 0 AND [ResidualValue] < [PurchasePrice])) AND [UsefulLifeMonths] BETWEEN 12 AND 240");

            migrationBuilder.CreateIndex(
                name: "IX_Users_RiskFlaggedByUserId",
                table: "Users",
                column: "RiskFlaggedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_Users_RiskLevel",
                table: "Users",
                column: "RiskLevel",
                filter: "[RiskLevel] > 0");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Users_Risk",
                table: "Users",
                sql: "([RiskLevel] = 0 AND [RiskNote] IS NULL AND [RiskFlaggedAt] IS NULL AND [RiskFlaggedByUserId] IS NULL) OR ([RiskLevel] IN (1, 2) AND LEN([RiskNote]) >= 10 AND [RiskFlaggedAt] IS NOT NULL AND [RiskFlaggedByUserId] IS NOT NULL)");

            migrationBuilder.AddCheckConstraint(
                name: "CK_SecureDocuments_Values",
                table: "SecureDocuments",
                sql: "[EntityType] IN ('PartnerRegistration', 'PartnerContract') AND [EntityId] > 0 AND [FileSizeBytes] > 0");

            migrationBuilder.AddCheckConstraint(
                name: "CK_PartnerSettlementDetails_Amounts",
                table: "PartnerSettlementDetails",
                sql: "[RentalRevenue] >= 0 AND [SharedAmount] >= 0 AND [DeductionAmount] >= 0 AND [DamageCredit] >= 0 AND [SharedAmount] <= [RentalRevenue]");

            migrationBuilder.CreateIndex(
                name: "UX_Partners_Phone",
                table: "Partners",
                column: "PhoneNumber",
                unique: true);

            migrationBuilder.AddCheckConstraint(
                name: "CK_Partners_Values",
                table: "Partners",
                sql: "[RevenueSharePercentage] >= 0 AND [RevenueSharePercentage] <= 100 AND LEN([FullName]) > 0 AND LEN([PhoneNumber]) >= 9");

            migrationBuilder.AddCheckConstraint(
                name: "CK_PartnerContractAppendices_Type",
                table: "PartnerContractAppendices",
                sql: "[AppendixType] BETWEEN 1 AND 6");

            migrationBuilder.CreateIndex(
                name: "IX_SalesInvoices_InvoiceNo",
                table: "SalesInvoices",
                column: "InvoiceNo",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_SalesInvoices_IssuedByUserId",
                table: "SalesInvoices",
                column: "IssuedByUserId");

            migrationBuilder.CreateIndex(
                name: "UX_SalesInvoices_OneActivePerRental",
                table: "SalesInvoices",
                column: "RentalId",
                unique: true,
                filter: "[Status] = 1");

            migrationBuilder.AddForeignKey(
                name: "FK_Users_Users_RiskFlaggedByUserId",
                table: "Users",
                column: "RiskFlaggedByUserId",
                principalTable: "Users",
                principalColumn: "Id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Users_Users_RiskFlaggedByUserId",
                table: "Users");

            migrationBuilder.DropTable(
                name: "SalesInvoices");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Vehicles_Depreciation",
                table: "Vehicles");

            migrationBuilder.DropIndex(
                name: "IX_Users_RiskFlaggedByUserId",
                table: "Users");

            migrationBuilder.DropIndex(
                name: "IX_Users_RiskLevel",
                table: "Users");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Users_Risk",
                table: "Users");

            migrationBuilder.DropCheckConstraint(
                name: "CK_SecureDocuments_Values",
                table: "SecureDocuments");

            migrationBuilder.DropCheckConstraint(
                name: "CK_PartnerSettlementDetails_Amounts",
                table: "PartnerSettlementDetails");

            migrationBuilder.DropIndex(
                name: "UX_Partners_Phone",
                table: "Partners");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Partners_Values",
                table: "Partners");

            migrationBuilder.DropCheckConstraint(
                name: "CK_PartnerContractAppendices_Type",
                table: "PartnerContractAppendices");

            migrationBuilder.DropColumn(
                name: "PurchaseDate",
                table: "Vehicles");

            migrationBuilder.DropColumn(
                name: "PurchasePrice",
                table: "Vehicles");

            migrationBuilder.DropColumn(
                name: "ResidualValue",
                table: "Vehicles");

            migrationBuilder.DropColumn(
                name: "UsefulLifeMonths",
                table: "Vehicles");

            migrationBuilder.DropColumn(
                name: "RiskFlaggedAt",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "RiskFlaggedByUserId",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "RiskLevel",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "RiskNote",
                table: "Users");

            migrationBuilder.CreateIndex(
                name: "IX_Partners_PhoneNumber",
                table: "Partners",
                column: "PhoneNumber");
        }
    }
}
