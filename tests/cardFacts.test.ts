import { describe, expect, it } from "vitest";
import { complexes } from "../src/main/seed/catalog";
import { cardFacts } from "../src/renderer/src/lib/format";

describe("cardFacts", () => {
  it("keeps parking numbers and drops search notes", () => {
    const parking = cardFacts(complexes[0].parking);
    expect(parking).toContain("1825");
    expect(parking).toContain("4 500 000");
    expect(parking.toLowerCase()).not.toContain("не опубликован");
    expect(parking.toLowerCase()).not.toContain("не сайт");
    expect(parking.toLowerCase()).not.toContain("segment");
  });

  it("drops a note that only says a page had nothing", () => {
    expect(cardFacts("Главная arcada.am 8 декабря 2026 комплекс NEO не описывает: этажей там нет.")).toBe("");
    expect(cardFacts("На Dignisi число мест и цена не опубликованы.")).toBe("");
  });

  it("keeps an installment split", () => {
    const text = cardFacts(
      "Не сайт застройщика. WSE 8 декабря 2026: без процентов, 10% сразу, 80% частями, 10% при сдаче. Помесячная разбивка 80% не расписана.",
    );
    expect(text).toContain("10%");
    expect(text.toLowerCase()).not.toContain("не расписан");
    expect(text.toLowerCase()).not.toContain("не сайт");
  });
});
