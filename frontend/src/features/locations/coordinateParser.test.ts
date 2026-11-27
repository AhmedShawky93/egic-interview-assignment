import { describe, expect, it } from 'vitest';
import { extractCoordinatesFromText } from './coordinateParser';

describe('extractCoordinatesFromText', () => {
  it('prefers exact !3d!4d pin over @viewport in Google Maps place links', () => {
    const res = extractCoordinatesFromText(
      'https://www.google.com/maps/place/Cairo/@30.040000,31.230000,15z/data=!4m5!3m4!1s0x0:0x0!8m2!3d30.044420!4d31.235712'
    );
    expect(res).toEqual({ latitude: 30.04442, longitude: 31.235712 });
  });

  it('extracts from ?q=, plain pair, and DMS format', () => {
    expect(extractCoordinatesFromText('https://maps.google.com/?q=31.230295,29.949648')).toEqual({
      latitude: 31.230295,
      longitude: 29.949648,
    });
    expect(extractCoordinatesFromText('30.147915, 31.353340')).toEqual({
      latitude: 30.147915,
      longitude: 31.35334,
    });
    const dms = extractCoordinatesFromText(`30°02'39.9"N 31°14'08.6"E`);
    expect(dms).not.toBeNull();
    expect(dms!.latitude).toBeCloseTo(30.0444, 3);
    expect(dms!.longitude).toBeCloseTo(31.2357, 3);
  });
});
