import axios from 'axios';
import type {
  Car,
  CatalogItem,
  CreateCarInput,
  CreateCatalogItemInput,
  CreateProductInput,
  CreateTraderLocationInput,
  NationalIdResult,
  Product,
  ResolvedCoordinates,
  TraderLocation,
  UpdateCarInput,
  UpdateProductInput,
} from '../types/api';

export const apiClient = axios.create({
  baseURL: '/api',
  timeout: 30000,
});

export const carsApi = {
  getAll: async (): Promise<Car[]> => {
    const { data } = await apiClient.get<Car[]>('/cars');
    return data;
  },
  createCar: async (payload: CreateCarInput): Promise<Car> => {
    const { data } = await apiClient.post<Car>('/cars', payload);
    return data;
  },
  updateCar: async (carId: number, payload: UpdateCarInput): Promise<Car> => {
    const { data } = await apiClient.put<Car>(`/cars/${carId}`, payload);
    return data;
  },
  deleteCar: async (carId: number): Promise<void> => {
    await apiClient.delete(`/cars/${carId}`);
  },
  addProduct: async (carId: number, payload: CreateProductInput): Promise<Product> => {
    const { data } = await apiClient.post<Product>(`/cars/${carId}/products`, payload);
    return data;
  },
  updateProduct: async (
    carId: number,
    productId: number,
    payload: UpdateProductInput
  ): Promise<Product> => {
    const { data } = await apiClient.put<Product>(`/cars/${carId}/products/${productId}`, payload);
    return data;
  },
  deleteProduct: async (carId: number, productId: number): Promise<void> => {
    await apiClient.delete(`/cars/${carId}/products/${productId}`);
  },
};

export const catalogApi = {
  getAll: async (): Promise<CatalogItem[]> => {
    const { data } = await apiClient.get<CatalogItem[]>('/catalog-items');
    return data;
  },
  create: async (payload: CreateCatalogItemInput): Promise<CatalogItem> => {
    const { data } = await apiClient.post<CatalogItem>('/catalog-items', payload);
    return data;
  },
  delete: async (id: number): Promise<void> => {
    await apiClient.delete(`/catalog-items/${id}`);
  },
};

export const locationsApi = {
  getAll: async (search?: string): Promise<TraderLocation[]> => {
    const { data } = await apiClient.get<TraderLocation[]>('/locations', {
      params: search ? { search } : undefined,
    });
    return data;
  },
  create: async (payload: CreateTraderLocationInput): Promise<TraderLocation> => {
    const { data } = await apiClient.post<TraderLocation>('/locations', payload);
    return data;
  },
  delete: async (id: number): Promise<void> => {
    await apiClient.delete(`/locations/${id}`);
  },
  resolveUrl: async (url: string): Promise<ResolvedCoordinates> => {
    const { data } = await apiClient.post<ResolvedCoordinates>('/locations/resolve-url', { url });
    return data;
  },
};

export const nationalIdApi = {
  parse: async (payload: {
    nationalId?: string;
    fullName?: string;
    rawOcrText?: string;
  }): Promise<NationalIdResult> => {
    const { data } = await apiClient.post<NationalIdResult>('/national-id/parse', payload);
    return data;
  },
};
