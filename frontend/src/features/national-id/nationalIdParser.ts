import type { NationalIdResult } from '../../types/api';

export const GOVERNORATE_MAP: Record<string, { en: string; ar: string }> = {
  '01': { en: 'Cairo', ar: 'القاهرة' },
  '02': { en: 'Alexandria', ar: 'الإسكندرية' },
  '03': { en: 'Port Said', ar: 'بورسعيد' },
  '04': { en: 'Suez', ar: 'السويس' },
  '11': { en: 'Damietta', ar: 'دمياط' },
  '12': { en: 'Dakahlia', ar: 'الدقهلية' },
  '13': { en: 'Sharqia', ar: 'الشرقية' },
  '14': { en: 'Qalyubia', ar: 'القليوبية' },
  '15': { en: 'Kafr El Sheikh', ar: 'كفر الشيخ' },
  '16': { en: 'Gharbia', ar: 'الغربية' },
  '17': { en: 'Monufia', ar: 'المنوفية' },
  '18': { en: 'Beheira', ar: 'البحيرة' },
  '19': { en: 'Ismailia', ar: 'الإسماعيلية' },
  '21': { en: 'Giza', ar: 'الجيزة' },
  '22': { en: 'Beni Suef', ar: 'بني سويف' },
  '23': { en: 'Fayoum', ar: 'الفيوم' },
  '24': { en: 'Minya', ar: 'المنيا' },
  '25': { en: 'Asyut', ar: 'أسيوط' },
  '26': { en: 'Sohag', ar: 'سوهاج' },
  '27': { en: 'Qena', ar: 'قنا' },
  '28': { en: 'Aswan', ar: 'أسوان' },
  '29': { en: 'Luxor', ar: 'الأقصر' },
  '31': { en: 'Red Sea', ar: 'البحر الأحمر' },
  '32': { en: 'New Valley', ar: 'الوادي الجديد' },
  '33': { en: 'Matrouh', ar: 'مطروح' },
  '34': { en: 'North Sinai', ar: 'شمال سيناء' },
  '35': { en: 'South Sinai', ar: 'جنوب سيناء' },
  '88': { en: 'Born Abroad', ar: 'خارج الجمهورية' },
};

const BOILERPLATE_WORDS = new Set([
  'جمهورية',
  'مصر',
  'العربية',
  'بطاقة',
  'تحقيق',
  'الشخصية',
  'الرقم',
  'القومى',
  'القومي',
  'الاسم',
  'تاريخ',
  'الميلاد',
  'محل',
  'الاقامة',
  'الإقامة',
  'النوع',
  'العنوان',
  'الديانة',
  'شارع',
  'كفر',
  'قرية',
  'مركز',
  'قسم',
  'حي',
  'حى',
  'مدينة',
  'محافظة',
  'عمارة',
  'برج',
  'منطقة',
  'عزبة',
  'نجع',
  'حارة',
  'ميدان',
  'طريق',
  'مساكن',
  'شياخة',
  'مجاورة',
  'مجاوره',
]);

export function normalizeDigits(input: string): string {
  return input
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

function invalidResult(
  normalizedNationalId: string,
  extractedName: string | null,
  extractionSource: string,
  errorMessage: string
): NationalIdResult {
  return {
    isValid: false,
    errorMessage,
    normalizedNationalId,
    extractedName,
    birthDate: null,
    age: null,
    governorateEnglish: null,
    governorateArabic: null,
    genderEnglish: null,
    genderArabic: null,
    birthCentury: null,
    breakdown: null,
    extractionSource,
  };
}

// Egyptian National ID format (14 digits): C YY MM DD GG SSS G Z
// [0]    C     : Century code ('2' = 1900-1999, '3' = 2000-2099)
// [1..6] YYMMDD: Date of birth (2-digit year, month, day)
// [7..8] GG    : Birth governorate code (01 Cairo .. 88 Born Abroad)
// [9..11] SSS  : Daily registration serial within the governorate
// [12]   G     : Gender digit (13th digit: odd = Male, even = Female)
// [13]   Z     : Civil registry check digit (0-9)
export function parseEgyptianNationalId(
  rawId: string,
  extractedName: string | null = null,
  extractionSource = 'client-parser',
  todayDate = new Date()
): NationalIdResult {
  const digits = normalizeDigits(rawId).replace(/[\s-]+/g, '');

  if (!digits) {
    return invalidResult('', extractedName, extractionSource, 'National ID cannot be empty.');
  }
  if (!/^\d+$/.test(digits)) {
    return invalidResult(digits, extractedName, extractionSource, 'National ID must contain digits only.');
  }
  if (digits.length !== 14) {
    return invalidResult(
      digits,
      extractedName,
      extractionSource,
      `National ID must be exactly 14 digits (found ${digits.length}).`
    );
  }

  const centuryCode = digits[0];
  const centuryBase = centuryCode === '2' ? 1900 : centuryCode === '3' ? 2000 : 0;
  if (centuryBase === 0) {
    return invalidResult(
      digits,
      extractedName,
      extractionSource,
      `Invalid century code '${centuryCode}'. Must start with '2' (1900s) or '3' (2000s).`
    );
  }

  const yearDigits = digits.slice(1, 3);
  const monthDigits = digits.slice(3, 5);
  const dayDigits = digits.slice(5, 7);
  const fullYear = centuryBase + Number(yearDigits);
  const month = Number(monthDigits);
  const day = Number(dayDigits);

  const probeDate = new Date(Date.UTC(fullYear, month - 1, day));
  const validCalendarDate =
    probeDate.getUTCFullYear() === fullYear &&
    probeDate.getUTCMonth() === month - 1 &&
    probeDate.getUTCDate() === day;

  if (!validCalendarDate) {
    return invalidResult(
      digits,
      extractedName,
      extractionSource,
      `Invalid birth date (${fullYear}-${monthDigits}-${dayDigits}).`
    );
  }

  const todayUtc = new Date(
    Date.UTC(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate())
  );
  if (probeDate > todayUtc) {
    return invalidResult(
      digits,
      extractedName,
      extractionSource,
      `Birth date ${fullYear}-${monthDigits}-${dayDigits} cannot be in the future.`
    );
  }

  let age = todayUtc.getUTCFullYear() - fullYear;
  const monthDiff = todayUtc.getUTCMonth() - (month - 1);
  if (monthDiff < 0 || (monthDiff === 0 && todayUtc.getUTCDate() < day)) {
    age--;
  }

  const governorateCode = digits.slice(7, 9);
  const gov = GOVERNORATE_MAP[governorateCode];
  if (!gov) {
    return invalidResult(
      digits,
      extractedName,
      extractionSource,
      `Unknown governorate code '${governorateCode}'.`
    );
  }

  const serialDigits = digits.slice(9, 12);
  const genderDigit = digits[12];
  const isMale = Number(genderDigit) % 2 !== 0;
  const checkDigit = digits[13];

  return {
    isValid: true,
    errorMessage: null,
    normalizedNationalId: digits,
    extractedName: extractedName?.trim() || null,
    birthDate: `${fullYear}-${monthDigits}-${dayDigits}`,
    age,
    governorateEnglish: gov.en,
    governorateArabic: gov.ar,
    genderEnglish: isMale ? 'Male' : 'Female',
    genderArabic: isMale ? 'ذكر' : 'أنثى',
    birthCentury: centuryBase === 1900 ? 20 : 21,
    breakdown: {
      centuryCode,
      centuryLabel: centuryBase === 1900 ? '1900–1999' : '2000–2099',
      yearDigits,
      monthDigits,
      dayDigits,
      governorateCode,
      serialDigits,
      genderDigit,
      checkDigit,
    },
    extractionSource,
  };
}

export function extractFromOcrText(rawOcrText: string): {
  nationalId: string | null;
  fullName: string | null;
} {
  const normalized = normalizeDigits(rawOcrText);

  const contiguousMatches = normalized.match(/(?<!\d)[23]\d{13}(?!\d)/g) ?? [];
  let bestId: string | null = null;
  for (const match of contiguousMatches) {
    if (parseEgyptianNationalId(match).isValid) {
      bestId = match;
      break;
    }
  }

  if (!bestId) {
    const spacedMatches = normalized.match(/(?<!\d)[23](?:[\s-]?\d){13}(?!\d)/g) ?? [];
    for (const match of spacedMatches) {
      const compact = match.replace(/[\s-]+/g, '');
      if (compact.length === 14 && parseEgyptianNationalId(compact).isValid) {
        bestId = compact;
        break;
      }
    }
  }

  if (!bestId) {
    const any14 = normalized.match(/(?<!\d)\d{14}(?!\d)/);
    bestId = any14 ? any14[0] : null;
  }

  const rawLines = rawOcrText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const nameParts: string[] = [];
  let firstLineWordCount = 0;

  for (const rawLine of rawLines) {
    if (/[\d\u0660-\u0669\u06F0-\u06F9]/.test(rawLine)) {
      if (nameParts.length > 0) break;
      continue;
    }

    const line = rawLine.replace(/[^\u0600-\u06FF\s]/g, ' ').replace(/\s+/g, ' ').trim();
    if (line.length < 2) {
      continue;
    }

    const words = line.split(' ').filter(Boolean);
    if (words.some((w) => BOILERPLATE_WORDS.has(w))) {
      if (nameParts.length > 0) break;
      continue;
    }

    if (nameParts.length === 0) {
      if (words.length >= 1 && words.length <= 4 && words.every((w) => w.length >= 2)) {
        nameParts.push(line);
        firstLineWordCount = words.length;
      }
    } else if (
      firstLineWordCount <= 2 &&
      words.length >= 2 &&
      words.length <= 4 &&
      words.every((w) => w.length >= 2)
    ) {
      nameParts.push(line);
      break;
    } else {
      break;
    }
  }

  return {
    nationalId: bestId,
    fullName: nameParts.length > 0 ? nameParts.join(' ') : null,
  };
}
