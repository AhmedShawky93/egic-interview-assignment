using EgicAssignment.Core.Entities;
using Microsoft.EntityFrameworkCore;

namespace EgicAssignment.Infrastructure.Data;

public static class DbInitializer
{
    public static async Task InitializeAsync(AppDbContext context, CancellationToken cancellationToken = default)
    {
        await context.Database.MigrateAsync(cancellationToken);

        if (!await context.Cars.AnyAsync(cancellationToken))
        {
            context.Cars.Add(new Car
            {
                Name = "شيفورلية دبابة",
                PlateLetters = "ن ق ل",
                PlateNumbers = "4825",
                Products = new List<Product>
                {
                    new()
                    {
                        Name = "كشافات زينون",
                        Quantity = 2,
                        UnitPrice = 2500.00m
                    }
                }
            });
        }

        if (!await context.CatalogItems.AnyAsync(cancellationToken))
        {
            context.CatalogItems.Add(new CatalogItem
            {
                NameAr = "كشافات زينون",
                NameEn = "Xenon Headlights",
                DefaultQuantity = 1,
                UnitPrice = 2500.00m
            });
        }

        if (!await context.TraderLocations.AnyAsync(cancellationToken))
        {
            var locations = new List<TraderLocation>
            {
                new() { SalCode = 5405, ShopName = "ايهاب سعيد حليم ابن الملك", Latitude = 28.650260774768963, Longitude = 30.839549474836588 },
                new() { SalCode = 5406, ShopName = "ناصر ابو خطوه", Latitude = 30.14791578, Longitude = 31.35334059 },
                new() { SalCode = 4945, ShopName = "سعد حنا - رشدي", Latitude = 31.230295016446036, Longitude = 29.949648262533547 },
                new() { SalCode = 4947, ShopName = "ابو عاطف", Latitude = 31.1811866, Longitude = 29.9364705 },
                new() { SalCode = 4174, ShopName = "الهدى حلمي الشبكه", Latitude = 30.697888333333335, Longitude = 31.099623333333337 },
                new() { SalCode = 4177, ShopName = "طارق قاسم", Latitude = 30.677680000000002, Longitude = 31.151405 },
                new() { SalCode = 6595, ShopName = "ابراهيم السخاوى", Latitude = 31.121085648288307, Longitude = 30.94951478052258 },
                new() { SalCode = 6597, ShopName = "محمد قابيل", Latitude = 31.198139891206576, Longitude = 31.085363522758392 },
                new() { SalCode = 6599, ShopName = "محمود الشاعر", Latitude = 31.262860076, Longitude = 30.872074309 },
                new() { SalCode = 6604, ShopName = "العريض", Latitude = 30.7429365, Longitude = 31.7409214 },
                new() { SalCode = 6605, ShopName = "راغب عواد", Latitude = 29.977098079572976, Longitude = 32.54164677027921 },
                new() { SalCode = 6608, ShopName = "ابراهيم عبد الحميد", Latitude = 30.8826846, Longitude = 31.3187319 },
                new() { SalCode = 4220, ShopName = "وجيه الزلفي", Latitude = 30.9776412690001, Longitude = 30.955555421 },
                new() { SalCode = 4221, ShopName = "محمد رشوان", Latitude = 30.9711101, Longitude = 30.9588797 }
            };

            context.TraderLocations.AddRange(locations);
        }

        if (!await context.SavedReports.AnyAsync(cancellationToken))
        {
            const string sampleCarsReport = """
                {
                  "name": "Car totals by product",
                  "dataSource": "cars_db",
                  "query": "SELECT c.Name AS car, p.Name AS product, p.Quantity AS quantity, p.UnitPrice AS unitPrice, (p.Quantity * p.UnitPrice) AS subtotal FROM Cars c JOIN Products p ON p.CarId = c.Id WHERE c.Id IN (:cars) AND p.Quantity >= :minQty",
                  "parameters": [
                    {
                      "name": "cars",
                      "label": "Cars",
                      "type": "multiselect",
                      "optionsQuery": "SELECT Id, Name FROM Cars",
                      "default": "all",
                      "required": false
                    },
                    {
                      "name": "minQty",
                      "label": "Minimum quantity",
                      "type": "number",
                      "default": 1,
                      "required": false
                    }
                  ],
                  "columns": [
                    { "key": "car", "label": "Car", "type": "text" },
                    { "key": "product", "label": "Product", "type": "text" },
                    { "key": "quantity", "label": "Quantity", "type": "number" },
                    { "key": "unitPrice", "label": "Unit Price", "type": "currency" },
                    { "key": "subtotal", "label": "Subtotal", "type": "currency" }
                  ],
                  "filters": [],
                  "sort": [
                    { "column": "subtotal", "direction": "desc" }
                  ],
                  "totals": [
                    { "column": "subtotal", "function": "sum", "groupBy": "car" }
                  ],
                  "output": { "format": "pdf", "aiSummary": true },
                  "schedule": {
                    "recipients": ["manager@example.com"],
                    "subject": "Weekly car totals",
                    "runAt": "2026-12-07T09:00",
                    "timeZone": "Africa/Cairo",
                    "repeat": "weekly"
                  }
                }
                """;

            const string sampleOrdersReport = """
                {
                  "name": "Customer orders revenue summary",
                  "dataSource": "orders_demo",
                  "query": "SELECT c.name AS customer, c.city AS city, c.segment AS segment, o.order_date AS orderDate, o.category AS category, o.items_count AS itemsCount, (o.items_count * o.unit_price) AS orderTotal, o.status AS status FROM orders o JOIN customers c ON o.customer_id = c.id WHERE o.items_count >= :minItems",
                  "parameters": [
                    {
                      "name": "minItems",
                      "label": "Minimum items",
                      "type": "number",
                      "default": 5,
                      "required": false
                    }
                  ],
                  "columns": [
                    { "key": "customer", "label": "Customer", "type": "text" },
                    { "key": "city", "label": "City", "type": "text" },
                    { "key": "segment", "label": "Segment", "type": "text" },
                    { "key": "orderDate", "label": "Order Date", "type": "date" },
                    { "key": "category", "label": "Category", "type": "text" },
                    { "key": "itemsCount", "label": "Items", "type": "number" },
                    { "key": "orderTotal", "label": "Order Total", "type": "currency" },
                    { "key": "status", "label": "Status", "type": "text" }
                  ],
                  "filters": [],
                  "sort": [
                    { "column": "orderDate", "direction": "desc" }
                  ],
                  "totals": [
                    { "column": "orderTotal", "function": "sum", "groupBy": "customer" },
                    { "column": "orderTotal", "function": "avg" }
                  ],
                  "output": { "format": "excel", "aiSummary": true }
                }
                """;

            context.SavedReports.AddRange(
                new SavedReport
                {
                    Name = "Car totals by product",
                    DataSource = "cars_db",
                    DefinitionJson = sampleCarsReport,
                    CreatedAtUtc = DateTime.UtcNow,
                    UpdatedAtUtc = DateTime.UtcNow
                },
                new SavedReport
                {
                    Name = "Customer orders revenue summary",
                    DataSource = "orders_demo",
                    DefinitionJson = sampleOrdersReport,
                    CreatedAtUtc = DateTime.UtcNow,
                    UpdatedAtUtc = DateTime.UtcNow
                });
        }

        await context.SaveChangesAsync(cancellationToken);
    }
}
