/**
 * Renders sample cards locally: npx tsx scripts/render-sample.ts <outDir> <id> [id...]
 * Use "en:<id>" to render in English and "s2:<id>" for 2x scale.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { normalizeCardData } from "@/services/card-normalizer.service";
import { renderCardPng } from "@/services/card-renderer.service";
import { getCardById } from "@/services/ygopro.service";

async function main() {
  const [outDir, ...ids] = process.argv.slice(2);
  mkdirSync(outDir, { recursive: true });
  for (const raw of ids) {
    const language = raw.includes("en:") ? "en" : "pt";
    const scale = raw.includes("s2:") ? 2 : 1;
    const id = Number(raw.split(":").pop());
    const started = Date.now();
    const apiCard = await getCardById(id, language);
    if (!apiCard) throw new Error(`card ${id} not found`);
    const card = normalizeCardData(apiCard, language);
    const art = Buffer.from(await (await fetch(card.croppedImageUrl)).arrayBuffer());
    const png = await renderCardPng(card, art, { scale, language });
    const file = path.join(outDir, `${id}-${language}${scale > 1 ? "-2x" : ""}.png`);
    writeFileSync(file, png);
    console.log(file, card.name, card.frameType, `${Date.now() - started}ms`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
