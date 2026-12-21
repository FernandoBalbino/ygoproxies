import { PDFDocument, type PDFImage, type PDFPage, rgb } from "pdf-lib";

/**
 * Print sheet builder (runs in the browser).
 *
 * Grid math ported from lucasfrag/yugioh-proxy (printMath.js): cards at the
 * official 59 x 86 mm (scalable), centered on the sheet, optional backs on
 * mirrored pages for duplex printing, plus crop marks to guide the cut.
 * Every copy of a card reuses one embedded image, so the PDF stays small.
 */

export const PAGE_SIZES = {
  A4: { label: "A4", width: 210, height: 297 },
  Letter: { label: "Carta (Letter)", width: 215.9, height: 279.4 },
  A3: { label: "A3", width: 297, height: 420 },
  Legal: { label: "Ofício (Legal)", width: 215.9, height: 355.6 },
} as const;

export type PaperSize = keyof typeof PAGE_SIZES;

export const CARD_WIDTH_MM = 59;
export const CARD_HEIGHT_MM = 86;
const PRINTER_MARGIN_MM = 5;
const MM_TO_PT = 72 / 25.4;

export interface PrintOptions {
  paper: PaperSize;
  /** Card size in percent of the official size (100 = 59 x 86 mm). */
  scale: number;
  /** Space between cards in mm. */
  gap: number;
  cropMarks: boolean;
  /** Back image URL, or null for no backs. */
  backUrl: string | null;
}

export const DEFAULT_PRINT_OPTIONS: PrintOptions = {
  paper: "A4",
  // 2.5% over the official size: hand cutting eats a little of the border.
  scale: 102.5,
  gap: 1,
  cropMarks: true,
  backUrl: null,
};

export interface PdfProgress {
  done: number;
  total: number;
  label: string;
}

export interface PrintLayout {
  columns: number;
  rows: number;
  perPage: number;
  pages: number;
  cardWidth: number;
  cardHeight: number;
}

export function computeLayout(options: PrintOptions, cardCount: number): PrintLayout {
  const sheet = PAGE_SIZES[options.paper];
  const cardWidth = CARD_WIDTH_MM * (options.scale / 100);
  const cardHeight = CARD_HEIGHT_MM * (options.scale / 100);
  const printableWidth = sheet.width - PRINTER_MARGIN_MM * 2;
  const printableHeight = sheet.height - PRINTER_MARGIN_MM * 2;
  const columns = Math.max(1, Math.floor((printableWidth + options.gap) / (cardWidth + options.gap)));
  const rows = Math.max(1, Math.floor((printableHeight + options.gap) / (cardHeight + options.gap)));
  const perPage = columns * rows;
  return { columns, rows, perPage, pages: Math.ceil(cardCount / perPage), cardWidth, cardHeight };
}

async function imageBytes(url: string): Promise<{ bytes: ArrayBuffer; type: "jpg" | "png" }> {
  const response = await fetch(url);
  if (!response.ok) {
    const message = await response.text().catch(() => "");
    throw new Error(message || "Não foi possível baixar uma das cartas.");
  }
  const blob = await response.blob();
  if (blob.type === "image/jpeg") return { bytes: await blob.arrayBuffer(), type: "jpg" };
  if (blob.type === "image/png") return { bytes: await blob.arrayBuffer(), type: "png" };

  // WebP and others: re-encode in the browser as a high quality JPEG.
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Seu navegador não conseguiu preparar a imagem.");
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.95));
  if (!jpeg) throw new Error("Seu navegador não conseguiu preparar a imagem.");
  return { bytes: await jpeg.arrayBuffer(), type: "jpg" };
}

async function mapLimit<T, R>(items: T[], limit: number, worker: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await worker(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}

function drawCropMarks(page: PDFPage, x: number, y: number, width: number, height: number) {
  const length = 3 * MM_TO_PT;
  const offset = 0.8 * MM_TO_PT;
  const color = rgb(0.35, 0.35, 0.35);
  const thickness = 0.35;
  const corners: Array<[number, number, number, number]> = [
    [x, y, -1, -1],
    [x + width, y, 1, -1],
    [x, y + height, -1, 1],
    [x + width, y + height, 1, 1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    page.drawLine({ start: { x: cx + dx * offset, y: cy }, end: { x: cx + dx * (offset + length), y: cy }, thickness, color });
    page.drawLine({ start: { x: cx, y: cy + dy * offset }, end: { x: cx, y: cy + dy * (offset + length) }, thickness, color });
  }
}

/** Builds the PDF. `cardUrls` has one entry per printed copy. */
export async function generateDeckPdf(
  cardUrls: string[],
  options: PrintOptions,
  onProgress?: (progress: PdfProgress) => void,
  /** Cards fetched at once (fewer for 4K: each one is rendered on the server the first time). */
  parallel = 4,
): Promise<Uint8Array> {
  if (!cardUrls.length) throw new Error("Adicione cartas ao deck para gerar o PDF.");

  const pdf = await PDFDocument.create();
  pdf.setTitle("YGO Proxies - deck");
  pdf.setCreator("YGO Proxies");
  const uniqueUrls = [...new Set(cardUrls)];
  const totalSteps = uniqueUrls.length + (options.backUrl ? 1 : 0);
  let done = 0;
  onProgress?.({ done, total: totalSteps, label: "Preparando cartas em alta qualidade..." });

  const images = new Map<string, PDFImage>();
  await mapLimit(uniqueUrls, parallel, async (url) => {
    // One retry: the first render of a card can hit the server time limit.
    const { bytes, type } = await imageBytes(url).catch(() => new Promise<void>((resolve) => setTimeout(resolve, 1000)).then(() => imageBytes(url)));
    images.set(url, type === "jpg" ? await pdf.embedJpg(bytes) : await pdf.embedPng(bytes));
    done += 1;
    onProgress?.({ done, total: totalSteps, label: `Carta ${done} de ${uniqueUrls.length}` });
  });

  let backImage: PDFImage | null = null;
  if (options.backUrl) {
    const { bytes, type } = await imageBytes(options.backUrl);
    backImage = type === "jpg" ? await pdf.embedJpg(bytes) : await pdf.embedPng(bytes);
    done += 1;
    onProgress?.({ done, total: totalSteps, label: "Verso das cartas" });
  }

  const sheet = PAGE_SIZES[options.paper];
  const layout = computeLayout(options, cardUrls.length);
  const pageWidth = sheet.width * MM_TO_PT;
  const pageHeight = sheet.height * MM_TO_PT;
  const cardWidth = layout.cardWidth * MM_TO_PT;
  const cardHeight = layout.cardHeight * MM_TO_PT;
  const gap = options.gap * MM_TO_PT;
  const gridWidth = layout.columns * cardWidth + (layout.columns - 1) * gap;
  const gridHeight = layout.rows * cardHeight + (layout.rows - 1) * gap;
  const left = (pageWidth - gridWidth) / 2;
  const top = (pageHeight - gridHeight) / 2;

  const slot = (column: number, row: number) => ({
    x: left + column * (cardWidth + gap),
    // PDF origin is bottom-left.
    y: pageHeight - top - (row + 1) * cardHeight - row * gap,
  });

  for (let start = 0; start < cardUrls.length; start += layout.perPage) {
    const pageCards = cardUrls.slice(start, start + layout.perPage);
    const front = pdf.addPage([pageWidth, pageHeight]);
    pageCards.forEach((url, index) => {
      const image = images.get(url);
      if (!image) return;
      const { x, y } = slot(index % layout.columns, Math.floor(index / layout.columns));
      front.drawImage(image, { x, y, width: cardWidth, height: cardHeight });
      if (options.cropMarks) drawCropMarks(front, x, y, cardWidth, cardHeight);
    });

    if (backImage) {
      // Mirror each row so the backs line up when printed on both sides (long edge).
      const back = pdf.addPage([pageWidth, pageHeight]);
      pageCards.forEach((_, index) => {
        const column = layout.columns - 1 - (index % layout.columns);
        const { x, y } = slot(column, Math.floor(index / layout.columns));
        back.drawImage(backImage, { x, y, width: cardWidth, height: cardHeight });
      });
    }
  }

  onProgress?.({ done: totalSteps, total: totalSteps, label: "Montando o PDF..." });
  return pdf.save({ useObjectStreams: true });
}

export function downloadPdf(bytes: Uint8Array, fileName = "ygo-proxies-deck.pdf") {
  const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
