using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using BabAlHara.Application.Catalog;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;

namespace BabAlHara.Api.IntegrationTests;

public sealed class MenuImportApiTests(OrderingApiFactory factory) : IClassFixture<OrderingApiFactory>, IAsyncLifetime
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
    public async Task ManagerImportsCsvCreatingCategoriesAndItems()
    {
        var managerClient = await factory.CreateAuthenticatedStaffClientAsync(
            "manager@bab-al-hara.local",
            "Manager",
            "Manager Ashraf");

        var csv = "CategoryAr,CategoryEn,NameAr,NameEn,DescriptionAr,DescriptionEn,Price,PreparationMinutes\n"
            + "المشويات,Grills,كباب,Kebab,كباب حلبي,Aleppo kebab,120,20\n"
            + "المشويات,Grills,ريش ضأن,Lamb Chops,ريش متبلة,Marinated chops,210,25\n"
            + "الحلويات,Desserts,كنافة,Kunafa,كنافة نابلسية,Nablus kunafa,80,10\n";

        var response = await PostImportAsync(managerClient, csv, "menu.csv");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var result = await response.Content.ReadFromJsonAsync<MenuImportResultDto>(JsonOptions);
        Assert.NotNull(result);
        Assert.Equal(2, result.CategoriesCreated);
        Assert.Equal(3, result.ItemsImported);
        Assert.Empty(result.Errors);

        await using var dbContext = factory.CreateDbContext();
        Assert.Equal(4, await dbContext.Categories.CountAsync()); // 2 seeded + 2 imported
        Assert.Equal(8, await dbContext.MenuItems.CountAsync()); // 5 seeded + 3 imported
        var kebab = await dbContext.MenuItems.SingleAsync(i => i.NameEn == "Kebab");
        Assert.Equal(120m, kebab.Price);
    }

    [Fact]
    public async Task ImportIntoExistingCategoryMatchesByName()
    {
        var managerClient = await factory.CreateAuthenticatedStaffClientAsync(
            "manager@bab-al-hara.local",
            "Manager",
            "Manager Ashraf");

        // "السندوتشات / Sandwiches" already exists in the seeded catalog.
        var csv = "CategoryAr,CategoryEn,NameAr,NameEn,Price\n"
            + "السندوتشات,Sandwiches,سندوتش شاورما,Shawarma Sandwich,90\n";

        var response = await PostImportAsync(managerClient, csv, "menu.csv");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var result = await response.Content.ReadFromJsonAsync<MenuImportResultDto>(JsonOptions);
        Assert.NotNull(result);
        Assert.Equal(0, result.CategoriesCreated);
        Assert.Equal(1, result.ItemsImported);
    }

    [Fact]
    public async Task InvalidFileReturnsArabicErrorsAndImportsNothing()
    {
        var managerClient = await factory.CreateAuthenticatedStaffClientAsync(
            "manager@bab-al-hara.local",
            "Manager",
            "Manager Ashraf");

        var csv = "CategoryAr,CategoryEn,NameAr,NameEn,Price\n"
            + "المشويات,Grills,كباب,Kebab,120\n"
            + "المشويات,Grills,ريش,,210\n";

        var response = await PostImportAsync(managerClient, csv, "menu.csv");
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var result = await response.Content.ReadFromJsonAsync<MenuImportResultDto>(JsonOptions);
        Assert.NotNull(result);
        Assert.Equal(0, result.ItemsImported);
        Assert.Contains(result.Errors, e => e.RowNumber == 3 && e.Message.Contains("بالإنجليزية"));

        await using var dbContext = factory.CreateDbContext();
        Assert.Equal(2, await dbContext.Categories.CountAsync()); // only the seeded categories
        Assert.Equal(5, await dbContext.MenuItems.CountAsync()); // only the seeded items
    }

    [Fact]
    public async Task ImportingExistingItemIsRejectedAtomically()
    {
        var managerClient = await factory.CreateAuthenticatedStaffClientAsync(
            "manager@bab-al-hara.local",
            "Manager",
            "Manager Ashraf");

        // "سندوتش كفتة / Kofta sandwich" already exists in the seeded catalog.
        var csv = "CategoryAr,CategoryEn,NameAr,NameEn,Price\n"
            + "السندوتشات,Sandwiches,صنف جديد,Brand New Item,50\n"
            + "السندوتشات,Sandwiches,سندوتش كفتة,Kofta sandwich,85\n";

        var response = await PostImportAsync(managerClient, csv, "menu.csv");
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var result = await response.Content.ReadFromJsonAsync<MenuImportResultDto>(JsonOptions);
        Assert.NotNull(result);
        Assert.Contains(result.Errors, e => e.Message.Contains("موجود مسبقاً"));

        await using var dbContext = factory.CreateDbContext();
        Assert.Equal(5, await dbContext.MenuItems.CountAsync()); // nothing imported, not even the valid row
    }

    [Fact]
    public async Task AnonymousAndKitchenCannotImport()
    {
        var csv = "CategoryAr,CategoryEn,NameAr,NameEn,Price\nالمشويات,Grills,كباب,Kebab,120\n";

        var anonymousResponse = await PostImportAsync(anonymousClient, csv, "menu.csv");
        Assert.Equal(HttpStatusCode.Unauthorized, anonymousResponse.StatusCode);

        var kitchenClient = await factory.CreateAuthenticatedStaffClientAsync(
            "kitchen-staff@bab-al-hara.local",
            "Kitchen",
            "Chef Ali");
        var kitchenResponse = await PostImportAsync(kitchenClient, csv, "menu.csv");
        Assert.Equal(HttpStatusCode.Forbidden, kitchenResponse.StatusCode);
    }

    private static async Task<HttpResponseMessage> PostImportAsync(HttpClient client, string csv, string fileName)
    {
        using var form = new MultipartFormDataContent();
        var fileContent = new ByteArrayContent(Encoding.UTF8.GetBytes(csv));
        fileContent.Headers.ContentType = new MediaTypeHeaderValue("text/csv");
        form.Add(fileContent, "file", fileName);

        var csrf = await client.GetFromJsonAsync<AntiforgeryTokenDto>("/api/security/csrf", JsonOptions);
        var request = new HttpRequestMessage(HttpMethod.Post, "/api/management/menu-items/import")
        {
            Content = form,
        };
        request.Headers.Add("X-XSRF-TOKEN", csrf?.RequestToken ?? string.Empty);
        return await client.SendAsync(request);
    }

    private sealed record AntiforgeryTokenDto(string RequestToken);
}
