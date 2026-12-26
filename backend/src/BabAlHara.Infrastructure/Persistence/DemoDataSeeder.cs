using BabAlHara.Domain.Catalog;
using BabAlHara.Domain.Delivery;
using BabAlHara.Domain.Ordering;
using BabAlHara.Infrastructure.Identity;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace BabAlHara.Infrastructure.Persistence;

/// <summary>
/// Optional sales-demo dataset, loaded only when the operator explicitly runs
/// the application with --seed-demo. It creates a believable demo restaurant
/// (identity, menu, delivery areas, staff, and orders across the lifecycle)
/// with publicly documented demo credentials. Demo accounts must be removed
/// or given new passwords before a real restaurant goes live.
/// The seeder is idempotent: when the demo administrator already exists it
/// changes nothing.
/// </summary>
public sealed class DemoDataSeeder(
    AppDbContext dbContext,
    UserManager<StaffUser> userManager,
    RoleManager<IdentityRole<Guid>> roleManager)
{
    public const string DemoAdminEmail = "admin@demo.local";
    public const string DemoManagerEmail = "manager@demo.local";
    public const string DemoKitchenEmail = "kitchen@demo.local";
    public const string DemoCashierEmail = "cashier@demo.local";
    public const string DemoDriverEmail = "driver@demo.local";

    /// <summary>Shared password for every demo staff account. Demo only.</summary>
    public const string DemoPassword = "Demo@12345678";

    public async Task SeedAsync(CancellationToken cancellationToken)
    {
        if (await userManager.FindByEmailAsync(DemoAdminEmail) is not null)
        {
            return;
        }

        await EnsureRolesAsync();
        await SeedStaffAsync();
        await SeedProfileAsync(cancellationToken);

        if (!await dbContext.Categories.AnyAsync(cancellationToken))
        {
            dbContext.Categories.AddRange(CreateCategories());
            dbContext.MenuItems.AddRange(CreateMenuItems());
        }

        if (!await dbContext.DeliveryAreas.AnyAsync(cancellationToken))
        {
            dbContext.DeliveryAreas.AddRange(CreateDeliveryAreas());
        }

        await dbContext.SaveChangesAsync(cancellationToken);

        if (!await dbContext.Orders.AnyAsync(cancellationToken))
        {
            await SeedOrdersAsync(cancellationToken);
            await dbContext.SaveChangesAsync(cancellationToken);
        }
    }

    private async Task EnsureRolesAsync()
    {
        var roles = new[]
        {
            DevelopmentDataSeeder.KitchenRole,
            DevelopmentDataSeeder.ManagerRole,
            DevelopmentDataSeeder.AdminRole,
            DevelopmentDataSeeder.CashierRole,
            DevelopmentDataSeeder.DriverRole,
        };

        foreach (var role in roles)
        {
            if (!await roleManager.RoleExistsAsync(role))
            {
                var roleResult = await roleManager.CreateAsync(
                    new IdentityRole<Guid> { Id = Guid.NewGuid(), Name = role });
                ThrowIfFailed(roleResult, $"create the {role} role");
            }
        }
    }

    private async Task SeedStaffAsync()
    {
        var staff = new[]
        {
            (DemoIds.AdminUserId, DemoAdminEmail, "Demo Admin", DevelopmentDataSeeder.AdminRole),
            (DemoIds.ManagerUserId, DemoManagerEmail, "Demo Manager", DevelopmentDataSeeder.ManagerRole),
            (DemoIds.KitchenUserId, DemoKitchenEmail, "Demo Kitchen", DevelopmentDataSeeder.KitchenRole),
            (DemoIds.CashierUserId, DemoCashierEmail, "Demo Cashier", DevelopmentDataSeeder.CashierRole),
            (DemoIds.DriverUserId, DemoDriverEmail, "Demo Driver", DevelopmentDataSeeder.DriverRole),
        };

        foreach (var (id, email, displayName, role) in staff)
        {
            if (await userManager.FindByEmailAsync(email) is not null)
            {
                continue;
            }

            var user = new StaffUser
            {
                Id = id,
                UserName = email,
                Email = email,
                EmailConfirmed = true,
                DisplayName = displayName,
            };

            var userResult = await userManager.CreateAsync(user, DemoPassword);
            ThrowIfFailed(userResult, $"create the demo user {email}");

            var roleResult = await userManager.AddToRoleAsync(user, role);
            ThrowIfFailed(roleResult, $"assign the {role} role to {email}");
        }
    }

    private async Task SeedProfileAsync(CancellationToken cancellationToken)
    {
        var profile = await dbContext.RestaurantProfiles
            .SingleAsync(candidate => candidate.Id == BabAlHara.Domain.Restaurant.RestaurantProfile.SingletonId, cancellationToken);

        // Never overwrite an identity the restaurant already configured.
        if (!string.Equals(profile.UpdatedByStaffDisplayName, "System", StringComparison.Ordinal))
        {
            return;
        }

        profile.Update(
            nameAr: "مطعم النخبة",
            nameEn: "Elite Restaurant",
            taglineAr: "نسخة تجريبية للعرض — جرّب النظام بنفسك",
            taglineEn: "Demo instance — try the system yourself",
            primaryColor: "#0f766e",
            phone: "01000000000",
            whatsApp: "01000000000",
            addressAr: "١٢ شارع التسعين، القاهرة الجديدة، القاهرة",
            addressEn: "12 Road 90, New Cairo, Cairo",
            workingHoursAr: "يومياً من ١٠ صباحاً حتى ١٢ منتصف الليل",
            workingHoursEn: "Daily, 10:00 AM – 12:00 AM",
            aboutAr: "مطعم تجريبي يُستخدم لعرض إمكانيات النظام: الطلب المباشر من العميل، شاشة المطبخ لحظياً، والتقارير اليومية — بدون أي عمولات لوسطاء التوصيل.",
            aboutEn: "A demo restaurant that showcases the system: direct customer ordering, a live kitchen screen, and daily reports — with no aggregator commissions.",
            receiptFooterAr: "شكراً لزيارتكم — هذه نسخة تجريبية",
            receiptFooterEn: "Thank you — this is a demo instance",
            taxPercent: 0m,
            serviceChargePercent: 0m,
            updatedBy: "Demo Seed",
            now: DateTimeOffset.UtcNow);
    }

    private async Task SeedOrdersAsync(CancellationToken cancellationToken)
    {
        var items = await dbContext.MenuItems
            .Where(item => item.IsActive)
            .OrderBy(item => item.DisplayOrder)
            .Take(6)
            .ToListAsync(cancellationToken);

        if (items.Count < 3)
        {
            return;
        }

        var area = await dbContext.DeliveryAreas
            .OrderBy(candidate => candidate.DeliveryFee)
            .FirstOrDefaultAsync(cancellationToken);

        var now = DateTimeOffset.UtcNow;
        var orders = new List<Order>();

        orders.Add(BuildOrder(
            DemoIds.Order1Id, "ORD-DEMO-0001", now.AddHours(-5), OrderType.Takeaway,
            "أحمد سمير", "01011111111", null,
            [(items[0], 1), (items[3], 2)],
            [OrderStatus.Confirmed, OrderStatus.Preparing, OrderStatus.Ready, OrderStatus.Delivered]));

        if (area is not null)
        {
            orders.Add(BuildOrder(
                DemoIds.Order2Id, "ORD-DEMO-0002", now.AddHours(-4), OrderType.Delivery,
                "سارة محمود", "01022222222", area,
                [(items[1], 1), (items[4], 1)],
                [OrderStatus.Confirmed, OrderStatus.Preparing, OrderStatus.Ready, OrderStatus.OnTheWay, OrderStatus.Delivered],
                assignDriver: true));

            orders.Add(BuildOrder(
                DemoIds.Order3Id, "ORD-DEMO-0003", now.AddMinutes(-35), OrderType.Delivery,
                "كريم عادل", "01033333333", area,
                [(items[2], 2)],
                [OrderStatus.Confirmed, OrderStatus.Preparing, OrderStatus.Ready],
                assignDriver: true));

            // Move the third order out for delivery.
            var onTheWay = orders[^1];
            onTheWay.TransitionStatus(
                OrderStatus.OnTheWay,
                DemoIds.DriverUserId.ToString(),
                "Demo Driver",
                DevelopmentDataSeeder.DriverRole,
                now.AddMinutes(-10));
        }

        orders.Add(BuildOrder(
            DemoIds.Order4Id, "ORD-DEMO-0004", now.AddMinutes(-25), OrderType.Takeaway,
            "منى حسن", "01044444444", null,
            [(items[0], 2), (items[5], 1)],
            [OrderStatus.Confirmed, OrderStatus.Preparing, OrderStatus.Ready]));

        orders.Add(BuildOrder(
            DemoIds.Order5Id, "ORD-DEMO-0005", now.AddMinutes(-15), OrderType.Takeaway,
            "عمر فاروق", "01055555555", null,
            [(items[3], 1)],
            [OrderStatus.Confirmed, OrderStatus.Preparing]));

        orders.Add(BuildOrder(
            DemoIds.Order6Id, "ORD-DEMO-0006", now.AddMinutes(-6), OrderType.Takeaway,
            "ليلى سامي", "01066666666", null,
            [(items[1], 1), (items[5], 2)],
            []));

        if (area is not null)
        {
            orders.Add(BuildOrder(
                DemoIds.Order7Id, "ORD-DEMO-0007", now.AddMinutes(-2), OrderType.Delivery,
                "يوسف نادر", "01077777777", area,
                [(items[4], 3)],
                []));
        }

        dbContext.Orders.AddRange(orders);
    }

    private static Order BuildOrder(
        Guid id,
        string publicCode,
        DateTimeOffset createdAt,
        OrderType orderType,
        string customerName,
        string customerPhone,
        DeliveryArea? area,
        IReadOnlyList<(MenuItem Item, int Quantity)> lines,
        IReadOnlyList<OrderStatus> transitions,
        bool assignDriver = false)
    {
        var order = new Order(
            id,
            publicCode,
            createdAt,
            orderType,
            customerName,
            customerPhone,
            orderType == OrderType.Delivery ? area!.Id : null,
            orderType == OrderType.Delivery ? area!.NameAr : null,
            orderType == OrderType.Delivery ? area!.NameEn : null,
            orderType == OrderType.Delivery ? "عمارة ٥، شارع التسعين" : null,
            orderType == OrderType.Delivery ? area!.DeliveryFee : 0m,
            customerNote: null);

        foreach (var (item, quantity) in lines)
        {
            order.AddItem(
                Guid.NewGuid(),
                item.Id,
                item.NameAr,
                item.NameEn,
                quantity,
                item.Price);
        }

        var step = 0;
        foreach (var next in transitions)
        {
            step++;
            if (assignDriver && next == OrderStatus.OnTheWay)
            {
                order.AssignDriver(
                    DemoIds.DriverUserId,
                    "Demo Driver",
                    DemoIds.KitchenUserId.ToString(),
                    DevelopmentDataSeeder.KitchenRole,
                    createdAt.AddMinutes(step * 5));
            }

            order.TransitionStatus(
                next,
                DemoIds.KitchenUserId.ToString(),
                "Demo Kitchen",
                DevelopmentDataSeeder.KitchenRole,
                createdAt.AddMinutes(step * 5));
        }

        if (assignDriver && order.Status == OrderStatus.Ready)
        {
            order.AssignDriver(
                DemoIds.DriverUserId,
                "Demo Driver",
                DemoIds.KitchenUserId.ToString(),
                DevelopmentDataSeeder.KitchenRole,
                createdAt.AddMinutes((step + 1) * 5));
        }

        return order;
    }

    private static IReadOnlyList<Category> CreateCategories() =>
    [
        new(DemoIds.GrillsCategoryId, "المشويات", "Grills", 10),
        new(DemoIds.MainsCategoryId, "الأطباق الرئيسية", "Main dishes", 20),
        new(DemoIds.SandwichesCategoryId, "السندوتشات", "Sandwiches", 30),
        new(DemoIds.StartersCategoryId, "المقبلات والسلطات", "Starters & salads", 40),
        new(DemoIds.DrinksCategoryId, "المشروبات والحلويات", "Drinks & desserts", 50),
    ];

    private static IReadOnlyList<MenuItem> CreateMenuItems() =>
    [
        Item(DemoIds.Item01Id, DemoIds.GrillsCategoryId, "مشكل مشاوي النخبة", "Elite mixed grill",
            "كفتة وكباب وشيش طاووق مع خضار مشوية وبطاطس.", "Kofta, kebab, and shish tawook with grilled vegetables and fries.", 320m, 30, 10),
        Item(DemoIds.Item02Id, DemoIds.GrillsCategoryId, "كباب حلبي", "Aleppo kebab",
            "كباب لحم بقري متبل على الطريقة الحلبية.", "Spiced beef kebab, Aleppo style.", 210m, 25, 20),
        Item(DemoIds.Item03Id, DemoIds.GrillsCategoryId, "شيش طاووق", "Shish tawook",
            "مكعبات دجاج متبلة مشوية على الفحم.", "Charcoal-grilled marinated chicken cubes.", 165m, 22, 30),
        Item(DemoIds.Item04Id, DemoIds.MainsCategoryId, "فرخة مشوية كاملة", "Whole grilled chicken",
            "فرخة كاملة متبلة ومشوية، تكفي ٣–٤ أفراد.", "A whole marinated grilled chicken, serves 3–4.", 340m, 35, 10),
        Item(DemoIds.Item05Id, DemoIds.MainsCategoryId, "طاجن لحمة بالبصل", "Beef and onion tagine",
            "طاجن لحمة بالبصل المكرمل يُقدَّم ساخناً.", "Slow-cooked beef tagine with caramelised onions, served hot.", 230m, 30, 20),
        Item(DemoIds.Item06Id, DemoIds.MainsCategoryId, "أرز بالخلطة وفراخ", "Oriental rice with chicken",
            "أرز بالخلطة والمكسرات مع قطع فراخ مشوية.", "Spiced oriental rice with nuts and grilled chicken pieces.", 150m, 20, 30),
        Item(DemoIds.Item07Id, DemoIds.SandwichesCategoryId, "سندوتش كفتة", "Kofta sandwich",
            "كفتة مشوية في عيش بلدي مع طحينة وسلطة.", "Grilled kofta in baladi bread with tahini and salad.", 85m, 12, 10),
        Item(DemoIds.Item08Id, DemoIds.SandwichesCategoryId, "سندوتش شيش طاووق", "Shish tawook sandwich",
            "شيش طاووق مع ثومية وخيار مخلل.", "Shish tawook with garlic sauce and pickled cucumber.", 78m, 12, 20),
        Item(DemoIds.Item09Id, DemoIds.SandwichesCategoryId, "سندوتش كباب", "Kebab sandwich",
            "كباب مشوي مع بصل وسماق في عيش بلدي.", "Grilled kebab with onion and sumac in baladi bread.", 95m, 12, 30),
        Item(DemoIds.Item10Id, DemoIds.StartersCategoryId, "حمص بالطحينة", "Hummus",
            "حمص كريمي بزيت الزيتون والبابريكا.", "Creamy hummus with olive oil and paprika.", 48m, 6, 10),
        Item(DemoIds.Item11Id, DemoIds.StartersCategoryId, "فتوش", "Fattoush",
            "خضار طازجة وخبز محمص بدبس الرمان.", "Fresh vegetables and toasted bread with pomegranate molasses.", 55m, 8, 20),
        Item(DemoIds.Item12Id, DemoIds.StartersCategoryId, "شوربة عدس", "Lentil soup",
            "شوربة عدس صفراء بالكمون والليمون.", "Yellow lentil soup with cumin and lemon.", 40m, 8, 30),
        Item(DemoIds.Item13Id, DemoIds.DrinksCategoryId, "ليمون بالنعناع", "Mint lemonade",
            "ليمون طازج ونعناع يُحضَّر عند الطلب.", "Fresh lemon and mint, blended to order.", 42m, 5, 10),
        Item(DemoIds.Item14Id, DemoIds.DrinksCategoryId, "كنافة", "Kunafa",
            "كنافة ناعمة بالجبنة وقطر خفيف.", "Soft kunafa with cheese and light syrup.", 65m, 10, 20),
        Item(DemoIds.Item15Id, DemoIds.DrinksCategoryId, "أم علي", "Om Ali",
            "أم علي بالمكسرات تُقدَّم ساخنة.", "Om Ali with nuts, served hot.", 60m, 10, 30),
    ];

    private static MenuItem Item(
        Guid id,
        Guid categoryId,
        string nameAr,
        string nameEn,
        string descriptionAr,
        string descriptionEn,
        decimal price,
        int preparationMinutes,
        int displayOrder) =>
        new(
            id,
            categoryId,
            nameAr,
            nameEn,
            descriptionAr,
            descriptionEn,
            price,
            "/images/menu/default.webp",
            preparationMinutes,
            displayOrder);

    private static IReadOnlyList<DeliveryArea> CreateDeliveryAreas() =>
    [
        new(DemoIds.Area1Id, "القاهرة الجديدة", "New Cairo", 35m, 45),
        new(DemoIds.Area2Id, "مدينة نصر", "Nasr City", 40m, 50),
        new(DemoIds.Area3Id, "مصر الجديدة", "Heliopolis", 45m, 55),
    ];

    private static void ThrowIfFailed(IdentityResult result, string operation)
    {
        if (result.Succeeded)
        {
            return;
        }

        var errors = string.Join("; ", result.Errors.Select(error => error.Code));
        throw new InvalidOperationException($"Could not {operation}: {errors}");
    }

    private static class DemoIds
    {
        public static readonly Guid GrillsCategoryId = new("50000000-0000-0000-0000-000000000001");
        public static readonly Guid MainsCategoryId = new("50000000-0000-0000-0000-000000000002");
        public static readonly Guid SandwichesCategoryId = new("50000000-0000-0000-0000-000000000003");
        public static readonly Guid StartersCategoryId = new("50000000-0000-0000-0000-000000000004");
        public static readonly Guid DrinksCategoryId = new("50000000-0000-0000-0000-000000000005");

        public static readonly Guid Item01Id = new("60000000-0000-0000-0000-000000000001");
        public static readonly Guid Item02Id = new("60000000-0000-0000-0000-000000000002");
        public static readonly Guid Item03Id = new("60000000-0000-0000-0000-000000000003");
        public static readonly Guid Item04Id = new("60000000-0000-0000-0000-000000000004");
        public static readonly Guid Item05Id = new("60000000-0000-0000-0000-000000000005");
        public static readonly Guid Item06Id = new("60000000-0000-0000-0000-000000000006");
        public static readonly Guid Item07Id = new("60000000-0000-0000-0000-000000000007");
        public static readonly Guid Item08Id = new("60000000-0000-0000-0000-000000000008");
        public static readonly Guid Item09Id = new("60000000-0000-0000-0000-000000000009");
        public static readonly Guid Item10Id = new("60000000-0000-0000-0000-00000000000a");
        public static readonly Guid Item11Id = new("60000000-0000-0000-0000-00000000000b");
        public static readonly Guid Item12Id = new("60000000-0000-0000-0000-00000000000c");
        public static readonly Guid Item13Id = new("60000000-0000-0000-0000-00000000000d");
        public static readonly Guid Item14Id = new("60000000-0000-0000-0000-00000000000e");
        public static readonly Guid Item15Id = new("60000000-0000-0000-0000-00000000000f");

        public static readonly Guid Area1Id = new("70000000-0000-0000-0000-000000000001");
        public static readonly Guid Area2Id = new("70000000-0000-0000-0000-000000000002");
        public static readonly Guid Area3Id = new("70000000-0000-0000-0000-000000000003");

        public static readonly Guid AdminUserId = new("80000000-0000-0000-0000-000000000001");
        public static readonly Guid ManagerUserId = new("80000000-0000-0000-0000-000000000002");
        public static readonly Guid KitchenUserId = new("80000000-0000-0000-0000-000000000003");
        public static readonly Guid CashierUserId = new("80000000-0000-0000-0000-000000000004");
        public static readonly Guid DriverUserId = new("80000000-0000-0000-0000-000000000005");

        public static readonly Guid Order1Id = new("90000000-0000-0000-0000-000000000001");
        public static readonly Guid Order2Id = new("90000000-0000-0000-0000-000000000002");
        public static readonly Guid Order3Id = new("90000000-0000-0000-0000-000000000003");
        public static readonly Guid Order4Id = new("90000000-0000-0000-0000-000000000004");
        public static readonly Guid Order5Id = new("90000000-0000-0000-0000-000000000005");
        public static readonly Guid Order6Id = new("90000000-0000-0000-0000-000000000006");
        public static readonly Guid Order7Id = new("90000000-0000-0000-0000-000000000007");
    }
}
