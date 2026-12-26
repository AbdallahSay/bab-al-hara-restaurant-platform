using BabAlHara.Infrastructure.Identity;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace BabAlHara.Infrastructure.Persistence;

/// <summary>
/// First-run bootstrap for a fresh installation: creates the staff roles and
/// the very first administrator account from operator-supplied configuration
/// (Seed:AdminEmail / Seed:AdminPassword). It refuses to create an account
/// once any staff user exists, so it is safe to run on every install/update.
/// </summary>
public sealed class FirstAdminSeeder(
    UserManager<StaffUser> userManager,
    RoleManager<IdentityRole<Guid>> roleManager)
{
    public async Task<bool> SeedAsync(
        string adminEmail,
        string adminPassword,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(adminEmail))
        {
            throw new InvalidOperationException(
                "Seed:AdminEmail must be supplied through configuration or an environment variable.");
        }

        if (string.IsNullOrWhiteSpace(adminPassword))
        {
            throw new InvalidOperationException(
                "Seed:AdminPassword must be supplied through configuration or an environment variable.");
        }

        await EnsureRolesAsync();

        if (await userManager.Users.AnyAsync(cancellationToken))
        {
            return false;
        }

        var user = new StaffUser
        {
            Id = Guid.NewGuid(),
            UserName = adminEmail.Trim(),
            Email = adminEmail.Trim(),
            EmailConfirmed = true,
            DisplayName = "Administrator",
        };

        var userResult = await userManager.CreateAsync(user, adminPassword);
        ThrowIfFailed(userResult, "create the first administrator");

        var roleResult = await userManager.AddToRoleAsync(user, DevelopmentDataSeeder.AdminRole);
        ThrowIfFailed(roleResult, "assign the Admin role");

        return true;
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

    private static void ThrowIfFailed(IdentityResult result, string operation)
    {
        if (result.Succeeded)
        {
            return;
        }

        var errors = string.Join("; ", result.Errors.Select(error => error.Code));
        throw new InvalidOperationException($"Could not {operation}: {errors}");
    }
}
