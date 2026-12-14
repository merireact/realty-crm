import { describe, expect, it } from "vitest";
import {
  checkAnswer,
  complexProgramChoices,
  deliveryChoice,
  deliveryYear,
  estimateMinDownAmd,
  fitsClientBrief,
  generateClientQuestion,
  generateDeliveryQuestion,
  generateDistrictQuestion,
  generateInstallmentQuestion,
  generatePhotoQuestion,
  generatePriceQuestion,
  mulberry32,
  priceChoice,
  programChoice,
  type TrainingComplex,
  type TrainingProgram,
} from "../shared/training/quiz";

function program(patch: Partial<TrainingProgram> = {}): TrainingProgram {
  return {
    name: patch.name ?? "",
    downPaymentPercent: patch.downPaymentPercent ?? null,
    allowZeroDown: patch.allowZeroDown ?? false,
    termMonths: patch.termMonths ?? null,
    markupType: patch.markupType ?? "none",
    markupPercent: patch.markupPercent ?? null,
    pricePerM2Override: patch.pricePerM2Override ?? null,
    currency: patch.currency ?? "AMD",
    slices: patch.slices ?? null,
    comment: patch.comment ?? "",
    specialTerms: patch.specialTerms ?? "",
  };
}

function complex(patch: Partial<TrainingComplex> & Pick<TrainingComplex, "id" | "name" | "districtId" | "districtName">): TrainingComplex {
  return {
    id: patch.id,
    name: patch.name,
    districtId: patch.districtId,
    districtName: patch.districtName,
    primaryPhotoId: patch.primaryPhotoId ?? null,
    deliveryLabel: patch.deliveryLabel ?? "",
    deliveryYearFrom: patch.deliveryYearFrom ?? null,
    deliveryYearTo: patch.deliveryYearTo ?? null,
    pricePerM2Min: patch.pricePerM2Min ?? null,
    pricePerM2Max: patch.pricePerM2Max ?? null,
    areaMin: patch.areaMin ?? null,
    minApartmentPrice: patch.minApartmentPrice ?? null,
    priceCurrency: patch.priceCurrency ?? "AMD",
    programs: patch.programs ?? [],
  };
}

const catalog: TrainingComplex[] = [
  complex({
    id: "gyurjyan",
    name: "Gyurjyan Cascade",
    districtId: "nork",
    districtName: "Нор Норк",
    primaryPhotoId: "photo-g",
    deliveryYearFrom: 2028,
    deliveryYearTo: 2030,
    deliveryLabel: "2028–2030",
    pricePerM2Min: 800_000,
    areaMin: 40,
    programs: [program({ downPaymentPercent: "10", termMonths: 60 })],
  }),
  complex({
    id: "firdus",
    name: "Firdus Prime",
    districtId: "kentron",
    districtName: "Кентрон",
    primaryPhotoId: "photo-f",
    deliveryYearFrom: 2027,
    deliveryYearTo: 2029,
    deliveryLabel: "2027–2029",
    pricePerM2Min: 2_150_000,
    areaMin: 50,
    programs: [program({ downPaymentPercent: "20", termMonths: 24 })],
  }),
  complex({
    id: "neo",
    name: "NEO",
    districtId: "malatia",
    districtName: "Малатия-Себастия",
    primaryPhotoId: "photo-n",
    deliveryYearFrom: 2031,
    deliveryYearTo: 2031,
    deliveryLabel: "2031",
    pricePerM2Min: 980_000,
    areaMin: 45,
    programs: [program({ downPaymentPercent: "10", termMonths: 48 })],
  }),
  complex({
    id: "shunch",
    name: "SHUNCH",
    districtId: "arabkir",
    districtName: "Арабкир",
    primaryPhotoId: null,
    deliveryYearFrom: 2031,
    deliveryYearTo: 2031,
    pricePerM2Min: 1_050_000,
    areaMin: 42,
    programs: [program({ downPaymentPercent: "15", termMonths: 36 })],
  }),
  complex({
    id: "zero",
    name: "Zero Down Towers",
    districtId: "arabkir",
    districtName: "Арабкир",
    primaryPhotoId: "photo-z",
    deliveryYearFrom: 2026,
    deliveryYearTo: 2027,
    pricePerM2Min: 900_000,
    areaMin: 40,
    programs: [program({ allowZeroDown: true, termMonths: 36 })],
  }),
];

describe("training quiz", () => {
  it("считает год сдачи как в подборе (from ?? to)", () => {
    expect(deliveryYear(catalog[0]!)).toBe(2028);
    expect(deliveryYear(catalog[2]!)).toBe(2031);
  });

  it("оценивает минимальный взнос от цены м² × площадь и %", () => {
    // 40 * 800_000 * 10% = 3_200_000
    expect(estimateMinDownAmd(catalog[0]!)).toBe(3_200_000);
    expect(estimateMinDownAmd(catalog[4]!)).toBe(0);
  });

  it("проверяет бриф клиента: взнос + срок", () => {
    const brief = { maxDownPaymentAmd: 5_000_000, deliveryYearMax: 2031 };
    expect(fitsClientBrief(catalog[0]!, brief).ok).toBe(true);
    // Firdus: 50 * 2_150_000 * 20% = 21_500_000 > 5M
    expect(fitsClientBrief(catalog[1]!, brief).ok).toBe(false);
    // NEO: year 2031 ok, down 45*980000*10% = 4_410_000 ok
    expect(fitsClientBrief(catalog[2]!, brief).ok).toBe(true);
  });

  it("генерирует вопрос про район с правильным ответом", () => {
    const q = generateDistrictQuestion(catalog, mulberry32(1));
    expect(q).not.toBeNull();
    expect(q!.kind).toBe("district");
    expect(q!.choices.length).toBeGreaterThanOrEqual(2);
    expect(q!.choices.some((c) => c.id === q!.correctChoiceId)).toBe(true);
    expect(checkAnswer(q!, q!.correctChoiceId)).toBe(true);
    const wrong = q!.choices.find((c) => c.id !== q!.correctChoiceId);
    expect(checkAnswer(q!, wrong!.id)).toBe(false);
  });

  it("генерирует вопрос по фото только для ЖК с фото", () => {
    const q = generatePhotoQuestion(catalog, mulberry32(2));
    expect(q).not.toBeNull();
    expect(q!.photoId).toBeTruthy();
    expect(catalog.find((c) => c.id === q!.correctChoiceId)?.primaryPhotoId).toBe(q!.photoId);
    expect(q!.choices.every((c) => catalog.some((x) => x.id === c.id && x.primaryPhotoId))).toBe(true);
  });

  it("в фото-вопросе показывает все фото ЖК, главное первым", () => {
    const withGallery = catalog.map((c) =>
      c.primaryPhotoId ? { ...c, photoIds: [`${c.primaryPhotoId}-2`, c.primaryPhotoId, `${c.primaryPhotoId}-3`] } : c,
    );
    const q = generatePhotoQuestion(withGallery, mulberry32(2));
    expect(q).not.toBeNull();
    const target = withGallery.find((c) => c.id === q!.correctChoiceId)!;
    expect(q!.photoIds).toEqual([target.primaryPhotoId, `${target.primaryPhotoId}-2`, `${target.primaryPhotoId}-3`]);
    expect(q!.photoId).toBe(target.primaryPhotoId);
  });

  it("без списка фото показывает хотя бы главное", () => {
    const q = generatePhotoQuestion(catalog, mulberry32(2));
    expect(q!.photoIds).toEqual([q!.photoId]);
  });

  it("не генерирует фото-вопрос без картинок", () => {
    expect(generatePhotoQuestion(catalog.map((c) => ({ ...c, primaryPhotoId: null })), mulberry32(3))).toBeNull();
  });

  it("берёт подпись сдачи из label, иначе из года", () => {
    expect(deliveryChoice(catalog[0]!)).toEqual({ id: "label:2028–2030", label: "2028–2030" });
    expect(deliveryChoice(complex({ id: "x", name: "X", districtId: "d", districtName: "D", deliveryYearFrom: 2029 }))).toEqual({
      id: "year:2029",
      label: "2029",
    });
    expect(deliveryChoice(complex({ id: "y", name: "Y", districtId: "d", districtName: "D" }))).toBeNull();
  });

  it("генерирует вопрос про дату сдачи с правильным ответом", () => {
    const q = generateDeliveryQuestion(catalog, mulberry32(7));
    expect(q).not.toBeNull();
    expect(q!.kind).toBe("delivery");
    expect(q!.choices.length).toBeGreaterThanOrEqual(2);
    expect(q!.choices.some((c) => c.id === q!.correctChoiceId)).toBe(true);
    expect(checkAnswer(q!, q!.correctChoiceId)).toBe(true);
    const target = catalog.find((c) => c.name === q!.complexName);
    expect(deliveryChoice(target!)!.id).toBe(q!.correctChoiceId);
  });

  it("не генерирует вопрос про сдачу без разных дат", () => {
    const same = catalog.map((c) => ({ ...c, deliveryLabel: "2030", deliveryYearFrom: 2030, deliveryYearTo: 2030 }));
    expect(generateDeliveryQuestion(same, mulberry32(8))).toBeNull();
  });

  it("форматирует цену за м² как в карточке", () => {
    const single = priceChoice(catalog[0]!);
    expect(single?.id).toBe("ppm:AMD:800000:");
    expect(single?.label.replace(/\u00a0/g, " ")).toBe("от 800 000 ֏");

    const range = priceChoice(
      complex({
        id: "range",
        name: "Range",
        districtId: "d",
        districtName: "D",
        pricePerM2Min: 700_000,
        pricePerM2Max: 900_000,
      }),
    );
    expect(range?.id).toBe("ppm:AMD:700000:900000");
    expect(range?.label.replace(/\u00a0/g, " ")).toBe("700 000 ֏ – 900 000 ֏");

    expect(priceChoice(complex({ id: "empty", name: "Empty", districtId: "d", districtName: "D" }))).toBeNull();
  });

  it("генерирует вопрос про цену за м² с правильным ответом", () => {
    const q = generatePriceQuestion(catalog, mulberry32(11));
    expect(q).not.toBeNull();
    expect(q!.kind).toBe("price");
    expect(q!.choices.length).toBeGreaterThanOrEqual(2);
    expect(q!.choices.some((c) => c.id === q!.correctChoiceId)).toBe(true);
    const target = catalog.find((c) => c.name === q!.complexName);
    expect(priceChoice(target!)!.id).toBe(q!.correctChoiceId);
  });

  it("не генерирует вопрос про цену без разных значений", () => {
    const same = catalog.map((c) => ({ ...c, pricePerM2Min: 800_000, pricePerM2Max: null, priceCurrency: "AMD" as const }));
    expect(generatePriceQuestion(same, mulberry32(12))).toBeNull();
  });

  it("собирает подпись рассрочки из взноса, срока и удорожания", () => {
    expect(programChoice(program({ downPaymentPercent: "10", termMonths: 60 }))).toEqual({
      id: "prog:10%|60 мес.|без удорожания",
      label: "10% · 60 мес. · без удорожания",
    });
    expect(programChoice(program({ name: "WSE: 30/40/30", markupType: "custom" }))).toEqual({
      id: "name:30/40/30",
      label: "30/40/30",
    });
    expect(programChoice(program())).toBeNull();
  });

  it("генерирует вопрос про рассрочку с правильным ответом", () => {
    const q = generateInstallmentQuestion(catalog, mulberry32(15));
    expect(q).not.toBeNull();
    expect(q!.kind).toBe("installment");
    expect(q!.choices.length).toBeGreaterThanOrEqual(2);
    expect(q!.choices.some((c) => c.id === q!.correctChoiceId)).toBe(true);
    const target = catalog.find((c) => c.name === q!.complexName);
    expect(complexProgramChoices(target!).some((choice) => choice.id === q!.correctChoiceId)).toBe(true);
    for (const choice of q!.choices) {
      if (choice.id === q!.correctChoiceId) continue;
      expect(complexProgramChoices(target!).some((own) => own.id === choice.id)).toBe(false);
    }
  });

  it("не генерирует вопрос про рассрочку без разных схем", () => {
    const same = catalog.map((c) => ({
      ...c,
      programs: [program({ downPaymentPercent: "10", termMonths: 36 })],
    }));
    expect(generateInstallmentQuestion(same, mulberry32(16))).toBeNull();
  });

  it("генерирует клиентский кейс с одним верным ЖК среди вариантов", () => {
    const q = generateClientQuestion(catalog, mulberry32(42), null, [
      { maxDownPaymentAmd: 5_000_000, deliveryYearMax: 2031 },
    ]);
    expect(q).not.toBeNull();
    expect(q!.brief.maxDownPaymentAmd).toBe(5_000_000);
    expect(q!.brief.deliveryYearMax).toBe(2031);
    expect(fitsClientBrief(catalog.find((c) => c.id === q!.correctChoiceId)!, q!.brief).ok).toBe(true);
    for (const choice of q!.choices) {
      if (choice.id === q!.correctChoiceId) continue;
      expect(fitsClientBrief(catalog.find((c) => c.id === choice.id)!, q!.brief).ok).toBe(false);
    }
  });
});
