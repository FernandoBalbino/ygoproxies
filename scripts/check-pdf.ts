/**
 * Dev check: builds a deck PDF against a running dev server and draws a
 * preview of each page (card images placed where the PDF puts them).
 * npx tsx scripts/check-pdf.ts <baseUrl> <outDir>
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PDFDict, PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from "pdf-lib";
import sharp from "sharp";
import { DEFAULT_PRINT_OPTIONS, generateDeckPdf } from "../src/services/pdf-generator.service";
import { cardImageUrl } from "../src/lib/card-image-url";

const [base = "http://localhost:3123", outDir = "pdf-check"] = process.argv.slice(2);
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = String(input).startsWith("/") ? `${base}${input}` : String(input);
  const response = await realFetch(url, init);
  if (!url.endsWith(".webp")) return response;
  const png = await sharp(Buffer.from(await response.arrayBuffer())).png().toBuffer();
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } });
}) as typeof fetch;

async function main() {
  mkdirSync(outDir, { recursive: true });
  const cards = [
    cardImageUrl(46986414, "pt", "hd:46986414-1.webp", "hd"),
    cardImageUrl(46986414, "pt", "art:46986415", "hd"),
    cardImageUrl(89631139, "pt", "hd:89631139-1.webp", "hd"),
    cardImageUrl(83764718, "pt", "art:83764718", "hd"),
    cardImageUrl(44095762, "pt", "hd:44095762-1.webp", "hd"),
    cardImageUrl(84013237, "pt", "art:84013237", "hd"),
    cardImageUrl(1861629, "pt", "art:1861629", "hd"),
    cardImageUrl(44508094, "pt", "art:44508094", "hd"),
    cardImageUrl(16178681, "pt", "art:16178681", "hd"),
    cardImageUrl(40703223, "pt", "hd:40703223-1.webp", "hd"),
  ];
  const bytes = await generateDeckPdf(cards, { ...DEFAULT_PRINT_OPTIONS, backUrl: "/backs/verso-1.webp" });
  writeFileSync(path.join(outDir, "deck.pdf"), bytes);

  const pdf = await PDFDocument.load(bytes);
  const scale = 2; // px per pt
  for (const [pageIndex, page] of pdf.getPages().entries()) {
    const { width, height } = page.getSize();
    const resources = page.node.Resources();
    const xobjects = resources?.lookup(PDFName.of("XObject"), PDFDict);
    const contents = page.node.Contents();
    const streams = contents && "asArray" in contents ? contents.asArray() : [contents];
    let ops = "";
    for (const ref of streams) {
      const stream = pdf.context.lookup(ref as never) as PDFRawStream;
      ops += Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1");
    }
    const layers: sharp.OverlayOptions[] = [];
    // pdf-lib writes: q 1 0 0 1 x y cm ... w 0 0 h 0 0 cm ... /Name Do Q
    for (const block of ops.matchAll(/q\s([\s\S]*?)\/(\S+) Do\s+Q/g)) {
      const matrices = [...block[1].matchAll(/([\d.-]+) ([\d.-]+) ([\d.-]+) ([\d.-]+) ([\d.-]+) ([\d.-]+) cm/g)].map((m) => m.slice(1, 7).map(Number));
      const translate = matrices[0];
      const size = matrices.find((m) => m[0] !== 1 || m[3] !== 1);
      if (!translate || !size) continue;
      const [e, f] = [translate[4], translate[5]];
      const [a, d] = [size[0], size[3]];
      const name = block[2];
      const ref = xobjects?.get(PDFName.of(name));
      const image = pdf.context.lookup(ref as never) as PDFRawStream;
      const filter = String(image.dict.get(PDFName.of("Filter")));
      const raw = Buffer.from(filter.includes("DCT") ? image.getContents() : decodePDFRawStream(image).decode());
      const w = Math.round(a * scale);
      const h = Math.round(d * scale);
      const source = filter.includes("DCT")
        ? sharp(raw)
        : sharp(raw, { raw: { width: Number(String(image.dict.get(PDFName.of("Width")))), height: Number(String(image.dict.get(PDFName.of("Height")))), channels: 3 } });
      const input = await source.resize(w, h, { fit: "fill" }).png().toBuffer();
      layers.push({ input, left: Math.round(e * scale), top: Math.round((height - f - d) * scale) });
    }
    const lines = [...ops.matchAll(/([\d.-]+) ([\d.-]+) m\s*([\d.-]+) ([\d.-]+) l/g)].map((m) => m.slice(1, 5).map(Number));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width * scale}" height="${height * scale}">${lines
      .map(([x1, y1, x2, y2]) => `<line x1="${x1 * scale}" y1="${(height - y1) * scale}" x2="${x2 * scale}" y2="${(height - y2) * scale}" stroke="#000" stroke-width="1"/>`)
      .join("")}</svg>`;
    layers.push({ input: Buffer.from(svg), left: 0, top: 0 });
    await sharp({ create: { width: Math.round(width * scale), height: Math.round(height * scale), channels: 3, background: "#fff" } })
      .composite(layers)
      .png()
      .toFile(path.join(outDir, `page-${pageIndex + 1}.png`));
    console.log(`page ${pageIndex + 1}: ${width.toFixed(1)}x${height.toFixed(1)}pt, ${layers.length - 1} images, ${lines.length} crop lines`);
  }
  console.log(`${bytes.length} bytes`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
