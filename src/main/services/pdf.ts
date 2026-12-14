import { readFileSync } from "fs";
import { PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";

export interface PdfOffer {
  theme: "pink" | "yellow" | "blue";
  title: string;
  subtitle: string;
  /** Key facts, drawn as cards. Empty values are skipped. */
  rows: { label: string; value: string }[];
  /** Offer text (as edited by the broker) */
  body: string;
  /** Photos and floor plans: data URLs (jpeg / png) */
  images?: string[];
  photoPath?: string | null;
  broker: string;
  /** Heading above the text and above the photos */
  textHeading?: string;
  imagesHeading?: string;
}

type Color = ReturnType<typeof rgb>;

const themes = {
  pink: { bar: rgb(0.72, 0.43, 0.51), soft: rgb(0.98, 0.94, 0.95), ink: rgb(0.17, 0.14, 0.16), muted: rgb(0.45, 0.4, 0.42) },
  yellow: { bar: rgb(0.72, 0.6, 0.32), soft: rgb(0.99, 0.96, 0.9), ink: rgb(0.18, 0.16, 0.12), muted: rgb(0.45, 0.42, 0.34) },
  blue: { bar: rgb(0.43, 0.55, 0.71), soft: rgb(0.94, 0.96, 0.98), ink: rgb(0.12, 0.16, 0.2), muted: rgb(0.36, 0.42, 0.5) },
};

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 40;
const CONTENT_W = PAGE_W - MARGIN * 2;
const BOTTOM = 56;

export async function buildOfferPdf(input: PdfOffer, fonts: { regular: string; semibold: string; armenian: string }) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const regular = await doc.embedFont(readFileSync(fonts.regular), { subset: true });
  const semibold = await doc.embedFont(readFileSync(fonts.semibold), { subset: true });
  const armenian = await doc.embedFont(readFileSync(fonts.armenian), { subset: true });
  const palette = themes[input.theme] ?? themes.pink;
  const supported = new Set<number>([...regular.getCharacterSet(), ...semibold.getCharacterSet(), ...armenian.getCharacterSet()]);
  const clean = (text: string) => sanitizePdfText(text, supported);

  let page = doc.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H;

  // ---- header (first page) ----
  page.drawRectangle({ x: 0, y: PAGE_H - 64, width: PAGE_W, height: 64, color: palette.bar });
  drawMixed(page, "REALTY CRM", MARGIN, PAGE_H - 38, 13, semibold, armenian, rgb(1, 1, 1));
  if (input.broker.trim()) {
    const broker = clean(input.broker);
    const w = textWidth(broker, 10, regular, armenian);
    drawMixed(page, broker, PAGE_W - MARGIN - w, PAGE_H - 36, 10, regular, armenian, rgb(1, 1, 1));
  }
  y = PAGE_H - 64 - 34;

  const titleLines = wrap(clean(input.title), semibold, armenian, 22, CONTENT_W);
  for (const line of titleLines) {
    drawMixed(page, line, MARGIN, y, 22, semibold, armenian, palette.ink);
    y -= 28;
  }
  if (input.subtitle.trim()) {
    for (const line of wrap(clean(input.subtitle), regular, armenian, 11, CONTENT_W)) {
      drawMixed(page, line, MARGIN, y, 11, regular, armenian, palette.muted);
      y -= 15;
    }
  }
  y -= 10;

  const newPage = () => {
    page = doc.addPage([PAGE_W, PAGE_H]);
    page.drawRectangle({ x: 0, y: PAGE_H - 24, width: PAGE_W, height: 24, color: palette.bar });
    y = PAGE_H - 24 - 30;
  };
  const ensure = (need: number) => {
    if (y - need < BOTTOM) newPage();
  };

  // ---- key facts as cards ----
  const facts = input.rows.map((row) => ({ label: clean(row.label), value: clean(row.value) })).filter((row) => row.value.trim());
  if (facts.length) {
    const cols = 3;
    const gap = 10;
    const cardW = (CONTENT_W - gap * (cols - 1)) / cols;
    const cardH = 48;
    for (let i = 0; i < facts.length; i += cols) {
      ensure(cardH + gap);
      const rowFacts = facts.slice(i, i + cols);
      rowFacts.forEach((fact, col) => {
        const x = MARGIN + col * (cardW + gap);
        page.drawRectangle({ x, y: y - cardH, width: cardW, height: cardH, color: palette.soft });
        page.drawRectangle({ x, y: y - cardH, width: 3, height: cardH, color: palette.bar });
        drawMixed(page, fact.label, x + 14, y - 16, 8.5, regular, armenian, palette.muted);
        let size = 13;
        while (size > 8 && textWidth(fact.value, size, semibold, armenian) > cardW - 28) size -= 0.5;
        drawMixed(page, fact.value, x + 14, y - 35, size, semibold, armenian, palette.ink);
      });
      y -= cardH + gap;
    }
    y -= 14;
  }

  const heading = (text: string) => {
    ensure(50);
    page.drawRectangle({ x: MARGIN, y: y - 3, width: 3, height: 16, color: palette.bar });
    drawMixed(page, clean(text), MARGIN + 12, y, 13, semibold, armenian, palette.ink);
    y -= 26;
  };

  // ---- offer text ----
  const body = clean(input.body).replace(/\n{3,}/g, "\n\n").trim();
  if (body) {
    heading(input.textHeading ?? "Предложение");
    let first = true;
    for (const raw of body.split("\n")) {
      const line = raw.replace(/\s+$/, "");
      if (!line.trim()) {
        y -= 7;
        continue;
      }
      const bullet = /^\s*[•\-–]\s+(.*)$/.exec(line);
      if (bullet) {
        for (const [index, part] of wrap(bullet[1], regular, armenian, 11, CONTENT_W - 30).entries()) {
          ensure(18);
          if (index === 0) drawMixed(page, "•", MARGIN + 14, y, 11, semibold, armenian, palette.bar);
          y = drawMixed(page, part, MARGIN + 28, y, 11, regular, armenian, palette.ink) - 16;
        }
        first = false;
        continue;
      }
      const text = line.trim();
      const pair = /^([^:]{2,34}):\s+(.+)$/.exec(text);
      if (first && !pair) {
        for (const part of wrap(text, semibold, armenian, 13, CONTENT_W)) {
          ensure(22);
          y = drawMixed(page, part, MARGIN, y, 13, semibold, armenian, palette.ink) - 19;
        }
        first = false;
        continue;
      }
      first = false;
      if (pair && textWidth(text, 11, semibold, armenian) < CONTENT_W) {
        ensure(18);
        const label = `${pair[1]}:`;
        drawMixed(page, label, MARGIN, y, 11, regular, armenian, palette.muted);
        const labelW = textWidth(`${label} `, 11, regular, armenian);
        y = drawMixed(page, pair[2], MARGIN + labelW, y, 11, semibold, armenian, palette.ink) - 16;
        continue;
      }
      for (const part of wrap(text, regular, armenian, 11, CONTENT_W)) {
        ensure(18);
        y = drawMixed(page, part, MARGIN, y, 11, regular, armenian, palette.ink) - 16;
      }
    }
    y -= 10;
  }

  // ---- photos and floor plans ----
  const images: PDFImage[] = [];
  const sources = [...(input.images ?? [])];
  const failed: string[] = [];
  for (const src of sources) {
    try {
      images.push(await embedImage(doc, dataUrlBytes(src)));
    } catch {
      failed.push("Не удалось вставить одно из изображений (поддерживаются JPG и PNG).");
    }
  }
  if (!sources.length && input.photoPath) {
    try {
      images.push(await embedImage(doc, { bytes: readFileSync(input.photoPath), png: input.photoPath.toLowerCase().endsWith(".png") }));
    } catch {
      failed.push("Фотография не вставилась: поддерживаются JPG и PNG.");
    }
  }
  if (images.length) {
    const fit = (image: PDFImage) => {
      const scale = Math.min(CONTENT_W / image.width, 400 / image.height);
      return { w: image.width * scale, h: image.height * scale };
    };
    // Keep the heading together with the first picture.
    ensure(50 + fit(images[0]).h + 16);
    heading(input.imagesHeading ?? "Фото и планировки");
    for (const image of images) {
      const { w, h } = fit(image);
      ensure(h + 16);
      page.drawRectangle({ x: MARGIN - 1, y: y - h - 1, width: w + 2, height: h + 2, color: palette.soft });
      page.drawImage(image, { x: MARGIN, y: y - h, width: w, height: h });
      y -= h + 18;
    }
  }
  for (const message of failed) {
    ensure(20);
    y = drawMixed(page, message, MARGIN, y, 9, regular, armenian, palette.muted) - 14;
  }

  // ---- footer on every page ----
  const pages = doc.getPages();
  const footer = input.broker.trim() ? clean(input.broker) : "REALTY CRM";
  pages.forEach((item, index) => {
    item.drawLine({ start: { x: MARGIN, y: 40 }, end: { x: PAGE_W - MARGIN, y: 40 }, thickness: 0.5, color: palette.soft });
    drawMixed(item, footer, MARGIN, 24, 9, regular, armenian, palette.muted);
    const label = `${index + 1} / ${pages.length}`;
    item.drawText(label, { x: PAGE_W - MARGIN - regular.widthOfTextAtSize(label, 9), y: 24, size: 9, font: regular, color: palette.muted });
  });
  return Buffer.from(await doc.save());
}

function dataUrlBytes(src: string): { bytes: Buffer; png: boolean } {
  const match = /^data:(image\/[a-z+.-]+);base64,(.*)$/is.exec(src.trim());
  if (!match) throw new Error("bad image");
  return { bytes: Buffer.from(match[2], "base64"), png: /png/i.test(match[1]) };
}

async function embedImage(doc: PDFDocument, image: { bytes: Buffer; png: boolean }) {
  // Trust the signature, not the declared type.
  const isPng = image.bytes.length > 4 && image.bytes[0] === 0x89 && image.bytes[1] === 0x50;
  return isPng || image.png ? doc.embedPng(image.bytes) : doc.embedJpg(image.bytes);
}

/**
 * Removes emoji and symbols that the PDF fonts cannot draw (they would show as empty squares).
 * Keycap digits become "1." so numbered lists stay readable.
 */
export function sanitizePdfText(text: string, supported?: Set<number>): string {
  const cleaned = text
    .replace(/([0-9])\uFE0F?\u20E3/g, "$1.")
    .replace(/[●○◦▪■▫]/g, "•")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/[\uFE0E\uFE0F\u200D\u20E3]/g, "")
    .replace(/[\u00A0\u202F\u2009]/g, " ")
    .replace(/\r/g, "");
  const filtered = supported
    ? Array.from(cleaned).filter((char) => char === "\n" || char === "\t" || char === " " || supported.has(char.codePointAt(0)!)).join("")
    : cleaned;
  return filtered
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n");
}

function isArmenian(char: string) {
  const code = char.charCodeAt(0);
  return (code >= 0x0530 && code <= 0x058f) || (code >= 0xfb13 && code <= 0xfb17);
}

function textWidth(text: string, size: number, main: PDFFont, arm: PDFFont) {
  let sum = 0;
  for (const char of text) sum += (isArmenian(char) ? arm : main).widthOfTextAtSize(char, size);
  return sum;
}

function drawMixed(page: PDFPage, text: string, x: number, y: number, size: number, main: PDFFont, arm: PDFFont, color: Color) {
  let cursor = x;
  let buffer = "";
  let armenian = false;
  const flush = () => {
    if (!buffer) return;
    const font = armenian ? arm : main;
    page.drawText(buffer, { x: cursor, y, size, font, color });
    cursor += font.widthOfTextAtSize(buffer, size);
    buffer = "";
  };
  for (const char of text) {
    const next = isArmenian(char);
    if (buffer && next !== armenian) flush();
    armenian = next;
    buffer += char;
  }
  flush();
  return y;
}

function wrap(text: string, main: PDFFont, arm: PDFFont, size: number, max: number) {
  if (!text.trim()) return [""];
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (textWidth(next, size, main, arm) > max && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}
