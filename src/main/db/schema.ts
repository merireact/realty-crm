import { integer, real, sqliteTable, text, index } from "drizzle-orm/sqlite-core";

export const districts = sqliteTable("districts", {
  id: text("id").primaryKey(),
  name: text("name").notNull().unique(),
  city: text("city").notNull().default("Ереван"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: text("created_at").notNull(),
});

export const developers = sqliteTable("developers", {
  id: text("id").primaryKey(),
  name: text("name").notNull().unique(),
  website: text("website"),
  phone: text("phone"),
  email: text("email"),
  notes: text("notes").notNull().default(""),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const complexes = sqliteTable(
  "complexes",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    developerId: text("developer_id").notNull(),
    districtId: text("district_id").notNull(),
    address: text("address").notNull().default(""),
    website: text("website"),
    description: text("description").notNull().default(""),
    features: text("features").notNull().default(""),
    constructionStage: text("construction_stage").notNull().default("unknown"),
    floorsMin: integer("floors_min"),
    floorsMax: integer("floors_max"),
    buildingsCount: integer("buildings_count"),
    deliveryLabel: text("delivery_label").notNull().default(""),
    deliveryYearFrom: integer("delivery_year_from"),
    deliveryYearTo: integer("delivery_year_to"),
    pricePerM2Min: integer("price_per_m2_min"),
    pricePerM2Max: integer("price_per_m2_max"),
    priceCurrency: text("price_currency").notNull().default("AMD"),
    priceNote: text("price_note").notNull().default(""),
    areaMin: real("area_min"),
    areaMax: real("area_max"),
    parkingNote: text("parking_note").notNull().default(""),
    infrastructureNote: text("infrastructure_note").notNull().default(""),
    dataStatus: text("data_status").notNull().default("incomplete"),
    sourceExcerpt: text("source_excerpt").notNull().default(""),
    sourceNote: text("source_note").notNull().default(""),
    lastVerifiedAt: text("last_verified_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [index("complexes_district_idx").on(t.districtId), index("complexes_developer_idx").on(t.developerId)],
);

export const buildings = sqliteTable("buildings", {
  id: text("id").primaryKey(),
  complexId: text("complex_id").notNull(),
  name: text("name").notNull(),
  floors: integer("floors"),
  deliveryLabel: text("delivery_label").notNull().default(""),
  notes: text("notes").notNull().default(""),
});

export const apartments = sqliteTable(
  "apartments",
  {
    id: text("id").primaryKey(),
    complexId: text("complex_id").notNull(),
    buildingId: text("building_id"),
    number: text("number").notNull().default(""),
    entrance: text("entrance").notNull().default(""),
    rooms: real("rooms"),
    area: real("area"),
    floor: integer("floor"),
    pricePerM2: integer("price_per_m2"),
    priceCurrency: text("price_currency").notNull().default("AMD"),
    totalPrice: integer("total_price"),
    status: text("status").notNull().default("unknown"),
    note: text("note").notNull().default(""),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [index("apartments_complex_idx").on(t.complexId), index("apartments_status_idx").on(t.status)],
);

export const installmentPrograms = sqliteTable("installment_programs", {
  id: text("id").primaryKey(),
  complexId: text("complex_id").notNull(),
  buildingId: text("building_id"),
  name: text("name").notNull(),
  downPaymentPercent: text("down_payment_percent"),
  allowZeroDown: integer("allow_zero_down").notNull().default(0),
  termMonths: integer("term_months"),
  markupType: text("markup_type").notNull().default("unknown"),
  markupBasis: text("markup_basis").notNull().default("unspecified"),
  markupPercent: text("markup_percent"),
  paymentFrequency: text("payment_frequency").notNull().default("monthly"),
  monthlyPaymentHint: text("monthly_payment_hint"),
  specialTerms: text("special_terms").notNull().default(""),
  validFrom: text("valid_from"),
  validTo: text("valid_to"),
  comment: text("comment").notNull().default(""),
  pricePerM2Override: integer("price_per_m2_override"),
  currency: text("currency").notNull().default("AMD"),
  slicesJson: text("slices_json"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const paymentSchedules = sqliteTable("payment_schedules", {
  id: text("id").primaryKey(),
  programId: text("program_id").notNull(),
  seq: integer("seq").notNull(),
  label: text("label").notNull().default(""),
  dueOffsetMonths: integer("due_offset_months"),
  percentOfPrice: text("percent_of_price"),
  amount: text("amount"),
  note: text("note").notNull().default(""),
});

export const apartmentProgramLinks = sqliteTable("apartment_program_links", {
  apartmentId: text("apartment_id").notNull(),
  programId: text("program_id").notNull(),
});

export const photos = sqliteTable("photos", {
  id: text("id").primaryKey(),
  complexId: text("complex_id").notNull(),
  fileName: text("file_name").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  isPrimary: integer("is_primary").notNull().default(0),
  createdAt: text("created_at").notNull(),
});

export const contacts = sqliteTable("contacts", {
  id: text("id").primaryKey(),
  developerId: text("developer_id"),
  complexId: text("complex_id"),
  name: text("name").notNull().default(""),
  phone: text("phone").notNull().default(""),
  email: text("email").notNull().default(""),
  role: text("role").notNull().default(""),
  note: text("note").notNull().default(""),
});

export const priceHistory = sqliteTable("price_history", {
  id: text("id").primaryKey(),
  complexId: text("complex_id"),
  apartmentId: text("apartment_id"),
  field: text("field").notNull(),
  oldValue: text("old_value"),
  newValue: text("new_value"),
  changedAt: text("changed_at").notNull(),
});

export const availabilityHistory = sqliteTable("availability_history", {
  id: text("id").primaryKey(),
  apartmentId: text("apartment_id").notNull(),
  oldStatus: text("old_status"),
  newStatus: text("new_status"),
  changedAt: text("changed_at").notNull(),
});

export const changeLog = sqliteTable("change_log", {
  id: text("id").primaryKey(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  complexId: text("complex_id"),
  action: text("action").notNull(),
  summary: text("summary").notNull(),
  payloadJson: text("payload_json"),
  createdAt: text("created_at").notNull(),
});

export const scrapingSources = sqliteTable("scraping_sources", {
  id: text("id").primaryKey(),
  complexId: text("complex_id").notNull(),
  url: text("url").notNull(),
  kind: text("kind").notNull().default("page"),
  adapterId: text("adapter_id").notNull().default("generic-http"),
  enabled: integer("enabled").notNull().default(1),
  lastCheckedAt: text("last_checked_at"),
  lastStatus: text("last_status"),
  lastError: text("last_error"),
  notes: text("notes").notNull().default(""),
});

export const scrapingRuns = sqliteTable("scraping_runs", {
  id: text("id").primaryKey(),
  sourceId: text("source_id"),
  complexId: text("complex_id"),
  startedAt: text("started_at").notNull(),
  finishedAt: text("finished_at"),
  status: text("status").notNull(),
  message: text("message").notNull().default(""),
  diffJson: text("diff_json"),
  applied: integer("applied").notNull().default(0),
});

export const appSettings = sqliteTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const exchangeRates = sqliteTable("exchange_rates", {
  id: text("id").primaryKey(),
  base: text("base").notNull(),
  quote: text("quote").notNull(),
  rate: text("rate").notNull(),
  source: text("source").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const clientBriefs = sqliteTable("client_briefs", {
  id: text("id").primaryKey(),
  name: text("name").notNull().default(""),
  phone: text("phone").notNull().default(""),
  note: text("note").notNull().default(""),
  filtersJson: text("filters_json").notNull().default("{}"),
  shortlistJson: text("shortlist_json").notNull().default("[]"),
  lastProposalAt: text("last_proposal_at"),
  lastProposalText: text("last_proposal_text").notNull().default(""),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});
