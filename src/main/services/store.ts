import { randomUUID } from "crypto";
import { copyFileSync, mkdirSync } from "fs";
import path from "path";
import { and, count, desc, eq, sql } from "drizzle-orm";
import { getTableColumns } from "drizzle-orm";
import type { AppDb } from "../db/client";
import {
  apartments,
  availabilityHistory,
  buildings,
  changeLog,
  clientBriefs,
  complexes,
  contacts,
  developers,
  districts,
  installmentPrograms,
  paymentSchedules,
  photos,
  priceHistory,
  scrapingRuns,
  scrapingSources,
  appSettings,
  exchangeRates,
} from "../db/schema";
import type { MatchFilters, MatchProgram, MatchUnit } from "@shared/match/match";
import { matchUnits, type MatchSort } from "@shared/match/match";
import type { PercentSlice } from "@shared/finance/calculator";
import { completeness } from "@shared/completeness/completeness";

const nowIso = () => new Date().toISOString();

async function setting(db: AppDb, key: string) {
  const [row] = await db.select().from(appSettings).where(eq(appSettings.key, key));
  return row?.value ?? "";
}

async function logChange(db: AppDb, entry: { entityType: string; entityId: string; complexId?: string | null; action: string; summary: string; payload?: unknown }) {
  await db.insert(changeLog).values({
    id: randomUUID(),
    entityType: entry.entityType,
    entityId: entry.entityId,
    complexId: entry.complexId ?? null,
    action: entry.action,
    summary: entry.summary,
    payloadJson: entry.payload ? JSON.stringify(entry.payload) : null,
    createdAt: nowIso(),
  });
}

export function createStore(db: AppDb, photosDir: string) {
  return {
    settings: () => readSettings(db),
    saveSettings: (patch: Record<string, string>) => saveSettings(db, patch),
    dashboard: () => dashboard(db),
    districts: () => listDistricts(db),
    createDistrict: (name: string, city: string) => createDistrict(db, name, city),
    deleteDistrict: (id: string) => deleteDistrict(db, id),
    developers: () => db.select().from(developers).orderBy(developers.name),
    createDeveloper: (name: string, phone: string) => createDeveloper(db, name, phone),
    complexes: () => listComplexes(db),
    complex: (id: string) => getComplex(db, id),
    createComplex: (input: { name: string; developerId?: string; developerName?: string; districtId: string }) => createComplex(db, input),
    updateComplex: (id: string, patch: Record<string, unknown>) => updateComplex(db, id, patch),
    deleteComplex: (id: string) => deleteComplex(db, id, photosDir),
    saveApartment: (input: Record<string, unknown>) => saveApartment(db, input),
    deleteApartment: (id: string) => deleteApartment(db, id),
    bulkStatus: (ids: string[], status: string) => bulkStatus(db, ids, status),
    saveProgram: (input: Record<string, unknown>) => saveProgram(db, input),
    deleteProgram: (id: string) => deleteProgram(db, id),
    addPhotos: (complexId: string, files: string[]) => addPhotos(db, photosDir, complexId, files),
    deletePhoto: (id: string) => deletePhoto(db, photosDir, id),
    photoFile: (id: string) => photoFile(db, photosDir, id),
    reorderPhotos: (complexId: string, ids: string[]) => reorderPhotos(db, complexId, ids),
    setPrimary: (id: string) => setPrimary(db, id),
    match: (filters: MatchFilters, sort: MatchSort) => runMatch(db, filters, sort),
    addSource: (complexId: string, url: string, adapterId: string) => addSource(db, complexId, url, adapterId),
    deleteSource: (id: string) => db.delete(scrapingSources).where(eq(scrapingSources.id, id)),
    briefs: () => listBriefs(db),
    brief: (id: string) => getBrief(db, id),
    saveBrief: (input: Record<string, unknown>) => saveBrief(db, input),
    deleteBrief: (id: string) => db.delete(clientBriefs).where(eq(clientBriefs.id, id)),
    markVerified: (complexId: string) => markVerified(db, complexId),
  };
}

async function readSettings(db: AppDb) {
  const rows = await db.select().from(appSettings);
  const map = Object.fromEntries(rows.map((row) => [row.key, row.value]));
  const [rate] = await db.select().from(exchangeRates).where(eq(exchangeRates.id, "usd-amd"));
  return { ...map, usd_to_amd: rate?.rate ?? map.usd_to_amd ?? "", rate_updated_at: rate?.updatedAt ?? "", rate_source: rate?.source ?? "" };
}

async function saveSettings(db: AppDb, patch: Record<string, string>) {
  const allowed = ["theme", "message_language", "display_currency", "broker_name", "broker_phone", "broker_email", "broker_agency", "template_footer", "usd_to_amd", "rate_source"];
  for (const key of allowed) {
    if (patch[key] === undefined) continue;
    await db.insert(appSettings).values({ key, value: String(patch[key] ?? "") }).onConflictDoUpdate({ target: appSettings.key, set: { value: String(patch[key] ?? "") } });
  }
  if (patch.usd_to_amd !== undefined) {
    const rate = String(patch.usd_to_amd ?? "").trim();
    if (rate) {
      await db
        .insert(exchangeRates)
        .values({ id: "usd-amd", base: "USD", quote: "AMD", rate, source: patch.rate_source || "manual", updatedAt: nowIso() })
        .onConflictDoUpdate({ target: exchangeRates.id, set: { rate, source: patch.rate_source || "manual", updatedAt: nowIso() } });
      await db.insert(appSettings).values({ key: "rate_updated_at", value: nowIso() }).onConflictDoUpdate({ target: appSettings.key, set: { value: nowIso() } });
    }
  }
  return readSettings(db);
}

async function dashboard(db: AppDb) {
  const [complexCount] = await db.select({ value: count() }).from(complexes);
  const [developerCount] = await db.select({ value: count() }).from(developers);
  const [programCount] = await db.select({ value: count() }).from(installmentPrograms);
  const [available] = await db.select({ value: count() }).from(apartments).where(eq(apartments.status, "available"));
  const [apartmentTotal] = await db.select({ value: count() }).from(apartments);
  const [unknownStatus] = await db.select({ value: count() }).from(apartments).where(eq(apartments.status, "unknown"));
  const districtRows = await db.selectDistinct({ id: complexes.districtId }).from(complexes);
  const recent = await listComplexes(db);
  const programCounts = await db
    .select({ complexId: installmentPrograms.complexId, value: count() })
    .from(installmentPrograms)
    .groupBy(installmentPrograms.complexId);
  const programMap = new Map(programCounts.map((row) => [row.complexId, row.value]));
  const contactCounts = await db
    .select({ complexId: contacts.complexId, value: count() })
    .from(contacts)
    .groupBy(contacts.complexId);
  const contactMap = new Map(contactCounts.filter((row) => row.complexId).map((row) => [row.complexId!, row.value]));
  const apartmentRows = await db.select().from(apartments);
  const apartmentsByComplex = new Map<string, typeof apartmentRows>();
  for (const row of apartmentRows) {
    const bucket = apartmentsByComplex.get(row.complexId) ?? [];
    bucket.push(row);
    apartmentsByComplex.set(row.complexId, bucket);
  }

  const enriched = recent.map((item) => {
    const units = apartmentsByComplex.get(item.id) ?? [];
    const withBasics = units.filter((unit) => unit.rooms != null && unit.area != null && unit.status !== "unknown").length;
    const availableLike = units.filter((unit) => unit.status === "available" || unit.status === "reserved").length;
    const report = completeness({
      pricePerM2Min: item.pricePerM2Min,
      pricePerM2Max: item.pricePerM2Max,
      apartmentCount: units.length,
      availableLikeCount: availableLike,
      apartmentsWithBasics: withBasics,
      programCount: programMap.get(item.id) ?? 0,
      deliveryYearFrom: item.deliveryYearFrom,
      deliveryYearTo: item.deliveryYearTo,
      deliveryLabel: item.deliveryLabel,
      constructionStage: item.constructionStage,
      contactCount: contactMap.get(item.id) ?? 0,
      developerPhone: null,
      lastVerifiedAt: item.lastVerifiedAt,
      dataStatus: item.dataStatus,
    });
    return { ...item, completeness: report, programCount: programMap.get(item.id) ?? 0 };
  });

  const withInventory = enriched.filter((item) => (apartmentsByComplex.get(item.id) ?? []).some((u) => u.status === "available" || u.status === "reserved")).length;
  const complexStub = enriched.filter((item) => item.apartmentCount === 0 && (item.pricePerM2Min != null || item.pricePerM2Max != null)).length;
  const pricedNoPrograms = enriched.filter((item) => (item.pricePerM2Min != null || item.pricePerM2Max != null) && item.programCount === 0).length;
  const totalApts = apartmentTotal?.value ?? 0;
  const unknownRatio = totalApts === 0 ? 0 : Math.round(((unknownStatus?.value ?? 0) / totalApts) * 100);

  const fillQueue = enriched
    .filter((item) => item.completeness.queueKind !== "ok")
    .sort((a, b) => a.completeness.gaps[0]?.priority - b.completeness.gaps[0]?.priority || a.name.localeCompare(b.name, "ru"))
    .slice(0, 12)
    .map((item) => ({
      id: item.id,
      name: item.name,
      developerName: item.developerName,
      districtName: item.districtName,
      queueKind: item.completeness.queueKind,
      missingSummary: item.completeness.missingSummary,
      percent: item.completeness.percent,
      dataStatus: item.completeness.dataStatus,
    }));

  const priceRows = await db.select().from(priceHistory).orderBy(desc(priceHistory.changedAt)).limit(8);
  const nameById = new Map(recent.map((item) => [item.id, item.name]));
  const prices = priceRows.map((row) => ({
    ...row,
    complexName: row.complexId ? nameById.get(row.complexId) ?? null : null,
  }));

  const incomplete = enriched.filter((item) => item.completeness.dataStatus === "incomplete");
  const partial = enriched.filter((item) => item.completeness.dataStatus === "partial");
  const cutoff = Date.now() - 45 * 24 * 3600 * 1000;
  const stale = enriched.filter((item) => !item.lastVerifiedAt || new Date(item.lastVerifiedAt).getTime() < cutoff);
  const briefs = await listBriefs(db);

  return {
    complexes: complexCount?.value ?? 0,
    available: available?.value ?? 0,
    developers: developerCount?.value ?? 0,
    programs: programCount?.value ?? 0,
    districts: districtRows.length,
    readiness: {
      withInventory,
      complexStub,
      pricedNoPrograms,
      unknownStatusPercent: unknownRatio,
    },
    recent: enriched.slice(0, 6),
    prices,
    incomplete: incomplete.slice(0, 8),
    partial: partial.slice(0, 6),
    fillQueue,
    stale: stale.slice(0, 8),
    briefs: briefs.slice(0, 5),
  };
}

async function listDistricts(db: AppDb) {
  const rows = await db.select().from(districts).orderBy(districts.sortOrder);
  const counts = await db.select({ id: complexes.districtId, value: count() }).from(complexes).groupBy(complexes.districtId);
  const map = new Map(counts.map((row) => [row.id, row.value]));
  return rows.map((row) => ({ ...row, complexes: map.get(row.id) ?? 0 }));
}

async function createDistrict(db: AppDb, name: string, city: string) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Введите название района.");
  const [max] = await db.select({ value: sql<number>`coalesce(max(${districts.sortOrder}), 0)` }).from(districts);
  const id = randomUUID();
  await db.insert(districts).values({ id, name: trimmed, city: city.trim() || "Ереван", sortOrder: Number(max?.value ?? 0) + 1, createdAt: nowIso() });
  return id;
}

async function deleteDistrict(db: AppDb, id: string) {
  const [used] = await db.select({ value: count() }).from(complexes).where(eq(complexes.districtId, id));
  if ((used?.value ?? 0) > 0) throw new Error("В районе есть жилые комплексы. Сначала перенесите или удалите их.");
  await db.delete(districts).where(eq(districts.id, id));
}

async function createDeveloper(db: AppDb, name: string, phone: string) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Введите название застройщика.");
  const [existing] = await db.select().from(developers).where(eq(developers.name, trimmed));
  if (existing) return existing.id;
  const id = randomUUID();
  const stamp = nowIso();
  await db.insert(developers).values({ id, name: trimmed, phone: phone.trim() || null, notes: "", createdAt: stamp, updatedAt: stamp });
  return id;
}

async function listComplexes(db: AppDb) {
  const rows = await db
    .select({ ...getTableColumns(complexes), developerName: developers.name, districtName: districts.name })
    .from(complexes)
    .innerJoin(developers, eq(developers.id, complexes.developerId))
    .innerJoin(districts, eq(districts.id, complexes.districtId))
    .orderBy(desc(complexes.updatedAt));
  const counts = await db
    .select({
      complexId: apartments.complexId,
      total: count(),
      available: sql<number>`sum(case when ${apartments.status} = 'available' then 1 else 0 end)`,
    })
    .from(apartments)
    .groupBy(apartments.complexId);
  const countMap = new Map(counts.map((row) => [row.complexId, row]));
  const allPhotos = await db.select().from(photos).orderBy(photos.sortOrder);
  const photoMap = new Map(allPhotos.filter((row) => row.isPrimary === 1).map((row) => [row.complexId, row.id]));
  const photoIdsMap = new Map<string, string[]>();
  for (const row of allPhotos) {
    const bucket = photoIdsMap.get(row.complexId) ?? [];
    bucket.push(row.id);
    photoIdsMap.set(row.complexId, bucket);
  }
  return rows.map((row) => {
    const primaryPhotoId = photoMap.get(row.id) ?? null;
    const ids = photoIdsMap.get(row.id) ?? [];
    return {
      ...row,
      apartmentCount: countMap.get(row.id)?.total ?? 0,
      availableCount: Number(countMap.get(row.id)?.available ?? 0),
      primaryPhotoId,
      // Primary photo first, then the rest in gallery order.
      photoIds: primaryPhotoId ? [primaryPhotoId, ...ids.filter((id) => id !== primaryPhotoId)] : ids,
    };
  });
}

async function getComplex(db: AppDb, id: string) {
  const [row] = await db
    .select({ ...getTableColumns(complexes), developerName: developers.name, developerPhone: developers.phone, developerWebsite: developers.website, districtName: districts.name })
    .from(complexes)
    .innerJoin(developers, eq(developers.id, complexes.developerId))
    .innerJoin(districts, eq(districts.id, complexes.districtId))
    .where(eq(complexes.id, id));
  if (!row) return null;
  const [apartmentRows, programRows, photoRows, contactRows, buildingRows, historyRows, priceRows, sources, runs] = await Promise.all([
    db.select().from(apartments).where(eq(apartments.complexId, id)),
    db.select().from(installmentPrograms).where(eq(installmentPrograms.complexId, id)),
    db.select().from(photos).where(eq(photos.complexId, id)).orderBy(photos.sortOrder),
    db.select().from(contacts).where(eq(contacts.complexId, id)),
    db.select().from(buildings).where(eq(buildings.complexId, id)),
    db.select().from(changeLog).where(eq(changeLog.complexId, id)).orderBy(desc(changeLog.createdAt)).limit(80),
    db.select().from(priceHistory).where(eq(priceHistory.complexId, id)).orderBy(desc(priceHistory.changedAt)).limit(40),
    db.select().from(scrapingSources).where(eq(scrapingSources.complexId, id)),
    db.select().from(scrapingRuns).where(eq(scrapingRuns.complexId, id)).orderBy(desc(scrapingRuns.startedAt)).limit(10),
  ]);
  return { ...row, apartments: apartmentRows, programs: programRows, photos: photoRows, contacts: contactRows, buildings: buildingRows, history: historyRows, prices: priceRows, sources, runs };
}

const complexFields = [
  "name", "developerId", "districtId", "address", "website", "description", "features", "constructionStage",
  "floorsMin", "floorsMax", "buildingsCount", "deliveryLabel", "deliveryYearFrom", "deliveryYearTo",
  "pricePerM2Min", "pricePerM2Max", "priceCurrency", "priceNote", "areaMin", "areaMax", "parkingNote",
  "infrastructureNote", "dataStatus", "sourceExcerpt", "sourceNote", "lastVerifiedAt",
] as const;

async function createComplex(db: AppDb, input: { name: string; developerId?: string; developerName?: string; districtId: string }) {
  const name = input.name.trim();
  if (!name) throw new Error("Введите название ЖК.");
  if (!input.districtId) throw new Error("Выберите район.");
  const developerId = input.developerId || (await createDeveloper(db, input.developerName || "", ""));
  if (!developerId) throw new Error("Укажите застройщика.");
  const id = randomUUID();
  const stamp = nowIso();
  await db.insert(complexes).values({
    id,
    name,
    developerId,
    districtId: input.districtId,
    dataStatus: "incomplete",
    sourceNote: "Добавлено вручную.",
    createdAt: stamp,
    updatedAt: stamp,
  });
  await logChange(db, { entityType: "complex", entityId: id, complexId: id, action: "create", summary: `Добавлен ЖК «${name}»` });
  return id;
}

async function updateComplex(db: AppDb, id: string, patch: Record<string, unknown>) {
  const [current] = await db.select().from(complexes).where(eq(complexes.id, id));
  if (!current) throw new Error("ЖК не найден.");
  const next: Record<string, unknown> = { updatedAt: nowIso() };
  for (const field of complexFields) {
    if (patch[field] !== undefined) next[field] = emptyToNull(patch[field]);
  }
  if (typeof next.name === "string" && !next.name.trim()) throw new Error("Название не может быть пустым.");
  await db.update(complexes).set(next).where(eq(complexes.id, id));
  for (const field of ["pricePerM2Min", "pricePerM2Max", "priceCurrency"] as const) {
    if (patch[field] !== undefined && String(current[field] ?? "") !== String(next[field] ?? "")) {
      await db.insert(priceHistory).values({
        id: randomUUID(),
        complexId: id,
        field,
        oldValue: current[field] == null ? null : String(current[field]),
        newValue: next[field] == null ? null : String(next[field]),
        changedAt: nowIso(),
      });
    }
  }
  await refreshDataStatus(db, id);
  await logChange(db, { entityType: "complex", entityId: id, complexId: id, action: "update", summary: `Обновлён ЖК «${String(next.name ?? current.name)}»`, payload: patch });
}

async function refreshDataStatus(db: AppDb, complexId: string) {
  const details = await getComplex(db, complexId);
  if (!details) return;
  const withBasics = details.apartments.filter((unit) => unit.rooms != null && unit.area != null && unit.status !== "unknown").length;
  const availableLike = details.apartments.filter((unit) => unit.status === "available" || unit.status === "reserved").length;
  const report = completeness({
    pricePerM2Min: details.pricePerM2Min,
    pricePerM2Max: details.pricePerM2Max,
    apartmentCount: details.apartments.length,
    availableLikeCount: availableLike,
    apartmentsWithBasics: withBasics,
    programCount: details.programs.length,
    deliveryYearFrom: details.deliveryYearFrom,
    deliveryYearTo: details.deliveryYearTo,
    deliveryLabel: details.deliveryLabel,
    constructionStage: details.constructionStage,
    contactCount: details.contacts.length,
    developerPhone: details.developerPhone,
    lastVerifiedAt: details.lastVerifiedAt,
  });
  if (details.dataStatus !== report.dataStatus) {
    await db.update(complexes).set({ dataStatus: report.dataStatus, updatedAt: nowIso() }).where(eq(complexes.id, complexId));
  }
}

function emptyToNull(value: unknown) {
  if (value === "" || value === undefined) return null;
  return value;
}

async function deleteComplex(db: AppDb, id: string, photosDir: string) {
  const [current] = await db.select().from(complexes).where(eq(complexes.id, id));
  if (!current) return;
  await db.delete(complexes).where(eq(complexes.id, id));
  await logChange(db, { entityType: "complex", entityId: id, action: "delete", summary: `Удалён ЖК «${current.name}»` });
  const { rmSync } = await import("fs");
  rmSync(path.join(photosDir, id), { recursive: true, force: true });
}

async function saveApartment(db: AppDb, input: Record<string, unknown>) {
  const complexId = String(input.complexId ?? "");
  if (!complexId) throw new Error("Не выбран ЖК.");
  const stamp = nowIso();
  const data = {
    complexId,
    buildingId: (input.buildingId as string) || null,
    number: String(input.number ?? ""),
    entrance: String(input.entrance ?? ""),
    rooms: numOrNull(input.rooms),
    area: numOrNull(input.area),
    floor: intOrNull(input.floor),
    pricePerM2: intOrNull(input.pricePerM2),
    priceCurrency: String(input.priceCurrency ?? "AMD"),
    totalPrice: intOrNull(input.totalPrice),
    status: String(input.status ?? "unknown"),
    note: String(input.note ?? ""),
    updatedAt: stamp,
  };
  if (!["available", "reserved", "sold", "unknown"].includes(data.status)) throw new Error("Некорректный статус.");
  if ((data.pricePerM2 != null && data.pricePerM2 < 0) || (data.totalPrice != null && data.totalPrice < 0) || (data.area != null && data.area <= 0)) {
    throw new Error("Цена и площадь не могут быть отрицательными.");
  }
  const id = String(input.id ?? "");
  if (id) {
    const [current] = await db.select().from(apartments).where(eq(apartments.id, id));
    if (!current) throw new Error("Квартира не найдена.");
    await db.update(apartments).set(data).where(eq(apartments.id, id));
    if (current.status !== data.status) {
      await db.insert(availabilityHistory).values({ id: randomUUID(), apartmentId: id, oldStatus: current.status, newStatus: data.status, changedAt: stamp });
    }
    if (current.pricePerM2 !== data.pricePerM2 || current.totalPrice !== data.totalPrice) {
      await db.insert(priceHistory).values({
        id: randomUUID(),
        complexId,
        apartmentId: id,
        field: "apartment_price",
        oldValue: JSON.stringify({ pricePerM2: current.pricePerM2, totalPrice: current.totalPrice }),
        newValue: JSON.stringify({ pricePerM2: data.pricePerM2, totalPrice: data.totalPrice }),
        changedAt: stamp,
      });
    }
    await logChange(db, { entityType: "apartment", entityId: id, complexId, action: "update", summary: `Квартира ${data.number || id.slice(0, 6)} обновлена` });
    await touch(db, complexId);
    await refreshDataStatus(db, complexId);
    return id;
  }
  const created = randomUUID();
  await db.insert(apartments).values({ ...data, id: created, createdAt: stamp });
  await logChange(db, { entityType: "apartment", entityId: created, complexId, action: "create", summary: `Добавлена квартира ${data.number || ""}`.trim() });
  await touch(db, complexId);
  await refreshDataStatus(db, complexId);
  return created;
}

async function deleteApartment(db: AppDb, id: string) {
  const [current] = await db.select().from(apartments).where(eq(apartments.id, id));
  if (!current) return;
  await db.delete(apartments).where(eq(apartments.id, id));
  await logChange(db, { entityType: "apartment", entityId: id, complexId: current.complexId, action: "delete", summary: `Удалена квартира ${current.number || id.slice(0, 6)}` });
  await touch(db, current.complexId);
  await refreshDataStatus(db, current.complexId);
}

async function bulkStatus(db: AppDb, ids: string[], status: string) {
  if (!["available", "reserved", "sold", "unknown"].includes(status)) throw new Error("Некорректный статус.");
  for (const id of ids) {
    const [current] = await db.select().from(apartments).where(eq(apartments.id, id));
    if (!current || current.status === status) continue;
    await db.update(apartments).set({ status, updatedAt: nowIso() }).where(eq(apartments.id, id));
    await db.insert(availabilityHistory).values({ id: randomUUID(), apartmentId: id, oldStatus: current.status, newStatus: status, changedAt: nowIso() });
    await logChange(db, { entityType: "apartment", entityId: id, complexId: current.complexId, action: "status", summary: `Статус квартиры ${current.number || ""}: ${current.status} → ${status}` });
  }
}

async function saveProgram(db: AppDb, input: Record<string, unknown>) {
  const complexId = String(input.complexId ?? "");
  if (!complexId) throw new Error("Не выбран ЖК.");
  const name = String(input.name ?? "").trim();
  if (!name) throw new Error("Введите название программы.");
  const slices = Array.isArray(input.slices) ? input.slices : safeJson(input.slicesJson);
  const stamp = nowIso();
  const data = {
    complexId,
    buildingId: (input.buildingId as string) || null,
    name,
    downPaymentPercent: input.downPaymentPercent === "" || input.downPaymentPercent == null ? null : String(input.downPaymentPercent),
    allowZeroDown: input.allowZeroDown ? 1 : input.downPaymentPercent === "0" || input.downPaymentPercent === 0 ? 1 : 0,
    termMonths: intOrNull(input.termMonths),
    markupType: String(input.markupType ?? "unknown"),
    markupBasis: String(input.markupBasis ?? "unspecified"),
    markupPercent: input.markupPercent === "" || input.markupPercent == null ? null : String(input.markupPercent),
    paymentFrequency: String(input.paymentFrequency ?? "monthly"),
    monthlyPaymentHint: input.monthlyPaymentHint ? String(input.monthlyPaymentHint) : null,
    specialTerms: String(input.specialTerms ?? ""),
    validFrom: (input.validFrom as string) || null,
    validTo: (input.validTo as string) || null,
    comment: String(input.comment ?? ""),
    pricePerM2Override: intOrNull(input.pricePerM2Override),
    currency: String(input.currency ?? "AMD"),
    slicesJson: slices?.length ? JSON.stringify(slices) : null,
    updatedAt: stamp,
  };
  const id = String(input.id ?? "");
  let programId = id;
  if (id) {
    const [current] = await db.select().from(installmentPrograms).where(eq(installmentPrograms.id, id));
    if (!current) throw new Error("Программа не найдена.");
    await db.update(installmentPrograms).set(data).where(eq(installmentPrograms.id, id));
    await db.insert(priceHistory).values({
      id: randomUUID(),
      complexId,
      field: "installment",
      oldValue: JSON.stringify({ name: current.name, down: current.downPaymentPercent, term: current.termMonths, markup: current.markupPercent, type: current.markupType }),
      newValue: JSON.stringify({ name: data.name, down: data.downPaymentPercent, term: data.termMonths, markup: data.markupPercent, type: data.markupType }),
      changedAt: stamp,
    });
    await db.delete(paymentSchedules).where(eq(paymentSchedules.programId, id));
  } else {
    programId = randomUUID();
    await db.insert(installmentPrograms).values({ ...data, id: programId, createdAt: stamp });
  }
  for (const [index, slice] of (slices ?? []).entries()) {
    const row = slice as { label?: string; percent?: string; offsetMonths?: number; amount?: string; note?: string };
    await db.insert(paymentSchedules).values({
      id: randomUUID(),
      programId,
      seq: index + 1,
      label: String(row.label ?? ""),
      dueOffsetMonths: row.offsetMonths ?? null,
      percentOfPrice: row.percent ?? null,
      amount: row.amount ?? null,
      note: String(row.note ?? ""),
    });
  }
  await logChange(db, { entityType: "program", entityId: programId, complexId, action: id ? "update" : "create", summary: `Программа «${name}»` });
  await touch(db, complexId);
  await refreshDataStatus(db, complexId);
  return programId;
}

async function deleteProgram(db: AppDb, id: string) {
  const [current] = await db.select().from(installmentPrograms).where(eq(installmentPrograms.id, id));
  if (!current) return;
  await db.delete(installmentPrograms).where(eq(installmentPrograms.id, id));
  await logChange(db, { entityType: "program", entityId: id, complexId: current.complexId, action: "delete", summary: `Удалена программа «${current.name}»` });
  await touch(db, current.complexId);
  await refreshDataStatus(db, current.complexId);
}

async function addPhotos(db: AppDb, photosDir: string, complexId: string, files: string[]) {
  const dir = path.join(photosDir, complexId);
  mkdirSync(dir, { recursive: true });
  const existing = await db.select().from(photos).where(eq(photos.complexId, complexId));
  let order = existing.length;
  const hasPrimary = existing.some((item) => item.isPrimary === 1);
  for (const [index, file] of files.entries()) {
    const ext = path.extname(file).toLowerCase();
    if (![".jpg", ".jpeg", ".png", ".webp", ".gif"].includes(ext)) throw new Error("Поддерживаются JPG, PNG, WEBP и GIF.");
    const id = randomUUID();
    const fileName = `${id}${ext}`;
    copyFileSync(file, path.join(dir, fileName));
    await db.insert(photos).values({ id, complexId, fileName, sortOrder: order + index, isPrimary: !hasPrimary && index === 0 ? 1 : 0, createdAt: nowIso() });
  }
  await touch(db, complexId);
}

async function deletePhoto(db: AppDb, photosDir: string, id: string) {
  const [photo] = await db.select().from(photos).where(eq(photos.id, id));
  if (!photo) return;
  await db.delete(photos).where(eq(photos.id, id));
  const { rmSync } = await import("fs");
  rmSync(path.join(photosDir, photo.complexId, photo.fileName), { force: true });
  if (photo.isPrimary === 1) {
    const [next] = await db.select().from(photos).where(eq(photos.complexId, photo.complexId)).orderBy(photos.sortOrder).limit(1);
    if (next) await db.update(photos).set({ isPrimary: 1 }).where(eq(photos.id, next.id));
  }
}

async function photoFile(db: AppDb, photosDir: string, id: string) {
  const [photo] = await db.select().from(photos).where(eq(photos.id, id));
  if (!photo) return null;
  const full = path.resolve(photosDir, photo.complexId, photo.fileName);
  if (!full.startsWith(path.resolve(photosDir))) return null;
  return full;
}

async function reorderPhotos(db: AppDb, complexId: string, ids: string[]) {
  for (const [index, id] of ids.entries()) {
    await db.update(photos).set({ sortOrder: index }).where(and(eq(photos.id, id), eq(photos.complexId, complexId)));
  }
}

async function setPrimary(db: AppDb, id: string) {
  const [photo] = await db.select().from(photos).where(eq(photos.id, id));
  if (!photo) return;
  await db.update(photos).set({ isPrimary: 0 }).where(eq(photos.complexId, photo.complexId));
  await db.update(photos).set({ isPrimary: 1 }).where(eq(photos.id, id));
}

async function addSource(db: AppDb, complexId: string, url: string, adapterId: string) {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("Некорректная ссылка.");
  }
  if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("Нужна ссылка http или https.");
  const id = randomUUID();
  await db.insert(scrapingSources).values({ id, complexId, url, adapterId: adapterId || "generic-http", notes: "" });
  return id;
}

async function runMatch(db: AppDb, filters: MatchFilters, sort: MatchSort) {
  const list = await listComplexes(db);
  const allApartments = await db.select().from(apartments);
  const allPrograms = await db.select().from(installmentPrograms);
  const byComplex = new Map<string, typeof allApartments>();
  for (const apartment of allApartments) {
    const bucket = byComplex.get(apartment.complexId) ?? [];
    bucket.push(apartment);
    byComplex.set(apartment.complexId, bucket);
  }
  const programsByComplex = new Map<string, MatchProgram[]>();
  for (const program of allPrograms) {
    const bucket = programsByComplex.get(program.complexId) ?? [];
    bucket.push(toProgram(program));
    programsByComplex.set(program.complexId, bucket);
  }
  const units: MatchUnit[] = [];
  for (const complex of list) {
    const programs = programsByComplex.get(complex.id) ?? [];
    const rows = byComplex.get(complex.id) ?? [];
    if (!rows.length) {
      units.push(baseUnit(complex, programs, { inventory: "complex", status: "unknown", apartmentId: null, number: "", rooms: null, area: null, floor: null, pricePerM2: complex.pricePerM2Min, totalPrice: null, priceEstimated: true, note: "Квартиры в базу не загружены." }));
      continue;
    }
    for (const apartment of rows) {
      const ppm = apartment.pricePerM2 ?? complex.pricePerM2Min;
      const total = apartment.totalPrice ?? (apartment.area && apartment.pricePerM2 ? Math.round(apartment.area * apartment.pricePerM2) : null);
      units.push(baseUnit(complex, programs, {
        inventory: "apartment",
        apartmentId: apartment.id,
        number: apartment.number,
        rooms: apartment.rooms,
        area: apartment.area,
        floor: apartment.floor,
        status: apartment.status as MatchUnit["status"],
        pricePerM2: ppm,
        totalPrice: total,
        priceEstimated: apartment.totalPrice == null && apartment.pricePerM2 == null && ppm != null,
        note: apartment.note,
        currency: (apartment.priceCurrency as "AMD" | "USD") || (complex.priceCurrency as "AMD" | "USD"),
      }));
    }
  }
  const rate = Number((await setting(db, "usd_to_amd")) || "");
  return matchUnits(units, { ...filters, usdToAmd: Number.isFinite(rate) && rate > 0 ? rate : null }, sort);
}

function baseUnit(complex: Awaited<ReturnType<typeof listComplexes>>[number], programs: MatchProgram[], extra: Partial<MatchUnit> & Pick<MatchUnit, "inventory" | "status">): MatchUnit {
  return {
    apartmentId: extra.apartmentId ?? null,
    complexId: complex.id,
    complexName: complex.name,
    developerId: complex.developerId,
    developerName: complex.developerName,
    districtId: complex.districtId,
    districtName: complex.districtName,
    address: complex.address,
    photoId: complex.primaryPhotoId,
    features: complex.features,
    constructionStage: complex.constructionStage,
    deliveryLabel: complex.deliveryLabel,
    deliveryYearFrom: complex.deliveryYearFrom,
    deliveryYearTo: complex.deliveryYearTo,
    number: extra.number ?? "",
    rooms: extra.rooms ?? null,
    area: extra.area ?? null,
    floor: extra.floor ?? null,
    status: extra.status,
    pricePerM2: extra.pricePerM2 ?? null,
    totalPrice: extra.totalPrice ?? null,
    currency: extra.currency ?? (complex.priceCurrency as "AMD" | "USD"),
    priceEstimated: extra.priceEstimated ?? false,
    note: extra.note ?? "",
    inventory: extra.inventory,
    programs,
    complexPriceMin: complex.pricePerM2Min,
    complexPriceMax: complex.pricePerM2Max,
    areaMin: complex.areaMin,
    areaMax: complex.areaMax,
  };
}

function toProgram(program: typeof installmentPrograms.$inferSelect): MatchProgram {
  let slices: PercentSlice[] | null = null;
  if (program.slicesJson) {
    try {
      slices = JSON.parse(program.slicesJson);
    } catch {
      slices = null;
    }
  }
  return {
    id: program.id,
    name: program.name,
    downPaymentPercent: program.downPaymentPercent,
    allowZeroDown: Boolean(program.allowZeroDown),
    termMonths: program.termMonths,
    markupType: program.markupType as MatchProgram["markupType"],
    markupBasis: program.markupBasis as MatchProgram["markupBasis"],
    markupPercent: program.markupPercent,
    pricePerM2Override: program.pricePerM2Override,
    currency: program.currency === "USD" ? "USD" : "AMD",
    comment: program.comment,
    frequency: program.paymentFrequency,
    specialTerms: program.specialTerms,
    slices,
    validFrom: program.validFrom,
    validTo: program.validTo,
  };
}

async function listBriefs(db: AppDb) {
  const rows = await db.select().from(clientBriefs).orderBy(desc(clientBriefs.updatedAt));
  return rows.map(parseBrief);
}

async function getBrief(db: AppDb, id: string) {
  const [row] = await db.select().from(clientBriefs).where(eq(clientBriefs.id, id));
  return row ? parseBrief(row) : null;
}

function parseBrief(row: typeof clientBriefs.$inferSelect) {
  let filters: Record<string, unknown> = {};
  let shortlist: string[] = [];
  try {
    filters = JSON.parse(row.filtersJson || "{}");
  } catch {
    filters = {};
  }
  try {
    shortlist = JSON.parse(row.shortlistJson || "[]");
  } catch {
    shortlist = [];
  }
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    note: row.note,
    filters,
    shortlist: Array.isArray(shortlist) ? shortlist : [],
    lastProposalAt: row.lastProposalAt,
    lastProposalText: row.lastProposalText,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function saveBrief(db: AppDb, input: Record<string, unknown>) {
  const stamp = nowIso();
  const id = typeof input.id === "string" && input.id ? input.id : randomUUID();
  const [existing] = await db.select().from(clientBriefs).where(eq(clientBriefs.id, id));
  const values = {
    name: String(input.name ?? "").trim() || "Без имени",
    phone: String(input.phone ?? "").trim(),
    note: String(input.note ?? "").trim(),
    filtersJson: JSON.stringify(input.filters ?? {}),
    shortlistJson: JSON.stringify(input.shortlist ?? []),
    lastProposalAt: input.lastProposalAt ? String(input.lastProposalAt) : existing?.lastProposalAt ?? null,
    lastProposalText: input.lastProposalText != null ? String(input.lastProposalText) : existing?.lastProposalText ?? "",
    updatedAt: stamp,
  };
  if (existing) {
    await db.update(clientBriefs).set(values).where(eq(clientBriefs.id, id));
  } else {
    await db.insert(clientBriefs).values({ id, ...values, createdAt: stamp });
  }
  return getBrief(db, id);
}

async function markVerified(db: AppDb, complexId: string) {
  const stamp = nowIso();
  await db.update(complexes).set({ lastVerifiedAt: stamp, updatedAt: stamp }).where(eq(complexes.id, complexId));
  await logChange(db, { entityType: "complex", entityId: complexId, complexId, action: "verify", summary: "Карточка отмечена проверенной" });
  return true;
}

async function touch(db: AppDb, complexId: string) {
  await db.update(complexes).set({ updatedAt: nowIso() }).where(eq(complexes.id, complexId));
}

function numOrNull(value: unknown) {
  if (value === "" || value == null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
function intOrNull(value: unknown) {
  const n = numOrNull(value);
  return n == null ? null : Math.round(n);
}
function safeJson(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
