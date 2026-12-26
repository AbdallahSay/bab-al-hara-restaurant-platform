using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace BabAlHara.Infrastructure.Persistence.Configurations;

public sealed class RestaurantProfileConfiguration : IEntityTypeConfiguration<BabAlHara.Domain.Restaurant.RestaurantProfile>
{
    public void Configure(EntityTypeBuilder<BabAlHara.Domain.Restaurant.RestaurantProfile> builder)
    {
        ArgumentNullException.ThrowIfNull(builder);

        builder.ToTable("RestaurantProfile");
        builder.HasKey(profile => profile.Id);
        builder.Property(profile => profile.Id).ValueGeneratedNever();
        builder.Property(profile => profile.NameAr).IsRequired().HasMaxLength(120);
        builder.Property(profile => profile.NameEn).IsRequired().HasMaxLength(120);
        builder.Property(profile => profile.TaglineAr).HasMaxLength(160);
        builder.Property(profile => profile.TaglineEn).HasMaxLength(160);
        builder.Property(profile => profile.LogoImageAssetId);
        builder.Property(profile => profile.PrimaryColor).IsRequired().HasMaxLength(7);
        builder.Property(profile => profile.Phone).HasMaxLength(32);
        builder.Property(profile => profile.WhatsApp).HasMaxLength(32);
        builder.Property(profile => profile.AddressAr).HasMaxLength(300);
        builder.Property(profile => profile.AddressEn).HasMaxLength(300);
        builder.Property(profile => profile.WorkingHoursAr).HasMaxLength(200);
        builder.Property(profile => profile.WorkingHoursEn).HasMaxLength(200);
        builder.Property(profile => profile.AboutAr).HasMaxLength(2000);
        builder.Property(profile => profile.AboutEn).HasMaxLength(2000);
        builder.Property(profile => profile.ReceiptFooterAr).HasMaxLength(300);
        builder.Property(profile => profile.ReceiptFooterEn).HasMaxLength(300);
        builder.Property(profile => profile.TaxPercent).IsRequired();
        builder.Property(profile => profile.ServiceChargePercent).IsRequired();
        builder.Property(profile => profile.UpdatedAtUtc).IsRequired();
        builder.Property(profile => profile.UpdatedByStaffDisplayName).HasMaxLength(120);
        builder.Property(profile => profile.RowVersion).IsRowVersion();

        builder.HasData(
            new
            {
                Id = BabAlHara.Domain.Restaurant.RestaurantProfile.SingletonId,
                NameAr = BabAlHara.Domain.Restaurant.RestaurantProfile.DefaultNameAr,
                NameEn = BabAlHara.Domain.Restaurant.RestaurantProfile.DefaultNameEn,
                TaglineAr = (string?)null,
                TaglineEn = (string?)null,
                LogoImageAssetId = (Guid?)null,
                PrimaryColor = BabAlHara.Domain.Restaurant.RestaurantProfile.DefaultPrimaryColor,
                Phone = (string?)null,
                WhatsApp = (string?)null,
                AddressAr = (string?)null,
                AddressEn = (string?)null,
                WorkingHoursAr = (string?)null,
                WorkingHoursEn = (string?)null,
                AboutAr = (string?)null,
                AboutEn = (string?)null,
                ReceiptFooterAr = (string?)null,
                ReceiptFooterEn = (string?)null,
                TaxPercent = 0m,
                ServiceChargePercent = 0m,
                UpdatedAtUtc = new DateTimeOffset(2026, 1, 1, 0, 0, 0, TimeSpan.Zero),
                UpdatedByStaffDisplayName = (string?)"System"
            });
    }
}
