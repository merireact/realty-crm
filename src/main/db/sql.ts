export const schemaSql = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS districts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  city TEXT NOT NULL DEFAULT 'Ереван',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS developers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  website TEXT,
  phone TEXT,
  email TEXT,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS complexes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  developer_id TEXT NOT NULL REFERENCES developers(id),
  district_id TEXT NOT NULL REFERENCES districts(id),
  address TEXT NOT NULL DEFAULT '',
  website TEXT,
  description TEXT NOT NULL DEFAULT '',
  features TEXT NOT NULL DEFAULT '',
  construction_stage TEXT NOT NULL DEFAULT 'unknown',
  floors_min INTEGER,
  floors_max INTEGER,
  buildings_count INTEGER,
  delivery_label TEXT NOT NULL DEFAULT '',
  delivery_year_from INTEGER,
  delivery_year_to INTEGER,
  price_per_m2_min INTEGER,
  price_per_m2_max INTEGER,
  price_currency TEXT NOT NULL DEFAULT 'AMD',
  price_note TEXT NOT NULL DEFAULT '',
  area_min REAL,
  area_max REAL,
  parking_note TEXT NOT NULL DEFAULT '',
  infrastructure_note TEXT NOT NULL DEFAULT '',
  data_status TEXT NOT NULL DEFAULT 'incomplete',
  source_excerpt TEXT NOT NULL DEFAULT '',
  source_note TEXT NOT NULL DEFAULT '',
  last_verified_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS buildings (
  id TEXT PRIMARY KEY,
  complex_id TEXT NOT NULL REFERENCES complexes(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  floors INTEGER,
  delivery_label TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS apartments (
  id TEXT PRIMARY KEY,
  complex_id TEXT NOT NULL REFERENCES complexes(id) ON DELETE CASCADE,
  building_id TEXT REFERENCES buildings(id) ON DELETE SET NULL,
  number TEXT NOT NULL DEFAULT '',
  entrance TEXT NOT NULL DEFAULT '',
  rooms REAL,
  area REAL,
  floor INTEGER,
  price_per_m2 INTEGER,
  price_currency TEXT NOT NULL DEFAULT 'AMD',
  total_price INTEGER,
  status TEXT NOT NULL DEFAULT 'unknown',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (status IN ('available','reserved','sold','unknown')),
  CHECK (price_per_m2 IS NULL OR price_per_m2 >= 0),
  CHECK (total_price IS NULL OR total_price >= 0),
  CHECK (area IS NULL OR area > 0)
);

CREATE TABLE IF NOT EXISTS installment_programs (
  id TEXT PRIMARY KEY,
  complex_id TEXT NOT NULL REFERENCES complexes(id) ON DELETE CASCADE,
  building_id TEXT REFERENCES buildings(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  down_payment_percent TEXT,
  allow_zero_down INTEGER NOT NULL DEFAULT 0,
  term_months INTEGER,
  markup_type TEXT NOT NULL DEFAULT 'unknown',
  markup_basis TEXT NOT NULL DEFAULT 'unspecified',
  markup_percent TEXT,
  payment_frequency TEXT NOT NULL DEFAULT 'monthly',
  monthly_payment_hint TEXT,
  special_terms TEXT NOT NULL DEFAULT '',
  valid_from TEXT,
  valid_to TEXT,
  comment TEXT NOT NULL DEFAULT '',
  price_per_m2_override INTEGER,
  currency TEXT NOT NULL DEFAULT 'AMD',
  slices_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payment_schedules (
  id TEXT PRIMARY KEY,
  program_id TEXT NOT NULL REFERENCES installment_programs(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  due_offset_months INTEGER,
  percent_of_price TEXT,
  amount TEXT,
  note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS apartment_program_links (
  apartment_id TEXT NOT NULL REFERENCES apartments(id) ON DELETE CASCADE,
  program_id TEXT NOT NULL REFERENCES installment_programs(id) ON DELETE CASCADE,
  PRIMARY KEY (apartment_id, program_id)
);

CREATE TABLE IF NOT EXISTS photos (
  id TEXT PRIMARY KEY,
  complex_id TEXT NOT NULL REFERENCES complexes(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_primary INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contacts (
  id TEXT PRIMARY KEY,
  developer_id TEXT REFERENCES developers(id) ON DELETE CASCADE,
  complex_id TEXT REFERENCES complexes(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS price_history (
  id TEXT PRIMARY KEY,
  complex_id TEXT,
  apartment_id TEXT,
  field TEXT NOT NULL,
  old_value TEXT,
  new_value TEXT,
  changed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS availability_history (
  id TEXT PRIMARY KEY,
  apartment_id TEXT NOT NULL,
  old_status TEXT,
  new_status TEXT,
  changed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS change_log (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  complex_id TEXT,
  action TEXT NOT NULL,
  summary TEXT NOT NULL,
  payload_json TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS scraping_sources (
  id TEXT PRIMARY KEY,
  complex_id TEXT NOT NULL REFERENCES complexes(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'page',
  adapter_id TEXT NOT NULL DEFAULT 'generic-http',
  enabled INTEGER NOT NULL DEFAULT 1,
  last_checked_at TEXT,
  last_status TEXT,
  last_error TEXT,
  notes TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS scraping_runs (
  id TEXT PRIMARY KEY,
  source_id TEXT,
  complex_id TEXT,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  status TEXT NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  diff_json TEXT,
  applied INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS exchange_rates (
  id TEXT PRIMARY KEY,
  base TEXT NOT NULL,
  quote TEXT NOT NULL,
  rate TEXT NOT NULL,
  source TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS client_briefs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  filters_json TEXT NOT NULL DEFAULT '{}',
  shortlist_json TEXT NOT NULL DEFAULT '[]',
  last_proposal_at TEXT,
  last_proposal_text TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS complexes_district_idx ON complexes(district_id);
CREATE INDEX IF NOT EXISTS complexes_developer_idx ON complexes(developer_id);
CREATE INDEX IF NOT EXISTS apartments_complex_idx ON apartments(complex_id);
CREATE INDEX IF NOT EXISTS apartments_status_idx ON apartments(status);
CREATE INDEX IF NOT EXISTS programs_complex_idx ON installment_programs(complex_id);
CREATE INDEX IF NOT EXISTS photos_complex_idx ON photos(complex_id);
CREATE INDEX IF NOT EXISTS changelog_complex_idx ON change_log(complex_id);
CREATE INDEX IF NOT EXISTS price_history_complex_idx ON price_history(complex_id);
`;
