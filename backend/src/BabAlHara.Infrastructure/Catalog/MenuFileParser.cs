using System.Globalization;
using System.IO.Compression;
using System.Text;
using System.Xml.Linq;
using BabAlHara.Application.Catalog;

namespace BabAlHara.Infrastructure.Catalog;

/// <summary>
/// CSV/XLSX menu file parser using only the base class library (no new
/// packages): CSV is read as text; XLSX is read through ZipArchive + XML.
/// All validation messages are Arabic because they are displayed to
/// restaurant staff exactly as returned.
/// </summary>
public sealed class MenuFileParser : IMenuFileParser
{
    public const int DefaultPreparationMinutes = 10;
    private const int MaxRows = 2000;

    private static readonly Dictionary<string, string> HeaderAliases = BuildHeaderAliases();

    public MenuImportParseResult Parse(Stream stream, string fileName)
    {
        ArgumentNullException.ThrowIfNull(stream);

        var extension = Path.GetExtension(fileName ?? string.Empty).ToLowerInvariant();
        List<RawRow> rawRows;
        try
        {
            rawRows = extension switch
            {
                ".csv" => ReadCsv(stream),
                ".xlsx" => ReadXlsx(stream),
                _ => null!,
            };
        }
        catch (Exception ex) when (ex is InvalidDataException or InvalidOperationException or System.Xml.XmlException)
        {
            return FileError("تعذر قراءة الملف. تأكد أنه ملف CSV أو Excel (xlsx) سليم.");
        }

        if (rawRows is null)
        {
            return FileError("صيغة الملف غير مدعومة. استخدم ملف CSV أو Excel بصيغة xlsx.");
        }

        return ValidateAndMap(rawRows);
    }

    // ------------------------------------------------------------------ CSV

    private static List<RawRow> ReadCsv(Stream stream)
    {
        using var reader = new StreamReader(stream, Encoding.UTF8, detectEncodingFromByteOrderMarks: true);
        var text = reader.ReadToEnd();
        var lines = SplitCsvRecords(text);
        var rows = new List<RawRow>();
        for (var i = 0; i < lines.Count; i++)
        {
            if (lines[i].All(cell => string.IsNullOrWhiteSpace(cell)))
            {
                continue;
            }

            rows.Add(new RawRow(i + 1, lines[i]));
        }

        return rows;
    }

    private static List<List<string>> SplitCsvRecords(string text)
    {
        // Delimiter detection from the first non-empty line.
        var firstLine = text.Split('\n').FirstOrDefault(l => !string.IsNullOrWhiteSpace(l)) ?? string.Empty;
        var delimiter = firstLine.Contains(';') && !firstLine.Contains(',') ? ';' : ',';

        var records = new List<List<string>>();
        var record = new List<string>();
        var field = new StringBuilder();
        var inQuotes = false;

        void EndField()
        {
            record.Add(field.ToString());
            field.Clear();
        }

        void EndRecord()
        {
            EndField();
            records.Add(record);
            record = new List<string>();
        }

        for (var i = 0; i < text.Length; i++)
        {
            var c = text[i];
            if (inQuotes)
            {
                if (c == '"')
                {
                    if (i + 1 < text.Length && text[i + 1] == '"')
                    {
                        field.Append('"');
                        i++;
                    }
                    else
                    {
                        inQuotes = false;
                    }
                }
                else
                {
                    field.Append(c);
                }
            }
            else if (c == '"')
            {
                inQuotes = true;
            }
            else if (c == delimiter)
            {
                EndField();
            }
            else if (c == '\r')
            {
                // handled by \n
            }
            else if (c == '\n')
            {
                EndRecord();
            }
            else
            {
                field.Append(c);
            }
        }

        if (field.Length > 0 || record.Count > 0)
        {
            EndRecord();
        }

        return records;
    }

    // ----------------------------------------------------------------- XLSX

    private static List<RawRow> ReadXlsx(Stream stream)
    {
        using var archive = new ZipArchive(stream, ZipArchiveMode.Read);

        var sharedStrings = new List<string>();
        var sharedEntry = archive.GetEntry("xl/sharedStrings.xml");
        if (sharedEntry is not null)
        {
            using var sharedStream = sharedEntry.Open();
            var sharedDoc = XDocument.Load(sharedStream);
            foreach (var si in sharedDoc.Descendants().Where(e => e.Name.LocalName == "si"))
            {
                sharedStrings.Add(string.Concat(si.Descendants().Where(e => e.Name.LocalName == "t").Select(e => e.Value)));
            }
        }

        var sheetEntry = archive.GetEntry("xl/worksheets/sheet1.xml")
            ?? archive.Entries.FirstOrDefault(e =>
                e.FullName.StartsWith("xl/worksheets/", StringComparison.Ordinal)
                && e.FullName.EndsWith(".xml", StringComparison.Ordinal)
                && !e.FullName.Contains("_rels", StringComparison.Ordinal));

        if (sheetEntry is null)
        {
            throw new InvalidDataException("No worksheet found in the workbook.");
        }

        using var sheetStream = sheetEntry.Open();
        var sheetDoc = XDocument.Load(sheetStream);

        var rows = new List<RawRow>();
        foreach (var rowElement in sheetDoc.Descendants().Where(e => e.Name.LocalName == "row"))
        {
            var rowNumber = int.TryParse(
                rowElement.Attribute("r")?.Value,
                NumberStyles.Integer,
                CultureInfo.InvariantCulture,
                out var parsedRow)
                ? parsedRow
                : rows.Count + 1;

            var cells = new Dictionary<int, string>();
            var maxColumn = -1;
            foreach (var cell in rowElement.Elements().Where(e => e.Name.LocalName == "c"))
            {
                var column = ColumnIndex(cell.Attribute("r")?.Value);
                if (column < 0)
                {
                    column = maxColumn + 1;
                }

                maxColumn = Math.Max(maxColumn, column);
                cells[column] = CellValue(cell, sharedStrings);
            }

            if (cells.Count == 0)
            {
                continue;
            }

            var values = new List<string>();
            for (var i = 0; i <= maxColumn; i++)
            {
                values.Add(cells.TryGetValue(i, out var v) ? v : string.Empty);
            }

            rows.Add(new RawRow(rowNumber, values));
        }

        return rows;
    }

    private static string CellValue(XElement cell, List<string> sharedStrings)
    {
        var type = cell.Attribute("t")?.Value;
        if (type == "inlineStr")
        {
            return string.Concat(cell.Descendants().Where(e => e.Name.LocalName == "t").Select(e => e.Value));
        }

        var raw = cell.Elements().FirstOrDefault(e => e.Name.LocalName == "v")?.Value ?? string.Empty;
        if (type == "s" && int.TryParse(raw, NumberStyles.Integer, CultureInfo.InvariantCulture, out var index)
            && index >= 0 && index < sharedStrings.Count)
        {
            return sharedStrings[index];
        }

        return raw;
    }

    private static int ColumnIndex(string? cellReference)
    {
        if (string.IsNullOrEmpty(cellReference))
        {
            return -1;
        }

        var index = 0;
        foreach (var c in cellReference)
        {
            if (!char.IsLetter(c))
            {
                break;
            }

            index = (index * 26) + (char.ToUpperInvariant(c) - 'A' + 1);
        }

        return index - 1;
    }

    // ------------------------------------------------------------ validation

    private static MenuImportParseResult ValidateAndMap(List<RawRow> rawRows)
    {
        var errors = new List<MenuImportRowErrorDto>();

        if (rawRows.Count == 0)
        {
            return FileError("الملف فارغ. أضف صف العناوين ثم صفوف الأصناف.");
        }

        var header = rawRows[0];
        var columns = new Dictionary<string, int>();
        for (var i = 0; i < header.Cells.Count; i++)
        {
            var key = NormalizeHeader(header.Cells[i]);
            if (key.Length > 0 && HeaderAliases.TryGetValue(key, out var field) && !columns.ContainsKey(field))
            {
                columns[field] = i;
            }
        }

        var missing = new List<string>();
        if (!columns.ContainsKey("nameAr") && !columns.ContainsKey("nameEn"))
        {
            missing.Add("اسم الصنف");
        }

        if (!columns.ContainsKey("categoryAr") && !columns.ContainsKey("categoryEn"))
        {
            missing.Add("القسم");
        }

        if (!columns.ContainsKey("price"))
        {
            missing.Add("السعر");
        }

        if (missing.Count > 0)
        {
            return FileError($"الملف يفتقد أعمدة مطلوبة: {string.Join("، ", missing)}. راجع نموذج الاستيراد الجاهز في صفحة إدارة القائمة.");
        }

        var dataRows = rawRows.Skip(1).ToList();
        if (dataRows.Count == 0)
        {
            return FileError("الملف يحتوي على العناوين فقط ولا توجد أصناف للاستيراد.");
        }

        if (dataRows.Count > MaxRows)
        {
            return FileError($"عدد الصفوف يتجاوز الحد الأقصى ({MaxRows} صف). قسّم الملف وحاول مرة أخرى.");
        }

        string Cell(RawRow row, string field) =>
            columns.TryGetValue(field, out var idx) && idx < row.Cells.Count
                ? row.Cells[idx].Trim()
                : string.Empty;

        var parsed = new List<ParsedMenuImportRow>();
        var seenKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var sequentialOrder = 0;

        foreach (var row in dataRows)
        {
            var rowErrors = new List<string>();

            var categoryAr = Cell(row, "categoryAr");
            var categoryEn = Cell(row, "categoryEn");
            if (categoryAr.Length == 0 && categoryEn.Length == 0)
            {
                rowErrors.Add("القسم مطلوب: اكتب اسم القسم بالعربية أو الإنجليزية.");
            }

            if (categoryAr.Length > 120 || categoryEn.Length > 120)
            {
                rowErrors.Add("اسم القسم لا يمكن أن يتجاوز ١٢٠ حرفاً.");
            }

            var nameAr = Cell(row, "nameAr");
            var nameEn = Cell(row, "nameEn");
            if (nameAr.Length == 0)
            {
                rowErrors.Add("اسم الصنف بالعربية مطلوب.");
            }

            if (nameEn.Length == 0)
            {
                rowErrors.Add("اسم الصنف بالإنجليزية مطلوب.");
            }

            if (nameAr.Length > 160 || nameEn.Length > 160)
            {
                rowErrors.Add("اسم الصنف لا يمكن أن يتجاوز ١٦٠ حرفاً.");
            }

            var descriptionAr = Cell(row, "descriptionAr");
            var descriptionEn = Cell(row, "descriptionEn");
            if (descriptionAr.Length > 600 || descriptionEn.Length > 600)
            {
                rowErrors.Add("وصف الصنف لا يمكن أن يتجاوز ٦٠٠ حرف.");
            }

            var priceText = Cell(row, "price");
            decimal price = 0;
            if (priceText.Length == 0
                || !decimal.TryParse(priceText, NumberStyles.Number, CultureInfo.InvariantCulture, out price)
                && !decimal.TryParse(priceText, NumberStyles.Number, CultureInfo.GetCultureInfo("ar-EG"), out price))
            {
                rowErrors.Add("السعر مطلوب ويجب أن يكون رقماً صحيحاً.");
            }
            else if (price < 0)
            {
                rowErrors.Add("السعر لا يمكن أن يكون قيمة سالبة.");
            }

            var prepText = Cell(row, "preparationMinutes");
            var prep = DefaultPreparationMinutes;
            if (prepText.Length > 0)
            {
                if (!int.TryParse(prepText, NumberStyles.Integer, CultureInfo.InvariantCulture, out prep) || prep is < 1 or > 240)
                {
                    rowErrors.Add("وقت التحضير يجب أن يكون رقماً بين ١ و٢٤٠ دقيقة.");
                }
            }

            var orderText = Cell(row, "displayOrder");
            sequentialOrder += 10;
            var displayOrder = sequentialOrder;
            if (orderText.Length > 0)
            {
                if (!int.TryParse(orderText, NumberStyles.Integer, CultureInfo.InvariantCulture, out displayOrder) || displayOrder < 0)
                {
                    rowErrors.Add("ترتيب العرض يجب أن يكون رقماً صفراً أو أكبر.");
                }
            }

            var duplicateKey = $"{categoryAr}|{categoryEn}|{nameAr}|{nameEn}";
            if (nameAr.Length > 0 && nameEn.Length > 0 && !seenKeys.Add(duplicateKey))
            {
                rowErrors.Add("هذا الصنف مكرر داخل نفس القسم في الملف نفسه.");
            }

            if (rowErrors.Count > 0)
            {
                errors.AddRange(rowErrors.Select(m => new MenuImportRowErrorDto(row.RowNumber, m)));
                continue;
            }

            parsed.Add(new ParsedMenuImportRow(
                row.RowNumber,
                categoryAr.Length > 0 ? categoryAr : categoryEn,
                categoryEn.Length > 0 ? categoryEn : categoryAr,
                nameAr,
                nameEn,
                descriptionAr.Length > 0 ? descriptionAr : null,
                descriptionEn.Length > 0 ? descriptionEn : null,
                price,
                prep,
                displayOrder));
        }

        return new MenuImportParseResult(parsed, errors);
    }

    private static MenuImportParseResult FileError(string message) =>
        new([], [new MenuImportRowErrorDto(0, message)]);

    private static string NormalizeHeader(string header)
    {
        if (string.IsNullOrWhiteSpace(header))
        {
            return string.Empty;
        }

        var builder = new StringBuilder();
        foreach (var c in header.Trim())
        {
            if (char.IsLetterOrDigit(c))
            {
                builder.Append(char.ToLowerInvariant(c));
            }
        }

        return builder.ToString();
    }

    private static Dictionary<string, string> BuildHeaderAliases()
    {
        var aliases = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

        void Map(string field, params string[] names)
        {
            foreach (var name in names)
            {
                aliases[NormalizeHeader(name)] = field;
            }
        }

        Map("categoryAr", "CategoryAr", "Category Ar", "القسم", "اسم القسم", "القسم بالعربية", "القسم بالعربي");
        Map("categoryEn", "CategoryEn", "Category En", "Category", "القسم بالإنجليزية", "القسم بالانجليزية", "القسم بالانجليزي");
        Map("nameAr", "NameAr", "Name Ar", "ItemNameAr", "الاسم", "اسم الصنف", "الصنف", "الاسم بالعربية", "الاسم بالعربي");
        Map("nameEn", "NameEn", "Name En", "ItemNameEn", "Name", "Item Name", "الاسم بالإنجليزية", "الاسم بالانجليزية", "الاسم بالانجليزي");
        Map("descriptionAr", "DescriptionAr", "Description Ar", "الوصف", "وصف الصنف", "الوصف بالعربية");
        Map("descriptionEn", "DescriptionEn", "Description En", "Description", "الوصف بالإنجليزية", "الوصف بالانجليزية");
        Map("price", "Price", "السعر", "سعر الصنف");
        Map("preparationMinutes", "PreparationMinutes", "PrepMinutes", "Preparation Time", "وقت التحضير", "مدة التحضير", "زمن التحضير");
        Map("displayOrder", "DisplayOrder", "Display Order", "Order", "الترتيب", "ترتيب العرض");

        return aliases;
    }

    private sealed record RawRow(int RowNumber, List<string> Cells);
}
