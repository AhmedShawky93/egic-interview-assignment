import { normalizeDigits } from '../national-id/nationalIdParser';

export interface ParsedCoordinates {
  latitude: number;
  longitude: number;
}

function isValidLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function extractCoordinatesFromText(rawInput: string): ParsedCoordinates | null {
  if (!rawInput || !rawInput.trim()) return null;

  let decoded = normalizeDigits(rawInput.trim());
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    decoded = normalizeDigits(rawInput.trim());
  }

  const plainMatch = decoded.match(/^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,،\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/);
  if (plainMatch) {
    const lat = Number(plainMatch[1]);
    const lng = Number(plainMatch[2]);
    if (isValidLatLng(lat, lng)) return { latitude: lat, longitude: lng };
  }

  const dmsRegex = /(\d{1,3})\s*°\s*(\d{1,2})\s*['′]\s*(\d{1,2}(?:\.\d+)?)\s*["″]?\s*([NSEW])/gi;
  const dmsMatches = Array.from(decoded.matchAll(dmsRegex));
  if (dmsMatches.length >= 2) {
    const parseOne = (m: RegExpMatchArray) => {
      const deg = Number(m[1]);
      const min = Number(m[2]);
      const sec = Number(m[3]);
      const hemi = m[4].toUpperCase();
      let val = Number((deg + min / 60 + sec / 3600).toFixed(7));
      if (hemi === 'S' || hemi === 'W') val = -val;
      return { val, isLat: hemi === 'N' || hemi === 'S' };
    };
    const first = parseOne(dmsMatches[0]);
    const second = parseOne(dmsMatches[1]);
    const latitude = first.isLat ? first.val : second.val;
    const longitude = first.isLat ? second.val : first.val;
    if (isValidLatLng(latitude, longitude)) return { latitude, longitude };
  }

  const pinMatches = Array.from(decoded.matchAll(/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/g));
  if (pinMatches.length > 0) {
    const last = pinMatches[pinMatches.length - 1];
    const lat = Number(last[1]);
    const lng = Number(last[2]);
    if (isValidLatLng(lat, lng)) return { latitude: lat, longitude: lng };
  }

  const patterns = [
    /[?&](?:q|query|ll|center|destination)=(?:loc:)?(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/i,
    /mlat=(-?\d{1,2}\.\d+).*?mlon=(-?\d{1,3}\.\d+)/i,
    /\/(?:dir|place|search)\/[^?]*?\/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/i,
    /@(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/,
    /#map=\d+\/(-?\d{1,2}\.\d+)\/(-?\d{1,3}\.\d+)/i,
  ];

  for (const pattern of patterns) {
    const m = decoded.match(pattern);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (isValidLatLng(lat, lng)) return { latitude: lat, longitude: lng };
    }
  }

  return null;
}

export function isLikelyHttpUrl(input: string): boolean {
  return /^https?:\/\/\S+/i.test(input.trim());
}
