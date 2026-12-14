import { describe, expect, it } from "vitest";
import { completeness } from "../shared/completeness/completeness";

describe("completeness", () => {
  it("ставит incomplete без цены и квартир", () => {
    const report = completeness({
      pricePerM2Min: null,
      pricePerM2Max: null,
      apartmentCount: 0,
      availableLikeCount: 0,
      apartmentsWithBasics: 0,
      programCount: 0,
      deliveryYearFrom: null,
      deliveryYearTo: null,
      deliveryLabel: "",
      constructionStage: "unknown",
      contactCount: 0,
      developerPhone: null,
      lastVerifiedAt: null,
    });
    expect(report.dataStatus).toBe("incomplete");
    expect(report.queueKind).toBe("incomplete");
    expect(report.gaps.some((gap) => gap.id === "price")).toBe(true);
  });

  it("ставит no_apartments когда есть цена, но нет квартир", () => {
    const report = completeness({
      pricePerM2Min: 800_000,
      pricePerM2Max: null,
      apartmentCount: 0,
      availableLikeCount: 0,
      apartmentsWithBasics: 0,
      programCount: 1,
      deliveryYearFrom: 2027,
      deliveryYearTo: null,
      deliveryLabel: "2027",
      constructionStage: "construction",
      contactCount: 1,
      developerPhone: "+374",
      lastVerifiedAt: new Date().toISOString(),
    });
    expect(report.queueKind).toBe("no_apartments");
    expect(report.dataStatus).toBe("partial");
  });
});
