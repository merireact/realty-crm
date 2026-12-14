export function money(value: number | string | null | undefined, currency = "AMD") {
  if (value === null || value === undefined || value === "") return "—";
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  const formatted = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(Math.round(n));
  return currency === "USD" ? `$${formatted}` : `${formatted} ֏`;
}

export function ppm(min: number | null, max: number | null, currency: string) {
  if (min == null && max == null) return "цена не указана";
  if (min != null && max != null && min !== max) return `${money(min, currency)} – ${money(max, currency)}`;
  return `от ${money(min ?? max, currency)}`;
}

export function areaRange(min: number | null, max: number | null) {
  if (min == null && max == null) return "—";
  if (min != null && max != null && min !== max) return `${min}–${max} м²`;
  return `${min ?? max} м²`;
}

export function floors(min: number | null, max: number | null) {
  if (min == null && max == null) return "—";
  if (min != null && max != null && min !== max) return `${min}–${max}`;
  return String(min ?? max);
}

/** Street-level address without leading city/district (shown separately). */
export function streetAddress(address: string | null | undefined, districtName?: string | null) {
  if (!address?.trim()) return "";
  const drop = new Set(
    [districtName, "Ереван", "Yerevan", "г. Ереван", "г.Ереван"]
      .filter((value): value is string => Boolean(value?.trim()))
      .flatMap((value) => {
        const trimmed = value.trim();
        return [trimmed.toLowerCase(), trimmed.replace(/^г\.\s*/i, "").toLowerCase()];
      }),
  );
  const parts = address.split(",").map((part) => part.trim()).filter(Boolean);
  while (parts.length > 1 && drop.has(parts[0].toLowerCase().replace(/^г\.\s*/i, ""))) {
    parts.shift();
  }
  return parts.join(", ");
}

export async function unwrap<T>(promise: Promise<{ ok: boolean; data?: T; error?: string }>) {
  const result = await promise;
  if (!result.ok) throw new Error(result.error || "Не удалось выполнить действие.");
  return result.data as T;
}

export const statusText: Record<string, string> = {
  available: "Свободна",
  reserved: "Забронирована",
  sold: "Продана",
  unknown: "Неизвестно",
};

export const stageText: Record<string, string> = {
  unknown: "Не указана",
  planned: "Планируется",
  foundation: "Фундамент",
  construction: "Строится",
  finishing: "Отделка",
  commissioned: "Сдан",
};

export const markupText: Record<string, string> = {
  none: "Без удорожания",
  fixed: "Фиксированное",
  monthly: "Помесячное",
  yearly: "Ежегодное",
  custom: "Свой график",
  unknown: "Не указано",
};

const ABSENCE =
  /не найден|не опубликован|не выложен|не назван|не пишет|не описыва|не подтверж|не подставлен|не сведен|не расписан|графика нет|прайса нет|цены нет|не сайт|источник\b|вторичн|проверено|404|ошибк|в карточке|в поле |в шапке|оставлен|прежн|не сходит|не повтор|не выделен|не добавлен|открыл|в расчёт не|не перенес|не был[аио]|не стоит|не печата|не виден/i;

function hasFactNumber(value: string) {
  const stripped = value
    .replace(/\b\d{1,2}\s+(январ\p{L}*|феврал\p{L}*|март\p{L}*|апрел\p{L}*|ма[йя]|июн\p{L}*|июл\p{L}*|август\p{L}*|сентябр\p{L}*|октябр\p{L}*|ноябр\p{L}*|декабр\p{L}*)(?:\s+\d{4})?/giu, "")
    .replace(/\b20\d{2}\b/g, "");
  return /\d/.test(stripped);
}

function stripLead(value: string) {
  return value
    .replace(/^(на|в|у)\s+[a-z0-9.-]+\.(am|com|ae)\b[:\s]*/i, "")
    .replace(/^на сайте[:,]?\s*/i, "")
    .replace(/\bиз презентации[:,]?\s*/gi, "")
    .replace(/^(?:в\s+)?презентаци\p{L}*(?:\s+\d{1,2}\s+\p{L}+(?:\s+\d{4})?)?\s*(?::\s*|была\s+|пишет[,:]?\s*)?/iu, "")
    .replace(/^(?:в тексте\s+)?(wse|dignisi|segment|faq)\b[^:.]{0,80}:\s*/i, "")
    .replace(/^не сайт застройщика[.:]\s*/i, "")
    .replace(/,?\s*не сайт застройщика(?![\p{L}\d])[:,]?/giu, "")
    .trim();
}

/** Keeps answers (floors, prices, terms). Drops notes about where a fact was searched and what was missing. */
export function cardFacts(text: string | null | undefined): string {
  if (!text?.trim()) return "";
  const kept: string[] = [];
  for (const sentence of text.split(/(?<=[.!?;])\s+/)) {
    const clauses = sentence.split(
      /,\s*(?=(?:цена|срок|число|остаток|процент|взнос|график|этажность|сдача|парковка|площад\p{L}*|прайс|дата)\s+не\s+)/iu,
    );
    for (let clause of clauses) {
      clause = stripLead(clause).replace(/^[,;:\s]+|[,;:\s]+$/g, "").replace(/\s+/g, " ");
      if (!clause || !/[\p{L}\d]/u.test(clause)) continue;
      const missing = ABSENCE.test(clause);
      if (missing && !hasFactNumber(clause)) continue;
      if (/не\s+(?:расписан|опубликован|найден|выложен|указан|назван|подтверж|подставлен|сведен|добавлен|повтор|пишет|публику)/i.test(clause)) continue;
      if (/^(источник|не сайт|проверено|wse|dignisi|segment|пока нет|нет)(?=\s|$|[,.:])/i.test(clause)) continue;
      if (/в шапке|не сходится|не выводится|совпадают с презентацией|без этой разбивки|на artco\.am|не сказано|заголовок на|оба утверждения|на одной странице|этих процентов нет|нет ни этой|не напечатан|не описан|требующ\p{L}* уточнен|в абзаце|той же|в скобках|без цены|этой цены нет|на открытых страницах|без этих дат|не показан|загруженной таблице|на весь комплекс/iu.test(clause)) continue;
      clause = clause
        .replace(/\s+у\s+(WSE|Dignisi|Segment)(\s+и\s+у\s+(WSE|Dignisi|Segment))?/gi, "")
        .replace(/\bисточник\s+/gi, "")
        .replace(/\b(WSE|Dignisi|Segment)\b[:,]?/gi, "")
        .replace(/,?\s*не\s+[a-z0-9.-]+\.(am|com|ae)\b/gi, "")
        .replace(/\s*(только\s+)?((в|из|по)\s+)?презентаци\p{L}*/giu, "")
        .replace(/\s*[—-]\s*презентаци\p{L}*/giu, "")
        .replace(/\s*прежн\p{L}*\s+карточк\p{L}*/giu, "")
        .replace(/\s{2,}/g, " ")
        .replace(/писала,\s*что\s*/gi, "")
        .replace(/^(текст сайта|сайт|argo|новость сайта от [^:]{0,40}|условие слайда)[:,]?\s*/i, "")
        .replace(/^[,;:\s—.-]+|[,;:\s—.-]+$/g, "")
        .trim();
      if (!clause || !/[\p{L}\d]/u.test(clause)) continue;
      if (/^(так написано|и|в|слайд|писала)(?=\s|$|[,.:])/i.test(clause)) continue;
      if (/на этой карточке|одна квартира на|не схема|этого нет/i.test(clause)) continue;
      if (((clause.match(/[A-Za-z]/g) || []).length) > 45) continue;
      kept.push(clause);
    }
  }
  return kept.join(". ").replace(/\s+\./g, ".").replace(/\.{2,}/g, ".").trim();
}

export const basisText: Record<string, string> = {
  unspecified: "база процента не указана",
  base_price: "от полной стоимости",
  balance: "от остатка после взноса",
  declining_balance: "от убывающего остатка",
};
