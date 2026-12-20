using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CarRental.Api.Migrations
{
    /// <inheritdoc />
    public partial class RevertAdminHardening : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Gỡ khoá sổ ở CSDL và mã đăng nhập quản trị (AdminHardening); giữ CHECK trạng thái và chỉ mục CCCD chủ xe
            foreach (var t in new[] { "TR_PartnerSettlementDeductions_Locked", "TR_PartnerSettlementDetails_Locked", "TR_PartnerSettlements_Locked", "TR_OperatingExpenses_Immutable", "TR_FinancialTransactions_Immutable" })
                migrationBuilder.Sql($"DROP TRIGGER IF EXISTS [{t}];");
            migrationBuilder.Sql("DELETE FROM [UserTokens] WHERE [Purpose] = 3;");
            migrationBuilder.Sql("ALTER TABLE [UserTokens] DROP CONSTRAINT [CK_UserTokens_Values];");
            migrationBuilder.Sql("ALTER TABLE [UserTokens] ADD CONSTRAINT [CK_UserTokens_Values] CHECK ([Purpose] IN (1, 2) AND [FailedAttempts] >= 0 AND [ExpiresAt] > [CreatedAt]);");

            migrationBuilder.DropColumn(
                name: "MustChangePassword",
                table: "Users");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Không dựng lại trigger: muốn khoá sổ lại thì chạy lại migration AdminHardening từ đầu
            migrationBuilder.Sql("ALTER TABLE [UserTokens] DROP CONSTRAINT [CK_UserTokens_Values];");
            migrationBuilder.Sql("ALTER TABLE [UserTokens] ADD CONSTRAINT [CK_UserTokens_Values] CHECK ([Purpose] IN (1, 2, 3) AND [FailedAttempts] >= 0 AND [ExpiresAt] > [CreatedAt]);");
            migrationBuilder.AddColumn<bool>(
                name: "MustChangePassword",
                table: "Users",
                type: "bit",
                nullable: false,
                defaultValue: false);
        }
    }
}
