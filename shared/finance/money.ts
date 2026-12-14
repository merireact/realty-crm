import Decimal from "decimal.js";

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export function D(value: Decimal.Value | null | undefined): Decimal {
  if (value === null || value === undefined || value === "") return new Decimal(0);
  return new Decimal(value);
}

export function isBlank(value: unknown): boolean {
  return value === null || value === undefined || String(value).trim() === "";
}

export function parsePositive(value: string, label: string, errors: string[], allowZero = false): Decimal | null {
  if (isBlank(value)) {
    errors.push(`Укажите: ${label}.`);
    return null;
  }
  let parsed: Decimal;
  try {
    parsed = new Decimal(String(value).replace(/\s/g, "").replace(",", "."));
  } catch {
    errors.push(`${label}: некорректное число.`);
    return null;
  }
  if (!parsed.isFinite()) {
    errors.push(`${label}: некорректное число.`);
    return null;
  }
  if (parsed.isNegative() || (!allowZero && parsed.isZero())) {
    errors.push(`${label}: значение должно быть ${allowZero ? "неотрицательным" : "больше нуля"}.`);
    return null;
  }
  if (allowZero && parsed.isNegative()) {
    errors.push(`${label}: значение не может быть отрицательным.`);
    return null;
  }
  return parsed;
}

/** Округление до целого драма (или другой денежной единицы) по правилу половины вверх. */
export function roundMoney(value: Decimal): Decimal {
  return value.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
}

export function moneyToString(value: Decimal): string {
  return roundMoney(value).toFixed(0);
}

/**
 * Делит сумму на n целых платежей. Последний платёж забирает остаток,
 * чтобы сумма платежей совпала с исходной суммой.
 */
export function splitEqual(total: Decimal, parts: number): Decimal[] {
  if (parts <= 0) return [];
  const roundedTotal = roundMoney(total);
  if (parts === 1) return [roundedTotal];
  const each = roundedTotal.div(parts).toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  const payments: Decimal[] = [];
  let assigned = new Decimal(0);
  for (let i = 0; i < parts - 1; i++) {
    payments.push(each);
    assigned = assigned.plus(each);
  }
  payments.push(roundedTotal.minus(assigned));
  return payments;
}

export function addMonths(isoDate: string, months: number): string {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  const base = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const day = base.getUTCDate();
  base.setUTCDate(1);
  base.setUTCMonth(base.getUTCMonth() + months);
  const last = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate();
  base.setUTCDate(Math.min(day, last));
  return base.toISOString().slice(0, 10);
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
