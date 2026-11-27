using System.Globalization;
using System.Text.RegularExpressions;
using EgicAssignment.Core.NationalId;

namespace EgicAssignment.Core.Locations;

public static partial class MapCoordinateExtractor
{
    private static readonly Regex[] UrlPatterns =
    [
        Pin3d4dRegex(),
        QueryLatLngRegex(),
        OsmMlatMlonRegex(),
        PathPairRegex(),
        AtLatLngRegex(),
        HashMapRegex()
    ];

    public static bool TryExtractCoordinates(string? rawInput, out double latitude, out double longitude)
    {
        latitude = 0;
        longitude = 0;

        if (string.IsNullOrWhiteSpace(rawInput))
        {
            return false;
        }

        var normalized = Uri.UnescapeDataString(EgyptianNationalIdParser.NormalizeDigits(rawInput.Trim()));

        var plainMatch = PlainPairRegex().Match(normalized);
        if (plainMatch.Success &&
            TryParseValidPair(plainMatch.Groups[1].Value, plainMatch.Groups[2].Value, out latitude, out longitude))
        {
            return true;
        }

        var dmsMatches = DmsRegex().Matches(normalized);
        if (dmsMatches.Count >= 2 &&
            TryParseDms(dmsMatches[0], out var dmsLat, out var isLat1) &&
            TryParseDms(dmsMatches[1], out var dmsLng, out var isLat2))
        {
            var finalLat = isLat1 ? dmsLat : (isLat2 ? dmsLng : dmsLat);
            var finalLng = isLat1 ? dmsLng : (isLat2 ? dmsLat : dmsLng);
            if (IsValidRange(finalLat, finalLng))
            {
                latitude = finalLat;
                longitude = finalLng;
                return true;
            }
        }

        var pinMatches = Pin3d4dRegex().Matches(normalized);
        if (pinMatches.Count > 0)
        {
            var lastPin = pinMatches[^1];
            if (TryParseValidPair(lastPin.Groups[1].Value, lastPin.Groups[2].Value, out latitude, out longitude))
            {
                return true;
            }
        }

        foreach (var pattern in UrlPatterns.Skip(1))
        {
            var match = pattern.Match(normalized);
            if (match.Success &&
                TryParseValidPair(match.Groups[1].Value, match.Groups[2].Value, out latitude, out longitude))
            {
                return true;
            }
        }

        return false;
    }

    private static bool TryParseDms(Match match, out double value, out bool isLatitude)
    {
        value = 0;
        isLatitude = true;

        if (!double.TryParse(match.Groups[1].Value, NumberStyles.Float, CultureInfo.InvariantCulture, out var deg) ||
            !double.TryParse(match.Groups[2].Value, NumberStyles.Float, CultureInfo.InvariantCulture, out var min) ||
            !double.TryParse(match.Groups[3].Value, NumberStyles.Float, CultureInfo.InvariantCulture, out var sec))
        {
            return false;
        }

        var hemi = match.Groups[4].Value.ToUpperInvariant();
        value = Math.Round(deg + (min / 60.0) + (sec / 3600.0), 7);
        if (hemi is "S" or "W")
        {
            value = -value;
        }

        isLatitude = hemi is "N" or "S";
        return true;
    }

    private static bool TryParseValidPair(string latRaw, string lngRaw, out double lat, out double lng)
    {
        lat = 0;
        lng = 0;
        if (!double.TryParse(latRaw, NumberStyles.Float, CultureInfo.InvariantCulture, out var parsedLat) ||
            !double.TryParse(lngRaw, NumberStyles.Float, CultureInfo.InvariantCulture, out var parsedLng))
        {
            return false;
        }

        if (!IsValidRange(parsedLat, parsedLng))
        {
            return false;
        }

        lat = parsedLat;
        lng = parsedLng;
        return true;
    }

    private static bool IsValidRange(double lat, double lng) =>
        lat is >= -90 and <= 90 && lng is >= -180 and <= 180;

    [GeneratedRegex(@"^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,،\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$")]
    private static partial Regex PlainPairRegex();

    [GeneratedRegex(@"!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)")]
    private static partial Regex Pin3d4dRegex();

    [GeneratedRegex(@"[?&](?:q|query|ll|center|destination)=(?:loc:)?(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)", RegexOptions.IgnoreCase)]
    private static partial Regex QueryLatLngRegex();

    [GeneratedRegex(@"mlat=(-?\d{1,2}\.\d+).*?mlon=(-?\d{1,3}\.\d+)", RegexOptions.IgnoreCase)]
    private static partial Regex OsmMlatMlonRegex();

    [GeneratedRegex(@"/(?:dir|place|search)/[^?]*?/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)", RegexOptions.IgnoreCase)]
    private static partial Regex PathPairRegex();

    [GeneratedRegex(@"@(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)")]
    private static partial Regex AtLatLngRegex();

    [GeneratedRegex(@"#map=\d+/(-?\d{1,2}\.\d+)/(-?\d{1,3}\.\d+)", RegexOptions.IgnoreCase)]
    private static partial Regex HashMapRegex();

    [GeneratedRegex(@"(\d{1,3})\s*°\s*(\d{1,2})\s*['′]\s*(\d{1,2}(?:\.\d+)?)\s*[""″]?\s*([NSEW])", RegexOptions.IgnoreCase)]
    private static partial Regex DmsRegex();
}
