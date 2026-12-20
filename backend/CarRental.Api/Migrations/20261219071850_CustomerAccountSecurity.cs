using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CarRental.Api.Migrations
{
    /// <inheritdoc />
    /// <summary>
    /// Tài khoản khách: mã một lần qua email (quên mật khẩu, xác minh email), đăng xuất mọi thiết bị,
    /// thông tin pháp lý và tài khoản nhận cọc của cơ sở. Bỏ thẻ thanh toán không dùng, điểm thưởng,
    /// bộ đếm chuyến (tính từ đơn thật) và chỉ mục số điện thoại trùng với UX_Users_Phone.
    /// </summary>
    public partial class CustomerAccountSecurity : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "UserPaymentCards");

            migrationBuilder.DropIndex(
                name: "IX_Users_PhoneNumber",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "CompletedTripsCount",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "RewardPoints",
                table: "Users");

            migrationBuilder.AddColumn<DateTime>(
                name: "SessionsRevokedAt",
                table: "Users",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "BusinessRegistration",
                table: "FacilityPolicies",
                type: "nvarchar(50)",
                maxLength: 50,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "DepositAccountName",
                table: "FacilityPolicies",
                type: "nvarchar(50)",
                maxLength: 50,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "DepositAccountNumber",
                table: "FacilityPolicies",
                type: "nvarchar(19)",
                maxLength: 19,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "DepositBankBin",
                table: "FacilityPolicies",
                type: "nvarchar(6)",
                maxLength: 6,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "DepositBankName",
                table: "FacilityPolicies",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "FacilityAddress",
                table: "FacilityPolicies",
                type: "nvarchar(255)",
                maxLength: 255,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "FacilityName",
                table: "FacilityPolicies",
                type: "nvarchar(150)",
                maxLength: 150,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "Hotline",
                table: "FacilityPolicies",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "RepresentativeName",
                table: "FacilityPolicies",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "RepresentativeTitle",
                table: "FacilityPolicies",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "UserTokens",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    UserId = table.Column<int>(type: "int", nullable: false),
                    Purpose = table.Column<int>(type: "int", nullable: false),
                    TokenHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    SentTo = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    ExpiresAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UsedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    FailedAttempts = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_UserTokens", x => x.Id);
                    table.ForeignKey(
                        name: "FK_UserTokens_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_UserTokens_TokenHash",
                table: "UserTokens",
                column: "TokenHash");

            migrationBuilder.CreateIndex(
                name: "IX_UserTokens_UserId_Purpose_UsedAt",
                table: "UserTokens",
                columns: new[] { "UserId", "Purpose", "UsedAt" });

            // Dòng cài đặt có sẵn nhận tên và địa chỉ mặc định thay cho chuỗi rỗng
            migrationBuilder.Sql(@"UPDATE [FacilityPolicies] SET [FacilityName] = N'Cơ sở cho thuê ô tô CarRental Mỹ Hào' WHERE [FacilityName] = N'';
UPDATE [FacilityPolicies] SET [FacilityAddress] = N'Đường Nguyễn Văn Linh, phường Bần Yên Nhân, TX Mỹ Hào, Hưng Yên' WHERE [FacilityAddress] = N'';");
            // Tài khoản nhận cọc đủ cả ba phần hoặc để trống cả ba; BIN 6 số, số tài khoản 6-19 số
            migrationBuilder.Sql(@"ALTER TABLE [FacilityPolicies] WITH CHECK ADD CONSTRAINT [CK_FacilityPolicies_DepositAccount] CHECK (
 ([DepositBankBin] IS NULL AND [DepositAccountNumber] IS NULL AND [DepositAccountName] IS NULL)
 OR ([DepositBankBin] IS NOT NULL AND [DepositAccountNumber] IS NOT NULL AND [DepositAccountName] IS NOT NULL
     AND LEN([DepositBankBin]) = 6 AND [DepositBankBin] NOT LIKE '%[^0-9]%'
     AND LEN([DepositAccountNumber]) BETWEEN 6 AND 19 AND [DepositAccountNumber] NOT LIKE '%[^0-9]%'));");
            migrationBuilder.Sql(@"ALTER TABLE [UserTokens] WITH CHECK ADD CONSTRAINT [CK_UserTokens_Values] CHECK ([Purpose] IN (1, 2) AND [FailedAttempts] >= 0 AND [ExpiresAt] > [CreatedAt]);");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"ALTER TABLE [FacilityPolicies] DROP CONSTRAINT [CK_FacilityPolicies_DepositAccount];");

            migrationBuilder.DropTable(
                name: "UserTokens");

            migrationBuilder.DropColumn(
                name: "SessionsRevokedAt",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "BusinessRegistration",
                table: "FacilityPolicies");

            migrationBuilder.DropColumn(
                name: "DepositAccountName",
                table: "FacilityPolicies");

            migrationBuilder.DropColumn(
                name: "DepositAccountNumber",
                table: "FacilityPolicies");

            migrationBuilder.DropColumn(
                name: "DepositBankBin",
                table: "FacilityPolicies");

            migrationBuilder.DropColumn(
                name: "DepositBankName",
                table: "FacilityPolicies");

            migrationBuilder.DropColumn(
                name: "FacilityAddress",
                table: "FacilityPolicies");

            migrationBuilder.DropColumn(
                name: "FacilityName",
                table: "FacilityPolicies");

            migrationBuilder.DropColumn(
                name: "Hotline",
                table: "FacilityPolicies");

            migrationBuilder.DropColumn(
                name: "RepresentativeName",
                table: "FacilityPolicies");

            migrationBuilder.DropColumn(
                name: "RepresentativeTitle",
                table: "FacilityPolicies");

            migrationBuilder.AddColumn<int>(
                name: "CompletedTripsCount",
                table: "Users",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "RewardPoints",
                table: "Users",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.CreateTable(
                name: "UserPaymentCards",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    UserId = table.Column<int>(type: "int", nullable: false),
                    BankName = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: true),
                    CardHolderName = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    CardNumberLast4 = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    CardType = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    ExpirationDate = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    IsDefault = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_UserPaymentCards", x => x.Id);
                    table.ForeignKey(
                        name: "FK_UserPaymentCards_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Users_PhoneNumber",
                table: "Users",
                column: "PhoneNumber");

            migrationBuilder.CreateIndex(
                name: "IX_UserPaymentCards_UserId",
                table: "UserPaymentCards",
                column: "UserId");
        }
    }
}
