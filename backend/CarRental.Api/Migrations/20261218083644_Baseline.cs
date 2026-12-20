using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CarRental.Api.Migrations
{
    /// <inheritdoc />
    public partial class Baseline : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "FacilityPolicies",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false),
                    KmLimitPerDay = table.Column<int>(type: "int", nullable: false),
                    ExcessKmRate = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    TankLitres = table.Column<int>(type: "int", nullable: false),
                    FuelPricePerLitre = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    FuelServiceFee = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    LateFeePerHour = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    CleaningFeeMin = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    CleaningFeeMax = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    DeodorizeFee = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    DamageStaffLimit = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    MaintenanceStaffLimit = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    SettlementResponseHours = table.Column<int>(type: "int", nullable: false),
                    NoShowGraceHours = table.Column<int>(type: "int", nullable: false),
                    OverdueEscalationHours = table.Column<int>(type: "int", nullable: false),
                    OverdueContactEveryHours = table.Column<int>(type: "int", nullable: false),
                    UpdatedByUserId = table.Column<int>(type: "int", nullable: true),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_FacilityPolicies", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "Partners",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    FullName = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    PhoneNumber = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    Email = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    Address = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: true),
                    CitizenId = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: true),
                    BankAccountNumber = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: true),
                    BankName = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    BankBranch = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    RevenueSharePercentage = table.Column<decimal>(type: "decimal(5,2)", precision: 5, scale: 2, nullable: false),
                    AgreementTerms = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Partners", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "Users",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Username = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    PasswordHash = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: false),
                    FullName = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    PhoneNumber = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    Email = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    Address = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: true),
                    CitizenId = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: true),
                    DrivingLicenseNumber = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: true),
                    DrivingLicenseName = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    DrivingLicenseDob = table.Column<DateTime>(type: "datetime2", nullable: true),
                    DrivingLicenseClass = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: true),
                    DrivingLicenseExpiry = table.Column<DateOnly>(type: "date", nullable: true),
                    DateOfBirth = table.Column<DateTime>(type: "datetime2", nullable: true),
                    Gender = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: true),
                    AvatarUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    RewardPoints = table.Column<int>(type: "int", nullable: false),
                    CompletedTripsCount = table.Column<int>(type: "int", nullable: false),
                    IsPhoneVerified = table.Column<bool>(type: "bit", nullable: false),
                    IsEmailVerified = table.Column<bool>(type: "bit", nullable: false),
                    PasswordChangedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    FacebookUrl = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: true),
                    GoogleId = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    DrivingLicenseFrontImageUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    DrivingLicenseStatus = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    Role = table.Column<int>(type: "int", nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Users", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "AuditLogs",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    UserId = table.Column<int>(type: "int", nullable: true),
                    Action = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    EntityName = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    EntityId = table.Column<int>(type: "int", nullable: true),
                    OldValues = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    NewValues = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    IpAddress = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: true),
                    Timestamp = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AuditLogs", x => x.Id);
                    table.ForeignKey(
                        name: "FK_AuditLogs_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "CashShiftClosings",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    StaffId = table.Column<int>(type: "int", nullable: false),
                    BusinessDate = table.Column<DateTime>(type: "date", nullable: false),
                    ExpectedCash = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    CountedCash = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    Difference = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    TransactionCount = table.Column<int>(type: "int", nullable: false),
                    Note = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    Status = table.Column<int>(type: "int", nullable: false),
                    SubmittedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    ReviewedByUserId = table.Column<int>(type: "int", nullable: true),
                    ReviewedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    ReviewNote = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CashShiftClosings", x => x.Id);
                    table.ForeignKey(
                        name: "FK_CashShiftClosings_Users_ReviewedByUserId",
                        column: x => x.ReviewedByUserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_CashShiftClosings_Users_StaffId",
                        column: x => x.StaffId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "PartnerSettlements",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    SettlementCode = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    PartnerId = table.Column<int>(type: "int", nullable: false),
                    PeriodStartDate = table.Column<DateTime>(type: "datetime2", nullable: false),
                    PeriodEndDate = table.Column<DateTime>(type: "datetime2", nullable: false),
                    TotalRentalRevenue = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    RevenueShareRate = table.Column<decimal>(type: "decimal(5,2)", precision: 5, scale: 2, nullable: false),
                    SharedAmount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    Deductions = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    AdvanceAmount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    PriorAdjustmentAmount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    DisputedHoldAmount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    DamageCompensationAmount = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    OwnerResponseChannel = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: true),
                    OwnerRespondedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    NetPayableAmount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    Status = table.Column<int>(type: "int", nullable: false),
                    IsLocked = table.Column<bool>(type: "bit", nullable: false),
                    CreatedByUserId = table.Column<int>(type: "int", nullable: true),
                    ConfirmedByAdminId = table.Column<int>(type: "int", nullable: true),
                    SentToOwnerAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    FeedbackDeadlineAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    OwnerConfirmationNote = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    CalculationSnapshotJson = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    PaymentMethodName = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    PaymentVoucherUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    PaidAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    PaidByStaffId = table.Column<int>(type: "int", nullable: true),
                    PaymentReceiptReference = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    Notes = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    CarryForwardAmount = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    CarryForwardAppliedInId = table.Column<int>(type: "int", nullable: true),
                    CancelledAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CancellationReason = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PartnerSettlements", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PartnerSettlements_Partners_PartnerId",
                        column: x => x.PartnerId,
                        principalTable: "Partners",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PartnerSettlements_Users_ConfirmedByAdminId",
                        column: x => x.ConfirmedByAdminId,
                        principalTable: "Users",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_PartnerSettlements_Users_CreatedByUserId",
                        column: x => x.CreatedByUserId,
                        principalTable: "Users",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_PartnerSettlements_Users_PaidByStaffId",
                        column: x => x.PaidByStaffId,
                        principalTable: "Users",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "SecureDocuments",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    EntityType = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    EntityId = table.Column<int>(type: "int", nullable: false),
                    OriginalFileName = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: false),
                    StoredFileName = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: false),
                    StorageRelativePath = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    ContentType = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    FileSizeBytes = table.Column<long>(type: "bigint", nullable: false),
                    UploadedByUserId = table.Column<int>(type: "int", nullable: true),
                    UploadedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SecureDocuments", x => x.Id);
                    table.ForeignKey(
                        name: "FK_SecureDocuments_Users_UploadedByUserId",
                        column: x => x.UploadedByUserId,
                        principalTable: "Users",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "UserPaymentCards",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    UserId = table.Column<int>(type: "int", nullable: false),
                    CardType = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    CardNumberLast4 = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    CardHolderName = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    ExpirationDate = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    BankName = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: true),
                    IsDefault = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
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

            migrationBuilder.CreateTable(
                name: "FinancialTransactions",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    TransactionCode = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    RentalId = table.Column<int>(type: "int", nullable: false),
                    TransactionType = table.Column<int>(type: "int", nullable: false),
                    Amount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    PaymentMethod = table.Column<int>(type: "int", nullable: false),
                    ReferenceCode = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    Notes = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    RecordedByStaffId = table.Column<int>(type: "int", nullable: true),
                    TransactionTime = table.Column<DateTime>(type: "datetime2", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    VoidedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    VoidedByUserId = table.Column<int>(type: "int", nullable: true),
                    VoidReason = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_FinancialTransactions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_FinancialTransactions_Users_RecordedByStaffId",
                        column: x => x.RecordedByStaffId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "Notifications",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    UserId = table.Column<int>(type: "int", nullable: false),
                    RentalId = table.Column<int>(type: "int", nullable: true),
                    Kind = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    Title = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    Body = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    ReadAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    EmailStatus = table.Column<int>(type: "int", nullable: false),
                    EmailAttempts = table.Column<int>(type: "int", nullable: false),
                    EmailedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    EmailError = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Notifications", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Notifications_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "OperatingExpenses",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ExpenseCode = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    Category = table.Column<int>(type: "int", nullable: false),
                    Amount = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    PaymentMethod = table.Column<int>(type: "int", nullable: false),
                    ReferenceCode = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    VehicleId = table.Column<int>(type: "int", nullable: true),
                    PartnerSettlementId = table.Column<int>(type: "int", nullable: true),
                    MaintenanceBlockId = table.Column<int>(type: "int", nullable: true),
                    ExpenseDate = table.Column<DateTime>(type: "datetime2", nullable: false),
                    RecordedByUserId = table.Column<int>(type: "int", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    VoidedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    VoidedByUserId = table.Column<int>(type: "int", nullable: true),
                    VoidReason = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_OperatingExpenses", x => x.Id);
                    table.ForeignKey(
                        name: "FK_OperatingExpenses_PartnerSettlements_PartnerSettlementId",
                        column: x => x.PartnerSettlementId,
                        principalTable: "PartnerSettlements",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_OperatingExpenses_Users_RecordedByUserId",
                        column: x => x.RecordedByUserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "PartnerContractAppendices",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    PartnerContractId = table.Column<int>(type: "int", nullable: false),
                    VehicleId = table.Column<int>(type: "int", nullable: true),
                    AppendixCode = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    AppendixType = table.Column<int>(type: "int", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    ContentSummary = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    PreviousCommissionRate = table.Column<decimal>(type: "decimal(5,2)", precision: 5, scale: 2, nullable: true),
                    NewCommissionRate = table.Column<decimal>(type: "decimal(5,2)", precision: 5, scale: 2, nullable: true),
                    PreviousWeekdayRate = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: true),
                    NewWeekdayRate = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: true),
                    EffectiveDate = table.Column<DateTime>(type: "datetime2", nullable: false),
                    IsConfirmedByBothParties = table.Column<bool>(type: "bit", nullable: false),
                    OwnerConfirmationEvidence = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    DocumentUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    CreatedByAdminId = table.Column<int>(type: "int", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PartnerContractAppendices", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PartnerContractAppendices_Users_CreatedByAdminId",
                        column: x => x.CreatedByAdminId,
                        principalTable: "Users",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "PartnerContracts",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ContractCode = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    VersionNumber = table.Column<int>(type: "int", nullable: false),
                    PreviousContractId = table.Column<int>(type: "int", nullable: true),
                    ContractTitle = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    BusinessEntityName = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    BusinessRegistrationCode = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    BusinessAddress = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: false),
                    RepresentativeName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    RepresentativeTitle = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    AuthorizationBasis = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    SigningLocation = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    OwnerPowerOfAttorneyRef = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: true),
                    PartnerId = table.Column<int>(type: "int", nullable: false),
                    RegistrationId = table.Column<int>(type: "int", nullable: true),
                    VehicleId = table.Column<int>(type: "int", nullable: true),
                    CustodyMode = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    ExploitationScope = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    OwnerSelfUseNoticeHours = table.Column<int>(type: "int", nullable: false),
                    AgreedWeekdayRate = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    AgreedWeekendRate = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    AgreedHolidayRate = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    AgreedHourlyRate = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    MaxAdminDiscountPercent = table.Column<decimal>(type: "decimal(5,2)", precision: 5, scale: 2, nullable: false),
                    PriceChangePolicy = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    CommissionRate = table.Column<decimal>(type: "decimal(5,2)", precision: 5, scale: 2, nullable: false),
                    CompanyRate = table.Column<decimal>(type: "decimal(5,2)", precision: 5, scale: 2, nullable: false),
                    EligibleRevenueDefinition = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    CrossPeriodRule = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: false),
                    MaintenanceLiabilityPolicy = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    PeriodicMaintenancePayer = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    EmergencyRepairLimit = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    IncidentNotifyHours = table.Column<int>(type: "int", nullable: false),
                    AccidentAndViolationPolicy = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    PaymentCycle = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    ReconciliationDayRangeStart = table.Column<int>(type: "int", nullable: false),
                    StatementSendDay = table.Column<int>(type: "int", nullable: false),
                    OwnerFeedbackBusinessDays = table.Column<int>(type: "int", nullable: false),
                    DisputeAndComplaintPolicy = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    StartDate = table.Column<DateTime>(type: "datetime2", nullable: false),
                    EndDate = table.Column<DateTime>(type: "datetime2", nullable: false),
                    TerminationNoticeDays = table.Column<int>(type: "int", nullable: false),
                    TermsAndConditions = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: true),
                    Status = table.Column<int>(type: "int", nullable: false),
                    IsImmutable = table.Column<bool>(type: "bit", nullable: false),
                    SentToOwnerAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    OwnerConfirmationEvidence = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    SignedDate = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CreatedByAdminId = table.Column<int>(type: "int", nullable: true),
                    ApprovedByAdminId = table.Column<int>(type: "int", nullable: true),
                    ContractDocumentUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    DocumentHash = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    Notes = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PartnerContracts", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PartnerContracts_Partners_PartnerId",
                        column: x => x.PartnerId,
                        principalTable: "Partners",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PartnerContracts_Users_ApprovedByAdminId",
                        column: x => x.ApprovedByAdminId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PartnerContracts_Users_CreatedByAdminId",
                        column: x => x.CreatedByAdminId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "PartnerDisputeRecords",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    DisputeCode = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    PartnerId = table.Column<int>(type: "int", nullable: false),
                    SettlementId = table.Column<int>(type: "int", nullable: true),
                    PartnerContractId = table.Column<int>(type: "int", nullable: true),
                    Title = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    OwnerReason = table.Column<string>(type: "nvarchar(1500)", maxLength: 1500, nullable: false),
                    DisputedAmount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    Status = table.Column<int>(type: "int", nullable: false),
                    FacilityResponse = table.Column<string>(type: "nvarchar(1500)", maxLength: 1500, nullable: true),
                    ResolutionMinutes = table.Column<string>(type: "nvarchar(1500)", maxLength: 1500, nullable: true),
                    AgreedAdjustmentNextPeriod = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    ReportedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    ResponseDeadlineAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    ResolvedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    HandledByAdminId = table.Column<int>(type: "int", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PartnerDisputeRecords", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PartnerDisputeRecords_PartnerContracts_PartnerContractId",
                        column: x => x.PartnerContractId,
                        principalTable: "PartnerContracts",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_PartnerDisputeRecords_PartnerSettlements_SettlementId",
                        column: x => x.SettlementId,
                        principalTable: "PartnerSettlements",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PartnerDisputeRecords_Partners_PartnerId",
                        column: x => x.PartnerId,
                        principalTable: "Partners",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "Vehicles",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    LicensePlate = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    Make = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    Model = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    Year = table.Column<int>(type: "int", nullable: false),
                    Color = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    Seats = table.Column<int>(type: "int", nullable: false),
                    Transmission = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    FuelType = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    CurrentOdometerKm = table.Column<int>(type: "int", nullable: false),
                    FuelLevelPercent = table.Column<int>(type: "int", nullable: false),
                    DailyRate = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    RequiredDeposit = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    OwnershipType = table.Column<int>(type: "int", nullable: false),
                    PartnerId = table.Column<int>(type: "int", nullable: true),
                    PartnerContractId = table.Column<int>(type: "int", nullable: true),
                    PhysicalStatus = table.Column<int>(type: "int", nullable: false),
                    ThumbnailUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    ImageUrlsJson = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    FeaturesJson = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    Description = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    Rating = table.Column<decimal>(type: "decimal(3,2)", nullable: false),
                    TotalTrips = table.Column<int>(type: "int", nullable: false),
                    FuelConsumption = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: true),
                    LocationAddress = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: true),
                    NoCollateralRequired = table.Column<bool>(type: "bit", nullable: false),
                    HasFastDelivery = table.Column<bool>(type: "bit", nullable: false),
                    DiscountPercent = table.Column<int>(type: "int", nullable: false),
                    HourlyRate4h = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    HourlyRate8h = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    SupportsSelfDrive = table.Column<bool>(type: "bit", nullable: false),
                    SupportsWithDriver = table.Column<bool>(type: "bit", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Vehicles", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Vehicles_PartnerContracts_PartnerContractId",
                        column: x => x.PartnerContractId,
                        principalTable: "PartnerContracts",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_Vehicles_Partners_PartnerId",
                        column: x => x.PartnerId,
                        principalTable: "Partners",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "PartnerRegistrations",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    RegistrationCode = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    RegistrationSource = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    ConfirmNoDisputeOrLien = table.Column<bool>(type: "bit", nullable: false),
                    RegistrationDocExpiry = table.Column<DateTime>(type: "datetime2", nullable: true),
                    InspectionExpiryDate = table.Column<DateTime>(type: "datetime2", nullable: true),
                    InsuranceExpiryDate = table.Column<DateTime>(type: "datetime2", nullable: true),
                    FullName = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    DateOfBirth = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CitizenId = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    CitizenIdIssueDate = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CitizenIdIssuePlace = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    PhoneNumber = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    Email = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    PermanentAddress = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: true),
                    ContactAddress = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: true),
                    BankAccountNumber = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: true),
                    BankName = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    BankBranch = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    Make = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    Model = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    Variant = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: true),
                    LicensePlate = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    VinNumber = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: true),
                    EngineNumber = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: true),
                    YearOfManufacture = table.Column<int>(type: "int", nullable: false),
                    Color = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: true),
                    Seats = table.Column<int>(type: "int", nullable: false),
                    Transmission = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    FuelType = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    CurrentOdometerKm = table.Column<int>(type: "int", nullable: false),
                    ExpectedRentalPricePerDay = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    VehicleDescription = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    FrontPhotoUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    RearPhotoUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    LeftSidePhotoUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    RightSidePhotoUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    InteriorPhotoUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    OdometerPhotoUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    EngineBayPhotoUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    RegistrationDocUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    InspectionCertificateUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    ProofOfOwnershipDocUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    InsuranceDocUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    ExpectedCooperationDuration = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    SpecialRequests = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    Notes = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    AgreeTerms = table.Column<bool>(type: "bit", nullable: false),
                    AgreeDataProcessing = table.Column<bool>(type: "bit", nullable: false),
                    Status = table.Column<int>(type: "int", nullable: false),
                    AssignedStaffId = table.Column<int>(type: "int", nullable: true),
                    ApprovedByAdminId = table.Column<int>(type: "int", nullable: true),
                    RejectionReason = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    SupplementNotes = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    AgreedCommissionRate = table.Column<decimal>(type: "decimal(5,2)", precision: 5, scale: 2, nullable: true),
                    PartnerId = table.Column<int>(type: "int", nullable: true),
                    VehicleId = table.Column<int>(type: "int", nullable: true),
                    PartnerContractId = table.Column<int>(type: "int", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    ApprovedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    RejectedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PartnerRegistrations", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PartnerRegistrations_Partners_PartnerId",
                        column: x => x.PartnerId,
                        principalTable: "Partners",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PartnerRegistrations_Users_ApprovedByAdminId",
                        column: x => x.ApprovedByAdminId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PartnerRegistrations_Users_AssignedStaffId",
                        column: x => x.AssignedStaffId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PartnerRegistrations_Vehicles_VehicleId",
                        column: x => x.VehicleId,
                        principalTable: "Vehicles",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "PartnerSettlementDeductions",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    SettlementId = table.Column<int>(type: "int", nullable: false),
                    VehicleId = table.Column<int>(type: "int", nullable: true),
                    Category = table.Column<int>(type: "int", nullable: false),
                    Description = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: false),
                    ContractualBasis = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: false),
                    Amount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    VoucherReference = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    VoucherDocumentUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    IsOwnerApproved = table.Column<bool>(type: "bit", nullable: false),
                    CreatedByUserId = table.Column<int>(type: "int", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PartnerSettlementDeductions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PartnerSettlementDeductions_PartnerSettlements_SettlementId",
                        column: x => x.SettlementId,
                        principalTable: "PartnerSettlements",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_PartnerSettlementDeductions_Vehicles_VehicleId",
                        column: x => x.VehicleId,
                        principalTable: "Vehicles",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "Rentals",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    BookingCode = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    CustomerId = table.Column<int>(type: "int", nullable: false),
                    VehicleId = table.Column<int>(type: "int", nullable: false),
                    StartDate = table.Column<DateTime>(type: "datetime2", nullable: false),
                    EndDate = table.Column<DateTime>(type: "datetime2", nullable: false),
                    DeliveryMethod = table.Column<int>(type: "int", nullable: false),
                    DeliveryAddress = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: true),
                    DeliveryDistanceKm = table.Column<decimal>(type: "decimal(6,2)", precision: 6, scale: 2, nullable: false),
                    DeliveryFee = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    RentalDays = table.Column<int>(type: "int", nullable: false),
                    DailyRateSnapshot = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    BaseRentalFee = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    DepositAmount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    TotalAmount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    ServiceMode = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    AddOnPassengerInsurance = table.Column<bool>(type: "bit", nullable: false),
                    AddOnChildSeat = table.Column<bool>(type: "bit", nullable: false),
                    AddOnExtendedDistanceKm = table.Column<int>(type: "int", nullable: false),
                    InsuranceFee = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    ExtraServiceFee = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    DiscountAmount = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    PromoCode = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: true),
                    TotalPenaltyAmount = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    DepositRefundAmount = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    DepositDeductedAmount = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    IsDepositRefunded = table.Column<bool>(type: "bit", nullable: false),
                    IsPartnerVehicle = table.Column<bool>(type: "bit", nullable: false),
                    PartnerId = table.Column<int>(type: "int", nullable: true),
                    PartnerContractId = table.Column<int>(type: "int", nullable: true),
                    PartnerCommissionRateSnapshot = table.Column<decimal>(type: "decimal(5,2)", precision: 5, scale: 2, nullable: true),
                    PartnerShareAmount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    CompanyShareAmount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    IsSettledWithPartner = table.Column<bool>(type: "bit", nullable: false),
                    Status = table.Column<int>(type: "int", nullable: false),
                    CustomerNotes = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    StaffNotes = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    RejectionReason = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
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
                    OverdueEscalatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    AssignedStaffId = table.Column<int>(type: "int", nullable: true),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    ConfirmedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    DepositedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    StartedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CompletedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CancelledAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Rentals", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Rentals_PartnerContracts_PartnerContractId",
                        column: x => x.PartnerContractId,
                        principalTable: "PartnerContracts",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_Rentals_Partners_PartnerId",
                        column: x => x.PartnerId,
                        principalTable: "Partners",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_Rentals_Users_AssignedStaffId",
                        column: x => x.AssignedStaffId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_Rentals_Users_CustomerId",
                        column: x => x.CustomerId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_Rentals_Vehicles_VehicleId",
                        column: x => x.VehicleId,
                        principalTable: "Vehicles",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "UserFavoriteVehicles",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    UserId = table.Column<int>(type: "int", nullable: false),
                    VehicleId = table.Column<int>(type: "int", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_UserFavoriteVehicles", x => x.Id);
                    table.ForeignKey(
                        name: "FK_UserFavoriteVehicles_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_UserFavoriteVehicles_Vehicles_VehicleId",
                        column: x => x.VehicleId,
                        principalTable: "Vehicles",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "VehicleBlockedSchedules",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    VehicleId = table.Column<int>(type: "int", nullable: false),
                    BlockType = table.Column<int>(type: "int", nullable: false),
                    StartTime = table.Column<DateTime>(type: "datetime2", nullable: false),
                    EndTime = table.Column<DateTime>(type: "datetime2", nullable: false),
                    Reason = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    ServiceProvider = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: true),
                    EstimatedCost = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    ActualCost = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    OdometerAtService = table.Column<int>(type: "int", nullable: true),
                    Status = table.Column<int>(type: "int", nullable: false),
                    CreatedByUserId = table.Column<int>(type: "int", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    CompletedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_VehicleBlockedSchedules", x => x.Id);
                    table.ForeignKey(
                        name: "FK_VehicleBlockedSchedules_Users_CreatedByUserId",
                        column: x => x.CreatedByUserId,
                        principalTable: "Users",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_VehicleBlockedSchedules_Vehicles_VehicleId",
                        column: x => x.VehicleId,
                        principalTable: "Vehicles",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "VehicleDocuments",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    VehicleId = table.Column<int>(type: "int", nullable: false),
                    DocumentType = table.Column<int>(type: "int", nullable: false),
                    DocumentNumber = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: true),
                    ExpiryDate = table.Column<DateOnly>(type: "date", nullable: false),
                    ScanPath = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    ScanSha256 = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: true),
                    Note = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                    CreatedByUserId = table.Column<int>(type: "int", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    VerifiedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    VerifiedByUserId = table.Column<int>(type: "int", nullable: true),
                    VoidedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    VoidReason = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_VehicleDocuments", x => x.Id);
                    table.ForeignKey(
                        name: "FK_VehicleDocuments_Vehicles_VehicleId",
                        column: x => x.VehicleId,
                        principalTable: "Vehicles",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "VehicleInspectionRecords",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    RegistrationId = table.Column<int>(type: "int", nullable: false),
                    InspectorStaffId = table.Column<int>(type: "int", nullable: false),
                    InspectionDate = table.Column<DateTime>(type: "datetime2", nullable: false),
                    ExteriorStatus = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: false),
                    InteriorStatus = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: false),
                    TireStatus = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: false),
                    EngineAndTransmissionStatus = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: false),
                    ElectricalAndLightingStatus = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: false),
                    AirConditioningStatus = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: false),
                    SafetyEquipmentStatus = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: false),
                    ActualOdometerKm = table.Column<int>(type: "int", nullable: false),
                    ActualFuelPercent = table.Column<int>(type: "int", nullable: false),
                    ExistingScratchesAndDamages = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    IncludedAccessories = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    OwnerConfirmationNote = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    Result = table.Column<int>(type: "int", nullable: false),
                    IsPassed = table.Column<bool>(type: "bit", nullable: false),
                    OverallEvaluation = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    Recommendations = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    InspectionPhotosJson = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_VehicleInspectionRecords", x => x.Id);
                    table.ForeignKey(
                        name: "FK_VehicleInspectionRecords_PartnerRegistrations_RegistrationId",
                        column: x => x.RegistrationId,
                        principalTable: "PartnerRegistrations",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_VehicleInspectionRecords_Users_InspectorStaffId",
                        column: x => x.InspectorStaffId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "PartnerSettlementDetails",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    SettlementId = table.Column<int>(type: "int", nullable: false),
                    RentalId = table.Column<int>(type: "int", nullable: false),
                    RentalRevenue = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    SharedAmount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    DeductionAmount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    DamageCredit = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    Notes = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PartnerSettlementDetails", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PartnerSettlementDetails_PartnerSettlements_SettlementId",
                        column: x => x.SettlementId,
                        principalTable: "PartnerSettlements",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_PartnerSettlementDetails_Rentals_RentalId",
                        column: x => x.RentalId,
                        principalTable: "Rentals",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "PartnerVehicleIncidents",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    IncidentCode = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    PartnerId = table.Column<int>(type: "int", nullable: false),
                    VehicleId = table.Column<int>(type: "int", nullable: false),
                    RentalId = table.Column<int>(type: "int", nullable: true),
                    IncidentType = table.Column<int>(type: "int", nullable: false),
                    OccurredAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    OwnerNotifiedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    Summary = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    ResponsibleParty = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    EstimatedTotalLoss = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    InsuranceCoveredAmount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    InsuranceDeductibleAmount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    CustomerCompensatedAmount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    OwnerLiabilityAmount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    EvidenceReference = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    Status = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    CreatedByUserId = table.Column<int>(type: "int", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PartnerVehicleIncidents", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PartnerVehicleIncidents_Partners_PartnerId",
                        column: x => x.PartnerId,
                        principalTable: "Partners",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PartnerVehicleIncidents_Rentals_RentalId",
                        column: x => x.RentalId,
                        principalTable: "Rentals",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_PartnerVehicleIncidents_Vehicles_VehicleId",
                        column: x => x.VehicleId,
                        principalTable: "Vehicles",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "RentalContracts",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ContractCode = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    RentalId = table.Column<int>(type: "int", nullable: false),
                    CustomerId = table.Column<int>(type: "int", nullable: false),
                    VehicleId = table.Column<int>(type: "int", nullable: false),
                    CreatedByStaffId = table.Column<int>(type: "int", nullable: true),
                    TermsAndConditions = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Status = table.Column<int>(type: "int", nullable: false),
                    SignedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CustomerSignatureName = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    CustomerSignedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CustomerIpAddress = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: true),
                    PrintedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    PrintedByStaffId = table.Column<int>(type: "int", nullable: true),
                    SecureDocumentPath = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    DocumentFileName = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: true),
                    SignedSnapshotJson = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    SignatureSha256 = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: true),
                    ClosedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RentalContracts", x => x.Id);
                    table.ForeignKey(
                        name: "FK_RentalContracts_Rentals_RentalId",
                        column: x => x.RentalId,
                        principalTable: "Rentals",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_RentalContracts_Users_CreatedByStaffId",
                        column: x => x.CreatedByStaffId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_RentalContracts_Users_CustomerId",
                        column: x => x.CustomerId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_RentalContracts_Vehicles_VehicleId",
                        column: x => x.VehicleId,
                        principalTable: "Vehicles",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "RentalFollowUps",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    RentalId = table.Column<int>(type: "int", nullable: false),
                    Kind = table.Column<int>(type: "int", nullable: false),
                    Channel = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: true),
                    Outcome = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: true),
                    Note = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    PromisedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    OldEndDate = table.Column<DateTime>(type: "datetime2", nullable: true),
                    NewEndDate = table.Column<DateTime>(type: "datetime2", nullable: true),
                    Amount = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    HandledAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CreatedByUserId = table.Column<int>(type: "int", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RentalFollowUps", x => x.Id);
                    table.ForeignKey(
                        name: "FK_RentalFollowUps_Rentals_RentalId",
                        column: x => x.RentalId,
                        principalTable: "Rentals",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_RentalFollowUps_Users_CreatedByUserId",
                        column: x => x.CreatedByUserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "VehicleHandoverRecords",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    RentalId = table.Column<int>(type: "int", nullable: false),
                    HandoverType = table.Column<int>(type: "int", nullable: false),
                    HandoverTime = table.Column<DateTime>(type: "datetime2", nullable: false),
                    StaffId = table.Column<int>(type: "int", nullable: true),
                    RecipientName = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    RecipientPhone = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    OdometerKm = table.Column<int>(type: "int", nullable: false),
                    FuelLevelPercent = table.Column<int>(type: "int", nullable: false),
                    VehicleConditionNote = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    IncludedAccessories = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    StaffSignatureNote = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    CustomerSignatureNote = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    FrontImageUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    RearImageUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    LeftSideImageUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    RightSideImageUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    DashboardImageUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    ExcessKm = table.Column<int>(type: "int", nullable: false),
                    ExcessKmPenalty = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    FuelShortagePercent = table.Column<int>(type: "int", nullable: false),
                    FuelPenalty = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    LateHours = table.Column<int>(type: "int", nullable: false),
                    LatePenalty = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    CleaningPenalty = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    DamagePenalty = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    TotalPenalty = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    CustomerConfirmedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_VehicleHandoverRecords", x => x.Id);
                    table.ForeignKey(
                        name: "FK_VehicleHandoverRecords_Rentals_RentalId",
                        column: x => x.RentalId,
                        principalTable: "Rentals",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_VehicleHandoverRecords_Users_StaffId",
                        column: x => x.StaffId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "VehicleDamages",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    RentalId = table.Column<int>(type: "int", nullable: true),
                    VehicleId = table.Column<int>(type: "int", nullable: false),
                    HandoverRecordId = table.Column<int>(type: "int", nullable: true),
                    Description = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    SeverityLevel = table.Column<int>(type: "int", nullable: false),
                    EstimatedRepairCost = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    ActualRepairCost = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    CompensationChargedToCustomer = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    Status = table.Column<int>(type: "int", nullable: false),
                    RepairQuoteRef = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    SecurePhotoPathsJson = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: true),
                    DiscoveredAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    ResolvedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_VehicleDamages", x => x.Id);
                    table.ForeignKey(
                        name: "FK_VehicleDamages_Rentals_RentalId",
                        column: x => x.RentalId,
                        principalTable: "Rentals",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_VehicleDamages_VehicleHandoverRecords_HandoverRecordId",
                        column: x => x.HandoverRecordId,
                        principalTable: "VehicleHandoverRecords",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_VehicleDamages_Vehicles_VehicleId",
                        column: x => x.VehicleId,
                        principalTable: "Vehicles",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_AuditLogs_EntityName_EntityId",
                table: "AuditLogs",
                columns: new[] { "EntityName", "EntityId" });

            migrationBuilder.CreateIndex(
                name: "IX_AuditLogs_Timestamp",
                table: "AuditLogs",
                column: "Timestamp");

            migrationBuilder.CreateIndex(
                name: "IX_AuditLogs_UserId",
                table: "AuditLogs",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_CashShiftClosings_ReviewedByUserId",
                table: "CashShiftClosings",
                column: "ReviewedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_CashShiftClosings_StaffId",
                table: "CashShiftClosings",
                column: "StaffId");

            migrationBuilder.CreateIndex(
                name: "IX_FinancialTransactions_RecordedByStaffId",
                table: "FinancialTransactions",
                column: "RecordedByStaffId");

            migrationBuilder.CreateIndex(
                name: "IX_FinancialTransactions_RentalId_TransactionType",
                table: "FinancialTransactions",
                columns: new[] { "RentalId", "TransactionType" });

            migrationBuilder.CreateIndex(
                name: "IX_FinancialTransactions_TransactionCode",
                table: "FinancialTransactions",
                column: "TransactionCode",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Notifications_RentalId",
                table: "Notifications",
                column: "RentalId");

            migrationBuilder.CreateIndex(
                name: "IX_Notifications_UserId_ReadAt",
                table: "Notifications",
                columns: new[] { "UserId", "ReadAt" });

            migrationBuilder.CreateIndex(
                name: "IX_OperatingExpenses_PartnerSettlementId",
                table: "OperatingExpenses",
                column: "PartnerSettlementId");

            migrationBuilder.CreateIndex(
                name: "IX_OperatingExpenses_RecordedByUserId",
                table: "OperatingExpenses",
                column: "RecordedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_OperatingExpenses_VehicleId",
                table: "OperatingExpenses",
                column: "VehicleId");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerContractAppendices_AppendixCode",
                table: "PartnerContractAppendices",
                column: "AppendixCode",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PartnerContractAppendices_CreatedByAdminId",
                table: "PartnerContractAppendices",
                column: "CreatedByAdminId");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerContractAppendices_PartnerContractId",
                table: "PartnerContractAppendices",
                column: "PartnerContractId");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerContractAppendices_VehicleId",
                table: "PartnerContractAppendices",
                column: "VehicleId");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerContracts_ApprovedByAdminId",
                table: "PartnerContracts",
                column: "ApprovedByAdminId");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerContracts_ContractCode",
                table: "PartnerContracts",
                column: "ContractCode",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PartnerContracts_CreatedByAdminId",
                table: "PartnerContracts",
                column: "CreatedByAdminId");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerContracts_PartnerId",
                table: "PartnerContracts",
                column: "PartnerId");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerContracts_RegistrationId",
                table: "PartnerContracts",
                column: "RegistrationId");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerContracts_VehicleId",
                table: "PartnerContracts",
                column: "VehicleId");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerDisputeRecords_DisputeCode",
                table: "PartnerDisputeRecords",
                column: "DisputeCode",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PartnerDisputeRecords_PartnerContractId",
                table: "PartnerDisputeRecords",
                column: "PartnerContractId");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerDisputeRecords_PartnerId",
                table: "PartnerDisputeRecords",
                column: "PartnerId");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerDisputeRecords_SettlementId",
                table: "PartnerDisputeRecords",
                column: "SettlementId");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerRegistrations_ApprovedByAdminId",
                table: "PartnerRegistrations",
                column: "ApprovedByAdminId");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerRegistrations_AssignedStaffId",
                table: "PartnerRegistrations",
                column: "AssignedStaffId");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerRegistrations_LicensePlate",
                table: "PartnerRegistrations",
                column: "LicensePlate");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerRegistrations_PartnerId",
                table: "PartnerRegistrations",
                column: "PartnerId");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerRegistrations_PhoneNumber",
                table: "PartnerRegistrations",
                column: "PhoneNumber");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerRegistrations_RegistrationCode",
                table: "PartnerRegistrations",
                column: "RegistrationCode",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PartnerRegistrations_Status",
                table: "PartnerRegistrations",
                column: "Status");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerRegistrations_VehicleId",
                table: "PartnerRegistrations",
                column: "VehicleId");

            migrationBuilder.CreateIndex(
                name: "IX_Partners_PhoneNumber",
                table: "Partners",
                column: "PhoneNumber");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerSettlementDeductions_SettlementId",
                table: "PartnerSettlementDeductions",
                column: "SettlementId");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerSettlementDeductions_VehicleId",
                table: "PartnerSettlementDeductions",
                column: "VehicleId");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerSettlementDetails_RentalId",
                table: "PartnerSettlementDetails",
                column: "RentalId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PartnerSettlementDetails_SettlementId",
                table: "PartnerSettlementDetails",
                column: "SettlementId");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerSettlements_ConfirmedByAdminId",
                table: "PartnerSettlements",
                column: "ConfirmedByAdminId");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerSettlements_CreatedByUserId",
                table: "PartnerSettlements",
                column: "CreatedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerSettlements_PaidByStaffId",
                table: "PartnerSettlements",
                column: "PaidByStaffId");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerSettlements_PartnerId",
                table: "PartnerSettlements",
                column: "PartnerId");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerSettlements_SettlementCode",
                table: "PartnerSettlements",
                column: "SettlementCode",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PartnerVehicleIncidents_IncidentCode",
                table: "PartnerVehicleIncidents",
                column: "IncidentCode",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PartnerVehicleIncidents_PartnerId",
                table: "PartnerVehicleIncidents",
                column: "PartnerId");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerVehicleIncidents_RentalId",
                table: "PartnerVehicleIncidents",
                column: "RentalId");

            migrationBuilder.CreateIndex(
                name: "IX_PartnerVehicleIncidents_VehicleId",
                table: "PartnerVehicleIncidents",
                column: "VehicleId");

            migrationBuilder.CreateIndex(
                name: "IX_RentalContracts_ContractCode",
                table: "RentalContracts",
                column: "ContractCode",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_RentalContracts_CreatedByStaffId",
                table: "RentalContracts",
                column: "CreatedByStaffId");

            migrationBuilder.CreateIndex(
                name: "IX_RentalContracts_CustomerId",
                table: "RentalContracts",
                column: "CustomerId");

            migrationBuilder.CreateIndex(
                name: "IX_RentalContracts_RentalId",
                table: "RentalContracts",
                column: "RentalId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_RentalContracts_VehicleId",
                table: "RentalContracts",
                column: "VehicleId");

            migrationBuilder.CreateIndex(
                name: "IX_RentalFollowUps_CreatedByUserId",
                table: "RentalFollowUps",
                column: "CreatedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_RentalFollowUps_RentalId_Kind_CreatedAt",
                table: "RentalFollowUps",
                columns: new[] { "RentalId", "Kind", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_Rentals_AssignedStaffId",
                table: "Rentals",
                column: "AssignedStaffId");

            migrationBuilder.CreateIndex(
                name: "IX_Rentals_BookingCode",
                table: "Rentals",
                column: "BookingCode",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Rentals_CustomerId",
                table: "Rentals",
                column: "CustomerId");

            migrationBuilder.CreateIndex(
                name: "IX_Rentals_PartnerContractId",
                table: "Rentals",
                column: "PartnerContractId");

            migrationBuilder.CreateIndex(
                name: "IX_Rentals_PartnerId",
                table: "Rentals",
                column: "PartnerId");

            migrationBuilder.CreateIndex(
                name: "IX_Rentals_Vehicle_Schedule_Status",
                table: "Rentals",
                columns: new[] { "VehicleId", "StartDate", "EndDate", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_SecureDocuments_EntityType_EntityId",
                table: "SecureDocuments",
                columns: new[] { "EntityType", "EntityId" });

            migrationBuilder.CreateIndex(
                name: "IX_SecureDocuments_UploadedByUserId",
                table: "SecureDocuments",
                column: "UploadedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_UserFavoriteVehicles_UserId_VehicleId",
                table: "UserFavoriteVehicles",
                columns: new[] { "UserId", "VehicleId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_UserFavoriteVehicles_VehicleId",
                table: "UserFavoriteVehicles",
                column: "VehicleId");

            migrationBuilder.CreateIndex(
                name: "IX_UserPaymentCards_UserId",
                table: "UserPaymentCards",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_Users_PhoneNumber",
                table: "Users",
                column: "PhoneNumber");

            migrationBuilder.CreateIndex(
                name: "IX_Users_Username",
                table: "Users",
                column: "Username",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_BlockedSchedules_Vehicle_Time_Status",
                table: "VehicleBlockedSchedules",
                columns: new[] { "VehicleId", "StartTime", "EndTime", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_VehicleBlockedSchedules_CreatedByUserId",
                table: "VehicleBlockedSchedules",
                column: "CreatedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_VehicleDamages_HandoverRecordId",
                table: "VehicleDamages",
                column: "HandoverRecordId");

            migrationBuilder.CreateIndex(
                name: "IX_VehicleDamages_RentalId",
                table: "VehicleDamages",
                column: "RentalId");

            migrationBuilder.CreateIndex(
                name: "IX_VehicleDamages_VehicleId",
                table: "VehicleDamages",
                column: "VehicleId");

            migrationBuilder.CreateIndex(
                name: "UX_VehicleDocuments_Current",
                table: "VehicleDocuments",
                columns: new[] { "VehicleId", "DocumentType", "ExpiryDate" },
                unique: true,
                filter: "[VoidedAt] IS NULL");

            migrationBuilder.CreateIndex(
                name: "IX_VehicleHandoverRecords_RentalId",
                table: "VehicleHandoverRecords",
                column: "RentalId");

            migrationBuilder.CreateIndex(
                name: "IX_VehicleHandoverRecords_StaffId",
                table: "VehicleHandoverRecords",
                column: "StaffId");

            migrationBuilder.CreateIndex(
                name: "IX_VehicleInspectionRecords_InspectorStaffId",
                table: "VehicleInspectionRecords",
                column: "InspectorStaffId");

            migrationBuilder.CreateIndex(
                name: "IX_VehicleInspectionRecords_RegistrationId",
                table: "VehicleInspectionRecords",
                column: "RegistrationId");

            migrationBuilder.CreateIndex(
                name: "IX_Vehicles_LicensePlate",
                table: "Vehicles",
                column: "LicensePlate",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Vehicles_OwnershipType",
                table: "Vehicles",
                column: "OwnershipType");

            migrationBuilder.CreateIndex(
                name: "IX_Vehicles_PartnerContractId",
                table: "Vehicles",
                column: "PartnerContractId");

            migrationBuilder.CreateIndex(
                name: "IX_Vehicles_PartnerId",
                table: "Vehicles",
                column: "PartnerId");

            migrationBuilder.CreateIndex(
                name: "IX_Vehicles_PhysicalStatus",
                table: "Vehicles",
                column: "PhysicalStatus");

            migrationBuilder.AddForeignKey(
                name: "FK_FinancialTransactions_Rentals_RentalId",
                table: "FinancialTransactions",
                column: "RentalId",
                principalTable: "Rentals",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Notifications_Rentals_RentalId",
                table: "Notifications",
                column: "RentalId",
                principalTable: "Rentals",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_OperatingExpenses_Vehicles_VehicleId",
                table: "OperatingExpenses",
                column: "VehicleId",
                principalTable: "Vehicles",
                principalColumn: "Id");

            migrationBuilder.AddForeignKey(
                name: "FK_PartnerContractAppendices_PartnerContracts_PartnerContractId",
                table: "PartnerContractAppendices",
                column: "PartnerContractId",
                principalTable: "PartnerContracts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_PartnerContractAppendices_Vehicles_VehicleId",
                table: "PartnerContractAppendices",
                column: "VehicleId",
                principalTable: "Vehicles",
                principalColumn: "Id");

            migrationBuilder.AddForeignKey(
                name: "FK_PartnerContracts_PartnerRegistrations_RegistrationId",
                table: "PartnerContracts",
                column: "RegistrationId",
                principalTable: "PartnerRegistrations",
                principalColumn: "Id");

            migrationBuilder.AddForeignKey(
                name: "FK_PartnerContracts_Vehicles_VehicleId",
                table: "PartnerContracts",
                column: "VehicleId",
                principalTable: "Vehicles",
                principalColumn: "Id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_PartnerContracts_Users_ApprovedByAdminId",
                table: "PartnerContracts");

            migrationBuilder.DropForeignKey(
                name: "FK_PartnerContracts_Users_CreatedByAdminId",
                table: "PartnerContracts");

            migrationBuilder.DropForeignKey(
                name: "FK_PartnerRegistrations_Users_ApprovedByAdminId",
                table: "PartnerRegistrations");

            migrationBuilder.DropForeignKey(
                name: "FK_PartnerRegistrations_Users_AssignedStaffId",
                table: "PartnerRegistrations");

            migrationBuilder.DropForeignKey(
                name: "FK_PartnerContracts_Vehicles_VehicleId",
                table: "PartnerContracts");

            migrationBuilder.DropForeignKey(
                name: "FK_PartnerRegistrations_Vehicles_VehicleId",
                table: "PartnerRegistrations");

            migrationBuilder.DropTable(
                name: "AuditLogs");

            migrationBuilder.DropTable(
                name: "CashShiftClosings");

            migrationBuilder.DropTable(
                name: "FacilityPolicies");

            migrationBuilder.DropTable(
                name: "FinancialTransactions");

            migrationBuilder.DropTable(
                name: "Notifications");

            migrationBuilder.DropTable(
                name: "OperatingExpenses");

            migrationBuilder.DropTable(
                name: "PartnerContractAppendices");

            migrationBuilder.DropTable(
                name: "PartnerDisputeRecords");

            migrationBuilder.DropTable(
                name: "PartnerSettlementDeductions");

            migrationBuilder.DropTable(
                name: "PartnerSettlementDetails");

            migrationBuilder.DropTable(
                name: "PartnerVehicleIncidents");

            migrationBuilder.DropTable(
                name: "RentalContracts");

            migrationBuilder.DropTable(
                name: "RentalFollowUps");

            migrationBuilder.DropTable(
                name: "SecureDocuments");

            migrationBuilder.DropTable(
                name: "UserFavoriteVehicles");

            migrationBuilder.DropTable(
                name: "UserPaymentCards");

            migrationBuilder.DropTable(
                name: "VehicleBlockedSchedules");

            migrationBuilder.DropTable(
                name: "VehicleDamages");

            migrationBuilder.DropTable(
                name: "VehicleDocuments");

            migrationBuilder.DropTable(
                name: "VehicleInspectionRecords");

            migrationBuilder.DropTable(
                name: "PartnerSettlements");

            migrationBuilder.DropTable(
                name: "VehicleHandoverRecords");

            migrationBuilder.DropTable(
                name: "Rentals");

            migrationBuilder.DropTable(
                name: "Users");

            migrationBuilder.DropTable(
                name: "Vehicles");

            migrationBuilder.DropTable(
                name: "PartnerContracts");

            migrationBuilder.DropTable(
                name: "PartnerRegistrations");

            migrationBuilder.DropTable(
                name: "Partners");
        }
    }
}
