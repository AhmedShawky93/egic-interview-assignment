import axios from 'axios';
import type {
  Car,
  CatalogItem,
  CreateCarInput,
  CreateCatalogItemInput,
  CreateProductInput,
  CreateTraderLocationInput,
  DataSourceSchema,
  ExecuteReportInput,
  ExportReportInput,
  NationalIdResult,
  Product,
  PromptTemplateResponse,
  ReportExecutionResult,
  ReportScheduleItem,
  ReportScheduleRunItem,
  ResolvedCoordinates,
  SavedReportItem,
  TraderLocation,
  UpdateCarInput,
  UpdateProductInput,
  UpsertReportScheduleInput,
  ValidateReportResponse,
} from '../types/api';

export const apiClient = axios.create({
  baseURL: '/api',
  timeout: 45000,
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

export const reportsApi = {
  getDataSources: async (): Promise<DataSourceSchema[]> => {
    const { data } = await apiClient.get<DataSourceSchema[]>('/reports/data-sources');
    return data;
  },
  getPromptTemplate: async (dataSource: string): Promise<PromptTemplateResponse> => {
    const { data } = await apiClient.get<PromptTemplateResponse>(
      `/reports/prompt-template/${encodeURIComponent(dataSource)}`
    );
    return data;
  },
  validate: async (rawDefinition: string): Promise<ValidateReportResponse> => {
    const { data } = await apiClient.post<ValidateReportResponse>('/reports/validate', {
      rawDefinition,
    });
    return data;
  },
  execute: async (payload: ExecuteReportInput): Promise<ReportExecutionResult> => {
    const { data } = await apiClient.post<ReportExecutionResult>('/reports/execute', payload);
    return data;
  },
  exportFile: async (payload: ExportReportInput): Promise<void> => {
    const response = await apiClient.post('/reports/export', payload, {
      responseType: 'blob',
    });

    const disposition = (response.headers['content-disposition'] as string | undefined) ?? '';
    const fileMatch = disposition.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
    const ext = payload.format === 'excel' ? 'xlsx' : payload.format;
    const fileName = fileMatch ? decodeURIComponent(fileMatch[1]) : `report.${ext}`;

    const blobUrl = URL.createObjectURL(response.data as Blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(blobUrl);
  },
  getLibrary: async (): Promise<SavedReportItem[]> => {
    const { data } = await apiClient.get<SavedReportItem[]>('/reports/library');
    return data;
  },
  saveToLibrary: async (rawDefinition: string, name?: string): Promise<SavedReportItem> => {
    const { data } = await apiClient.post<SavedReportItem>('/reports/library', {
      rawDefinition,
      name,
    });
    return data;
  },
  renameInLibrary: async (id: number, name: string): Promise<SavedReportItem> => {
    const { data } = await apiClient.put<SavedReportItem>(`/reports/library/${id}/rename`, {
      name,
    });
    return data;
  },
  duplicateInLibrary: async (id: number): Promise<SavedReportItem> => {
    const { data } = await apiClient.post<SavedReportItem>(`/reports/library/${id}/duplicate`);
    return data;
  },
  deleteFromLibrary: async (id: number): Promise<void> => {
    await apiClient.delete(`/reports/library/${id}`);
  },
  getSchedules: async (): Promise<ReportScheduleItem[]> => {
    const { data } = await apiClient.get<ReportScheduleItem[]>('/reports/schedules');
    return data;
  },
  createSchedule: async (payload: UpsertReportScheduleInput): Promise<ReportScheduleItem> => {
    const { data } = await apiClient.post<ReportScheduleItem>('/reports/schedules', payload);
    return data;
  },
  updateSchedule: async (
    id: number,
    payload: UpsertReportScheduleInput
  ): Promise<ReportScheduleItem> => {
    const { data } = await apiClient.put<ReportScheduleItem>(`/reports/schedules/${id}`, payload);
    return data;
  },
  pauseSchedule: async (id: number): Promise<ReportScheduleItem> => {
    const { data } = await apiClient.post<ReportScheduleItem>(`/reports/schedules/${id}/pause`);
    return data;
  },
  resumeSchedule: async (id: number): Promise<ReportScheduleItem> => {
    const { data } = await apiClient.post<ReportScheduleItem>(`/reports/schedules/${id}/resume`);
    return data;
  },
  sendTestNow: async (id: number): Promise<ReportScheduleRunItem> => {
    const { data } = await apiClient.post<ReportScheduleRunItem>(
      `/reports/schedules/${id}/send-now`
    );
    return data;
  },
  retrySchedule: async (id: number): Promise<ReportScheduleRunItem> => {
    const { data } = await apiClient.post<ReportScheduleRunItem>(`/reports/schedules/${id}/retry`);
    return data;
  },
  deleteSchedule: async (id: number): Promise<void> => {
    await apiClient.delete(`/reports/schedules/${id}`);
  },
};
