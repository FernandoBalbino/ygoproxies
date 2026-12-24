import { existsSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import type { NormalizedCard } from "@/types/card.types";
import { PUBLIC_DIR } from "@/services/path.service";
import { drawText, drawTextBlock, fitLine, fitTextBlock, getCardFont, measureText } from "@/services/render/text-engine";
import {
  ATTRIBUTE_LABEL_BOX,
  ATTRIBUTE_LABEL_EN,
  ATTRIBUTE_LABEL_MAX_WIDTH,
  ATTRIBUTE_LABEL_PT,
  ATTRIBUTE_LABEL_SCALE_X,
  HQ,
  HQ_ARROWS,
  hasHqLayer,
  hqLayer,
  hqLayerNatural,
  SPELL_ICON_FILE,
} from "@/services/render/hq-koori";

/**
 * Card renderer (v3).
 *
 * Layout follows the classic TCG card (813 x 1185 base canvas, the same grid the
 * Emula Animes PT cards use). Frames, icons, stars and Link arrows are the HD
 * kooriookami layers (render/hq-koori.ts); Pendulum cards keep the YGO Carder
 * templates. Raster layers are resized with Lanczos for each output scale; all
 * text is drawn as vector paths on top, so a 2x or 4K render is sharp, not an
 * upscaled bitmap.
 *
 * On purpose there is no "1st Edition", set code, passcode, copyright line or
 * hologram sticker: a clean card.
 */

export const CARD_WIDTH = 813;
export const CARD_HEIGHT = 1185;

/** Output size = 813 x 1185 times this (2 = 1626 px "Full HD"; 2788/813 = 1200 dpi "4K"). */
export type RenderScale = number;

export type RenderCardOptions = {
  scale?: RenderScale;
  language?: "pt" | "en";
};

const IMAGE_ROOT = path.join(PUBLIC_DIR, "assets", "ygocarder", "asset", "image");

const TEXT_DARK = "#0b0a09";
const TEXT_LIGHT = "#ffffff";
const BASE_FILL = "#3a3a3a";

const LAYOUT = {
  name: { x: 66, baseline: 119, fontSize: 96, minFontSize: 70, maxRight: 662, maxRightNoAttribute: 746 },
  attribute: { x: 680, y: 55, size: 76 },
  stars: { rightX: 729, startX: 86, y: 145, size: 50, gap: 3.8 },
  spellTrapLine: { rightX: 732, baseline: 187.5, fontSize: 44.5, iconSize: 43, iconY: 152 },
  artwork: { x: 100, y: 219, width: 614, height: 614 },
  artBorder: { x: 60, y: 170 },
  effectBorder: { x: 35, y: 860 },
  effectBackground: { x: 54, y: 884 },
  typeLine: { x: 74, baseline: 921, fontSize: 32, maxWidth: 664, letterSpacingEm: 0.06 },
  monsterText: { x: 75, top: 930, width: 664, bottom: 1071 },
  monsterTextNoStats: { x: 75, top: 930, width: 664, bottom: 1110 },
  spellText: { x: 75, top: 896, width: 664, bottom: 1110 },
  statLine: { left: 74, right: 739, y: 1077, width: 2.2 },
  stats: { baseline: 1105.5, fontSize: 28, valueRight: 739, columnGap: 18 },
  pendulum: {
    artwork: { x: 56, y: 213, width: 702, height: 530 },
    clearArea: { x: 56, y: 213, width: 702, height: 910 },
    effectBackground: { x: 55, y: 738, width: 705, height: 147 },
    effectText: { x: 124, top: 752, width: 566, bottom: 868 },
    scaleIcon: { x: 0, y: 750 },
    scaleText: { blueX: 84.4, redX: 728, baseline: 848.5, fontSize: 52 },
    border: { x: 30, y: 185 },
    borderClearHeight: 738,
    typeLineBaseline: 920,
  },
} as const;

/* ------------------------------------------------------------------------ */
/* Card classification                                                       */
/* ------------------------------------------------------------------------ */

const SUPPORTED_FRAMES = new Set(["normal", "effect", "ritual", "fusion", "synchro", "xyz", "link", "spell", "trap", "token"]);

export function baseFrame(frameType: string): string {
  const frame = frameType.toLowerCase();
  if (frame.endsWith("_pendulum")) return frame.replace("_pendulum", "");
  if (frame.startsWith("pendulum_")) return frame.replace("pendulum_", "");
  return frame;
}

export function isFrameSupported(frameType: string): boolean {
  return SUPPORTED_FRAMES.has(baseFrame(frameType));
}

function isPendulum(card: NormalizedCard): boolean {
  return card.frameType.toLowerCase().includes("pendulum");
}

function isSpellOrTrap(card: NormalizedCard): boolean {
  const frame = baseFrame(card.frameType);
  return frame === "spell" || frame === "trap";
}

function hasLightName(frame: string): boolean {
  return frame === "spell" || frame === "trap" || frame === "xyz" || frame === "link";
}

function showsStats(card: NormalizedCard): boolean {
  if (isSpellOrTrap(card)) return false;
  if (baseFrame(card.frameType) === "token") {
    return card.atk !== null && card.atk !== undefined && card.def !== null && card.def !== undefined;
  }
  return true;
}

/* ------------------------------------------------------------------------ */
/* Asset loading (cached per scale)                                          */
/* ------------------------------------------------------------------------ */

const assetCache = new Map<string, Promise<Buffer | null>>();

function assetFile(relativePath: string): string {
  return path.join(IMAGE_ROOT, relativePath);
}

/** First existing asset among the candidates (legacy templates first). */
function pickAsset(...candidates: string[]): string | null {
  return candidates.find((candidate) => existsSync(assetFile(candidate))) ?? null;
}

type Tone = readonly [number, number, number];

type AssetOptions = {
  size?: { width: number; height: number };
  /** Per-channel gain (color calibration against the Emula Animes cards). */
  tone?: Tone;
  /** Turns the layer gray (used for the art frame bevel). */
  gray?: number;
};

/**
 * Loads an asset resized for the output scale. Size defaults to the file's own
 * size at scale 1. Results are kept in memory: the same frame is reused by
 * every card of that type.
 */
function loadAsset(relativePath: string | null, scale: RenderScale, options: AssetOptions = {}): Promise<Buffer | null> {
  if (!relativePath) return Promise.resolve(null);
  const { size, tone, gray } = options;
  const key = `${relativePath}|${scale}|${size?.width ?? ""}x${size?.height ?? ""}|${tone?.join(",") ?? ""}|${gray ?? ""}`;
  const cached = assetCache.get(key);
  if (cached) return cached;

  const promise = (async () => {
    const file = assetFile(relativePath);
    if (!existsSync(file)) return null;
    const metadata = await sharp(file).metadata();
    const width = Math.round((size?.width ?? metadata.width ?? 0) * scale);
    const height = Math.round((size?.height ?? metadata.height ?? 0) * scale);
    if (!width || !height) return null;

    let pipeline = sharp(file).ensureAlpha();
    if (tone) pipeline = sharp(await pipeline.linear([tone[0], tone[1], tone[2], 1], [0, 0, 0, 0]).png().toBuffer());
    if (gray !== undefined) pipeline = sharp(await pipeline.modulate({ saturation: 0, brightness: gray }).png().toBuffer());
    if (width !== metadata.width || height !== metadata.height) {
      pipeline = pipeline.resize(width, height, { fit: "fill", kernel: sharp.kernel.lanczos3 });
    }
    return pipeline.png().toBuffer();
  })().catch(() => null);

  assetCache.set(key, promise);
  return promise;
}

/**
 * Color calibration measured against the Emula Animes PT cards (same template
 * grid): gains applied to the frame, the text box and the name box so the
 * generated cards sit next to the HD PT cards without looking different.
 */
const FRAME_TONES: Record<string, { frame: Tone; text: Tone; name: Tone }> = {
  normal: { frame: [0.994, 0.994, 0.902], text: [1.065, 1.054, 0.938], name: [0.942, 0.956, 0.898] },
  effect: { frame: [1.084, 0.993, 0.803], text: [1.05, 1.036, 0.995], name: [1.068, 1.022, 0.86] },
  spell: { frame: [0.3, 1.152, 1.143], text: [0.96, 0.978, 0.985], name: [0.981, 1.227, 1.225] },
  trap: { frame: [0.916, 1.235, 0.969], text: [0.911, 0.812, 0.81], name: [0.905, 1.333, 0.943] },
  fusion: { frame: [1.074, 1.005, 1.033], text: [1.053, 0.898, 1.097], name: [1.005, 0.977, 0.963] },
  ritual: { frame: [0.796, 1.016, 1.051], text: [0.706, 0.791, 0.903], name: [0.846, 0.996, 1.051] },
};

const CARD_BORDER_TONE: Tone = [1.3, 1.28, 1.08];

function px(value: number, scale: RenderScale): number {
  return Math.round(value * scale);
}

/* ------------------------------------------------------------------------ */
/* Text content                                                              */
/* ------------------------------------------------------------------------ */

function typeLineText(card: NormalizedCard): string {
  const parts = card.typeline.filter((part) => !/^normal$/i.test(part.trim()));
  return `[${parts.join(" / ").toLocaleUpperCase("pt-BR")}]`;
}

function spellTrapLabel(card: NormalizedCard, language: "pt" | "en"): string {
  const isTrap = baseFrame(card.frameType) === "trap";
  if (language === "en") return isTrap ? "Trap Card" : "Spell Card";
  // Konami's Portuguese prints read "[CARD DE MAGIA]" / "[CARD DE ARMADILHA]".
  return isTrap ? "Card de Armadilha" : "Card de Magia";
}

function statValue(value?: number | null): string {
  if (value === null || value === undefined || value < 0) return "?";
  return String(value);
}

function cleanDescription(text: string): string {
  return text
    .replaceAll("\r\n", "\n")
    .replaceAll("\r", "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

/* ------------------------------------------------------------------------ */
/* Text overlay (vector)                                                     */
/* ------------------------------------------------------------------------ */

function buildNameSvg(card: NormalizedCard, frame: string): string {
  const hasAttribute = Boolean(attributeAsset(card));
  const right = hasAttribute ? LAYOUT.name.maxRight : LAYOUT.name.maxRightNoAttribute;
  const fitted = fitLine({
    font: "name",
    text: card.name,
    maxWidth: right - LAYOUT.name.x,
    fontSize: LAYOUT.name.fontSize,
    minFontSize: LAYOUT.name.minFontSize,
    minScaleX: 0.52,
  });
  const light = hasLightName(frame);

  return drawText({
    font: "name",
    text: card.name,
    x: LAYOUT.name.x,
    y: LAYOUT.name.baseline,
    fontSize: fitted.fontSize,
    scaleX: fitted.scaleX,
    fill: light ? TEXT_LIGHT : TEXT_DARK,
    stroke: { color: light ? TEXT_LIGHT : TEXT_DARK, width: 0.35 },
  });
}

function buildSpellTrapLineSvg(card: NormalizedCard, language: "pt" | "en"): { svg: string; iconLeft?: number } {
  const { rightX, baseline, fontSize, iconSize } = LAYOUT.spellTrapLine;
  const label = spellTrapLabel(card, language);
  const hasIcon = Boolean(card.subfamilyIconPath);
  const closeWidth = measureText("type", "]", fontSize);

  if (!hasIcon) {
    const fitted = fitLine({ font: "type", text: `[${label}]`, maxWidth: 560, fontSize, minScaleX: 0.7 });
    return {
      svg: drawText({ font: "type", text: `[${label}]`, x: rightX, y: baseline, fontSize: fitted.fontSize, scaleX: fitted.scaleX, fill: TEXT_DARK, anchor: "end" }),
    };
  }

  // "[Carta Mágica (icon)]" — the icon sits inside the brackets.
  const closeX = rightX - closeWidth;
  const iconLeft = closeX - iconSize - 3;
  const textRight = iconLeft - 5;
  const fitted = fitLine({ font: "type", text: `[${label}`, maxWidth: 520, fontSize, minScaleX: 0.7 });
  return {
    svg: [
      drawText({ font: "type", text: `[${label}`, x: textRight, y: baseline, fontSize: fitted.fontSize, scaleX: fitted.scaleX, fill: TEXT_DARK, anchor: "end" }),
      drawText({ font: "type", text: "]", x: closeX, y: baseline, fontSize, fill: TEXT_DARK }),
    ].join(""),
    iconLeft,
  };
}

function buildMonsterTextSvg(card: NormalizedCard, pendulum: boolean): string {
  const parts: string[] = [];
  const stats = showsStats(card);
  const isNormal = baseFrame(card.frameType) === "normal";
  const isToken = baseFrame(card.frameType) === "token";

  if (!isToken || card.typeline.length) {
    const text = typeLineText(card);
    if (text !== "[]") {
      const { x, baseline, fontSize, maxWidth, letterSpacingEm } = LAYOUT.typeLine;
      const fitted = fitLine({ font: "type", text, maxWidth, fontSize, minScaleX: 0.65, letterSpacingEm });
      parts.push(drawText({ font: "type", text, x, y: baseline, fontSize: fitted.fontSize, scaleX: fitted.scaleX, fill: TEXT_DARK, letterSpacingEm }));
    }
  }

  const box = stats ? LAYOUT.monsterText : LAYOUT.monsterTextNoStats;
  const description = cleanDescription(card.desc);
  if (description) {
    parts.push(drawTextBlock({
      font: isNormal ? "flavor" : "effect",
      text: description,
      x: box.x,
      y: box.top,
      width: box.width,
      height: box.bottom - box.top,
      maxFontSize: isNormal ? 26.5 : 27,
      minFontSize: 11,
      lineHeightRatio: isNormal ? 1.06 : 1.02,
      fill: TEXT_DARK,
      minScaleX: 0.85,
    }));
  }

  if (stats) {
    const line = LAYOUT.statLine;
    parts.push(`<rect x="${line.left}" y="${(line.y - line.width / 2).toFixed(2)}" width="${(line.right - line.left).toFixed(2)}" height="${line.width}" fill="${TEXT_DARK}"/>`);
    parts.push(buildStatsSvg(card));
  }

  return parts.join("");
}

function buildStatsSvg(card: NormalizedCard): string {
  const { baseline, fontSize, valueRight, columnGap } = LAYOUT.stats;
  const isLink = baseFrame(card.frameType) === "link";
  // Columns sized for 4 digits so ATK/DEF line up between cards ("DEF/  600").
  const columnWidth = measureText("type", "0000", fontSize);
  const secondLabel = isLink ? "LINK–" : "DEF/";
  const secondValue = isLink ? statValue(card.linkval) : statValue(card.def);
  const secondLabelWidth = measureText("type", secondLabel.replace("–", "-"), fontSize);
  const secondLabelX = valueRight - columnWidth - secondLabelWidth;
  const atkValueRight = secondLabelX - columnGap;
  const atkLabelWidth = measureText("type", "ATK/", fontSize);
  const atkLabelX = atkValueRight - columnWidth - atkLabelWidth;

  if (isLink) {
    // "ATK/2300  LINK-3": the link rating sits right after its label.
    const linkText = `LINK-${secondValue}`;
    const linkX = valueRight - measureText("type", linkText, fontSize);
    const atkRight = linkX - columnGap;
    return [
      drawText({ font: "type", text: "ATK/", x: atkRight - columnWidth - atkLabelWidth, y: baseline, fontSize, fill: TEXT_DARK }),
      drawText({ font: "type", text: statValue(card.atk), x: atkRight, y: baseline, fontSize, fill: TEXT_DARK, anchor: "end" }),
      drawText({ font: "type", text: linkText, x: valueRight, y: baseline, fontSize, fill: TEXT_DARK, anchor: "end" }),
    ].join("");
  }

  return [
    drawText({ font: "type", text: "ATK/", x: atkLabelX, y: baseline, fontSize, fill: TEXT_DARK }),
    drawText({ font: "type", text: statValue(card.atk), x: atkValueRight, y: baseline, fontSize, fill: TEXT_DARK, anchor: "end" }),
    drawText({ font: "type", text: secondLabel.replace("–", "-"), x: secondLabelX, y: baseline, fontSize, fill: TEXT_DARK }),
    drawText({ font: "type", text: secondValue, x: valueRight, y: baseline, fontSize, fill: TEXT_DARK, anchor: "end" }),
  ].join("");
}

function buildPendulumSvg(card: NormalizedCard): string {
  const parts: string[] = [];
  const { effectText, scaleText } = LAYOUT.pendulum;
  const scaleValue = statValue(card.pendulumScale ?? 0);

  parts.push(drawText({ font: "number", text: scaleValue, x: scaleText.blueX, y: scaleText.baseline, fontSize: scaleText.fontSize, fill: TEXT_DARK, anchor: "middle" }));
  parts.push(drawText({ font: "number", text: scaleValue, x: scaleText.redX, y: scaleText.baseline, fontSize: scaleText.fontSize, fill: TEXT_DARK, anchor: "middle" }));

  const description = cleanDescription(card.pendulumDescription ?? "");
  if (description) {
    parts.push(drawTextBlock({
      font: "effect",
      text: description,
      x: effectText.x,
      y: effectText.top,
      width: effectText.width,
      height: effectText.bottom - effectText.top,
      maxFontSize: 26,
      minFontSize: 10,
      lineHeightRatio: 1.02,
      fill: TEXT_DARK,
      minScaleX: 0.85,
    }));
  }

  return parts.join("");
}

function buildTextOverlay(card: NormalizedCard, scale: RenderScale, language: "pt" | "en"): { svg: Buffer; spellIconLeft?: number } {
  const frame = baseFrame(card.frameType);
  const pendulum = isPendulum(card);
  const parts: string[] = [buildNameSvg(card, frame)];
  let spellIconLeft: number | undefined;

  if (isSpellOrTrap(card)) {
    const line = buildSpellTrapLineSvg(card, language);
    parts.push(line.svg);
    spellIconLeft = line.iconLeft;
    const description = cleanDescription(card.desc);
    if (description) {
      const box = LAYOUT.spellText;
      parts.push(drawTextBlock({
        font: "effect",
        text: description,
        x: box.x,
        y: box.top,
        width: box.width,
        height: box.bottom - box.top,
        maxFontSize: 27.5,
        minFontSize: 11,
        lineHeightRatio: 1.02,
        fill: TEXT_DARK,
        minScaleX: 0.85,
      }));
    }
  } else {
    parts.push(buildMonsterTextSvg(card, pendulum));
    if (pendulum) parts.push(buildPendulumSvg(card));
  }

  const width = px(CARD_WIDTH, scale);
  const height = px(CARD_HEIGHT, scale);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}" shape-rendering="geometricPrecision"><g>${parts.join("")}</g></svg>`;
  return { svg: Buffer.from(svg), spellIconLeft };
}

/* ------------------------------------------------------------------------ */
/* Raster layers                                                             */
/* ------------------------------------------------------------------------ */

const LINK_ARROWS: Record<string, { left: number; top: number; width: number; height: number }> = {
  "1": { left: 55, top: 175, width: 100, height: 100 },
  "2": { left: 323, top: 165, width: 170, height: 80 },
  "3": { left: 655, top: 175, width: 100, height: 100 },
  "4": { left: 45, top: 442, width: 70, height: 170 },
  "6": { left: 700, top: 442, width: 70, height: 170 },
  "7": { left: 55, top: 775, width: 100, height: 100 },
  "8": { left: 323, top: 810, width: 170, height: 80 },
  "9": { left: 655, top: 775, width: 100, height: 100 },
};

const LINK_MARKER_INDEX: Record<string, string> = {
  "top-left": "1",
  top: "2",
  "top-right": "3",
  left: "4",
  right: "6",
  "bottom-left": "7",
  bottom: "8",
  "bottom-right": "9",
};

async function prepareArtwork(source: Buffer, box: { width: number; height: number }, scale: RenderScale, pendulum: boolean): Promise<Buffer> {
  const width = px(box.width, scale);
  const height = px(box.height, scale);
  const pipeline = sharp(source)
    .rotate()
    .resize(width, height, {
      fit: "cover",
      position: pendulum ? "north" : "centre",
      kernel: sharp.kernel.lanczos3,
    });

  const metadata = await sharp(source).metadata();
  const upscale = width / Math.max(1, metadata.width ?? width);
  if (upscale > 1.15) {
    // Enlarged art gets a gentle unsharp mask to recover edge contrast.
    pipeline.sharpen({ sigma: Math.min(1.1, 0.45 + upscale * 0.2), m1: 0.5, m2: 1.4 });
  }

  return pipeline.png().toBuffer();
}

async function clearRect(buffer: Buffer, rect: { x: number; y: number; width: number; height: number }, scale: RenderScale): Promise<Buffer> {
  const metadata = await sharp(buffer).metadata();
  const mask = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${metadata.width}" height="${metadata.height}"><rect x="${px(rect.x, scale)}" y="${px(rect.y, scale)}" width="${px(rect.width, scale)}" height="${px(rect.height, scale)}" fill="#fff"/></svg>`,
  );
  return sharp(buffer).composite([{ input: mask, blend: "dest-out" }]).png().toBuffer();
}

async function buildPendulumBorder(scale: RenderScale): Promise<Buffer | null> {
  const artless = await loadAsset("frame-pendulum/border-pendulum-medium-base-artless.png", scale);
  const withArt = await loadAsset("frame-pendulum/border-pendulum-medium-base.png", scale);
  if (!artless || !withArt) return null;

  const { border, borderClearHeight } = LAYOUT.pendulum;
  const canvas = sharp({
    create: { width: px(CARD_WIDTH, scale), height: px(CARD_HEIGHT, scale), channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: artless, left: px(border.x, scale), top: px(border.y, scale) }])
    .png();
  const cleared = await clearRect(await canvas.toBuffer(), { x: 0, y: 0, width: CARD_WIDTH, height: borderClearHeight }, scale);
  return sharp(cleared)
    .composite([{ input: withArt, left: px(border.x, scale), top: px(border.y, scale) }])
    .png()
    .toBuffer();
}

function frameAsset(frame: string): string | null {
  return pickAsset(`legacy-frame/frame-${frame}.png`, `frame/frame-${frame}.png`);
}

function nameBackgroundAsset(frame: string): string | null {
  return pickAsset(`legacy-background/background-name-${frame}.png`, `background/background-name-${frame}.png`);
}

function textBackgroundAsset(frame: string): string | null {
  return pickAsset(`legacy-background/background-text-${frame}.png`, `background/background-text-${frame}.png`);
}

/** Attribute icons follow the Emula Animes PT cards: the classic TCG icons. */
export function attributeAsset(card: NormalizedCard): string | null {
  const frame = baseFrame(card.frameType);
  const attribute = frame === "spell" ? "spell" : frame === "trap" ? "trap" : card.attribute?.toLowerCase();
  if (!attribute) return null;
  return pickAsset(`attribute/attr-tcg-${attribute}.png`, `attribute/attr-pt-${attribute}.png`);
}

/** Word on the attribute icon (PT or EN, as the card text), as vector text in the box the English word used. */
function attributeLabelSvg(attribute: string, language: "pt" | "en"): string {
  const label = (language === "en" ? ATTRIBUTE_LABEL_EN : ATTRIBUTE_LABEL_PT)[attribute];
  const box = ATTRIBUTE_LABEL_BOX[attribute];
  if (!label || !box) throw new Error(`Atributo sem rótulo: ${attribute}`);
  const unit = HQ.attribute.size / 128;
  const capHeightEm = (getCardFont("type").charToGlyph("T").getBoundingBox().y2 ?? 0) / getCardFont("type").unitsPerEm;
  let fontSize = ((box.bottom + 1 - box.top) * unit) / capHeightEm;
  const maxWidth = ATTRIBUTE_LABEL_MAX_WIDTH * HQ.attribute.size;
  const natural = measureText("type", label, fontSize);
  let scaleX = Math.min(ATTRIBUTE_LABEL_SCALE_X, maxWidth / natural);
  if (scaleX < 0.62) {
    // Long words (ARMADILHA) get smaller instead of squashed, as on the printed icons.
    fontSize *= scaleX / 0.62;
    scaleX = 0.62;
  }
  return drawText({
    font: "type",
    text: label,
    x: HQ.attribute.x + HQ.attribute.size / 2,
    y: HQ.attribute.y + (box.bottom + 1) * unit,
    fontSize,
    scaleX,
    fill: TEXT_LIGHT,
    anchor: "middle",
  });
}

/** HD frame render: kooriookami layers, our art and our vector text. Null when the card needs the classic frames. */
async function renderHqCardPng(card: NormalizedCard, artworkSource: Buffer, scale: number, language: "pt" | "en"): Promise<Buffer | null> {
  const frame = baseFrame(card.frameType);
  if (isPendulum(card) || !hasHqLayer(`card-${frame}`)) return null;
  const subfamily = card.subfamilyIconPath?.match(/subfamily-([a-z-]+)\.png$/)?.[1];
  const spellIcon = subfamily && isSpellOrTrap(card) ? SPELL_ICON_FILE[subfamily] : undefined;
  if (subfamily && isSpellOrTrap(card) && !spellIcon) return null;

  const width = px(CARD_WIDTH, scale);
  const height = px(CARD_HEIGHT, scale);
  const composites: sharp.OverlayOptions[] = [];
  const add = (input: Buffer, left = 0, top = 0) => composites.push({ input, left: px(left, scale), top: px(top, scale) });

  add(await hqLayer(`card-${frame}`, CARD_WIDTH, CARD_HEIGHT, scale));
  add(await prepareArtwork(artworkSource, HQ.art, scale, false), HQ.art.x, HQ.art.y);
  add(await hqLayer("card-mask", HQ.mask.size, HQ.mask.size, scale), HQ.mask.x, HQ.mask.y);

  if (frame === "link") {
    const active = new Set((card.linkmarkers ?? []).map((marker) => marker.toLowerCase()));
    for (const [marker, arrow] of Object.entries(HQ_ARROWS)) {
      const layer = await hqLayerNatural(`${arrow.file}-${active.has(marker) ? "on" : "off"}`, scale);
      add(layer.buffer, arrow.at[0] / (1394 / 813), arrow.at[1] / (1394 / 813));
    }
  }

  const attribute = frame === "spell" ? "spell" : frame === "trap" ? "trap" : card.attribute?.toLowerCase();
  if (attribute) add(await hqLayer(`attribute-${attribute}-pt`, HQ.attribute.size, HQ.attribute.size, scale), HQ.attribute.x, HQ.attribute.y);

  if (card.level && card.level > 0 && !isSpellOrTrap(card) && frame !== "link") {
    const { y, size, step, levelRight, rankLeft } = HQ.star;
    const star = await hqLayer(frame === "xyz" ? "rank" : "level", size, size, scale);
    for (let index = 0; index < Math.min(card.level, 12); index += 1) {
      add(star, frame === "xyz" ? rankLeft + index * step : levelRight - size - index * step, y);
    }
  }

  const overlay = buildTextOverlay(card, scale, language);
  if (spellIcon && overlay.spellIconLeft !== undefined) {
    const { iconSize, iconY } = LAYOUT.spellTrapLine;
    add(await hqLayer(spellIcon, iconSize, iconSize, scale), overlay.spellIconLeft, iconY);
  }
  composites.push({ input: overlay.svg, left: 0, top: 0 });

  if (attribute) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}" shape-rendering="geometricPrecision">${attributeLabelSvg(attribute, language)}</svg>`;
    composites.push({ input: Buffer.from(svg), left: 0, top: 0 });
  }

  // Low PNG compression: the API re-encodes it right away (JPEG or WebP).
  return sharp({ create: { width, height, channels: 4, background: BASE_FILL } })
    .composite(composites)
    .png({ compressionLevel: 1 })
    .toBuffer();
}

/** Renders a card to a PNG buffer. */
export async function renderCardPng(card: NormalizedCard, artworkSource: Buffer, options: RenderCardOptions = {}): Promise<Buffer> {
  if (!card.isSupported) throw new Error(card.unsupportedReason ?? "Tipo de carta não suportado.");
  if (!artworkSource.length) throw new Error("Imagem da carta não encontrada.");
  const hd = await renderHqCardPng(card, artworkSource, options.scale ?? 1, options.language ?? "pt");
  if (hd) return hd;

  const scale = options.scale ?? 1;
  const language = options.language ?? "pt";
  const frame = baseFrame(card.frameType);
  const pendulum = isPendulum(card);
  const tones = FRAME_TONES[frame];
  const width = px(CARD_WIDTH, scale);
  const height = px(CARD_HEIGHT, scale);
  const fullSize = { width: CARD_WIDTH, height: CARD_HEIGHT };
  const composites: sharp.OverlayOptions[] = [];
  const add = (input: Buffer | null, left = 0, top = 0) => {
    if (input) composites.push({ input, left: px(left, scale), top: px(top, scale) });
  };

  const artBox = pendulum ? LAYOUT.pendulum.artwork : LAYOUT.artwork;
  const artwork = await prepareArtwork(artworkSource, artBox, scale, pendulum);
  add(artwork, artBox.x, artBox.y);

  const frameBuffer = await loadAsset(frameAsset(frame), scale, { size: fullSize, tone: tones?.frame });
  add(pendulum && frameBuffer ? await clearRect(frameBuffer, LAYOUT.pendulum.clearArea, scale) : frameBuffer);

  if (pendulum) {
    const bottomFrame = pickAsset(`legacy-frame-pendulum/frame-pendulum-spell.png`, `frame-pendulum/frame-pendulum-spell.png`);
    add(await loadAsset(bottomFrame, scale, { size: fullSize, tone: FRAME_TONES.spell.frame }));
  }

  add(await loadAsset("frame/card-border-normal.png", scale, { size: fullSize, tone: CARD_BORDER_TONE }));

  if (pendulum) {
    // The pendulum frame covers part of the art window: draw the art again on top.
    add(artwork, artBox.x, artBox.y);
  }

  add(await loadAsset(nameBackgroundAsset(frame), scale, { tone: tones?.name }));

  if (pendulum) {
    // On real Pendulum cards the lower half follows the Spell card: both text boxes
    // (Pendulum effect and monster effect) use the Spell background, whatever the monster type.
    const spellText = FRAME_TONES.spell.text;
    add(await loadAsset(textBackgroundAsset("spell"), scale, { tone: spellText }), LAYOUT.effectBackground.x, LAYOUT.effectBackground.y);
    const { effectBackground } = LAYOUT.pendulum;
    add(
      await loadAsset(pickAsset("legacy-background/background-pendulum-spell.png", "background/background-pendulum-spell.png"), scale, { size: effectBackground, tone: spellText }),
      effectBackground.x,
      effectBackground.y,
    );
    add(await loadAsset("frame-pendulum/pendulum-scale-medium.png", scale), LAYOUT.pendulum.scaleIcon.x, LAYOUT.pendulum.scaleIcon.y);
    add(await buildPendulumBorder(scale));
  } else {
    add(await loadAsset(textBackgroundAsset(frame), scale, { tone: tones?.text }), LAYOUT.effectBackground.x, LAYOUT.effectBackground.y);
    add(await loadAsset("frame/effect-border-base.png", scale), LAYOUT.effectBorder.x, LAYOUT.effectBorder.y);
    add(await loadAsset("frame/effect-border-normal.png", scale), LAYOUT.effectBorder.x, LAYOUT.effectBorder.y);
    const artBorder = frame === "xyz" ? "frame/art-border-xyz.png" : frame === "link" ? "frame/art-border-special.png" : "frame/art-border-base.png";
    add(await loadAsset(artBorder, scale), LAYOUT.artBorder.x, LAYOUT.artBorder.y);
    add(await loadAsset("frame/art-border-normal.png", scale, { gray: 1.12 }), LAYOUT.artBorder.x, LAYOUT.artBorder.y);
  }

  if (frame === "link") {
    const active = new Set((card.linkmarkers ?? []).map((marker) => LINK_MARKER_INDEX[marker.toLowerCase()]).filter(Boolean));
    for (const [index, box] of Object.entries(LINK_ARROWS)) {
      const size = { width: box.width, height: box.height };
      add(await loadAsset(`link/link-inactive-${index}-base.png`, scale, { size }), box.left, box.top);
      add(await loadAsset(`link/link-inactive-${index}-core.png`, scale, { size }), box.left, box.top);
      if (active.has(index)) {
        add(await loadAsset(`link/link-active-${index}-base.png`, scale, { size }), box.left, box.top);
        add(await loadAsset(`link/link-active-${index}-core.png`, scale, { size }), box.left, box.top);
      }
    }
  }

  add(await loadAsset(frame === "xyz" ? "frame/name-border-xyz.png" : "frame/name-border-normal.png", scale));
  add(await loadAsset(frame === "xyz" ? "frame/frame-border-xyz.png" : "frame/frame-border-normal.png", scale, { size: fullSize }));
  if (pendulum && frame !== "xyz") add(await loadAsset("frame/frame-border-pendulum.png", scale, { size: fullSize }));

  const attribute = attributeAsset(card);
  const hdAttribute = card.attribute?.toLowerCase();
  if (pendulum && hdAttribute && ATTRIBUTE_LABEL_BOX[hdAttribute]) {
    // Pendulum frames have no HD template, but the attribute icon and its PT/EN word are the same as on the other cards.
    add(await hqLayer(`attribute-${hdAttribute}-pt`, HQ.attribute.size, HQ.attribute.size, scale), HQ.attribute.x, HQ.attribute.y);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${px(CARD_WIDTH, scale)}" height="${px(CARD_HEIGHT, scale)}" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}" shape-rendering="geometricPrecision">${attributeLabelSvg(hdAttribute, language)}</svg>`;
    add(Buffer.from(svg));
  } else if (attribute) {
    const { x, y, size } = LAYOUT.attribute;
    add(await loadAsset(attribute, scale, { size: { width: size, height: size } }), x, y);
  }

  if (card.level && card.level > 0 && !isSpellOrTrap(card) && frame !== "link") {
    const count = Math.min(card.level, 13);
    const { rightX, startX, y, size, gap } = LAYOUT.stars;
    const star = await loadAsset(frame === "xyz" ? "subfamily/subfamily-rank.png" : "subfamily/subfamily-level.png", scale, { size: { width: size, height: size } });
    for (let index = 0; index < count; index += 1) {
      const left = frame === "xyz" ? startX + index * (size + gap) : rightX - size - index * (size + gap);
      add(star, left, y);
    }
  }

  const overlay = buildTextOverlay(card, scale, language);

  if (card.subfamilyIconPath && isSpellOrTrap(card) && overlay.spellIconLeft !== undefined) {
    const iconFile = card.subfamilyIconPath.replace(/^.*\/image\//, "");
    const { iconSize, iconY } = LAYOUT.spellTrapLine;
    add(await loadAsset(iconFile, scale, { size: { width: iconSize, height: iconSize } }), overlay.spellIconLeft, iconY);
  }

  composites.push({ input: overlay.svg, left: 0, top: 0 });

  return sharp({ create: { width, height, channels: 4, background: BASE_FILL } })
    .composite(composites)
    .png({ compressionLevel: 6, adaptiveFiltering: true })
    .toBuffer();
}

/** Text-only fit check used by tests and debugging. */
export function debugFitDescription(card: NormalizedCard): ReturnType<typeof fitTextBlock> {
  const box = isSpellOrTrap(card) ? LAYOUT.spellText : LAYOUT.monsterText;
  return fitTextBlock({
    font: isSpellOrTrap(card) || baseFrame(card.frameType) !== "normal" ? "effect" : "flavor",
    text: cleanDescription(card.desc),
    x: box.x,
    y: box.top,
    width: box.width,
    height: box.bottom - box.top,
    maxFontSize: 27,
    minFontSize: 11,
    lineHeightRatio: 1.02,
    fill: TEXT_DARK,
  });
}
