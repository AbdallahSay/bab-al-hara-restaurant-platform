using System.IO.Compression;
using System.Text;
using BabAlHara.Infrastructure.Catalog;

namespace BabAlHara.Api.IntegrationTests;

/// <summary>
/// Pure parser tests: no database or web host required.
/// </summary>
public sealed class MenuFileParserTests
{
    private readonly MenuFileParser parser = new();

    [Fact]
    public void CsvWithEnglishHeadersParsesRows()
    {
        var csv = "CategoryAr,CategoryEn,NameAr,NameEn,DescriptionAr,DescriptionEn,Price,PreparationMinutes,DisplayOrder\n"
            + "المشويات,Grills,كباب,Kebab,كباب حلبي,Kebab halabi,120,20,10\n"
            + "المشويات,Grills,شيش طاووق,Shish Tawook,دجاج متبل,Marinated chicken,95.50,18,20\n";

        var result = Parse(csv, "menu.csv");

        Assert.True(result.IsValid);
        Assert.Equal(2, result.Rows.Count);
        Assert.Equal("كباب", result.Rows[0].NameAr);
        Assert.Equal(120m, result.Rows[0].Price);
        Assert.Equal(95.50m, result.Rows[1].Price);
        Assert.Equal(2, result.Rows[0].RowNumber);
    }

    [Fact]
    public void CsvWithArabicHeadersAndSemicolonsParsesRows()
    {
        var csv = "القسم;اسم الصنف;الاسم بالإنجليزية;السعر\n"
            + "المقبلات;حمص;Hummus;45\n";

        var result = Parse(csv, "menu.csv");

        Assert.True(result.IsValid);
        var row = Assert.Single(result.Rows);
        Assert.Equal("المقبلات", row.CategoryAr);
        Assert.Equal("المقبلات", row.CategoryEn); // single-language category fills both sides
        Assert.Equal("حمص", row.NameAr);
        Assert.Equal(45m, row.Price);
        Assert.Equal(MenuFileParser.DefaultPreparationMinutes, row.PreparationMinutes);
    }

    [Fact]
    public void CsvMissingPriceReportsArabicErrorAndImportsNothing()
    {
        var csv = "CategoryAr,CategoryEn,NameAr,NameEn,Price\n"
            + "المشويات,Grills,كباب,Kebab,\n";

        var result = Parse(csv, "menu.csv");

        Assert.False(result.IsValid);
        var error = Assert.Single(result.Errors);
        Assert.Equal(2, error.RowNumber);
        Assert.Contains("السعر", error.Message);
    }

    [Fact]
    public void CsvMissingRequiredColumnsReportsFileLevelArabicError()
    {
        var csv = "Name,Value\nKebab,10\n";

        var result = Parse(csv, "menu.csv");

        Assert.False(result.IsValid);
        var error = Assert.Single(result.Errors);
        Assert.Equal(0, error.RowNumber);
        Assert.Contains("أعمدة مطلوبة", error.Message);
    }

    [Fact]
    public void CsvDuplicateItemInSameCategoryIsRejected()
    {
        var csv = "CategoryAr,CategoryEn,NameAr,NameEn,Price\n"
            + "المشويات,Grills,كباب,Kebab,120\n"
            + "المشويات,Grills,كباب,Kebab,130\n";

        var result = Parse(csv, "menu.csv");

        Assert.False(result.IsValid);
        Assert.Contains(result.Errors, e => e.RowNumber == 3 && e.Message.Contains("مكرر"));
    }

    [Fact]
    public void UnsupportedExtensionReportsArabicError()
    {
        var result = Parse("anything", "menu.txt");

        Assert.False(result.IsValid);
        Assert.Contains("غير مدعومة", result.Errors[0].Message);
    }

    [Fact]
    public void XlsxWithSharedStringsParsesRows()
    {
        var bytes = BuildXlsx(
            headers: ["CategoryAr", "CategoryEn", "NameAr", "NameEn", "Price"],
            rows:
            [
                ["المشويات", "Grills", "كباب", "Kebab", "120"],
                ["المشويات", "Grills", "ريش", "Lamb Chops", "210.75"],
            ]);

        using var stream = new MemoryStream(bytes);
        var result = parser.Parse(stream, "menu.xlsx");

        Assert.True(result.IsValid);
        Assert.Equal(2, result.Rows.Count);
        Assert.Equal("ريش", result.Rows[1].NameAr);
        Assert.Equal(210.75m, result.Rows[1].Price);
    }

    [Fact]
    public void XlsxInvalidPriceReportsArabicRowError()
    {
        var bytes = BuildXlsx(
            headers: ["CategoryAr", "CategoryEn", "NameAr", "NameEn", "Price"],
            rows: [["المشويات", "Grills", "كباب", "Kebab", "abc"]]);

        using var stream = new MemoryStream(bytes);
        var result = parser.Parse(stream, "menu.xlsx");

        Assert.False(result.IsValid);
        Assert.Contains(result.Errors, e => e.RowNumber == 2 && e.Message.Contains("السعر"));
    }

    private BabAlHara.Application.Catalog.MenuImportParseResult Parse(string content, string fileName)
    {
        using var stream = new MemoryStream(Encoding.UTF8.GetBytes(content));
        return parser.Parse(stream, fileName);
    }

    private static byte[] BuildXlsx(string[] headers, string[][] rows)
    {
        var sharedStrings = new List<string>();
        var sharedIndex = new Dictionary<string, int>();

        int Shared(string value)
        {
            if (!sharedIndex.TryGetValue(value, out var idx))
            {
                idx = sharedStrings.Count;
                sharedStrings.Add(value);
                sharedIndex[value] = idx;
            }

            return idx;
        }

        string CellRef(int row, int col)
        {
            var letters = string.Empty;
            var c = col + 1;
            while (c > 0)
            {
                var rem = (c - 1) % 26;
                letters = (char)('A' + rem) + letters;
                c = (c - 1) / 26;
            }

            return $"{letters}{row}";
        }

        var sheet = new StringBuilder();
        sheet.Append("<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>");
        sheet.Append("<worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\"><sheetData>");

        void AppendRow(int rowNumber, string[] values, bool numericLastCell)
        {
            sheet.Append(System.Globalization.CultureInfo.InvariantCulture, $"<row r=\"{rowNumber}\">");
            for (var i = 0; i < values.Length; i++)
            {
                var isNumeric = numericLastCell && i == values.Length - 1
                    && decimal.TryParse(values[i], System.Globalization.NumberStyles.Number, System.Globalization.CultureInfo.InvariantCulture, out _);
                if (isNumeric)
                {
                    sheet.Append(System.Globalization.CultureInfo.InvariantCulture, $"<c r=\"{CellRef(rowNumber, i)}\"><v>{values[i]}</v></c>");
                }
                else
                {
                    sheet.Append(System.Globalization.CultureInfo.InvariantCulture, $"<c r=\"{CellRef(rowNumber, i)}\" t=\"s\"><v>{Shared(values[i])}</v></c>");
                }
            }

            sheet.Append("</row>");
        }

        AppendRow(1, headers, numericLastCell: false);
        for (var r = 0; r < rows.Length; r++)
        {
            AppendRow(r + 2, rows[r], numericLastCell: true);
        }

        sheet.Append("</sheetData></worksheet>");

        var shared = new StringBuilder();
        shared.Append("<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>");
        shared.Append(System.Globalization.CultureInfo.InvariantCulture, $"<sst xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" count=\"{sharedStrings.Count}\" uniqueCount=\"{sharedStrings.Count}\">");
        foreach (var value in sharedStrings)
        {
            shared.Append(System.Globalization.CultureInfo.InvariantCulture, $"<si><t>{System.Security.SecurityElement.Escape(value)}</t></si>");
        }

        shared.Append("</sst>");

        using var output = new MemoryStream();
        using (var archive = new ZipArchive(output, ZipArchiveMode.Create, leaveOpen: true))
        {
            WriteEntry(archive, "xl/sharedStrings.xml", shared.ToString());
            WriteEntry(archive, "xl/worksheets/sheet1.xml", sheet.ToString());
        }

        return output.ToArray();
    }

    private static void WriteEntry(ZipArchive archive, string name, string content)
    {
        var entry = archive.CreateEntry(name);
        using var writer = new StreamWriter(entry.Open(), Encoding.UTF8);
        writer.Write(content);
    }
}
