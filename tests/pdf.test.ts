import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { buildOfferPdf, sanitizePdfText } from "../src/main/services/pdf";

const fonts = {
  regular: "assets/fonts/NotoSans-Regular.ttf",
  semibold: "assets/fonts/NotoSans-SemiBold.ttf",
  armenian: "assets/fonts/NotoSansArmenian-Regular.ttf",
};

async function sampleJpeg(): Promise<string> {
  // Real image made with pdf-lib is not possible, so use a tiny valid PNG instead.
  const png =
    "iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC";
  return `data:image/png;base64,${png}`;
}

describe("sanitizePdfText", () => {
  it("убирает эмодзи и превращает цифры в кружках в номера", () => {
    const text = sanitizePdfText("1️⃣ Трёхкомнатная квартира\n\n📐 Площадь: 91 м²\n ● 0% первоначальный\n✨ Условия");
    expect(text).toBe("1. Трёхкомнатная квартира\n\nПлощадь: 91 м²\n• 0% первоначальный\nУсловия");
  });
  it("не рвёт цену неразрывными пробелами", () => {
    expect(sanitizePdfText("103\u00a0740\u00a0000 ֏")).toBe("103 740 000 ֏");
  });
});

describe("buildOfferPdf", () => {
  it("делает PDF с текстом, карточками и фото на отдельных блоках", async () => {
    const image = await sampleJpeg();
    const bytes = await buildOfferPdf(
      {
        theme: "pink",
        title: "ЖК Skyline",
        subtitle: "RENSHIN · Арабкир",
        broker: "Мари · +374 00 000000",
        rows: [
          { label: "Площадь", value: "91 м²" },
          { label: "Этаж", value: "6" },
          { label: "Стоимость", value: "103 740 000 ֏" },
          { label: "Пусто", value: "" },
        ],
        body: "1️⃣ Трёхкомнатная квартира\n\n📐 Площадь: 91 м²\n💰 Стоимость: 103 740 000 ֏\n\n ● 0% первоначальный\n ● Срок рассрочки — 36 месяцев",
        images: [image, image, image],
      },
      fonts,
    );
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(1);
    expect(bytes.subarray(0, 4).toString()).toBe("%PDF");
  });

  it("не падает на битой картинке и работает без фото", async () => {
    const bytes = await buildOfferPdf(
      { theme: "blue", title: "ЖК", subtitle: "", broker: "", rows: [], body: "Текст", images: ["data:image/jpeg;base64,AAAA"] },
      fonts,
    );
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });
});
