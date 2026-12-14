import { describe, expect, it } from "vitest";
import { calculateInstallment, sumsMatch } from "../shared/finance/calculator";
import { splitEqual } from "../shared/finance/money";
import Decimal from "decimal.js";

const base = {
  fullPrice: "10000000",
  downPaymentMode: "percent" as const,
  downPayment: "20",
  termMonths: 10,
  paymentScheme: "equal" as const,
  startDate: "2026-01-15",
};

describe("calculateInstallment", () => {
  it("делит остаток без удорожания", () => {
    const result = calculateInstallment({ ...base, markupType: "none" });
    expect(result.ok).toBe(true);
    expect(result.basePrice).toBe("10000000");
    expect(result.downPaymentAmount).toBe("2000000");
    expect(result.downPaymentPercent).toBe("20.00");
    expect(result.balance).toBe("8000000");
    expect(result.monthlyPayment).toBe("800000");
    expect(result.overpay).toBe("0");
    expect(result.finalPrice).toBe("10000000");
    expect(result.schedule).toHaveLength(10);
    expect(sumsMatch(result.schedule, "8000000")).toBe(true);
    expect(result.schedule[0].date).toBe("2026-01-15");
    expect(result.schedule[9].date).toBe("2026-10-15");
    expect(result.schedule[9].balanceAfter).toBe("0");
  });

  it("фиксированный процент от полной стоимости", () => {
    const result = calculateInstallment({
      ...base,
      markupType: "fixed",
      markupBasis: "base_price",
      markupPercent: "10",
    });
    expect(result.ok).toBe(true);
    expect(result.overpay).toBe("1000000");
    expect(result.monthlyPayment).toBe("900000");
    expect(result.finalPrice).toBe("11000000");
    expect(result.explanation).toContain("полной стоимости");
    expect(sumsMatch(result.schedule, "9000000")).toBe(true);
  });

  it("фиксированный процент от остатка", () => {
    const result = calculateInstallment({
      ...base,
      markupType: "fixed",
      markupBasis: "balance",
      markupPercent: "10",
    });
    expect(result.overpay).toBe("800000");
    expect(result.monthlyPayment).toBe("880000");
    expect(result.finalPrice).toBe("10800000");
    expect(result.explanation).toContain("остатка после");
  });

  it("не считает фиксированный процент без базы", () => {
    const result = calculateInstallment({
      ...base,
      markupType: "fixed",
      markupBasis: "unspecified",
      markupPercent: "10",
    });
    expect(result.ok).toBe(false);
    expect(result.overpay).toBeNull();
    expect(result.monthlyPayment).toBeNull();
  });

  it("помесячный процент на убывающий остаток", () => {
    const result = calculateInstallment({
      fullPrice: "10000",
      downPaymentMode: "amount",
      downPayment: "0",
      termMonths: 2,
      paymentScheme: "equal",
      markupType: "monthly",
      markupBasis: "declining_balance",
      markupPercent: "1",
      startDate: "2026-03-01",
    });
    expect(result.ok).toBe(true);
    expect(result.overpay).toBe("150");
    expect(result.schedule.map((row) => row.amount)).toEqual(["5100", "5050"]);
    expect(result.finalPrice).toBe("10150");
    expect(result.monthlyPayment).toBeNull();
    expect(result.explanation).toContain("убывающий остаток");
  });

  it("плоский помесячный процент на остаток", () => {
    const result = calculateInstallment({
      fullPrice: "10000",
      downPaymentMode: "amount",
      downPayment: "0",
      termMonths: 2,
      paymentScheme: "equal",
      markupType: "monthly",
      markupBasis: "balance",
      markupPercent: "1",
    });
    expect(result.overpay).toBe("200");
    expect(result.monthlyPayment).toBe("5100");
    expect(result.finalPrice).toBe("10200");
    expect(result.explanation).toContain("не уменьшается");
  });

  it("ежегодный процент пропорционально месяцам", () => {
    const result = calculateInstallment({
      fullPrice: "120000",
      downPaymentMode: "amount",
      downPayment: "0",
      termMonths: 12,
      paymentScheme: "equal",
      markupType: "yearly",
      markupBasis: "balance",
      markupPercent: "10",
    });
    expect(result.overpay).toBe("12000");
    expect(result.monthlyPayment).toBe("11000");
    expect(result.finalPrice).toBe("132000");
    expect(sumsMatch(result.schedule, "132000")).toBe(true);
  });

  it("индивидуальный график не добавляет процент сверху", () => {
    const result = calculateInstallment({
      fullPrice: "1000000",
      downPaymentMode: "amount",
      downPayment: "200000",
      termMonths: 3,
      paymentScheme: "custom",
      markupType: "fixed",
      markupBasis: "base_price",
      markupPercent: "50",
      customPayments: [
        { amount: "300000", date: "2026-02-01" },
        { amount: "500000", date: "2026-06-01" },
      ],
    });
    expect(result.ok).toBe(true);
    expect(result.totalPaid).toBe("1000000");
    expect(result.overpay).toBe("0");
    expect(result.schedule).toHaveLength(2);
    expect(result.warnings.some((w) => w.includes("не начисляется"))).toBe(true);
  });

  it("не подменяет неизвестное удорожание нулём", () => {
    const result = calculateInstallment({ ...base, markupType: "unknown" });
    expect(result.ok).toBe(true);
    expect(result.overpay).toBeNull();
    expect(result.monthlyPayment).toBeNull();
    expect(result.finalPrice).toBeNull();
  });

  it("доли 10/80/10 суммируются в стоимость", () => {
    const result = calculateInstallment({
      fullPrice: "10000000",
      downPaymentMode: "amount",
      downPayment: "0",
      termMonths: 60,
      paymentScheme: "percent_slices",
      markupType: "none",
      percentSlices: [
        { label: "Взнос", percent: "10", offsetMonths: 0 },
        { label: "Основная часть", percent: "80", offsetMonths: 1, spanMonths: 58 },
        { label: "При сдаче", percent: "10", offsetMonths: 60 },
      ],
    });
    expect(result.ok).toBe(true);
    expect(result.overpay).toBe("0");
    expect(result.finalPrice).toBe("10000000");
    expect(sumsMatch(result.schedule, "10000000")).toBe(true);
    expect(result.monthlyPayment).toBeNull();
  });

  it("отклоняет отрицательные и слишком большой взнос", () => {
    expect(calculateInstallment({ ...base, fullPrice: "-5", markupType: "none" }).ok).toBe(false);
    expect(
      calculateInstallment({ ...base, downPaymentMode: "amount", downPayment: "20000000", markupType: "none" }).ok,
    ).toBe(false);
  });

  it("считает полную оплату", () => {
    const result = calculateInstallment({
      fullPrice: "5000000",
      downPaymentMode: "percent",
      downPayment: "0",
      termMonths: 0,
      markupType: "none",
      paymentScheme: "equal",
    });
    expect(result.finalPrice).toBe("5000000");
    expect(result.balance).toBe("0");
    expect(result.schedule).toHaveLength(0);
  });

  it("собирает цену из метра и площади и округляет", () => {
    const result = calculateInstallment({
      pricePerM2: "830000",
      area: "38.7",
      downPaymentMode: "percent",
      downPayment: "10",
      termMonths: 1,
      markupType: "none",
      paymentScheme: "equal",
    });
    const expected = new Decimal(830000).mul("38.7").toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
    expect(result.basePrice).toBe(expected.toFixed(0));
    expect(result.ok).toBe(true);
  });
});

describe("splitEqual", () => {
  it("последний платёж забирает остаток округления", () => {
    const parts = splitEqual(new Decimal(100), 3);
    expect(parts.map((p) => p.toFixed(0))).toEqual(["33", "33", "34"]);
  });
});
