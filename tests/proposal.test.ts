import { describe, expect, it } from "vitest";
import { buildProposal } from "../shared/proposal/message";

const base = {
  complexName: "Skyline",
  developer: "RENSHIN",
  district: "Арабкир",
  address: "ул. Братьев Орбели, 23–29",
  area: "70 м²",
  rooms: "2",
  floor: "8",
  price: "105 000 000 ֏",
  downPayment: "21 000 000 ֏ (20%)",
  term: "24 мес.",
  monthly: "3 500 000 ֏",
  markup: null,
  features: "Бассейн",
  delivery: "2028",
  brokerName: "Мари",
  brokerPhone: "+374 00 000000",
  warnings: [],
};

describe("buildProposal", () => {
  it("не вставляет пустые поля и не выдумывает удорожание", () => {
    const text = buildProposal({ ...base, lang: "ru", template: "short", includeFeatures: false, includeAddress: true, includePayment: true });
    expect(text).toContain("Skyline");
    expect(text).toContain("Арабкир");
    expect(text).not.toContain("Удорожание");
    expect(text).not.toContain("Бассейн");
  });

  it("пишет армянский шаблон без русских подписей", () => {
    const text = buildProposal({ ...base, lang: "hy", template: "full", includeFeatures: true, includeAddress: true, includePayment: true, markup: "0 ֏" });
    expect(text).toContain("Համալիր");
    expect(text).toContain("Կանխավճար");
    expect(text).not.toContain("Застройщик");
  });

  it("warns when data is missing", () => {
    const text = buildProposal({ ...base, lang: "en", template: "full", includeFeatures: false, includeAddress: false, includePayment: true, warnings: ["нет срока"] });
    expect(text).toContain("left out");
    expect(text).not.toContain("Address");
  });

  it("карточка повторяет формат из WhatsApp", () => {
    const text = buildProposal({
      ...base,
      lang: "ru",
      template: "card",
      includeFeatures: false,
      includeAddress: false,
      includePayment: true,
      area: "91 м²",
      floor: "6",
      price: "103 740 000 ֏",
      monthly: "2 881 667 ֏",
      roomsCount: 3,
      floorNumber: 6,
      downPercent: "0",
      termMonths: 36,
    });
    expect(text).toContain("1️⃣ Трёхкомнатная квартира");
    expect(text).toContain("📐 Площадь: 91 м²");
    expect(text).toContain("🏢 Этаж: 6-й");
    expect(text).toContain("💰 Стоимость: 103 740 000 ֏");
    expect(text).toContain("📅 Рассрочка: 36 месяцев");
    expect(text).toContain("💳 Ежемесячный платёж: 2 881 667 ֏");
    expect(text).toContain("● 0% первоначальный");
    expect(text).toContain("● Срок рассрочки — 36 месяцев");
  });

  it("карточка без рассрочки не выдумывает срок и платёж", () => {
    const text = buildProposal({ ...base, lang: "ru", template: "card", includeFeatures: false, includeAddress: false, includePayment: true, roomsCount: 2, floorNumber: 8, termMonths: null, monthly: null });
    expect(text).toContain("Двухкомнатная квартира");
    expect(text).not.toContain("Рассрочка");
    expect(text).not.toContain("Ежемесячный");
  });
});
