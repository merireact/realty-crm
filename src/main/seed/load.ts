import { createHash, randomUUID } from "crypto";
import { and, eq, notInArray } from "drizzle-orm";
import type { AppDb } from "../db/client";
import { apartments, appSettings, buildings, complexes, contacts, developers, districts, installmentPrograms, paymentSchedules } from "../db/schema";
import { catalogOnly, complexes as detailed, developerPhones, districtSeed, type SeedComplex, type SeedProgram } from "./catalog";

const STAMP = "2026-12-07T12:00:00.000Z";
const ENRICHMENT = "2026-12-08-modulex-kasakh";

function sid(prefix: string, key: string) {
  return `${prefix}-${createHash("sha1").update(key).digest("hex").slice(0, 12)}`;
}

export async function seedIfEmpty(db: AppDb) {
  const [flag] = await db.select().from(appSettings).where(eq(appSettings.key, "seed_version"));
  if (!flag) {
    const now = STAMP;
    for (const [index, [name, city]] of districtSeed.entries()) {
      await db.insert(districts).values({ id: sid("dist", name), name, city, sortOrder: index + 1, createdAt: now });
    }
    const developerNames = new Set<string>([...detailed, ...catalogOnly].map((item) => item.developer));
    for (const name of developerNames) {
      const meta = developerPhones[name] ?? {};
      await db.insert(developers).values({
        id: sid("dev", name),
        name,
        website: meta.website ?? null,
        phone: meta.phone ?? null,
        notes: meta.notes ?? "",
        createdAt: now,
        updatedAt: now,
      });
    }
    for (const item of [...detailed, ...catalogOnly]) {
      await insertComplex(db, item, now);
    }
    const defaults: Record<string, string> = {
      seed_version: "2026-12-07",
      seed_enrichment: ENRICHMENT,
      theme: "pink",
      message_language: "ru",
      display_currency: "AMD",
      broker_name: "",
      broker_phone: "",
      broker_email: "",
      broker_agency: "",
      template_footer: "",
      usd_to_amd: "",
      rate_updated_at: "",
      rate_source: "",
    };
    for (const [key, value] of Object.entries(defaults)) {
      await db.insert(appSettings).values({ key, value });
    }
    await pruneEmptyDistricts(db);
    await fillBlankFacts(db);
    await convertUsdPrices(db);
    return;
  }
  await applyCatalogEnrichment(db);
  await applyOfficialFacts(db);
  await pruneEmptyDistricts(db);
  await fillBlankFacts(db);
  await convertUsdPrices(db);
}

const BLANK_FILL = "2026-12-08-prices";
const BLANK_TARGETS = new Set([
  "Sunday Towers",
  "Liberty 1",
  "Ani Premium",
  "Antar",
  "Komitas 60",
  "Atlantis Prime",
  "Acharyan",
  "Acharyan Residence",
  "LOTUS",
  "Azatutyun",
  "Parajanov club house",
  "Monte Residence",
  "Nova",
  "Novem Residence",
  "Nest Residence",
  "Park Building",
  "Zepyur",
  "Luyser",
  "Yerevan Gate",
  "Teryan Residence",
  "Zaart",
]);

async function fillBlankFacts(db: AppDb) {
  const [flag] = await db.select().from(appSettings).where(eq(appSettings.key, "seed_blank_fill"));
  if (flag?.value === BLANK_FILL) return;
  const now = new Date().toISOString();
  for (const item of [...detailed, ...catalogOnly]) {
    if (!BLANK_TARGETS.has(item.name)) continue;
    const id = sid("cx", `${item.developer}:${item.name}`);
    const [row] = await db.select().from(complexes).where(eq(complexes.id, id));
    if (!row) continue;
    const patch: {
      pricePerM2Min?: number;
      pricePerM2Max?: number;
      priceCurrency?: string;
      priceNote?: string;
      floorsMin?: number;
      floorsMax?: number;
      buildingsCount?: number;
      areaMin?: number;
      areaMax?: number;
      deliveryLabel?: string;
      deliveryYearFrom?: number;
      deliveryYearTo?: number;
      dataStatus?: string;
      updatedAt?: string;
    } = {};
    if (row.pricePerM2Min == null && item.ppmMin != null) {
      patch.pricePerM2Min = item.ppmMin;
      patch.pricePerM2Max = item.ppmMax ?? item.ppmMin;
      if (item.currency) patch.priceCurrency = item.currency;
      if (item.priceNote) patch.priceNote = [row.priceNote, item.priceNote].filter(Boolean).join(" ");
      if (row.dataStatus === "incomplete") patch.dataStatus = "partial";
    } else if (row.pricePerM2Min == null && !row.priceNote && item.priceNote && item.ppmMin == null) {
      patch.priceNote = item.priceNote;
    }
    if (row.floorsMin == null && item.floorsMin != null) patch.floorsMin = item.floorsMin;
    if (row.floorsMax == null && item.floorsMax != null) patch.floorsMax = item.floorsMax;
    if (row.buildingsCount == null && item.buildingsCount != null) patch.buildingsCount = item.buildingsCount;
    if (row.areaMin == null && item.areaMin != null) patch.areaMin = item.areaMin;
    if (row.areaMax == null && item.areaMax != null) patch.areaMax = item.areaMax;
    if (!row.deliveryLabel && item.delivery) patch.deliveryLabel = item.delivery;
    if (row.deliveryYearFrom == null && item.yearFrom != null) patch.deliveryYearFrom = item.yearFrom;
    if (row.deliveryYearTo == null && item.yearTo != null) patch.deliveryYearTo = item.yearTo;
    if (Object.keys(patch).length === 0) continue;
    patch.updatedAt = now;
    await db.update(complexes).set(patch).where(eq(complexes.id, id));
  }
  if (flag) await db.update(appSettings).set({ value: BLANK_FILL }).where(eq(appSettings.key, "seed_blank_fill"));
  else await db.insert(appSettings).values({ key: "seed_blank_fill", value: BLANK_FILL });
}

const USD_RATE = 359.63;
const USD_DRAM_NOTES: Record<string, string> = {
  "Pullman Residences Yerevan": "1 704 646–2 082 258 ֏/м². В презентации было $4 740–5 790, пересчитано по курсу ЦБ Армении 359,63 ֏ за $1 на 7 декабря 2026. Фраза «квартиры от 2.000.000 млн» в презентации неоднозначна и в расчёт не перенесена.",
  "ARTLIFE KEMPINSKI RESIDENCES": "2 900 000–3 500 000 ֏/м² — диапазон из презентации. Рядом там же было $7 500–7 900. По курсу ЦБ 359,63 это было бы 2 697 225–2 841 077 ֏, поэтому в карточке оставлен драмовый диапазон презентации.",
  Heaven: "1 366 594–1 618 335 ֏/м². На hevn.am было от $3 800, на агрегаторах до $4 500. Пересчёт по курсу ЦБ Армении 359,63 ֏ за $1 на 7 декабря 2026.",
  "Liberty 1": "1 402 557 ֏/м². Noraket и AC BOX указывали от $3 900, на libertyone.am прайса нет. Пересчёт по курсу ЦБ 359,63 ֏ за $1 на 7 декабря 2026. Construction.am пишет сдачу в июне 2024.",
  Acharyan: "426 521 ֏/м². novostroiki-yerevan.com указывал $1 186, на newcity.am метр не опубликован. Пересчёт по курсу ЦБ 359,63 ֏ за $1 на 7 декабря 2026. Acharyan и Acharyan Residence — один комплекс.",
  "Acharyan Residence": "426 521 ֏/м², как у Acharyan. Источник $1 186 на novostroiki-yerevan.com, пересчёт по курсу ЦБ 359,63 ֏ за $1 на 7 декабря 2026.",
  Monterosso: "791 186–1 258 705 ֏/м². На construction.am было $2 200–3 500, пересчёт по курсу ЦБ 359,63 ֏ за $1 на 7 декабря 2026. Старт Fieldmark около 1 058 000 ֏ попадает внутрь этой вилки.",
  LOTUS: "548 076 ֏/м². novostroiki-yerevan.com указывал $1 524; вторая карточка того же адреса $1 778 — это 639 422 ֏. Пересчёт по курсу ЦБ 359,63 ֏ за $1 на 7 декабря 2026. На newcity.am метр не показан.",
};

async function convertUsdPrices(db: AppDb) {
  const rows = await db.select().from(complexes).where(eq(complexes.priceCurrency, "USD"));
  const now = new Date().toISOString();
  for (const row of rows) {
    if (row.pricePerM2Min == null && row.pricePerM2Max == null) {
      await db.update(complexes).set({ priceCurrency: "AMD", updatedAt: now }).where(eq(complexes.id, row.id));
      continue;
    }
    const artlife = row.name === "ARTLIFE KEMPINSKI RESIDENCES";
    const min = artlife ? 2900000 : Math.round((row.pricePerM2Min ?? row.pricePerM2Max ?? 0) * USD_RATE);
    const max = artlife ? 3500000 : Math.round((row.pricePerM2Max ?? row.pricePerM2Min ?? 0) * USD_RATE);
    const dramNote = USD_DRAM_NOTES[row.name];
    await db.update(complexes).set({
      pricePerM2Min: min,
      pricePerM2Max: max,
      priceCurrency: "AMD",
      priceNote: dramNote ?? `${row.priceNote ? `${row.priceNote} ` : ""}Пересчитано в драмы по курсу ЦБ Армении 359,63 ֏ за $1 на 7 декабря 2026.`,
      updatedAt: now,
    }).where(eq(complexes.id, row.id));
  }
  await db.update(installmentPrograms).set({ currency: "AMD", updatedAt: now }).where(eq(installmentPrograms.currency, "USD"));
  const rateRows: [string, string][] = [
    ["usd_to_amd", String(USD_RATE)],
    ["rate_updated_at", "2026-12-07"],
    ["rate_source", "ЦБ Армении"],
  ];
  for (const [key, value] of rateRows) {
    const [existing] = await db.select().from(appSettings).where(eq(appSettings.key, key));
    if (existing) await db.update(appSettings).set({ value }).where(eq(appSettings.key, key));
    else await db.insert(appSettings).values({ key, value });
  }
}

const OFFICIAL = "2026-12-08-official-5";

async function applyOfficialFacts(db: AppDb) {
  const [flag] = await db.select().from(appSettings).where(eq(appSettings.key, "seed_official"));
  if (flag?.value === OFFICIAL) return;
  const now = new Date().toISOString();
  for (const [name, meta] of Object.entries(developerPhones)) {
    const id = sid("dev", name);
    const [existing] = await db.select().from(developers).where(eq(developers.id, id));
    if (!existing) continue;
    await db.update(developers).set({
      website: meta.website ?? existing.website,
      notes: meta.notes || existing.notes,
      updatedAt: now,
    }).where(eq(developers.id, id));
  }
  for (const item of [...detailed, ...catalogOnly]) {
    await writeOfficial(db, item, now);
  }
  if (flag) await db.update(appSettings).set({ value: OFFICIAL }).where(eq(appSettings.key, "seed_official"));
  else await db.insert(appSettings).values({ key: "seed_official", value: OFFICIAL });
}

async function writeOfficial(db: AppDb, item: SeedComplex, now: string) {
  const id = sid("cx", `${item.developer}:${item.name}`);
  const [existing] = await db.select().from(complexes).where(eq(complexes.id, id));
  if (!existing) {
    await insertComplex(db, item, now);
    return;
  }
  const sourceNote = [item.note, item.sourceNote].filter(Boolean).join(" ");
  await db.update(complexes).set({
    address: item.address || existing.address,
    website: item.website ?? existing.website,
    description: item.description || existing.description,
    features: item.features || existing.features,
    floorsMin: item.floorsMin !== undefined ? item.floorsMin : existing.floorsMin,
    floorsMax: item.floorsMax !== undefined ? item.floorsMax : existing.floorsMax,
    buildingsCount: item.buildingsCount !== undefined ? item.buildingsCount : existing.buildingsCount,
    deliveryLabel: item.delivery || existing.deliveryLabel,
    deliveryYearFrom: item.yearFrom !== undefined ? item.yearFrom : existing.deliveryYearFrom,
    deliveryYearTo: item.yearTo !== undefined ? item.yearTo : existing.deliveryYearTo,
    priceNote: item.priceNote || existing.priceNote,
    areaMin: item.areaMin ?? existing.areaMin,
    areaMax: item.areaMax ?? existing.areaMax,
    parkingNote: item.parking || existing.parkingNote,
    infrastructureNote: item.infra || existing.infrastructureNote,
    sourceExcerpt: item.excerpt || existing.sourceExcerpt,
    sourceNote: sourceNote || existing.sourceNote,
    lastVerifiedAt: item.verified === undefined ? existing.lastVerifiedAt : item.verified,
    updatedAt: now,
    ...(item.syncPrice
      ? { pricePerM2Min: item.ppmMin ?? null, pricePerM2Max: item.ppmMax ?? null }
      : {}),
  }).where(eq(complexes.id, id));

  if (item.phone) {
    const [contact] = await db.select().from(contacts).where(and(eq(contacts.complexId, id), eq(contacts.phone, item.phone)));
    if (!contact) {
      await db.insert(contacts).values({
        id: randomUUID(),
        complexId: id,
        developerId: sid("dev", item.developer),
        name: item.developer,
        phone: item.phone,
        role: "застройщик",
        note: item.phoneNote ?? "",
      });
    }
  }

  if (item.buildings?.length) {
    const linked = await db.select().from(apartments).where(and(eq(apartments.complexId, id)));
    const hasLinks = linked.some((row) => row.buildingId);
    if (!hasLinks) {
      await db.delete(buildings).where(eq(buildings.complexId, id));
      for (const building of item.buildings) {
        await db.insert(buildings).values({
          id: randomUUID(),
          complexId: id,
          name: building.name,
          floors: building.floors ?? null,
          deliveryLabel: building.delivery ?? "",
          notes: building.notes ?? "",
        });
      }
    }
  }

  if (item.programs?.length) {
    const existingPrograms = await db.select().from(installmentPrograms).where(eq(installmentPrograms.complexId, id));
    for (const program of existingPrograms) {
      await db.delete(paymentSchedules).where(eq(paymentSchedules.programId, program.id));
      await db.delete(installmentPrograms).where(eq(installmentPrograms.id, program.id));
    }
    for (const program of item.programs) await insertProgram(db, id, program, now);
  }

  if (item.apartments?.length) {
    const rows = await db.select().from(apartments).where(eq(apartments.complexId, id));
    for (const apartment of item.apartments) {
      const row = rows.find((itemRow) => itemRow.number === apartment.number);
      if (!row) {
        await db.insert(apartments).values({
          id: randomUUID(),
          complexId: id,
          number: apartment.number,
          area: apartment.area ?? null,
          floor: apartment.floor ?? null,
          rooms: apartment.rooms ?? null,
          pricePerM2: apartment.ppm ?? null,
          priceCurrency: item.currency ?? "AMD",
          status: apartment.status,
          note: apartment.note ?? "",
          createdAt: now,
          updatedAt: now,
        });
        continue;
      }
      if (!apartment.note) continue;
      await db.update(apartments).set({ note: apartment.note, updatedAt: now }).where(eq(apartments.id, row.id));
    }
  }
}

async function pruneEmptyDistricts(db: AppDb) {
  const used = await db.selectDistinct({ id: complexes.districtId }).from(complexes);
  const keep = used.map((row) => row.id).filter(Boolean);
  if (keep.length === 0) return;
  await db.delete(districts).where(notInArray(districts.id, keep));
}

async function applyCatalogEnrichment(db: AppDb) {
  const [flag] = await db.select().from(appSettings).where(eq(appSettings.key, "seed_enrichment"));
  if (flag?.value === ENRICHMENT) return;
  const now = new Date().toISOString();

  for (const [name, meta] of Object.entries(developerPhones)) {
    const id = sid("dev", name);
    const [existing] = await db.select().from(developers).where(eq(developers.id, id));
    if (!existing) {
      await db.insert(developers).values({
        id,
        name,
        website: meta.website ?? null,
        phone: meta.phone ?? null,
        notes: meta.notes ?? "",
        createdAt: now,
        updatedAt: now,
      });
      continue;
    }
    await db
      .update(developers)
      .set({
        website: meta.website ?? existing.website,
        phone: meta.phone ?? existing.phone,
        notes: meta.notes || existing.notes,
        updatedAt: now,
      })
      .where(eq(developers.id, id));
  }

  for (const item of catalogOnly) {
    await patchComplex(db, item, now);
  }

  if (flag) {
    await db.update(appSettings).set({ value: ENRICHMENT }).where(eq(appSettings.key, "seed_enrichment"));
  } else {
    await db.insert(appSettings).values({ key: "seed_enrichment", value: ENRICHMENT });
  }
}

async function patchComplex(db: AppDb, item: SeedComplex, now: string) {
  const id = sid("cx", `${item.developer}:${item.name}`);
  const [existing] = await db.select().from(complexes).where(eq(complexes.id, id));
  if (!existing) {
    await insertComplex(db, item, now);
    return;
  }

  const sourceNote = [item.note, item.sourceNote].filter(Boolean).join(" ");
  await db
    .update(complexes)
    .set({
      districtId: sid("dist", item.district),
      address: item.address ?? existing.address,
      website: item.website ?? existing.website,
      description: item.description || existing.description,
      features: item.features || existing.features,
      floorsMin: item.floorsMin ?? existing.floorsMin,
      floorsMax: item.floorsMax ?? existing.floorsMax,
      buildingsCount: item.buildingsCount ?? existing.buildingsCount,
      deliveryLabel: item.delivery || existing.deliveryLabel,
      deliveryYearFrom: item.yearFrom ?? existing.deliveryYearFrom,
      deliveryYearTo: item.yearTo ?? existing.deliveryYearTo,
      pricePerM2Min: item.ppmMin ?? existing.pricePerM2Min,
      pricePerM2Max: item.ppmMax ?? existing.pricePerM2Max,
      priceCurrency: item.currency ?? existing.priceCurrency,
      priceNote: item.priceNote || existing.priceNote,
      areaMin: item.areaMin ?? existing.areaMin,
      areaMax: item.areaMax ?? existing.areaMax,
      parkingNote: item.parking || existing.parkingNote,
      infrastructureNote: item.infra || existing.infrastructureNote,
      dataStatus: item.status ?? existing.dataStatus,
      sourceExcerpt: item.excerpt || existing.sourceExcerpt,
      sourceNote: sourceNote || existing.sourceNote,
      lastVerifiedAt: item.verified === undefined ? existing.lastVerifiedAt : item.verified,
      updatedAt: now,
    })
    .where(eq(complexes.id, id));

  if (item.phone) {
    const [contact] = await db
      .select()
      .from(contacts)
      .where(and(eq(contacts.complexId, id), eq(contacts.phone, item.phone)));
    if (!contact) {
      await db.insert(contacts).values({
        id: randomUUID(),
        complexId: id,
        developerId: sid("dev", item.developer),
        name: item.developer,
        phone: item.phone,
        role: "застройщик",
        note: item.phoneNote ?? "",
      });
    }
  }

  if (item.programs?.length) {
    const existingPrograms = await db.select().from(installmentPrograms).where(eq(installmentPrograms.complexId, id));
    if (existingPrograms.length === 0) {
      for (const program of item.programs) {
        await insertProgram(db, id, program, now);
      }
    }
  }
}

async function insertComplex(db: AppDb, item: SeedComplex, now: string) {
  const id = sid("cx", `${item.developer}:${item.name}`);
  await db.insert(complexes).values({
    id,
    name: item.name,
    developerId: sid("dev", item.developer),
    districtId: sid("dist", item.district),
    address: item.address ?? "",
    website: item.website ?? null,
    description: item.description ?? "",
    features: item.features ?? "",
    constructionStage: item.stage ?? "unknown",
    floorsMin: item.floorsMin ?? null,
    floorsMax: item.floorsMax ?? null,
    buildingsCount: item.buildingsCount ?? item.buildings?.length ?? null,
    deliveryLabel: item.delivery ?? "",
    deliveryYearFrom: item.yearFrom ?? null,
    deliveryYearTo: item.yearTo ?? null,
    pricePerM2Min: item.ppmMin ?? null,
    pricePerM2Max: item.ppmMax ?? null,
    priceCurrency: item.currency ?? "AMD",
    priceNote: item.priceNote ?? "",
    areaMin: item.areaMin ?? null,
    areaMax: item.areaMax ?? null,
    parkingNote: item.parking ?? "",
    infrastructureNote: item.infra ?? "",
    dataStatus: item.status ?? "incomplete",
    sourceExcerpt: item.excerpt ?? "",
    sourceNote: item.note ?? item.sourceNote ?? "",
    lastVerifiedAt: item.verified === undefined ? "2026-12-07" : item.verified,
    createdAt: now,
    updatedAt: now,
  });
  if (item.phone) {
    await db.insert(contacts).values({
      id: randomUUID(),
      complexId: id,
      developerId: sid("dev", item.developer),
      name: item.developer,
      phone: item.phone,
      role: "застройщик",
      note: item.phoneNote ?? "",
    });
  }
  for (const building of item.buildings ?? []) {
    await db.insert(buildings).values({
      id: randomUUID(),
      complexId: id,
      name: building.name,
      floors: building.floors ?? null,
      deliveryLabel: building.delivery ?? "",
      notes: building.notes ?? "",
    });
  }
  for (const apartment of item.apartments ?? []) {
    await db.insert(apartments).values({
      id: randomUUID(),
      complexId: id,
      number: apartment.number,
      area: apartment.area ?? null,
      floor: apartment.floor ?? null,
      rooms: apartment.rooms ?? null,
      pricePerM2: apartment.ppm ?? null,
      priceCurrency: item.currency ?? "AMD",
      status: apartment.status,
      note: apartment.note ?? "",
      createdAt: now,
      updatedAt: now,
    });
  }
  for (const program of item.programs ?? []) {
    await insertProgram(db, id, program, now);
  }
}

async function insertProgram(db: AppDb, complexId: string, program: SeedProgram, now: string) {
  const id = randomUUID();
  await db.insert(installmentPrograms).values({
    id,
    complexId,
    name: program.name,
    downPaymentPercent: program.down ?? null,
    allowZeroDown: program.allowZero || program.down === "0" ? 1 : 0,
    termMonths: program.term ?? null,
    markupType: program.markupType ?? "unknown",
    markupBasis: program.basis ?? "unspecified",
    markupPercent: program.percent ?? null,
    paymentFrequency: program.frequency ?? (program.slices ? "custom" : "monthly"),
    specialTerms: program.special ?? "",
    comment: program.comment ?? "",
    pricePerM2Override: program.priceOverride ?? null,
    currency: program.currency ?? "AMD",
    slicesJson: program.slices ? JSON.stringify(program.slices) : null,
    createdAt: now,
    updatedAt: now,
  });
  for (const [index, slice] of (program.slices ?? []).entries()) {
    await db.insert(paymentSchedules).values({
      id: randomUUID(),
      programId: id,
      seq: index + 1,
      label: slice.label,
      dueOffsetMonths: slice.offsetMonths,
      percentOfPrice: slice.percent,
      note: "",
    });
  }
}
