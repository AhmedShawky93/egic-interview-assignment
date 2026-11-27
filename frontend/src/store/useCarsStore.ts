import axios from 'axios';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { carsApi, catalogApi } from '../api/client';
import type {
  Car,
  CatalogItem,
  CreateCarInput,
  CreateCatalogItemInput,
  CreateProductInput,
  Product,
  UpdateCarInput,
} from '../types/api';

interface CarsState {
  cars: Car[];
  catalogItems: CatalogItem[];
  selectedCarId: number | null;
  isLoading: boolean;
  isCatalogLoading: boolean;
  error: string | null;
  fetchCars: () => Promise<void>;
  fetchCatalog: () => Promise<void>;
  addCatalogItem: (input: CreateCatalogItemInput) => Promise<boolean>;
  deleteCatalogItem: (id: number) => Promise<void>;
  selectCar: (carId: number | null) => void;
  addCar: (input: CreateCarInput) => Promise<boolean>;
  updateCar: (carId: number, input: UpdateCarInput) => Promise<boolean>;
  deleteCar: (carId: number) => Promise<void>;
  addProductToCar: (carId: number, input: CreateProductInput) => Promise<void>;
  updateProductInline: (
    carId: number,
    productId: number,
    quantity: number,
    unitPrice: number
  ) => Promise<void>;
  deleteProduct: (carId: number, productId: number) => Promise<void>;
  clearError: () => void;
}

const recalculateCarTotals = (car: Car, products: Product[]): Car => ({
  ...car,
  products,
  totalPrice: Number(products.reduce((sum, p) => sum + p.subtotal, 0).toFixed(2)),
});

function extractApiError(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const msg = (err.response?.data as { message?: string } | undefined)?.message;
    if (msg) return msg;
  }
  return err instanceof Error ? err.message : fallback;
}

export const useCarsStore = create<CarsState>()(
  persist(
    (set, get) => ({
      cars: [],
      catalogItems: [],
      selectedCarId: null,
      isLoading: false,
      isCatalogLoading: false,
      error: null,

      clearError: () => set({ error: null }),

      selectCar: (carId) => set({ selectedCarId: carId }),

      fetchCars: async () => {
        set({ isLoading: true, error: null });
        try {
          const cars = await carsApi.getAll();
          set((state) => ({
            cars,
            selectedCarId:
              state.selectedCarId === null
                ? null
                : cars.some((c) => c.id === state.selectedCarId)
                ? state.selectedCarId
                : cars[0]?.id ?? null,
            isLoading: false,
          }));
        } catch (err) {
          set({
            isLoading: false,
            error: extractApiError(err, 'Failed to load cars from the server.'),
          });
        }
      },

      fetchCatalog: async () => {
        set({ isCatalogLoading: true });
        try {
          const catalogItems = await catalogApi.getAll();
          set({ catalogItems, isCatalogLoading: false });
        } catch (err) {
          set({
            isCatalogLoading: false,
            error: extractApiError(err, 'Failed to load quick catalog from the server.'),
          });
        }
      },

      addCatalogItem: async (input: CreateCatalogItemInput) => {
        const nameAr = input.nameAr.trim();
        const nameEn = input.nameEn.trim();
        if (!nameAr || !nameEn || input.defaultQuantity <= 0 || input.unitPrice <= 0) {
          set({
            error:
              'Arabic name, English name, positive quantity (>= 1), and positive unit price (> 0) are required.',
          });
          return false;
        }

        set({ error: null });
        try {
          const saved = await catalogApi.create({
            nameAr,
            nameEn,
            defaultQuantity: Math.floor(input.defaultQuantity),
            unitPrice: Number(input.unitPrice.toFixed(2)),
          });
          set((state) => ({
            catalogItems: [...state.catalogItems, saved],
          }));
          return true;
        } catch (err) {
          set({
            error: extractApiError(err, 'Failed to save item to quick catalog.'),
          });
          return false;
        }
      },

      deleteCatalogItem: async (id: number) => {
        const previous = get().catalogItems;
        set({
          catalogItems: previous.filter((item) => item.id !== id),
          error: null,
        });

        try {
          await catalogApi.delete(id);
        } catch (err) {
          set({
            catalogItems: previous,
            error: extractApiError(err, 'Failed to delete quick catalog item.'),
          });
        }
      },

      addCar: async (input: CreateCarInput) => {
        const trimmed = input.name.trim();
        if (trimmed.length < 2) {
          set({ error: 'Car name must be at least 2 characters.' });
          return false;
        }

        set({ error: null });
        try {
          const created = await carsApi.createCar({
            name: trimmed,
            plateLetters: input.plateLetters?.trim() || undefined,
            plateNumbers: input.plateNumbers?.trim() || undefined,
          });
          set((state) => ({
            cars: [...state.cars, created],
            selectedCarId: created.id,
          }));
          return true;
        } catch (err) {
          set({
            error: extractApiError(err, 'Failed to create car.'),
          });
          return false;
        }
      },

      updateCar: async (carId: number, input: UpdateCarInput) => {
        const trimmed = input.name.trim();
        if (trimmed.length < 2) {
          set({ error: 'Car name must be at least 2 characters.' });
          return false;
        }

        set({ error: null });
        try {
          const updated = await carsApi.updateCar(carId, {
            name: trimmed,
            plateLetters: input.plateLetters?.trim() || undefined,
            plateNumbers: input.plateNumbers?.trim() || undefined,
          });
          set((state) => ({
            cars: state.cars.map((c) => (c.id === carId ? updated : c)),
          }));
          return true;
        } catch (err) {
          set({
            error: extractApiError(err, 'Failed to update car license plate.'),
          });
          return false;
        }
      },

      deleteCar: async (carId: number) => {
        const previous = get().cars;
        const prevSelected = get().selectedCarId;
        const remaining = previous.filter((c) => c.id !== carId);
        set({
          cars: remaining,
          selectedCarId: prevSelected === carId ? remaining[0]?.id ?? null : prevSelected,
          error: null,
        });

        try {
          await carsApi.deleteCar(carId);
        } catch (err) {
          set({
            cars: previous,
            selectedCarId: prevSelected,
            error: extractApiError(err, 'Failed to delete car.'),
          });
        }
      },

      addProductToCar: async (carId: number, input: CreateProductInput) => {
        if (!input.name.trim() || input.quantity <= 0 || input.unitPrice <= 0) {
          set({ error: 'Product name, positive quantity, and positive unit price are required.' });
          return;
        }

        const previous = get().cars;
        const tempId = -Date.now();
        const optimisticProduct: Product = {
          id: tempId,
          carId,
          name: input.name.trim(),
          quantity: Math.floor(input.quantity),
          unitPrice: Number(input.unitPrice.toFixed(2)),
          subtotal: Number(
            (Math.floor(input.quantity) * Number(input.unitPrice.toFixed(2))).toFixed(2)
          ),
        };

        set({
          error: null,
          selectedCarId: carId,
          cars: previous.map((car) =>
            car.id === carId
              ? recalculateCarTotals(car, [...car.products, optimisticProduct])
              : car
          ),
        });

        try {
          const saved = await carsApi.addProduct(carId, {
            name: optimisticProduct.name,
            quantity: optimisticProduct.quantity,
            unitPrice: optimisticProduct.unitPrice,
          });

          set((state) => ({
            cars: state.cars.map((car) =>
              car.id === carId
                ? recalculateCarTotals(
                    car,
                    car.products.map((p) => (p.id === tempId ? saved : p))
                  )
                : car
            ),
          }));
        } catch (err) {
          set({
            cars: previous,
            error: extractApiError(err, 'Failed to add product to car.'),
          });
        }
      },

      updateProductInline: async (
        carId: number,
        productId: number,
        quantity: number,
        unitPrice: number
      ) => {
        if (
          !Number.isFinite(quantity) ||
          !Number.isFinite(unitPrice) ||
          quantity <= 0 ||
          unitPrice <= 0
        ) {
          set({ error: 'Quantity (>= 1) and unit price (> 0) must be positive numbers.' });
          return;
        }

        const cleanQty = Math.floor(quantity);
        const cleanPrice = Number(unitPrice.toFixed(2));
        const previous = get().cars;

        set({
          error: null,
          cars: previous.map((car) =>
            car.id === carId
              ? recalculateCarTotals(
                  car,
                  car.products.map((p) =>
                    p.id === productId
                      ? {
                          ...p,
                          quantity: cleanQty,
                          unitPrice: cleanPrice,
                          subtotal: Number((cleanQty * cleanPrice).toFixed(2)),
                        }
                      : p
                  )
                )
              : car
          ),
        });

        if (productId < 0) {
          return;
        }

        try {
          const updated = await carsApi.updateProduct(carId, productId, {
            quantity: cleanQty,
            unitPrice: cleanPrice,
          });

          set((state) => ({
            cars: state.cars.map((car) =>
              car.id === carId
                ? recalculateCarTotals(
                    car,
                    car.products.map((p) => (p.id === productId ? updated : p))
                  )
                : car
            ),
          }));
        } catch (err) {
          set({
            cars: previous,
            error: extractApiError(err, 'Failed to update product.'),
          });
        }
      },

      deleteProduct: async (carId: number, productId: number) => {
        const previous = get().cars;

        set({
          error: null,
          cars: previous.map((car) =>
            car.id === carId
              ? recalculateCarTotals(
                  car,
                  car.products.filter((p) => p.id !== productId)
                )
              : car
          ),
        });

        if (productId < 0) {
          return;
        }

        try {
          await carsApi.deleteProduct(carId, productId);
        } catch (err) {
          set({
            cars: previous,
            error: extractApiError(err, 'Failed to delete product.'),
          });
        }
      },
    }),
    {
      name: 'egic-cars-cache',
      version: 2,
      migrate: () => ({
        cars: [],
        catalogItems: [],
        selectedCarId: null,
      }),
      partialize: (state) => ({
        cars: state.cars,
        catalogItems: state.catalogItems,
        selectedCarId: state.selectedCarId,
      }),
    }
  )
);
