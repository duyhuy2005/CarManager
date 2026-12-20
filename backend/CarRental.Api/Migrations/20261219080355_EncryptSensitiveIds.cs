using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CarRental.Api.Migrations
{
    /// <inheritdoc />
    /// <summary>
    /// Số CCCD, GPLX (Users, Partners, PartnerRegistrations) và bản chụp hợp đồng đã ký lưu mã hoá AES-GCM.
    /// Nới cột cho chuỗi mã hoá, thêm cột *Lookup (HMAC) để kiểm tra trùng và tra cứu. Việc mã hoá dữ liệu
    /// có sẵn cần khoá nên chạy trong ứng dụng (SensitiveData.EncryptExistingAsync) ngay sau migration.
    /// </summary>
    public partial class EncryptSensitiveIds : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Chỉ mục chống trùng trên số gốc không còn tác dụng khi cột lưu mã hoá (mỗi lần mã hoá ra chuỗi khác);
            // thay bằng chỉ mục duy nhất trên mã tra cứu ở dưới. Phải bỏ trước khi nới cột.
            migrationBuilder.Sql(@"IF EXISTS (SELECT * FROM sys.indexes WHERE name = 'UX_Users_CitizenId' AND object_id = OBJECT_ID('Users')) DROP INDEX [UX_Users_CitizenId] ON [Users];");
            migrationBuilder.Sql(@"IF EXISTS (SELECT * FROM sys.indexes WHERE name = 'UX_Users_DrivingLicenseNumber' AND object_id = OBJECT_ID('Users')) DROP INDEX [UX_Users_DrivingLicenseNumber] ON [Users];");

            migrationBuilder.AlterColumn<string>(
                name: "DrivingLicenseNumber",
                table: "Users",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(30)",
                oldMaxLength: 30,
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "CitizenId",
                table: "Users",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(20)",
                oldMaxLength: 20,
                oldNullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CitizenIdLookup",
                table: "Users",
                type: "char(64)",
                unicode: false,
                fixedLength: true,
                maxLength: 64,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "DrivingLicenseNumberLookup",
                table: "Users",
                type: "char(64)",
                unicode: false,
                fixedLength: true,
                maxLength: 64,
                nullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "CitizenId",
                table: "Partners",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(20)",
                oldMaxLength: 20,
                oldNullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CitizenIdLookup",
                table: "Partners",
                type: "char(64)",
                unicode: false,
                fixedLength: true,
                maxLength: 64,
                nullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "CitizenId",
                table: "PartnerRegistrations",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "nvarchar(20)",
                oldMaxLength: 20);

            migrationBuilder.AddColumn<string>(
                name: "CitizenIdLookup",
                table: "PartnerRegistrations",
                type: "char(64)",
                unicode: false,
                fixedLength: true,
                maxLength: 64,
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "UX_Users_CitizenIdLookup",
                table: "Users",
                column: "CitizenIdLookup",
                unique: true,
                filter: "[CitizenIdLookup] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "UX_Users_DrivingLicenseNumberLookup",
                table: "Users",
                column: "DrivingLicenseNumberLookup",
                unique: true,
                filter: "[DrivingLicenseNumberLookup] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_Partners_CitizenIdLookup",
                table: "Partners",
                column: "CitizenIdLookup");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerRegistrations_CitizenIdLookup",
                table: "PartnerRegistrations",
                column: "CitizenIdLookup");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Dữ liệu đã mã hoá không giải được bằng SQL và không vừa cột cũ: khi đó khôi phục bản sao lưu trước migration này
            migrationBuilder.Sql(@"IF EXISTS (SELECT 1 FROM [Users] WHERE [CitizenId] LIKE 'enc1:%' OR [DrivingLicenseNumber] LIKE 'enc1:%')
   OR EXISTS (SELECT 1 FROM [Partners] WHERE [CitizenId] LIKE 'enc1:%')
   OR EXISTS (SELECT 1 FROM [PartnerRegistrations] WHERE [CitizenId] LIKE 'enc1:%')
   OR EXISTS (SELECT 1 FROM [RentalContracts] WHERE [SignedSnapshotJson] LIKE 'enc1:%')
    THROW 50001, N'CCCD, GPLX đã được mã hoá. Không gỡ migration được; hãy khôi phục bản sao lưu trước EncryptSensitiveIds.', 1;");

            migrationBuilder.DropIndex(
                name: "UX_Users_CitizenIdLookup",
                table: "Users");

            migrationBuilder.DropIndex(
                name: "UX_Users_DrivingLicenseNumberLookup",
                table: "Users");

            migrationBuilder.DropIndex(
                name: "IX_Partners_CitizenIdLookup",
                table: "Partners");

            migrationBuilder.DropIndex(
                name: "IX_PartnerRegistrations_CitizenIdLookup",
                table: "PartnerRegistrations");

            migrationBuilder.DropColumn(
                name: "CitizenIdLookup",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "DrivingLicenseNumberLookup",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "CitizenIdLookup",
                table: "Partners");

            migrationBuilder.DropColumn(
                name: "CitizenIdLookup",
                table: "PartnerRegistrations");

            migrationBuilder.AlterColumn<string>(
                name: "DrivingLicenseNumber",
                table: "Users",
                type: "nvarchar(30)",
                maxLength: 30,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(200)",
                oldMaxLength: 200,
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "CitizenId",
                table: "Users",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(200)",
                oldMaxLength: 200,
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "CitizenId",
                table: "Partners",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(200)",
                oldMaxLength: 200,
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "CitizenId",
                table: "PartnerRegistrations",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "nvarchar(200)",
                oldMaxLength: 200);

            migrationBuilder.Sql(@"CREATE UNIQUE INDEX [UX_Users_CitizenId] ON [Users] ([CitizenId]) WHERE [CitizenId] IS NOT NULL;");
            migrationBuilder.Sql(@"CREATE UNIQUE INDEX [UX_Users_DrivingLicenseNumber] ON [Users] ([DrivingLicenseNumber]) WHERE [DrivingLicenseNumber] IS NOT NULL;");
        }
    }
}
