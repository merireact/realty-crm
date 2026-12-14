import { calculateInstallment, type PercentSlice } from "../finance/calculator";

export type QuizMode = "district" | "photo" | "delivery" | "price" | "installment" | "client";

export interface TrainingProgram {
  name: string;
  downPaymentPercent: string | null;
  allowZeroDown?: boolean;
  termMonths: number | null;
  markupType: string;
  markupPercent: string | null;
  pricePerM2Override: number | null;
  currency: "AMD" | "USD";
  slices: PercentSlice[] | null;
  comment: string;
  specialTerms: string;
}

/** Minimal complex snapshot for quiz generation. */
export interface TrainingComplex {
  id: string;
  name: string;
  districtId: string;
  districtName: string;
  primaryPhotoId: string | null;
  /** All photos of the complex (primary first). Falls back to the primary photo only. */
  photoIds?: string[];
  deliveryLabel: string;
  deliveryYearFrom: number | null;
  deliveryYearTo: number | null;
  pricePerM2Min: number | null;
  pricePerM2Max: number | null;
  areaMin: number | null;
  /** Cheapest known apartment total, if any. */
  minApartmentPrice: number | null;
  priceCurrency: "AMD" | "USD";
  programs: TrainingProgram[];
}

export interface QuizChoice {
  id: string;
  label: string;
}

export interface DistrictQuestion {
  kind: "district";
  id: string;
  prompt: string;
  complexName: string;
  choices: QuizChoice[];
  correctChoiceId: string;
  explanation: string;
}

export interface PhotoQuestion {
  kind: "photo";
  id: string;
  prompt: string;
  /** Main photo (first of `photoIds`). */
  photoId: string;
  /** Every photo of the complex, main first, so the learner can look through all of them. */
  photoIds: string[];
  choices: QuizChoice[];
  correctChoiceId: string;
  explanation: string;
}

export interface DeliveryQuestion {
  kind: "delivery";
  id: string;
  prompt: string;
  complexName: string;
  choices: QuizChoice[];
  correctChoiceId: string;
  explanation: string;
}

export interface PriceQuestion {
  kind: "price";
  id: string;
  prompt: string;
  complexName: string;
  choices: QuizChoice[];
  correctChoiceId: string;
  explanation: string;
}

export interface InstallmentQuestion {
  kind: "installment";
  id: string;
  prompt: string;
  complexName: string;
  choices: QuizChoice[];
  correctChoiceId: string;
  explanation: string;
}

export interface ClientBrief {
  maxDownPaymentAmd: number;
  deliveryYearMax: number;
}

export interface ClientQuestion {
  kind: "client";
  id: string;
  prompt: string;
  brief: ClientBrief;
  choices: QuizChoice[];
  /** Exactly one correct among choices. */
  correctChoiceId: string;
  explanation: string;
}

export type QuizQuestion =
  | DistrictQuestion
  | PhotoQuestion
  | DeliveryQuestion
  | PriceQuestion
  | InstallmentQuestion
  | ClientQuestion;

export type Rng = () => number;

const CLIENT_SCENARIOS: ClientBrief[] = [
  { maxDownPaymentAmd: 5_000_000, deliveryYearMax: 2031 },
  { maxDownPaymentAmd: 8_000_000, deliveryYearMax: 2029 },
  { maxDownPaymentAmd: 3_000_000, deliveryYearMax: 2030 },
  { maxDownPaymentAmd: 10_000_000, deliveryYearMax: 2028 },
  { maxDownPaymentAmd: 15_000_000, deliveryYearMax: 2027 },
  { maxDownPaymentAmd: 6_000_000, deliveryYearMax: 2032 },
  { maxDownPaymentAmd: 12_000_000, deliveryYearMax: 2030 },
  { maxDownPaymentAmd: 4_000_000, deliveryYearMax: 2029 },
  { maxDownPaymentAmd: 7_000_000, deliveryYearMax: 2031 },
  { maxDownPaymentAmd: 20_000_000, deliveryYearMax: 2028 },
];

export function mulberry32(seed: number): Rng {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(items: T[], rng: Rng): T {
  return items[Math.floor(rng() * items.length)]!;
}

function shuffle<T>(items: T[], rng: Rng): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

function uniqueBy<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    const k = key(item);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(item);
  }
  return out;
}

function formatAmd(value: number): string {
  return `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(value)} ֏`;
}

function formatMoney(value: number, currency: "AMD" | "USD"): string {
  const formatted = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(Math.round(value));
  return currency === "USD" ? `$${formatted}` : `${formatted} ֏`;
}

function formatPpm(min: number | null, max: number | null, currency: "AMD" | "USD"): string {
  if (min == null && max == null) return "цена не указана";
  if (min != null && max != null && min !== max) return `${formatMoney(min, currency)} – ${formatMoney(max, currency)}`;
  return `от ${formatMoney(min ?? max!, currency)}`;
}

export function deliveryYear(complex: TrainingComplex): number | null {
  return complex.deliveryYearFrom ?? complex.deliveryYearTo;
}

/** Stable choice id + display label for a complex's delivery date. */
export function deliveryChoice(complex: TrainingComplex): { id: string; label: string } | null {
  const label = complex.deliveryLabel.trim();
  if (label) return { id: `label:${label}`, label };
  const year = deliveryYear(complex);
  if (year == null) return null;
  return { id: `year:${year}`, label: String(year) };
}

/** Stable choice id + display label for a complex's price per m². */
export function priceChoice(complex: TrainingComplex): { id: string; label: string } | null {
  const min = complex.pricePerM2Min;
  const max = complex.pricePerM2Max;
  if (min == null && max == null) return null;
  const currency = complex.priceCurrency;
  return {
    id: `ppm:${currency}:${min ?? ""}:${max ?? ""}`,
    label: formatPpm(min, max, currency),
  };
}

function schemeName(name: string): string {
  return name
    .replace(/^(WSE|Dignisi|Segment|Презентация)\s*[:,]\s*/i, "")
    .replace(/^(WSE|Dignisi|Segment)\s+/i, "")
    .trim();
}

function downText(program: TrainingProgram): string | null {
  if (program.downPaymentPercent != null && program.downPaymentPercent !== "") return `${program.downPaymentPercent}%`;
  if (program.allowZeroDown) return "0%";
  return null;
}

function markupText(program: TrainingProgram): string | null {
  if (program.markupType === "none") return "без удорожания";
  if (program.markupPercent) return `${program.markupPercent}%`;
  if (/без процент/i.test(`${program.comment} ${program.specialTerms}`)) return "без процентов";
  if (program.markupType === "fixed") return "фиксированное удорожание";
  if (program.markupType === "monthly") return "помесячное удорожание";
  if (program.markupType === "yearly") return "ежегодное удорожание";
  return null;
}

/** Stable choice id + display label for one installment program. */
export function programChoice(program: TrainingProgram): { id: string; label: string } | null {
  const down = downText(program);
  const term = program.termMonths != null ? `${program.termMonths} мес.` : null;
  const markup = markupText(program);
  const name = schemeName(program.name);
  if (!down && !term && !name) return null;

  const parts = [down, term, markup].filter((part): part is string => Boolean(part));
  if (parts.length >= 2) {
    return { id: `prog:${parts.join("|")}`, label: parts.join(" · ") };
  }
  if (name) {
    const label = parts.length ? `${name} · ${parts.join(" · ")}` : name;
    return { id: `name:${label}`, label };
  }
  return { id: `prog:${parts[0]}`, label: parts[0]! };
}

export function complexProgramChoices(complex: TrainingComplex): { id: string; label: string }[] {
  return uniqueBy(
    complex.programs.map(programChoice).filter((choice): choice is { id: string; label: string } => choice != null),
    (choice) => choice.id,
  );
}

function toAmd(amount: number, currency: "AMD" | "USD", usdToAmd: number | null): number | null {
  if (currency === "AMD") return amount;
  if (!usdToAmd || usdToAmd <= 0) return null;
  return Math.round(amount * usdToAmd);
}

/** Lowest calculable down payment across programs for the cheapest unit estimate. */
export function estimateMinDownAmd(complex: TrainingComplex, usdToAmd: number | null = null): number | null {
  const area = complex.areaMin;
  const ppm = complex.pricePerM2Min;
  let basePrice = complex.minApartmentPrice;
  let currency: "AMD" | "USD" = complex.priceCurrency;
  if (basePrice == null && area != null && ppm != null) {
    basePrice = Math.round(area * ppm);
  }
  if (basePrice == null && !complex.programs.some((p) => p.allowZeroDown || p.downPaymentPercent === "0")) {
    return null;
  }

  let best: number | null = null;
  for (const program of complex.programs) {
    if (program.allowZeroDown || program.downPaymentPercent === "0") {
      best = best == null ? 0 : Math.min(best, 0);
      continue;
    }
    const down = program.downPaymentPercent;
    if (down == null) continue;

    let fullPrice = basePrice;
    let priceCurrency = currency;
    if (program.pricePerM2Override != null && area != null) {
      fullPrice = Math.round(program.pricePerM2Override * area);
      priceCurrency = program.currency;
    }
    if (fullPrice == null) continue;

    const calc = program.slices?.length
      ? calculateInstallment({
          fullPrice: String(fullPrice),
          downPaymentMode: "percent",
          downPayment: down,
          termMonths: program.termMonths ?? 0,
          markupType: "none",
          paymentScheme: "percent_slices",
          percentSlices: program.slices,
          currency: priceCurrency,
        })
      : calculateInstallment({
          fullPrice: String(fullPrice),
          downPaymentMode: "percent",
          downPayment: down,
          termMonths: program.termMonths ?? 12,
          markupType: "none",
          paymentScheme: "equal",
          currency: priceCurrency,
        });

    if (!calc.downPaymentAmount) continue;
    const amd = toAmd(Number(calc.downPaymentAmount), calc.currency, usdToAmd);
    if (amd == null) continue;
    best = best == null ? amd : Math.min(best, amd);
  }
  return best;
}

export function fitsClientBrief(
  complex: TrainingComplex,
  brief: ClientBrief,
  usdToAmd: number | null = null,
): { ok: boolean; reasons: string[]; blockers: string[] } {
  const reasons: string[] = [];
  const blockers: string[] = [];
  const year = deliveryYear(complex);
  if (year == null) blockers.push("срок сдачи не указан");
  else if (year > brief.deliveryYearMax) blockers.push(`сдача ${complex.deliveryLabel || year} позже ${brief.deliveryYearMax}`);
  else reasons.push(`сдача до ${brief.deliveryYearMax} (${complex.deliveryLabel || year})`);

  const down = estimateMinDownAmd(complex, usdToAmd);
  if (down == null) blockers.push("нельзя оценить первоначальный взнос");
  else if (down > brief.maxDownPaymentAmd) blockers.push(`взнос от ${formatAmd(down)} больше ${formatAmd(brief.maxDownPaymentAmd)}`);
  else reasons.push(`взнос от ${formatAmd(down)} ≤ ${formatAmd(brief.maxDownPaymentAmd)}`);

  return { ok: blockers.length === 0, reasons, blockers };
}

function buildChoices(
  correct: { id: string; label: string },
  pool: { id: string; label: string }[],
  rng: Rng,
  count = 4,
): QuizChoice[] {
  const distractors = shuffle(
    uniqueBy(
      pool.filter((item) => item.id !== correct.id && item.label !== correct.label),
      (item) => item.id,
    ),
    rng,
  ).slice(0, Math.max(0, count - 1));
  return shuffle([correct, ...distractors], rng);
}

export function generateDistrictQuestion(complexes: TrainingComplex[], rng: Rng = Math.random): DistrictQuestion | null {
  const withDistrict = complexes.filter((c) => c.districtName.trim());
  const districts = uniqueBy(
    withDistrict.map((c) => ({ id: c.districtId, label: c.districtName })),
    (d) => d.id,
  );
  if (withDistrict.length < 2 || districts.length < 2) return null;

  const target = pick(withDistrict, rng);
  const choices = buildChoices(
    { id: target.districtId, label: target.districtName },
    districts,
    rng,
  );
  if (choices.length < 2) return null;

  return {
    kind: "district",
    id: `district:${target.id}:${choices.map((c) => c.id).join(",")}`,
    prompt: `В каком районе находится «${target.name}»?`,
    complexName: target.name,
    choices,
    correctChoiceId: target.districtId,
    explanation: `«${target.name}» — район ${target.districtName}.`,
  };
}

/** All photo ids of a complex, main photo first, without duplicates. */
export function complexPhotoIds(complex: TrainingComplex): string[] {
  const ids = [complex.primaryPhotoId, ...(complex.photoIds ?? [])].filter((id): id is string => Boolean(id));
  return [...new Set(ids)];
}

export function generatePhotoQuestion(complexes: TrainingComplex[], rng: Rng = Math.random): PhotoQuestion | null {
  const withPhoto = complexes.filter((c) => complexPhotoIds(c).length > 0);
  if (withPhoto.length < 2) return null;

  const target = pick(withPhoto, rng);
  const choices = buildChoices(
    { id: target.id, label: target.name },
    withPhoto.map((c) => ({ id: c.id, label: c.name })),
    rng,
  );
  if (choices.length < 2) return null;

  return {
    kind: "photo",
    id: `photo:${target.id}:${choices.map((c) => c.id).join(",")}`,
    prompt: "Какой это жилой комплекс?",
    photoId: complexPhotoIds(target)[0]!,
    photoIds: complexPhotoIds(target),
    choices,
    correctChoiceId: target.id,
    explanation: `На фото — «${target.name}» (${target.districtName}).`,
  };
}

export function generateDeliveryQuestion(complexes: TrainingComplex[], rng: Rng = Math.random): DeliveryQuestion | null {
  const withDelivery = complexes
    .map((complex) => {
      const choice = deliveryChoice(complex);
      return choice ? { complex, choice } : null;
    })
    .filter((row): row is { complex: TrainingComplex; choice: { id: string; label: string } } => row != null);

  const dates = uniqueBy(
    withDelivery.map((row) => row.choice),
    (d) => d.id,
  );
  if (withDelivery.length < 2 || dates.length < 2) return null;

  const target = pick(withDelivery, rng);
  const choices = buildChoices(target.choice, dates, rng);
  if (choices.length < 2) return null;

  return {
    kind: "delivery",
    id: `delivery:${target.complex.id}:${choices.map((c) => c.id).join(",")}`,
    prompt: `Когда сдача «${target.complex.name}»?`,
    complexName: target.complex.name,
    choices,
    correctChoiceId: target.choice.id,
    explanation: `«${target.complex.name}» — сдача ${target.choice.label}.`,
  };
}

export function generatePriceQuestion(complexes: TrainingComplex[], rng: Rng = Math.random): PriceQuestion | null {
  const withPrice = complexes
    .map((complex) => {
      const choice = priceChoice(complex);
      return choice ? { complex, choice } : null;
    })
    .filter((row): row is { complex: TrainingComplex; choice: { id: string; label: string } } => row != null);

  const prices = uniqueBy(
    withPrice.map((row) => row.choice),
    (p) => p.id,
  );
  if (withPrice.length < 2 || prices.length < 2) return null;

  const target = pick(withPrice, rng);
  const choices = buildChoices(target.choice, prices, rng);
  if (choices.length < 2) return null;

  return {
    kind: "price",
    id: `price:${target.complex.id}:${choices.map((c) => c.id).join(",")}`,
    prompt: `Какая цена за м² у «${target.complex.name}»?`,
    complexName: target.complex.name,
    choices,
    correctChoiceId: target.choice.id,
    explanation: `«${target.complex.name}» — ${target.choice.label} за м².`,
  };
}

export function generateInstallmentQuestion(
  complexes: TrainingComplex[],
  rng: Rng = Math.random,
): InstallmentQuestion | null {
  const withPrograms = complexes
    .map((complex) => ({ complex, choices: complexProgramChoices(complex) }))
    .filter((row) => row.choices.length > 0);
  if (withPrograms.length < 2) return null;

  const target = pick(withPrograms, rng);
  const correct = pick(target.choices, rng);
  const ownIds = new Set(target.choices.map((choice) => choice.id));
  const distractorPool = uniqueBy(
    withPrograms
      .filter((row) => row.complex.id !== target.complex.id)
      .flatMap((row) => row.choices)
      .filter((choice) => !ownIds.has(choice.id)),
    (choice) => choice.id,
  );
  if (distractorPool.length === 0) return null;

  const choices = buildChoices(correct, distractorPool, rng);
  if (choices.length < 2) return null;

  return {
    kind: "installment",
    id: `installment:${target.complex.id}:${choices.map((c) => c.id).join(",")}`,
    prompt: `Какая рассрочка есть у «${target.complex.name}»?`,
    complexName: target.complex.name,
    choices,
    correctChoiceId: correct.id,
    explanation: `У «${target.complex.name}» есть схема: ${correct.label}.`,
  };
}

export function generateClientQuestion(
  complexes: TrainingComplex[],
  rng: Rng = Math.random,
  usdToAmd: number | null = null,
  scenarios: ClientBrief[] = CLIENT_SCENARIOS,
): ClientQuestion | null {
  const candidates = shuffle(scenarios, rng);
  for (const brief of candidates) {
    const fitting = complexes.filter((c) => fitsClientBrief(c, brief, usdToAmd).ok);
    const failing = complexes.filter((c) => !fitsClientBrief(c, brief, usdToAmd).ok);
    if (fitting.length === 0 || failing.length === 0) continue;

    const correct = pick(fitting, rng);
    const distractors = shuffle(failing, rng).slice(0, 3);
    if (distractors.length === 0) continue;

    const choices = shuffle(
      [
        { id: correct.id, label: correct.name },
        ...distractors.map((c) => ({ id: c.id, label: c.name })),
      ],
      rng,
    );

    const fit = fitsClientBrief(correct, brief, usdToAmd);
    return {
      kind: "client",
      id: `client:${brief.maxDownPaymentAmd}:${brief.deliveryYearMax}:${correct.id}:${choices.map((c) => c.id).join(",")}`,
      prompt: `Клиент: первоначальный взнос до ${formatAmd(brief.maxDownPaymentAmd)}, готов ждать сдачу до ${brief.deliveryYearMax} года. Какой ЖК подойдёт?`,
      brief,
      choices,
      correctChoiceId: correct.id,
      explanation: `Подойдёт «${correct.name}» (${correct.districtName}): ${fit.reasons.join("; ")}.`,
    };
  }
  return null;
}

export function generateQuestion(
  mode: QuizMode,
  complexes: TrainingComplex[],
  rng: Rng = Math.random,
  usdToAmd: number | null = null,
): QuizQuestion | null {
  if (mode === "district") return generateDistrictQuestion(complexes, rng);
  if (mode === "photo") return generatePhotoQuestion(complexes, rng);
  if (mode === "delivery") return generateDeliveryQuestion(complexes, rng);
  if (mode === "price") return generatePriceQuestion(complexes, rng);
  if (mode === "installment") return generateInstallmentQuestion(complexes, rng);
  return generateClientQuestion(complexes, rng, usdToAmd);
}

export function checkAnswer(question: QuizQuestion, choiceId: string): boolean {
  return question.correctChoiceId === choiceId;
}
