using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using BabAlHara.Application.RestaurantProfile;
using Microsoft.AspNetCore.Mvc.Testing;

namespace BabAlHara.Api.IntegrationTests;

public sealed class RestaurantProfileApiTests(OrderingApiFactory factory) : IClassFixture<OrderingApiFactory>, IAsyncLifetime
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true,
        Converters = { new JsonStringEnumConverter() },
    };

    private readonly HttpClient anonymousClient = factory.CreateClient(
        new WebApplicationFactoryClientOptions { AllowAutoRedirect = false, HandleCookies = true });

    public Task InitializeAsync() => factory.ResetAsync();

    public Task DisposeAsync() => Task.CompletedTask;

    [Fact]
    public async Task DefaultPublicProfileIsNeutralAndBrandFree()
    {
        var response = await anonymousClient.GetAsync("/api/restaurant/profile");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var profile = await response.Content.ReadFromJsonAsync<PublicRestaurantProfileResponse>(JsonOptions);
        Assert.NotNull(profile);
        Assert.Equal("المطعم", profile.NameAr);
        Assert.Equal("Restaurant", profile.NameEn);
        Assert.Null(profile.LogoUrl);
        Assert.Equal("#ea580c", profile.PrimaryColor);
        Assert.Equal(0m, profile.TaxPercent);
        Assert.Equal(0m, profile.ServiceChargePercent);
    }

    [Fact]
    public async Task PublicProfileExposesCustomerSafeFieldsOnly()
    {
        var response = await anonymousClient.GetAsync("/api/restaurant/profile");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var rawJson = await response.Content.ReadAsStringAsync();
        using var jsonDoc = JsonDocument.Parse(rawJson);
        var root = jsonDoc.RootElement;

        Assert.True(root.TryGetProperty("nameAr", out _));
        Assert.True(root.TryGetProperty("primaryColor", out _));
        Assert.False(root.TryGetProperty("rowVersion", out _));
        Assert.False(root.TryGetProperty("updatedByStaffDisplayName", out _));
        Assert.False(root.TryGetProperty("updatedAtUtc", out _));
    }

    [Fact]
    public async Task ManagerCanConfigureIdentityAndPublicProfileReflectsIt()
    {
        var managerClient = await factory.CreateAuthenticatedStaffClientAsync(
            "manager@bab-al-hara.local",
            "Manager",
            "Manager Ashraf");

        var getResponse = await managerClient.GetAsync("/api/management/restaurant/profile");
        Assert.Equal(HttpStatusCode.OK, getResponse.StatusCode);
        var initial = await getResponse.Content.ReadFromJsonAsync<RestaurantProfileDto>(JsonOptions);
        Assert.NotNull(initial);

        var update = new UpdateRestaurantProfileRequest(
            NameAr: "مطعم الشام",
            NameEn: "Al Sham Restaurant",
            TaglineAr: "مشاوي على الفحم",
            TaglineEn: "Charcoal grills",
            PrimaryColor: "#0f766e",
            Phone: "01012345678",
            WhatsApp: "01012345678",
            AddressAr: "شارع التحرير، القاهرة",
            AddressEn: "Tahrir Street, Cairo",
            WorkingHoursAr: "يومياً من ١٢ ظهراً حتى ١٢ منتصف الليل",
            WorkingHoursEn: "Daily 12 PM - 12 AM",
            AboutAr: "مطعم شرقي يقدم المشاوي منذ عام ٢٠٠٥.",
            AboutEn: "An oriental restaurant serving grills since 2005.",
            ReceiptFooterAr: "شكراً لزيارتكم",
            ReceiptFooterEn: "Thank you for visiting",
            TaxPercent: 14m,
            ServiceChargePercent: 0m,
            RowVersion: initial.RowVersion);

        var putResponse = await managerClient.PutAsJsonAsync("/api/management/restaurant/profile", update);
        Assert.Equal(HttpStatusCode.OK, putResponse.StatusCode);

        var updated = await putResponse.Content.ReadFromJsonAsync<RestaurantProfileDto>(JsonOptions);
        Assert.NotNull(updated);
        Assert.Equal("مطعم الشام", updated.NameAr);
        Assert.Equal("#0f766e", updated.PrimaryColor);
        Assert.Equal("Manager Ashraf", updated.UpdatedByStaffDisplayName);

        var publicResponse = await anonymousClient.GetAsync("/api/restaurant/profile");
        var publicProfile = await publicResponse.Content.ReadFromJsonAsync<PublicRestaurantProfileResponse>(JsonOptions);
        Assert.NotNull(publicProfile);
        Assert.Equal("مطعم الشام", publicProfile.NameAr);
        Assert.Equal("Al Sham Restaurant", publicProfile.NameEn);
        Assert.Equal(14m, publicProfile.TaxPercent);
        Assert.Equal("شكراً لزيارتكم", publicProfile.ReceiptFooterAr);
    }

    [Fact]
    public async Task InvalidColorAndPercentAreRejected()
    {
        var managerClient = await factory.CreateAuthenticatedStaffClientAsync(
            "manager@bab-al-hara.local",
            "Manager",
            "Manager Ashraf");

        var getResponse = await managerClient.GetAsync("/api/management/restaurant/profile");
        var initial = await getResponse.Content.ReadFromJsonAsync<RestaurantProfileDto>(JsonOptions);
        Assert.NotNull(initial);

        var badColor = ValidRequest(initial.RowVersion) with { PrimaryColor = "orange" };
        var badColorResponse = await managerClient.PutAsJsonAsync("/api/management/restaurant/profile", badColor);
        Assert.Equal(HttpStatusCode.BadRequest, badColorResponse.StatusCode);

        var badPercent = ValidRequest(initial.RowVersion) with { TaxPercent = 140m };
        var badPercentResponse = await managerClient.PutAsJsonAsync("/api/management/restaurant/profile", badPercent);
        Assert.Equal(HttpStatusCode.BadRequest, badPercentResponse.StatusCode);

        var emptyName = ValidRequest(initial.RowVersion) with { NameAr = "   " };
        var emptyNameResponse = await managerClient.PutAsJsonAsync("/api/management/restaurant/profile", emptyName);
        Assert.Equal(HttpStatusCode.BadRequest, emptyNameResponse.StatusCode);
    }

    [Fact]
    public async Task StaleRowVersionReturnsConflict()
    {
        var managerClient = await factory.CreateAuthenticatedStaffClientAsync(
            "manager@bab-al-hara.local",
            "Manager",
            "Manager Ashraf");

        var adminClient = await factory.CreateAuthenticatedStaffClientAsync(
            "admin@bab-al-hara.local",
            "Admin",
            "System Admin");

        var getResponse = await managerClient.GetAsync("/api/management/restaurant/profile");
        var initial = await getResponse.Content.ReadFromJsonAsync<RestaurantProfileDto>(JsonOptions);
        Assert.NotNull(initial);

        var adminResponse = await adminClient.PutAsJsonAsync(
            "/api/management/restaurant/profile",
            ValidRequest(initial.RowVersion) with { NameEn = "Changed By Admin" });
        Assert.Equal(HttpStatusCode.OK, adminResponse.StatusCode);

        var staleResponse = await managerClient.PutAsJsonAsync(
            "/api/management/restaurant/profile",
            ValidRequest(initial.RowVersion) with { NameEn = "Stale Change" });
        Assert.Equal(HttpStatusCode.Conflict, staleResponse.StatusCode);
    }

    [Fact]
    public async Task ForbiddenRolesAndUnauthenticatedCannotAccessManagementProfile()
    {
        var anonymousGet = await anonymousClient.GetAsync("/api/management/restaurant/profile");
        Assert.Equal(HttpStatusCode.Unauthorized, anonymousGet.StatusCode);

        var kitchenClient = await factory.CreateAuthenticatedStaffClientAsync(
            "kitchen-staff@bab-al-hara.local",
            "Kitchen",
            "Chef Ali");
        var kitchenGet = await kitchenClient.GetAsync("/api/management/restaurant/profile");
        Assert.Equal(HttpStatusCode.Forbidden, kitchenGet.StatusCode);

        var cashierClient = await factory.CreateAuthenticatedStaffClientAsync(
            "cashier-staff@bab-al-hara.local",
            "Cashier",
            "Cashier Mona");
        var cashierPut = await cashierClient.PutAsJsonAsync(
            "/api/management/restaurant/profile",
            ValidRequest(string.Empty));
        Assert.Equal(HttpStatusCode.Forbidden, cashierPut.StatusCode);
    }

    [Fact]
    public async Task ManagerCanUploadAndRemoveLogo()
    {
        var managerClient = await factory.CreateAuthenticatedStaffClientAsync(
            "manager@bab-al-hara.local",
            "Manager",
            "Manager Ashraf");

        // 1x1 transparent PNG
        var pngBytes = Convert.FromBase64String(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=");

        using var form = new MultipartFormDataContent();
        var fileContent = new ByteArrayContent(pngBytes);
        fileContent.Headers.ContentType = new MediaTypeHeaderValue("image/png");
        form.Add(fileContent, "file", "logo.png");

        var csrf = await GetAntiforgeryTokenAsync(managerClient);
        var uploadRequest = new HttpRequestMessage(HttpMethod.Post, "/api/management/restaurant/profile/logo")
        {
            Content = form,
        };
        uploadRequest.Headers.Add("X-XSRF-TOKEN", csrf);

        var uploadResponse = await managerClient.SendAsync(uploadRequest);
        Assert.Equal(HttpStatusCode.OK, uploadResponse.StatusCode);

        var withLogo = await uploadResponse.Content.ReadFromJsonAsync<RestaurantProfileDto>(JsonOptions);
        Assert.NotNull(withLogo);
        Assert.NotNull(withLogo.LogoUrl);
        Assert.StartsWith("/api/menu-images/", withLogo.LogoUrl);

        var publicResponse = await anonymousClient.GetAsync("/api/restaurant/profile");
        var publicProfile = await publicResponse.Content.ReadFromJsonAsync<PublicRestaurantProfileResponse>(JsonOptions);
        Assert.NotNull(publicProfile);
        Assert.Equal(withLogo.LogoUrl, publicProfile.LogoUrl);

        var imageResponse = await anonymousClient.GetAsync(withLogo.LogoUrl);
        Assert.Equal(HttpStatusCode.OK, imageResponse.StatusCode);

        var removeCsrf = await GetAntiforgeryTokenAsync(managerClient);
        var removeRequest = new HttpRequestMessage(HttpMethod.Delete, "/api/management/restaurant/profile/logo");
        removeRequest.Headers.Add("X-XSRF-TOKEN", removeCsrf);
        var removeResponse = await managerClient.SendAsync(removeRequest);
        Assert.Equal(HttpStatusCode.OK, removeResponse.StatusCode);

        var withoutLogo = await removeResponse.Content.ReadFromJsonAsync<RestaurantProfileDto>(JsonOptions);
        Assert.NotNull(withoutLogo);
        Assert.Null(withoutLogo.LogoUrl);
    }

    [Fact]
    public async Task LogoUploadRejectsNonImageContent()
    {
        var managerClient = await factory.CreateAuthenticatedStaffClientAsync(
            "manager@bab-al-hara.local",
            "Manager",
            "Manager Ashraf");

        using var form = new MultipartFormDataContent();
        var fileContent = new ByteArrayContent("this is not an image"u8.ToArray());
        fileContent.Headers.ContentType = new MediaTypeHeaderValue("image/png");
        form.Add(fileContent, "file", "fake.png");

        var csrf = await GetAntiforgeryTokenAsync(managerClient);
        var uploadRequest = new HttpRequestMessage(HttpMethod.Post, "/api/management/restaurant/profile/logo")
        {
            Content = form,
        };
        uploadRequest.Headers.Add("X-XSRF-TOKEN", csrf);

        var uploadResponse = await managerClient.SendAsync(uploadRequest);
        Assert.Equal(HttpStatusCode.BadRequest, uploadResponse.StatusCode);
    }

    private static UpdateRestaurantProfileRequest ValidRequest(string rowVersion) => new(
        NameAr: "مطعم تجريبي",
        NameEn: "Test Restaurant",
        TaglineAr: null,
        TaglineEn: null,
        PrimaryColor: "#ea580c",
        Phone: null,
        WhatsApp: null,
        AddressAr: null,
        AddressEn: null,
        WorkingHoursAr: null,
        WorkingHoursEn: null,
        AboutAr: null,
        AboutEn: null,
        ReceiptFooterAr: null,
        ReceiptFooterEn: null,
        TaxPercent: 0m,
        ServiceChargePercent: 0m,
        RowVersion: rowVersion);

    private static async Task<string> GetAntiforgeryTokenAsync(HttpClient client)
    {
        var csrf = await client.GetFromJsonAsync<AntiforgeryTokenDto>("/api/security/csrf");
        return csrf?.RequestToken ?? string.Empty;
    }

    private sealed record AntiforgeryTokenDto(string RequestToken);
}
