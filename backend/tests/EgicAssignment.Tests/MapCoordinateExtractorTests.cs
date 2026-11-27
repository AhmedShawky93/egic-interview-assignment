using EgicAssignment.Core.Locations;

namespace EgicAssignment.Tests;

public class MapCoordinateExtractorTests
{
    [Fact]
    public void TryExtractCoordinates_GoogleMapsPlaceUrl_Prefers3d4dPinOverViewport()
    {
        var url = "https://www.google.com/maps/place/Cairo/@30.040000,31.230000,15z/data=!4m5!3m4!1s0x0:0x0!8m2!3d30.044420!4d31.235712";

        var ok = MapCoordinateExtractor.TryExtractCoordinates(url, out var lat, out var lng);

        Assert.True(ok);
        Assert.Equal(30.044420, lat, 5);
        Assert.Equal(31.235712, lng, 5);
    }

    [Fact]
    public void TryExtractCoordinates_QueryAndPlainAndDms_ExtractsAccurately()
    {
        Assert.True(MapCoordinateExtractor.TryExtractCoordinates("https://maps.google.com/?q=31.200092,29.918739", out var lat1, out var lng1));
        Assert.Equal(31.200092, lat1, 5);
        Assert.Equal(29.918739, lng1, 5);

        Assert.True(MapCoordinateExtractor.TryExtractCoordinates("30.147915, 31.353340", out var lat2, out var lng2));
        Assert.Equal(30.147915, lat2, 5);
        Assert.Equal(31.353340, lng2, 5);

        Assert.True(MapCoordinateExtractor.TryExtractCoordinates("30°02'39.9\"N 31°14'08.6\"E", out var lat3, out var lng3));
        Assert.InRange(lat3, 30.04, 30.05);
        Assert.InRange(lng3, 31.23, 31.24);
    }
}
