/**
 * Refreshes src/data/emula-index.json from https://yugioh-proxy.pages.dev
 * (lucasfrag/yugioh-proxy, Emula Animes PT cards): npx tsx scripts/sync-emula-index.ts
 */
import { writeFileSync } from "node:fs";
import path from "node:path";

async function main() {
  const response = await fetch("https://yugioh-proxy.pages.dev/data/cartas.json");
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload = (await response.json()) as { gerado?: string; cartas: unknown[][] };
  const cards: Record<string, string[]> = {};
  for (const row of payload.cartas) {
    const files = Array.isArray(row[7]) ? (row[7] as string[]) : [];
    if (files.length) cards[String(row[0])] = files;
  }
  const file = path.join(process.cwd(), "src", "data", "emula-index.json");
  writeFileSync(file, JSON.stringify({ generatedAt: payload.gerado, source: "https://yugioh-proxy.pages.dev/data/cartas.json", cards }));
  console.log(`${Object.keys(cards).length} cards with HD PT images -> ${file}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
