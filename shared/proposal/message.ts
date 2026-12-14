export type ProposalLang = "ru" | "hy" | "en";
export type ProposalTemplate = "short" | "full" | "card";

export interface ProposalInput {
  lang: ProposalLang;
  template: ProposalTemplate;
  includeFeatures: boolean;
  includeAddress: boolean;
  includePayment: boolean;
  complexName: string;
  developer: string;
  district: string;
  address: string;
  area: string | null;
  rooms: string | null;
  floor: string | null;
  price: string | null;
  downPayment: string | null;
  term: string | null;
  monthly: string | null;
  markup: string | null;
  features: string | null;
  delivery: string | null;
  brokerName: string;
  brokerPhone: string;
  warnings: string[];
  /** Structured values for the "card" template (optional; the card falls back to text fields) */
  roomsCount?: number | null;
  floorNumber?: number | null;
  downPercent?: string | null;
  termMonths?: number | null;
}

const L = {
  ru: {
    hello: "Здравствуйте!",
    offer: "Предлагаю вариант в новостройке Еревана.",
    complex: "ЖК",
    developer: "Застройщик",
    district: "Район",
    address: "Адрес",
    area: "Площадь",
    rooms: "Комнат",
    floor: "Этаж",
    price: "Стоимость",
    down: "Первоначальный взнос",
    term: "Срок рассрочки",
    monthly: "Ежемесячный платёж",
    markup: "Удорожание",
    delivery: "Срок сдачи",
    features: "О комплексе",
    months: "мес.",
    contact: "Если формат подходит, могу сразу показать расчёт и свободные планировки.",
    missing: "Часть условий в базе не заполнена и в сообщение не включена.",
  },
  hy: {
    hello: "Բարև ձեզ։",
    offer: "Առաջարկում եմ բնակարան Երևանի նորակառույցում։",
    complex: "Համալիր",
    developer: "Կառուցապատող",
    district: "Վարչական շրջան",
    address: "Հասցե",
    area: "Մակերես",
    rooms: "Սենյակներ",
    floor: "Հարկ",
    price: "Արժեք",
    down: "Կանխավճար",
    term: "Ապառիկի ժամկետ",
    monthly: "Ամսական վճար",
    markup: "Թանկացում",
    delivery: "Հանձնում",
    features: "Համալիրի մասին",
    months: "ամիս",
    contact: "Եթե ձևաչափը հարմար է, կարող եմ ուղարկել հաշվարկը և ազատ հատակագծերը։",
    missing: "Պայմանների մի մասը բազայում լրացված չէ և հաղորդագրության մեջ չի ներառվել։",
  },
  en: {
    hello: "Hello,",
    offer: "Here is a new-build option in Yerevan.",
    complex: "Project",
    developer: "Developer",
    district: "District",
    address: "Address",
    area: "Area",
    rooms: "Bedrooms",
    floor: "Floor",
    price: "Price",
    down: "Down payment",
    term: "Installment term",
    monthly: "Monthly payment",
    markup: "Markup",
    delivery: "Handover",
    features: "About the project",
    months: "months",
    contact: "If this fits, I can send the payment schedule and available layouts.",
    missing: "Some terms are not in the database and were left out of this message.",
  },
} as const;

function line(label: string, value: string | null | undefined): string | null {
  if (!value || !value.trim() || value.trim() === "—") return null;
  return `${label}: ${value.trim()}`;
}

const RU_ROOMS: Record<number, string> = {
  1: "Однокомнатная",
  2: "Двухкомнатная",
  3: "Трёхкомнатная",
  4: "Четырёхкомнатная",
  5: "Пятикомнатная",
};

function ruMonths(n: number): string {
  const mod100 = n % 100;
  const mod10 = n % 10;
  if (mod100 >= 11 && mod100 <= 14) return "месяцев";
  if (mod10 === 1) return "месяц";
  if (mod10 >= 2 && mod10 <= 4) return "месяца";
  return "месяцев";
}

function cardMonths(lang: ProposalLang, n: number): string {
  if (lang === "ru") return `${n} ${ruMonths(n)}`;
  if (lang === "hy") return `${n} ամիս`;
  return `${n} months`;
}

const KEYCAP = ["0️⃣", "1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣", "9️⃣"];

const CARD = {
  ru: {
    flat: "квартира",
    flatFallback: (n: number) => `${n}-комнатная квартира`,
    area: "Площадь",
    floor: "Этаж",
    floorValue: (n: number) => `${n}-й`,
    price: "Стоимость",
    installment: "Рассрочка",
    monthly: "Ежемесячный платёж",
    conditions: "Условия рассрочки",
    down: (p: string) => `${p}% первоначальный`,
    downText: (v: string) => `Первоначальный взнос — ${v}`,
    term: (v: string) => `Срок рассрочки — ${v}`,
    complex: "ЖК",
    delivery: "Срок сдачи",
    features: "О комплексе",
  },
  hy: {
    flat: "բնակարան",
    flatFallback: (n: number) => `${n}-սենյականոց բնակարան`,
    area: "Մակերես",
    floor: "Հարկ",
    floorValue: (n: number) => `${n}-րդ`,
    price: "Արժեք",
    installment: "Ապառիկ",
    monthly: "Ամսական վճար",
    conditions: "Ապառիկի պայմաններ",
    down: (p: string) => `${p}% կանխավճար`,
    downText: (v: string) => `Կանխավճար — ${v}`,
    term: (v: string) => `Ապառիկի ժամկետ — ${v}`,
    complex: "Համալիր",
    delivery: "Հանձնում",
    features: "Համալիրի մասին",
  },
  en: {
    flat: "apartment",
    flatFallback: (n: number) => `${n}-bedroom apartment`,
    area: "Area",
    floor: "Floor",
    floorValue: (n: number) => {
      const mod100 = n % 100;
      if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
      return `${n}${["th", "st", "nd", "rd"][n % 10 < 4 ? n % 10 : 0]}`;
    },
    price: "Price",
    installment: "Installment",
    monthly: "Monthly payment",
    conditions: "Installment terms",
    down: (p: string) => `${p}% down payment`,
    downText: (v: string) => `Down payment — ${v}`,
    term: (v: string) => `Installment term — ${v}`,
    complex: "Project",
    delivery: "Handover",
    features: "About the project",
  },
} as const;

function cardTitle(input: ProposalInput): string {
  const c = CARD[input.lang];
  const n = input.roomsCount ?? (input.rooms && /^\d+$/.test(input.rooms.trim()) ? Number(input.rooms) : null);
  if (n == null) return input.lang === "ru" ? "Квартира" : c.flat.charAt(0).toUpperCase() + c.flat.slice(1);
  if (input.lang === "ru") return RU_ROOMS[n] ? `${RU_ROOMS[n]} ${c.flat}` : c.flatFallback(n);
  return c.flatFallback(n);
}

/** One card in the style "1️⃣ Трёхкомнатная квартира / 📐 Площадь / 💰 Стоимость / 📅 Рассрочка …" */
export function buildProposalCard(input: ProposalInput, index = 1): string {
  const c = CARD[input.lang];
  const mark = index >= 1 && index <= 9 ? KEYCAP[index] : `${index}.`;
  const blocks: string[] = [`${mark} ${cardTitle(input)}`];
  const place = [input.complexName ? `${c.complex} ${input.complexName}` : "", input.district, input.includeAddress ? input.address : ""]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(", ");
  if (place) blocks.push(`📍 ${place}`);
  if (input.area?.trim()) blocks.push(`📐 ${c.area}: ${input.area.trim()}`);
  const floor = input.floorNumber ?? (input.floor && /^\d+$/.test(input.floor.trim()) ? Number(input.floor) : null);
  if (floor != null) blocks.push(`🏢 ${c.floor}: ${c.floorValue(floor)}`);
  else if (input.floor?.trim()) blocks.push(`🏢 ${c.floor}: ${input.floor.trim()}`);
  if (input.price?.trim()) blocks.push(`💰 ${c.price}: ${input.price.trim()}`);
  if (input.delivery?.trim()) blocks.push(`🗓 ${c.delivery}: ${input.delivery.trim()}`);
  if (input.includePayment) {
    const months = input.termMonths && input.termMonths > 0 ? input.termMonths : null;
    if (months) blocks.push(`📅 ${c.installment}: ${cardMonths(input.lang, months)}`);
    if (input.monthly?.trim() && months) blocks.push(`💳 ${c.monthly}: ${input.monthly.trim()}`);
    const conditions: string[] = [];
    if (input.downPercent != null && input.downPercent !== "") conditions.push(c.down(input.downPercent));
    else if (input.downPayment?.trim() && months) conditions.push(c.downText(input.downPayment.trim()));
    if (months) conditions.push(c.term(cardMonths(input.lang, months)));
    if (conditions.length && months) blocks.push(`✨ ${c.conditions}:\n\n${conditions.map((item) => ` ● ${item}`).join("\n")}`);
  }
  if (input.includeFeatures && input.features?.trim()) blocks.push(`${c.features}:\n${input.features.trim()}`);
  const broker = [input.brokerName, input.brokerPhone].filter(Boolean).join(" · ");
  if (broker) blocks.push(broker);
  return blocks.join("\n\n");
}

export function buildProposal(input: ProposalInput): string {
  if (input.template === "card") return buildProposalCard(input);
  const t = L[input.lang];
  const rows = [
    line(t.complex, input.complexName),
    line(t.developer, input.developer),
    line(t.district, input.district),
    input.includeAddress ? line(t.address, input.address) : null,
    line(t.area, input.area),
    line(t.rooms, input.rooms),
    line(t.floor, input.floor),
    line(t.price, input.price),
    line(t.delivery, input.delivery),
  ];
  if (input.includePayment) {
    rows.push(line(t.down, input.downPayment), line(t.term, input.term), line(t.monthly, input.monthly), line(t.markup, input.markup));
  }
  const body = rows.filter(Boolean).join("\n");
  const features = input.includeFeatures && input.features?.trim() ? `\n\n${t.features}:\n${input.features.trim()}` : "";
  const warn = input.warnings.length ? `\n\n${t.missing}` : "";
  const broker = [input.brokerName, input.brokerPhone].filter(Boolean).join(" · ");
  if (input.template === "short") {
    return [t.hello, "", body, features, warn, "", broker].filter((part) => part !== null).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }
  return [t.hello, t.offer, "", body, features, warn, "", t.contact, broker].join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
