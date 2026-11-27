import { useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  FileImage,
  Loader2,
  RotateCcw,
  ScanText,
  Upload,
} from 'lucide-react';
import { nationalIdApi } from '../../api/client';
import { useUiStore } from '../../store/useUiStore';
import { translations } from '../../translations/translations';
import type { NationalIdResult } from '../../types/api';
import {
  analyzeNationalIdImage,
  validateImageFile,
  type OcrProgressUpdate,
} from './ocrEngine';
import { parseEgyptianNationalId } from './nationalIdParser';

async function fileToCompactDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read image preview.'));
      el.src = objectUrl;
    });

    const maxWidth = 640;
    const scale = img.width > maxWidth ? maxWidth / img.width : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.8);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function NationalIdReaderPage() {
  const language = useUiStore((s) => s.language);
  const savedIdSession = useUiStore((s) => s.savedIdSession);
  const setSavedIdSession = useUiStore((s) => s.setSavedIdSession);
  const clearIdSession = useUiStore((s) => s.clearIdSession);
  const t = translations[language];

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressStage, setProgressStage] =
    useState<OcrProgressUpdate['statusKey']>('preprocessing');
  const [progressPct, setProgressPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showRawOcr, setShowRawOcr] = useState(false);
  const [copiedField, setCopiedField] = useState<'name' | 'id' | null>(null);

  const { previewDataUrl, editableName, editableId, result, rawOcrText } = savedIdSession;

  const localizeError = (rawMessage: string | null | undefined): string => {
    if (!rawMessage) return t.idNotFoundError;
    if (language !== 'ar') return rawMessage;
    if (rawMessage.includes('Could not locate a 14-digit')) return t.idNotFoundError;
    if (rawMessage.includes('14 digits')) return t.idLengthError;
    if (rawMessage.includes('century code')) return t.idCenturyError;
    if (rawMessage.includes('governorate code')) return t.idGovError;
    if (rawMessage.includes('birth date')) return t.idBirthDateError;
    return rawMessage;
  };

  const getStageLabel = (key: OcrProgressUpdate['statusKey']) => {
    switch (key) {
      case 'preprocessing':
        return t.ocrStagePreprocessing;
      case 'readingId':
        return t.ocrStageReadingId;
      case 'readingName':
        return t.ocrStageReadingName;
      case 'parsing':
        return t.ocrStageParsing;
    }
  };

  const processFile = async (file: File) => {
    const validationErr = validateImageFile(file);
    if (validationErr) {
      setErrorMsg(localizeError(validationErr));
      return;
    }

    setErrorMsg(null);
    setIsProcessing(true);
    setProgressPct(10);
    setProgressStage('preprocessing');

    let compactPreview: string | null = null;
    try {
      compactPreview = await fileToCompactDataUrl(file);
    } catch {
      compactPreview = null;
    }

    setSavedIdSession({
      previewDataUrl: compactPreview,
      editableName: '',
      editableId: '',
      result: null,
      rawOcrText: '',
    });

    try {
      const output = await analyzeNationalIdImage(file, (update) => {
        setProgressStage(update.statusKey);
        setProgressPct(Math.round(update.progress * 100));
      });

      setSavedIdSession({
        previewDataUrl: compactPreview,
        editableName: output.result.extractedName ?? '',
        editableId: output.result.normalizedNationalId ?? '',
        result: output.result,
        rawOcrText: output.rawOcrText,
      });

      if (!output.result.isValid && output.result.errorMessage) {
        setErrorMsg(localizeError(output.result.errorMessage));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? localizeError(err.message) : t.idNotFoundError);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReParseManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      const parsed = await nationalIdApi.parse({
        nationalId: editableId,
        fullName: editableName,
      });
      setSavedIdSession({
        ...savedIdSession,
        editableId: parsed.normalizedNationalId,
        editableName: parsed.extractedName ?? editableName,
        result: parsed,
      });
      if (!parsed.isValid && parsed.errorMessage) {
        setErrorMsg(localizeError(parsed.errorMessage));
      }
    } catch (err: unknown) {
      const clientFallback = parseEgyptianNationalId(editableId, editableName, 'verified-input');
      if (
        typeof err === 'object' &&
        err !== null &&
        'response' in err &&
        (err as { response?: { data?: NationalIdResult } }).response?.data
      ) {
        const serverErr = (err as { response: { data: NationalIdResult } }).response.data;
        setSavedIdSession({ ...savedIdSession, result: serverErr });
        setErrorMsg(localizeError(serverErr.errorMessage));
      } else {
        setSavedIdSession({ ...savedIdSession, result: clientFallback });
        if (!clientFallback.isValid) {
          setErrorMsg(localizeError(clientFallback.errorMessage));
        }
      }
    }
  };

  const handleClear = () => {
    setErrorMsg(null);
    setShowRawOcr(false);
    clearIdSession();
  };

  const copyText = async (value: string, field: 'name' | 'id') => {
    if (!value) return;
    await navigator.clipboard.writeText(value);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 1500);
  };

  const hasContent = Boolean(previewDataUrl || editableName || editableId || result);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-5">
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const file = e.dataTransfer.files?.[0];
            if (file) void processFile(file);
          }}
          onClick={() => fileInputRef.current?.click()}
          className="cursor-pointer rounded-xl border-2 border-dashed border-[#CBD5E1] bg-white p-6 text-center transition hover:border-[#146C3B] hover:bg-slate-50/60"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void processFile(file);
              e.target.value = '';
            }}
          />
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#146C3B]/10 text-[#146C3B]">
            <Upload className="h-6 w-6" />
          </div>
          <p className="mt-3 text-sm font-semibold text-slate-800">{t.uploadDropTitle}</p>
          <p className="mt-1 text-xs text-slate-500">{t.uploadDropHint}</p>
        </div>

        {previewDataUrl && (
          <div className="overflow-hidden rounded-xl border border-[#DDE3EA] bg-white p-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-600">
              <FileImage className="h-4 w-4 text-[#146C3B]" />
              <span>{t.cardPreviewTitle}</span>
            </div>
            <img
              src={previewDataUrl}
              alt={t.cardPreviewTitle}
              className="max-h-64 w-full rounded-lg border border-slate-100 bg-slate-50 object-contain"
            />
          </div>
        )}
      </div>

      <div className="space-y-4 lg:col-span-7">
        {isProcessing && (
          <div className="rounded-xl border border-[#146C3B]/30 bg-white p-5">
            <div className="flex items-center gap-3 text-sm font-semibold text-[#146C3B]">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>{getStageLabel(progressStage)}</span>
            </div>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full bg-[#146C3B] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form
          onSubmit={handleReParseManual}
          className="space-y-4 rounded-xl border border-[#DDE3EA] bg-white p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <ScanText className="h-4 w-4 text-[#146C3B]" />
              <span>{t.extractedInfoTitle}</span>
            </div>
            <div className="flex items-center gap-2">
              {result?.isValid && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{t.validIdBadge}</span>
                </span>
              )}
              {hasContent && (
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={handleClear}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE3EA] bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t.clearCardBtn}</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                {t.extractedNameLabel}
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  dir="rtl"
                  value={editableName}
                  onChange={(e) =>
                    setSavedIdSession({ ...savedIdSession, editableName: e.target.value })
                  }
                  placeholder={t.extractedNamePlaceholder}
                  className="flex-1 rounded-lg border border-[#CBD5E1] bg-slate-50/50 px-3.5 py-2 text-base font-bold text-slate-900 focus:border-[#146C3B] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void copyText(editableName, 'name')}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DDE3EA] px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {copiedField === 'name' ? (
                    <Check className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  <span>{copiedField === 'name' ? t.copied : t.copyValue}</span>
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                {t.extractedIdLabel}
              </label>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  dir="ltr"
                  value={editableId}
                  onChange={(e) =>
                    setSavedIdSession({ ...savedIdSession, editableId: e.target.value })
                  }
                  placeholder="29708240101936"
                  className="min-w-[200px] flex-1 rounded-lg border border-[#CBD5E1] bg-slate-50/50 px-3.5 py-2 font-mono text-lg font-bold tracking-wider text-[#146C3B] focus:border-[#146C3B] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void copyText(editableId, 'id')}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DDE3EA] px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {copiedField === 'id' ? (
                    <Check className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  <span>{copiedField === 'id' ? t.copied : t.copyValue}</span>
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#146C3B] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#0E522C]"
                >
                  {t.verifyReParse}
                </button>
              </div>
            </div>
          </div>
        </form>

        {result?.isValid && result.breakdown && (
            <div className="space-y-4 rounded-xl border border-[#DDE3EA] bg-white p-5">
              <h3 className="text-sm font-bold text-slate-900">{t.embeddedMetadataTitle}</h3>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                  <div className="text-xs text-slate-500">{t.birthDate}</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-slate-900">
                    {result.birthDate}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                  <div className="text-xs text-slate-500">{t.age}</div>
                  <div className="mt-0.5 text-sm font-bold text-slate-900">
                    {result.age} {t.years}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                  <div className="text-xs text-slate-500">{t.governorate}</div>
                  <div className="mt-0.5 text-sm font-bold text-slate-900">
                    {language === 'ar' ? result.governorateArabic : result.governorateEnglish}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                  <div className="text-xs text-slate-500">{t.gender}</div>
                  <div className="mt-0.5 text-sm font-bold text-slate-900">
                    {language === 'ar' ? result.genderArabic : result.genderEnglish}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                  <div className="text-xs text-slate-500">{t.century}</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-slate-900">
                    {result.breakdown.centuryLabel}
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-2 text-xs font-semibold text-slate-600">{t.anatomyTitle}</div>
                <div className="flex flex-wrap gap-1.5" dir="ltr">
                  {[
                    { label: t.segCentury, val: result.breakdown.centuryCode, color: 'bg-sky-50 border-sky-200 text-sky-900' },
                    { label: t.segYear, val: result.breakdown.yearDigits, color: 'bg-indigo-50 border-indigo-200 text-indigo-900' },
                    { label: t.segMonth, val: result.breakdown.monthDigits, color: 'bg-indigo-50 border-indigo-200 text-indigo-900' },
                    { label: t.segDay, val: result.breakdown.dayDigits, color: 'bg-indigo-50 border-indigo-200 text-indigo-900' },
                    { label: t.segGov, val: result.breakdown.governorateCode, color: 'bg-amber-50 border-amber-200 text-amber-900' },
                    { label: t.segSerial, val: result.breakdown.serialDigits, color: 'bg-slate-100 border-slate-200 text-slate-800' },
                    { label: t.segGender, val: result.breakdown.genderDigit, color: 'bg-emerald-50 border-emerald-200 text-emerald-900' },
                    { label: t.segCheck, val: result.breakdown.checkDigit, color: 'bg-slate-100 border-slate-200 text-slate-800' },
                  ].map((seg) => (
                    <div
                      key={seg.label}
                      className={`rounded-md border px-2.5 py-1.5 text-center ${seg.color}`}
                    >
                      <div className="font-mono text-sm font-bold tracking-widest">{seg.val}</div>
                      <div className="text-[10px] font-medium opacity-80">{seg.label}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {rawOcrText && (
            <div className="rounded-xl border border-[#DDE3EA] bg-white p-4">
              <button
                type="button"
                onClick={() => setShowRawOcr((v) => !v)}
                className="text-xs font-semibold text-[#146C3B] hover:underline"
              >
                {t.rawOcrToggle}
              </button>
              {showRawOcr && (
                <pre className="mt-2 max-h-40 overflow-auto rounded-lg bg-slate-50 p-3 text-xs text-slate-700 whitespace-pre-wrap">
                  {rawOcrText}
                </pre>
              )}
            </div>
          )}
        </div>
    </div>
  );
}
