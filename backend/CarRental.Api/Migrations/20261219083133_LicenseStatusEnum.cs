using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CarRental.Api.Migrations
{
    /// <inheritdoc />
    /// <summary>Trạng thái GPLX lưu mã số (enum DrivingLicenseStatus) thay cho chuỗi tiếng Việt; chuyển dữ liệu có sẵn và đổi CHECK</summary>
    public partial class LicenseStatusEnum : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Chuỗi tiếng Việt -> mã số: 0 Chưa xác thực, 1 Chờ duyệt, 2 Đã xác thực, 3 Từ chối
            migrationBuilder.Sql(@"IF EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_Users_LicenseStatus') ALTER TABLE [Users] DROP CONSTRAINT [CK_Users_LicenseStatus];");
            migrationBuilder.Sql(@"DECLARE @df sysname = (SELECT d.name FROM sys.default_constraints d WHERE d.parent_object_id = OBJECT_ID('Users') AND COL_NAME(d.parent_object_id, d.parent_column_id) = 'DrivingLicenseStatus');
IF @df IS NOT NULL EXEC(N'ALTER TABLE [Users] DROP CONSTRAINT [' + @df + N']');");
            migrationBuilder.Sql(@"UPDATE [Users] SET [DrivingLicenseStatus] = CASE [DrivingLicenseStatus]
    WHEN N'Chờ duyệt' THEN N'1' WHEN N'Đã xác thực' THEN N'2' WHEN N'Từ chối' THEN N'3' ELSE N'0' END;");
            migrationBuilder.AlterColumn<int>(
                name: "DrivingLicenseStatus",
                table: "Users",
                type: "int",
                nullable: false,
                oldClrType: typeof(string),
                oldType: "nvarchar(50)",
                oldMaxLength: 50);
            migrationBuilder.Sql(@"ALTER TABLE [Users] ADD CONSTRAINT [DF_Users_DrivingLicenseStatus] DEFAULT 0 FOR [DrivingLicenseStatus];");
            migrationBuilder.Sql(@"ALTER TABLE [Users] WITH CHECK ADD CONSTRAINT [CK_Users_LicenseStatus] CHECK ([DrivingLicenseStatus] IN (0, 1, 2, 3));");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"ALTER TABLE [Users] DROP CONSTRAINT [CK_Users_LicenseStatus];");
            migrationBuilder.Sql(@"ALTER TABLE [Users] DROP CONSTRAINT [DF_Users_DrivingLicenseStatus];");
            migrationBuilder.AlterColumn<string>(
                name: "DrivingLicenseStatus",
                table: "Users",
                type: "nvarchar(50)",
                maxLength: 50,
                nullable: false,
                oldClrType: typeof(int),
                oldType: "int");
            migrationBuilder.Sql(@"UPDATE [Users] SET [DrivingLicenseStatus] = CASE [DrivingLicenseStatus]
    WHEN N'1' THEN N'Chờ duyệt' WHEN N'2' THEN N'Đã xác thực' WHEN N'3' THEN N'Từ chối' ELSE N'Chưa xác thực' END;");
            migrationBuilder.Sql(@"ALTER TABLE [Users] ADD DEFAULT N'Chưa xác thực' FOR [DrivingLicenseStatus];");
            migrationBuilder.Sql(@"ALTER TABLE [Users] WITH CHECK ADD CONSTRAINT [CK_Users_LicenseStatus] CHECK ([DrivingLicenseStatus] = N'Từ chối' OR [DrivingLicenseStatus] = N'Đã xác thực' OR [DrivingLicenseStatus] = N'Chờ duyệt' OR [DrivingLicenseStatus] = N'Chưa xác thực');");
        }
    }
}
