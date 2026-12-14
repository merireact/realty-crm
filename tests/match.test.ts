import { describe, expect, it } from "vitest";
import { matchUnits, type MatchFilters, type MatchUnit } from "../shared/match/match";

function unit(patch: Partial<MatchUnit> & Pick<MatchUnit, "districtId" | "districtName">): MatchUnit {
  return {
    apartmentId: patch.apartmentId ?? patch.districtId,
    complexId: patch.complexId ?? patch.districtId,
    complexName: patch.complexName ?? patch.districtName,
    developerId: "dev",
    developerName: "Застройщик",
    districtId: patch.districtId,
    districtName: patch.districtName,
    address: "",
    photoId: null,
    features: "",
    constructionStage: "construction",
    deliveryLabel: "",
    deliveryYearFrom: patch.deliveryYearFrom ?? null,
    deliveryYearTo: null,
    number: "1",
    rooms: patch.rooms ?? 2,
    area: patch.area ?? 60,
    floor: patch.floor ?? 5,
    status: patch.status ?? "available",
    pricePerM2: 1000,
    totalPrice: patch.totalPrice ?? 60_000_000,
    currency: "AMD",
    priceEstimated: false,
    note: "",
    inventory: patch.inventory ?? "apartment",
    programs: patch.programs ?? [],
    complexPriceMin: patch.complexPriceMin ?? null,
    complexPriceMax: null,
    areaMin: patch.areaMin ?? null,
    areaMax: null,
  };
}

const filters: MatchFilters = {
  districtIds: ["arabkir"],
  budgetMin: null,
  budgetMax: null,
  budgetCurrency: "AMD",
  rooms: [],
  areaMin: null,
  areaMax: null,
  floorMin: null,
  floorMax: null,
  payment: "any",
  maxDownPaymentPercent: null,
  minTermMonths: null,
  maxMonthlyPayment: null,
  maxMarkupPercent: null,
  deliveryYearMax: null,
  stages: [],
  statuses: ["available", "reserved"],
  developerIds: [],
  usdToAmd: null,
};

describe("matchUnits", () => {
  it("оставляет только квартиры выбранного района", () => {
    const hits = matchUnits(
      [
        unit({ districtId: "arabkir", districtName: "Арабкир", apartmentId: "a" }),
        unit({ districtId: "kentron", districtName: "Кентрон", apartmentId: "k" }),
        unit({ districtId: "arabkir", districtName: "Арабкир", apartmentId: "r", status: "reserved" }),
      ],
      filters,
      "price",
    );
    expect(hits.map((hit) => hit.unit.apartmentId)).toEqual(["a", "r"]);
    expect(hits.every((hit) => hit.mismatches.length === 0)).toBe(true);
    expect(hits.every((hit) => hit.kind === "exact")).toBe(true);
  });

  it("не подмешивает квартиру при жёстком промахе по комнатам или бюджету", () => {
    const hits = matchUnits(
      [
        unit({ districtId: "arabkir", districtName: "Арабкир", apartmentId: "ok", rooms: 2, totalPrice: 50_000_000 }),
        unit({ districtId: "arabkir", districtName: "Арабкир", apartmentId: "rooms", rooms: 4, totalPrice: 50_000_000 }),
        unit({ districtId: "arabkir", districtName: "Арабкир", apartmentId: "price", rooms: 2, totalPrice: 90_000_000 }),
      ],
      { ...filters, rooms: [2], budgetMax: 60_000_000 },
      "price",
    );
    expect(hits.map((hit) => hit.unit.apartmentId)).toEqual(["ok"]);
  });

  it("отдаёт near при соседних комнатах или мягком бюджете", () => {
    const hits = matchUnits(
      [
        unit({ districtId: "arabkir", districtName: "Арабкир", apartmentId: "near-rooms", rooms: 3, totalPrice: 50_000_000 }),
        unit({ districtId: "arabkir", districtName: "Арабкир", apartmentId: "near-budget", rooms: 2, totalPrice: 64_000_000 }),
      ],
      { ...filters, rooms: [2], budgetMax: 60_000_000 },
      "price",
    );
    expect(hits).toHaveLength(2);
    expect(hits.every((hit) => hit.kind === "near")).toBe(true);
    expect(hits.find((hit) => hit.unit.apartmentId === "near-rooms")?.mismatches.join(" ")).toMatch(/комн/);
    expect(hits.find((hit) => hit.unit.apartmentId === "near-budget")?.mismatches.join(" ")).toMatch(/бюджет/);
  });

  it("показывает complex-ориентир для ЖК без квартир", () => {
    const hits = matchUnits(
      [
        unit({
          districtId: "arabkir",
          districtName: "Арабкир",
          apartmentId: null,
          inventory: "complex",
          rooms: null,
          area: null,
          floor: null,
          totalPrice: null,
          complexPriceMin: 900_000,
          areaMin: 55,
          status: "unknown",
        }),
      ],
      { ...filters, budgetMax: 55_000_000 },
      "price",
    );
    expect(hits).toHaveLength(1);
    expect(hits[0].kind).toBe("complex");
    expect(hits[0].fitScore).toBeGreaterThan(0);
  });

  it("учитывает режим комнат от N+", () => {
    const hits = matchUnits(
      [
        unit({ districtId: "arabkir", districtName: "Арабкир", apartmentId: "two", rooms: 2 }),
        unit({ districtId: "arabkir", districtName: "Арабкир", apartmentId: "three", rooms: 3 }),
        unit({ districtId: "arabkir", districtName: "Арабкир", apartmentId: "one", rooms: 1 }),
      ],
      { ...filters, rooms: [2], roomsMinMode: true },
      "price",
    );
    const exact = hits.filter((hit) => hit.kind === "exact");
    expect(exact.map((hit) => hit.unit.apartmentId).sort()).toEqual(["three", "two"]);
    expect(hits.find((hit) => hit.unit.apartmentId === "one")?.kind).toBe("near");
  });

  it("не использует просроченную программу рассрочки", () => {
    const hits = matchUnits(
      [
        unit({
          districtId: "arabkir",
          districtName: "Арабкир",
          apartmentId: "apt",
          programs: [
            {
              id: "old",
              name: "Старая",
              downPaymentPercent: "10",
              termMonths: 24,
              markupType: "none",
              markupBasis: "balance",
              markupPercent: null,
              pricePerM2Override: null,
              currency: "AMD",
              comment: "",
              frequency: "monthly",
              specialTerms: "",
              slices: null,
              validTo: "2020-01-01",
            },
          ],
        }),
      ],
      { ...filters, payment: "installment", maxDownPaymentPercent: 15 },
      "price",
    );
    expect(hits[0]?.kind).toBe("near");
    expect(hits[0]?.mismatches.join(" ")).toMatch(/программ|взноса/i);
    expect(hits[0]?.options.every((option) => option.programId !== "old")).toBe(true);
  });

  it("бюджет за 1 м² сравнивается с ценой м², а не со всей квартирой", () => {
    const hits = matchUnits(
      [
        unit({ districtId: "arabkir", districtName: "Арабкир", apartmentId: "cheap", area: 75, totalPrice: 75_000_000 }),
        unit({ districtId: "arabkir", districtName: "Арабкир", apartmentId: "dear", area: 75, totalPrice: 150_000_000 }),
      ],
      { ...filters, budgetBasis: "perM2", budgetMax: 1_100_000 },
      "price",
    );
    expect(hits.map((hit) => hit.unit.apartmentId)).toEqual(["cheap"]);
  });

  it("площадь 70–80: 91 м² не попадает, 69 м² — только как почти подходит", () => {
    const hits = matchUnits(
      [
        unit({ districtId: "arabkir", districtName: "Арабкир", apartmentId: "in", area: 75 }),
        unit({ districtId: "arabkir", districtName: "Арабкир", apartmentId: "edge", area: 69 }),
        unit({ districtId: "arabkir", districtName: "Арабкир", apartmentId: "big", area: 91 }),
      ],
      { ...filters, areaMin: 70, areaMax: 80 },
      "price",
    );
    expect(hits.find((hit) => hit.unit.apartmentId === "in")?.kind).toBe("exact");
    expect(hits.find((hit) => hit.unit.apartmentId === "edge")?.kind).toBe("near");
    expect(hits.some((hit) => hit.unit.apartmentId === "big")).toBe(false);
  });

  it("строгий режим убирает near и ориентиры по ЖК", () => {
    const hits = matchUnits(
      [
        unit({ districtId: "arabkir", districtName: "Арабкир", apartmentId: "in", area: 75 }),
        unit({ districtId: "arabkir", districtName: "Арабкир", apartmentId: "edge", area: 69 }),
        unit({ districtId: "arabkir", districtName: "Арабкир", apartmentId: null, inventory: "complex", area: null, totalPrice: null, complexPriceMin: 900_000, areaMin: 60, status: "unknown" }),
      ],
      { ...filters, areaMin: 70, areaMax: 80, strict: true },
      "price",
    );
    expect(hits.map((hit) => hit.unit.apartmentId)).toEqual(["in"]);
  });

  it("ориентировочная цена по ЖК не считается точным попаданием в бюджет", () => {
    const hits = matchUnits(
      [unit({ districtId: "arabkir", districtName: "Арабкир", apartmentId: "est", totalPrice: 50_000_000 })].map((item) => ({ ...item, priceEstimated: true })),
      { ...filters, budgetMax: 60_000_000 },
      "price",
    );
    expect(hits[0]?.kind).toBe("near");
    expect(hits[0]?.mismatches.join(" ")).toMatch(/ориентиров/);
  });

  it("для ЖК без квартир бюджет проверяется по диапазону площадей, который просит клиент", () => {
    const stub = (id: string, ppm: number) => ({ ...unit({ districtId: "arabkir", districtName: "Арабкир", apartmentId: null, complexId: id, inventory: "complex", area: null, totalPrice: null, complexPriceMin: ppm, areaMin: 40, status: "unknown" }), area: null, totalPrice: null, rooms: null, floor: null, areaMax: 120 });
    const hits = matchUnits([stub("cheap", 800_000), stub("dear", 1_500_000)], { ...filters, areaMin: 70, areaMax: 80, budgetMax: 70_000_000 }, "price");
    expect(hits.map((hit) => hit.unit.complexId)).toEqual(["cheap"]);
  });
});
