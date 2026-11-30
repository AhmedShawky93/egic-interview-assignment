-- Seed Data File for EGIC Web Developer Assessment
-- Note: The .NET API also applies EF Core migrations and seeds these records automatically on startup via DbInitializer.cs.

IF NOT EXISTS (SELECT 1 FROM Cars)
BEGIN
    INSERT INTO Cars (Name, PlateLetters, PlateNumbers, CreatedAtUtc)
    VALUES (N'شيفورلية دبابة', N'ن ق ل', '4825', GETUTCDATE());

    DECLARE @CarId INT = SCOPE_IDENTITY();

    INSERT INTO Products (CarId, Name, Quantity, UnitPrice)
    VALUES (@CarId, N'كشافات زينون', 2, 2500.00);
END;

IF NOT EXISTS (SELECT 1 FROM CatalogItems)
BEGIN
    INSERT INTO CatalogItems (NameAr, NameEn, DefaultQuantity, UnitPrice, CreatedAtUtc)
    VALUES (N'كشافات زينون', N'Xenon Headlights', 1, 2500.00, GETUTCDATE());
END;

IF NOT EXISTS (SELECT 1 FROM TraderLocations)
BEGIN
    INSERT INTO TraderLocations (SalCode, ShopName, Latitude, Longitude) VALUES
    (5405, N'ايهاب سعيد حليم ابن الملك', 28.650260774768963, 30.839549474836588),
    (5406, N'ناصر ابو خطوه', 30.14791578, 31.35334059),
    (4945, N'سعد حنا - رشدي', 31.230295016446036, 29.949648262533547),
    (4947, N'ابو عاطف', 31.1811866, 29.9364705),
    (4174, N'الهدى حلمي الشبكه', 30.697888333333335, 31.099623333333337),
    (4177, N'طارق قاسم', 30.677680000000002, 31.151405),
    (6595, N'ابراهيم السخاوى', 31.121085648288307, 30.94951478052258),
    (6597, N'محمد قابيل', 31.198139891206576, 31.085363522758392),
    (6599, N'محمود الشاعر', 31.262860076, 30.872074309),
    (6604, N'العريض', 30.7429365, 31.7409214),
    (6605, N'راغب عواد', 29.977098079572976, 32.54164677027921),
    (6608, N'ابراهيم عبد الحميد', 30.8826846, 31.3187319),
    (4220, N'وجيه الزلفي', 30.9776412690001, 30.955555421),
    (4221, N'محمد رشوان', 30.9711101, 30.9588797);
END;
