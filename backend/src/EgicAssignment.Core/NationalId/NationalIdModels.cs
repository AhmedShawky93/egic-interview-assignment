namespace EgicAssignment.Core.NationalId;

public class ParseNationalIdRequestDto
{
    public string? NationalId { get; set; }
    public string? FullName { get; set; }
    public string? RawOcrText { get; set; }
}

public record NationalIdBreakdownDto(
    string CenturyCode,
    string CenturyLabel,
    string YearDigits,
    string MonthDigits,
    string DayDigits,
    string GovernorateCode,
    string SerialDigits,
    string GenderDigit,
    string CheckDigit);

public record NationalIdResultDto(
    bool IsValid,
    string? ErrorMessage,
    string NormalizedNationalId,
    string? ExtractedName,
    string? BirthDate,
    int? Age,
    string? GovernorateEnglish,
    string? GovernorateArabic,
    string? GenderEnglish,
    string? GenderArabic,
    int? BirthCentury,
    NationalIdBreakdownDto? Breakdown,
    string ExtractionSource);
