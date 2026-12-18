import sharp from "sharp";

/**
 * Cleans an Emula Animes PT card (813 x 1185): removes "1st Edition", the
 * "©1996 KAZUKI TAKAHASHI" line and the hologram sticker.
 *
 * Those marks sit on plain frame texture, and the card is left/right
 * symmetric there, so each mark is covered with the mirrored texture from the
 * other side of the same card, blended in with a soft mask. The frame color
 * and grain stay exactly the card's own.
 */

const BASE_WIDTH = 813;
const BASE_HEIGHT = 1185;

/** Areas to repaint (base 813 x 1185 coordinates). */
const PATCHES = [
  // "1st Edition" between the art and the text box.
  { x: 76, y: 846, width: 136, height: 37 },
  // Copyright line under the text box.
  { x: 428, y: 1124, width: 385, height: 61 },
  // Hologram sticker (bottom-right corner, overlaps the text box corner).
  { x: 734, y: 1104, width: 79, height: 81 },
] as const;

export async function cleanEmulaCard(source: Buffer): Promise<Buffer> {
  const image = sharp(source).ensureAlpha();
  const metadata = await image.metadata();
  const width = metadata.width ?? BASE_WIDTH;
  const height = metadata.height ?? BASE_HEIGHT;
  const sx = width / BASE_WIDTH;
  const sy = height / BASE_HEIGHT;
  const feather = Math.max(2, Math.round(4 * sx));

  const rects = PATCHES.map((patch) =>
    `<rect x="${Math.round(patch.x * sx)}" y="${Math.round(patch.y * sy)}" width="${Math.round(patch.width * sx)}" height="${Math.round(patch.height * sy)}" fill="#fff"/>`,
  ).join("");
  // Transparent canvas with white rectangles, blurred: the alpha is the soft mask.
  const mask = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${rects}</svg>`))
    .blur(feather)
    .png()
    .toBuffer();

  const mirrored = await sharp(await sharp(source).ensureAlpha().flop().png().toBuffer())
    .composite([{ input: mask, blend: "dest-in" }])
    .png()
    .toBuffer();

  return sharp(await image.png().toBuffer()).composite([{ input: mirrored, left: 0, top: 0 }]).png().toBuffer();
}
