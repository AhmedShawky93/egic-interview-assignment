import { describe, expect, it } from 'vitest';
import {
  extractFromOcrText,
  normalizeDigits,
  parseEgyptianNationalId,
} from './nationalIdParser';

const FIXED_TODAY = new Date(Date.UTC(2026, 10, 26));

describe('Egyptian National ID Parser', () => {
  it('normalizes Eastern Arabic and Persian digits to ASCII', () => {
    expect(normalizeDigits('٢٩٧٠٨٢٤٠١٠١٩٣٦')).toBe('29708240101936');
    expect(normalizeDigits('۳۰۴۰۳۱۲۰۲۰۱۲۴۱')).toBe('30403120201241');
  });

  it('decodes a valid 20th-century male Cairo ID', () => {
    const result = parseEgyptianNationalId(
      '29708240101936',
      'كريم طارق عبد العزيز منصور',
      'test',
      FIXED_TODAY
    );

    expect(result.isValid).toBe(true);
    expect(result.birthDate).toBe('1997-08-24');
    expect(result.age).toBe(29);
    expect(result.governorateEnglish).toBe('Cairo');
    expect(result.governorateArabic).toBe('القاهرة');
    expect(result.genderEnglish).toBe('Male');
    expect(result.birthCentury).toBe(20);
  });

  it('decodes a valid 21st-century female Alexandria ID in Eastern Arabic digits', () => {
    const result = parseEgyptianNationalId(
      '٣٠٤٠٣١٢٠٢٠١٢٤١',
      'سلمى محمود حسن',
      'test',
      FIXED_TODAY
    );

    expect(result.isValid).toBe(true);
    expect(result.normalizedNationalId).toBe('30403120201241');
    expect(result.birthDate).toBe('2004-03-12');
    expect(result.age).toBe(22);
    expect(result.governorateEnglish).toBe('Alexandria');
    expect(result.genderEnglish).toBe('Female');
    expect(result.birthCentury).toBe(21);
  });

  it('rejects invalid length, invalid century, and impossible calendar dates', () => {
    expect(parseEgyptianNationalId('12345', null, 'test', FIXED_TODAY).isValid).toBe(false);
    expect(parseEgyptianNationalId('19708240101936', null, 'test', FIXED_TODAY).isValid).toBe(false);
    expect(parseEgyptianNationalId('29702300101936', null, 'test', FIXED_TODAY).isValid).toBe(false);
    expect(parseEgyptianNationalId('29708249901936', null, 'test', FIXED_TODAY).isValid).toBe(false);
  });

  it('extracts Arabic name and 14-digit ID from OCR text', () => {
    const ocrText = `
      جمهورية مصر العربية
      بطاقة تحقيق الشخصية
      كريم طارق
      عبد العزيز منصور
      ٢٩٧٠٨٢٤٠١٠١٩٣٦
    `;
    const extracted = extractFromOcrText(ocrText);
    expect(extracted.nationalId).toBe('29708240101936');
    expect(extracted.fullName).toBe('كريم طارق عبد العزيز منصور');
  });

  it('captures single-word first line and stops before village/street address lines', () => {
    const ocrText = `
      جمهورية مصر العربية
      بطاقة تحقيق الشخصية
      شوقى
      عبدالرحمن ربيع حسن
      كفر محمد جاويش
      ٢٩٧٠٨٢٤٠١٠١٩٣٦
    `;
    const extracted = extractFromOcrText(ocrText);
    expect(extracted.nationalId).toBe('29708240101936');
    expect(extracted.fullName).toBe('شوقى عبدالرحمن ربيع حسن');
  });
});
