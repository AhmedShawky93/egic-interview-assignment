import { useEffect, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  AlertCircle,
  BookmarkPlus,
  CarFront,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  PackagePlus,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useCarsStore } from '../../store/useCarsStore';
import { useUiStore } from '../../store/useUiStore';
import { translations } from '../../translations/translations';
import type {
  Car,
  CatalogItem,
  CreateCatalogItemInput,
  CreateProductInput,
  Product,
} from '../../types/api';
import { EgyptianPlateBadge, EgyptianPlateBuilder } from './EgyptianLicensePlate';

type DragItemPayload =
  | { kind: 'catalog'; product: CreateProductInput }
  | { kind: 'custom'; product: CreateProductInput };

function formatCurrency(value: number) {
  return value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function toSlotsFromPlate(
  plateLetters: string | null,
  plateNumbers: string | null
): { letters: string[]; numbers: string[] } {
  const letters = (plateLetters ?? '').replace(/\s+/g, '').split('').filter(Boolean);
  const numbers = (plateNumbers ?? '').replace(/\s+/g, '').split('').filter(Boolean);
  return {
    letters: letters.length > 0 ? letters : ['', '', ''],
    numbers: numbers.length > 0 ? numbers : ['', '', '', ''],
  };
}

function DraggableCatalogCard({
  item,
  displayName,
  secondaryName,
  qtyShort,
  currencyUnit,
  quickAddLabel,
  disabled,
  onQuickAdd,
  onDeleteCatalogItem,
}: {
  item: CatalogItem;
  displayName: string;
  secondaryName: string;
  qtyShort: string;
  currencyUnit: string;
  quickAddLabel: string;
  disabled: boolean;
  onQuickAdd: (product: CreateProductInput) => void;
  onDeleteCatalogItem: () => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `catalog-${item.id}`,
    data: {
      kind: 'catalog',
      product: { name: displayName, quantity: item.defaultQuantity, unitPrice: item.unitPrice },
    } satisfies DragItemPayload,
  });

  return (
    <div
      ref={setNodeRef}
      className={`group flex items-center justify-between gap-2 rounded-lg border bg-white p-3 transition-colors ${
        isDragging
          ? 'border-[#146C3B] opacity-45 shadow-sm'
          : 'border-[#DDE3EA] hover:border-[#146C3B]/50'
      }`}
    >
      <div
        {...listeners}
        {...attributes}
        className="flex min-w-0 flex-1 cursor-grab items-center gap-2.5 active:cursor-grabbing"
      >
        <GripVertical className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-[#146C3B]" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-slate-800">{displayName}</div>
          <div className="truncate text-[11px] text-slate-400">{secondaryName}</div>
          <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
            <span>
              {qtyShort}: {item.defaultQuantity}
            </span>
            <span>•</span>
            <span className="font-mono font-medium text-slate-700" dir="ltr">
              {formatCurrency(item.unitPrice)} {currencyUnit}
            </span>
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          disabled={disabled}
          onClick={() =>
            onQuickAdd({
              name: displayName,
              quantity: item.defaultQuantity,
              unitPrice: item.unitPrice,
            })
          }
          title={quickAddLabel}
          className="inline-flex items-center gap-1 rounded-md border border-[#DDE3EA] bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-[#146C3B] transition hover:border-[#146C3B] hover:bg-[#146C3B] hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{quickAddLabel}</span>
        </button>
        <button
          type="button"
          onClick={onDeleteCatalogItem}
          aria-label={`Delete ${displayName} from quick list`}
          className="rounded-md p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function DraggableCustomProductBuilder({
  selectedCarId,
  onQuickAddToCar,
  onSaveToCatalog,
}: {
  selectedCarId: number | null;
  onQuickAddToCar: (product: CreateProductInput) => void;
  onSaveToCatalog: (item: CreateCatalogItemInput) => Promise<boolean>;
}) {
  const language = useUiStore((s) => s.language);
  const t = translations[language];

  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [qtyRaw, setQtyRaw] = useState('1');
  const [priceRaw, setPriceRaw] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const parsedQty = Number(qtyRaw);
  const parsedPrice = Number(priceRaw);
  const hasPositiveNumbers =
    Number.isInteger(parsedQty) &&
    parsedQty >= 1 &&
    Number.isFinite(parsedPrice) &&
    parsedPrice > 0;

  const activeName =
    language === 'ar'
      ? nameAr.trim() || nameEn.trim()
      : nameEn.trim() || nameAr.trim();

  const canAddToCar = activeName.length > 0 && hasPositiveNumbers;
  const canSaveToCatalog =
    nameAr.trim().length > 0 && nameEn.trim().length > 0 && hasPositiveNumbers;

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: 'custom-product-card',
    disabled: !canAddToCar,
    data: {
      kind: 'custom',
      product: {
        name: activeName,
        quantity: parsedQty || 1,
        unitPrice: parsedPrice || 0,
      },
    } satisfies DragItemPayload,
  });

  const resetForm = () => {
    setNameAr('');
    setNameEn('');
    setQtyRaw('1');
    setPriceRaw('');
    setLocalError(null);
  };

  const handleSaveCatalogClick = async () => {
    if (!canSaveToCatalog) {
      setLocalError(t.catalogValidationError);
      return;
    }
    setLocalError(null);
    setIsSaving(true);
    try {
      const ok = await onSaveToCatalog({
        nameAr: nameAr.trim(),
        nameEn: nameEn.trim(),
        defaultQuantity: parsedQty,
        unitPrice: parsedPrice,
      });
      if (ok) {
        resetForm();
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddToCarClick = () => {
    if (!canAddToCar) {
      setLocalError(t.positiveValidationError);
      return;
    }
    onQuickAddToCar({
      name: activeName,
      quantity: parsedQty,
      unitPrice: parsedPrice,
    });
    resetForm();
  };

  return (
    <div
      ref={setNodeRef}
      className={`rounded-lg border-2 border-dashed p-3.5 transition-colors ${
        isDragging
          ? 'border-[#EA8A1A] bg-amber-50/60 opacity-50'
          : canAddToCar
          ? 'border-[#146C3B]/60 bg-[#F1F8F4]'
          : 'border-[#CBD5E1] bg-slate-50/70'
      }`}
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <PackagePlus className="h-4 w-4 text-[#146C3B]" />
          <span>{t.customProductTitle}</span>
        </div>
        {canAddToCar && (
          <div
            {...listeners}
            {...attributes}
            className="inline-flex cursor-grab items-center gap-1 rounded bg-[#146C3B] px-2.5 py-1 text-xs font-medium text-white active:cursor-grabbing"
          >
            <GripVertical className="h-3.5 w-3.5" />
            <span>{t.dragCustomHint}</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
        <div className="sm:col-span-6">
          <label className="mb-1 block text-xs font-medium text-slate-600">
            {t.productNameArLabel}
          </label>
          <input
            type="text"
            dir="rtl"
            value={nameAr}
            onChange={(e) => {
              setNameAr(e.target.value);
              setLocalError(null);
            }}
            placeholder={t.customProductPlaceholderAr}
            className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-[#146C3B] focus:outline-none"
          />
        </div>
        <div className="sm:col-span-6">
          <label className="mb-1 block text-xs font-medium text-slate-600">
            {t.productNameEnLabel}
          </label>
          <input
            type="text"
            dir="ltr"
            value={nameEn}
            onChange={(e) => {
              setNameEn(e.target.value);
              setLocalError(null);
            }}
            placeholder={t.customProductPlaceholderEn}
            className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-[#146C3B] focus:outline-none"
          />
        </div>
        <div className="sm:col-span-6">
          <label className="mb-1 block text-xs font-medium text-slate-600">
            {t.quantityLabel}
          </label>
          <input
            type="number"
            min={1}
            step={1}
            value={qtyRaw}
            onChange={(e) => {
              setQtyRaw(e.target.value);
              setLocalError(null);
            }}
            className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-mono text-sm text-slate-900 focus:border-[#146C3B] focus:outline-none"
          />
        </div>
        <div className="sm:col-span-6">
          <label className="mb-1 block text-xs font-medium text-slate-600">
            {t.unitPriceLabel}
          </label>
          <input
            type="number"
            min={0.01}
            step={0.01}
            value={priceRaw}
            onChange={(e) => {
              setPriceRaw(e.target.value);
              setLocalError(null);
            }}
            placeholder="850"
            className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-mono text-sm text-slate-900 focus:border-[#146C3B] focus:outline-none"
          />
        </div>
      </div>

      {localError && <p className="mt-2 text-xs font-medium text-red-600">{localError}</p>}

      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          disabled={!canSaveToCatalog || isSaving}
          onClick={() => void handleSaveCatalogClick()}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#146C3B] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#0E522C] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <BookmarkPlus className="h-3.5 w-3.5" />
          <span>{t.saveToCatalogBtn}</span>
        </button>

        <button
          type="button"
          disabled={!selectedCarId || !canAddToCar}
          onClick={handleAddToCarClick}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#146C3B] bg-white px-3 py-1.5 text-xs font-semibold text-[#146C3B] transition hover:bg-[#146C3B] hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{t.addToSelectedCar}</span>
        </button>
      </div>
    </div>
  );
}

function ProductRow({
  product,
  currencyUnit,
  onUpdate,
  onDelete,
}: {
  product: Product;
  currencyUnit: string;
  onUpdate: (quantity: number, unitPrice: number) => void;
  onDelete: () => void;
}) {
  const [qtyInput, setQtyInput] = useState(String(product.quantity));
  const [priceInput, setPriceInput] = useState(String(product.unitPrice));
  const [rowError, setRowError] = useState<string | null>(null);

  useEffect(() => {
    setQtyInput(String(product.quantity));
    setPriceInput(String(product.unitPrice));
  }, [product.quantity, product.unitPrice]);

  const handleChange = (nextQtyStr: string, nextPriceStr: string) => {
    setQtyInput(nextQtyStr);
    setPriceInput(nextPriceStr);

    const q = Number(nextQtyStr);
    const p = Number(nextPriceStr);
    if (!Number.isInteger(q) || q <= 0 || !Number.isFinite(p) || p <= 0) {
      setRowError('> 0');
      return;
    }

    setRowError(null);
    onUpdate(q, p);
  };

  return (
    <tr className="border-t border-slate-100 hover:bg-slate-50/70">
      <td className="px-3 py-2.5 text-sm font-medium text-slate-800">{product.name}</td>
      <td className="px-3 py-2.5">
        <input
          type="number"
          min={1}
          step={1}
          aria-label={`Quantity for ${product.name}`}
          value={qtyInput}
          onChange={(e) => handleChange(e.target.value, priceInput)}
          className={`w-20 rounded border px-2 py-1 font-mono text-sm focus:outline-none ${
            rowError
              ? 'border-red-400 bg-red-50 text-red-700'
              : 'border-[#CBD5E1] bg-white text-slate-900 focus:border-[#146C3B]'
          }`}
        />
      </td>
      <td className="px-3 py-2.5">
        <input
          type="number"
          min={0.01}
          step={0.01}
          aria-label={`Unit price for ${product.name}`}
          value={priceInput}
          onChange={(e) => handleChange(qtyInput, e.target.value)}
          className={`w-28 rounded border px-2 py-1 font-mono text-sm focus:outline-none ${
            rowError
              ? 'border-red-400 bg-red-50 text-red-700'
              : 'border-[#CBD5E1] bg-white text-slate-900 focus:border-[#146C3B]'
          }`}
        />
      </td>
      <td
        className="px-3 py-2.5 font-mono text-sm font-semibold text-slate-900 tabular-nums"
        dir="ltr"
      >
        {formatCurrency(product.subtotal)} {currencyUnit}
      </td>
      <td className="px-3 py-2.5 text-end">
        <button
          type="button"
          onClick={onDelete}
          aria-label={`Delete ${product.name}`}
          className="rounded p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </td>
    </tr>
  );
}

function DroppableCarCard({
  car,
  isExpanded,
  onToggle,
  onUpdatePlate,
  onDeleteCar,
  onUpdateProduct,
  onDeleteProduct,
}: {
  car: Car;
  isExpanded: boolean;
  onToggle: () => void;
  onUpdatePlate: (plateLetters: string, plateNumbers: string) => Promise<boolean>;
  onDeleteCar: () => void;
  onUpdateProduct: (productId: number, qty: number, price: number) => void;
  onDeleteProduct: (productId: number) => void;
}) {
  const language = useUiStore((s) => s.language);
  const t = translations[language];
  const { setNodeRef, isOver } = useDroppable({ id: `car-drop-${car.id}`, data: { carId: car.id } });

  const [isEditingPlate, setIsEditingPlate] = useState(false);
  const [editLetters, setEditLetters] = useState<string[]>(['', '', '']);
  const [editNumbers, setEditNumbers] = useState<string[]>(['', '', '', '']);
  const [plateError, setPlateError] = useState<string | null>(null);

  const CollapsedChevron = language === 'ar' ? ChevronLeft : ChevronRight;

  const openPlateEditor = () => {
    const initial = toSlotsFromPlate(car.plateLetters, car.plateNumbers);
    setEditLetters(initial.letters);
    setEditNumbers(initial.numbers);
    setPlateError(null);
    setIsEditingPlate(true);
  };

  const handleSavePlate = async () => {
    const lettersJoined = editLetters.filter(Boolean).join(' ');
    const numbersJoined = editNumbers.filter(Boolean).join('');
    if (!lettersJoined || !numbersJoined) {
      setPlateError(t.plateValidationError);
      return;
    }
    const ok = await onUpdatePlate(lettersJoined, numbersJoined);
    if (ok) {
      setIsEditingPlate(false);
      setPlateError(null);
    }
  };

  return (
    <div
      ref={setNodeRef}
      className={`overflow-hidden rounded-xl border transition-all ${
        isOver
          ? 'border-2 border-[#EA8A1A] bg-amber-50/40 shadow-md'
          : isExpanded
          ? 'border-[#146C3B] bg-white shadow-sm'
          : 'border-[#DDE3EA] bg-white hover:border-slate-300'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onToggle}
            className="flex min-w-0 items-center gap-3 text-start"
          >
            {isExpanded ? (
              <ChevronDown className="h-5 w-5 shrink-0 text-[#146C3B]" />
            ) : (
              <CollapsedChevron className="h-5 w-5 shrink-0 text-slate-400" />
            )}
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#146C3B]/10 text-[#146C3B]">
              <CarFront className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-base font-bold text-slate-900">{car.name}</h3>
              <p className="text-xs text-slate-500">
                {car.products.length} {t.itemsCount}
              </p>
            </div>
          </button>

          {car.plateLetters && car.plateNumbers ? (
            <div className="flex items-center gap-1.5">
              <EgyptianPlateBadge
                plateLetters={car.plateLetters}
                plateNumbers={car.plateNumbers}
              />
              <button
                type="button"
                onClick={openPlateEditor}
                title={t.editPlateBtn}
                className="rounded p-1 text-slate-400 transition hover:bg-slate-100 hover:text-[#146C3B]"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={openPlateEditor}
              className="inline-flex items-center gap-1 rounded-md border border-dashed border-[#0077C8]/50 bg-sky-50/50 px-2 py-1 text-[11px] font-semibold text-[#0077C8] hover:bg-sky-50"
            >
              <Plus className="h-3 w-3" />
              <span>{t.addPlateBtn}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-3">
          {isOver && (
            <span className="rounded-full bg-[#EA8A1A] px-2.5 py-0.5 text-xs font-semibold text-white">
              {t.dropHereHint}
            </span>
          )}
          <div className="text-end">
            <div className="text-[11px] font-medium text-slate-500">{t.carTotal}</div>
            <div className="font-mono text-base font-bold text-[#146C3B] tabular-nums" dir="ltr">
              {formatCurrency(car.totalPrice)} {t.currencyUnit}
            </div>
          </div>
          <button
            type="button"
            onClick={onDeleteCar}
            aria-label={`Remove ${car.name}`}
            className="rounded-md p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {isEditingPlate && (
        <div className="border-t border-slate-100 bg-slate-50/70 p-4">
          <EgyptianPlateBuilder
            letterSlots={editLetters}
            numberSlots={editNumbers}
            onChangeLetters={(slots) => {
              setEditLetters(slots);
              setPlateError(null);
            }}
            onChangeNumbers={(slots) => {
              setEditNumbers(slots);
              setPlateError(null);
            }}
            numbersLabel={t.plateNumbersControl}
            lettersLabel={t.plateLettersControl}
          />
          {plateError && <p className="mt-2 text-center text-xs font-medium text-red-600">{plateError}</p>}
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsEditingPlate(false)}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {t.cancelBtn}
            </button>
            <button
              type="button"
              onClick={() => void handleSavePlate()}
              className="rounded-md bg-[#146C3B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0E522C]"
            >
              {t.savePlateBtn}
            </button>
          </div>
        </div>
      )}

      {isExpanded && (
        <div className="border-t border-slate-100 bg-slate-50/40">
          {car.products.length === 0 ? (
            <div className="px-4 py-6 text-center text-sm text-slate-500">{t.noProductsYet}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] text-start">
                <thead>
                  <tr className="bg-slate-100/80 text-xs font-semibold text-slate-600">
                    <th className="px-3 py-2 text-start">{t.colProductName}</th>
                    <th className="px-3 py-2 text-start">{t.colQuantity}</th>
                    <th className="px-3 py-2 text-start">{t.colUnitPrice}</th>
                    <th className="px-3 py-2 text-start">{t.colSubtotal}</th>
                    <th className="px-3 py-2 text-end">{t.colActions}</th>
                  </tr>
                </thead>
                <tbody className="bg-white">
                  {car.products.map((product) => (
                    <ProductRow
                      key={product.id}
                      product={product}
                      currencyUnit={t.currencyUnit}
                      onUpdate={(qty, price) => onUpdateProduct(product.id, qty, price)}
                      onDelete={() => onDeleteProduct(product.id)}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function CarsProductsPage() {
  const language = useUiStore((s) => s.language);
  const t = translations[language];

  const {
    cars,
    catalogItems,
    selectedCarId,
    isLoading,
    isCatalogLoading,
    error,
    fetchCars,
    fetchCatalog,
    addCatalogItem,
    deleteCatalogItem,
    selectCar,
    addCar,
    updateCar,
    deleteCar,
    addProductToCar,
    updateProductInline,
    deleteProduct,
    clearError,
  } = useCarsStore();

  const [newCarName, setNewCarName] = useState('');
  const [plateLetters, setPlateLetters] = useState<string[]>(['', '', '']);
  const [plateNumbers, setPlateNumbers] = useState<string[]>(['', '', '', '']);
  const [carFormError, setCarFormError] = useState<string | null>(null);
  const [activeDrag, setActiveDrag] = useState<CreateProductInput | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } })
  );

  useEffect(() => {
    void fetchCars();
    void fetchCatalog();
  }, [fetchCars, fetchCatalog]);

  const handleDragStart = (event: DragStartEvent) => {
    const payload = event.active.data.current as DragItemPayload | undefined;
    if (payload?.product) {
      setActiveDrag(payload.product);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDrag(null);
    const { active, over } = event;
    if (!over) return;

    const overData = over.data.current as { carId?: number } | undefined;
    const payload = active.data.current as DragItemPayload | undefined;
    if (overData?.carId && payload?.product) {
      void addProductToCar(overData.carId, payload.product);
    }
  };

  const handleAddCarSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newCarName.trim();
    const lettersJoined = plateLetters.filter(Boolean).join(' ');
    const numbersJoined = plateNumbers.filter(Boolean).join('');

    if (trimmedName.length < 2 || !lettersJoined || !numbersJoined) {
      setCarFormError(t.plateValidationError);
      return;
    }

    setCarFormError(null);
    const ok = await addCar({
      name: trimmedName,
      plateLetters: lettersJoined,
      plateNumbers: numbersJoined,
    });

    if (ok) {
      setNewCarName('');
      setPlateLetters(['', '', '']);
      setPlateNumbers(['', '', '', '']);
    }
  };

  const activeCar = cars.find((c) => c.id === selectedCarId) ?? cars[0] ?? null;
  const fleetTotal = cars.reduce((sum, car) => sum + car.totalPrice, 0);

  return (
    <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
      <div className="space-y-5">
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#DDE3EA] bg-white p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-xl font-bold text-slate-900">{t.carsHeading}</h2>
            <p className="mt-1 text-sm text-slate-600">{t.carsSubheading}</p>
          </div>
          <div className="shrink-0 rounded-lg border border-[#146C3B]/20 bg-[#F1F8F4] px-4 py-2 text-end">
            <div className="text-xs font-medium text-slate-600">{t.fleetTotal}</div>
            <div className="font-mono text-lg font-bold text-[#146C3B] tabular-nums" dir="ltr">
              {formatCurrency(fleetTotal)} {t.currencyUnit}
            </div>
          </div>
        </div>

        {error && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button type="button" onClick={clearError} className="text-xs font-semibold underline">
              {t.dismiss}
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <aside className="space-y-4 lg:col-span-5">
            <div className="rounded-xl border border-[#DDE3EA] bg-white p-4">
              <h3 className="text-sm font-bold text-slate-900">{t.partsCatalogTitle}</h3>
              <p className="mt-0.5 text-xs text-slate-500">{t.partsCatalogHint}</p>

              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-[#146C3B]/20 bg-[#F1F8F4] px-3 py-1.5 text-xs">
                <span className="font-medium text-slate-600">{t.activeCarLabel}</span>
                <span className="font-bold text-[#146C3B]">
                  {activeCar ? activeCar.name : t.noCarSelected}
                </span>
              </div>

              <div className="mt-3 space-y-2.5">
                <DraggableCustomProductBuilder
                  selectedCarId={activeCar?.id ?? null}
                  onQuickAddToCar={(product) => {
                    if (activeCar) void addProductToCar(activeCar.id, product);
                  }}
                  onSaveToCatalog={addCatalogItem}
                />

                {isCatalogLoading && catalogItems.length === 0 ? (
                  <div className="rounded-lg border border-slate-100 p-4 text-center text-xs text-slate-500">
                    {t.loadingCatalog}
                  </div>
                ) : catalogItems.length === 0 ? (
                  <div className="rounded-lg border border-slate-100 p-4 text-center text-xs text-slate-500">
                    {t.emptyCatalog}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
                    {catalogItems.map((item) => {
                      const primary = language === 'ar' ? item.nameAr : item.nameEn;
                      const secondary = language === 'ar' ? item.nameEn : item.nameAr;
                      return (
                        <DraggableCatalogCard
                          key={item.id}
                          item={item}
                          displayName={primary}
                          secondaryName={secondary}
                          qtyShort={t.qtyShort}
                          currencyUnit={t.currencyUnit}
                          quickAddLabel={t.quickAdd}
                          disabled={!activeCar}
                          onQuickAdd={(product) => {
                            if (activeCar) void addProductToCar(activeCar.id, product);
                          }}
                          onDeleteCatalogItem={() => void deleteCatalogItem(item.id)}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </aside>

          <section className="space-y-4 lg:col-span-7">
            <form
              onSubmit={(e) => void handleAddCarSubmit(e)}
              className="space-y-3 rounded-xl border border-[#DDE3EA] bg-white p-4"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <CarFront className="h-4 w-4 text-[#146C3B]" />
                <span>{t.registerCarTitle}</span>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  {t.carModelLabel}
                </label>
                <input
                  type="text"
                  value={newCarName}
                  onChange={(e) => {
                    setNewCarName(e.target.value);
                    setCarFormError(null);
                  }}
                  placeholder={t.addCarPlaceholder}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-slate-50/40 px-3.5 py-2 text-sm text-slate-900 focus:border-[#146C3B] focus:bg-white focus:outline-none"
                />
              </div>

              <EgyptianPlateBuilder
                letterSlots={plateLetters}
                numberSlots={plateNumbers}
                onChangeLetters={(slots) => {
                  setPlateLetters(slots);
                  setCarFormError(null);
                }}
                onChangeNumbers={(slots) => {
                  setPlateNumbers(slots);
                  setCarFormError(null);
                }}
                numbersLabel={t.plateNumbersControl}
                lettersLabel={t.plateLettersControl}
              />

              {carFormError && (
                <p className="text-center text-xs font-medium text-red-600">{carFormError}</p>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#146C3B] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[#0E522C]"
                >
                  <Plus className="h-4 w-4" />
                  <span>{t.addCarButton}</span>
                </button>
              </div>
            </form>

            {isLoading && cars.length === 0 ? (
              <div className="rounded-xl border border-[#DDE3EA] bg-white p-8 text-center text-sm text-slate-500">
                {t.loadingCars}
              </div>
            ) : (
              <div className="space-y-3">
                {cars.map((car) => (
                  <DroppableCarCard
                    key={car.id}
                    car={car}
                    isExpanded={selectedCarId === car.id}
                    onToggle={() => selectCar(selectedCarId === car.id ? null : car.id)}
                    onUpdatePlate={(letters, numbers) =>
                      updateCar(car.id, {
                        name: car.name,
                        plateLetters: letters,
                        plateNumbers: numbers,
                      })
                    }
                    onDeleteCar={() => void deleteCar(car.id)}
                    onUpdateProduct={(productId, qty, price) =>
                      void updateProductInline(car.id, productId, qty, price)
                    }
                    onDeleteProduct={(productId) => void deleteProduct(car.id, productId)}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      <DragOverlay>
        {activeDrag ? (
          <div className="rounded-lg border-2 border-[#146C3B] bg-white px-4 py-2.5 shadow-lg">
            <div className="text-sm font-bold text-slate-900">{activeDrag.name}</div>
            <div className="font-mono text-xs text-[#146C3B]" dir="ltr">
              {t.qtyShort} {activeDrag.quantity} × {formatCurrency(activeDrag.unitPrice)}{' '}
              {t.currencyUnit}
            </div>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
