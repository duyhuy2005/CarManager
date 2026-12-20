using BCrypt.Net;
using CarRental.Api.Domain.Entities;
using CarRental.Api.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace CarRental.Api.Infrastructure.Data;

public static class DbInitializer
{
    public static async Task SeedAsync(CarRentalDbContext context)
    {
        // Schema do EF Core Migrations quản lý (thư mục Migrations). CSDL tạo bằng bản cũ được nhận làm mốc trước.
        await AdoptLegacyDatabaseAsync(context);
        await context.Database.MigrateAsync();
        var pending = (await context.Database.GetPendingMigrationsAsync()).ToList();
        Console.WriteLine(pending.Count == 0
            ? $"[Migrations] CSDL ở phiên bản {(await context.Database.GetAppliedMigrationsAsync()).Last()}."
            : $"[Migrations] CÒN {pending.Count} migration chưa áp dụng: {string.Join(", ", pending)}");

        // Bảng phụ phí của cơ sở: một dòng duy nhất, mức mặc định theo Điều 3 hợp đồng thuê
        if (!await context.FacilityPolicies.AnyAsync())
        {
            context.FacilityPolicies.Add(new FacilityPolicy { Id = 1, UpdatedAt = DateTime.UtcNow });
            await context.SaveChangesAsync();
        }

        // 1. Seed Users nếu chưa có
        if (!await context.Users.AnyAsync())
        {
            var users = new List<User>
            {
                new User
                {
                    Username = "admin",
                    PasswordHash = BCrypt.Net.BCrypt.HashPassword("Admin@123456"),
                    FullName = "Quản trị viên Hệ thống Mỹ Hào",
                    PhoneNumber = "0988111222",
                    Email = "admin@myhaocar.example.com",
                    Address = "TX. Mỹ Hào, Tỉnh Hưng Yên (Mô phỏng)",
                    Role = UserRole.Admin,
                    IsActive = true,
                    CreatedAt = DateTime.UtcNow
                },
                new User
                {
                    Username = "staff1",
                    PasswordHash = BCrypt.Net.BCrypt.HashPassword("Staff@123456"),
                    FullName = "Nguyễn Văn Điều Phối",
                    PhoneNumber = "0977222333",
                    Email = "staff1@myhaocar.example.com",
                    Address = "P. Bần Yên Nhân, TX. Mỹ Hào, Hưng Yên",
                    Role = UserRole.Staff,
                    IsActive = true,
                    CreatedAt = DateTime.UtcNow
                },
                new User
                {
                    Username = "staff2",
                    PasswordHash = BCrypt.Net.BCrypt.HashPassword("Staff@123456"),
                    FullName = "Trần Thị Kiểm Xe",
                    PhoneNumber = "0966333444",
                    Email = "staff2@myhaocar.example.com",
                    Address = "Xã Bạch Sam, TX. Mỹ Hào, Hưng Yên",
                    Role = UserRole.Staff,
                    IsActive = true,
                    CreatedAt = DateTime.UtcNow
                },
                new User
                {
                    Username = "customer1",
                    PasswordHash = BCrypt.Net.BCrypt.HashPassword("Customer@123456"),
                    FullName = "Đỗ Hoàng Long",
                    PhoneNumber = "0912345678",
                    Email = "hoanglong@customer.example.com",
                    Address = "Phường Phùng Chí Kiên, TX. Mỹ Hào, Hưng Yên",
                    CitizenId = "033099001234",
                    DrivingLicenseNumber = "B2-89012345",
                    Role = UserRole.Customer,
                    IsActive = true,
                    CreatedAt = DateTime.UtcNow
                },
                new User
                {
                    Username = "customer2",
                    PasswordHash = BCrypt.Net.BCrypt.HashPassword("Customer@123456"),
                    FullName = "Vũ Hải Đăng",
                    PhoneNumber = "0934567890",
                    Email = "haidang@customer.example.com",
                    Address = "Huyện Yên Mỹ, Tỉnh Hưng Yên",
                    CitizenId = "033098005678",
                    DrivingLicenseNumber = "B2-89056789",
                    Role = UserRole.Customer,
                    IsActive = true,
                    CreatedAt = DateTime.UtcNow
                }
            };

            await context.Users.AddRangeAsync(users);
            await context.SaveChangesAsync();
        }

        // 2. Seed Partners (3 đối tác mẫu gửi xe)
        if (!await context.Partners.AnyAsync())
        {
            var partners = new List<Partner>
            {
                new Partner
                {
                    FullName = "Nguyễn Văn Hùng",
                    PhoneNumber = "0903112233",
                    Email = "vanhung.partner@myhaocar.example.com",
                    Address = "P. Nhân Hòa, TX. Mỹ Hào, Hưng Yên",
                    CitizenId = "033080001111",
                    BankAccountNumber = "19030011223344",
                    BankName = "Techcombank",
                    BankBranch = "Chi nhánh Mỹ Hào",
                    RevenueSharePercentage = 70.00m,
                    AgreementTerms = "Hợp đồng gửi xe tự lái thời hạn 1 năm. Chủ xe nhận 70% doanh thu thuê thuần (chưa bao gồm tiền cọc). Chi phí bảo dưỡng lớn do chủ xe chịu.",
                    IsActive = true
                },
                new Partner
                {
                    FullName = "Trần Thị Mai Lan",
                    PhoneNumber = "0915223344",
                    Email = "mailan.partner@myhaocar.example.com",
                    Address = "Thị trấn Yên Mỹ, Huyện Yên Mỹ, Hưng Yên",
                    CitizenId = "033185002222",
                    BankAccountNumber = "101822334455",
                    BankName = "Vietcombank",
                    BankBranch = "Chi nhánh Hưng Yên",
                    RevenueSharePercentage = 75.00m,
                    AgreementTerms = "Hợp đồng gửi xe cao cấp, tỷ lệ chia sẻ 75% cho chủ xe sau khi khấu trừ phí rửa xe và vệ sinh định kỳ.",
                    IsActive = true
                },
                new Partner
                {
                    FullName = "Phạm Quốc Tuấn",
                    PhoneNumber = "0944556677",
                    Email = "quoctuan.partner@myhaocar.example.com",
                    Address = "Huyện Văn Lâm, Tỉnh Hưng Yên",
                    CitizenId = "033088003333",
                    BankAccountNumber = "21510001234567",
                    BankName = "BIDV",
                    BankBranch = "Chi nhánh Phố Nối",
                    RevenueSharePercentage = 70.00m,
                    AgreementTerms = "Chủ xe gửi 3 xe 7 chỗ kinh doanh dịch vụ và tự lái gia đình, thanh toán đối soát vào ngày 05 hàng tháng.",
                    IsActive = true
                }
            };

            await context.Partners.AddRangeAsync(partners);
            await context.SaveChangesAsync();
        }

        // 3. Seed ĐÚNG 20 XE MẪU (12 xe doanh nghiệp, 8 xe đối tác)
        if (!await context.Vehicles.AnyAsync())
        {
            var p1 = await context.Partners.FirstAsync(p => p.FullName == "Nguyễn Văn Hùng");
            var p2 = await context.Partners.FirstAsync(p => p.FullName == "Trần Thị Mai Lan");
            var p3 = await context.Partners.FirstAsync(p => p.FullName == "Phạm Quốc Tuấn");

            var vehicles = new List<Vehicle>
            {
                // === 12 XE DOANH NGHIỆP (OwnershipType.Company) ===
                new Vehicle
                {
                    LicensePlate = "89A-201.12",
                    Make = "Toyota",
                    Model = "Vios 1.5G",
                    Year = 2022,
                    Color = "Trắng",
                    Seats = 5,
                    Transmission = "Tự động (CVT)",
                    FuelType = "Xăng",
                    CurrentOdometerKm = 38500,
                    FuelLevelPercent = 100,
                    DailyRate = 700000m,
                    RequiredDeposit = 5000000m,
                    OwnershipType = OwnershipType.Company,
                    PartnerId = null,
                    PhysicalStatus = VehiclePhysicalStatus.Available,
                    ThumbnailUrl = "https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=800&q=80",
                    FeaturesJson = "[\"Màn hình cảm ứng 7 inch\", \"Camera lùi\", \"Cảm biến sau\", \"Dán thẻ ETC VETC\", \"Điều hòa tự động\"]",
                    Description = "Xe sedan 5 chỗ quốc dân, tiết kiệm xăng 5.8L/100km, vận hành êm ái, thích hợp đi gia đình hoặc công tác gần."
                },
                new Vehicle
                {
                    LicensePlate = "89A-202.34",
                    Make = "Hyundai",
                    Model = "Accent 1.4 AT Đặc Biệt",
                    Year = 2023,
                    Color = "Đỏ Mận",
                    Seats = 5,
                    Transmission = "Tự động 6 cấp",
                    FuelType = "Xăng",
                    CurrentOdometerKm = 24100,
                    FuelLevelPercent = 90,
                    DailyRate = 750000m,
                    RequiredDeposit = 5000000m,
                    OwnershipType = OwnershipType.Company,
                    PartnerId = null,
                    PhysicalStatus = VehiclePhysicalStatus.Available,
                    ThumbnailUrl = "https://images.unsplash.com/photo-1583121274602-3e2820c69888?auto=format&fit=crop&w=800&q=80",
                    FeaturesJson = "[\"Cửa sổ trời\", \"Khởi động từ xa\", \"Apple CarPlay / Android Auto\", \"Cảm biến lùi\", \"Thẻ ePass\"]",
                    Description = "Dòng sedan trẻ trung, trang bị hiện đại, thiết kế thể thao bắt mắt, chạy đầm chắc."
                },
                new Vehicle
                {
                    LicensePlate = "89A-203.56",
                    Make = "Honda",
                    Model = "City RS 1.5L",
                    Year = 2023,
                    Color = "Xám Titan",
                    Seats = 5,
                    Transmission = "Tự động (CVT)",
                    FuelType = "Xăng",
                    CurrentOdometerKm = 19200,
                    FuelLevelPercent = 100,
                    DailyRate = 800000m,
                    RequiredDeposit = 5000000m,
                    OwnershipType = OwnershipType.Company,
                    PartnerId = null,
                    PhysicalStatus = VehiclePhysicalStatus.Available,
                    ThumbnailUrl = "https://images.unsplash.com/photo-1605559424843-9e4c228bf1c2?auto=format&fit=crop&w=800&q=80",
                    FeaturesJson = "[\"Gói an toàn Honda Sensing\", \"Đèn Full LED\", \"Lẫy chuyển số vô lăng\", \"Dán thẻ ETC\"]",
                    Description = "Bản cao cấp RS thể thao, không gian nội thất rộng rãi nhất phân khúc B, cảm giác lái chắc chắn."
                },
                new Vehicle
                {
                    LicensePlate = "89A-204.78",
                    Make = "Mazda",
                    Model = "Mazda 3 1.5 Luxury",
                    Year = 2022,
                    Color = "Đỏ Pha Lê (Soul Red)",
                    Seats = 5,
                    Transmission = "Tự động 6 cấp",
                    FuelType = "Xăng",
                    CurrentOdometerKm = 31000,
                    FuelLevelPercent = 85,
                    DailyRate = 900000m,
                    RequiredDeposit = 10000000m,
                    OwnershipType = OwnershipType.Company,
                    PartnerId = null,
                    PhysicalStatus = VehiclePhysicalStatus.Available,
                    ThumbnailUrl = "https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=800&q=80",
                    FeaturesJson = "[\"Nội thất da cao cấp\", \"Phanh tay điện tử + Auto Hold\", \"Màn hình HUD\", \"Cảnh báo điểm mù\"]",
                    Description = "Sedan hạng C phong cách sang trọng KODO, màu sơn đỏ pha lê rực rỡ, thích hợp đi gặp đối tác hoặc đám cưới."
                },
                new Vehicle
                {
                    LicensePlate = "89A-205.90",
                    Make = "Kia",
                    Model = "K3 1.6 Premium",
                    Year = 2023,
                    Color = "Xanh Nước Biển",
                    Seats = 5,
                    Transmission = "Tự động 6 cấp",
                    FuelType = "Xăng",
                    CurrentOdometerKm = 21500,
                    FuelLevelPercent = 100,
                    DailyRate = 850000m,
                    RequiredDeposit = 8000000m,
                    OwnershipType = OwnershipType.Company,
                    PartnerId = null,
                    PhysicalStatus = VehiclePhysicalStatus.Available,
                    ThumbnailUrl = "https://images.unsplash.com/photo-1617814076367-b759c7d7e738?auto=format&fit=crop&w=800&q=80",
                    FeaturesJson = "[\"Làm mát ghế\", \"Màn hình 10.25 inch\", \"Sạc không dây\", \"Cửa sổ trời\"]",
                    Description = "Xe sedan hiện đại nhiều tiện nghi, làm mát ghế mùa hè mát mẻ, khoang hành lý lớn."
                },
                new Vehicle
                {
                    LicensePlate = "89A-206.11",
                    Make = "Mazda",
                    Model = "CX-5 2.0 Premium",
                    Year = 2022,
                    Color = "Trắng Tuyết",
                    Seats = 5,
                    Transmission = "Tự động 6 cấp",
                    FuelType = "Xăng",
                    CurrentOdometerKm = 42000,
                    FuelLevelPercent = 95,
                    DailyRate = 1100000m,
                    RequiredDeposit = 10000000m,
                    OwnershipType = OwnershipType.Company,
                    PartnerId = null,
                    PhysicalStatus = VehiclePhysicalStatus.Available,
                    ThumbnailUrl = "https://images.unsplash.com/photo-1542282088-72c9c27ed0cd?auto=format&fit=crop&w=800&q=80",
                    FeaturesJson = "[\"Loa Bose cao cấp\", \"Cốp điện thông minh\", \"Gói an toàn i-Activsense\", \"Camera 360\", \"HUD\"]",
                    Description = "Crossover 5 chỗ bán chạy số 1 phân khúc, gầm cao thoáng, âm thanh 10 loa Bose cực hay."
                },
                new Vehicle
                {
                    LicensePlate = "89A-207.22",
                    Make = "Hyundai",
                    Model = "Tucson 2.0 Xăng Đặc Biệt",
                    Year = 2023,
                    Color = "Đen Ánh Kim",
                    Seats = 5,
                    Transmission = "Tự động 6 cấp",
                    FuelType = "Xăng",
                    CurrentOdometerKm = 26400,
                    FuelLevelPercent = 100,
                    DailyRate = 1200000m,
                    RequiredDeposit = 10000000m,
                    OwnershipType = OwnershipType.Company,
                    PartnerId = null,
                    PhysicalStatus = VehiclePhysicalStatus.Available,
                    ThumbnailUrl = "https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=800&q=80",
                    FeaturesJson = "[\"Cần số nút bấm\", \"Đồng hồ kỹ thuật số full LCD\", \"Gói SmartSense\", \"Sấy vô lăng\"]",
                    Description = "Thiết kế tương lai cánh chim Parametric Jewel, khoang sau siêu rộng, máy êm cách âm tốt."
                },
                new Vehicle
                {
                    LicensePlate = "89A-208.33",
                    Make = "Toyota",
                    Model = "Corolla Cross 1.8V",
                    Year = 2022,
                    Color = "Xám Bạc",
                    Seats = 5,
                    Transmission = "Tự động (CVT)",
                    FuelType = "Xăng",
                    CurrentOdometerKm = 35100,
                    FuelLevelPercent = 100,
                    DailyRate = 1050000m,
                    RequiredDeposit = 10000000m,
                    OwnershipType = OwnershipType.Company,
                    PartnerId = null,
                    PhysicalStatus = VehiclePhysicalStatus.Available,
                    ThumbnailUrl = "https://images.unsplash.com/photo-1563720223185-11003d516935?auto=format&fit=crop&w=800&q=80",
                    FeaturesJson = "[\"Toyota Safety Sense\", \"Camera 360\", \"Cửa sổ trời\", \"Cảnh báo tiền va chạm\"]",
                    Description = "SUV đô thị nhập khẩu Thái Lan bền bỉ, tiết kiệm xăng, nhiều tính năng an toàn chủ động."
                },
                new Vehicle
                {
                    LicensePlate = "89A-209.44",
                    Make = "Mitsubishi",
                    Model = "Xpander 1.5 AT Premium",
                    Year = 2023,
                    Color = "Nâu Bạc",
                    Seats = 7,
                    Transmission = "Tự động 4 cấp",
                    FuelType = "Xăng",
                    CurrentOdometerKm = 29800,
                    FuelLevelPercent = 80,
                    DailyRate = 850000m,
                    RequiredDeposit = 8000000m,
                    OwnershipType = OwnershipType.Company,
                    PartnerId = null,
                    PhysicalStatus = VehiclePhysicalStatus.Available,
                    ThumbnailUrl = "https://images.unsplash.com/photo-1502877338535-766e1452684a?auto=format&fit=crop&w=800&q=80",
                    FeaturesJson = "[\"Gầm cao 225mm\", \"Phanh tay điện tử Auto Hold\", \"Màn hình 9 inch\", \"Ghế da chống hấp thụ nhiệt\"]",
                    Description = "MPV 7 chỗ quốc dân rộng rãi, điều hòa 2 dàn lạnh sâu, gầm cao lội nước tốt tại khu vực Mỹ Hào."
                },
                new Vehicle
                {
                    LicensePlate = "89A-210.55",
                    Make = "Toyota",
                    Model = "Veloz Cross CVT Top",
                    Year = 2023,
                    Color = "Trắng Ngọc Trai",
                    Seats = 7,
                    Transmission = "Tự động (CVT)",
                    FuelType = "Xăng",
                    CurrentOdometerKm = 23000,
                    FuelLevelPercent = 100,
                    DailyRate = 900000m,
                    RequiredDeposit = 8000000m,
                    OwnershipType = OwnershipType.Company,
                    PartnerId = null,
                    PhysicalStatus = VehiclePhysicalStatus.Available,
                    ThumbnailUrl = "https://images.unsplash.com/photo-1511919884226-fd3cad34687c?auto=format&fit=crop&w=800&q=80",
                    FeaturesJson = "[\"Camera 360 độ\", \"Sạc điện thoại không dây\", \"Cảnh báo phương tiện cắt ngang\", \"Phanh tay điện tử\"]",
                    Description = "Bản Top cao cấp, trang bị nhiều công nghệ hiện đại, 7 chỗ linh hoạt cho đại gia đình đi du lịch."
                },
                new Vehicle
                {
                    LicensePlate = "89A-211.66",
                    Make = "Toyota",
                    Model = "Fortuner 2.4AT 4x2",
                    Year = 2021,
                    Color = "Đen Uy Lực",
                    Seats = 7,
                    Transmission = "Tự động 6 cấp",
                    FuelType = "Dầu (Diesel)",
                    CurrentOdometerKm = 64000,
                    FuelLevelPercent = 100,
                    DailyRate = 1300000m,
                    RequiredDeposit = 15000000m,
                    OwnershipType = OwnershipType.Company,
                    PartnerId = null,
                    PhysicalStatus = VehiclePhysicalStatus.Available,
                    ThumbnailUrl = "https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=800&q=80",
                    FeaturesJson = "[\"Động cơ dầu Turbo 2.4L khỏe khoắn\", \"Cân bằng điện tử\", \"Cruise Control\", \"Ghế lái chỉnh điện\"]",
                    Description = "SUV khung gầm rời 7 chỗ mạnh mẽ, máy dầu cực kỳ tiết kiệm nhiên liệu, vượt địa hình tốt."
                },
                new Vehicle
                {
                    LicensePlate = "89A-212.77",
                    Make = "VinFast",
                    Model = "VF8 Plus",
                    Year = 2023,
                    Color = "Xanh Dương (Deep Ocean)",
                    Seats = 5,
                    Transmission = "Tự động 1 cấp",
                    FuelType = "Điện",
                    CurrentOdometerKm = 18000,
                    FuelLevelPercent = 95,
                    DailyRate = 1400000m,
                    RequiredDeposit = 15000000m,
                    OwnershipType = OwnershipType.Company,
                    PartnerId = null,
                    PhysicalStatus = VehiclePhysicalStatus.Available,
                    ThumbnailUrl = "https://images.unsplash.com/photo-1560958089-b8a1929cea89?auto=format&fit=crop&w=800&q=80",
                    FeaturesJson = "[\"Trợ lý ảo tiếng Việt Vivi\", \"Tự hành ADAS Level 2\", \"Màn hình 15.6 inch\", \"Ghế massage sưởi/làm mát\"]",
                    Description = "SUV thuần điện 402 mã lực, gia tốc vượt trội, miễn phí sạc pin tại trụ sạc Mỹ Hào theo chương trình."
                },

                // === 8 XE ĐỐI TÁC / CHỦ XE (OwnershipType.Partner) ===
                // Gửi bởi Đối tác 1: Nguyễn Văn Hùng (3 xe)
                new Vehicle
                {
                    LicensePlate = "89A-301.88",
                    Make = "Toyota",
                    Model = "Innova Cross 2.0V",
                    Year = 2023,
                    Color = "Bạc Ánh Kim",
                    Seats = 8,
                    Transmission = "Tự động (CVT)",
                    FuelType = "Xăng",
                    CurrentOdometerKm = 19500,
                    FuelLevelPercent = 100,
                    DailyRate = 1250000m,
                    RequiredDeposit = 12000000m,
                    OwnershipType = OwnershipType.Partner,
                    PartnerId = p1.Id,
                    PhysicalStatus = VehiclePhysicalStatus.Available,
                    ThumbnailUrl = "https://images.unsplash.com/photo-1502877338535-766e1452684a?auto=format&fit=crop&w=800&q=80",
                    FeaturesJson = "[\"Khung gầm toàn cầu TNGA\", \"8 túi khí\", \"Camera 360\", \"Màn hình 10.1 inch\"]",
                    Description = "Thế hệ Innova mới khung gầm liền khối êm như sedan, chở đủ 8 người kèm nhiều hành lý."
                },
                new Vehicle
                {
                    LicensePlate = "89A-302.99",
                    Make = "Kia",
                    Model = "Seltos 1.4 Turbo Premium",
                    Year = 2022,
                    Color = "Cam Nóc Đen",
                    Seats = 5,
                    Transmission = "Ly hợp kép 7 cấp DCT",
                    FuelType = "Xăng",
                    CurrentOdometerKm = 33000,
                    FuelLevelPercent = 90,
                    DailyRate = 850000m,
                    RequiredDeposit = 8000000m,
                    OwnershipType = OwnershipType.Partner,
                    PartnerId = p1.Id,
                    PhysicalStatus = VehiclePhysicalStatus.Available,
                    ThumbnailUrl = "https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=800&q=80",
                    FeaturesJson = "[\"Làm mát ghế\", \"Đèn viền nội thất Sound Mood Light\", \"Cửa sổ trời\", \"Khởi động nút bấm\"]",
                    Description = "CUV đô thị trẻ trung thể thao, động cơ tăng áp 1.4 Turbo tăng tốc bốc, màu sắc cá tính."
                },
                new Vehicle
                {
                    LicensePlate = "89A-303.01",
                    Make = "Hyundai",
                    Model = "Creta 1.5 Cao Cấp",
                    Year = 2023,
                    Color = "Trắng Nóc Đen",
                    Seats = 5,
                    Transmission = "Tự động iVT",
                    FuelType = "Xăng",
                    CurrentOdometerKm = 17500,
                    FuelLevelPercent = 100,
                    DailyRate = 900000m,
                    RequiredDeposit = 8000000m,
                    OwnershipType = OwnershipType.Partner,
                    PartnerId = p1.Id,
                    PhysicalStatus = VehiclePhysicalStatus.Available,
                    ThumbnailUrl = "https://images.unsplash.com/photo-1583121274602-3e2820c69888?auto=format&fit=crop&w=800&q=80",
                    FeaturesJson = "[\"8 loa Bose\", \"Gói Hyundai SmartSense\", \"Phanh tay điện tử\", \"Làm mát hàng ghế trước\"]",
                    Description = "Tiểu Tucson nhỏ gọn cho đô thị, hệ thống loa Bose nghe nhạc cực đã, hỗ trợ giữ làn đường thông minh."
                },

                // Gửi bởi Đối tác 2: Trần Thị Mai Lan (2 xe cao cấp)
                new Vehicle
                {
                    LicensePlate = "89A-304.12",
                    Make = "Ford",
                    Model = "Everest Titanium 4x2",
                    Year = 2023,
                    Color = "Trắng Tuyết",
                    Seats = 7,
                    Transmission = "Tự động 10 cấp",
                    FuelType = "Dầu (Diesel)",
                    CurrentOdometerKm = 21000,
                    FuelLevelPercent = 100,
                    DailyRate = 1600000m,
                    RequiredDeposit = 20000000m,
                    OwnershipType = OwnershipType.Partner,
                    PartnerId = p2.Id,
                    PhysicalStatus = VehiclePhysicalStatus.Available,
                    ThumbnailUrl = "https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=800&q=80",
                    FeaturesJson = "[\"Màn hình đặt dọc 12 inch\", \"Cửa sổ trời toàn cảnh Panorama\", \"Gói trợ lái thông minh\", \"Ghế gập điện hàng 3\"]",
                    Description = "SUV 7 chỗ đầu bảng cơ bắp Mỹ, hộp số 10 cấp êm ái, cách âm vượt trội, đẳng cấp phục vụ hội nghị và sự kiện."
                },
                new Vehicle
                {
                    LicensePlate = "89A-305.23",
                    Make = "Kia",
                    Model = "Carnival 2.2D Signature",
                    Year = 2022,
                    Color = "Trắng Ngọc Trai",
                    Seats = 7,
                    Transmission = "Tự động 8 cấp",
                    FuelType = "Dầu (Diesel)",
                    CurrentOdometerKm = 36000,
                    FuelLevelPercent = 95,
                    DailyRate = 1800000m,
                    RequiredDeposit = 20000000m,
                    OwnershipType = OwnershipType.Partner,
                    PartnerId = p2.Id,
                    PhysicalStatus = VehiclePhysicalStatus.Available,
                    ThumbnailUrl = "https://images.unsplash.com/photo-1542282088-72c9c27ed0cd?auto=format&fit=crop&w=800&q=80",
                    FeaturesJson = "[\"Ghế thương gia chỉnh điện có đệm bắp chân\", \"Cửa lùa điện 2 bên\", \"2 cửa sổ trời\", \"Âm thanh 12 loa Bose\"]",
                    Description = "Chuyên cơ mặt đất rộng thênh thang, ghế cơ trưởng VIP đệm đỡ bắp chân, đưa đón chuyên gia KCN Phố Nối."
                },

                // Gửi bởi Đối tác 3: Phạm Quốc Tuấn (3 xe)
                new Vehicle
                {
                    LicensePlate = "89A-306.34",
                    Make = "Hyundai",
                    Model = "Santa Fe 2.2 Dầu Cao Cấp",
                    Year = 2022,
                    Color = "Đen Sang Trọng",
                    Seats = 7,
                    Transmission = "Ly hợp kép 8 cấp ướt",
                    FuelType = "Dầu (Diesel)",
                    CurrentOdometerKm = 45000,
                    FuelLevelPercent = 100,
                    DailyRate = 1500000m,
                    RequiredDeposit = 15000000m,
                    OwnershipType = OwnershipType.Partner,
                    PartnerId = p3.Id,
                    PhysicalStatus = VehiclePhysicalStatus.Available,
                    ThumbnailUrl = "https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=800&q=80",
                    FeaturesJson = "[\"Dẫn động 4 bánh HTRAC\", \"Hiển thị điểm mù BVM trên đồng hồ\", \"Cần số nút bấm\", \"Nhớ ghế lái\"]",
                    Description = "SUV 7 chỗ máy dầu vận hành êm, hệ dẫn động 4 bánh HTRAC bám đường tốt, thiết kế hiện đại sang trọng."
                },
                new Vehicle
                {
                    LicensePlate = "89A-307.45",
                    Make = "Toyota",
                    Model = "Camry 2.0Q",
                    Year = 2022,
                    Color = "Đen Huyền Bí",
                    Seats = 5,
                    Transmission = "Tự động vô cấp CVT",
                    FuelType = "Xăng",
                    CurrentOdometerKm = 28000,
                    FuelLevelPercent = 100,
                    DailyRate = 1350000m,
                    RequiredDeposit = 15000000m,
                    OwnershipType = OwnershipType.Partner,
                    PartnerId = p3.Id,
                    PhysicalStatus = VehiclePhysicalStatus.Available,
                    ThumbnailUrl = "https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=800&q=80",
                    FeaturesJson = "[\"Hàng ghế sau ngả lưng chỉnh điện\", \"Rèm che nắng kính sau chỉnh điện\", \"Điều hòa 3 vùng độc lập\", \"Toyota Safety Sense\"]",
                    Description = "Sedan hạng D doanh nhân, hàng ghế sau có bệ tỳ tay điều khiển cảm ứng ngả lưng và nhiệt độ riêng biệt."
                },
                new Vehicle
                {
                    LicensePlate = "89A-308.56",
                    Make = "VinFast",
                    Model = "VF e34",
                    Year = 2023,
                    Color = "Xanh Dương (Blue)",
                    Seats = 5,
                    Transmission = "Tự động 1 cấp",
                    FuelType = "Điện",
                    CurrentOdometerKm = 22000,
                    FuelLevelPercent = 90,
                    DailyRate = 650000m,
                    RequiredDeposit = 5000000m,
                    OwnershipType = OwnershipType.Partner,
                    PartnerId = p3.Id,
                    PhysicalStatus = VehiclePhysicalStatus.Available,
                    ThumbnailUrl = "https://images.unsplash.com/photo-1560958089-b8a1929cea89?auto=format&fit=crop&w=800&q=80",
                    FeaturesJson = "[\"Trợ lý ảo tiếng Việt\", \"Màn hình giải trí dọc 10 inch\", \"Cảnh báo lệch làn\", \"Camera 360\"]",
                    Description = "Crossover điện cỡ C nhỏ gọn, chi phí thuê siêu tiết kiệm, thân thiện môi trường, sạc nhanh tại Mỹ Hào."
                }
            };

            await context.Vehicles.AddRangeAsync(vehicles);
            await context.SaveChangesAsync();
        }

        // 4. Seed Lịch chặn xe / Bảo dưỡng mẫu (chứng minh tính năng chặn lịch [StartTime, EndTime))
        if (!await context.VehicleBlockedSchedules.AnyAsync())
        {
            var vios = await context.Vehicles.FirstAsync(v => v.LicensePlate == "89A-201.12");
            var adminUser = await context.Users.FirstAsync(u => u.Username == "admin");

            var blockedSchedule = new VehicleBlockedSchedule
            {
                VehicleId = vios.Id,
                BlockType = ScheduleBlockType.Maintenance,
                StartTime = DateTime.UtcNow.AddDays(10).Date.AddHours(8),  // 8h sáng ngày T+10
                EndTime = DateTime.UtcNow.AddDays(11).Date.AddHours(17),   // 17h chiều ngày T+11
                Reason = "Bảo dưỡng định kỳ mốc 40.000 km (thay dầu, lọc gió, kiểm tra phanh)",
                Description = "Đưa xe vào xưởng kiểm tra toàn diện định kỳ theo khuyến cáo nhà sản xuất Toyota.",
                ServiceProvider = "Xưởng Dịch vụ Toyota Hưng Yên - Cơ sở Phố Nối",
                EstimatedCost = 3500000m,
                ActualCost = 0,
                OdometerAtService = 38500,
                Status = ScheduleBlockStatus.Scheduled,
                CreatedByUserId = adminUser.Id,
                CreatedAt = DateTime.UtcNow
            };

            await context.VehicleBlockedSchedules.AddAsync(blockedSchedule);
            await context.SaveChangesAsync();
        }

        // 5. Seed Đơn thuê xe mẫu và giao dịch tài chính minh chứng tiền cọc tách biệt doanh thu
        if (!await context.Rentals.AnyAsync())
        {
            var customer1 = await context.Users.FirstAsync(u => u.Username == "customer1");
            var staff1 = await context.Users.FirstAsync(u => u.Username == "staff1");
            var accent = await context.Vehicles.FirstAsync(v => v.LicensePlate == "89A-202.34");
            var everest = await context.Vehicles.FirstAsync(v => v.LicensePlate == "89A-304.12");

            // Đơn 1: Đã hoàn thành trong quá khứ của customer1 thuê Accent
            var rental1 = new Rental
            {
                BookingCode = "MHR-202611-001",
                CustomerId = customer1.Id,
                VehicleId = accent.Id,
                StartDate = DateTime.UtcNow.AddDays(-5).Date.AddHours(8),
                EndDate = DateTime.UtcNow.AddDays(-3).Date.AddHours(8),
                DeliveryMethod = DeliveryMethod.SelfPickup,
                DeliveryAddress = "Tại cơ sở Mỹ Hào: Số 68 Đường Nguyễn Văn Linh, P. Bần Yên Nhân, TX. Mỹ Hào",
                DeliveryDistanceKm = 0,
                DeliveryFee = 0,
                RentalDays = 2,
                DailyRateSnapshot = 750000m,
                BaseRentalFee = 1500000m,    // 2 ngày x 750.000 = 1.500.000 đ
                DepositAmount = 5000000m,    // Tiền cọc 5.000.000 đ (TÁCH BIỆT KHỎI DOANH THU)
                TotalAmount = 1500000m,
                Status = RentalStatus.Completed,
                CustomerNotes = "Thuê xe đi về quê Nam Sách, Hải Dương",
                StaffNotes = "Khách lái cẩn thận, xe nguyên vẹn, đã hoàn cọc đủ 5.000.000đ",
                CreatedAt = DateTime.UtcNow.AddDays(-6),
                ConfirmedAt = DateTime.UtcNow.AddDays(-6).AddHours(2),
                DepositedAt = DateTime.UtcNow.AddDays(-5).AddHours(7),
                StartedAt = DateTime.UtcNow.AddDays(-5).AddHours(8),
                CompletedAt = DateTime.UtcNow.AddDays(-3).AddHours(8)
            };

            // Đơn 2: Đơn sắp tới đã xác nhận và đặt cọc giữ xe của Everest (xe đối tác Mai Lan)
            var rental2 = new Rental
            {
                BookingCode = "MHR-202611-002",
                CustomerId = customer1.Id,
                VehicleId = everest.Id,
                StartDate = DateTime.UtcNow.AddDays(2).Date.AddHours(7),
                EndDate = DateTime.UtcNow.AddDays(5).Date.AddHours(7),
                DeliveryMethod = DeliveryMethod.DoorDelivery,
                DeliveryAddress = "Khu đô thị Lạc Hồng Phúc, Phường Nhân Hòa, Thị xã Mỹ Hào (khoảng 3.5 km)",
                DeliveryDistanceKm = 3.5m,
                DeliveryFee = 100000m,
                RentalDays = 3,
                DailyRateSnapshot = 1600000m,
                BaseRentalFee = 4800000m,    // 3 ngày x 1.600.000 = 4.800.000 đ
                DepositAmount = 20000000m,   // Tiền cọc 20.000.000 đ
                TotalAmount = 4900000m,      // 4.800.000 + 100.000 = 4.900.000 đ
                Status = RentalStatus.Deposited, // GIỮ LỊCH [Start, End)
                CustomerNotes = "Giao xe tại nhà đúng 7h sáng",
                StaffNotes = "Đã nhận cọc chuyển khoản 20 triệu và tiền cọc giữ chỗ.",
                CreatedAt = DateTime.UtcNow.AddDays(-1),
                ConfirmedAt = DateTime.UtcNow.AddDays(-1).AddHours(1),
                DepositedAt = DateTime.UtcNow.AddHours(-10)
            };

            await context.Rentals.AddRangeAsync(rental1, rental2);
            await context.SaveChangesAsync();

            // Giao dịch tài chính cho đơn 1:
            // 1) Tiền thuê: 1.500.000 đ -> DOANH THU
            // 2) Tiền cọc: 5.000.000 đ -> TIỀN CỌC GIỮ
            // 3) Hoàn cọc: 5.000.000 đ -> HOÀN CỌC (KHÔNG LÀM ÂM DOANH THU)
            var transactions = new List<FinancialTransaction>
            {
                new FinancialTransaction
                {
                    TransactionCode = "TX-202611-001A",
                    RentalId = rental1.Id,
                    TransactionType = TransactionType.RentalPayment,
                    Amount = 1500000m,
                    PaymentMethod = PaymentMethod.BankTransferManual,
                    ReferenceCode = "UNC-MB-889102",
                    Notes = "Thu tiền thuê xe 2 ngày theo hợp đồng MHR-202611-001 (Tính vào Doanh thu)",
                    RecordedByStaffId = staff1.Id,
                    TransactionTime = rental1.StartedAt ?? DateTime.UtcNow
                },
                new FinancialTransaction
                {
                    TransactionCode = "TX-202611-001B",
                    RentalId = rental1.Id,
                    TransactionType = TransactionType.DepositPayment,
                    Amount = 5000000m,
                    PaymentMethod = PaymentMethod.BankTransferManual,
                    ReferenceCode = "UNC-MB-889103",
                    Notes = "Thu tiền cọc xe 5.000.000đ (Khoản phải hoàn, KHÔNG tính doanh thu)",
                    RecordedByStaffId = staff1.Id,
                    TransactionTime = rental1.StartedAt ?? DateTime.UtcNow
                },
                new FinancialTransaction
                {
                    TransactionCode = "TX-202611-001C",
                    RentalId = rental1.Id,
                    TransactionType = TransactionType.DepositRefund,
                    Amount = 5000000m,
                    PaymentMethod = PaymentMethod.BankTransferManual,
                    ReferenceCode = "UNC-VCB-77123",
                    Notes = "Hoàn trả đầy đủ tiền cọc sau khi kiểm tra xe nguyên vẹn lúc trả (Giảm nợ phải trả)",
                    RecordedByStaffId = staff1.Id,
                    TransactionTime = rental1.CompletedAt ?? DateTime.UtcNow
                },
                // Giao dịch cho đơn 2:
                new FinancialTransaction
                {
                    TransactionCode = "TX-202611-002A",
                    RentalId = rental2.Id,
                    TransactionType = TransactionType.DepositPayment,
                    Amount = 20000000m,
                    PaymentMethod = PaymentMethod.BankTransferManual,
                    ReferenceCode = "UNC-TCB-554412",
                    Notes = "Thu tiền cọc xe Everest 20 triệu (Khoản giữ hộ, không tính vào doanh thu)",
                    RecordedByStaffId = staff1.Id,
                    TransactionTime = rental2.DepositedAt ?? DateTime.UtcNow
                }
            };

            await context.FinancialTransactions.AddRangeAsync(transactions);
            await context.SaveChangesAsync();

            // Tạo Hợp đồng mẫu cho đơn 1
            var contract1 = new RentalContract
            {
                ContractCode = "HD-202611-001",
                RentalId = rental1.Id,
                CustomerId = rental1.CustomerId,
                VehicleId = rental1.VehicleId,
                CreatedByStaffId = staff1.Id,
                TermsAndConditions = "Bên A đồng ý cho Bên B thuê xe Hyundai Accent 89A-202.34 trong 2 ngày. Tiền cọc 5.000.000 VNĐ sẽ được hoàn lại khi Bên B trả xe đúng hạn, nguyên vẹn.",
                Status = ContractStatus.Completed,
                SignedAt = rental1.StartedAt,
                SecureDocumentPath = "contracts/HD-202611-001.pdf",
                DocumentFileName = "HD-202611-001.pdf"
            };

            await context.RentalContracts.AddAsync(contract1);
            await context.SaveChangesAsync();
        }

        // 6. Seed Hợp đồng hợp tác mẫu cho 8 xe đối tác (nếu chưa có)
        if (!await context.PartnerContracts.AnyAsync())
        {
            var adminUser = await context.Users.FirstAsync(u => u.Username == "admin");
            var partnerVehicles = await context.Vehicles.Where(v => v.OwnershipType == OwnershipType.Partner && v.PartnerId.HasValue).ToListAsync();
            var contracts = new List<PartnerContract>();

            foreach (var pv in partnerVehicles)
            {
                var contract = new PartnerContract
                {
                    ContractCode = $"HDHT-202611-{pv.Id:D3}",
                    PartnerId = pv.PartnerId!.Value,
                    VehicleId = pv.Id,
                    StartDate = DateTime.UtcNow.AddMonths(-3),
                    EndDate = DateTime.UtcNow.AddMonths(9), // Hợp đồng 1 năm, còn hạn 9 tháng
                    CommissionRate = 70.00m,
                    CompanyRate = 30.00m,
                    PaymentCycle = "Ngày 05 hàng tháng",
                    TermsAndConditions = "Hợp đồng đối tác khai thác xe tự lái tiêu chuẩn tại cơ sở Mỹ Hào. Tỷ lệ phân chia 70% chủ xe - 30% cơ sở vận hành.",
                    Status = PartnerContractStatus.Active,
                    SignedDate = DateTime.UtcNow.AddMonths(-3),
                    CreatedByAdminId = adminUser.Id,
                    CreatedAt = DateTime.UtcNow.AddMonths(-3)
                };
                contracts.Add(contract);
            }

            await context.PartnerContracts.AddRangeAsync(contracts);
            await context.SaveChangesAsync();

            // Gán ngược PartnerContractId cho các xe đối tác
            foreach (var c in contracts)
            {
                var v = partnerVehicles.FirstOrDefault(x => x.Id == c.VehicleId);
                if (v != null)
                {
                    v.PartnerContractId = c.Id;
                }
            }
            await context.SaveChangesAsync();
        }

        // 7. Seed Bộ 05 Phụ lục tiêu chuẩn cho các Hợp đồng hợp tác đang hiệu lực (nếu chưa có)
        if (!await context.PartnerContractAppendices.AnyAsync())
        {
            var adminUser = await context.Users.FirstAsync(u => u.Username == "admin");
            var existingContracts = await context.PartnerContracts
                .Include(c => c.Partner)
                .Include(c => c.Vehicle)
                .ToListAsync();

            var appendices = new List<PartnerContractAppendix>();
            foreach (var c in existingContracts)
            {
                c.IsImmutable = c.Status == PartnerContractStatus.Active || c.Status == PartnerContractStatus.Signed;
                c.AgreedWeekdayRate = c.Vehicle?.DailyRate ?? 800000m;
                c.AgreedWeekendRate = (c.Vehicle?.DailyRate ?? 800000m) + 100000m;
                c.AgreedHolidayRate = (c.Vehicle?.DailyRate ?? 800000m) + 300000m;
                c.OwnerConfirmationEvidence ??= $"Biên bản ký trực tiếp tại Văn phòng Mỹ Hào ngày {(c.SignedDate ?? c.StartDate):dd/MM/yyyy}";

                var plate = c.Vehicle?.LicensePlate ?? "Chưa gắn biển";
                var carName = c.Vehicle != null ? $"{c.Vehicle.Make} {c.Vehicle.Model} ({c.Vehicle.Year})" : "Phương tiện hợp tác";
                var odo = c.Vehicle?.CurrentOdometerKm ?? 20000;

                appendices.AddRange(new[]
                {
                    new PartnerContractAppendix
                    {
                        PartnerContractId = c.Id,
                        VehicleId = c.VehicleId,
                        AppendixCode = $"PL01-{c.ContractCode}",
                        AppendixType = ContractAppendixType.VehicleHandover,
                        Title = "Phụ lục 01 – Thông tin pháp lý xe và biên bản bàn giao tiếp nhận",
                        ContentSummary = $"Xe: {carName}, Biển số: {plate}. ODO nhận: {odo:N0} km, Nhiên liệu: 100%. Phụ kiện: Bản sao công chứng Cà-vẹt, Đăng kiểm & Bảo hiểm TNDS còn hạn, lốp dự phòng, bộ kích. Tình trạng vết xước có sẵn: Ghi nhận nguyên trạng theo bộ ảnh 6 góc lưu kho bảo mật.",
                        EffectiveDate = c.StartDate,
                        IsConfirmedByBothParties = true,
                        OwnerConfirmationEvidence = "Hai bên đã kiểm tra thực tế và ký xác nhận Phụ lục 01",
                        CreatedByAdminId = adminUser.Id
                    },
                    new PartnerContractAppendix
                    {
                        PartnerContractId = c.Id,
                        VehicleId = c.VehicleId,
                        AppendixCode = $"PL02-{c.ContractCode}",
                        AppendixType = ContractAppendixType.PricingAndRevenueShare,
                        Title = "Phụ lục 02 – Bảng giá cho thuê và tỷ lệ phân chia doanh thu",
                        ContentSummary = $"Giá ngày thường: {c.AgreedWeekdayRate:N0}đ/ngày; Cuối tuần: {c.AgreedWeekendRate:N0}đ/ngày; Lễ Tết: {c.AgreedHolidayRate:N0}đ/ngày. Tỷ lệ phân chia: Chủ xe hưởng {c.CommissionRate}% - Cơ sở hưởng {c.CompanyRate}% trên tiền thuê thực thu (Loại trừ 100% tiền đặt cọc). Hạn mức giảm giá chốt khách tối đa: {c.MaxAdminDiscountPercent}%.",
                        PreviousCommissionRate = c.CommissionRate,
                        NewCommissionRate = c.CommissionRate,
                        PreviousWeekdayRate = c.AgreedWeekdayRate,
                        NewWeekdayRate = c.AgreedWeekdayRate,
                        EffectiveDate = c.StartDate,
                        IsConfirmedByBothParties = true,
                        OwnerConfirmationEvidence = "Hai bên đồng thuận bảng giá & cơ chế tính chia Phụ lục 02",
                        CreatedByAdminId = adminUser.Id
                    },
                    new PartnerContractAppendix
                    {
                        PartnerContractId = c.Id,
                        VehicleId = c.VehicleId,
                        AppendixCode = $"PL03-{c.ContractCode}",
                        AppendixType = ContractAppendixType.CostAndLiability,
                        Title = "Phụ lục 03 – Quy định chi phí bảo dưỡng, tai nạn và phạt vi phạm",
                        ContentSummary = $"Bảo dưỡng định kỳ & hao mòn tự nhiên: Chủ xe chịu theo hóa đơn Gara. Sửa chữa khẩn cấp: Hạn mức {c.EmergencyRepairLimit:N0}đ thông báo trong {c.IncidentNotifyHours}h. Tai nạn/hư hỏng do khách thuê: Khách & Bảo hiểm bồi thường. Phạt nguội: Truy thu theo người điều khiển tại thời điểm vi phạm.",
                        EffectiveDate = c.StartDate,
                        IsConfirmedByBothParties = true,
                        OwnerConfirmationEvidence = "Hai bên thống nhất ranh giới trách nhiệm chi phí Phụ lục 03",
                        CreatedByAdminId = adminUser.Id
                    },
                    new PartnerContractAppendix
                    {
                        PartnerContractId = c.Id,
                        VehicleId = c.VehicleId,
                        AppendixCode = $"PL04-{c.ContractCode}",
                        AppendixType = ContractAppendixType.SettlementProcess,
                        Title = "Phụ lục 04 – Quy trình đối soát, phản hồi và tài khoản nhận thanh toán",
                        ContentSummary = $"Tổng hợp ngày 01-03, gửi bảng kê từng đơn thuê ngày 04-05. Thời hạn chủ xe kiểm tra phản hồi: {c.OwnerFeedbackBusinessDays} ngày làm việc. Tài khoản thụ hưởng: {c.Partner?.BankAccountNumber} - {c.Partner?.BankName} ({c.Partner?.FullName}). Khoản không tranh chấp thanh toán đúng hạn kèm chứng từ UNC.",
                        EffectiveDate = c.StartDate,
                        IsConfirmedByBothParties = true,
                        OwnerConfirmationEvidence = "Chủ xe xác nhận số tài khoản thụ hưởng tại Phụ lục 04",
                        CreatedByAdminId = adminUser.Id
                    },
                    new PartnerContractAppendix
                    {
                        PartnerContractId = c.Id,
                        VehicleId = c.VehicleId,
                        AppendixCode = $"PL05-{c.ContractCode}",
                        AppendixType = ContractAppendixType.ReturnAndRecovery,
                        Title = "Phụ lục 05 – Quy chuẩn biên bản bàn giao tạm dừng và thu hồi hoàn trả xe",
                        ContentSummary = $"Áp dụng khi chủ xe tạm nhận lại xe (báo trước {c.OwnerSelfUseNoticeHours}h, không vướng đơn đã xác nhận) hoặc khi thanh lý hợp đồng (báo trước {c.TerminationNoticeDays} ngày). Đối chiếu ODO, nhiên liệu, phụ kiện so với Phụ lục 01 và tất toán công nợ tồn đọng.",
                        EffectiveDate = c.StartDate,
                        IsConfirmedByBothParties = true,
                        OwnerConfirmationEvidence = "Mẫu quy chuẩn đối chiếu thu hồi xe Phụ lục 05",
                        CreatedByAdminId = adminUser.Id
                    }
                });
            }

            if (appendices.Count > 0)
            {
                await context.PartnerContractAppendices.AddRangeAsync(appendices);
                await context.SaveChangesAsync();
            }
        }

        // 8. Seed chuỗi dữ liệu liên kết 7 tầng cho Chủ xe đối tác (Chủ xe -> Xe -> Hợp đồng -> Đơn thuê -> Doanh thu -> Đối soát -> Thanh toán UNC)
        if (!await context.Rentals.AnyAsync(r => r.BookingCode == "MHR-202611-P01"))
        {
            var adminUser = await context.Users.FirstAsync(u => u.Username == "admin");
            var staffUser = await context.Users.FirstOrDefaultAsync(u => u.Username == "staff1") ?? adminUser;
            var cust1 = await context.Users.FirstOrDefaultAsync(u => u.Username == "customer1") ?? adminUser;
            var cust2 = await context.Users.FirstOrDefaultAsync(u => u.Username == "customer2") ?? cust1;

            var partnerVehicles = await context.Vehicles
                .Include(v => v.Partner)
                .Where(v => v.OwnershipType == OwnershipType.Partner && v.PartnerId.HasValue)
                .OrderBy(v => v.Id)
                .ToListAsync();

            var activeContracts = await context.PartnerContracts.ToListAsync();
            var novStart = new DateTime(2026, 11, 1, 0, 0, 0, DateTimeKind.Utc);
            var novEnd = new DateTime(2026, 11, 30, 23, 59, 59, DateTimeKind.Utc);

            // A. Chủ xe Nguyễn Văn Hùng (3 xe -> 3 đơn hoàn thành tháng 11 tổng 12.000.000đ -> Đối soát & Thanh toán UNC)
            var pHung = await context.Partners.FirstOrDefaultAsync(p => p.FullName == "Nguyễn Văn Hùng");
            if (pHung != null)
            {
                var hungCars = partnerVehicles.Where(v => v.PartnerId == pHung.Id).Take(3).ToList();
                if (hungCars.Count >= 3)
                {
                    var c1 = activeContracts.FirstOrDefault(c => c.VehicleId == hungCars[0].Id);
                    var c2 = activeContracts.FirstOrDefault(c => c.VehicleId == hungCars[1].Id);
                    var c3 = activeContracts.FirstOrDefault(c => c.VehicleId == hungCars[2].Id);

                    var rHung1 = new Rental
                    {
                        BookingCode = "MHR-202611-P01",
                        CustomerId = cust1.Id,
                        VehicleId = hungCars[0].Id,
                        StartDate = new DateTime(2026, 11, 6, 8, 0, 0, DateTimeKind.Utc),
                        EndDate = new DateTime(2026, 11, 10, 8, 0, 0, DateTimeKind.Utc),
                        RentalDays = 4,
                        DailyRateSnapshot = 1250000m,
                        BaseRentalFee = 5000000m,
                        DepositAmount = 10000000m, // Loại trừ 100% khỏi doanh thu chia
                        TotalAmount = 5000000m,
                        IsPartnerVehicle = true,
                        PartnerId = pHung.Id,
                        PartnerContractId = c1?.Id,
                        PartnerCommissionRateSnapshot = 70.00m,
                        PartnerShareAmount = 3500000m,
                        CompanyShareAmount = 1500000m,
                        IsSettledWithPartner = true,
                        Status = RentalStatus.Completed,
                        CompletedAt = new DateTime(2026, 11, 10, 8, 30, 0, DateTimeKind.Utc),
                        CreatedAt = new DateTime(2026, 11, 5, 9, 0, 0, DateTimeKind.Utc)
                    };
                    var rHung2 = new Rental
                    {
                        BookingCode = "MHR-202611-P02",
                        CustomerId = cust2.Id,
                        VehicleId = hungCars[1].Id,
                        StartDate = new DateTime(2026, 11, 14, 8, 0, 0, DateTimeKind.Utc),
                        EndDate = new DateTime(2026, 11, 18, 8, 0, 0, DateTimeKind.Utc),
                        RentalDays = 4,
                        DailyRateSnapshot = 850000m,
                        BaseRentalFee = 3400000m,
                        DepositAmount = 10000000m,
                        TotalAmount = 3400000m,
                        IsPartnerVehicle = true,
                        PartnerId = pHung.Id,
                        PartnerContractId = c2?.Id,
                        PartnerCommissionRateSnapshot = 70.00m,
                        PartnerShareAmount = 2380000m,
                        CompanyShareAmount = 1020000m,
                        IsSettledWithPartner = true,
                        Status = RentalStatus.Completed,
                        CompletedAt = new DateTime(2026, 11, 18, 8, 30, 0, DateTimeKind.Utc),
                        CreatedAt = new DateTime(2026, 11, 13, 10, 0, 0, DateTimeKind.Utc)
                    };
                    var rHung3 = new Rental
                    {
                        BookingCode = "MHR-202611-P03",
                        CustomerId = cust1.Id,
                        VehicleId = hungCars[2].Id,
                        StartDate = new DateTime(2026, 11, 22, 8, 0, 0, DateTimeKind.Utc),
                        EndDate = new DateTime(2026, 11, 26, 8, 0, 0, DateTimeKind.Utc),
                        RentalDays = 4,
                        DailyRateSnapshot = 900000m,
                        BaseRentalFee = 3600000m,
                        DepositAmount = 10000000m,
                        TotalAmount = 3600000m,
                        IsPartnerVehicle = true,
                        PartnerId = pHung.Id,
                        PartnerContractId = c3?.Id,
                        PartnerCommissionRateSnapshot = 70.00m,
                        PartnerShareAmount = 2520000m,
                        CompanyShareAmount = 1080000m,
                        IsSettledWithPartner = true,
                        Status = RentalStatus.Completed,
                        CompletedAt = new DateTime(2026, 11, 26, 8, 30, 0, DateTimeKind.Utc),
                        CreatedAt = new DateTime(2026, 11, 21, 14, 0, 0, DateTimeKind.Utc)
                    };

                    context.Rentals.AddRange(rHung1, rHung2, rHung3);
                    await context.SaveChangesAsync();

                    var stHung = new PartnerSettlement
                    {
                        SettlementCode = "DS-202611-HUNG01",
                        PartnerId = pHung.Id,
                        PeriodStartDate = novStart,
                        PeriodEndDate = novEnd,
                        TotalRentalRevenue = 12000000m, // 5.0M + 3.4M + 3.6M (Cọc 30M đã loại trừ)
                        RevenueShareRate = 70.00m,
                        SharedAmount = 8400000m,        // 70% của 12.000.000đ
                        Deductions = 500000m,           // Bảo dưỡng định kỳ có hóa đơn
                        AdvanceAmount = 1000000m,       // Tạm ứng trong kỳ
                        PriorAdjustmentAmount = 0m,
                        DisputedHoldAmount = 0m,
                        NetPayableAmount = 6900000m,    // 8.400.000 - 500.000 - 1.000.000
                        Status = SettlementStatus.Paid,
                        IsLocked = true,
                        CreatedByUserId = staffUser.Id,
                        ConfirmedByAdminId = adminUser.Id,
                        PaidByStaffId = adminUser.Id,
                        SentToOwnerAt = new DateTime(2026, 12, 4, 9, 0, 0, DateTimeKind.Utc),
                        FeedbackDeadlineAt = new DateTime(2026, 12, 9, 9, 0, 0, DateTimeKind.Utc),
                        OwnerConfirmationNote = "Chủ xe Nguyễn Văn Hùng đã đối chiếu bảng kê 03 đơn thuê, hóa đơn bảo dưỡng HD-GARA-MH-202611-108 và xác nhận đồng ý ngày 05/12/2026",
                        PaymentMethodName = "Chuyển khoản ngân hàng",
                        PaymentReceiptReference = "UNC-TCB-20261205-88901",
                        PaidAt = new DateTime(2026, 12, 5, 15, 30, 0, DateTimeKind.Utc),
                        CalculationSnapshotJson = "{\"Formula\":\"NetPayable = SharedAmount(8,400,000) - ValidDeductions(500,000) - Advance(1,000,000) = 6,900,000 VND\",\"TotalRentalRevenue\":12000000,\"OwnerShare70Pct\":8400000,\"CompanyShare30Pct\":3600000,\"ExcludedDeposits\":30000000,\"Trips\":[\"MHR-202611-P01\",\"MHR-202611-P02\",\"MHR-202611-P03\"]}",
                        Notes = "Kỳ đối soát tháng 11/2026 hoàn chỉnh chuỗi 7 tầng truy vết",
                        CreatedAt = new DateTime(2026, 12, 2, 10, 0, 0, DateTimeKind.Utc)
                    };

                    stHung.Details.Add(new PartnerSettlementDetail
                    {
                        RentalId = rHung1.Id,
                        RentalRevenue = 5000000m,
                        SharedAmount = 3500000m,
                        DeductionAmount = 0m,
                        Notes = $"Đơn #{rHung1.BookingCode} • Xe {hungCars[0].LicensePlate} • HĐ {c1?.ContractCode} • Tỷ lệ snapshot: 70% (Loại trừ cọc 10.000.000đ)"
                    });
                    stHung.Details.Add(new PartnerSettlementDetail
                    {
                        RentalId = rHung2.Id,
                        RentalRevenue = 3400000m,
                        SharedAmount = 2380000m,
                        DeductionAmount = 0m,
                        Notes = $"Đơn #{rHung2.BookingCode} • Xe {hungCars[1].LicensePlate} • HĐ {c2?.ContractCode} • Tỷ lệ snapshot: 70% (Loại trừ cọc 10.000.000đ)"
                    });
                    stHung.Details.Add(new PartnerSettlementDetail
                    {
                        RentalId = rHung3.Id,
                        RentalRevenue = 3600000m,
                        SharedAmount = 2520000m,
                        DeductionAmount = 0m,
                        Notes = $"Đơn #{rHung3.BookingCode} • Xe {hungCars[2].LicensePlate} • HĐ {c3?.ContractCode} • Tỷ lệ snapshot: 70% (Loại trừ cọc 10.000.000đ)"
                    });

                    stHung.DeductionItems.Add(new PartnerSettlementDeduction
                    {
                        VehicleId = hungCars[0].Id,
                        Category = DeductionCategory.PeriodicMaintenance,
                        Description = $"Thay dầu máy & lọc gió bảo dưỡng định kỳ xe {hungCars[0].LicensePlate}",
                        ContractualBasis = "Điều 6.1 & Phụ lục 03 – Bảo dưỡng định kỳ theo hóa đơn thực tế",
                        Amount = 500000m,
                        VoucherReference = "HD-GARA-MH-202611-108",
                        IsOwnerApproved = true,
                        CreatedByUserId = staffUser.Id,
                        CreatedAt = new DateTime(2026, 12, 2, 10, 0, 0, DateTimeKind.Utc)
                    });

                    context.PartnerSettlements.Add(stHung);
                    await context.SaveChangesAsync();
                }
            }

            // B. Chủ xe Trần Thị Mai Lan (75% chủ xe -> Đơn hoàn thành -> Đối soát & Thanh toán UNC)
            var pLan = await context.Partners.FirstOrDefaultAsync(p => p.FullName == "Trần Thị Mai Lan");
            if (pLan != null)
            {
                var lanCar = partnerVehicles.FirstOrDefault(v => v.PartnerId == pLan.Id);
                if (lanCar != null)
                {
                    var cLan = activeContracts.FirstOrDefault(c => c.VehicleId == lanCar.Id);
                    var rLan1 = new Rental
                    {
                        BookingCode = "MHR-202611-P04",
                        CustomerId = cust2.Id,
                        VehicleId = lanCar.Id,
                        StartDate = new DateTime(2026, 11, 10, 8, 0, 0, DateTimeKind.Utc),
                        EndDate = new DateTime(2026, 11, 16, 8, 0, 0, DateTimeKind.Utc),
                        RentalDays = 6,
                        DailyRateSnapshot = 1600000m,
                        BaseRentalFee = 9600000m,
                        DepositAmount = 20000000m,
                        TotalAmount = 9600000m,
                        IsPartnerVehicle = true,
                        PartnerId = pLan.Id,
                        PartnerContractId = cLan?.Id,
                        PartnerCommissionRateSnapshot = 75.00m,
                        PartnerShareAmount = 7200000m,
                        CompanyShareAmount = 2400000m,
                        IsSettledWithPartner = true,
                        Status = RentalStatus.Completed,
                        CompletedAt = new DateTime(2026, 11, 16, 8, 30, 0, DateTimeKind.Utc),
                        CreatedAt = new DateTime(2026, 11, 9, 9, 0, 0, DateTimeKind.Utc)
                    };
                    context.Rentals.Add(rLan1);
                    await context.SaveChangesAsync();

                    var stLan = new PartnerSettlement
                    {
                        SettlementCode = "DS-202611-LAN01",
                        PartnerId = pLan.Id,
                        PeriodStartDate = novStart,
                        PeriodEndDate = novEnd,
                        TotalRentalRevenue = 9600000m,
                        RevenueShareRate = 75.00m,
                        SharedAmount = 7200000m,
                        Deductions = 400000m,
                        AdvanceAmount = 0m,
                        NetPayableAmount = 6800000m,
                        Status = SettlementStatus.Paid,
                        IsLocked = true,
                        CreatedByUserId = staffUser.Id,
                        ConfirmedByAdminId = adminUser.Id,
                        PaidByStaffId = adminUser.Id,
                        SentToOwnerAt = new DateTime(2026, 12, 4, 9, 30, 0, DateTimeKind.Utc),
                        FeedbackDeadlineAt = new DateTime(2026, 12, 9, 9, 30, 0, DateTimeKind.Utc),
                        OwnerConfirmationNote = "Chủ xe Trần Thị Mai Lan đã xác nhận bảng kê và chứng từ cân chỉnh thước lái ngày 05/12/2026",
                        PaymentMethodName = "Chuyển khoản ngân hàng",
                        PaymentReceiptReference = "UNC-VCB-20261205-88902",
                        PaidAt = new DateTime(2026, 12, 5, 16, 0, 0, DateTimeKind.Utc),
                        CalculationSnapshotJson = "{\"Formula\":\"NetPayable = SharedAmount(7,200,000) - ValidDeductions(400,000) = 6,800,000 VND\"}",
                        CreatedAt = new DateTime(2026, 12, 2, 10, 30, 0, DateTimeKind.Utc)
                    };
                    stLan.Details.Add(new PartnerSettlementDetail
                    {
                        RentalId = rLan1.Id,
                        RentalRevenue = 9600000m,
                        SharedAmount = 7200000m,
                        Notes = $"Đơn #{rLan1.BookingCode} • Xe {lanCar.LicensePlate} • HĐ {cLan?.ContractCode} • Tỷ lệ snapshot: 75% (Loại trừ cọc 20.000.000đ)"
                    });
                    stLan.DeductionItems.Add(new PartnerSettlementDeduction
                    {
                        VehicleId = lanCar.Id,
                        Category = DeductionCategory.PeriodicMaintenance,
                        Description = $"Cân bằng động & chỉnh độ chụm 4 bánh định kỳ xe {lanCar.LicensePlate}",
                        ContractualBasis = "Điều 6.2 & Phụ lục 03 – Bảo dưỡng hao mòn tự nhiên",
                        Amount = 400000m,
                        VoucherReference = "HD-GARA-MH-202611-214",
                        IsOwnerApproved = true,
                        CreatedByUserId = staffUser.Id
                    });
                    context.PartnerSettlements.Add(stLan);
                    await context.SaveChangesAsync();
                }
            }

            // C. Chủ xe Phạm Quốc Tuấn (70% chủ xe -> Đơn hoàn thành -> Đối soát & Thanh toán UNC)
            var pTuan = await context.Partners.FirstOrDefaultAsync(p => p.FullName == "Phạm Quốc Tuấn");
            if (pTuan != null)
            {
                var tuanCar = partnerVehicles.FirstOrDefault(v => v.PartnerId == pTuan.Id);
                if (tuanCar != null)
                {
                    var cTuan = activeContracts.FirstOrDefault(c => c.VehicleId == tuanCar.Id);
                    var rTuan1 = new Rental
                    {
                        BookingCode = "MHR-202611-P05",
                        CustomerId = cust1.Id,
                        VehicleId = tuanCar.Id,
                        StartDate = new DateTime(2026, 11, 18, 7, 0, 0, DateTimeKind.Utc),
                        EndDate = new DateTime(2026, 11, 23, 7, 0, 0, DateTimeKind.Utc),
                        RentalDays = 5,
                        DailyRateSnapshot = 1600000m,
                        BaseRentalFee = 8000000m,
                        DepositAmount = 15000000m,
                        TotalAmount = 8000000m,
                        IsPartnerVehicle = true,
                        PartnerId = pTuan.Id,
                        PartnerContractId = cTuan?.Id,
                        PartnerCommissionRateSnapshot = 70.00m,
                        PartnerShareAmount = 5600000m,
                        CompanyShareAmount = 2400000m,
                        IsSettledWithPartner = true,
                        Status = RentalStatus.Completed,
                        CompletedAt = new DateTime(2026, 11, 23, 7, 30, 0, DateTimeKind.Utc),
                        CreatedAt = new DateTime(2026, 11, 17, 11, 0, 0, DateTimeKind.Utc)
                    };
                    context.Rentals.Add(rTuan1);
                    await context.SaveChangesAsync();

                    var stTuan = new PartnerSettlement
                    {
                        SettlementCode = "DS-202611-TUAN01",
                        PartnerId = pTuan.Id,
                        PeriodStartDate = novStart,
                        PeriodEndDate = novEnd,
                        TotalRentalRevenue = 8000000m,
                        RevenueShareRate = 70.00m,
                        SharedAmount = 5600000m,
                        Deductions = 300000m,
                        AdvanceAmount = 0m,
                        NetPayableAmount = 5300000m,
                        Status = SettlementStatus.Paid,
                        IsLocked = true,
                        CreatedByUserId = staffUser.Id,
                        ConfirmedByAdminId = adminUser.Id,
                        PaidByStaffId = adminUser.Id,
                        SentToOwnerAt = new DateTime(2026, 12, 4, 10, 0, 0, DateTimeKind.Utc),
                        FeedbackDeadlineAt = new DateTime(2026, 12, 9, 10, 0, 0, DateTimeKind.Utc),
                        OwnerConfirmationNote = "Chủ xe Phạm Quốc Tuấn đã xác nhận bảng kê và hóa đơn thay gạt mưa Bosch ngày 05/12/2026",
                        PaymentMethodName = "Chuyển khoản ngân hàng",
                        PaymentReceiptReference = "UNC-BIDV-20261205-88903",
                        PaidAt = new DateTime(2026, 12, 5, 16, 15, 0, DateTimeKind.Utc),
                        CalculationSnapshotJson = "{\"Formula\":\"NetPayable = SharedAmount(5,600,000) - ValidDeductions(300,000) = 5,300,000 VND\"}",
                        CreatedAt = new DateTime(2026, 12, 2, 11, 0, 0, DateTimeKind.Utc)
                    };
                    stTuan.Details.Add(new PartnerSettlementDetail
                    {
                        RentalId = rTuan1.Id,
                        RentalRevenue = 8000000m,
                        SharedAmount = 5600000m,
                        Notes = $"Đơn #{rTuan1.BookingCode} • Xe {tuanCar.LicensePlate} • HĐ {cTuan?.ContractCode} • Tỷ lệ snapshot: 70% (Loại trừ cọc 15.000.000đ)"
                    });
                    stTuan.DeductionItems.Add(new PartnerSettlementDeduction
                    {
                        VehicleId = tuanCar.Id,
                        Category = DeductionCategory.PartReplacement,
                        Description = $"Thay bộ gạt mưa silicon xe {tuanCar.LicensePlate}",
                        ContractualBasis = "Điều 6.2 & Phụ lục 03 – Hao mòn phụ tùng định kỳ",
                        Amount = 300000m,
                        VoucherReference = "HD-GARA-MH-202611-309",
                        IsOwnerApproved = true,
                        CreatedByUserId = staffUser.Id
                    });
                    context.PartnerSettlements.Add(stTuan);
                    await context.SaveChangesAsync();
                }
            }
        }
    }

    private const string BaselineMigration = "20261218083644_Baseline";

    /// <summary>
    /// CSDL tạo trước khi dùng migration (EnsureCreated và các khối ALTER tự chạy lúc khởi động) đã có đủ bảng, cột,
    /// ràng buộc và trigger như migration gốc. Lần đầu gặp CSDL này: đổi tên khoá chính, khoá ngoại và chỉ mục về tên EF,
    /// thêm chỉ mục EF còn thiếu, rồi ghi migration gốc là đã áp dụng. Tất cả trong một giao dịch.
    /// </summary>
    private static async Task AdoptLegacyDatabaseAsync(CarRentalDbContext context)
    {
        if (!await context.Database.CanConnectAsync()) return; // CSDL chưa có: MigrateAsync tạo mới
        var state = await context.Database.SqlQueryRaw<int>(@"
SELECT CASE
    WHEN OBJECT_ID('Users') IS NULL THEN 0
    WHEN OBJECT_ID('__EFMigrationsHistory') IS NOT NULL AND EXISTS (SELECT 1 FROM [__EFMigrationsHistory] WHERE [MigrationId] = {0}) THEN 0
    WHEN OBJECT_ID('Notifications') IS NULL THEN 2
    ELSE 1 END AS [Value]", BaselineMigration).SingleAsync();
        if (state == 0) return;
        if (state == 2)
            throw new InvalidOperationException("CSDL được tạo từ một bản cũ hơn bản cuối dùng EnsureCreated, nên không nhận làm mốc migration được. Chạy bản trước đó một lần cho đủ schema, hoặc khôi phục bản sao lưu mới hơn.");

        await using var tx = await context.Database.BeginTransactionAsync();
        await context.Database.ExecuteSqlRawAsync(LegacyAlignSql);
        await context.Database.ExecuteSqlRawAsync(@"
IF OBJECT_ID('__EFMigrationsHistory') IS NULL
    CREATE TABLE [__EFMigrationsHistory] ([MigrationId] nvarchar(150) NOT NULL CONSTRAINT [PK___EFMigrationsHistory] PRIMARY KEY, [ProductVersion] nvarchar(32) NOT NULL);
DELETE FROM [__EFMigrationsHistory];
INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion]) VALUES ({0}, '8.0.11');", BaselineMigration);
        await tx.CommitAsync();
        Console.WriteLine($"[Migrations] Đã nhận CSDL cũ làm mốc {BaselineMigration}.");
    }

    /// <summary>Sinh bằng cách so CSDL cũ với CSDL tạo mới từ migration gốc; chỉ chạy một lần trên CSDL cũ.</summary>
    private const string LegacyAlignSql = @"
EXEC sp_rename N'[PK__VehicleI__3214EC07ABC77368]', N'PK_VehicleInspectionRecords', N'OBJECT';
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_VehicleInspectionRecords_InspectorStaffId' AND object_id = OBJECT_ID('VehicleInspectionRecords')) CREATE INDEX [IX_VehicleInspectionRecords_InspectorStaffId] ON [VehicleInspectionRecords] ([InspectorStaffId]);
EXEC sp_rename N'[PartnerSettlementDetails].[UX_PartnerSettlementDetails_RentalId]', N'IX_PartnerSettlementDetails_RentalId', N'INDEX';
EXEC sp_rename N'[PK__PartnerV__3214EC072511A869]', N'PK_PartnerVehicleIncidents', N'OBJECT';
ALTER TABLE [PartnerVehicleIncidents] DROP CONSTRAINT [UQ_PartnerVehicleIncidents_Code];
CREATE UNIQUE INDEX [IX_PartnerVehicleIncidents_IncidentCode] ON [PartnerVehicleIncidents] ([IncidentCode]);
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_PartnerVehicleIncidents_RentalId' AND object_id = OBJECT_ID('PartnerVehicleIncidents')) CREATE INDEX [IX_PartnerVehicleIncidents_RentalId] ON [PartnerVehicleIncidents] ([RentalId]);
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_PartnerVehicleIncidents_VehicleId' AND object_id = OBJECT_ID('PartnerVehicleIncidents')) CREATE INDEX [IX_PartnerVehicleIncidents_VehicleId] ON [PartnerVehicleIncidents] ([VehicleId]);
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_RentalFollowUps_CreatedByUserId' AND object_id = OBJECT_ID('RentalFollowUps')) CREATE INDEX [IX_RentalFollowUps_CreatedByUserId] ON [RentalFollowUps] ([CreatedByUserId]);
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_CashShiftClosings_ReviewedByUserId' AND object_id = OBJECT_ID('CashShiftClosings')) CREATE INDEX [IX_CashShiftClosings_ReviewedByUserId] ON [CashShiftClosings] ([ReviewedByUserId]);
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_CashShiftClosings_StaffId' AND object_id = OBJECT_ID('CashShiftClosings')) CREATE INDEX [IX_CashShiftClosings_StaffId] ON [CashShiftClosings] ([StaffId]);
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_PartnerSettlements_ConfirmedByAdminId' AND object_id = OBJECT_ID('PartnerSettlements')) CREATE INDEX [IX_PartnerSettlements_ConfirmedByAdminId] ON [PartnerSettlements] ([ConfirmedByAdminId]);
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_PartnerSettlements_CreatedByUserId' AND object_id = OBJECT_ID('PartnerSettlements')) CREATE INDEX [IX_PartnerSettlements_CreatedByUserId] ON [PartnerSettlements] ([CreatedByUserId]);
EXEC sp_rename N'[PK__UserPaym__3214EC07A8D4E069]', N'PK_UserPaymentCards', N'OBJECT';
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_UserPaymentCards_UserId' AND object_id = OBJECT_ID('UserPaymentCards')) CREATE INDEX [IX_UserPaymentCards_UserId] ON [UserPaymentCards] ([UserId]);
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Notifications_RentalId' AND object_id = OBJECT_ID('Notifications')) CREATE INDEX [IX_Notifications_RentalId] ON [Notifications] ([RentalId]);
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_OperatingExpenses_PartnerSettlementId' AND object_id = OBJECT_ID('OperatingExpenses')) CREATE INDEX [IX_OperatingExpenses_PartnerSettlementId] ON [OperatingExpenses] ([PartnerSettlementId]);
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_OperatingExpenses_RecordedByUserId' AND object_id = OBJECT_ID('OperatingExpenses')) CREATE INDEX [IX_OperatingExpenses_RecordedByUserId] ON [OperatingExpenses] ([RecordedByUserId]);
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_OperatingExpenses_VehicleId' AND object_id = OBJECT_ID('OperatingExpenses')) CREATE INDEX [IX_OperatingExpenses_VehicleId] ON [OperatingExpenses] ([VehicleId]);
EXEC sp_rename N'[PK__PartnerC__3214EC07E7BF4001]', N'PK_PartnerContractAppendices', N'OBJECT';
ALTER TABLE [PartnerContractAppendices] DROP CONSTRAINT [UQ_PartnerContractAppendices_Code];
CREATE UNIQUE INDEX [IX_PartnerContractAppendices_AppendixCode] ON [PartnerContractAppendices] ([AppendixCode]);
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_PartnerContractAppendices_CreatedByAdminId' AND object_id = OBJECT_ID('PartnerContractAppendices')) CREATE INDEX [IX_PartnerContractAppendices_CreatedByAdminId] ON [PartnerContractAppendices] ([CreatedByAdminId]);
EXEC sp_rename N'[PartnerContractAppendices].[IX_PartnerContractAppendices_ContractId]', N'IX_PartnerContractAppendices_PartnerContractId', N'INDEX';
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_PartnerContractAppendices_VehicleId' AND object_id = OBJECT_ID('PartnerContractAppendices')) CREATE INDEX [IX_PartnerContractAppendices_VehicleId] ON [PartnerContractAppendices] ([VehicleId]);
EXEC sp_rename N'[PK__PartnerC__3214EC0787A84A5A]', N'PK_PartnerContracts', N'OBJECT';
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_PartnerContracts_ApprovedByAdminId' AND object_id = OBJECT_ID('PartnerContracts')) CREATE INDEX [IX_PartnerContracts_ApprovedByAdminId] ON [PartnerContracts] ([ApprovedByAdminId]);
-- trùng IX_PartnerContracts_ContractCode
ALTER TABLE [PartnerContracts] DROP CONSTRAINT [UQ_PartnerContracts_Code];
EXEC sp_rename N'[PartnerContracts].[IX_PartnerContracts_ContractCode_Unique]', N'IX_PartnerContracts_ContractCode', N'INDEX';
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_PartnerContracts_CreatedByAdminId' AND object_id = OBJECT_ID('PartnerContracts')) CREATE INDEX [IX_PartnerContracts_CreatedByAdminId] ON [PartnerContracts] ([CreatedByAdminId]);
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_PartnerContracts_RegistrationId' AND object_id = OBJECT_ID('PartnerContracts')) CREATE INDEX [IX_PartnerContracts_RegistrationId] ON [PartnerContracts] ([RegistrationId]);
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_PartnerContracts_VehicleId' AND object_id = OBJECT_ID('PartnerContracts')) CREATE INDEX [IX_PartnerContracts_VehicleId] ON [PartnerContracts] ([VehicleId]);
EXEC sp_rename N'[PK__PartnerD__3214EC072C09FB3B]', N'PK_PartnerDisputeRecords', N'OBJECT';
ALTER TABLE [PartnerDisputeRecords] DROP CONSTRAINT [UQ_PartnerDisputeRecords_Code];
CREATE UNIQUE INDEX [IX_PartnerDisputeRecords_DisputeCode] ON [PartnerDisputeRecords] ([DisputeCode]);
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_PartnerDisputeRecords_PartnerContractId' AND object_id = OBJECT_ID('PartnerDisputeRecords')) CREATE INDEX [IX_PartnerDisputeRecords_PartnerContractId] ON [PartnerDisputeRecords] ([PartnerContractId]);
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_PartnerDisputeRecords_SettlementId' AND object_id = OBJECT_ID('PartnerDisputeRecords')) CREATE INDEX [IX_PartnerDisputeRecords_SettlementId] ON [PartnerDisputeRecords] ([SettlementId]);
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Vehicles_PartnerContractId' AND object_id = OBJECT_ID('Vehicles')) CREATE INDEX [IX_Vehicles_PartnerContractId] ON [Vehicles] ([PartnerContractId]);
EXEC sp_rename N'[PK__PartnerR__3214EC07BB703425]', N'PK_PartnerRegistrations', N'OBJECT';
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_PartnerRegistrations_ApprovedByAdminId' AND object_id = OBJECT_ID('PartnerRegistrations')) CREATE INDEX [IX_PartnerRegistrations_ApprovedByAdminId] ON [PartnerRegistrations] ([ApprovedByAdminId]);
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_PartnerRegistrations_AssignedStaffId' AND object_id = OBJECT_ID('PartnerRegistrations')) CREATE INDEX [IX_PartnerRegistrations_AssignedStaffId] ON [PartnerRegistrations] ([AssignedStaffId]);
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_PartnerRegistrations_PartnerId' AND object_id = OBJECT_ID('PartnerRegistrations')) CREATE INDEX [IX_PartnerRegistrations_PartnerId] ON [PartnerRegistrations] ([PartnerId]);
EXEC sp_rename N'[PartnerRegistrations].[IX_PartnerRegistrations_Phone]', N'IX_PartnerRegistrations_PhoneNumber', N'INDEX';
ALTER TABLE [PartnerRegistrations] DROP CONSTRAINT [UQ_PartnerRegistrations_Code];
CREATE UNIQUE INDEX [IX_PartnerRegistrations_RegistrationCode] ON [PartnerRegistrations] ([RegistrationCode]);
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_PartnerRegistrations_VehicleId' AND object_id = OBJECT_ID('PartnerRegistrations')) CREATE INDEX [IX_PartnerRegistrations_VehicleId] ON [PartnerRegistrations] ([VehicleId]);
EXEC sp_rename N'[PK__PartnerS__3214EC0785C0B429]', N'PK_PartnerSettlementDeductions', N'OBJECT';
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_PartnerSettlementDeductions_VehicleId' AND object_id = OBJECT_ID('PartnerSettlementDeductions')) CREATE INDEX [IX_PartnerSettlementDeductions_VehicleId] ON [PartnerSettlementDeductions] ([VehicleId]);
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Rentals_AssignedStaffId' AND object_id = OBJECT_ID('Rentals')) CREATE INDEX [IX_Rentals_AssignedStaffId] ON [Rentals] ([AssignedStaffId]);
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Rentals_PartnerContractId' AND object_id = OBJECT_ID('Rentals')) CREATE INDEX [IX_Rentals_PartnerContractId] ON [Rentals] ([PartnerContractId]);
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Rentals_PartnerId' AND object_id = OBJECT_ID('Rentals')) CREATE INDEX [IX_Rentals_PartnerId] ON [Rentals] ([PartnerId]);
EXEC sp_rename N'[PK__UserFavo__3214EC07F8481132]', N'PK_UserFavoriteVehicles', N'OBJECT';
ALTER TABLE [UserFavoriteVehicles] DROP CONSTRAINT [UQ_UserFavoriteVehicles_User_Vehicle];
CREATE UNIQUE INDEX [IX_UserFavoriteVehicles_UserId_VehicleId] ON [UserFavoriteVehicles] ([UserId], [VehicleId]);
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_UserFavoriteVehicles_VehicleId' AND object_id = OBJECT_ID('UserFavoriteVehicles')) CREATE INDEX [IX_UserFavoriteVehicles_VehicleId] ON [UserFavoriteVehicles] ([VehicleId]);
EXEC sp_rename N'[FK_PartnerVehicleIncidents_Partner]', N'FK_PartnerVehicleIncidents_Partners_PartnerId', N'OBJECT';
EXEC sp_rename N'[FK_PartnerContracts_Partner]', N'FK_PartnerContracts_Partners_PartnerId', N'OBJECT';
EXEC sp_rename N'[FK_PartnerDisputeRecords_Partner]', N'FK_PartnerDisputeRecords_Partners_PartnerId', N'OBJECT';
EXEC sp_rename N'[FK_PartnerRegistrations_PartnerId]', N'FK_PartnerRegistrations_Partners_PartnerId', N'OBJECT';
EXEC sp_rename N'[FK_Rentals_PartnerId]', N'FK_Rentals_Partners_PartnerId', N'OBJECT';
EXEC sp_rename N'[FK_VehicleInspectionRecords_InspectorStaffId]', N'FK_VehicleInspectionRecords_Users_InspectorStaffId', N'OBJECT';
EXEC sp_rename N'[FK_RentalFollowUps_Users]', N'FK_RentalFollowUps_Users_CreatedByUserId', N'OBJECT';
EXEC sp_rename N'[FK_CashShiftClosings_Reviewer]', N'FK_CashShiftClosings_Users_ReviewedByUserId', N'OBJECT';
EXEC sp_rename N'[FK_CashShiftClosings_Staff]', N'FK_CashShiftClosings_Users_StaffId', N'OBJECT';
EXEC sp_rename N'[FK_PartnerSettlements_ConfirmedByAdminId]', N'FK_PartnerSettlements_Users_ConfirmedByAdminId', N'OBJECT';
EXEC sp_rename N'[FK_PartnerSettlements_CreatedByUserId]', N'FK_PartnerSettlements_Users_CreatedByUserId', N'OBJECT';
EXEC sp_rename N'[FK_Notifications_Users]', N'FK_Notifications_Users_UserId', N'OBJECT';
EXEC sp_rename N'[FK_OperatingExpenses_Users]', N'FK_OperatingExpenses_Users_RecordedByUserId', N'OBJECT';
EXEC sp_rename N'[FK_PartnerContractAppendices_CreatedByAdminId]', N'FK_PartnerContractAppendices_Users_CreatedByAdminId', N'OBJECT';
EXEC sp_rename N'[FK_PartnerContracts_ApprovedByAdminId]', N'FK_PartnerContracts_Users_ApprovedByAdminId', N'OBJECT';
EXEC sp_rename N'[FK_PartnerContracts_CreatedByAdminId]', N'FK_PartnerContracts_Users_CreatedByAdminId', N'OBJECT';
EXEC sp_rename N'[FK_PartnerRegistrations_ApprovedByAdminId]', N'FK_PartnerRegistrations_Users_ApprovedByAdminId', N'OBJECT';
EXEC sp_rename N'[FK_PartnerRegistrations_AssignedStaffId]', N'FK_PartnerRegistrations_Users_AssignedStaffId', N'OBJECT';
EXEC sp_rename N'[FK_Rentals_AssignedStaff]', N'FK_Rentals_Users_AssignedStaffId', N'OBJECT';
EXEC sp_rename N'[FK_OperatingExpenses_PartnerSettlements]', N'FK_OperatingExpenses_PartnerSettlements_PartnerSettlementId', N'OBJECT';
EXEC sp_rename N'[FK_PartnerDisputeRecords_SettlementId]', N'FK_PartnerDisputeRecords_PartnerSettlements_SettlementId', N'OBJECT';
EXEC sp_rename N'[FK_PartnerSettlementDeductions_Settlement]', N'FK_PartnerSettlementDeductions_PartnerSettlements_SettlementId', N'OBJECT';
EXEC sp_rename N'[FK_PartnerContractAppendices_Contract]', N'FK_PartnerContractAppendices_PartnerContracts_PartnerContractId', N'OBJECT';
EXEC sp_rename N'[FK_PartnerDisputeRecords_PartnerContractId]', N'FK_PartnerDisputeRecords_PartnerContracts_PartnerContractId', N'OBJECT';
EXEC sp_rename N'[FK_Vehicles_PartnerContractId]', N'FK_Vehicles_PartnerContracts_PartnerContractId', N'OBJECT';
EXEC sp_rename N'[FK_Rentals_PartnerContractId]', N'FK_Rentals_PartnerContracts_PartnerContractId', N'OBJECT';
EXEC sp_rename N'[FK_VehicleDocuments_Vehicles]', N'FK_VehicleDocuments_Vehicles_VehicleId', N'OBJECT';
EXEC sp_rename N'[FK_PartnerVehicleIncidents_Vehicle]', N'FK_PartnerVehicleIncidents_Vehicles_VehicleId', N'OBJECT';
EXEC sp_rename N'[FK_OperatingExpenses_Vehicles]', N'FK_OperatingExpenses_Vehicles_VehicleId', N'OBJECT';
EXEC sp_rename N'[FK_PartnerContractAppendices_VehicleId]', N'FK_PartnerContractAppendices_Vehicles_VehicleId', N'OBJECT';
EXEC sp_rename N'[FK_PartnerContracts_VehicleId]', N'FK_PartnerContracts_Vehicles_VehicleId', N'OBJECT';
EXEC sp_rename N'[FK_PartnerRegistrations_VehicleId]', N'FK_PartnerRegistrations_Vehicles_VehicleId', N'OBJECT';
EXEC sp_rename N'[FK_PartnerSettlementDeductions_VehicleId]', N'FK_PartnerSettlementDeductions_Vehicles_VehicleId', N'OBJECT';
EXEC sp_rename N'[FK_VehicleInspectionRecords_Registration]', N'FK_VehicleInspectionRecords_PartnerRegistrations_RegistrationId', N'OBJECT';
EXEC sp_rename N'[FK_PartnerContracts_RegistrationId]', N'FK_PartnerContracts_PartnerRegistrations_RegistrationId', N'OBJECT';
EXEC sp_rename N'[FK_PartnerVehicleIncidents_RentalId]', N'FK_PartnerVehicleIncidents_Rentals_RentalId', N'OBJECT';
EXEC sp_rename N'[FK_RentalFollowUps_Rentals]', N'FK_RentalFollowUps_Rentals_RentalId', N'OBJECT';
EXEC sp_rename N'[FK_Notifications_Rentals]', N'FK_Notifications_Rentals_RentalId', N'OBJECT';
";
}
