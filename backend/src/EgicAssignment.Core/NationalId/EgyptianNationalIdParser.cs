using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace EgicAssignment.Core.NationalId;

public static partial class EgyptianNationalIdParser
{
    public static readonly IReadOnlyDictionary<string, (string English, string Arabic)> GovernorateMap =
        new Dictionary<string, (string English, string Arabic)>
        {
            ["01"] = ("Cairo", "القاهرة"),
            ["02"] = ("Alexandria", "الإسكندرية"),
            ["03"] = ("Port Said", "بورسعيد"),
            ["04"] = ("Suez", "السويس"),
            ["11"] = ("Damietta", "دمياط"),
            ["12"] = ("Dakahlia", "الدقهلية"),
            ["13"] = ("Sharqia", "الشرقية"),
            ["14"] = ("Qalyubia", "القليوبية"),
            ["15"] = ("Kafr El Sheikh", "كفر الشيخ"),
            ["16"] = ("Gharbia", "الغربية"),
            ["17"] = ("Monufia", "المنوفية"),
            ["18"] = ("Beheira", "البحيرة"),
            ["19"] = ("Ismailia", "الإسماعيلية"),
            ["21"] = ("Giza", "الجيزة"),
            ["22"] = ("Beni Suef", "بني سويف"),
            ["23"] = ("Fayoum", "الفيوم"),
            ["24"] = ("Minya", "المنيا"),
            ["25"] = ("Asyut", "أسيوط"),
            ["26"] = ("Sohag", "سوهاج"),
            ["27"] = ("Qena", "قنا"),
            ["28"] = ("Aswan", "أسوان"),
            ["29"] = ("Luxor", "الأقصر"),
            ["31"] = ("Red Sea", "البحر الأحمر"),
            ["32"] = ("New Valley", "الوادي الجديد"),
            ["33"] = ("Matrouh", "مطروح"),
            ["34"] = ("North Sinai", "شمال سيناء"),
            ["35"] = ("South Sinai", "جنوب سيناء"),
            ["88"] = ("Born Abroad", "خارج الجمهورية")
        };

    private static readonly string[] BoilerplateTerms =
    [
        "جمهورية",
        "مصر",
        "العربية",
        "بطاقة",
        "تحقيق",
        "الشخصية",
        "الرقم",
        "القومى",
        "القومي",
        "الاسم",
        "تاريخ",
        "الميلاد",
        "محل",
        "الاقامة",
        "الإقامة",
        "النوع",
        "العنوان",
        "الديانة",
        "شارع",
        "كفر",
        "قرية",
        "مركز",
        "قسم",
        "حي",
        "حى",
        "مدينة",
        "محافظة",
        "عمارة",
        "برج",
        "منطقة",
        "عزبة",
        "نجع",
        "حارة",
        "ميدان",
        "طريق",
        "مساكن",
        "شياخة",
        "مجاورة",
        "مجاوره"
    ];

    public static string NormalizeDigits(string? input)
    {
        if (string.IsNullOrWhiteSpace(input))
        {
            return string.Empty;
        }

        var sb = new StringBuilder(input.Length);
        foreach (var ch in input)
        {
            if (ch is >= '\u0660' and <= '\u0669')
            {
                sb.Append((char)('0' + (ch - '\u0660')));
            }
            else if (ch is >= '\u06F0' and <= '\u06F9')
            {
                sb.Append((char)('0' + (ch - '\u06F0')));
            }
            else
            {
                sb.Append(ch);
            }
        }

        return sb.ToString();
    }

    // Egyptian National ID format (14 digits): C YY MM DD GG SSS G Z
    // [0]    C    : Century code ('2' = 1900-1999, '3' = 2000-2099)
    // [1..6] YYMMDD: Date of birth (year, month, day)
    // [7..8] GG   : Birth governorate code (01 Cairo .. 88 Born Abroad)
    // [9..11] SSS : Daily registration serial within governorate
    // [12]   G    : Gender digit (13th digit: odd = Male, even = Female)
    // [13]   Z    : Civil registry check digit (0-9)
    public static NationalIdResultDto Parse(
        string? rawId,
        string? extractedName = null,
        string extractionSource = "manual",
        DateOnly? todayOverride = null)
    {
        var normalized = NormalizeDigits(rawId);
        var digitsOnly = Regex.Replace(normalized, @"[\s\-]+", string.Empty);

        if (string.IsNullOrEmpty(digitsOnly))
        {
            return InvalidResult(digitsOnly, extractedName, extractionSource,
                "National ID cannot be empty. Provide 14 digits.");
        }

        if (!digitsOnly.All(char.IsAsciiDigit))
        {
            return InvalidResult(digitsOnly, extractedName, extractionSource,
                "National ID must contain digits only (0-9 or ٠-٩).");
        }

        if (digitsOnly.Length != 14)
        {
            return InvalidResult(digitsOnly, extractedName, extractionSource,
                $"National ID must be exactly 14 digits (received {digitsOnly.Length}).");
        }

        var centuryChar = digitsOnly[0];
        var centuryBase = centuryChar switch
        {
            '2' => 1900,
            '3' => 2000,
            _ => 0
        };

        if (centuryBase == 0)
        {
            return InvalidResult(digitsOnly, extractedName, extractionSource,
                $"Invalid century code '{centuryChar}'. Egyptian National IDs start with '2' (1900s) or '3' (2000s).");
        }

        var yy = digitsOnly[1..3];
        var mm = digitsOnly[3..5];
        var dd = digitsOnly[5..7];
        var fullYear = centuryBase + int.Parse(yy, CultureInfo.InvariantCulture);

        if (!DateOnly.TryParseExact(
                $"{fullYear:D4}-{mm}-{dd}",
                "yyyy-MM-dd",
                CultureInfo.InvariantCulture,
                DateTimeStyles.None,
                out var birthDate))
        {
            return InvalidResult(digitsOnly, extractedName, extractionSource,
                $"Invalid birth date encoded in digits ({fullYear:D4}-{mm}-{dd}).");
        }

        var today = todayOverride ?? DateOnly.FromDateTime(DateTime.Today);
        if (birthDate > today)
        {
            return InvalidResult(digitsOnly, extractedName, extractionSource,
                $"Birth date {birthDate:yyyy-MM-dd} cannot be in the future.");
        }

        var age = today.Year - birthDate.Year;
        if (birthDate > today.AddYears(-age))
        {
            age--;
        }

        var govCode = digitsOnly[7..9];
        if (!GovernorateMap.TryGetValue(govCode, out var governorate))
        {
            return InvalidResult(digitsOnly, extractedName, extractionSource,
                $"Unknown Egyptian governorate code '{govCode}' at digits 8-9.");
        }

        var serialDigits = digitsOnly[9..12];
        var genderDigitChar = digitsOnly[12];
        var genderDigit = genderDigitChar - '0';
        var isMale = genderDigit % 2 != 0;
        var checkDigit = digitsOnly[13..14];

        var breakdown = new NationalIdBreakdownDto(
            CenturyCode: centuryChar.ToString(),
            CenturyLabel: centuryBase == 1900 ? "1900-1999" : "2000-2099",
            YearDigits: yy,
            MonthDigits: mm,
            DayDigits: dd,
            GovernorateCode: govCode,
            SerialDigits: serialDigits,
            GenderDigit: genderDigitChar.ToString(),
            CheckDigit: checkDigit);

        return new NationalIdResultDto(
            IsValid: true,
            ErrorMessage: null,
            NormalizedNationalId: digitsOnly,
            ExtractedName: string.IsNullOrWhiteSpace(extractedName) ? null : extractedName.Trim(),
            BirthDate: birthDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            Age: age,
            GovernorateEnglish: governorate.English,
            GovernorateArabic: governorate.Arabic,
            GenderEnglish: isMale ? "Male" : "Female",
            GenderArabic: isMale ? "ذكر" : "أنثى",
            BirthCentury: centuryBase == 1900 ? 20 : 21,
            Breakdown: breakdown,
            ExtractionSource: extractionSource);
    }

    public static NationalIdResultDto ExtractFromOcrText(
        string? rawOcrText,
        string? explicitName = null,
        string extractionSource = "ocr",
        DateOnly? todayOverride = null)
    {
        if (string.IsNullOrWhiteSpace(rawOcrText))
        {
            return InvalidResult(string.Empty, explicitName, extractionSource,
                "No readable text was detected in the uploaded image.");
        }

        var normalizedText = NormalizeDigits(rawOcrText);
        var candidateId = FindBestNationalIdCandidate(normalizedText);
        var candidateName = !string.IsNullOrWhiteSpace(explicitName)
            ? explicitName.Trim()
            : ExtractLikelyArabicName(rawOcrText);

        if (candidateId is null)
        {
            return InvalidResult(string.Empty, candidateName, extractionSource,
                "Could not locate a 14-digit Egyptian National ID in the extracted text. Please upload a clearer image or verify the ID digits manually.");
        }

        return Parse(candidateId, candidateName, extractionSource, todayOverride);
    }

    private static string? FindBestNationalIdCandidate(string normalizedText)
    {
        foreach (Match match in ContiguousIdRegex().Matches(normalizedText))
        {
            var probe = Parse(match.Value);
            if (probe.IsValid)
            {
                return match.Value;
            }
        }

        foreach (Match match in SpacedIdRegex().Matches(normalizedText))
        {
            var compact = Regex.Replace(match.Value, @"[\s\-]+", string.Empty);
            if (compact.Length == 14 && (compact[0] == '2' || compact[0] == '3'))
            {
                var probe = Parse(compact);
                if (probe.IsValid)
                {
                    return compact;
                }
            }
        }

        var fallback = Fallback14DigitsRegex().Match(normalizedText);
        return fallback.Success ? fallback.Value : null;
    }

    private static string? ExtractLikelyArabicName(string rawOcrText)
    {
        var rawLines = rawOcrText
            .Split(['\r', '\n'], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

        var filtered = new List<string>();
        var firstLineWordCount = 0;

        foreach (var rawLine in rawLines)
        {
            if (rawLine.Any(char.IsDigit))
            {
                if (filtered.Count > 0)
                {
                    break;
                }
                continue;
            }

            var line = Regex.Replace(rawLine, @"[^\p{IsArabic}\s]", " ");
            line = Regex.Replace(line, @"\s+", " ").Trim();
            if (line.Length < 2)
            {
                continue;
            }

            var words = line.Split(' ', StringSplitOptions.RemoveEmptyEntries);
            var containsBoilerplate = words.Any(w => BoilerplateTerms.Contains(w));
            if (containsBoilerplate)
            {
                if (filtered.Count > 0)
                {
                    break;
                }
                continue;
            }

            if (filtered.Count == 0)
            {
                if (words.Length is >= 1 and <= 4 && words.All(w => w.Length >= 2))
                {
                    filtered.Add(line);
                    firstLineWordCount = words.Length;
                }
            }
            else if (firstLineWordCount <= 2 && words.Length is >= 2 and <= 4 && words.All(w => w.Length >= 2))
            {
                filtered.Add(line);
                break;
            }
            else
            {
                break;
            }
        }

        if (filtered.Count > 0)
        {
            return string.Join(" ", filtered);
        }

        return null;
    }

    private static NationalIdResultDto InvalidResult(
        string normalizedId,
        string? extractedName,
        string extractionSource,
        string errorMessage) =>
        new(
            IsValid: false,
            ErrorMessage: errorMessage,
            NormalizedNationalId: normalizedId,
            ExtractedName: string.IsNullOrWhiteSpace(extractedName) ? null : extractedName.Trim(),
            BirthDate: null,
            Age: null,
            GovernorateEnglish: null,
            GovernorateArabic: null,
            GenderEnglish: null,
            GenderArabic: null,
            BirthCentury: null,
            Breakdown: null,
            ExtractionSource: extractionSource);

    [GeneratedRegex(@"(?<!\d)[23]\d{13}(?!\d)")]
    private static partial Regex ContiguousIdRegex();

    [GeneratedRegex(@"(?<!\d)[23](?:[\s\-]?\d){13}(?!\d)")]
    private static partial Regex SpacedIdRegex();

    [GeneratedRegex(@"(?<!\d)\d{14}(?!\d)")]
    private static partial Regex Fallback14DigitsRegex();
}
