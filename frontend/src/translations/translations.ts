import type { Language } from '../store/useUiStore';

export const translations: Record<
  Language,
  {
    appTitle: string;
    tabCars: string;
    tabNationalId: string;
    tabLocations: string;
    tabReports: string;
    dismiss: string;
    currencyUnit: string;
    carsHeading: string;
    carsSubheading: string;
    activeCarLabel: string;
    noCarSelected: string;
    registerCarTitle: string;
    carModelLabel: string;
    addCarPlaceholder: string;
    addCarButton: string;
    plateNumbersControl: string;
    plateLettersControl: string;
    plateValidationError: string;
    addPlateBtn: string;
    editPlateBtn: string;
    savePlateBtn: string;
    cancelBtn: string;
    partsCatalogTitle: string;
    partsCatalogHint: string;
    customProductTitle: string;
    productNameArLabel: string;
    productNameEnLabel: string;
    customProductPlaceholderAr: string;
    customProductPlaceholderEn: string;
    quantityLabel: string;
    qtyShort: string;
    unitPriceLabel: string;
    dragCustomHint: string;
    saveToCatalogBtn: string;
    catalogValidationError: string;
    loadingCatalog: string;
    emptyCatalog: string;
    addToSelectedCar: string;
    quickAdd: string;
    dropHereHint: string;
    colProductName: string;
    colQuantity: string;
    colUnitPrice: string;
    colSubtotal: string;
    colActions: string;
    carTotal: string;
    itemsCount: string;
    noProductsYet: string;
    loadingCars: string;
    positiveValidationError: string;
    fleetTotal: string;
    uploadDropTitle: string;
    uploadDropHint: string;
    cardPreviewTitle: string;
    clearCardBtn: string;
    ocrStagePreprocessing: string;
    ocrStageReadingId: string;
    ocrStageReadingName: string;
    ocrStageParsing: string;
    extractedInfoTitle: string;
    validIdBadge: string;
    extractedNameLabel: string;
    extractedNamePlaceholder: string;
    extractedIdLabel: string;
    copyValue: string;
    copied: string;
    verifyReParse: string;
    embeddedMetadataTitle: string;
    birthDate: string;
    age: string;
    years: string;
    governorate: string;
    gender: string;
    century: string;
    anatomyTitle: string;
    segCentury: string;
    segYear: string;
    segMonth: string;
    segDay: string;
    segGov: string;
    segSerial: string;
    segGender: string;
    segCheck: string;
    rawOcrToggle: string;
    idNotFoundError: string;
    idLengthError: string;
    idCenturyError: string;
    idGovError: string;
    idBirthDateError: string;
    mapHeading: string;
    searchLocationsPlaceholder: string;
    showAllLocations: string;
    salCodeLabel: string;
    tradersDirectory: string;
    loadingLocations: string;
    noLocationsMatch: string;
    openInGoogleMaps: string;
    addLocationToggleBtn: string;
    addLocationCardTitle: string;
    locationNameLabel: string;
    locationNamePlaceholder: string;
    locationSalCodeLabel: string;
    locationSalCodePlaceholder: string;
    mapLinkOrCoordsLabel: string;
    mapLinkOrCoordsPlaceholder: string;
    extractCoordsBtn: string;
    extractingCoords: string;
    coordsExtractedSuccess: string;
    coordsExtractError: string;
    latitudeLabel: string;
    longitudeLabel: string;
    mapClickHint: string;
    saveLocationBtn: string;
    locationValidationError: string;
  }
> = {
  en: {
    appTitle: 'EGIC',
    tabCars: '1. Cars & Products',
    tabNationalId: '2. National ID Reader',
    tabLocations: '3. EGIC Service Map',
    tabReports: '4. Reports & Automation',
    dismiss: 'Dismiss',
    currencyUnit: 'EGP',
    carsHeading: 'Cars & Products Inventory',
    carsSubheading:
      'Drag a catalog part or build a custom product and drop it onto any vehicle. Edit quantity or price inline for instant totals.',
    activeCarLabel: 'Active car for quick-add:',
    noCarSelected: 'Select or add a car first',
    registerCarTitle: 'Register Vehicle with Egyptian License Plate',
    carModelLabel: 'Car Model / Name',
    addCarPlaceholder: 'e.g. Toyota Corolla 2024',
    addCarButton: 'Add Vehicle',
    plateNumbersControl: 'Digits',
    plateLettersControl: 'Letters',
    plateValidationError:
      'Please enter the car model and fill at least 1 plate letter and 1 plate digit.',
    addPlateBtn: 'Add Plate',
    editPlateBtn: 'Edit Plate',
    savePlateBtn: 'Save Plate',
    cancelBtn: 'Cancel',
    partsCatalogTitle: 'Draggable Parts & Custom Product Builder',
    partsCatalogHint: 'Drag any card onto a car row, or tap + Add for the active car.',
    customProductTitle: 'New Product (Save to Quick List or Drag to Car)',
    productNameArLabel: 'Name (Arabic)',
    productNameEnLabel: 'Name (English)',
    customProductPlaceholderAr: 'مثال: مساعد خلفي أصلي',
    customProductPlaceholderEn: 'e.g. Rear Shock Absorber',
    quantityLabel: 'Quantity',
    qtyShort: 'Qty',
    unitPriceLabel: 'Unit Price (EGP)',
    dragCustomHint: 'Drag this card onto any car',
    saveToCatalogBtn: 'Save to Quick List',
    catalogValidationError:
      'Enter both Arabic and English names plus positive quantity and price to save to the Quick List.',
    loadingCatalog: 'Loading quick catalog...',
    emptyCatalog: 'No quick catalog items yet. Add one above.',
    addToSelectedCar: 'Add to Active Car',
    quickAdd: 'Add',
    dropHereHint: 'Drop product here',
    colProductName: 'Product Name',
    colQuantity: 'Quantity',
    colUnitPrice: 'Unit Price',
    colSubtotal: 'Subtotal',
    colActions: 'Actions',
    carTotal: 'Car Total',
    itemsCount: 'items',
    noProductsYet: 'No products assigned yet. Drag a product card here to add one.',
    loadingCars: 'Loading vehicles...',
    positiveValidationError: 'Quantity (>= 1) and unit price (> 0) must be positive numbers.',
    fleetTotal: 'Fleet Total',
    uploadDropTitle: 'Drop an Egyptian National ID image here, or browse',
    uploadDropHint: 'Supports JPEG, PNG, or WEBP up to 10 MB.',
    cardPreviewTitle: 'Uploaded ID Card Preview',
    clearCardBtn: 'Clear Card',
    ocrStagePreprocessing: 'Enhancing card image contrast...',
    ocrStageReadingId: 'Reading 14-digit Egyptian National ID...',
    ocrStageReadingName: 'Reading Arabic holder name...',
    ocrStageParsing: 'Validating & decoding ID metadata...',
    extractedInfoTitle: 'Extracted Card Information',
    validIdBadge: 'Valid 14-Digit ID',
    extractedNameLabel: 'Holder Full Name',
    extractedNamePlaceholder: 'Extracted Arabic name will appear here...',
    extractedIdLabel: 'Egyptian National ID (14 Digits)',
    copyValue: 'Copy',
    copied: 'Copied',
    verifyReParse: 'Re-parse ID',
    embeddedMetadataTitle: 'Embedded Civil Registry Metadata',
    birthDate: 'Birth Date',
    age: 'Age',
    years: 'years',
    governorate: 'Governorate',
    gender: 'Gender',
    century: 'Century',
    anatomyTitle: '14-Digit ID Structure Breakdown',
    segCentury: 'Century',
    segYear: 'Year',
    segMonth: 'Month',
    segDay: 'Day',
    segGov: 'Gov',
    segSerial: 'Serial',
    segGender: 'Gender',
    segCheck: 'Check',
    rawOcrToggle: 'View raw OCR text',
    idNotFoundError:
      'Could not locate a 14-digit Egyptian National ID in the image. Please upload a clearer photo or verify the 14 digits manually.',
    idLengthError: 'Egyptian National ID must be exactly 14 digits.',
    idCenturyError: 'Invalid century digit. Egyptian National ID must start with 2 or 3.',
    idGovError: 'Unknown governorate code in digits 8–9.',
    idBirthDateError: 'Invalid birth date encoded in the National ID digits.',
    mapHeading: 'EGIC Customer Service & Trader Locations',
    searchLocationsPlaceholder: 'Search by trader name or SAL code...',
    showAllLocations: 'Fit All Markers',
    salCodeLabel: 'SAL Code',
    tradersDirectory: 'Trader Directory',
    loadingLocations: 'Loading locations...',
    noLocationsMatch: 'No trader locations match your search.',
    openInGoogleMaps: 'Open in Google Maps',
    addLocationToggleBtn: 'Add New Location',
    addLocationCardTitle: 'Add New Location (By Coordinates or Map Link)',
    locationNameLabel: 'Location / Trader Name',
    locationNamePlaceholder: 'e.g. Nasr City Service Center',
    locationSalCodeLabel: 'SAL Code (Optional)',
    locationSalCodePlaceholder: 'Auto-generated if empty',
    mapLinkOrCoordsLabel: 'Google Maps Link or Coordinates Pair',
    mapLinkOrCoordsPlaceholder: 'Paste Google Maps link, maps.app.goo.gl, or "30.0444, 31.2357"...',
    extractCoordsBtn: 'Extract Coordinates',
    extractingCoords: 'Extracting...',
    coordsExtractedSuccess: 'Coordinates extracted successfully.',
    coordsExtractError:
      'Could not extract coordinates from this input. Paste a valid Google Maps link or enter Latitude & Longitude directly.',
    latitudeLabel: 'Latitude',
    longitudeLabel: 'Longitude',
    mapClickHint: 'Tip: While this form is open, you can also click anywhere on the map to pick coordinates.',
    saveLocationBtn: 'Save Location',
    locationValidationError: 'Please enter a location name and valid latitude/longitude coordinates.',
  },
  ar: {
    appTitle: 'EGIC',
    tabCars: '١. السيارات والمنتجات',
    tabNationalId: '٢. قارئ البطاقة القومية',
    tabLocations: '٣. خريطة فروع EGIC',
    tabReports: '٤. التقارير والجدولة',
    dismiss: 'إغلاق',
    currencyUnit: 'ج.م',
    carsHeading: 'إدارة السيارات والمنتجات',
    carsSubheading:
      'اسحب أي قطعة غيار أو أنشئ منتجاً مخصصاً وأفلته فوق أي سيارة. يمكنك تعديل الكمية والسعر مباشرةً لتحديث الإجمالي لحظياً.',
    activeCarLabel: 'السيارة المفتوحة حالياً للإضافة السريعة:',
    noCarSelected: 'اختر أو أضف سيارة أولاً',
    registerCarTitle: 'تسجيل سيارة جديدة برقم اللوحة المصرية',
    carModelLabel: 'اسم / موديل السيارة',
    addCarPlaceholder: 'مثال: شيفورلية دبابة',
    addCarButton: 'إضافة السيارة',
    plateNumbersControl: 'الأرقام',
    plateLettersControl: 'الحروف',
    plateValidationError:
      'من فضلك اكتب اسم السيارة وأدخل حرفاً واحداً ورقماً واحداً على الأقل في اللوحة.',
    addPlateBtn: 'إضافة رقم لوحة',
    editPlateBtn: 'تعديل اللوحة',
    savePlateBtn: 'حفظ اللوحة',
    cancelBtn: 'إلغاء',
    partsCatalogTitle: 'القائمة السريعة لقطع الغيار ومنشئ المنتجات',
    partsCatalogHint: 'اسحب أي كارت وأفلته فوق أي سيارة، أو اضغط + أضف للسيارة المفتوحة.',
    customProductTitle: 'إضافة منتج جديد (للقائمة السريعة أو للسيارة)',
    productNameArLabel: 'الاسم بالعربية',
    productNameEnLabel: 'الاسم بالإنجليزية',
    customProductPlaceholderAr: 'مثال: كشافات زينون',
    customProductPlaceholderEn: 'e.g. Xenon Headlights',
    quantityLabel: 'الكمية',
    qtyShort: 'الكمية',
    unitPriceLabel: 'سعر الوحدة (ج.م)',
    dragCustomHint: 'اسحب هذا الكارت وأفلته فوق أي سيارة',
    saveToCatalogBtn: 'حفظ في القائمة السريعة',
    catalogValidationError:
      'لحفظ المنتج في القائمة السريعة، اكتب الاسم بالعربي والإنجليزي وحدد كمية وسعر موجبين.',
    loadingCatalog: 'جاري تحميل القائمة السريعة...',
    emptyCatalog: 'لا توجد منتجات في القائمة السريعة بعد. أضف منتجاً من الأعلى.',
    addToSelectedCar: 'إضافة للسيارة المفتوحة',
    quickAdd: 'أضف',
    dropHereHint: 'أفلت المنتج هنا',
    colProductName: 'اسم المنتج',
    colQuantity: 'الكمية',
    colUnitPrice: 'سعر الوحدة',
    colSubtotal: 'الإجمالي الفرعي',
    colActions: 'إجراء',
    carTotal: 'إجمالي السيارة',
    itemsCount: 'منتجات',
    noProductsYet: 'لا توجد منتجات لهذه السيارة بعد. اسحب منتجاً من الكتالوج وأفلته هنا.',
    loadingCars: 'جاري تحميل السيارات...',
    positiveValidationError: 'يجب أن تكون الكمية (١ فأكثر) وسعر الوحدة (أكبر من ٠) أرقاماً موجبة.',
    fleetTotal: 'إجمالي جميع السيارات',
    uploadDropTitle: 'اسحب صورة البطاقة الشخصية هنا أو اختر ملفاً',
    uploadDropHint: 'يدعم JPEG و PNG و WEBP بحد أقصى ١٠ ميجابايت.',
    cardPreviewTitle: 'معاينة صورة البطاقة المرفوعة',
    clearCardBtn: 'مسح البطاقة',
    ocrStagePreprocessing: 'جاري تحسين وضوح وتباين الصورة...',
    ocrStageReadingId: 'جاري استخراج الرقم القومي (١٤ رقماً)...',
    ocrStageReadingName: 'جاري قراءة الاسم باللغة العربية...',
    ocrStageParsing: 'جاري التحقق من الرقم القومي وتحليل بياناته...',
    extractedInfoTitle: 'البيانات المستخرجة من البطاقة',
    validIdBadge: 'رقم قومي صحيح (١٤ رقماً)',
    extractedNameLabel: 'الاسم الكامل المستخرج',
    extractedNamePlaceholder: 'سيظهر الاسم المستخرج هنا...',
    extractedIdLabel: 'الرقم القومي (١٤ رقماً)',
    copyValue: 'نسخ',
    copied: 'تم النسخ',
    verifyReParse: 'تحليل الرقم',
    embeddedMetadataTitle: 'البيانات المدمجة المستخرجة من الرقم القومي',
    birthDate: 'تاريخ الميلاد',
    age: 'العمر',
    years: 'سنة',
    governorate: 'محافظة الميلاد',
    gender: 'النوع',
    century: 'القرن',
    anatomyTitle: 'شرح تقسيم الـ ١٤ رقماً',
    segCentury: 'القرن',
    segYear: 'السنة',
    segMonth: 'الشهر',
    segDay: 'اليوم',
    segGov: 'المحافظة',
    segSerial: 'المسلسل',
    segGender: 'النوع',
    segCheck: 'التحقق',
    rawOcrToggle: 'عرض نص القراءة الخام (OCR)',
    idNotFoundError:
      'لم يتم العثور على رقم قومي مصري صحيح مكون من ١٤ رقماً في الصورة. يرجى رفع صورة أوضح أو كتابة/تعديل الرقم يدوياً بالأسفل.',
    idLengthError: 'يجب أن يتكون الرقم القومي المصري من ١٤ رقماً بالضبط.',
    idCenturyError: 'رمز القرن غير صحيح؛ يجب أن يبدأ الرقم القومي بـ ٢ أو ٣.',
    idGovError: 'كود المحافظة في الرقمين الثامن والتاسع غير معروف.',
    idBirthDateError: 'تاريخ الميلاد المستخرج من الرقم القومي غير صالح.',
    mapHeading: 'خريطة مراكز خدمة عملاء وتجار EGIC',
    searchLocationsPlaceholder: 'ابحث باسم التاجر أو كود SAL...',
    showAllLocations: 'عرض كل المواقع',
    salCodeLabel: 'كود SAL',
    tradersDirectory: 'قائمة التجار',
    loadingLocations: 'جاري تحميل المواقع...',
    noLocationsMatch: 'لا توجد نتائج مطابقة للبحث.',
    openInGoogleMaps: 'فتح في خرائط جوجل',
    addLocationToggleBtn: 'إضافة موقع جديد',
    addLocationCardTitle: 'إضافة مكان جديد (بالإحداثيات أو برابط الموقع)',
    locationNameLabel: 'اسم المكان / التاجر',
    locationNamePlaceholder: 'مثال: مركز خدمة مدينة نصر',
    locationSalCodeLabel: 'كود SAL (اختياري)',
    locationSalCodePlaceholder: 'يُولّد تلقائياً إذا تُرك فارغاً',
    mapLinkOrCoordsLabel: 'رابط الموقع (Google Maps) أو الإحداثيات مجتمعة',
    mapLinkOrCoordsPlaceholder: 'الصق رابط Google Maps أو maps.app.goo.gl أو "30.0444, 31.2357"...',
    extractCoordsBtn: 'استخراج الإحداثيات',
    extractingCoords: 'جاري الاستخراج...',
    coordsExtractedSuccess: 'تم استخراج الإحداثيات بنجاح.',
    coordsExtractError:
      'تعذر استخراج الإحداثيات من هذا النص. الصق رابط موقع صحيح أو اكتب خط العرض وخط الطول مباشرةً.',
    latitudeLabel: 'دائرة العرض (Latitude)',
    longitudeLabel: 'خط الطول (Longitude)',
    mapClickHint: 'ملاحظة: أثناء فتح هذه النافذة يمكنك أيضاً الضغط مباشرةً على أي نقطة في الخريطة لالتقاط إحداثياتها.',
    saveLocationBtn: 'حفظ المكان',
    locationValidationError: 'من فضلك أدخل اسم المكان وإحداثيات صحيحة.',
  },
};
