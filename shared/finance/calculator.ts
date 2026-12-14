import Decimal from "decimal.js";
import { addMonths, D, isBlank, moneyToString, parsePositive, roundMoney, splitEqual, todayIso } from "./money";

export type MarkupType = "none" | "fixed" | "monthly" | "yearly" | "custom" | "unknown";

/** К какой сумме применяется процент. Обязателен, если есть удорожание. */
export type MarkupBasis = "base_price" | "balance" | "declining_balance";

export interface ScheduleStep {
  seq: number;
  date: string;
  amount: string;
  balanceAfter: string;
  label?: string;
}

export interface CustomPaymentInput {
  seq?: number;
  date?: string;
  amount: string;
  label?: string;
}

export interface PercentSlice {
  label: string;
  percent: string;
  /** Через сколько месяцев после начала. */
  offsetMonths: number;
  /** Если задано, этот процент делится равными платежами на spanMonths. */
  spanMonths?: number;
}

export interface CalcInput {
  pricePerM2?: string;
  area?: string;
  /** Если задана, используется вместо цены м² × площадь. */
  fullPrice?: string;
  downPaymentMode: "percent" | "amount";
  downPayment?: string;
  termMonths: number;
  markupType: MarkupType;
  markupBasis?: MarkupBasis | "unspecified" | null;
  markupPercent?: string;
  paymentScheme: "equal" | "custom" | "percent_slices";
  customPayments?: CustomPaymentInput[];
  percentSlices?: PercentSlice[];
  startDate?: string;
  currency?: "AMD" | "USD";
}

export interface CalcResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  explanation: string;
  currency: "AMD" | "USD";
  basePrice: string | null;
  downPaymentAmount: string | null;
  downPaymentPercent: string | null;
  balance: string | null;
  monthlyPayment: string | null;
  totalPaid: string | null;
  overpay: string | null;
  finalPrice: string | null;
  schedule: ScheduleStep[];
}

function empty(errors: string[], warnings: string[] = []): CalcResult {
  return {
    ok: false,
    errors,
    warnings,
    explanation: "",
    currency: "AMD",
    basePrice: null,
    downPaymentAmount: null,
    downPaymentPercent: null,
    balance: null,
    monthlyPayment: null,
    totalPaid: null,
    overpay: null,
    finalPrice: null,
    schedule: [],
  };
}

function basisLabel(basis: MarkupBasis): string {
  if (basis === "base_price") return "полной стоимости квартиры до вычета взноса";
  if (basis === "balance") return "остатка после первоначального взноса";
  return "убывающего остатка долга";
}

function buildSchedule(start: string, amounts: Decimal[], balanceStart: Decimal, labels?: string[]): ScheduleStep[] {
  let balance = roundMoney(balanceStart);
  return amounts.map((amount, index) => {
    const rounded = roundMoney(amount);
    balance = balance.minus(rounded);
    if (balance.abs().lessThan(1)) balance = new Decimal(0);
    return {
      seq: index + 1,
      date: addMonths(start, index),
      amount: moneyToString(rounded),
      balanceAfter: moneyToString(balance.isNegative() ? new Decimal(0) : balance),
      label: labels?.[index],
    };
  });
}

export function calculateInstallment(input: CalcInput): CalcResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const currency = input.currency ?? "AMD";

  let base: Decimal | null = null;
  if (!isBlank(input.fullPrice)) {
    base = parsePositive(input.fullPrice!, "Стоимость квартиры", errors);
  } else {
    const ppm = parsePositive(input.pricePerM2 ?? "", "Стоимость квадратного метра", errors);
    const area = parsePositive(input.area ?? "", "Площадь", errors);
    if (ppm && area) base = ppm.mul(area);
  }
  if (!base || errors.length) return { ...empty(errors, warnings), currency };

  const roundedBase = roundMoney(base);
  const term = input.termMonths;

  if (!Number.isInteger(term) || term < 0) {
    errors.push("Срок рассрочки должен быть целым числом месяцев, 0 — полная оплата.");
  }
  if (errors.length) return { ...empty(errors, warnings), currency };

  let down = new Decimal(0);
  if (term === 0 && isBlank(input.downPayment)) {
    down = roundedBase;
  } else if (input.downPaymentMode === "percent") {
    const pct = parsePositive(input.downPayment ?? "0", "Первоначальный взнос, %", errors, true);
    if (!pct) return { ...empty(errors, warnings), currency };
    if (pct.greaterThan(100)) errors.push("Первоначальный взнос не может быть больше 100%.");
    down = roundMoney(roundedBase.mul(pct).div(100));
  } else {
    const amount = parsePositive(input.downPayment ?? "0", "Первоначальный взнос", errors, true);
    if (!amount) return { ...empty(errors, warnings), currency };
    down = roundMoney(amount);
  }
  if (errors.length) return { ...empty(errors, warnings), currency };
  if (down.greaterThan(roundedBase)) {
    errors.push("Первоначальный взнос больше стоимости квартиры.");
    return { ...empty(errors, warnings), currency };
  }

  const balance = roundedBase.minus(down);
  const downPercent = roundedBase.isZero() ? new Decimal(0) : down.mul(100).div(roundedBase);
  const start = input.startDate && /^\d{4}-\d{2}-\d{2}/.test(input.startDate) ? input.startDate.slice(0, 10) : todayIso();

  if (input.markupType === "unknown") {
    warnings.push("Удорожание в условиях не указано. Переплата и ежемесячный платёж не рассчитываются, чтобы не подменять неизвестное правило нулём.");
    return {
      ok: true,
      errors,
      warnings,
      explanation: "Известны стоимость и взнос. Правило удорожания в источнике не задано.",
      currency,
      basePrice: moneyToString(roundedBase),
      downPaymentAmount: moneyToString(down),
      downPaymentPercent: downPercent.toFixed(2),
      balance: moneyToString(balance),
      monthlyPayment: null,
      totalPaid: null,
      overpay: null,
      finalPrice: null,
      schedule: [],
    };
  }

  if (input.paymentScheme === "custom") {
    return calcCustom({ input, roundedBase, down, balance, downPercent, start, currency, errors, warnings });
  }

  if (input.paymentScheme === "percent_slices") {
    return calcSlices({ input, roundedBase, down, downPercent, start, currency, errors, warnings });
  }

  if (term === 0) {
    return {
      ok: true,
      errors,
      warnings,
      explanation: "Полная оплата. Рассрочка не используется.",
      currency,
      basePrice: moneyToString(roundedBase),
      downPaymentAmount: moneyToString(roundedBase),
      downPaymentPercent: "100.00",
      balance: "0",
      monthlyPayment: "0",
      totalPaid: moneyToString(roundedBase),
      overpay: "0",
      finalPrice: moneyToString(roundedBase),
      schedule: [],
    };
  }

  if (term > 0 && balance.isZero()) {
    warnings.push("Остаток после взноса равен нулю: рассрочка не требуется.");
  }

  const markupType = input.markupType;
  if (markupType !== "none") {
    if (!input.markupBasis || input.markupBasis === "unspecified") {
      warnings.push("Не выбрано, к какой сумме применяется процент. Расчёт удорожания остановлен.");
      return {
        ok: false,
        errors: ["Укажите базу процента: полная стоимость, остаток после взноса или убывающий остаток."],
        warnings,
        explanation: "",
        currency,
        basePrice: moneyToString(roundedBase),
        downPaymentAmount: moneyToString(down),
        downPaymentPercent: downPercent.toFixed(2),
        balance: moneyToString(balance),
        monthlyPayment: null,
        totalPaid: null,
        overpay: null,
        finalPrice: null,
        schedule: [],
      };
    }
  }

  const basis = (input.markupBasis ?? "balance") as MarkupBasis;
  let rate = new Decimal(0);
  if (markupType !== "none") {
    const parsed = parsePositive(input.markupPercent ?? "", "Процент удорожания", errors, true);
    if (!parsed) return { ...empty(errors, warnings), currency };
    rate = parsed;
  }

  if (markupType === "fixed" && basis === "declining_balance") {
    errors.push("Фиксированное удорожание нельзя начислять на убывающий остаток. Выберите полную стоимость или остаток после взноса.");
    return { ...empty(errors, warnings), currency };
  }
  if (markupType === "monthly" && basis !== "declining_balance" && basis !== "balance" && basis !== "base_price") {
    errors.push("Для помесячного процента укажите базу начисления.");
    return { ...empty(errors, warnings), currency };
  }

  let overpay = new Decimal(0);
  let amounts: Decimal[] = [];
  let explanation = "";

  if (markupType === "none") {
    amounts = splitEqual(balance, term);
    explanation = "Удорожания нет. Остаток после взноса делится на равные платежи.";
  } else if (markupType === "fixed") {
    const applyTo = basis === "base_price" ? roundedBase : balance;
    overpay = roundMoney(applyTo.mul(rate).div(100));
    const financed = balance.plus(overpay);
    amounts = splitEqual(financed, term);
    explanation = `Фиксированное удорожание ${rate.toString()}% один раз от ${basisLabel(basis)}. Процент не капитализируется и не повторяется каждый месяц.`;
  } else if (markupType === "yearly" && basis !== "declining_balance") {
    const applyTo = basis === "base_price" ? roundedBase : balance;
    const years = new Decimal(term).div(12);
    overpay = roundMoney(applyTo.mul(rate).div(100).mul(years));
    amounts = splitEqual(balance.plus(overpay), term);
    explanation = `Ежегодное удорожание ${rate.toString()}% от ${basisLabel(basis)} за каждый год срока. Срок ${term} мес. учтён как ${years.toFixed(4)} года, пропорционально месяцам. Процент начисляется один раз на эту базу, без сложных процентов.`;
  } else if (markupType === "yearly" && basis === "declining_balance") {
    const principalParts = splitEqual(balance, term);
    let remaining = balance;
    amounts = [];
    overpay = new Decimal(0);
    for (let i = 0; i < term; i++) {
      const interest = roundMoney(remaining.mul(rate).div(100).div(12));
      overpay = overpay.plus(interest);
      amounts.push(principalParts[i].plus(interest));
      remaining = remaining.minus(principalParts[i]);
    }
    explanation = `Каждый месяц начисляется 1/12 от ${rate.toString()}% годовых на текущий остаток долга. Тело долга гасится равными долями. Это не аннуитет.`;
  } else if (markupType === "monthly" && basis === "declining_balance") {
    const principalParts = splitEqual(balance, term);
    let remaining = balance;
    amounts = [];
    overpay = new Decimal(0);
    for (let i = 0; i < term; i++) {
      const interest = roundMoney(remaining.mul(rate).div(100));
      overpay = overpay.plus(interest);
      amounts.push(principalParts[i].plus(interest));
      remaining = remaining.minus(principalParts[i]);
    }
    explanation = `Каждый месяц ${rate.toString()}% начисляется на убывающий остаток долга. Тело делится равными долями. Процент не применяется к полной стоимости и не капитализируется.`;
  } else if (markupType === "monthly") {
    const applyTo = basis === "base_price" ? roundedBase : balance;
    const monthlyFee = roundMoney(applyTo.mul(rate).div(100));
    const principalParts = splitEqual(balance, term);
    amounts = principalParts.map((part) => part.plus(monthlyFee));
    overpay = monthlyFee.mul(term);
    explanation = `Каждый месяц к платежу добавляется ${rate.toString()}% от ${basisLabel(basis)}. База не уменьшается: это плоское удорожание, не процент на убывающий остаток.`;
  } else {
    errors.push("Эта схема в равных платежах не поддерживается. Используйте индивидуальный график.");
    return { ...empty(errors, warnings), currency };
  }

  const schedule = buildSchedule(start, amounts, amounts.reduce((s, a) => s.plus(a), new Decimal(0)));
  const totalInstallments = amounts.reduce((s, a) => s.plus(roundMoney(a)), new Decimal(0));
  const totalPaid = down.plus(totalInstallments);
  const finalPrice = totalPaid;
  const monthlyValues = amounts.map((a) => moneyToString(roundMoney(a)));
  const uniqueMonthly = new Set(monthlyValues);
  const monthlyPayment = uniqueMonthly.size === 1 ? monthlyValues[0] : null;
  if (uniqueMonthly.size > 1 && markupType !== "none") {
    warnings.push("Платежи различаются из‑за округления или убывающего остатка. Смотрите график: одного «ежемесячного платежа» нет.");
  }

  return {
    ok: true,
    errors,
    warnings,
    explanation,
    currency,
    basePrice: moneyToString(roundedBase),
    downPaymentAmount: moneyToString(down),
    downPaymentPercent: downPercent.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
    balance: moneyToString(balance),
    monthlyPayment,
    totalPaid: moneyToString(totalPaid),
    overpay: moneyToString(overpay),
    finalPrice: moneyToString(finalPrice),
    schedule,
  };
}

function calcCustom(args: {
  input: CalcInput;
  roundedBase: Decimal;
  down: Decimal;
  balance: Decimal;
  downPercent: Decimal;
  start: string;
  currency: "AMD" | "USD";
  errors: string[];
  warnings: string[];
}): CalcResult {
  const { input, roundedBase, down, balance, downPercent, start, currency, errors, warnings } = args;
  const rows = input.customPayments ?? [];
  if (!rows.length) {
    errors.push("Добавьте хотя бы один платёж индивидуального графика.");
    return { ...empty(errors, warnings), currency };
  }
  if (input.markupType !== "none" && input.markupType !== "custom" && input.markupType !== "unknown") {
    warnings.push("Задан процент удорожания, но выбран индивидуальный график. Процент повторно не начисляется: в расчёт входят только введённые суммы.");
  }
  const amounts: Decimal[] = [];
  const labels: string[] = [];
  const dates: string[] = [];
  rows.forEach((row, index) => {
    const amount = parsePositive(row.amount, `Платёж ${index + 1}`, errors);
    if (!amount) return;
    amounts.push(roundMoney(amount));
    labels.push(row.label ?? "");
    dates.push(row.date && /^\d{4}-\d{2}-\d{2}/.test(row.date) ? row.date.slice(0, 10) : addMonths(start, index));
  });
  if (errors.length) return { ...empty(errors, warnings), currency };

  let running = amounts.reduce((s, a) => s.plus(a), new Decimal(0));
  const schedule: ScheduleStep[] = amounts.map((amount, index) => {
    running = running.minus(amount);
    return {
      seq: index + 1,
      date: dates[index],
      amount: moneyToString(amount),
      balanceAfter: moneyToString(running.isNegative() ? new Decimal(0) : running),
      label: labels[index] || undefined,
    };
  });
  const installments = amounts.reduce((s, a) => s.plus(a), new Decimal(0));
  const totalPaid = down.plus(installments);
  const overpay = totalPaid.minus(roundedBase);
  if (overpay.isNegative()) {
    warnings.push("Сумма взноса и графика меньше стоимости квартиры. Это не переплата, а недоплата.");
  }
  if (!installments.eq(balance) && overpay.isZero()) {
    warnings.push("Сумма графика не совпадает с остатком после взноса.");
  }
  return {
    ok: true,
    errors,
    warnings,
    explanation: "Индивидуальный график. Суммы взяты как введены, процент сверху не добавляется.",
    currency,
    basePrice: moneyToString(roundedBase),
    downPaymentAmount: moneyToString(down),
    downPaymentPercent: downPercent.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
    balance: moneyToString(balance),
    monthlyPayment: null,
    totalPaid: moneyToString(totalPaid),
    overpay: moneyToString(overpay.isNegative() ? new Decimal(0) : overpay),
    finalPrice: moneyToString(totalPaid),
    schedule,
  };
}

function calcSlices(args: {
  input: CalcInput;
  roundedBase: Decimal;
  down: Decimal;
  downPercent: Decimal;
  start: string;
  currency: "AMD" | "USD";
  errors: string[];
  warnings: string[];
}): CalcResult {
  const { input, roundedBase, downPercent, start, currency, errors, warnings } = args;
  const slices = input.percentSlices ?? [];
  if (!slices.length) {
    errors.push("В процентном графике нет частей.");
    return { ...empty(errors, warnings), currency };
  }
  const totalPct = slices.reduce((s, slice) => s.plus(D(slice.percent || "0")), new Decimal(0));
  if (!totalPct.eq(100)) {
    warnings.push(`Части графика дают ${totalPct.toString()}%, а не 100%. Суммы посчитаны только по указанным процентам.`);
  }
  if (input.markupType === "unknown" || (input.markupType !== "none" && input.markupType !== "custom")) {
    warnings.push("Процент удорожания к этому графику не применяется: в источнике заданы доли стоимости, а не правило удорожания.");
  }

  const draft: { offset: number; amount: Decimal; label: string }[] = [];
  for (const slice of slices) {
    let pct: Decimal;
    try {
      pct = new Decimal(slice.percent);
    } catch {
      errors.push(`Некорректный процент в части «${slice.label}».`);
      continue;
    }
    if (pct.isNegative()) {
      errors.push(`Отрицательный процент в части «${slice.label}».`);
      continue;
    }
    const portion = roundMoney(roundedBase.mul(pct).div(100));
    const span = slice.spanMonths && slice.spanMonths > 1 ? slice.spanMonths : 1;
    const parts = splitEqual(portion, span);
    parts.forEach((amount, index) => {
      draft.push({
        offset: slice.offsetMonths + index,
        amount,
        label: span > 1 ? `${slice.label} (${index + 1}/${span})` : slice.label,
      });
    });
  }
  if (errors.length) return { ...empty(errors, warnings), currency };
  draft.sort((a, b) => a.offset - b.offset);
  let running = draft.reduce((s, row) => s.plus(row.amount), new Decimal(0));
  const schedule: ScheduleStep[] = draft.map((row, index) => {
    running = running.minus(row.amount);
    return {
      seq: index + 1,
      date: addMonths(start, row.offset),
      amount: moneyToString(row.amount),
      balanceAfter: moneyToString(Decimal.max(running, 0)),
      label: row.label,
    };
  });
  const totalPaid = draft.reduce((s, row) => s.plus(row.amount), new Decimal(0));
  const first = schedule[0];
  return {
    ok: true,
    errors,
    warnings,
    explanation:
      "График задан долями от стоимости квартиры. Единый ежемесячный платёж не выводится, если доли не равны. Удорожание сверху не добавляется.",
    currency,
    basePrice: moneyToString(roundedBase),
    downPaymentAmount: first ? first.amount : moneyToString(args.down),
    downPaymentPercent: downPercent.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
    balance: moneyToString(roundedBase.minus(args.down.isZero() && first ? D(first.amount) : args.down)),
    monthlyPayment: null,
    totalPaid: moneyToString(totalPaid),
    overpay: "0",
    finalPrice: moneyToString(totalPaid),
    schedule,
  };
}

export function sumsMatch(schedule: ScheduleStep[], expected: string): boolean {
  const sum = schedule.reduce((s, row) => s.plus(D(row.amount)), new Decimal(0));
  return sum.eq(D(expected));
}
