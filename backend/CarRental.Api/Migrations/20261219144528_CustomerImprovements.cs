using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CarRental.Api.Migrations
{
    /// <inheritdoc />
    public partial class CustomerImprovements : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Users_Risk",
                table: "Users");

            migrationBuilder.AddColumn<DateTime>(
                name: "AcceptedTermsAt",
                table: "Users",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "PhoneVerifiedAt",
                table: "Users",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "PhoneVerifiedById",
                table: "Users",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "RefundAccountName",
                table: "Users",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "RefundAccountNumber",
                table: "Users",
                type: "nvarchar(400)",
                maxLength: 400,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "RefundBankName",
                table: "Users",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "DepositProofPath",
                table: "Rentals",
                type: "nvarchar(300)",
                maxLength: 300,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "VehicleReviews",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    RentalId = table.Column<int>(type: "int", nullable: false),
                    VehicleId = table.Column<int>(type: "int", nullable: false),
                    CustomerId = table.Column<int>(type: "int", nullable: false),
                    Rating = table.Column<int>(type: "int", nullable: false),
                    Comment = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    HiddenAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    HiddenById = table.Column<int>(type: "int", nullable: true),
                    HiddenReason = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_VehicleReviews", x => x.Id);
                    table.CheckConstraint("CK_VehicleReviews_Hidden", "([HiddenAt] IS NULL AND [HiddenById] IS NULL) OR ([HiddenAt] IS NOT NULL AND [HiddenById] IS NOT NULL AND [HiddenReason] IS NOT NULL AND LEN([HiddenReason]) > 0)");
                    table.CheckConstraint("CK_VehicleReviews_Rating", "[Rating] BETWEEN 1 AND 5");
                    table.ForeignKey(
                        name: "FK_VehicleReviews_Rentals_RentalId",
                        column: x => x.RentalId,
                        principalTable: "Rentals",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_VehicleReviews_Users_CustomerId",
                        column: x => x.CustomerId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_VehicleReviews_Vehicles_VehicleId",
                        column: x => x.VehicleId,
                        principalTable: "Vehicles",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.AddCheckConstraint(
                name: "CK_Users_RefundAccount",
                table: "Users",
                sql: "([RefundAccountNumber] IS NULL AND [RefundBankName] IS NULL AND [RefundAccountName] IS NULL) OR ([RefundAccountNumber] IS NOT NULL AND [RefundBankName] IS NOT NULL AND LEN([RefundBankName]) > 0 AND [RefundAccountName] IS NOT NULL AND LEN([RefundAccountName]) > 0)");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Users_Risk",
                table: "Users",
                sql: "([RiskLevel] = 0 AND [RiskNote] IS NULL AND [RiskFlaggedAt] IS NULL AND [RiskFlaggedByUserId] IS NULL) OR ([RiskLevel] IN (1, 2) AND [RiskNote] IS NOT NULL AND LEN([RiskNote]) >= 10 AND [RiskFlaggedAt] IS NOT NULL AND [RiskFlaggedByUserId] IS NOT NULL)");

            migrationBuilder.CreateIndex(
                name: "IX_VehicleReviews_CustomerId",
                table: "VehicleReviews",
                column: "CustomerId");

            migrationBuilder.CreateIndex(
                name: "IX_VehicleReviews_RentalId",
                table: "VehicleReviews",
                column: "RentalId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_VehicleReviews_VehicleId_CreatedAt",
                table: "VehicleReviews",
                columns: new[] { "VehicleId", "CreatedAt" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "VehicleReviews");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Users_RefundAccount",
                table: "Users");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Users_Risk",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "AcceptedTermsAt",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "PhoneVerifiedAt",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "PhoneVerifiedById",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "RefundAccountName",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "RefundAccountNumber",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "RefundBankName",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "DepositProofPath",
                table: "Rentals");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Users_Risk",
                table: "Users",
                sql: "([RiskLevel] = 0 AND [RiskNote] IS NULL AND [RiskFlaggedAt] IS NULL AND [RiskFlaggedByUserId] IS NULL) OR ([RiskLevel] IN (1, 2) AND LEN([RiskNote]) >= 10 AND [RiskFlaggedAt] IS NOT NULL AND [RiskFlaggedByUserId] IS NOT NULL)");
        }
    }
}
