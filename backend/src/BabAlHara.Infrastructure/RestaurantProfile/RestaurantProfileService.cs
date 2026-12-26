using BabAlHara.Application.RestaurantProfile;
using BabAlHara.Domain.Catalog;
using BabAlHara.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace BabAlHara.Infrastructure.RestaurantProfile;

public sealed class RestaurantProfileService(
    AppDbContext dbContext,
    TimeProvider timeProvider) : IRestaurantProfileService
{
    private const long MaxLogoSizeBytes = 5 * 1024 * 1024; // 5 MB

    public async Task<PublicRestaurantProfileResponse> GetPublicProfileAsync(CancellationToken cancellationToken)
    {
        var profile = await dbContext.RestaurantProfiles.AsNoTracking()
            .SingleOrDefaultAsync(p => p.Id == Domain.Restaurant.RestaurantProfile.SingletonId, cancellationToken);

        if (profile is null)
        {
            return new PublicRestaurantProfileResponse(
                Domain.Restaurant.RestaurantProfile.DefaultNameAr,
                Domain.Restaurant.RestaurantProfile.DefaultNameEn,
                null,
                null,
                null,
                Domain.Restaurant.RestaurantProfile.DefaultPrimaryColor,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                0m,
                0m);
        }

        return new PublicRestaurantProfileResponse(
            profile.NameAr,
            profile.NameEn,
            profile.TaglineAr,
            profile.TaglineEn,
            LogoUrl(profile),
            profile.PrimaryColor,
            profile.Phone,
            profile.WhatsApp,
            profile.AddressAr,
            profile.AddressEn,
            profile.WorkingHoursAr,
            profile.WorkingHoursEn,
            profile.AboutAr,
            profile.AboutEn,
            profile.ReceiptFooterAr,
            profile.ReceiptFooterEn,
            profile.TaxPercent,
            profile.ServiceChargePercent);
    }

    public async Task<RestaurantProfileDto> GetProfileAsync(CancellationToken cancellationToken)
    {
        var profile = await EnsureProfileEntityAsync(cancellationToken);
        return MapToDto(profile);
    }

    public async Task<RestaurantProfileOutcome> UpdateProfileAsync(
        UpdateRestaurantProfileCommand command,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(command);

        var profile = await EnsureProfileEntityAsync(cancellationToken);

        if (!TryApplyRowVersion(profile, command.RowVersion))
        {
            return new RestaurantProfileOutcome(RestaurantProfileResultStatus.Conflict);
        }

        try
        {
            profile.Update(
                command.NameAr,
                command.NameEn,
                command.TaglineAr,
                command.TaglineEn,
                command.PrimaryColor,
                command.Phone,
                command.WhatsApp,
                command.AddressAr,
                command.AddressEn,
                command.WorkingHoursAr,
                command.WorkingHoursEn,
                command.AboutAr,
                command.AboutEn,
                command.ReceiptFooterAr,
                command.ReceiptFooterEn,
                command.TaxPercent,
                command.ServiceChargePercent,
                command.UpdatedByStaffDisplayName,
                timeProvider.GetUtcNow());
        }
        catch (ArgumentException ex)
        {
            return new RestaurantProfileOutcome(
                RestaurantProfileResultStatus.ValidationError,
                ErrorMessage: ex.Message);
        }

        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            return new RestaurantProfileOutcome(RestaurantProfileResultStatus.Conflict);
        }

        return new RestaurantProfileOutcome(RestaurantProfileResultStatus.Success, MapToDto(profile));
    }

    public async Task<RestaurantProfileOutcome> UploadLogoAsync(
        Stream imageStream,
        string contentType,
        string? fileName,
        long contentLength,
        string? updatedByStaffDisplayName,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(imageStream);

        if (contentLength is <= 0 or > MaxLogoSizeBytes)
        {
            return new RestaurantProfileOutcome(
                RestaurantProfileResultStatus.ValidationError,
                ErrorMessage: "Logo file size must be between 1 byte and 5 MB.");
        }

        using var memoryStream = new MemoryStream((int)Math.Min(contentLength, MaxLogoSizeBytes));
        await imageStream.CopyToAsync(memoryStream, cancellationToken);
        var bytes = memoryStream.ToArray();

        if (bytes.Length == 0 || bytes.Length > MaxLogoSizeBytes)
        {
            return new RestaurantProfileOutcome(
                RestaurantProfileResultStatus.ValidationError,
                ErrorMessage: "Logo file size must be between 1 byte and 5 MB.");
        }

        var resolvedContentType = InspectAndValidateImageSignature(bytes);
        if (resolvedContentType is null)
        {
            return new RestaurantProfileOutcome(
                RestaurantProfileResultStatus.ValidationError,
                ErrorMessage: "Unsupported image format. Allowed formats are JPEG, PNG, and WEBP.");
        }

        var profile = await EnsureProfileEntityAsync(cancellationToken);

        var contentHash = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(bytes)).ToLowerInvariant();
        var sanitizedFileName = string.IsNullOrWhiteSpace(fileName) ? null : Path.GetFileName(fileName);

        var asset = new MenuImageAsset(
            Guid.NewGuid(),
            resolvedContentType,
            bytes.Length,
            contentHash,
            bytes,
            sanitizedFileName,
            DateTimeOffset.UtcNow);

        var previousAssetId = profile.LogoImageAssetId;

        dbContext.MenuImageAssets.Add(asset);
        profile.SetLogo(asset.Id, updatedByStaffDisplayName, timeProvider.GetUtcNow());

        if (previousAssetId is Guid oldId && oldId != asset.Id)
        {
            var oldAsset = await dbContext.MenuImageAssets
                .SingleOrDefaultAsync(a => a.Id == oldId, cancellationToken);
            if (oldAsset is not null)
            {
                dbContext.MenuImageAssets.Remove(oldAsset);
            }
        }

        await dbContext.SaveChangesAsync(cancellationToken);

        return new RestaurantProfileOutcome(RestaurantProfileResultStatus.Success, MapToDto(profile));
    }

    public async Task<RestaurantProfileOutcome> RemoveLogoAsync(
        string? rowVersion,
        string? updatedByStaffDisplayName,
        CancellationToken cancellationToken)
    {
        var profile = await EnsureProfileEntityAsync(cancellationToken);

        if (!TryApplyRowVersion(profile, rowVersion))
        {
            return new RestaurantProfileOutcome(RestaurantProfileResultStatus.Conflict);
        }

        var previousAssetId = profile.LogoImageAssetId;
        profile.SetLogo(null, updatedByStaffDisplayName, timeProvider.GetUtcNow());

        if (previousAssetId is Guid oldId)
        {
            var oldAsset = await dbContext.MenuImageAssets
                .SingleOrDefaultAsync(a => a.Id == oldId, cancellationToken);
            if (oldAsset is not null)
            {
                dbContext.MenuImageAssets.Remove(oldAsset);
            }
        }

        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            return new RestaurantProfileOutcome(RestaurantProfileResultStatus.Conflict);
        }

        return new RestaurantProfileOutcome(RestaurantProfileResultStatus.Success, MapToDto(profile));
    }

    private bool TryApplyRowVersion(Domain.Restaurant.RestaurantProfile profile, string? rowVersion)
    {
        if (string.IsNullOrWhiteSpace(rowVersion))
        {
            return true;
        }

        try
        {
            var expectedRowVersion = Convert.FromBase64String(rowVersion);
            dbContext.Entry(profile).Property(p => p.RowVersion).OriginalValue = expectedRowVersion;
            return true;
        }
        catch (FormatException)
        {
            return false;
        }
    }

    private async Task<Domain.Restaurant.RestaurantProfile> EnsureProfileEntityAsync(CancellationToken cancellationToken)
    {
        var profile = await dbContext.RestaurantProfiles
            .SingleOrDefaultAsync(p => p.Id == Domain.Restaurant.RestaurantProfile.SingletonId, cancellationToken);

        if (profile is not null)
        {
            return profile;
        }

        profile = new Domain.Restaurant.RestaurantProfile(
            Domain.Restaurant.RestaurantProfile.SingletonId,
            Domain.Restaurant.RestaurantProfile.DefaultNameAr,
            Domain.Restaurant.RestaurantProfile.DefaultNameEn,
            taglineAr: null,
            taglineEn: null,
            logoImageAssetId: null,
            Domain.Restaurant.RestaurantProfile.DefaultPrimaryColor,
            phone: null,
            whatsApp: null,
            addressAr: null,
            addressEn: null,
            workingHoursAr: null,
            workingHoursEn: null,
            aboutAr: null,
            aboutEn: null,
            receiptFooterAr: null,
            receiptFooterEn: null,
            taxPercent: 0m,
            serviceChargePercent: 0m,
            updatedAtUtc: timeProvider.GetUtcNow(),
            updatedByStaffDisplayName: "System");

        dbContext.RestaurantProfiles.Add(profile);
        await dbContext.SaveChangesAsync(cancellationToken);
        return profile;
    }

    private static string? LogoUrl(Domain.Restaurant.RestaurantProfile profile) =>
        profile.LogoImageAssetId is Guid assetId ? $"/api/menu-images/{assetId}" : null;

    private static RestaurantProfileDto MapToDto(Domain.Restaurant.RestaurantProfile profile) =>
        new(
            profile.NameAr,
            profile.NameEn,
            profile.TaglineAr,
            profile.TaglineEn,
            LogoUrl(profile),
            profile.PrimaryColor,
            profile.Phone,
            profile.WhatsApp,
            profile.AddressAr,
            profile.AddressEn,
            profile.WorkingHoursAr,
            profile.WorkingHoursEn,
            profile.AboutAr,
            profile.AboutEn,
            profile.ReceiptFooterAr,
            profile.ReceiptFooterEn,
            profile.TaxPercent,
            profile.ServiceChargePercent,
            profile.UpdatedAtUtc,
            profile.UpdatedByStaffDisplayName,
            profile.RowVersion != null ? Convert.ToBase64String(profile.RowVersion) : string.Empty);

    private static string? InspectAndValidateImageSignature(byte[] bytes)
    {
        if (bytes.Length < 12)
        {
            return null;
        }

        // JPEG: FF D8 FF
        if (bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF)
        {
            return "image/jpeg";
        }

        // PNG: 89 50 4E 47 0D 0A 1A 0A
        if (bytes[0] == 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4E && bytes[3] == 0x47
            && bytes[4] == 0x0D && bytes[5] == 0x0A && bytes[6] == 0x1A && bytes[7] == 0x0A)
        {
            return "image/png";
        }

        // WEBP: "RIFF" .... "WEBP"
        if (bytes[0] == (byte)'R' && bytes[1] == (byte)'I' && bytes[2] == (byte)'F' && bytes[3] == (byte)'F'
            && bytes[8] == (byte)'W' && bytes[9] == (byte)'E' && bytes[10] == (byte)'B' && bytes[11] == (byte)'P')
        {
            return "image/webp";
        }

        return null;
    }
}
