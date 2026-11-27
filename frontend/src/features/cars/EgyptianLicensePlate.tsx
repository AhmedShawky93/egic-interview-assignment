import { useRef } from 'react';
import { Minus, Plus } from 'lucide-react';

const EASTERN_ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function toEasternArabicDigits(asciiDigits: string): string {
  return asciiDigits.replace(/\d/g, (d) => EASTERN_ARABIC_DIGITS[Number(d)] ?? d);
}

export function toAsciiDigitChar(raw: string): string {
  for (const ch of raw) {
    const code = ch.charCodeAt(0);
    if (code >= 48 && code <= 57) return ch;
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
  }
  return '';
}

function extractLetterChar(raw: string): string {
  const match = raw.match(/\p{L}/u);
  return match ? match[0] : '';
}

interface EgyptianPlateBuilderProps {
  letterSlots: string[];
  numberSlots: string[];
  onChangeLetters: (slots: string[]) => void;
  onChangeNumbers: (slots: string[]) => void;
  numbersLabel: string;
  lettersLabel: string;
}

export function EgyptianPlateBuilder({
  letterSlots,
  numberSlots,
  onChangeLetters,
  onChangeNumbers,
  numbersLabel,
  lettersLabel,
}: EgyptianPlateBuilderProps) {
  const numberRefs = useRef<Array<HTMLInputElement | null>>([]);
  const letterRefs = useRef<Array<HTMLInputElement | null>>([]);

  const minSlots = 1;
  const maxNumberSlots = 8;
  const maxLetterSlots = 6;

  const updateNumberCount = (delta: number) => {
    const nextLen = Math.min(maxNumberSlots, Math.max(minSlots, numberSlots.length + delta));
    if (nextLen === numberSlots.length) return;
    if (nextLen > numberSlots.length) {
      onChangeNumbers([...numberSlots, ...Array(nextLen - numberSlots.length).fill('')]);
    } else {
      onChangeNumbers(numberSlots.slice(0, nextLen));
    }
  };

  const updateLetterCount = (delta: number) => {
    const nextLen = Math.min(maxLetterSlots, Math.max(minSlots, letterSlots.length + delta));
    if (nextLen === letterSlots.length) return;
    if (nextLen > letterSlots.length) {
      onChangeLetters([...letterSlots, ...Array(nextLen - letterSlots.length).fill('')]);
    } else {
      onChangeLetters(letterSlots.slice(0, nextLen));
    }
  };

  const handleNumberChange = (index: number, rawValue: string) => {
    const digits = rawValue
      .split('')
      .map(toAsciiDigitChar)
      .filter(Boolean);

    if (digits.length > 1) {
      const targetLen = Math.min(maxNumberSlots, Math.max(numberSlots.length, index + digits.length));
      const next = [...numberSlots];
      while (next.length < targetLen) next.push('');
      digits.forEach((d, offset) => {
        if (index + offset < targetLen) {
          next[index + offset] = d;
        }
      });
      onChangeNumbers(next);
      const focusIdx = Math.min(targetLen - 1, index + digits.length);
      requestAnimationFrame(() => numberRefs.current[focusIdx]?.focus());
      return;
    }

    const digit = digits[0] ?? '';
    const next = [...numberSlots];
    next[index] = digit;
    onChangeNumbers(next);

    if (digit && index + 1 < numberSlots.length) {
      numberRefs.current[index + 1]?.focus();
    }
  };

  const handleNumberKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !numberSlots[index] && index > 0) {
      e.preventDefault();
      numberRefs.current[index - 1]?.focus();
    }
  };

  const handleLetterChange = (index: number, rawValue: string) => {
    const letters = Array.from(rawValue.matchAll(/\p{L}/gu), (m) => m[0]);

    if (letters.length > 1) {
      const targetLen = Math.min(maxLetterSlots, Math.max(letterSlots.length, index + letters.length));
      const next = [...letterSlots];
      while (next.length < targetLen) next.push('');
      letters.forEach((ch, offset) => {
        if (index + offset < targetLen) {
          next[index + offset] = ch;
        }
      });
      onChangeLetters(next);
      const focusIdx = Math.min(targetLen - 1, index + letters.length);
      requestAnimationFrame(() => letterRefs.current[focusIdx]?.focus());
      return;
    }

    const ch = extractLetterChar(rawValue);
    const next = [...letterSlots];
    next[index] = ch;
    onChangeLetters(next);

    if (ch && index + 1 < letterSlots.length) {
      letterRefs.current[index + 1]?.focus();
    }
  };

  const handleLetterKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !letterSlots[index] && index > 0) {
      e.preventDefault();
      letterRefs.current[index - 1]?.focus();
    }
  };

  const numberSlotSize =
    numberSlots.length <= 4
      ? 'h-12 w-9 sm:w-10 text-2xl'
      : numberSlots.length <= 6
      ? 'h-11 w-7 sm:w-8 text-xl'
      : 'h-10 w-6 sm:w-7 text-base';

  const letterSlotSize =
    letterSlots.length <= 3
      ? 'h-12 w-9 sm:w-11 text-2xl'
      : 'h-11 w-7 sm:w-8 text-xl';

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs" dir="ltr">
        <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
          <span className="font-semibold text-slate-700">{numbersLabel}</span>
          <button
            type="button"
            disabled={numberSlots.length <= minSlots}
            onClick={() => updateNumberCount(-1)}
            aria-label="Remove digit slot"
            className="flex h-5 w-5 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40"
          >
            <Minus className="h-3 w-3" />
          </button>
          <span className="min-w-[1.25rem] text-center font-mono font-bold text-[#146C3B]">
            {numberSlots.length}
          </span>
          <button
            type="button"
            disabled={numberSlots.length >= maxNumberSlots}
            onClick={() => updateNumberCount(1)}
            aria-label="Add digit slot"
            className="flex h-5 w-5 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40"
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>

        <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
          <span className="font-semibold text-slate-700">{lettersLabel}</span>
          <button
            type="button"
            disabled={letterSlots.length <= minSlots}
            onClick={() => updateLetterCount(-1)}
            aria-label="Remove letter slot"
            className="flex h-5 w-5 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40"
          >
            <Minus className="h-3 w-3" />
          </button>
          <span className="min-w-[1.25rem] text-center font-mono font-bold text-[#146C3B]">
            {letterSlots.length}
          </span>
          <button
            type="button"
            disabled={letterSlots.length >= maxLetterSlots}
            onClick={() => updateLetterCount(1)}
            aria-label="Add letter slot"
            className="flex h-5 w-5 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40"
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>
      </div>

      <div
        dir="ltr"
        className="mx-auto w-full max-w-[460px] overflow-hidden rounded-xl border-[3px] border-slate-900 bg-white shadow-md"
      >
        <div className="flex select-none items-center justify-between border-b-[2.5px] border-slate-900 bg-[#0077C8] px-3.5 py-1.5">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full border border-slate-800 bg-gradient-to-br from-slate-100 to-slate-400 shadow-inner" />
            <span className="text-sm font-extrabold tracking-[0.18em] text-slate-950">EGYPT</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-lg font-extrabold leading-none text-slate-950">مصر</span>
            <span className="h-2.5 w-2.5 rounded-full border border-slate-800 bg-gradient-to-br from-slate-100 to-slate-400 shadow-inner" />
          </div>
        </div>

        <div className="grid grid-cols-2 divide-x-[4px] divide-slate-300 bg-gradient-to-b from-white to-slate-50">
          <div dir="ltr" className="flex flex-wrap items-center justify-center gap-1 px-2 py-3">
            {numberSlots.map((digit, idx) => (
              <input
                key={`num-${idx}`}
                ref={(el) => {
                  numberRefs.current[idx] = el;
                }}
                type="text"
                inputMode="numeric"
                maxLength={2}
                aria-label={`Plate digit ${idx + 1}`}
                value={digit ? toEasternArabicDigits(digit) : ''}
                placeholder="٠"
                onChange={(e) => handleNumberChange(idx, e.target.value)}
                onKeyDown={(e) => handleNumberKeyDown(idx, e)}
                className={`${numberSlotSize} rounded-md border border-slate-300 bg-white text-center font-extrabold text-slate-950 shadow-inner placeholder:text-slate-300 focus:border-[#0077C8] focus:ring-2 focus:ring-[#0077C8]/25 focus:outline-none`}
              />
            ))}
          </div>

          <div dir="rtl" className="flex flex-wrap items-center justify-center gap-1 px-2 py-3">
            {letterSlots.map((letter, idx) => (
              <input
                key={`let-${idx}`}
                ref={(el) => {
                  letterRefs.current[idx] = el;
                }}
                type="text"
                maxLength={2}
                aria-label={`Plate letter ${idx + 1}`}
                value={letter}
                placeholder="أ"
                onChange={(e) => handleLetterChange(idx, e.target.value)}
                onKeyDown={(e) => handleLetterKeyDown(idx, e)}
                className={`${letterSlotSize} rounded-md border border-slate-300 bg-white text-center font-extrabold text-slate-950 shadow-inner placeholder:text-slate-300 focus:border-[#0077C8] focus:ring-2 focus:ring-[#0077C8]/25 focus:outline-none`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function EgyptianPlateBadge({
  plateLetters,
  plateNumbers,
}: {
  plateLetters: string;
  plateNumbers: string;
}) {
  return (
    <div
      dir="ltr"
      className="inline-flex flex-col overflow-hidden rounded-md border-[1.5px] border-slate-900 bg-white shadow-xs select-none"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-900 bg-[#0077C8] px-1.5 py-0.5 text-[8px] font-extrabold leading-none text-slate-950">
        <span className="tracking-wider">EGYPT</span>
        <span className="text-[9px]">مصر</span>
      </div>
      <div className="grid grid-cols-2 divide-x divide-slate-300 bg-white text-[11px] font-extrabold leading-tight text-slate-950">
        <span className="px-1.5 py-0.5 text-center tracking-wider">
          {toEasternArabicDigits(plateNumbers)}
        </span>
        <span dir="rtl" className="px-1.5 py-0.5 text-center tracking-wide">
          {plateLetters}
        </span>
      </div>
    </div>
  );
}
