using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CarRental.Api.Migrations
{
    /// <inheritdoc />
    public partial class ShiftHandovers : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "ShiftHandovers",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    HandoverCode = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    FromStaffId = table.Column<int>(type: "int", nullable: false),
                    ToStaffId = table.Column<int>(type: "int", nullable: false),
                    Note = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    SummaryJson = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: true),
                    CashClosed = table.Column<bool>(type: "bit", nullable: false),
                    Status = table.Column<int>(type: "int", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    RespondedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    ResponseNote = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ShiftHandovers", x => x.Id);
                    table.CheckConstraint("CK_ShiftHandovers_DifferentStaff", "[FromStaffId] <> [ToStaffId]");
                    table.CheckConstraint("CK_ShiftHandovers_Responded", "[Status] = 1 OR [Status] = 4 OR [RespondedAt] IS NOT NULL");
                    table.CheckConstraint("CK_ShiftHandovers_Status", "[Status] IN (1,2,3,4)");
                    table.ForeignKey(
                        name: "FK_ShiftHandovers_Users_FromStaffId",
                        column: x => x.FromStaffId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ShiftHandovers_Users_ToStaffId",
                        column: x => x.ToStaffId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "ShiftHandoverItems",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ShiftHandoverId = table.Column<int>(type: "int", nullable: false),
                    RentalId = table.Column<int>(type: "int", nullable: false),
                    StatusAtHandover = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    Note = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    Transferred = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ShiftHandoverItems", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ShiftHandoverItems_RentalCharges_RentalId",
                        column: x => x.RentalId,
                        principalTable: "RentalCharges",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ShiftHandoverItems_ShiftHandovers_ShiftHandoverId",
                        column: x => x.ShiftHandoverId,
                        principalTable: "ShiftHandovers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ShiftHandoverItems_RentalId",
                table: "ShiftHandoverItems",
                column: "RentalId");

            migrationBuilder.CreateIndex(
                name: "IX_ShiftHandoverItems_ShiftHandoverId_RentalId",
                table: "ShiftHandoverItems",
                columns: new[] { "ShiftHandoverId", "RentalId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_ShiftHandovers_HandoverCode",
                table: "ShiftHandovers",
                column: "HandoverCode",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_ShiftHandovers_ToStaffId_Status",
                table: "ShiftHandovers",
                columns: new[] { "ToStaffId", "Status" });

            migrationBuilder.CreateIndex(
                name: "UX_ShiftHandovers_OnePendingPerStaff",
                table: "ShiftHandovers",
                column: "FromStaffId",
                unique: true,
                filter: "[Status] = 1");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ShiftHandoverItems");

            migrationBuilder.DropTable(
                name: "ShiftHandovers");
        }
    }
}
