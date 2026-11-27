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
                Products = new List<Product>()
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

        await context.SaveChangesAsync(cancellationToken);
    }
}
