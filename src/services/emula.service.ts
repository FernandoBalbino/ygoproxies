import snapshot from "@/data/emula-index.json";

/**
 * Emula Animes HD Portuguese cards, as indexed by lucasfrag/yugioh-proxy
 * (https://yugioh-proxy.pages.dev). The images are pre-made PT cards at
 * 813 x 1185; we clean them (no 1st Edition / copyright) before serving.
 *
 * The index is read live once a day and falls back to the snapshot shipped
 * with the app (src/data/emula-index.json, refresh with
 * `npx tsx scripts/sync-emula-index.ts`).
 */

export const EMULA_BASE_URL = "https://yugioh-proxy.pages.dev";
const INDEX_URL = `${EMULA_BASE_URL}/data/cartas.json`;
const INDEX_TTL_MS = 24 * 60 * 60 * 1000;
const FILE_PATTERN = /^\d{1,10}-\d{1,3}\.webp$/;

type EmulaIndex = Map<number, string[]>;

let liveIndex: { index: EmulaIndex; expiresAt: number } | null = null;
let liveRequest: Promise<EmulaIndex | null> | null = null;

function snapshotIndex(): EmulaIndex {
  return new Map(Object.entries(snapshot.cards as Record<string, string[]>).map(([id, files]) => [Number(id), files]));
}

const fallbackIndex = snapshotIndex();

async function fetchLiveIndex(): Promise<EmulaIndex | null> {
  try {
    const response = await fetch(INDEX_URL, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
      next: { revalidate: 86400 },
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as { cartas?: unknown[] };
    const index: EmulaIndex = new Map();
    for (const row of payload.cartas ?? []) {
      if (!Array.isArray(row)) continue;
      const id = Number(row[0]);
      const files = Array.isArray(row[7]) ? row[7].filter((file): file is string => typeof file === "string" && FILE_PATTERN.test(file)) : [];
      if (Number.isFinite(id) && files.length) index.set(id, files);
    }
    return index.size > 500 ? index : null;
  } catch {
    return null;
  }
}

export async function getEmulaIndex(): Promise<EmulaIndex> {
  if (liveIndex && liveIndex.expiresAt > Date.now()) return liveIndex.index;

  liveRequest ??= fetchLiveIndex().finally(() => {
    liveRequest = null;
  });
  const index = await liveRequest;
  if (index) {
    liveIndex = { index, expiresAt: Date.now() + INDEX_TTL_MS };
    return index;
  }

  liveIndex = { index: liveIndex?.index ?? fallbackIndex, expiresAt: Date.now() + 30 * 60 * 1000 };
  return liveIndex.index;
}

export async function getEmulaFiles(cardId: number): Promise<string[]> {
  return (await getEmulaIndex()).get(cardId) ?? [];
}

export function isEmulaFile(file: string): boolean {
  return FILE_PATTERN.test(file);
}

export function emulaFileCardId(file: string): number {
  return Number(file.split("-")[0]);
}

export async function downloadEmulaCard(file: string): Promise<Buffer> {
  if (!isEmulaFile(file)) throw new Error("Arquivo HD inválido.");
  const response = await fetch(`${EMULA_BASE_URL}/img/pt/${file}`, {
    headers: { Accept: "image/webp,image/*" },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("Carta HD indisponível no momento.");
  const buffer = Buffer.from(await response.arrayBuffer());
  if (!buffer.length) throw new Error("Carta HD indisponível no momento.");
  return buffer;
}
