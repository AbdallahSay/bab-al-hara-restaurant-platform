using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable
#pragma warning disable CA1861, CA1825

namespace BabAlHara.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddRestaurantProfile : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "RestaurantProfile",
                schema: "app",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    NameAr = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    NameEn = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    TaglineAr = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: true),
                    TaglineEn = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: true),
                    LogoImageAssetId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    PrimaryColor = table.Column<string>(type: "nvarchar(7)", maxLength: 7, nullable: false),
                    Phone = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: true),
                    WhatsApp = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: true),
                    AddressAr = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                    AddressEn = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                    WorkingHoursAr = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    WorkingHoursEn = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    AboutAr = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: true),
                    AboutEn = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: true),
                    ReceiptFooterAr = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                    ReceiptFooterEn = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                    TaxPercent = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    ServiceChargePercent = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    UpdatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset(7)", precision: 7, nullable: false),
                    UpdatedByStaffDisplayName = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: true),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RestaurantProfile", x => x.Id);
                });

            migrationBuilder.UpdateData(
                schema: "app",
                table: "MenuItems",
                keyColumn: "Id",
                keyValue: new Guid("20000000-0000-0000-0000-000000000001"),
                columns: new[] { "NameAr", "NameEn" },
                values: new object[] { "مشكل مشاوي", "Mixed grill" });

            migrationBuilder.InsertData(
                schema: "app",
                table: "RestaurantProfile",
                columns: new[] { "Id", "AboutAr", "AboutEn", "AddressAr", "AddressEn", "LogoImageAssetId", "NameAr", "NameEn", "Phone", "PrimaryColor", "ReceiptFooterAr", "ReceiptFooterEn", "ServiceChargePercent", "TaglineAr", "TaglineEn", "TaxPercent", "UpdatedAtUtc", "UpdatedByStaffDisplayName", "WhatsApp", "WorkingHoursAr", "WorkingHoursEn" },
                values: new object[] { new Guid("30000000-0000-0000-0000-000000000010"), null, null, null, null, null, "المطعم", "Restaurant", null, "#ea580c", null, null, 0m, null, null, 0m, new DateTimeOffset(new DateTime(2026, 1, 1, 0, 0, 0, 0, DateTimeKind.Unspecified), new TimeSpan(0, 0, 0, 0, 0)), "System", null, null, null });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "RestaurantProfile",
                schema: "app");

            migrationBuilder.UpdateData(
                schema: "app",
                table: "MenuItems",
                keyColumn: "Id",
                keyValue: new Guid("20000000-0000-0000-0000-000000000001"),
                columns: new[] { "NameAr", "NameEn" },
                values: new object[] { "مشكل مشاوي باب الحارة", "Bab Al Hara mixed grill" });
        }
    }
}
