/**
 * HD frames for generated cards (every frame but Pendulum).
 *
 * Raster layers come from kooriookami/yugioh-card (MIT; high-res templates by 白羽幸鳥),
 * drawn on a 1394 x 2031 grid that is the same card grid as our 813 x 1185 layout.
 * Each was upscaled 4x with Real-ESRGAN (x4plus) and saved at 2x in public/assets/hq
 * as lossless WebP (a card frame is 2788 px wide, the size of a 4K card). Coordinates
 * below are kooriookami's own, converted to our grid with K, so the vector text of our
 * engine lands where it always did.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { PUBLIC_DIR } from "@/services/path.service";

export const K = 1394 / 813;
const kx = (value: number) => value / K;

/** The layers, saved at SOURCE_SCALE times the kooriookami grid (same file names as upstream). */
const HQ_DIR = path.join(PUBLIC_DIR, "assets", "hq");
const SOURCE_SCALE = 2;

export const HQ = {
  art: { x: kx(170), y: kx(375), width: kx(1054), height: kx(1054) },
  mask: { x: kx(117), y: kx(322), size: kx(1162) },
  attribute: { x: kx(1163), y: kx(96), size: kx(128) },
  star: { y: kx(247), size: kx(88), step: kx(92), levelRight: kx(1394 - 147), rankLeft: kx(147) },
  spellIcon: kx(72),
};

/** Link arrows in kooriookami order, keyed by YGOPRODeck marker names; [x, y] on the 1394 grid. */
export const HQ_ARROWS: Record<string, { file: string; at: [number, number] }> = {
  top: { file: "arrow-up", at: [555, 278] },
  "top-right": { file: "arrow-right-up", at: [1130, 299] },
  right: { file: "arrow-right", at: [1223, 761] },
  "bottom-right": { file: "arrow-right-down", at: [1130, 1336] },
  bottom: { file: "arrow-down", at: [555, 1428] },
  "bottom-left": { file: "arrow-left-down", at: [95, 1336] },
  left: { file: "arrow-left", at: [71, 758] },
  "top-left": { file: "arrow-left-up", at: [95, 299] },
};

/** Words printed on Portuguese TCG attribute icons (as on the Konami PT prints: LUZ, TREVAS, MAGIA...). */
export const ATTRIBUTE_LABEL_PT: Record<string, string> = {
  dark: "TREVAS",
  light: "LUZ",
  earth: "TERRA",
  water: "ÁGUA",
  fire: "FOGO",
  wind: "VENTO",
  divine: "DIVINO",
  spell: "MAGIA",
  trap: "ARMADILHA",
};

/** Same words on English cards (generated in English when a card has no Portuguese text). */
export const ATTRIBUTE_LABEL_EN: Record<string, string> = {
  dark: "DARK",
  light: "LIGHT",
  earth: "EARTH",
  water: "WATER",
  fire: "FIRE",
  wind: "WIND",
  divine: "DIVINE",
  spell: "SPELL",
  trap: "TRAP",
};

/**
 * Where the English word sits on kooriookami's 128 px "-en" icons (measured by hq/build-attributes.mjs):
 * cap top row, last row, so the PT word replaces it at the same size and baseline. The word itself
 * was erased from those icons ("attribute-<x>-pt.png") and is drawn here as vector text.
 */
export const ATTRIBUTE_LABEL_BOX: Record<string, { top: number; bottom: number }> = {
  dark: { top: 6, bottom: 24 },
  light: { top: 7, bottom: 24 },
  earth: { top: 7, bottom: 25 },
  water: { top: 8, bottom: 26 },
  fire: { top: 7, bottom: 25 },
  wind: { top: 8, bottom: 25 },
  divine: { top: 12, bottom: 27 },
  spell: { top: 7, bottom: 22 },
  trap: { top: 7, bottom: 23 },
};
/** The original words are a touch narrower than our Stone Serif Bold; widest PT word may use 100 of 128 px. */
export const ATTRIBUTE_LABEL_SCALE_X = 0.91;
export const ATTRIBUTE_LABEL_MAX_WIDTH = 100 / 128;

export const SPELL_ICON_FILE: Record<string, string> = {
  "quick-play": "icon-quick-play",
  continuous: "icon-continuous",
  field: "icon-field",
  counter: "icon-counter",
  equip: "icon-equip",
  ritual: "icon-ritual",
};

const cache = new Map<string, Promise<Buffer>>();

/** True when every layer this name needs is on disk (else the card falls back to the classic frames). */
export function hasHqLayer(file: string): boolean {
  return existsSync(path.join(HQ_DIR, `${file}.webp`));
}

/** A kooriookami layer resized to `width` x `height` grid units at `scale`; kept in memory per size. */
export function hqLayer(file: string, width: number, height: number, scale: number): Promise<Buffer> {
  const key = `${file}|${width}|${height}|${scale}`;
  let promise = cache.get(key);
  if (!promise) {
    const source = path.join(HQ_DIR, `${file}.webp`);
    if (!existsSync(source)) throw new Error(`HQ layer missing: ${source}`);
    promise = sharp(source)
      .resize(Math.round(width * scale), Math.round(height * scale), { fit: "fill", kernel: sharp.kernel.lanczos3 })
      .png({ compressionLevel: 2 })
      .toBuffer();
    promise.catch(() => cache.delete(key));
    cache.set(key, promise);
  }
  return promise;
}

/** Same layer, but sized from the file's own size, divided by SOURCE_SCALE and K. */
export async function hqLayerNatural(file: string, scale: number): Promise<{ buffer: Buffer; width: number; height: number }> {
  const meta = await sharp(path.join(HQ_DIR, `${file}.webp`)).metadata();
  const width = kx((meta.width ?? 0) / SOURCE_SCALE);
  const height = kx((meta.height ?? 0) / SOURCE_SCALE);
  return { buffer: await hqLayer(file, width, height, scale), width, height };
}
