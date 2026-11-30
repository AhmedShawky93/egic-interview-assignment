using EgicAssignment.Core.Reporting;

namespace EgicAssignment.Tests;

public class ReportingEngineTests
{
    [Theory]
    [InlineData("INSERT INTO Cars (Name) VALUES ('X')")]
    [InlineData("UPDATE Products SET UnitPrice = 0")]
    [InlineData("DELETE FROM Cars")]
    [InlineData("DROP TABLE Cars")]
    [InlineData("SELECT * FROM Cars; SELECT * FROM Products")]
    [InlineData("SELECT * FROM Cars -- inline comment")]
    [InlineData("SELECT * FROM Cars /* block comment */")]
    [InlineData("SELECT * INTO TempCars FROM Cars")]
    public void SqlSafetyGuard_RejectsUnsafeOrMultiStatementQueries(string unsafeSql)
    {
        var (isSafe, error, _) = SqlSafetyGuard.ValidateReadOnlySelect(
            unsafeSql,
            ["Cars", "Products"]);

        Assert.False(isSafe);
        Assert.False(string.IsNullOrWhiteSpace(error));
    }

    [Fact]
    public void SqlSafetyGuard_RejectsNonWhitelistedTableAndInvalidQualifiedColumn()
    {
        var (tableOk, tableErr, _) = SqlSafetyGuard.ValidateReadOnlySelect(
            "SELECT * FROM SecretUsers",
            ["Cars", "Products"]);

        Assert.False(tableOk);
        Assert.Contains("SecretUsers", tableErr);

        var allowedCols = new Dictionary<string, HashSet<string>>(StringComparer.OrdinalIgnoreCase)
        {
            ["Cars"] = new(StringComparer.OrdinalIgnoreCase) { "Id", "Name" }
        };

        var (colOk, colErr, _) = SqlSafetyGuard.ValidateReadOnlySelect(
            "SELECT c.NonExistent FROM Cars c",
            ["Cars"],
            allowedCols);

        Assert.False(colOk);
        Assert.Contains("NonExistent", colErr);
    }

    [Fact]
    public void SqlSafetyGuard_BindsParametersAndExpandsMultiselectInClauseSafely()
    {
        const string sql = "SELECT c.Name, p.Quantity FROM Cars c JOIN Products p ON p.CarId = c.Id WHERE c.Id IN (:cars) AND p.Quantity >= :minQty";

        var allPrepared = SqlSafetyGuard.BindParameters(sql, new Dictionary<string, object?>
        {
            ["cars"] = "all",
            ["minQty"] = 2
        });

        Assert.Contains("(1 = 1)", allPrepared.ExecutableSql);
        Assert.Single(allPrepared.Parameters);
        Assert.Equal("@__rp_minQty", allPrepared.Parameters[0].Name);
        Assert.Equal(2, allPrepared.Parameters[0].Value);

        var subsetPrepared = SqlSafetyGuard.BindParameters(sql, new Dictionary<string, object?>
        {
            ["cars"] = new List<object?> { 1L, 3L },
            ["minQty"] = 5
        });

        Assert.Contains("c.Id IN (@__rp_cars_0, @__rp_cars_1)", subsetPrepared.ExecutableSql);
        Assert.Equal(3, subsetPrepared.Parameters.Count);
    }

    [Fact]
    public void ParseAndValidateStructure_ToleratesMarkdownCodeFencesAndNamesFailedFields()
    {
        const string fenced = """
            Here is your report definition:
            ```json
            {
              "name": "Car totals",
              "dataSource": "cars_db",
              "query": "SELECT Name AS car, UnitPrice AS price FROM Products",
              "columns": [
                { "key": "car", "label": "Car", "type": "text" },
                { "key": "price", "label": "Price", "type": "currency" }
              ],
              "filters": [
                { "column": "unknownCol", "operator": "contains", "value": "oil" }
              ]
            }
            ```
            """;

        var (def, errors) = ReportDataProcessor.ParseAndValidateStructure(fenced);

        Assert.NotNull(def);
        Assert.Single(errors);
        Assert.Equal("filters[0].column", errors[0].Field);
    }

    [Fact]
    public void ApplyFiltersAndCalculateTotals_FiltersByTextNumberDateAndRecalculatesFilteredTotalsOnly()
    {
        var columns = new List<ReportColumnDefinition>
        {
            new() { Key = "car", Label = "Car", Type = "text" },
            new() { Key = "product", Label = "Product", Type = "text" },
            new() { Key = "subtotal", Label = "Subtotal", Type = "currency" },
            new() { Key = "orderDate", Label = "Date", Type = "date" }
        };

        var rows = new List<Dictionary<string, object?>>
        {
            new() { ["car"] = "Chevy", ["product"] = "Synthetic Oil", ["subtotal"] = 1800m, ["orderDate"] = "2026-10-05" },
            new() { ["car"] = "Chevy", ["product"] = "Oil Filter", ["subtotal"] = 400m, ["orderDate"] = "2026-10-12" },
            new() { ["car"] = "Toyota", ["product"] = "Xenon Bulbs", ["subtotal"] = 2500m, ["orderDate"] = "2026-11-01" },
            new() { ["car"] = "Toyota", ["product"] = "Gear Oil", ["subtotal"] = 900m, ["orderDate"] = "2026-11-15" }
        };

        const string filterJson = """
            [
              { "column": "product", "operator": "contains", "value": "oil" },
              { "column": "subtotal", "operator": "between", "value": [500, 2000] },
              { "column": "orderDate", "operator": "after", "value": "2026-10-01" }
            ]
            """;
        var filters = System.Text.Json.JsonSerializer.Deserialize<List<ReportFilterSpec>>(
            filterJson,
            new System.Text.Json.JsonSerializerOptions { PropertyNameCaseInsensitive = true });

        var filtered = ReportDataProcessor.ApplyFilters(rows, columns, filters);
        Assert.Equal(2, filtered.Count);

        var totals = ReportDataProcessor.CalculateTotals(
            filtered,
            columns,
            [new ReportTotalSpec { Column = "subtotal", Function = "sum", GroupBy = "car" }]);

        Assert.Single(totals);
        Assert.Equal(2700m, totals[0].Value);
        Assert.NotNull(totals[0].Groups);
        Assert.Equal(2, totals[0].Groups!.Count);
        Assert.Equal("Chevy", totals[0].Groups![0].GroupKey);
        Assert.Equal(1800m, totals[0].Groups![0].Value);
    }
}
