using CarRental.Api.Domain.Entities;
using CarRental.Api.Domain.Enums;
using CarRental.Api.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace CarRental.Api.Services;

/// <summary>Ghi một khoản chi vào sổ chi phí, mã CP-yyyyMM-nnn theo tháng giờ Việt Nam.</summary>
public static class ExpenseLedger
{
    public static string CategoryName(ExpenseCategory c) => c switch
    {
        ExpenseCategory.Maintenance => "Bảo dưỡng",
        ExpenseCategory.Repair => "Sửa chữa, phụ tùng",
        ExpenseCategory.Inspection => "Đăng kiểm, phí đường bộ",
        ExpenseCategory.Insurance => "Bảo hiểm",
        ExpenseCategory.PartnerPayout => "Chi trả chủ xe",
        ExpenseCategory.Cleaning => "Vệ sinh xe",
        _ => "Chi phí khác"
    };

    public static async Task<OperatingExpense> AddAsync(CarRentalDbContext db, ExpenseCategory category, decimal amount, PaymentMethod method,
        string reference, string description, int userId, DateTime expenseDateUtc, int? vehicleId = null, int? settlementId = null, int? blockId = null)
    {
        var head = $"CP-{DateTime.UtcNow.AddHours(7):yyyyMM}-";
        var taken = await db.OperatingExpenses.Where(e => e.ExpenseCode.StartsWith(head)).Select(e => e.ExpenseCode).ToListAsync();
        // Bản ghi chưa lưu trong cùng lượt cũng phải tính
        taken.AddRange(db.ChangeTracker.Entries<OperatingExpense>().Select(e => e.Entity.ExpenseCode));
        var seq = taken.Count + 1;
        string code;
        do { code = $"{head}{seq:D3}"; seq++; } while (taken.Contains(code));

        var row = new OperatingExpense
        {
            ExpenseCode = code,
            Category = category,
            Amount = amount,
            PaymentMethod = method,
            ReferenceCode = reference.Trim(),
            Description = description.Trim(),
            VehicleId = vehicleId,
            PartnerSettlementId = settlementId,
            MaintenanceBlockId = blockId,
            ExpenseDate = expenseDateUtc,
            RecordedByUserId = userId,
            CreatedAt = DateTime.UtcNow
        };
        db.OperatingExpenses.Add(row);
        return row;
    }
}
