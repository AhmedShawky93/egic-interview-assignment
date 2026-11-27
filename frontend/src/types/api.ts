export interface Product {
  id: number;
  carId: number;
  name: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface Car {
  id: number;
  name: string;
  plateLetters: string | null;
  plateNumbers: string | null;
  createdAtUtc: string;
  products: Product[];
  totalPrice: number;
}

export interface CreateCarInput {
  name: string;
  plateLetters?: string;
  plateNumbers?: string;
}

export interface UpdateCarInput {
  name: string;
  plateLetters?: string;
  plateNumbers?: string;
}

export interface CreateProductInput {
  name: string;
  quantity: number;
  unitPrice: number;
}

export interface UpdateProductInput {
  name?: string;
  quantity: number;
  unitPrice: number;
}

export interface CatalogItem {
  id: number;
  nameAr: string;
  nameEn: string;
  defaultQuantity: number;
  unitPrice: number;
}

export interface CreateCatalogItemInput {
  nameAr: string;
  nameEn: string;
  defaultQuantity: number;
  unitPrice: number;
}

export interface TraderLocation {
  id: number;
  salCode: number;
  shopName: string;
  latitude: number;
  longitude: number;
}

export interface CreateTraderLocationInput {
  shopName: string;
  salCode?: number;
  latitude: number;
  longitude: number;
}

export interface ResolvedCoordinates {
  latitude: number;
  longitude: number;
  resolvedUrl?: string | null;
}

export interface NationalIdBreakdown {
  centuryCode: string;
  centuryLabel: string;
  yearDigits: string;
  monthDigits: string;
  dayDigits: string;
  governorateCode: string;
  serialDigits: string;
  genderDigit: string;
  checkDigit: string;
}

export interface NationalIdResult {
  isValid: boolean;
  errorMessage: string | null;
  normalizedNationalId: string;
  extractedName: string | null;
  birthDate: string | null;
  age: number | null;
  governorateEnglish: string | null;
  governorateArabic: string | null;
  genderEnglish: string | null;
  genderArabic: string | null;
  birthCentury: number | null;
  breakdown: NationalIdBreakdown | null;
  extractionSource: string;
}
