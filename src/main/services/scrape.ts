import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import * as cheerio from "cheerio";
import type { AppDb } from "../db/client";
import { complexes, scrapingRuns, scrapingSources } from "../db/schema";

export interface ScrapeDiff {
  field: string;
  label: string;
  before: string;
  after: string;
}

const BLOCKED = /captcha|cf-challenge|just a moment|attention required|access denied/i;

export async function checkSource(db: AppDb, sourceId: string) {
  const [source] = await db.select().from(scrapingSources).where(eq(scrapingSources.id, sourceId));
  if (!source) throw new Error("Источник не найден.");
  const started = new Date().toISOString();
  const [complex] = await db.select().from(complexes).where(eq(complexes.id, source.complexId));
  let status = "error";
  let message = "";
  let diff: ScrapeDiff[] = [];
  try {
    const result = source.adapterId === "playwright" ? await scrapePlaywright(source.url) : await scrapeHttp(source.url);
    status = result.ok ? "ok" : "unsupported";
    message = result.message;
    if (result.pricePerM2 && complex) {
      const before = complex.pricePerM2Min == null ? "" : String(complex.pricePerM2Min);
      const after = String(result.pricePerM2);
      if (before !== after) diff.push({ field: "pricePerM2Min", label: "Цена м² от", before, after });
    }
    if (result.apartments?.length) {
      diff.push({
        field: "apartments",
        label: "Квартиры со страницы",
        before: "",
        after: JSON.stringify(result.apartments),
      });
    }
  } catch (error) {
    message = error instanceof Error ? error.message : "Не удалось получить страницу.";
  }
  const finished = new Date().toISOString();
  await db.update(scrapingSources).set({ lastCheckedAt: finished, lastStatus: status, lastError: status === "ok" ? "" : message }).where(eq(scrapingSources.id, sourceId));
  const runId = randomUUID();
  await db.insert(scrapingRuns).values({
    id: runId,
    sourceId,
    complexId: source.complexId,
    startedAt: started,
    finishedAt: finished,
    status,
    message,
    diffJson: JSON.stringify(diff),
    applied: 0,
  });
  return { runId, status, message, diff, checkedAt: finished };
}

async function scrapeHttp(url: string) {
  const response = await fetch(url, {
    redirect: "follow",
    headers: { "user-agent": "REALTY-CRM/1.0 (local broker archive; +https://localhost)", accept: "text/html" },
  });
  if (response.status === 401 || response.status === 403) {
    return { ok: false, message: `Сайт ответил ${response.status}. Доступ ограничен, обход авторизации не выполняется. Обновите данные вручную.` };
  }
  if (!response.ok) return { ok: false, message: `Сайт ответил ${response.status}. Обновите данные вручную.` };
  const html = await response.text();
  if (BLOCKED.test(html.slice(0, 4000))) {
    return { ok: false, message: "Страница закрыта проверкой или ограничением доступа. Обход не выполняется. Обновите данные вручную." };
  }
  const $ = cheerio.load(html);
  const found: { number?: string; area?: number; rooms?: number; floor?: number; price?: number; status?: string }[] = [];
  let pricePerM2: number | undefined;
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const data = JSON.parse($(el).text());
      const nodes = Array.isArray(data) ? data : [data];
      for (const node of nodes) collectJsonLd(node, found, (value) => {
        pricePerM2 = value;
      });
    } catch {
      /* неструктурированный блок пропускается */
    }
  });
  if (!found.length && !pricePerM2) {
    return { ok: false, message: "Страница открылась, но для этого сайта нет адаптера: структурированных данных о квартирах и цене не найдено. Добавьте отдельный адаптер или обновите карточку вручную. Значения со страницы не угадывались." };
  }
  return { ok: true, message: "Найдены только явно размеченные данные. Проверьте отличия перед записью.", apartments: found, pricePerM2 };
}

function collectJsonLd(node: unknown, apartments: { number?: string; area?: number; rooms?: number; floor?: number; price?: number; status?: string }[], setPrice: (n: number) => void) {
  if (!node || typeof node !== "object") return;
  const record = node as Record<string, unknown>;
  const type = String(record["@type"] ?? "");
  if (type === "Offer" || type === "Product") {
    const price = Number(record.price ?? (record.offers as { price?: unknown } | undefined)?.price);
    if (Number.isFinite(price) && price > 0) setPrice(price);
  }
  if (type === "Apartment" || type === "Accommodation" || type === "Residence") {
    const area = numberFrom(record.floorSize);
    apartments.push({
      number: typeof record.name === "string" ? record.name : undefined,
      area: area ?? undefined,
      rooms: numberFrom(record.numberOfRooms) ?? undefined,
      floor: numberFrom(record.floorLevel) ?? undefined,
    });
  }
  for (const value of Object.values(record)) {
    if (value && typeof value === "object") collectJsonLd(value, apartments, setPrice);
  }
}

function numberFrom(value: unknown): number | null {
  if (typeof value === "number") return value;
  if (value && typeof value === "object" && "value" in value) {
    const n = Number((value as { value?: unknown }).value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

async function scrapePlaywright(url: string) {
  try {
    const playwright = await import("playwright");
    const browser = await playwright.chromium.launch({ headless: true });
    try {
      const page = await browser.newPage();
      const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 20000 });
      const status = response?.status() ?? 0;
      if (status === 401 || status === 403) {
        return { ok: false, message: "Страница требует доступ, который CRM не обходит. Обновите данные вручную." };
      }
      const html = await page.content();
      if (BLOCKED.test(html.slice(0, 4000))) {
        return { ok: false, message: "Сайт показал проверку доступа. Она не обходится." };
      }
      return { ok: false, message: "JavaScript-страница открылась, но отдельный адаптер под этот сайт ещё не подключён. Данные не извлекались наугад." };
    } finally {
      await browser.close();
    }
  } catch {
    return { ok: false, message: "Для этого источника выбран Playwright, но пакет не установлен или браузер не скачан. CRM продолжает работать с ручными данными." };
  }
}

export async function markRunApplied(db: AppDb, runId: string) {
  await db.update(scrapingRuns).set({ applied: 1 }).where(eq(scrapingRuns.id, runId));
}
