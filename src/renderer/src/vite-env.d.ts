/// <reference types="vite/client" />

interface RealtyResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

interface RealtyApi {
  settings: () => Promise<RealtyResult<Record<string, string>>>;
  saveSettings: (patch: Record<string, string>) => Promise<RealtyResult<Record<string, string>>>;
  dashboard: () => Promise<RealtyResult<DashboardData>>;
  districts: () => Promise<RealtyResult<DistrictRow[]>>;
  createDistrict: (name: string, city: string) => Promise<RealtyResult<string>>;
  deleteDistrict: (id: string) => Promise<RealtyResult<boolean>>;
  developers: () => Promise<RealtyResult<DeveloperRow[]>>;
  createDeveloper: (name: string, phone: string) => Promise<RealtyResult<string>>;
  complexes: () => Promise<RealtyResult<ComplexCard[]>>;
  complex: (id: string) => Promise<RealtyResult<ComplexDetails | null>>;
  createComplex: (payload: unknown) => Promise<RealtyResult<string>>;
  updateComplex: (id: string, patch: unknown) => Promise<RealtyResult<boolean>>;
  deleteComplex: (id: string) => Promise<RealtyResult<boolean>>;
  saveApartment: (payload: unknown) => Promise<RealtyResult<string>>;
  deleteApartment: (id: string) => Promise<RealtyResult<boolean>>;
  bulkStatus: (ids: string[], status: string) => Promise<RealtyResult<boolean>>;
  saveProgram: (payload: unknown) => Promise<RealtyResult<string>>;
  deleteProgram: (id: string) => Promise<RealtyResult<boolean>>;
  addPhotos: (complexId: string) => Promise<RealtyResult<boolean>>;
  deletePhoto: (id: string) => Promise<RealtyResult<boolean>>;
  reorderPhotos: (complexId: string, ids: string[]) => Promise<RealtyResult<boolean>>;
  setPrimary: (id: string) => Promise<RealtyResult<boolean>>;
  match: (filters: unknown, sort: string) => Promise<RealtyResult<import("@shared/match/match").MatchHit[]>>;
  briefs: () => Promise<RealtyResult<ClientBrief[]>>;
  brief: (id: string) => Promise<RealtyResult<ClientBrief | null>>;
  saveBrief: (payload: unknown) => Promise<RealtyResult<ClientBrief>>;
  deleteBrief: (id: string) => Promise<RealtyResult<boolean>>;
  markVerified: (complexId: string) => Promise<RealtyResult<boolean>>;
  addSource: (complexId: string, url: string, adapterId: string) => Promise<RealtyResult<string>>;
  deleteSource: (id: string) => Promise<RealtyResult<boolean>>;
  scrape: (sourceId: string) => Promise<RealtyResult<{ runId: string; status: string; message: string; diff: { field: string; label: string; before: string; after: string }[]; checkedAt: string }>>;
  applyScrape: (payload: unknown) => Promise<RealtyResult<boolean>>;
  pdf: (payload: unknown) => Promise<RealtyResult<string | false>>;
  exportBackup: () => Promise<RealtyResult<string | false>>;
  inspectBackup: () => Promise<RealtyResult<{ file: string; complexes: number; manifest: { createdAt: string } } | null>>;
  restoreBackup: (file: string) => Promise<RealtyResult<boolean>>;
}

interface DistrictRow {
  id: string;
  name: string;
  city: string;
  sortOrder: number;
  complexes: number;
}
interface DeveloperRow {
  id: string;
  name: string;
  phone: string | null;
  website: string | null;
  notes: string;
}
interface ComplexCard {
  id: string;
  name: string;
  developerId: string;
  developerName: string;
  districtId: string;
  districtName: string;
  address: string;
  website: string | null;
  description: string;
  features: string;
  constructionStage: string;
  floorsMin: number | null;
  floorsMax: number | null;
  buildingsCount: number | null;
  deliveryLabel: string;
  deliveryYearFrom: number | null;
  deliveryYearTo: number | null;
  pricePerM2Min: number | null;
  pricePerM2Max: number | null;
  priceCurrency: string;
  priceNote: string;
  areaMin: number | null;
  areaMax: number | null;
  parkingNote: string;
  infrastructureNote: string;
  dataStatus: string;
  sourceExcerpt: string;
  sourceNote: string;
  lastVerifiedAt: string | null;
  updatedAt: string;
  apartmentCount: number;
  availableCount: number;
  primaryPhotoId: string | null;
  /** All photo ids of the complex, primary first. */
  photoIds: string[];
}
interface ApartmentRow {
  id: string;
  complexId: string;
  buildingId: string | null;
  number: string;
  entrance: string;
  rooms: number | null;
  area: number | null;
  floor: number | null;
  pricePerM2: number | null;
  priceCurrency: string;
  totalPrice: number | null;
  status: string;
  note: string;
  updatedAt: string;
}
interface ProgramRow {
  id: string;
  complexId: string;
  name: string;
  downPaymentPercent: string | null;
  allowZeroDown: number;
  termMonths: number | null;
  markupType: string;
  markupBasis: string;
  markupPercent: string | null;
  paymentFrequency: string;
  specialTerms: string;
  validFrom: string | null;
  validTo: string | null;
  comment: string;
  pricePerM2Override: number | null;
  currency: string;
  slicesJson: string | null;
}
interface ComplexDetails extends Omit<ComplexCard, "photoIds"> {
  developerPhone: string | null;
  developerWebsite: string | null;
  apartments: ApartmentRow[];
  programs: ProgramRow[];
  photos: { id: string; fileName: string; sortOrder: number; isPrimary: number }[];
  contacts: { id: string; name: string; phone: string; email: string; role: string; note: string }[];
  buildings: { id: string; name: string; floors: number | null; deliveryLabel: string; notes: string }[];
  history: { id: string; action: string; summary: string; createdAt: string }[];
  prices: { id: string; field: string; oldValue: string | null; newValue: string | null; changedAt: string }[];
  sources: { id: string; url: string; adapterId: string; lastCheckedAt: string | null; lastStatus: string | null; lastError: string | null }[];
  runs: { id: string; status: string; message: string; startedAt: string; diffJson: string | null }[];
}
interface FillQueueItem {
  id: string;
  name: string;
  developerName: string;
  districtName: string;
  queueKind: string;
  missingSummary: string;
  percent: number;
  dataStatus: string;
}

interface ClientBrief {
  id: string;
  name: string;
  phone: string;
  note: string;
  filters: Record<string, unknown>;
  shortlist: string[];
  lastProposalAt: string | null;
  lastProposalText: string;
  createdAt: string;
  updatedAt: string;
}

interface DashboardData {
  complexes: number;
  available: number;
  developers: number;
  programs: number;
  districts: number;
  readiness: {
    withInventory: number;
    complexStub: number;
    pricedNoPrograms: number;
    unknownStatusPercent: number;
  };
  recent: ComplexCard[];
  prices: { id: string; field: string; oldValue: string | null; newValue: string | null; changedAt: string; complexName: string | null }[];
  incomplete: ComplexCard[];
  partial: ComplexCard[];
  fillQueue: FillQueueItem[];
  stale: ComplexCard[];
  briefs: ClientBrief[];
}

declare global {
  interface Window {
    realty: RealtyApi;
  }
}

export {};
