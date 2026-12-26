using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;
using CarRental.Api.Domain.Entities;
using CarRental.Api.Infrastructure.Security;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace CarRental.Api.Infrastructure.Data;

public class CarRentalDbContext : DbContext
{
    public CarRentalDbContext(DbContextOptions<CarRentalDbContext> options) : base(options)
    {
    }

    public DbSet<User> Users => Set<User>();
    public DbSet<Partner> Partners => Set<Partner>();
    public DbSet<Vehicle> Vehicles => Set<Vehicle>();
    public DbSet<Rental> Rentals => Set<Rental>();
    public DbSet<VehicleBlockedSchedule> VehicleBlockedSchedules => Set<VehicleBlockedSchedule>();
    public DbSet<RentalContract> RentalContracts => Set<RentalContract>();
    public DbSet<VehicleHandoverRecord> VehicleHandoverRecords => Set<VehicleHandoverRecord>();
    public DbSet<VehicleDamage> VehicleDamages => Set<VehicleDamage>();
    public DbSet<FacilityPolicy> FacilityPolicies => Set<FacilityPolicy>();
    public DbSet<OperatingExpense> OperatingExpenses => Set<OperatingExpense>();
    public DbSet<RentalFollowUp> RentalFollowUps => Set<RentalFollowUp>();
    public DbSet<CashShiftClosing> CashShiftClosings => Set<CashShiftClosing>();
    public DbSet<ShiftHandover> ShiftHandovers => Set<ShiftHandover>();
    public DbSet<ShiftHandoverItem> ShiftHandoverItems => Set<ShiftHandoverItem>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<FinancialTransaction> FinancialTransactions => Set<FinancialTransaction>();
    public DbSet<SalesInvoice> SalesInvoices => Set<SalesInvoice>();
    public DbSet<VehicleReview> VehicleReviews => Set<VehicleReview>();
    public DbSet<PartnerSettlement> PartnerSettlements => Set<PartnerSettlement>();
    public DbSet<PartnerSettlementDetail> PartnerSettlementDetails => Set<PartnerSettlementDetail>();
    public DbSet<VehicleDocument> VehicleDocuments => Set<VehicleDocument>();
    public DbSet<SecureDocument> SecureDocuments => Set<SecureDocument>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();
    public DbSet<UserToken> UserTokens => Set<UserToken>();
    public DbSet<UserFavoriteVehicle> UserFavoriteVehicles => Set<UserFavoriteVehicle>();
    public DbSet<PartnerRegistration> PartnerRegistrations => Set<PartnerRegistration>();
    public DbSet<VehicleInspectionRecord> VehicleInspectionRecords => Set<VehicleInspectionRecord>();
    public DbSet<PartnerContract> PartnerContracts => Set<PartnerContract>();
    public DbSet<PartnerContractAppendix> PartnerContractAppendices => Set<PartnerContractAppendix>();
    public DbSet<PartnerSettlementDeduction> PartnerSettlementDeductions => Set<PartnerSettlementDeduction>();
    public DbSet<PartnerVehicleIncident> PartnerVehicleIncidents => Set<PartnerVehicleIncident>();
    public DbSet<PartnerDisputeRecord> PartnerDisputeRecords => Set<PartnerDisputeRecord>();

    // Mọi mốc giờ lưu theo UTC. Đánh dấu khi đọc ra để JSON có hậu tố Z, trình duyệt mới đổi đúng sang giờ Việt Nam.
    private sealed class UtcDateTimeConverter : Microsoft.EntityFrameworkCore.Storage.ValueConversion.ValueConverter<DateTime, DateTime>
    {
        public UtcDateTimeConverter() : base(v => v, v => DateTime.SpecifyKind(v, DateTimeKind.Utc)) { }
    }

    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        configurationBuilder.Properties<DateTime>().HaveConversion<UtcDateTimeConverter>();
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // 1. Users
        modelBuilder.Entity<User>(entity =>
        {
            entity.HasIndex(u => u.Username).IsUnique();
            // Số điện thoại đã có chỉ mục duy nhất UX_Users_Phone (migration SchemaRules), không cần thêm chỉ mục thường
            entity.Property(u => u.Role).HasConversion<int>();
            entity.Property(u => u.RiskLevel).HasConversion<int>();
            entity.HasIndex(u => u.RiskLevel).HasFilter("[RiskLevel] > 0");
            entity.HasOne<User>().WithMany().HasForeignKey(u => u.RiskFlaggedByUserId).OnDelete(DeleteBehavior.NoAction);
            // Đánh dấu khách phải có lý do, ngày và người đánh dấu; bỏ đánh dấu thì xoá hết
            entity.ToTable(t => t.HasCheckConstraint("CK_Users_Risk",
                "([RiskLevel] = 0 AND [RiskNote] IS NULL AND [RiskFlaggedAt] IS NULL AND [RiskFlaggedByUserId] IS NULL) OR ([RiskLevel] IN (1, 2) AND [RiskNote] IS NOT NULL AND LEN([RiskNote]) >= 10 AND [RiskFlaggedAt] IS NOT NULL AND [RiskFlaggedByUserId] IS NOT NULL)"));
            entity.Property(u => u.DrivingLicenseStatus).HasConversion<int>();
            // CCCD, GPLX lưu mã hoá; một số chỉ thuộc một tài khoản, kiểm tra trên mã tra cứu
            entity.Property(u => u.CitizenId).HasConversion((ValueConverter)Encrypted);
            entity.Property(u => u.DrivingLicenseNumber).HasConversion((ValueConverter)Encrypted);
            entity.Property(u => u.RefundAccountNumber).HasConversion((ValueConverter)Encrypted);
            entity.ToTable(t => t.HasCheckConstraint("CK_Users_RefundAccount",
                "([RefundAccountNumber] IS NULL AND [RefundBankName] IS NULL AND [RefundAccountName] IS NULL) OR ([RefundAccountNumber] IS NOT NULL AND [RefundBankName] IS NOT NULL AND LEN([RefundBankName]) > 0 AND [RefundAccountName] IS NOT NULL AND LEN([RefundAccountName]) > 0)"));
            entity.Property(u => u.CitizenIdLookup).IsUnicode(false).IsFixedLength();
            entity.Property(u => u.DrivingLicenseNumberLookup).IsUnicode(false).IsFixedLength();
            entity.HasIndex(u => u.CitizenIdLookup).IsUnique().HasDatabaseName("UX_Users_CitizenIdLookup").HasFilter("[CitizenIdLookup] IS NOT NULL");
            entity.HasIndex(u => u.DrivingLicenseNumberLookup).IsUnique().HasDatabaseName("UX_Users_DrivingLicenseNumberLookup").HasFilter("[DrivingLicenseNumberLookup] IS NOT NULL");
        });

        // 2. Partners
        modelBuilder.Entity<Partner>(entity =>
        {
            // Mã nhận chủ xe cũ theo số điện thoại khi duyệt hồ sơ mới, nên số điện thoại phải là duy nhất
            entity.HasIndex(p => p.PhoneNumber).IsUnique().HasDatabaseName("UX_Partners_Phone");
            entity.ToTable(t =>
            {
                t.HasCheckConstraint("CK_Partners_Values", "[RevenueSharePercentage] >= 0 AND [RevenueSharePercentage] <= 100 AND LEN([FullName]) > 0 AND LEN([PhoneNumber]) >= 9");
            });
            entity.Property(p => p.RevenueSharePercentage).HasPrecision(5, 2);
            entity.Property(p => p.CitizenId).HasConversion((ValueConverter)Encrypted);
            entity.Property(p => p.CitizenIdLookup).IsUnicode(false).IsFixedLength();
            // Một người (theo CCCD) chỉ một hồ sơ chủ xe; trước đây chỉ kiểm trong mã
            entity.HasIndex(p => p.CitizenIdLookup).IsUnique().HasFilter("[CitizenIdLookup] IS NOT NULL").HasDatabaseName("UX_Partners_CitizenIdLookup");
        });

        // 3. Vehicles
        modelBuilder.Entity<Vehicle>(entity =>
        {
            entity.HasIndex(v => v.LicensePlate).IsUnique();
            entity.HasIndex(v => v.PhysicalStatus);
            entity.HasIndex(v => v.OwnershipType);

            entity.Property(v => v.OwnershipType).HasConversion<int>();
            entity.Property(v => v.PhysicalStatus).HasConversion<int>();
            entity.Property(v => v.DailyRate).HasPrecision(18, 2);
            entity.Property(v => v.RequiredDeposit).HasPrecision(18, 2);
            entity.ToTable(t => t.HasCheckConstraint("CK_Vehicles_Depreciation",
                "([PurchasePrice] IS NULL OR ([PurchasePrice] > 0 AND [PurchaseDate] IS NOT NULL AND [ResidualValue] >= 0 AND [ResidualValue] < [PurchasePrice])) AND [UsefulLifeMonths] BETWEEN 12 AND 240"));

            entity.HasOne(v => v.Partner)
                .WithMany(p => p.PartnerVehicles)
                .HasForeignKey(v => v.PartnerId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // 4. Rentals
        modelBuilder.Entity<RentalFollowUp>(entity =>
        {
            entity.Property(f => f.Kind).HasConversion<int>();
            entity.HasOne(f => f.Rental).WithMany(r => r.FollowUps).HasForeignKey(f => f.RentalId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(f => f.CreatedBy).WithMany().HasForeignKey(f => f.CreatedByUserId).OnDelete(DeleteBehavior.Restrict);
            entity.HasIndex(f => new { f.RentalId, f.Kind, f.CreatedAt });
        });

        // Chi phí đã ghi sổ không được mất theo tài khoản người ghi
        modelBuilder.Entity<OperatingExpense>()
            .HasOne(e => e.RecordedByUser).WithMany().HasForeignKey(e => e.RecordedByUserId).OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<Notification>(entity =>
        {
            entity.Property(n => n.EmailStatus).HasConversion<int>();
            entity.HasOne(n => n.User).WithMany().HasForeignKey(n => n.UserId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(n => n.Rental).WithMany().HasForeignKey(n => n.RentalId).OnDelete(DeleteBehavior.Restrict);
            entity.HasIndex(n => new { n.UserId, n.ReadAt });
        });

        modelBuilder.Entity<ShiftHandover>(entity =>
        {
            entity.ToTable("ShiftHandovers", t =>
            {
                t.HasCheckConstraint("CK_ShiftHandovers_DifferentStaff", "[FromStaffId] <> [ToStaffId]");
                t.HasCheckConstraint("CK_ShiftHandovers_Status", "[Status] IN (1,2,3,4)");
                t.HasCheckConstraint("CK_ShiftHandovers_Responded", "[Status] = 1 OR [Status] = 4 OR [RespondedAt] IS NOT NULL");
            });
            entity.Property(h => h.Status).HasConversion<int>();
            entity.HasIndex(h => h.HandoverCode).IsUnique();
            // Mỗi nhân viên chỉ có một bàn giao đang chờ nhận
            entity.HasIndex(h => h.FromStaffId).IsUnique().HasFilter("[Status] = 1").HasDatabaseName("UX_ShiftHandovers_OnePendingPerStaff");
            entity.HasIndex(h => new { h.ToStaffId, h.Status });
            entity.HasOne(h => h.FromStaff).WithMany().HasForeignKey(h => h.FromStaffId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(h => h.ToStaff).WithMany().HasForeignKey(h => h.ToStaffId).OnDelete(DeleteBehavior.Restrict);
            entity.HasMany(h => h.Items).WithOne(i => i.ShiftHandover).HasForeignKey(i => i.ShiftHandoverId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ShiftHandoverItem>(entity =>
        {
            entity.HasIndex(i => new { i.ShiftHandoverId, i.RentalId }).IsUnique();
            entity.HasOne(i => i.Rental).WithMany().HasForeignKey(i => i.RentalId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<CashShiftClosing>(entity =>
        {
            entity.Property(c => c.Status).HasConversion<int>();
            entity.HasOne(c => c.Staff).WithMany().HasForeignKey(c => c.StaffId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(c => c.ReviewedBy).WithMany().HasForeignKey(c => c.ReviewedByUserId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<Rental>(entity =>
        {
            // Bảng có trigger thì EF không được dùng mệnh đề OUTPUT khi ghi
            entity.ToTable("Rentals", t => t.HasTrigger("TR_Rentals_NoOverlap"));
            // Một đơn thuê lưu ở bốn bảng quan hệ 1-1 cùng khoá Id; lớp Rental giữ nguyên nên mã nghiệp vụ không đổi.
            // Rentals: lịch, trạng thái, giá chốt. Ba bảng còn lại tách theo nhóm nghiệp vụ.
            entity.SplitToTable("RentalCharges", t =>
            {
                // Giao xe và dịch vụ thêm của đơn
                t.Property(r => r.DeliveryAddress);
                t.Property(r => r.DeliveryDistanceKm);
                t.Property(r => r.DeliveryFee);
                t.Property(r => r.AddOnPassengerInsurance);
                t.Property(r => r.AddOnChildSeat);
                t.Property(r => r.AddOnExtendedDistanceKm);
                t.Property(r => r.InsuranceFee);
                t.Property(r => r.ExtraServiceFee);
            });
            entity.SplitToTable("RentalSettlements", t =>
            {
                // Cọc, phiếu phạt trả xe, hạn xác nhận, khiếu nại và hoàn cọc
                t.Property(r => r.DepositAmount);
                t.Property(r => r.DepositDueAt);
                t.Property(r => r.DepositCashRequestedAt);
                t.Property(r => r.DepositReportedAt);
                t.Property(r => r.DepositReportReference);
                t.Property(r => r.RentReportedAt);
                t.Property(r => r.RentReportedCash);
                t.Property(r => r.DepositReconcilePending);
                t.Property(r => r.CancelFeeRate);
                t.Property(r => r.TotalPenaltyAmount);
                t.Property(r => r.DepositDeductedAmount);
                t.Property(r => r.DepositRefundAmount);
                t.Property(r => r.IsDepositRefunded);
                t.Property(r => r.ReturnNotifiedAt);
                t.Property(r => r.OverdueEscalatedAt);
                t.Property(r => r.SettlementDueAt);
                t.Property(r => r.SettlementDisputedAt);
                t.Property(r => r.SettlementDisputeReason);
                t.Property(r => r.DisputeResolvedAt);
                t.Property(r => r.DisputeResolvedByUserId);
                t.Property(r => r.DisputeResolution);
            });
            entity.SplitToTable("RentalPartnerShares", t =>
            {
                // Chia doanh thu với chủ xe ký gửi (mã chủ xe và hợp đồng ký gửi ở bảng Rentals vì là khoá ngoại)
                t.Property(r => r.IsPartnerVehicle);
                t.Property(r => r.PartnerCommissionRateSnapshot);
                t.Property(r => r.PartnerShareAmount);
                t.Property(r => r.CompanyShareAmount);
                t.Property(r => r.IsSettledWithPartner);
            });
            entity.HasIndex(r => r.BookingCode).IsUnique();
            entity.HasIndex(r => new { r.VehicleId, r.StartDate, r.EndDate, r.Status })
                .HasDatabaseName("IX_Rentals_Vehicle_Schedule_Status");

            entity.Property(r => r.Status).HasConversion<int>();
            entity.Property(r => r.DeliveryMethod).HasConversion<int>();
            entity.Property(r => r.DailyRateSnapshot).HasPrecision(18, 2);
            entity.Property(r => r.BaseRentalFee).HasPrecision(18, 2);
            entity.Property(r => r.DepositAmount).HasPrecision(18, 2);
            entity.Property(r => r.TotalAmount).HasPrecision(18, 2);
            entity.Property(r => r.DeliveryFee).HasPrecision(18, 2);
            entity.Property(r => r.DeliveryDistanceKm).HasPrecision(6, 2);
            entity.Property(r => r.PartnerCommissionRateSnapshot).HasPrecision(5, 2);
            entity.Property(r => r.PartnerShareAmount).HasPrecision(18, 2);
            entity.Property(r => r.CompanyShareAmount).HasPrecision(18, 2);

            entity.HasOne(r => r.Customer)
                .WithMany(u => u.CustomerRentals)
                .HasForeignKey(r => r.CustomerId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(r => r.AssignedStaff)
                .WithMany()
                .HasForeignKey(r => r.AssignedStaffId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(r => r.Vehicle)
                .WithMany(v => v.Rentals)
                .HasForeignKey(r => r.VehicleId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // 5. VehicleBlockedSchedules (Bảo dưỡng, sửa chữa)
        modelBuilder.Entity<VehicleBlockedSchedule>(entity =>
        {
            entity.HasIndex(s => new { s.VehicleId, s.StartTime, s.EndTime, s.Status })
                .HasDatabaseName("IX_BlockedSchedules_Vehicle_Time_Status");

            entity.Property(s => s.BlockType).HasConversion<int>();
            entity.Property(s => s.Status).HasConversion<int>();
            entity.Property(s => s.EstimatedCost).HasPrecision(18, 2);
            entity.Property(s => s.ActualCost).HasPrecision(18, 2);

            entity.HasOne(s => s.Vehicle)
                .WithMany(v => v.BlockedSchedules)
                .HasForeignKey(s => s.VehicleId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // 6. RentalContracts
        modelBuilder.Entity<RentalContract>(entity =>
        {
            entity.HasIndex(c => c.ContractCode).IsUnique();
            entity.Property(c => c.Status).HasConversion<int>();
            entity.Property(c => c.SignedSnapshotJson).HasConversion((ValueConverter)Encrypted);

            entity.HasOne(c => c.Rental)
                .WithOne(r => r.Contract)
                .HasForeignKey<RentalContract>(c => c.RentalId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(c => c.CreatedByStaff)
                .WithMany(u => u.HandledContracts)
                .HasForeignKey(c => c.CreatedByStaffId)
                .OnDelete(DeleteBehavior.Restrict);

            // Hợp đồng đã ký là chứng từ: xoá khách hay xe không được kéo theo xoá hợp đồng
            entity.HasOne(c => c.Customer).WithMany().HasForeignKey(c => c.CustomerId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(c => c.Vehicle).WithMany().HasForeignKey(c => c.VehicleId).OnDelete(DeleteBehavior.Restrict);
        });

        // 7. VehicleHandoverRecords
        modelBuilder.Entity<VehicleHandoverRecord>(entity =>
        {
            entity.Property(h => h.HandoverType).HasConversion<int>();

            entity.HasOne(h => h.Rental)
                .WithMany(r => r.HandoverRecords)
                .HasForeignKey(h => h.RentalId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(h => h.Staff)
                .WithMany(u => u.HandledHandovers)
                .HasForeignKey(h => h.StaffId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // 8. VehicleDamages
        modelBuilder.Entity<VehicleDamage>(entity =>
        {
            entity.Property(d => d.SeverityLevel).HasConversion<int>();
            entity.Property(d => d.Status).HasConversion<int>();
            entity.Property(d => d.EstimatedRepairCost).HasPrecision(18, 2);
            entity.Property(d => d.ActualRepairCost).HasPrecision(18, 2);
            entity.Property(d => d.CompensationChargedToCustomer).HasPrecision(18, 2);

            entity.HasOne(d => d.Rental)
                .WithMany(r => r.Damages)
                .HasForeignKey(d => d.RentalId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(d => d.Vehicle)
                .WithMany(v => v.Damages)
                .HasForeignKey(d => d.VehicleId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // 9. FinancialTransactions
        modelBuilder.Entity<SalesInvoice>(entity =>
        {
            entity.HasIndex(i => i.InvoiceNo).IsUnique();
            entity.Property(i => i.Status).HasConversion<int>();
            // Mỗi đơn chỉ một hoá đơn còn hiệu lực; huỷ rồi mới lập hoá đơn thay thế
            entity.HasIndex(i => i.RentalId).IsUnique().HasFilter("[Status] = 1").HasDatabaseName("UX_SalesInvoices_OneActivePerRental");
            entity.HasOne(i => i.Rental).WithMany().HasForeignKey(i => i.RentalId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(i => i.IssuedByUser).WithMany().HasForeignKey(i => i.IssuedByUserId).OnDelete(DeleteBehavior.Restrict);
            entity.ToTable(t =>
            {
                t.HasCheckConstraint("CK_SalesInvoices_Amounts",
                    "[AmountBeforeTax] > 0 AND [VatRate] IN (0, 5, 8, 10) AND [VatAmount] >= 0 AND [TotalAmount] = [AmountBeforeTax] + [VatAmount]");
                t.HasCheckConstraint("CK_SalesInvoices_Status",
                    "([Status] = 1 AND [CancelledAt] IS NULL AND [CancelReason] IS NULL) OR ([Status] = 2 AND [CancelledAt] IS NOT NULL AND LEN([CancelReason]) >= 10)");
            });
        });

        modelBuilder.Entity<FinancialTransaction>(entity =>
        {
            entity.HasIndex(t => t.TransactionCode).IsUnique();
            // Giao dịch đã huỷ không tham gia bất kỳ phép tính nào; sổ giao dịch xem lại bằng IgnoreQueryFilters
            entity.HasQueryFilter(t => t.VoidedAt == null);
            entity.HasIndex(t => new { t.RentalId, t.TransactionType });

            entity.Property(t => t.TransactionType).HasConversion<int>();
            entity.Property(t => t.PaymentMethod).HasConversion<int>();
            entity.Property(t => t.Amount).HasPrecision(18, 2);

            entity.HasOne(t => t.Rental)
                .WithMany(r => r.Transactions)
                .HasForeignKey(t => t.RentalId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(t => t.RecordedByStaff)
                .WithMany(u => u.RecordedTransactions)
                .HasForeignKey(t => t.RecordedByStaffId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // 10. PartnerSettlements & Details
        modelBuilder.Entity<PartnerSettlement>(entity =>
        {
            entity.ToTable("PartnerSettlements", t => t.HasTrigger("TR_PartnerSettlements_NoOverlap"));
            entity.HasIndex(s => s.SettlementCode).IsUnique();
            entity.Property(s => s.Status).HasConversion<int>();
            entity.Property(s => s.TotalRentalRevenue).HasPrecision(18, 2);
            entity.Property(s => s.RevenueShareRate).HasPrecision(5, 2);
            entity.Property(s => s.SharedAmount).HasPrecision(18, 2);
            entity.Property(s => s.Deductions).HasPrecision(18, 2);
            entity.Property(s => s.AdvanceAmount).HasPrecision(18, 2);
            entity.Property(s => s.PriorAdjustmentAmount).HasPrecision(18, 2);
            entity.Property(s => s.DisputedHoldAmount).HasPrecision(18, 2);
            entity.Property(s => s.NetPayableAmount).HasPrecision(18, 2);

            entity.HasOne(s => s.Partner)
                .WithMany(p => p.Settlements)
                .HasForeignKey(s => s.PartnerId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<PartnerSettlementDetail>(entity =>
        {
            entity.HasIndex(d => d.RentalId).IsUnique(); // mỗi chuyến chỉ vào một bảng đối soát
            entity.ToTable(t => t.HasCheckConstraint("CK_PartnerSettlementDetails_Amounts",
                "[RentalRevenue] >= 0 AND [SharedAmount] >= 0 AND [DeductionAmount] >= 0 AND [DamageCredit] >= 0 AND [SharedAmount] <= [RentalRevenue]"));
            entity.Property(d => d.RentalRevenue).HasPrecision(18, 2);
            entity.Property(d => d.SharedAmount).HasPrecision(18, 2);
            entity.Property(d => d.DeductionAmount).HasPrecision(18, 2);

            entity.HasOne(d => d.Settlement)
                .WithMany(s => s.Details)
                .HasForeignKey(d => d.SettlementId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(d => d.Rental)
                .WithMany()
                .HasForeignKey(d => d.RentalId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // Giấy tờ có thời hạn của xe
        modelBuilder.Entity<VehicleDocument>(entity =>
        {
            entity.Property(d => d.DocumentType).HasConversion<int>();
            entity.HasIndex(d => new { d.VehicleId, d.DocumentType, d.ExpiryDate }).IsUnique().HasFilter("[VoidedAt] IS NULL").HasDatabaseName("UX_VehicleDocuments_Current");
            entity.HasOne(d => d.Vehicle).WithMany().HasForeignKey(d => d.VehicleId).OnDelete(DeleteBehavior.Restrict);
        });

        // 11. SecureDocuments & AuditLogs
        modelBuilder.Entity<SecureDocument>(entity =>
        {
            entity.HasIndex(d => new { d.EntityType, d.EntityId });
            entity.ToTable(t => t.HasCheckConstraint("CK_SecureDocuments_Values",
                "[EntityType] IN ('PartnerRegistration', 'PartnerContract') AND [EntityId] > 0 AND [FileSizeBytes] > 0"));
        });

        modelBuilder.Entity<FacilityPolicy>().Property(p => p.Id).ValueGeneratedNever();

        modelBuilder.Entity<AuditLog>(entity =>
        {
            entity.ToTable("AuditLogs", t => t.HasTrigger("TR_AuditLogs_AppendOnly"));
            entity.HasIndex(a => new { a.EntityName, a.EntityId });
            entity.HasIndex(a => a.Timestamp);
        });

        // 12. UserTokens: mã một lần gửi qua email
        modelBuilder.Entity<UserToken>(entity =>
        {
            entity.Property(t => t.Purpose).HasConversion<int>();
            entity.HasIndex(t => t.TokenHash);
            entity.HasIndex(t => new { t.UserId, t.Purpose, t.UsedAt });
            entity.HasOne(t => t.User).WithMany().HasForeignKey(t => t.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        // 13. UserFavoriteVehicles
        modelBuilder.Entity<VehicleReview>(entity =>
        {
            entity.HasIndex(r => r.RentalId).IsUnique();
            entity.HasIndex(r => new { r.VehicleId, r.CreatedAt });
            entity.HasOne(r => r.Rental).WithMany().HasForeignKey(r => r.RentalId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(r => r.Vehicle).WithMany().HasForeignKey(r => r.VehicleId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(r => r.Customer).WithMany().HasForeignKey(r => r.CustomerId).OnDelete(DeleteBehavior.Restrict);
            entity.ToTable(t =>
            {
                t.HasCheckConstraint("CK_VehicleReviews_Rating", "[Rating] BETWEEN 1 AND 5");
                t.HasCheckConstraint("CK_VehicleReviews_Hidden", "([HiddenAt] IS NULL AND [HiddenById] IS NULL) OR ([HiddenAt] IS NOT NULL AND [HiddenById] IS NOT NULL AND [HiddenReason] IS NOT NULL AND LEN([HiddenReason]) > 0)");
            });
        });

        modelBuilder.Entity<UserFavoriteVehicle>(entity =>
        {
            entity.HasIndex(f => new { f.UserId, f.VehicleId }).IsUnique();

            entity.HasOne(f => f.User)
                .WithMany(u => u.FavoriteVehicles)
                .HasForeignKey(f => f.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(f => f.Vehicle)
                .WithMany()
                .HasForeignKey(f => f.VehicleId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        // 14. PartnerRegistrations
        modelBuilder.Entity<PartnerRegistration>(entity =>
        {
            entity.HasIndex(r => r.RegistrationCode).IsUnique();
            entity.HasIndex(r => r.PhoneNumber);
            entity.HasIndex(r => r.LicensePlate);
            entity.HasIndex(r => r.Status);
            entity.Property(r => r.CitizenId).HasConversion((ValueConverter)Encrypted);
            entity.Property(r => r.CitizenIdLookup).IsUnicode(false).IsFixedLength();
            entity.HasIndex(r => r.CitizenIdLookup);
            entity.Property(r => r.Status).HasConversion<int>();
            entity.Property(r => r.ExpectedRentalPricePerDay).HasPrecision(18, 2);
            entity.Property(r => r.AgreedCommissionRate).HasPrecision(5, 2);

            entity.HasOne(r => r.AssignedStaff)
                .WithMany()
                .HasForeignKey(r => r.AssignedStaffId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(r => r.ApprovedByAdmin)
                .WithMany()
                .HasForeignKey(r => r.ApprovedByAdminId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(r => r.Partner)
                .WithMany(p => p.Registrations)
                .HasForeignKey(r => r.PartnerId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(r => r.Vehicle)
                .WithMany()
                .HasForeignKey(r => r.VehicleId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // 15. VehicleInspectionRecords
        modelBuilder.Entity<VehicleInspectionRecord>(entity =>
        {
            entity.Property(i => i.Result).HasConversion<int>();

            entity.HasOne(i => i.Registration)
                .WithMany(r => r.Inspections)
                .HasForeignKey(i => i.RegistrationId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(i => i.InspectorStaff)
                .WithMany()
                .HasForeignKey(i => i.InspectorStaffId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // 16. PartnerContracts
        modelBuilder.Entity<PartnerContract>(entity =>
        {
            entity.HasIndex(c => c.ContractCode).IsUnique();
            entity.Property(c => c.Status).HasConversion<int>();
            entity.Property(c => c.CommissionRate).HasPrecision(5, 2);
            entity.Property(c => c.CompanyRate).HasPrecision(5, 2);
            entity.Property(c => c.AgreedWeekdayRate).HasPrecision(18, 2);
            entity.Property(c => c.AgreedWeekendRate).HasPrecision(18, 2);
            entity.Property(c => c.AgreedHolidayRate).HasPrecision(18, 2);
            entity.Property(c => c.AgreedHourlyRate).HasPrecision(18, 2);
            entity.Property(c => c.MaxAdminDiscountPercent).HasPrecision(5, 2);
            entity.Property(c => c.EmergencyRepairLimit).HasPrecision(18, 2);

            entity.HasOne(c => c.Partner)
                .WithMany(p => p.Contracts)
                .HasForeignKey(c => c.PartnerId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(c => c.CreatedByAdmin)
                .WithMany()
                .HasForeignKey(c => c.CreatedByAdminId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(c => c.ApprovedByAdmin)
                .WithMany()
                .HasForeignKey(c => c.ApprovedByAdminId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // 17. PartnerContractAppendices
        modelBuilder.Entity<PartnerContractAppendix>(entity =>
        {
            entity.HasIndex(a => a.AppendixCode).IsUnique();
            entity.ToTable(t => t.HasCheckConstraint("CK_PartnerContractAppendices_Type", "[AppendixType] BETWEEN 1 AND 6"));
            entity.Property(a => a.AppendixType).HasConversion<int>();
            entity.Property(a => a.PreviousCommissionRate).HasPrecision(5, 2);
            entity.Property(a => a.NewCommissionRate).HasPrecision(5, 2);
            entity.Property(a => a.PreviousWeekdayRate).HasPrecision(18, 2);
            entity.Property(a => a.NewWeekdayRate).HasPrecision(18, 2);

            entity.HasOne(a => a.PartnerContract)
                .WithMany(c => c.Appendices)
                .HasForeignKey(a => a.PartnerContractId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        // 18. PartnerSettlementDeductions
        modelBuilder.Entity<PartnerSettlementDeduction>(entity =>
        {
            entity.Property(d => d.Category).HasConversion<int>();
            entity.Property(d => d.Amount).HasPrecision(18, 2);

            entity.HasOne(d => d.Settlement)
                .WithMany(s => s.DeductionItems)
                .HasForeignKey(d => d.SettlementId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        // 19. PartnerVehicleIncidents
        modelBuilder.Entity<PartnerVehicleIncident>(entity =>
        {
            entity.HasIndex(i => i.IncidentCode).IsUnique();
            entity.Property(i => i.IncidentType).HasConversion<int>();
            entity.Property(i => i.EstimatedTotalLoss).HasPrecision(18, 2);
            entity.Property(i => i.InsuranceCoveredAmount).HasPrecision(18, 2);
            entity.Property(i => i.InsuranceDeductibleAmount).HasPrecision(18, 2);
            entity.Property(i => i.CustomerCompensatedAmount).HasPrecision(18, 2);
            entity.Property(i => i.OwnerLiabilityAmount).HasPrecision(18, 2);

            entity.HasOne(i => i.Partner)
                .WithMany()
                .HasForeignKey(i => i.PartnerId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(i => i.Vehicle)
                .WithMany()
                .HasForeignKey(i => i.VehicleId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // 20. PartnerDisputeRecords
        modelBuilder.Entity<PartnerDisputeRecord>(entity =>
        {
            entity.HasIndex(d => d.DisputeCode).IsUnique();
            entity.Property(d => d.Status).HasConversion<int>();
            entity.Property(d => d.DisputedAmount).HasPrecision(18, 2);
            entity.Property(d => d.AgreedAdjustmentNextPeriod).HasPrecision(18, 2);

            entity.HasOne(d => d.Partner)
                .WithMany()
                .HasForeignKey(d => d.PartnerId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(d => d.Settlement)
                .WithMany(s => s.Disputes)
                .HasForeignKey(d => d.SettlementId)
                .OnDelete(DeleteBehavior.Restrict);
        });
    }

    // Đơn thuê lưu ở bốn bảng nhưng dấu phiên bản (RowVersion) chỉ ở Rentals. Khi chỉ cột ở bảng phụ đổi
    // (khiếu nại, hạn quyết toán, phạt...), vẫn ghi lại một cột của Rentals để EF đối chiếu RowVersion:
    // hai người sửa cùng một đơn thì người sau nhận lỗi xung đột thay vì ghi đè im lặng.
    private void TouchSplitRentals()
    {
        var mainTable = StoreObjectIdentifier.Table("Rentals");
        foreach (var entry in ChangeTracker.Entries<Rental>())
        {
            if (entry.State != EntityState.Modified) continue;
            var mainChanged = entry.Properties.Any(p => p.IsModified
                && p.Metadata.GetColumnName(mainTable) != null && !p.Metadata.IsPrimaryKey());
            if (!mainChanged) entry.Property(r => r.CreatedAt).IsModified = true;
        }
    }

    /// <summary>
    /// Mã hoá khi ghi, giải mã khi đọc (SensitiveData). Mỗi lần mã hoá ra chuỗi khác nhau, nên không so sánh
    /// cột này trong truy vấn: dùng cột *Lookup với SensitiveData.Lookup(số).
    /// </summary>
    private static readonly ValueConverter<string, string> Encrypted = new(
        v => SensitiveData.Protect(v)!,
        v => SensitiveData.Unprotect(v)!);

    // Điền mã tra cứu từ số gốc mỗi lần lưu, để không chỗ nào quên cập nhật
    private void FillLookups()
    {
        foreach (var e in ChangeTracker.Entries<User>())
        {
            if (e.State is not (EntityState.Added or EntityState.Modified)) continue;
            e.Entity.CitizenIdLookup = SensitiveData.Lookup(e.Entity.CitizenId);
            e.Entity.DrivingLicenseNumberLookup = SensitiveData.Lookup(e.Entity.DrivingLicenseNumber);
        }
        foreach (var e in ChangeTracker.Entries<Partner>())
            if (e.State is EntityState.Added or EntityState.Modified) e.Entity.CitizenIdLookup = SensitiveData.Lookup(e.Entity.CitizenId);
        foreach (var e in ChangeTracker.Entries<PartnerRegistration>())
            if (e.State is EntityState.Added or EntityState.Modified) e.Entity.CitizenIdLookup = SensitiveData.Lookup(e.Entity.CitizenId);
    }

    public override int SaveChanges(bool acceptAllChangesOnSuccess)
    {
        FillLookups();
        TouchSplitRentals();
        return base.SaveChanges(acceptAllChangesOnSuccess);
    }

    public override Task<int> SaveChangesAsync(bool acceptAllChangesOnSuccess, CancellationToken cancellationToken = default)
    {
        FillLookups();
        TouchSplitRentals();
        return base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
    }
}
