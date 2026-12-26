namespace BabAlHara.Application.RestaurantProfile;

/// <summary>
/// Customer-safe public identity of the restaurant operating this
/// installation. Contains no internal identifiers or audit data.
/// </summary>
public sealed record PublicRestaurantProfileResponse(
    string NameAr,
    string NameEn,
    string? TaglineAr,
    string? TaglineEn,
    string? LogoUrl,
    string PrimaryColor,
    string? Phone,
    string? WhatsApp,
    string? AddressAr,
    string? AddressEn,
    string? WorkingHoursAr,
    string? WorkingHoursEn,
    string? AboutAr,
    string? AboutEn,
    string? ReceiptFooterAr,
    string? ReceiptFooterEn,
    decimal TaxPercent,
    decimal ServiceChargePercent);

public sealed record RestaurantProfileDto(
    string NameAr,
    string NameEn,
    string? TaglineAr,
    string? TaglineEn,
    string? LogoUrl,
    string PrimaryColor,
    string? Phone,
    string? WhatsApp,
    string? AddressAr,
    string? AddressEn,
    string? WorkingHoursAr,
    string? WorkingHoursEn,
    string? AboutAr,
    string? AboutEn,
    string? ReceiptFooterAr,
    string? ReceiptFooterEn,
    decimal TaxPercent,
    decimal ServiceChargePercent,
    DateTimeOffset UpdatedAtUtc,
    string? UpdatedByStaffDisplayName,
    string RowVersion);

public sealed record UpdateRestaurantProfileRequest(
    string NameAr,
    string NameEn,
    string? TaglineAr,
    string? TaglineEn,
    string PrimaryColor,
    string? Phone,
    string? WhatsApp,
    string? AddressAr,
    string? AddressEn,
    string? WorkingHoursAr,
    string? WorkingHoursEn,
    string? AboutAr,
    string? AboutEn,
    string? ReceiptFooterAr,
    string? ReceiptFooterEn,
    decimal TaxPercent,
    decimal ServiceChargePercent,
    string? RowVersion);

public sealed record UpdateRestaurantProfileCommand(
    string NameAr,
    string NameEn,
    string? TaglineAr,
    string? TaglineEn,
    string PrimaryColor,
    string? Phone,
    string? WhatsApp,
    string? AddressAr,
    string? AddressEn,
    string? WorkingHoursAr,
    string? WorkingHoursEn,
    string? AboutAr,
    string? AboutEn,
    string? ReceiptFooterAr,
    string? ReceiptFooterEn,
    decimal TaxPercent,
    decimal ServiceChargePercent,
    string? RowVersion,
    string? UpdatedByStaffDisplayName);

public enum RestaurantProfileResultStatus
{
    Success,
    Conflict,
    ValidationError,
}

public sealed record RestaurantProfileOutcome(
    RestaurantProfileResultStatus Status,
    RestaurantProfileDto? Profile = null,
    string? ErrorMessage = null);

public interface IRestaurantProfileService
{
    Task<PublicRestaurantProfileResponse> GetPublicProfileAsync(CancellationToken cancellationToken);

    Task<RestaurantProfileDto> GetProfileAsync(CancellationToken cancellationToken);

    Task<RestaurantProfileOutcome> UpdateProfileAsync(
        UpdateRestaurantProfileCommand command,
        CancellationToken cancellationToken);

    Task<RestaurantProfileOutcome> UploadLogoAsync(
        Stream imageStream,
        string contentType,
        string? fileName,
        long contentLength,
        string? updatedByStaffDisplayName,
        CancellationToken cancellationToken);

    Task<RestaurantProfileOutcome> RemoveLogoAsync(
        string? rowVersion,
        string? updatedByStaffDisplayName,
        CancellationToken cancellationToken);
}
