import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import {
  CheckCircle2,
  ExternalLink,
  Link2,
  Loader2,
  MapPin,
  Maximize2,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { locationsApi } from '../../api/client';
import { useUiStore } from '../../store/useUiStore';
import { translations } from '../../translations/translations';
import type { TraderLocation } from '../../types/api';
import { extractCoordinatesFromText, isLikelyHttpUrl } from './coordinateParser';

const EGYPT_DEFAULT_CENTER: [number, number] = [30.55, 31.1];

function createPinIcon(variant: 'default' | 'selected' | 'draft'): L.DivIcon {
  const fill =
    variant === 'selected' ? '#EA8A1A' : variant === 'draft' ? '#0284C7' : '#146C3B';
  const size = variant === 'default' ? 28 : 34;
  return L.divIcon({
    className: 'egic-map-pin',
    html: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill}" stroke="#ffffff" stroke-width="1.8" xmlns="http://www.w3.org/2000/svg"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"/></svg>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
    popupAnchor: [0, -size + 4],
  });
}

function MapController({
  locations,
  selectedLocation,
  focusTrigger,
  draftPoint,
  fitTrigger,
  enableMapClickPicker,
  onPickCoordinate,
  markerRefs,
}: {
  locations: TraderLocation[];
  selectedLocation: TraderLocation | null;
  focusTrigger: number;
  draftPoint: [number, number] | null;
  fitTrigger: number;
  enableMapClickPicker: boolean;
  onPickCoordinate: (lat: number, lng: number) => void;
  markerRefs: React.MutableRefObject<Record<number, L.Marker | null>>;
}) {
  const map = useMap();

  useMapEvents({
    click(e) {
      if (enableMapClickPicker) {
        onPickCoordinate(
          Number(e.latlng.lat.toFixed(6)),
          Number(e.latlng.lng.toFixed(6))
        );
      }
    },
  });

  useEffect(() => {
    if (!selectedLocation) return;
    map.flyTo([selectedLocation.latitude, selectedLocation.longitude], 14, {
      duration: 0.9,
    });

    const timer = window.setTimeout(() => {
      markerRefs.current[selectedLocation.id]?.openPopup();
    }, 120);
    return () => window.clearTimeout(timer);
  }, [selectedLocation, focusTrigger, map, markerRefs]);

  useEffect(() => {
    if (!draftPoint) return;
    map.flyTo(draftPoint, Math.max(map.getZoom(), 13), { duration: 0.7 });
  }, [draftPoint, map]);

  useEffect(() => {
    if (locations.length === 0 || fitTrigger === 0) return;
    const bounds = L.latLngBounds(locations.map((loc) => [loc.latitude, loc.longitude]));
    map.fitBounds(bounds, { padding: [36, 36], maxZoom: 12 });
  }, [fitTrigger, locations, map]);

  return null;
}

export function LocationsMapPage() {
  const language = useUiStore((s) => s.language);
  const selectedId = useUiStore((s) => s.selectedLocationId);
  const searchQuery = useUiStore((s) => s.locationSearchQuery);
  const setSelectedId = useUiStore((s) => s.setSelectedLocationId);
  const setSearchQuery = useUiStore((s) => s.setLocationSearchQuery);
  const t = translations[language];

  const [locations, setLocations] = useState<TraderLocation[]>([]);
  const [fitTrigger, setFitTrigger] = useState(0);
  const [focusTrigger, setFocusTrigger] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [shopName, setShopName] = useState('');
  const [salCodeRaw, setSalCodeRaw] = useState('');
  const [linkOrPairInput, setLinkOrPairInput] = useState('');
  const [latInput, setLatInput] = useState('');
  const [lngInput, setLngInput] = useState('');
  const [isResolvingUrl, setIsResolvingUrl] = useState(false);
  const [isSavingLocation, setIsSavingLocation] = useState(false);
  const [extractFeedback, setExtractFeedback] = useState<{
    kind: 'ok' | 'err';
    msg: string;
  } | null>(null);

  const markerRefs = useRef<Record<number, L.Marker | null>>({});
  const listItemRefs = useRef<Record<number, HTMLDivElement | null>>({});

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    locationsApi
      .getAll()
      .then((data) => {
        if (!active) return;
        setLocations(data);
        const currentSelected = useUiStore.getState().selectedLocationId;
        if (currentSelected === null || !data.some((l) => l.id === currentSelected)) {
          if (currentSelected !== null) {
            setSelectedId(null);
          }
          setFitTrigger((n) => n + 1);
        }
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load trader locations.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [setSelectedId]);

  const filteredLocations = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    if (!term) return locations;
    return locations.filter(
      (loc) =>
        loc.shopName.toLowerCase().includes(term) || String(loc.salCode).includes(term)
    );
  }, [locations, searchQuery]);

  const selectedLocation = useMemo(
    () => locations.find((loc) => loc.id === selectedId) ?? null,
    [locations, selectedId]
  );

  const parsedLat = Number(latInput);
  const parsedLng = Number(lngInput);
  const hasValidCoords =
    latInput.trim() !== '' &&
    lngInput.trim() !== '' &&
    Number.isFinite(parsedLat) &&
    Number.isFinite(parsedLng) &&
    parsedLat >= -90 &&
    parsedLat <= 90 &&
    parsedLng >= -180 &&
    parsedLng <= 180;

  const draftPoint: [number, number] | null =
    showAddForm && hasValidCoords ? [parsedLat, parsedLng] : null;

  const handleLinkInputChange = (val: string) => {
    setLinkOrPairInput(val);
    setExtractFeedback(null);

    const direct = extractCoordinatesFromText(val);
    if (direct) {
      setLatInput(String(direct.latitude));
      setLngInput(String(direct.longitude));
      setExtractFeedback({ kind: 'ok', msg: t.coordsExtractedSuccess });
    }
  };

  const handleExtractFromLink = async () => {
    const trimmed = linkOrPairInput.trim();
    if (!trimmed) return;

    const direct = extractCoordinatesFromText(trimmed);
    if (direct) {
      setLatInput(String(direct.latitude));
      setLngInput(String(direct.longitude));
      setExtractFeedback({ kind: 'ok', msg: t.coordsExtractedSuccess });
      return;
    }

    if (!isLikelyHttpUrl(trimmed)) {
      setExtractFeedback({ kind: 'err', msg: t.coordsExtractError });
      return;
    }

    setIsResolvingUrl(true);
    setExtractFeedback(null);
    try {
      const resolved = await locationsApi.resolveUrl(trimmed);
      setLatInput(String(resolved.latitude));
      setLngInput(String(resolved.longitude));
      setExtractFeedback({ kind: 'ok', msg: t.coordsExtractedSuccess });
    } catch {
      setExtractFeedback({ kind: 'err', msg: t.coordsExtractError });
    } finally {
      setIsResolvingUrl(false);
    }
  };

  const handleSaveNewLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (shopName.trim().length < 2 || !hasValidCoords) {
      setExtractFeedback({ kind: 'err', msg: t.locationValidationError });
      return;
    }

    const salNum = salCodeRaw.trim() ? Number(salCodeRaw.trim()) : undefined;
    setIsSavingLocation(true);
    setError(null);
    try {
      const created = await locationsApi.create({
        shopName: shopName.trim(),
        salCode: salNum && salNum > 0 ? Math.floor(salNum) : undefined,
        latitude: parsedLat,
        longitude: parsedLng,
      });

      setLocations((prev) => [...prev, created].sort((a, b) => a.salCode - b.salCode));
      setSelectedId(created.id);
      setShopName('');
      setSalCodeRaw('');
      setLinkOrPairInput('');
      setLatInput('');
      setLngInput('');
      setExtractFeedback(null);
      setShowAddForm(false);
    } catch (err) {
      setExtractFeedback({
        kind: 'err',
        msg: err instanceof Error ? err.message : t.locationValidationError,
      });
    } finally {
      setIsSavingLocation(false);
    }
  };

  const handleDeleteLocation = async (id: number) => {
    const previous = locations;
    setLocations((prev) => prev.filter((l) => l.id !== id));
    if (selectedId === id) {
      setSelectedId(null);
    }
    try {
      await locationsApi.delete(id);
    } catch (err) {
      setLocations(previous);
      setError(err instanceof Error ? err.message : 'Failed to delete location.');
    }
  };

  const handleSelectFromMap = (loc: TraderLocation) => {
    setSelectedId(loc.id);
    const listItem = listItemRefs.current[loc.id];
    if (listItem) {
      listItem.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#DDE3EA] bg-white p-5 sm:flex-row sm:items-center">
        <h2 className="text-xl font-bold text-slate-900">{t.mapHeading}</h2>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowAddForm((v) => !v);
              setExtractFeedback(null);
            }}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#146C3B] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#0E522C]"
          >
            {showAddForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            <span>{showAddForm ? t.cancelBtn : t.addLocationToggleBtn}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedId(null);
              setFitTrigger((n) => n + 1);
            }}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#146C3B] bg-[#F1F8F4] px-3.5 py-2 text-xs font-semibold text-[#146C3B] transition hover:bg-[#146C3B] hover:text-white"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span>
              {t.showAllLocations} ({locations.length})
            </span>
          </button>
        </div>
      </div>

      {showAddForm && (
        <form
          onSubmit={(e) => void handleSaveNewLocation(e)}
          className="space-y-3.5 rounded-xl border border-[#146C3B]/30 bg-white p-5 shadow-xs"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <MapPin className="h-4 w-4 text-[#146C3B]" />
            <span>{t.addLocationCardTitle}</span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-8">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                {t.locationNameLabel}
              </label>
              <input
                type="text"
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                placeholder={t.locationNamePlaceholder}
                className="w-full rounded-lg border border-[#CBD5E1] bg-slate-50/40 px-3 py-2 text-sm text-slate-900 focus:border-[#146C3B] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                {t.locationSalCodeLabel}
              </label>
              <input
                type="number"
                min={1}
                step={1}
                value={salCodeRaw}
                onChange={(e) => setSalCodeRaw(e.target.value)}
                placeholder={t.locationSalCodePlaceholder}
                className="w-full rounded-lg border border-[#CBD5E1] bg-slate-50/40 px-3 py-2 font-mono text-sm text-slate-900 focus:border-[#146C3B] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="sm:col-span-12">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                {t.mapLinkOrCoordsLabel}
              </label>
              <div className="flex flex-wrap gap-2">
                <div className="relative min-w-[220px] flex-1">
                  <Link2 className="pointer-events-none absolute top-2.5 start-3 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    dir="ltr"
                    value={linkOrPairInput}
                    onChange={(e) => handleLinkInputChange(e.target.value)}
                    placeholder={t.mapLinkOrCoordsPlaceholder}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-slate-50/40 py-2 pe-3 ps-9 text-xs text-slate-900 focus:border-[#146C3B] focus:bg-white focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  disabled={!linkOrPairInput.trim() || isResolvingUrl}
                  onClick={() => void handleExtractFromLink()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#146C3B] bg-[#F1F8F4] px-3.5 py-2 text-xs font-semibold text-[#146C3B] transition hover:bg-[#146C3B] hover:text-white disabled:opacity-45"
                >
                  {isResolvingUrl && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{isResolvingUrl ? t.extractingCoords : t.extractCoordsBtn}</span>
                </button>
              </div>
            </div>

            <div className="sm:col-span-6">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                {t.latitudeLabel}
              </label>
              <input
                type="number"
                step="any"
                dir="ltr"
                value={latInput}
                onChange={(e) => setLatInput(e.target.value)}
                placeholder="30.044420"
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-[#146C3B] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-6">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                {t.longitudeLabel}
              </label>
              <input
                type="number"
                step="any"
                dir="ltr"
                value={lngInput}
                onChange={(e) => setLngInput(e.target.value)}
                placeholder="31.235712"
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-[#146C3B] focus:outline-none"
              />
            </div>
          </div>

          {extractFeedback && (
            <div
              className={`flex items-center gap-1.5 text-xs font-medium ${
                extractFeedback.kind === 'ok' ? 'text-emerald-700' : 'text-red-600'
              }`}
            >
              {extractFeedback.kind === 'ok' && <CheckCircle2 className="h-4 w-4 shrink-0" />}
              <span>{extractFeedback.msg}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs text-slate-500">{t.mapClickHint}</span>
            <button
              type="submit"
              disabled={isSavingLocation}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#146C3B] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#0E522C] disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>{t.saveLocationBtn}</span>
            </button>
          </div>
        </form>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="overflow-hidden rounded-xl border border-[#DDE3EA] bg-white lg:col-span-8">
          <div className="h-[380px] w-full sm:h-[500px] lg:h-[580px]">
            <MapContainer
              center={EGYPT_DEFAULT_CENTER}
              zoom={7}
              scrollWheelZoom
              className="z-0 h-full w-full"
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <MapController
                locations={filteredLocations}
                selectedLocation={selectedLocation}
                focusTrigger={focusTrigger}
                draftPoint={draftPoint}
                fitTrigger={fitTrigger}
                enableMapClickPicker={showAddForm}
                onPickCoordinate={(lat, lng) => {
                  setLatInput(String(lat));
                  setLngInput(String(lng));
                  setExtractFeedback({ kind: 'ok', msg: t.coordsExtractedSuccess });
                }}
                markerRefs={markerRefs}
              />
              {draftPoint && (
                <Marker position={draftPoint} icon={createPinIcon('draft')} />
              )}
              {filteredLocations.map((loc) => {
                const isSelected = loc.id === selectedId;
                return (
                  <Marker
                    key={loc.id}
                    position={[loc.latitude, loc.longitude]}
                    icon={createPinIcon(isSelected ? 'selected' : 'default')}
                    ref={(ref) => {
                      markerRefs.current[loc.id] = ref;
                    }}
                    eventHandlers={{
                      click: () => handleSelectFromMap(loc),
                    }}
                  >
                    <Popup>
                      <div className="min-w-[190px] space-y-1.5 font-sans">
                        <div className="font-mono text-xs font-semibold text-[#146C3B]">
                          {t.salCodeLabel}: {loc.salCode}
                        </div>
                        <div dir="rtl" className="text-sm font-bold text-slate-900">
                          {loc.shopName}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {loc.latitude.toFixed(5)}, {loc.longitude.toFixed(5)}
                        </div>
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${loc.latitude},${loc.longitude}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 pt-1 text-xs font-semibold text-[#146C3B] hover:underline"
                        >
                          <span>{t.openInGoogleMaps}</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </Popup>
                  </Marker>
                );
              })}
            </MapContainer>
          </div>
        </div>

        <aside className="flex h-[420px] flex-col rounded-xl border border-[#DDE3EA] bg-white lg:col-span-4 lg:h-[580px]">
          <div className="border-b border-slate-100 p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{t.tradersDirectory}</h3>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                {filteredLocations.length}
              </span>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 start-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchLocationsPlaceholder}
                className="w-full rounded-lg border border-[#CBD5E1] bg-slate-50/50 py-2 pe-3 ps-9 text-sm text-slate-900 focus:border-[#146C3B] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="flex-1 space-y-1.5 overflow-y-auto p-2.5">
            {isLoading ? (
              <div className="p-6 text-center text-sm text-slate-500">{t.loadingLocations}</div>
            ) : filteredLocations.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">{t.noLocationsMatch}</div>
            ) : (
              filteredLocations.map((loc) => {
                const active = loc.id === selectedId;
                return (
                  <div
                    key={loc.id}
                    ref={(el) => {
                      listItemRefs.current[loc.id] = el;
                    }}
                    className={`flex items-start justify-between gap-2 rounded-lg border p-3 transition ${
                      active
                        ? 'border-[#EA8A1A] bg-amber-50/60 shadow-xs'
                        : 'border-slate-100 bg-white hover:border-[#146C3B]/40 hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(loc.id);
                        setFocusTrigger((n) => n + 1);
                      }}
                      className="flex min-w-0 flex-1 items-start gap-2.5 text-start"
                    >
                      <MapPin
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          active ? 'text-[#EA8A1A]' : 'text-[#146C3B]'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                            #{loc.salCode}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400">
                            {loc.latitude.toFixed(3)}, {loc.longitude.toFixed(3)}
                          </span>
                        </div>
                        <div dir="rtl" className="mt-1 truncate text-sm font-bold text-slate-900">
                          {loc.shopName}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleDeleteLocation(loc.id)}
                      aria-label={`Delete ${loc.shopName}`}
                      className="shrink-0 rounded p-1 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
