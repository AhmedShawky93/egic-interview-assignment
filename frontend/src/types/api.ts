export interface Product {
  id: number;
  carId: number;
  name: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface Car {
  id: number;
  name: string;
  plateLetters: string | null;
  plateNumbers: string | null;
  createdAtUtc: string;
  products: Product[];
  totalPrice: number;
}

export interface CreateCarInput {
  name: string;
  plateLetters?: string;
  plateNumbers?: string;
}

export interface UpdateCarInput {
  name: string;
  plateLetters?: string;
  plateNumbers?: string;
}

export interface CreateProductInput {
  name: string;
  quantity: number;
  unitPrice: number;
}

export interface UpdateProductInput {
  name?: string;
  quantity: number;
  unitPrice: number;
}

export interface CatalogItem {
  id: number;
  nameAr: string;
  nameEn: string;
  defaultQuantity: number;
  unitPrice: number;
}

export interface CreateCatalogItemInput {
  nameAr: string;
  nameEn: string;
  defaultQuantity: number;
  unitPrice: number;
}

export interface TraderLocation {
  id: number;
  salCode: number;
  shopName: string;
  latitude: number;
  longitude: number;
}

export interface CreateTraderLocationInput {
  shopName: string;
  salCode?: number;
  latitude: number;
  longitude: number;
}

export interface ResolvedCoordinates {
  latitude: number;
  longitude: number;
  resolvedUrl?: string | null;
}

export interface NationalIdBreakdown {
  centuryCode: string;
  centuryLabel: string;
  yearDigits: string;
  monthDigits: string;
  dayDigits: string;
  governorateCode: string;
  serialDigits: string;
  genderDigit: string;
  checkDigit: string;
}

export interface NationalIdResult {
  isValid: boolean;
  errorMessage: string | null;
  normalizedNationalId: string;
  extractedName: string | null;
  birthDate: string | null;
  age: number | null;
  governorateEnglish: string | null;
  governorateArabic: string | null;
  genderEnglish: string | null;
  genderArabic: string | null;
  birthCentury: number | null;
  breakdown: NationalIdBreakdown | null;
  extractionSource: string;
}

export type ReportColumnType = 'text' | 'number' | 'currency' | 'date';
export type ReportParameterType = 'text' | 'number' | 'date' | 'select' | 'multiselect';
export type ReportOutputFormat = 'screen' | 'pdf' | 'excel' | 'csv';
export type ReportRepeat = 'once' | 'daily' | 'weekly';

export interface ParameterOptionItem {
  value: string;
  label: string;
}

export interface ReportParameterDefinition {
  name: string;
  label: string;
  type: ReportParameterType;
  optionsQuery?: string | null;
  options?: ParameterOptionItem[] | null;
  default?: unknown;
  required?: boolean;
}

export interface ReportColumnDefinition {
  key: string;
  label: string;
  type: ReportColumnType;
}

export interface ReportFilterSpec {
  column: string;
  operator: string;
  value?: unknown;
  valueTo?: unknown;
}

export interface ReportSortSpec {
  column: string;
  direction: 'asc' | 'desc';
}

export interface ReportTotalSpec {
  column: string;
  function: 'sum' | 'avg' | 'count' | 'min' | 'max';
  groupBy?: string | null;
}

export interface ReportOutputSpec {
  format: ReportOutputFormat;
  aiSummary?: boolean;
}

export interface ReportScheduleSpec {
  recipients: string[];
  subject: string;
  runAt: string;
  timeZone: string;
  repeat: ReportRepeat;
}

export interface ReportChartSpec {
  labelColumn: string;
  valueColumn: string;
  function?: 'sum' | 'avg' | 'count' | 'min' | 'max';
}

export interface ReportDefinition {
  name: string;
  dataSource: string;
  query: string;
  parameters?: ReportParameterDefinition[] | null;
  columns: ReportColumnDefinition[];
  filters?: ReportFilterSpec[] | null;
  sort?: ReportSortSpec[] | null;
  totals?: ReportTotalSpec[] | null;
  output?: ReportOutputSpec | null;
  schedule?: ReportScheduleSpec | null;
  chart?: ReportChartSpec | null;
}

export interface DataSourceColumnSchema {
  name: string;
  dataType: string;
}

export interface DataSourceTableSchema {
  tableName: string;
  columns: DataSourceColumnSchema[];
}

export interface DataSourceSchema {
  name: string;
  type: string;
  description: string;
  tables: DataSourceTableSchema[];
}

export interface PromptTemplateResponse {
  dataSource: string;
  schema: DataSourceSchema;
  promptTemplate: string;
}

export interface ValidationFieldError {
  field: string;
  message: string;
}

export interface ValidateReportResponse {
  isValid: boolean;
  normalizedDefinition: ReportDefinition | null;
  normalizedJson: string | null;
  errors: ValidationFieldError[];
  aiCorrectionPrompt: string | null;
  parameterOptions: Record<string, ParameterOptionItem[]> | null;
}

export interface GroupedTotalItem {
  groupKey: string;
  value: number | null;
  count: number;
}

export interface CalculatedTotalResult {
  column: string;
  columnLabel: string;
  function: string;
  value: number | null;
  groupBy?: string | null;
  groups?: GroupedTotalItem[] | null;
}

export interface ReportExecutionResult {
  reportName: string;
  dataSource: string;
  generatedAtUtc: string;
  columns: ReportColumnDefinition[];
  rows: Record<string, unknown>[];
  totalQueryRows: number;
  filteredRowCount: number;
  rowLimitReached: boolean;
  appliedParameters: Record<string, string>;
  appliedFilters: string[];
  totals: CalculatedTotalResult[];
  aiSummary: string | null;
  aiSummaryProvider: string | null;
}

export interface ExecuteReportInput {
  rawDefinition: string;
  parameterValues?: Record<string, unknown>;
  filters?: ReportFilterSpec[];
  sort?: ReportSortSpec[];
  groupBy?: string | null;
  includeAiSummary?: boolean;
}

export interface ExportReportInput extends ExecuteReportInput {
  format: 'csv' | 'excel' | 'pdf';
}

export interface SavedReportItem {
  id: number;
  name: string;
  dataSource: string;
  definitionJson: string;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface ReportScheduleRunItem {
  id: number;
  reportScheduleId: number;
  triggerType: string;
  startedAtUtc: string;
  completedAtUtc: string;
  status: 'sent' | 'failed' | string;
  recipients: string;
  outputFormat: string;
  attachmentFileName: string | null;
  rowCount: number;
  errorMessage: string | null;
}

export interface ReportScheduleItem {
  id: number;
  savedReportId: number | null;
  reportName: string;
  definitionJson: string;
  parameterValuesJson: string;
  filtersJson: string;
  sortJson: string | null;
  outputFormat: 'pdf' | 'excel' | 'csv';
  includeAiSummary: boolean;
  recipients: string[];
  subject: string;
  runAtLocal: string;
  timeZone: string;
  repeat: ReportRepeat;
  isPaused: boolean;
  status: 'pending' | 'sent' | 'failed' | string;
  lastError: string | null;
  lastRunAtUtc: string | null;
  nextRunAtUtc: string | null;
  createdAtUtc: string;
  recentRuns: ReportScheduleRunItem[];
}

export interface UpsertReportScheduleInput {
  savedReportId?: number | null;
  reportName?: string;
  rawDefinition: string;
  parameterValues?: Record<string, unknown>;
  filters?: ReportFilterSpec[];
  sort?: ReportSortSpec[];
  outputFormat: 'pdf' | 'excel' | 'csv';
  includeAiSummary: boolean;
  recipients: string[];
  subject: string;
  runAt: string;
  timeZone: string;
  repeat: ReportRepeat;
}
