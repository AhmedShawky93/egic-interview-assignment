using EgicAssignment.Core.NationalId;

namespace EgicAssignment.Tests;

public class EgyptianNationalIdParserTests
{
    private static readonly DateOnly FixedToday = new(2026, 11, 26);

    [Fact]
    public void Parse_Valid20thCenturyMaleCairoId_DecodesAllFields()
    {
        var result = EgyptianNationalIdParser.Parse(
            "29708240101936",
            "كريم طارق عبد العزيز منصور",
            todayOverride: FixedToday);

        Assert.True(result.IsValid);
        Assert.Equal("29708240101936", result.NormalizedNationalId);
        Assert.Equal("كريم طارق عبد العزيز منصور", result.ExtractedName);
        Assert.Equal("1997-08-24", result.BirthDate);
        Assert.Equal(29, result.Age);
        Assert.Equal("Cairo", result.GovernorateEnglish);
        Assert.Equal("القاهرة", result.GovernorateArabic);
        Assert.Equal("Male", result.GenderEnglish);
        Assert.Equal("ذكر", result.GenderArabic);
        Assert.Equal(20, result.BirthCentury);
    }

    [Fact]
    public void Parse_Valid21stCenturyFemaleAlexandriaEasternArabicDigits_DecodesCorrectly()
    {
        var result = EgyptianNationalIdParser.Parse(
            "٣٠٤٠٣١٢٠٢٠١٢٤١",
            "سلمى محمود حسن",
            todayOverride: FixedToday);

        Assert.True(result.IsValid);
        Assert.Equal("30403120201241", result.NormalizedNationalId);
        Assert.Equal("2004-03-12", result.BirthDate);
        Assert.Equal(22, result.Age);
        Assert.Equal("Alexandria", result.GovernorateEnglish);
        Assert.Equal("Female", result.GenderEnglish);
        Assert.Equal("أنثى", result.GenderArabic);
        Assert.Equal(21, result.BirthCentury);
    }

    [Fact]
    public void Parse_BornAbroadCode88_DecodesCorrectly()
    {
        var result = EgyptianNationalIdParser.Parse("29501018800112", todayOverride: FixedToday);

        Assert.True(result.IsValid);
        Assert.Equal("Born Abroad", result.GovernorateEnglish);
    }

    [Theory]
    [InlineData("")]
    [InlineData("12345")]
    [InlineData("19708240101936")]
    [InlineData("29702300101936")]
    [InlineData("32901010101936")]
    [InlineData("29708249901936")]
    public void Parse_InvalidInputs_ReturnsIsValidFalseWithError(string input)
    {
        var result = EgyptianNationalIdParser.Parse(input, todayOverride: FixedToday);

        Assert.False(result.IsValid);
        Assert.False(string.IsNullOrWhiteSpace(result.ErrorMessage));
    }

    [Fact]
    public void ExtractFromOcrText_ExtractsArabicNameAndEasternDigits()
    {
        var ocrText = """
            جمهورية مصر العربية
            بطاقة تحقيق الشخصية
            الاسم
            كريم طارق
            عبد العزيز منصور
            الرقم القومي
            ٢٩٧٠٨٢٤٠١٠١٩٣٦
            """;

        var result = EgyptianNationalIdParser.ExtractFromOcrText(ocrText, todayOverride: FixedToday);

        Assert.True(result.IsValid);
        Assert.Equal("29708240101936", result.NormalizedNationalId);
        Assert.Equal("كريم طارق عبد العزيز منصور", result.ExtractedName);
        Assert.Equal("Cairo", result.GovernorateEnglish);
    }

    [Fact]
    public void ExtractFromOcrText_SingleWordFirstNameAndAddressBelow_StopsBeforeAddress()
    {
        var ocrText = """
            جمهورية مصر العربية
            بطاقة تحقيق الشخصية
            شوقى
            عبدالرحمن ربيع حسن
            كفر محمد جاويش
            ٢٩٧٠٨٢٤٠١٠١٩٣٦
            """;

        var result = EgyptianNationalIdParser.ExtractFromOcrText(ocrText, todayOverride: FixedToday);

        Assert.True(result.IsValid);
        Assert.Equal("شوقى عبدالرحمن ربيع حسن", result.ExtractedName);
        Assert.Equal("29708240101936", result.NormalizedNationalId);
    }
}
