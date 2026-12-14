import { calculateInstallment, type CalcResult, type MarkupBasis, type MarkupType, type PercentSlice } from "../finance/calculator";

export type ApartmentStatus = "available" | "reserved" | "sold" | "unknown";

export interface MatchProgram {
  id: string;
  name: string;
  downPaymentPercent: string | null;
  allowZeroDown?: boolean;
  termMonths: number | null;
  markupType: MarkupType;
  markupBasis: MarkupBasis | "unspecified" | null;
  markupPercent: string | null;
  pricePerM2Override: number | null;
  currency: "AMD" | "USD";
  comment: string;
  frequency: string;
  specialTerms: string;
  slices: PercentSlice[] | null;
  validFrom?: string | null;
  validTo?: string | null;
}

export interface MatchUnit {
  apartmentId: string | null;
  complexId: string;
  complexName: string;
  developerId: string;
  developerName: string;
  districtId: string;
  districtName: string;
  address: string;
  photoId: string | null;
  features: string;
  constructionStage: string;
  deliveryLabel: string;
  deliveryYearFrom: number | null;
  deliveryYearTo: number | null;
  number: string;
  rooms: number | null;
  area: number | null;
  floor: number | null;
  status: ApartmentStatus;
  pricePerM2: number | null;
  totalPrice: number | null;
  currency: "AMD" | "USD";
  priceEstimated: boolean;
  note: string;
  inventory: "apartment" | "complex";
  programs: MatchProgram[];
  complexPriceMin: number | null;
  complexPriceMax: number | null;
  areaMin: number | null;
  areaMax: number | null;
}

export interface MatchFilters {
  districtIds: string[];
  budgetMin: number | null;
  budgetMax: number | null;
  budgetCurrency: "AMD" | "USD";
  /** What the budget means: whole apartment price (default) or price per m² */
  budgetBasis?: "total" | "perM2";
  /** Strict: only apartments that match every filter, no "almost" and no complex stubs */
  strict?: boolean;
  rooms: number[];
  /** If true, rooms filter means "N or more" using the minimum selected room count */
  roomsMinMode?: boolean;
  areaMin: number | null;
  areaMax: number | null;
  floorMin: number | null;
  floorMax: number | null;
  payment: "any" | "full" | "installment";
  maxDownPaymentPercent: number | null;
  minTermMonths: number | null;
  maxMonthlyPayment: number | null;
  maxMarkupPercent: number | null;
  deliveryYearMax: number | null;
  stages: string[];
  statuses: ApartmentStatus[];
  developerIds: string[];
  usdToAmd: number | null;
}

export interface OfferOption {
  programId: string | null;
  programName: string;
  /** Installment term of the program, null for full payment */
  termMonths: number | null;
  calc: CalcResult | null;
  insufficient: string[];
}

export interface MatchHit {
  unit: MatchUnit;
  kind: "exact" | "near" | "complex";
  mismatches: string[];
  reasons: string[];
  fitScore: number;
  priceAmd: number | null;
  priceLabel: string;
  options: OfferOption[];
}

export type MatchSort = "price" | "down" | "monthly" | "area" | "delivery";

const BUDGET_SOFT_RATIO = 0.12;
const FLOOR_SOFT = 2;
const NEAR_SOFT_LIMIT = 2;

function toAmd(amount: number, currency: "AMD" | "USD", rate: number | null): number | null {
  if (currency === "AMD") return amount;
  if (!rate || rate <= 0) return null;
  return Math.round(amount * rate);
}

function rangesOverlap(aMin: number | null, aMax: number | null, bMin: number | null, bMax: number | null): boolean {
  const left = aMin ?? aMax;
  const right = aMax ?? aMin;
  const low = bMin ?? bMax;
  const high = bMax ?? bMin;
  if (left == null || low == null || right == null || high == null) return true;
  return left <= high && right >= low;
}

function programIsActive(program: MatchProgram, today = new Date()): boolean {
  const stamp = today.toISOString().slice(0, 10);
  if (program.validFrom && program.validFrom > stamp) return false;
  if (program.validTo && program.validTo < stamp) return false;
  return true;
}

function activePrograms(programs: MatchProgram[]): MatchProgram[] {
  return programs.filter((program) => programIsActive(program));
}

function quote(unit: MatchUnit, program: MatchProgram | null, rate: number | null): OfferOption {
  return { ...quoteInner(unit, program, rate), termMonths: program?.termMonths ?? null };
}

function quoteInner(unit: MatchUnit, program: MatchProgram | null, rate: number | null): Omit<OfferOption, "termMonths"> {
  const insufficient: string[] = [];
  const currency = program?.currency ?? unit.currency;
  const ppm = program?.pricePerM2Override ?? unit.pricePerM2 ?? unit.complexPriceMin;
  let fullPrice: number | null = unit.totalPrice;
  let estimated = unit.priceEstimated;
  if (program?.pricePerM2Override && unit.area) {
    fullPrice = Math.round(program.pricePerM2Override * unit.area);
    estimated = false;
  } else if (fullPrice == null && ppm && unit.area) {
    fullPrice = Math.round(ppm * unit.area);
    estimated = unit.pricePerM2 == null;
  }
  if (fullPrice == null) insufficient.push("нет стоимости квартиры");
  if (!program) {
    return {
      programId: null,
      programName: "Полная оплата / программа не выбрана",
      calc: fullPrice
        ? calculateInstallment({
            fullPrice: String(fullPrice),
            downPaymentMode: "percent",
            downPayment: "100",
            termMonths: 0,
            markupType: "none",
            paymentScheme: "equal",
            currency,
          })
        : null,
      insufficient,
    };
  }
  const down = program.allowZeroDown && (program.downPaymentPercent == null || Number(program.downPaymentPercent) === 0)
    ? "0"
    : program.downPaymentPercent;
  if (down == null) insufficient.push("не указан первоначальный взнос");
  if (program.termMonths == null) insufficient.push("не указан срок");
  if (program.markupType === "unknown") insufficient.push("не указано удорожание");
  if (
    program.markupType !== "none" &&
    program.markupType !== "unknown" &&
    program.markupType !== "custom" &&
    (!program.markupBasis || program.markupBasis === "unspecified")
  ) {
    insufficient.push("не указано, к какой сумме применяется процент");
  }
  if (!fullPrice) {
    return { programId: program.id, programName: program.name, calc: null, insufficient };
  }
  if (program.slices?.length) {
    const calc = calculateInstallment({
      fullPrice: String(fullPrice),
      downPaymentMode: "percent",
      downPayment: down ?? "0",
      termMonths: program.termMonths ?? 0,
      markupType: "none",
      paymentScheme: "percent_slices",
      percentSlices: program.slices,
      currency,
    });
    if (estimated) insufficient.push("цена ориентировочная: взята цена м² «от» по ЖК, не карточка квартиры");
    return { programId: program.id, programName: program.name, calc, insufficient };
  }
  if (down == null || program.termMonths == null) {
    return { programId: program.id, programName: program.name, calc: null, insufficient };
  }
  const calc = calculateInstallment({
    fullPrice: String(fullPrice),
    downPaymentMode: "percent",
    downPayment: down,
    termMonths: program.termMonths,
    markupType: program.markupType,
    markupBasis: program.markupBasis,
    markupPercent: program.markupPercent ?? undefined,
    paymentScheme: "equal",
    currency,
  });
  if (estimated) insufficient.push("цена ориентировочная: взята цена м² «от» по ЖК, не карточка квартиры");
  if (currency === "USD" && !rate) insufficient.push("нет курса USD, сравнение с бюджетом в драмах невозможно");
  return { programId: program.id, programName: program.name, calc, insufficient };
}

function optionDown(option: OfferOption): number | null {
  if (!option.calc?.downPaymentPercent) return null;
  return Number(option.calc.downPaymentPercent);
}

function optionMonthly(option: OfferOption, rate: number | null): number | null {
  if (!option.calc?.monthlyPayment || !option.calc.currency) return null;
  return toAmd(Number(option.calc.monthlyPayment), option.calc.currency, rate);
}

type SoftFlag = { soft: boolean; message: string };

function roomsMatch(unitRooms: number | null, filters: MatchFilters): SoftFlag | "hard" | null {
  if (!filters.rooms.length) return null;
  if (unitRooms == null) return { soft: true, message: "количество комнат не указано" };
  if (filters.roomsMinMode) {
    const min = Math.min(...filters.rooms);
    if (unitRooms >= min) return null;
    if (unitRooms >= min - 1) return { soft: true, message: `${unitRooms} комн. вместо от ${min}` };
    return "hard";
  }
  if (filters.rooms.includes(unitRooms)) return null;
  const near = filters.rooms.some((n) => Math.abs(n - unitRooms) === 1);
  if (near) return { soft: true, message: `${unitRooms} комн. вместо ${filters.rooms.join(", ")}` };
  return "hard";
}

/** Value the budget is compared with, in AMD: a single number or a range (for complex stubs). */
export interface BudgetValue {
  low: number;
  high: number;
}

/**
 * Takes the value that the budget refers to (whole price or price per m²).
 * For complex stubs without apartments the value is a range built from the complex price per m²
 * and the area range, narrowed by the area asked for by the client.
 */
export function budgetValue(unit: MatchUnit, filters: MatchFilters): BudgetValue | null {
  const rate = filters.usdToAmd;
  const perM2 = filters.budgetBasis === "perM2";
  const conv = (value: number) => toAmd(value, unit.currency, rate);
  const pair = (a: number | null, b: number | null): BudgetValue | null => {
    if (a == null || b == null) return null;
    return { low: Math.min(a, b), high: Math.max(a, b) };
  };

  if (unit.inventory === "apartment") {
    if (perM2) {
      const value = unit.totalPrice != null && unit.area ? unit.totalPrice / unit.area : unit.pricePerM2;
      if (value == null) return null;
      const amd = conv(Math.round(value));
      return pair(amd, amd);
    }
    const total = unit.totalPrice ?? (unit.pricePerM2 != null && unit.area != null ? Math.round(unit.pricePerM2 * unit.area) : null);
    if (total == null) return null;
    const amd = conv(total);
    return pair(amd, amd);
  }

  const ppmLow = unit.complexPriceMin ?? unit.pricePerM2;
  if (ppmLow == null) return null;
  const ppmHigh = unit.complexPriceMax ?? ppmLow;
  if (perM2) return pair(conv(ppmLow), conv(ppmHigh));
  const areaLow = Math.max(unit.areaMin ?? 0, filters.areaMin ?? 0) || (unit.areaMin ?? filters.areaMin ?? 50);
  const areaHigh = Math.min(unit.areaMax ?? Infinity, filters.areaMax ?? Infinity);
  const high = Number.isFinite(areaHigh) && areaHigh >= areaLow ? areaHigh : areaLow;
  return pair(conv(Math.round(ppmLow * areaLow)), conv(Math.round(ppmHigh * high)));
}

function budgetFlags(
  value: BudgetValue | null,
  filters: MatchFilters,
): SoftFlag | "hard" | "missing" | null {
  if (filters.budgetMin == null && filters.budgetMax == null) return null;
  if ((filters.budgetCurrency === "USD") && !filters.usdToAmd) return "missing";
  const budgetMinAmd = filters.budgetMin == null ? null : toAmd(filters.budgetMin, filters.budgetCurrency, filters.usdToAmd);
  const budgetMaxAmd = filters.budgetMax == null ? null : toAmd(filters.budgetMax, filters.budgetCurrency, filters.usdToAmd);
  if (value == null) return "missing";
  const pct = (a: number, b: number) => Math.max(1, Math.round((Math.abs(a - b) / b) * 100));
  if (budgetMinAmd != null && value.high < budgetMinAmd) {
    const softFloor = budgetMinAmd * (1 - BUDGET_SOFT_RATIO);
    if (value.high >= softFloor) return { soft: true, message: `ниже бюджета на ${pct(value.high, budgetMinAmd)}%` };
    return "hard";
  }
  if (budgetMaxAmd != null && value.low > budgetMaxAmd) {
    const softCeil = budgetMaxAmd * (1 + BUDGET_SOFT_RATIO);
    if (value.low <= softCeil) return { soft: true, message: `выше бюджета на ${pct(value.low, budgetMaxAmd)}%` };
    return "hard";
  }
  return null;
}

function buildReasons(unit: MatchUnit, filters: MatchFilters, options: OfferOption[], priceAmd: number | null): string[] {
  const reasons: string[] = [];
  if (filters.districtIds.length && filters.districtIds.includes(unit.districtId)) {
    reasons.push(`район ${unit.districtName}`);
  }
  if (priceAmd != null && (filters.budgetMin != null || filters.budgetMax != null)) {
    reasons.push(filters.budgetBasis === "perM2" ? "цена за м² в бюджете" : "укладывается в бюджет");
  }
  if ((filters.areaMin != null || filters.areaMax != null) && unit.area != null) {
    reasons.push(`площадь ${unit.area} м²`);
  }
  if (filters.rooms.length) {
    if (filters.roomsMinMode) {
      const min = Math.min(...filters.rooms);
      if (unit.rooms != null && unit.rooms >= min) reasons.push(`от ${min} комн.`);
    } else if (unit.rooms != null && filters.rooms.includes(unit.rooms)) {
      reasons.push(`${unit.rooms} комн.`);
    }
  }
  if (filters.maxDownPaymentPercent != null) {
    const ok = options.some((option) => {
      const down = optionDown(option);
      return down != null && down <= filters.maxDownPaymentPercent!;
    });
    if (ok) reasons.push(`взнос до ${filters.maxDownPaymentPercent}%`);
  }
  if (filters.deliveryYearMax != null) {
    const year = unit.deliveryYearFrom ?? unit.deliveryYearTo;
    if (year != null && year <= filters.deliveryYearMax) reasons.push(`сдача до ${filters.deliveryYearMax}`);
  }
  if (unit.inventory === "apartment" && !unit.priceEstimated && unit.totalPrice != null) {
    reasons.push("есть точная цена квартиры");
  }
  if (options.some((o) => o.programId && o.calc)) reasons.push("есть расчёт рассрочки");
  return reasons.slice(0, 4);
}

function fitScore(unit: MatchUnit, kind: MatchHit["kind"], softCount: number, options: OfferOption[]): number {
  let score = kind === "exact" ? 100 : kind === "near" ? 72 : 48;
  score -= softCount * 12;
  if (unit.totalPrice != null && !unit.priceEstimated) score += 8;
  if (unit.photoId) score += 4;
  if (options.some((o) => o.programId && o.calc && o.insufficient.length === 0)) score += 6;
  if (unit.inventory === "complex") score -= 10;
  return Math.max(0, Math.min(100, score));
}

export function matchUnits(units: MatchUnit[], filters: MatchFilters, sort: MatchSort): MatchHit[] {
  const hits: MatchHit[] = [];
  for (const unit of units) {
    if (unit.status === "sold") continue;

    const hard: string[] = [];
    const soft: string[] = [];

    if (filters.districtIds.length && !filters.districtIds.includes(unit.districtId)) {
      hard.push(`район: ${unit.districtName}`);
    }
    if (filters.developerIds.length && !filters.developerIds.includes(unit.developerId)) {
      hard.push(`застройщик: ${unit.developerName}`);
    }
    if (hard.length) continue;

    if (unit.inventory === "apartment") {
      if (filters.statuses.length && !filters.statuses.includes(unit.status)) {
        if (unit.status === "unknown") soft.push("статус квартиры неизвестен, она не считается свободной");
        else hard.push(`статус: ${statusLabel(unit.status)}`);
      }
    }

    const roomsResult = roomsMatch(unit.rooms, filters);
    if (roomsResult === "hard") hard.push("комнаты не совпадают");
    else if (roomsResult) soft.push(roomsResult.message);

    if (filters.areaMin != null || filters.areaMax != null) {
      if (unit.area == null) {
        if (unit.inventory === "complex") {
          if (!rangesOverlap(unit.areaMin, unit.areaMax, filters.areaMin, filters.areaMax)) {
            hard.push("диапазон площадей ЖК не пересекается с запросом");
          } else soft.push("точной площади нет, только диапазон ЖК");
        } else soft.push("площадь квартиры не указана");
      } else {
        if (filters.areaMin != null && unit.area < filters.areaMin) {
          const delta = filters.areaMin - unit.area;
          if (delta <= Math.max(3, filters.areaMin * 0.08)) soft.push(`площадь ${unit.area} м² меньше ${filters.areaMin}`);
          else hard.push(`площадь ${unit.area} м² меньше ${filters.areaMin}`);
        }
        if (filters.areaMax != null && unit.area > filters.areaMax) {
          const delta = unit.area - filters.areaMax;
          if (delta <= Math.max(3, filters.areaMax * 0.08)) soft.push(`площадь ${unit.area} м² больше ${filters.areaMax}`);
          else hard.push(`площадь ${unit.area} м² больше ${filters.areaMax}`);
        }
      }
    }

    if (filters.floorMin != null || filters.floorMax != null) {
      if (unit.floor == null) {
        if (unit.inventory === "complex") soft.push("этаж не указан (ориентир по ЖК)");
        else soft.push("этаж не указан");
      } else {
        if (filters.floorMin != null && unit.floor < filters.floorMin) {
          if (filters.floorMin - unit.floor <= FLOOR_SOFT) soft.push(`этаж ${unit.floor} ниже ${filters.floorMin}`);
          else hard.push(`этаж ${unit.floor} ниже ${filters.floorMin}`);
        }
        if (filters.floorMax != null && unit.floor > filters.floorMax) {
          if (unit.floor - filters.floorMax <= FLOOR_SOFT) soft.push(`этаж ${unit.floor} выше ${filters.floorMax}`);
          else hard.push(`этаж ${unit.floor} выше ${filters.floorMax}`);
        }
      }
    }

    if (filters.stages.length && !filters.stages.includes(unit.constructionStage)) {
      soft.push("стадия строительства не совпадает");
    }

    if (filters.deliveryYearMax != null) {
      if (unit.deliveryYearFrom == null && unit.deliveryYearTo == null) soft.push("срок сдачи не указан");
      else {
        const year = unit.deliveryYearFrom ?? unit.deliveryYearTo!;
        if (year > filters.deliveryYearMax) {
          if (year <= filters.deliveryYearMax + 1) soft.push(`сдача ${unit.deliveryLabel || year} позже ${filters.deliveryYearMax}`);
          else hard.push(`сдача ${unit.deliveryLabel || year} позже ${filters.deliveryYearMax}`);
        }
      }
    }

    const programs = activePrograms(filters.payment === "full" ? [] : unit.programs);
    let options = programs.map((program) => quote(unit, program, filters.usdToAmd));
    if (filters.payment !== "installment") {
      options = [quote(unit, null, filters.usdToAmd), ...options];
    }
    if (filters.payment === "installment" && programs.length === 0) {
      soft.push("программ рассрочки нет");
    }

    const priceAmd = resolvePriceAmd(unit, filters.usdToAmd);
    const value = budgetValue(unit, filters);
    const budget = budgetFlags(value, filters);
    if (budget === "hard") {
      const maxAmd = filters.budgetMax == null ? null : toAmd(filters.budgetMax, filters.budgetCurrency, filters.usdToAmd);
      hard.push(value != null && maxAmd != null && value.low > maxAmd ? "выше бюджета" : "ниже бюджета");
    } else if (budget === "missing") {
      if ((filters.budgetCurrency === "USD" || unit.currency === "USD") && !filters.usdToAmd) soft.push("нет курса USD для проверки бюджета");
      else soft.push("стоимость для проверки бюджета не посчитана");
    } else if (budget) soft.push(budget.message);
    else if (unit.inventory === "apartment" && unit.priceEstimated && (filters.budgetMin != null || filters.budgetMax != null)) {
      soft.push("цена ориентировочная (взята цена м² по ЖК), бюджет проверен неточно");
    }

    if (filters.maxDownPaymentPercent != null) {
      const ok = options.some((option) => {
        const down = optionDown(option);
        return down != null && down <= filters.maxDownPaymentPercent!;
      });
      if (!ok) soft.push(`нет взноса до ${filters.maxDownPaymentPercent}%`);
    }
    if (filters.minTermMonths != null && filters.payment !== "full") {
      const ok = programs.some((program) => program.termMonths != null && program.termMonths >= filters.minTermMonths!);
      if (!ok) soft.push(`нет рассрочки от ${filters.minTermMonths} мес.`);
    }
    if (filters.maxMonthlyPayment != null) {
      const ok = options.some((option) => {
        const monthly = optionMonthly(option, filters.usdToAmd);
        return monthly != null && monthly <= filters.maxMonthlyPayment!;
      });
      if (!ok) soft.push("ежемесячный платёж не уложился в лимит или его нельзя посчитать");
    }
    if (filters.maxMarkupPercent != null) {
      const ok = programs.some((program) => {
        if (program.markupType === "none") return true;
        if (program.markupPercent == null || program.markupType === "unknown") return false;
        return Number(program.markupPercent) <= filters.maxMarkupPercent!;
      });
      if (!ok) soft.push("удорожание выше допустимого или не указано");
    }

    if (hard.length) continue;
    if (filters.strict && (unit.inventory === "complex" || soft.length > 0)) continue;

    let kind: MatchHit["kind"];
    if (unit.inventory === "complex") {
      // Complex stubs never become exact apartment matches
      if (soft.length > NEAR_SOFT_LIMIT + 1) continue;
      kind = "complex";
    } else if (soft.length === 0) {
      kind = "exact";
    } else if (soft.length <= NEAR_SOFT_LIMIT) {
      kind = "near";
    } else {
      continue;
    }

    const mismatches = soft;
    const reasons = kind === "exact" ? buildReasons(unit, filters, options, priceAmd) : [];
    hits.push({
      unit,
      kind,
      mismatches,
      reasons,
      fitScore: fitScore(unit, kind, soft.length, options),
      priceAmd,
      priceLabel: formatPriceLabel(unit),
      options,
    });
  }

  hits.sort((a, b) => compareHits(a, b, sort, filters.usdToAmd));
  return hits;
}

function resolvePriceAmd(unit: MatchUnit, rate: number | null): number | null {
  if (unit.totalPrice != null) return toAmd(unit.totalPrice, unit.currency, rate);
  const ppm = unit.pricePerM2 ?? unit.complexPriceMin;
  if (ppm != null && unit.area != null) return toAmd(Math.round(ppm * unit.area), unit.currency, rate);
  if (unit.inventory === "complex" && unit.complexPriceMin != null && unit.areaMin != null) {
    return toAmd(Math.round(unit.complexPriceMin * unit.areaMin), unit.currency, rate);
  }
  if (unit.inventory === "complex" && unit.complexPriceMin != null) {
    // Orient by m² only when area unknown — treat as price of 1 m² * not useful for budget;
    // use min area 50 as soft estimate if range missing
    const area = unit.areaMin ?? 50;
    return toAmd(Math.round(unit.complexPriceMin * area), unit.currency, rate);
  }
  return null;
}

function formatPriceLabel(unit: MatchUnit): string {
  if (unit.totalPrice != null) return unit.priceEstimated ? "ориентир" : "стоимость квартиры";
  if (unit.pricePerM2 != null && unit.area != null) return "м² квартиры × площадь";
  if (unit.complexPriceMin != null) return "ориентир по цене м² «от»";
  return "цена не указана";
}

function compareHits(a: MatchHit, b: MatchHit, sort: MatchSort, rate: number | null): number {
  const rank = (hit: MatchHit) => (hit.kind === "exact" ? 0 : hit.kind === "near" ? 1 : 2);
  const byKind = rank(a) - rank(b);
  if (byKind) return byKind;
  const byScore = b.fitScore - a.fitScore;
  if (byScore) return byScore;
  const num = (value: number | null, empty = Number.POSITIVE_INFINITY) => (value == null ? empty : value);
  if (sort === "price") return num(a.priceAmd) - num(b.priceAmd);
  if (sort === "area") return num(b.unit.area, -1) - num(a.unit.area, -1);
  if (sort === "delivery") return num(a.unit.deliveryYearFrom, 9999) - num(b.unit.deliveryYearFrom, 9999);
  if (sort === "down") {
    const da = Math.min(...a.options.map((o) => optionDown(o) ?? Infinity));
    const db = Math.min(...b.options.map((o) => optionDown(o) ?? Infinity));
    return da - db;
  }
  const ma = Math.min(...a.options.map((o) => optionMonthly(o, rate) ?? Infinity));
  const mb = Math.min(...b.options.map((o) => optionMonthly(o, rate) ?? Infinity));
  return ma - mb;
}

export function statusLabel(status: ApartmentStatus): string {
  if (status === "available") return "Свободна";
  if (status === "reserved") return "Забронирована";
  if (status === "sold") return "Продана";
  return "Неизвестно";
}

export const stageOptions = [
  { id: "unknown", label: "Не указана" },
  { id: "planned", label: "Планируется" },
  { id: "foundation", label: "Котлован / фундамент" },
  { id: "construction", label: "Строится" },
  { id: "finishing", label: "Отделка" },
  { id: "commissioned", label: "Сдан" },
] as const;

export function stageLabel(stage: string): string {
  return stageOptions.find((item) => item.id === stage)?.label ?? "Не указана";
}
