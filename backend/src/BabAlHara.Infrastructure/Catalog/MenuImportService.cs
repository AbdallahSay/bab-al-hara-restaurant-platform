using BabAlHara.Application.Catalog;
using BabAlHara.Domain.Catalog;
using BabAlHara.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace BabAlHara.Infrastructure.Catalog;

/// <summary>
/// Applies a validated menu import atomically: categories referenced by the
/// file are matched by Arabic or English name and created when missing, and
/// all items are inserted in a single SaveChanges. When any row conflicts
/// with existing data, nothing is persisted and the caller receives Arabic
/// per-row errors.
/// </summary>
public sealed class MenuImportService(
    AppDbContext dbContext,
    IMenuFileParser parser) : IMenuImportService
{
    private const string DefaultImageReference = "/images/menu/default.webp";

    public async Task<MenuImportResultDto> ImportAsync(
        Stream fileStream,
        string fileName,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(fileStream);

        var parseResult = parser.Parse(fileStream, fileName);
        if (!parseResult.IsValid)
        {
            return new MenuImportResultDto(0, 0, parseResult.Errors);
        }

        var existingCategories = await dbContext.Categories
            .Include(c => c.MenuItems)
            .ToListAsync(cancellationToken);

        var errors = new List<MenuImportRowErrorDto>();
        var categoriesByKey = new Dictionary<string, Category>(StringComparer.OrdinalIgnoreCase);
        foreach (var category in existingCategories)
        {
            categoriesByKey[Key(category.NameAr, category.NameEn)] = category;
            categoriesByKey.TryAdd(Key(category.NameAr, string.Empty), category);
            categoriesByKey.TryAdd(Key(string.Empty, category.NameEn), category);
        }

        var nextCategoryOrder = existingCategories.Count == 0
            ? 0
            : existingCategories.Max(c => c.DisplayOrder);
        var categoriesCreated = 0;
        var newCategories = new List<Category>();
        var newItems = new List<MenuItem>();

        foreach (var row in parseResult.Rows)
        {
            var category = FindCategory(categoriesByKey, row.CategoryAr, row.CategoryEn);
            if (category is null)
            {
                nextCategoryOrder += 10;
                category = new Category(
                    Guid.NewGuid(),
                    row.CategoryAr,
                    row.CategoryEn,
                    nextCategoryOrder);
                categoriesByKey[Key(category.NameAr, category.NameEn)] = category;
                categoriesByKey.TryAdd(Key(category.NameAr, string.Empty), category);
                categoriesByKey.TryAdd(Key(string.Empty, category.NameEn), category);
                newCategories.Add(category);
                categoriesCreated++;
            }

            var alreadyExists = category.MenuItems.Any(item =>
                    string.Equals(item.NameAr, row.NameAr, StringComparison.OrdinalIgnoreCase)
                    || string.Equals(item.NameEn, row.NameEn, StringComparison.OrdinalIgnoreCase))
                || newItems.Any(item =>
                    item.CategoryId == category.Id
                    && (string.Equals(item.NameAr, row.NameAr, StringComparison.OrdinalIgnoreCase)
                        || string.Equals(item.NameEn, row.NameEn, StringComparison.OrdinalIgnoreCase)));

            if (alreadyExists)
            {
                errors.Add(new MenuImportRowErrorDto(
                    row.RowNumber,
                    $"الصنف «{row.NameAr}» موجود مسبقاً في قسم «{row.CategoryAr}». احذف الصف أو غيّر الاسم ثم أعد الاستيراد."));
                continue;
            }

            newItems.Add(new MenuItem(
                Guid.NewGuid(),
                category.Id,
                row.NameAr,
                row.NameEn,
                row.DescriptionAr ?? row.NameAr,
                row.DescriptionEn ?? row.NameEn,
                row.Price,
                DefaultImageReference,
                row.PreparationMinutes,
                row.DisplayOrder));
        }

        if (errors.Count > 0)
        {
            return new MenuImportResultDto(0, 0, errors);
        }

        dbContext.Categories.AddRange(newCategories);
        dbContext.MenuItems.AddRange(newItems);
        await dbContext.SaveChangesAsync(cancellationToken);

        return new MenuImportResultDto(categoriesCreated, newItems.Count, []);
    }

    private static Category? FindCategory(
        Dictionary<string, Category> categoriesByKey,
        string categoryAr,
        string categoryEn)
    {
        if (categoriesByKey.TryGetValue(Key(categoryAr, categoryEn), out var exact))
        {
            return exact;
        }

        if (categoriesByKey.TryGetValue(Key(categoryAr, string.Empty), out var byArabic))
        {
            return byArabic;
        }

        if (categoriesByKey.TryGetValue(Key(string.Empty, categoryEn), out var byEnglish))
        {
            return byEnglish;
        }

        return null;
    }

    private static string Key(string ar, string en) => $"{ar.Trim()}|{en.Trim()}";
}
