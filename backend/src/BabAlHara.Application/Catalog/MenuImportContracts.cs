namespace BabAlHara.Application.Catalog;

/// <summary>
/// One validation problem found while importing a menu file. RowNumber is the
/// 1-based row in the source file (the header is row 1); row 0 means the
/// problem is with the file as a whole. Message is written in Arabic because
/// it is shown directly to restaurant staff.
/// </summary>
public sealed record MenuImportRowErrorDto(
    int RowNumber,
    string Message);

public sealed record MenuImportResultDto(
    int CategoriesCreated,
    int ItemsImported,
    IReadOnlyList<MenuImportRowErrorDto> Errors);

public sealed record ParsedMenuImportRow(
    int RowNumber,
    string CategoryAr,
    string CategoryEn,
    string NameAr,
    string NameEn,
    string? DescriptionAr,
    string? DescriptionEn,
    decimal Price,
    int PreparationMinutes,
    int DisplayOrder);

public sealed record MenuImportParseResult(
    IReadOnlyList<ParsedMenuImportRow> Rows,
    IReadOnlyList<MenuImportRowErrorDto> Errors)
{
    public bool IsValid => Errors.Count == 0;
}

/// <summary>
/// Parses a menu spreadsheet (CSV or XLSX) into validated rows. Parsing never
/// touches the database: every row is validated first and the import service
/// persists only when the whole file is valid (all-or-nothing).
/// </summary>
public interface IMenuFileParser
{
    MenuImportParseResult Parse(Stream stream, string fileName);
}

public interface IMenuImportService
{
    /// <summary>
    /// Imports a menu file atomically. When the returned result contains any
    /// errors, nothing was persisted.
    /// </summary>
    Task<MenuImportResultDto> ImportAsync(
        Stream fileStream,
        string fileName,
        CancellationToken cancellationToken);
}
