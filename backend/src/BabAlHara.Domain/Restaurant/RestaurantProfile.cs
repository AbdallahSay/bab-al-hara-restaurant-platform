using System.Text.RegularExpressions;

namespace BabAlHara.Domain.Restaurant;

/// <summary>
/// Singleton white-label identity and presentation settings for the single
/// restaurant operating this installation. The product ships with neutral
/// placeholder values; the restaurant replaces them with its own name, logo,
/// colors, contact details, and receipt preferences during first-run setup.
/// </summary>
public sealed partial class RestaurantProfile
{
    public static readonly Guid SingletonId = new("30000000-0000-0000-0000-000000000010");

    public const string DefaultNameAr = "المطعم";
    public const string DefaultNameEn = "Restaurant";
    public const string DefaultPrimaryColor = "#ea580c";

    public Guid Id { get; private set; }

    public string NameAr { get; private set; } = DefaultNameAr;

    public string NameEn { get; private set; } = DefaultNameEn;

    public string? TaglineAr { get; private set; }

    public string? TaglineEn { get; private set; }

    public Guid? LogoImageAssetId { get; private set; }

    public string PrimaryColor { get; private set; } = DefaultPrimaryColor;

    public string? Phone { get; private set; }

    public string? WhatsApp { get; private set; }

    public string? AddressAr { get; private set; }

    public string? AddressEn { get; private set; }

    public string? WorkingHoursAr { get; private set; }

    public string? WorkingHoursEn { get; private set; }

    public string? AboutAr { get; private set; }

    public string? AboutEn { get; private set; }

    public string? ReceiptFooterAr { get; private set; }

    public string? ReceiptFooterEn { get; private set; }

    /// <summary>
    /// Optional VAT percentage the restaurant chooses to disclose on receipts.
    /// Zero (the default) means no tax line is shown. This is a presentation
    /// setting only: order totals remain the server-authoritative amounts.
    /// </summary>
    public decimal TaxPercent { get; private set; }

    /// <summary>
    /// Optional service-charge percentage the restaurant chooses to disclose
    /// on receipts. Zero (the default) means no service line is shown.
    /// Presentation only, exactly like <see cref="TaxPercent"/>.
    /// </summary>
    public decimal ServiceChargePercent { get; private set; }

    public DateTimeOffset UpdatedAtUtc { get; private set; }

    public string? UpdatedByStaffDisplayName { get; private set; }

    public byte[] RowVersion { get; private set; } = [];

    public RestaurantProfile(
        Guid id,
        string nameAr,
        string nameEn,
        string? taglineAr,
        string? taglineEn,
        Guid? logoImageAssetId,
        string primaryColor,
        string? phone,
        string? whatsApp,
        string? addressAr,
        string? addressEn,
        string? workingHoursAr,
        string? workingHoursEn,
        string? aboutAr,
        string? aboutEn,
        string? receiptFooterAr,
        string? receiptFooterEn,
        decimal taxPercent,
        decimal serviceChargePercent,
        DateTimeOffset updatedAtUtc,
        string? updatedByStaffDisplayName)
    {
        Id = id;
        UpdatedAtUtc = updatedAtUtc;
        UpdatedByStaffDisplayName = Normalize(updatedByStaffDisplayName, 120);
        Apply(
            nameAr,
            nameEn,
            taglineAr,
            taglineEn,
            logoImageAssetId,
            primaryColor,
            phone,
            whatsApp,
            addressAr,
            addressEn,
            workingHoursAr,
            workingHoursEn,
            aboutAr,
            aboutEn,
            receiptFooterAr,
            receiptFooterEn,
            taxPercent,
            serviceChargePercent);
    }

    private RestaurantProfile()
    {
    }

    public void Update(
        string nameAr,
        string nameEn,
        string? taglineAr,
        string? taglineEn,
        string primaryColor,
        string? phone,
        string? whatsApp,
        string? addressAr,
        string? addressEn,
        string? workingHoursAr,
        string? workingHoursEn,
        string? aboutAr,
        string? aboutEn,
        string? receiptFooterAr,
        string? receiptFooterEn,
        decimal taxPercent,
        decimal serviceChargePercent,
        string? updatedBy,
        DateTimeOffset now)
    {
        Apply(
            nameAr,
            nameEn,
            taglineAr,
            taglineEn,
            LogoImageAssetId,
            primaryColor,
            phone,
            whatsApp,
            addressAr,
            addressEn,
            workingHoursAr,
            workingHoursEn,
            aboutAr,
            aboutEn,
            receiptFooterAr,
            receiptFooterEn,
            taxPercent,
            serviceChargePercent);
        UpdatedByStaffDisplayName = Normalize(updatedBy, 120);
        UpdatedAtUtc = now;
    }

    public void SetLogo(Guid? logoImageAssetId, string? updatedBy, DateTimeOffset now)
    {
        LogoImageAssetId = logoImageAssetId;
        UpdatedByStaffDisplayName = Normalize(updatedBy, 120);
        UpdatedAtUtc = now;
    }

    private void Apply(
        string nameAr,
        string nameEn,
        string? taglineAr,
        string? taglineEn,
        Guid? logoImageAssetId,
        string primaryColor,
        string? phone,
        string? whatsApp,
        string? addressAr,
        string? addressEn,
        string? workingHoursAr,
        string? workingHoursEn,
        string? aboutAr,
        string? aboutEn,
        string? receiptFooterAr,
        string? receiptFooterEn,
        decimal taxPercent,
        decimal serviceChargePercent)
    {
        NameAr = RequireText(nameAr, nameof(nameAr), 120);
        NameEn = RequireText(nameEn, nameof(nameEn), 120);
        TaglineAr = Normalize(taglineAr, 160);
        TaglineEn = Normalize(taglineEn, 160);
        LogoImageAssetId = logoImageAssetId;
        PrimaryColor = NormalizeColor(primaryColor);
        Phone = Normalize(phone, 32);
        WhatsApp = Normalize(whatsApp, 32);
        AddressAr = Normalize(addressAr, 300);
        AddressEn = Normalize(addressEn, 300);
        WorkingHoursAr = Normalize(workingHoursAr, 200);
        WorkingHoursEn = Normalize(workingHoursEn, 200);
        AboutAr = Normalize(aboutAr, 2000);
        AboutEn = Normalize(aboutEn, 2000);
        ReceiptFooterAr = Normalize(receiptFooterAr, 300);
        ReceiptFooterEn = Normalize(receiptFooterEn, 300);
        TaxPercent = RequirePercent(taxPercent, nameof(taxPercent));
        ServiceChargePercent = RequirePercent(serviceChargePercent, nameof(serviceChargePercent));
    }

    private static string RequireText(string value, string parameterName, int maxLength)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            throw new ArgumentException("A non-empty value is required.", parameterName);
        }

        var trimmed = value.Trim();
        if (trimmed.Length > maxLength)
        {
            throw new ArgumentException($"Value cannot exceed {maxLength} characters.", parameterName);
        }

        return trimmed;
    }

    private static string? Normalize(string? value, int maxLength)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return null;
        }

        var trimmed = value.Trim();
        if (trimmed.Length > maxLength)
        {
            throw new ArgumentException($"Value cannot exceed {maxLength} characters.", nameof(value));
        }

        return trimmed;
    }

    private static string NormalizeColor(string value)
    {
        var color = RequireText(value, nameof(value), 7);
        if (!HexColorPattern().IsMatch(color))
        {
            throw new ArgumentException("Primary color must be a hex color in the form #RRGGBB.", nameof(value));
        }

        return color.ToLowerInvariant();
    }

    private static decimal RequirePercent(decimal value, string parameterName)
    {
        if (value is < 0 or > 100)
        {
            throw new ArgumentException("Percent must be between 0 and 100.", parameterName);
        }

        return value;
    }

    [GeneratedRegex("^#[0-9a-fA-F]{6}$")]
    private static partial Regex HexColorPattern();
}
