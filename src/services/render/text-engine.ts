import { readFileSync } from "node:fs";
import path from "node:path";
import opentype from "opentype.js";

/**
 * Text engine for the card renderer.
 *
 * Every piece of text is turned into SVG paths straight from the font files
 * (opentype.js). Nothing depends on fonts installed on the server, so the card
 * looks the same locally and on Vercel, and text stays sharp at any scale.
 */

const FONT_ROOT = path.join(process.cwd(), "public", "assets", "ygocarder", "asset", "font");

export const CARD_FONT_FILES = {
  /** Card name: Yu-Gi-Oh! Matrix Small Caps. */
  name: "MatrixRegularSmallCaps.ttf",
  /** Effect text: Matrix Book. */
  effect: "Matrix Book.ttf",
  /** Flavor text of Normal Monsters: ITC Stone Serif Italic. */
  flavor: "StoneSerif-Italic.otf",
  /** Type line, Spell/Trap line and ATK/DEF: ITC Stone Serif Bold Small Caps. */
  type: "StoneSerifBoldSmallCaps.ttf",
  /** Pendulum scales and Link rating numbers. */
  number: "MatrixBoldSmallCaps.ttf",
} as const;

export type CardFontKey = keyof typeof CARD_FONT_FILES;

const fontCache = new Map<CardFontKey, opentype.Font>();

export function getCardFont(key: CardFontKey): opentype.Font {
  const cached = fontCache.get(key);
  if (cached) return cached;

  const buffer = readFileSync(path.join(FONT_ROOT, CARD_FONT_FILES[key]));
  const font = opentype.parse(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));
  fontCache.set(key, font);
  return font;
}

/** Characters some card fonts lack, replaced by a close equivalent. */
const CHARACTER_FALLBACKS: Record<string, string> = {
  "‘": "'",
  "’": "'",
  "“": "\"",
  "”": "\"",
  "–": "-",
  "—": "-",
  "−": "-",
  " ": " ",
  "…": "...",
  "★": "*",
  "☆": "*",
  "∞": "8",
};

export const BULLET = "●";

function hasGlyph(font: opentype.Font, character: string): boolean {
  return font.charToGlyphIndex(character) > 0;
}

/** Replaces characters the font cannot draw, keeping the bullet (drawn by hand). */
export function sanitizeForFont(font: opentype.Font, text: string): string {
  let output = "";
  for (const character of text) {
    if (character === BULLET || character === "\n" || character === " " || hasGlyph(font, character)) {
      output += character;
      continue;
    }

    const fallback = CHARACTER_FALLBACKS[character];
    if (fallback && [...fallback].every((item) => hasGlyph(font, item))) {
      output += fallback;
      continue;
    }

    const decomposed = character.normalize("NFD").replace(/[̀-ͯ]/g, "");
    output += decomposed && hasGlyph(font, decomposed) ? decomposed : character;
  }

  return output;
}

type ShapedGlyph = { glyph: opentype.Glyph; x: number };

type ShapedRun = {
  glyphs: ShapedGlyph[];
  /** Advance width at font size 1. */
  unitWidth: number;
};

const shapeCache = new Map<string, ShapedRun>();

/** Lays out a run of text at font size 1 (positions scale linearly with the size). */
export function shapeText(fontKey: CardFontKey, text: string, letterSpacingEm = 0): ShapedRun {
  const cacheKey = `${fontKey}\u0000${letterSpacingEm}\u0000${text}`;
  const cached = shapeCache.get(cacheKey);
  if (cached) return cached;

  const font = getCardFont(fontKey);
  const glyphs = font.stringToGlyphs(text);
  const unit = 1 / font.unitsPerEm;
  const shaped: ShapedGlyph[] = [];
  let x = 0;

  glyphs.forEach((glyph, index) => {
    shaped.push({ glyph, x });
    x += (glyph.advanceWidth ?? 0) * unit;
    const next = glyphs[index + 1];
    if (next) {
      x += font.getKerningValue(glyph, next) * unit + letterSpacingEm;
    }
  });

  const run = { glyphs: shaped, unitWidth: x };
  if (shapeCache.size > 20000) shapeCache.clear();
  shapeCache.set(cacheKey, run);
  return run;
}

export function measureText(fontKey: CardFontKey, text: string, fontSize: number, letterSpacingEm = 0): number {
  return shapeText(fontKey, text, letterSpacingEm).unitWidth * fontSize;
}

function round(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, "");
}

/** SVG path data for a run starting at (0, 0) baseline. */
export function textPathData(fontKey: CardFontKey, text: string, fontSize: number, letterSpacingEm = 0, offsetX = 0): string {
  const run = shapeText(fontKey, text, letterSpacingEm);
  return run.glyphs
    .map(({ glyph, x }) => glyph.getPath(offsetX + x * fontSize, 0, fontSize).toPathData(2))
    .filter(Boolean)
    .join("");
}

export type TextAnchor = "start" | "end" | "middle";

export type DrawTextOptions = {
  font: CardFontKey;
  text: string;
  x: number;
  y: number;
  fontSize: number;
  fill: string;
  anchor?: TextAnchor;
  /** Horizontal compression (1 = natural width). */
  scaleX?: number;
  letterSpacingEm?: number;
  stroke?: { color: string; width: number };
};

/** One line of text as an SVG <path>. */
export function drawText(options: DrawTextOptions): string {
  const { font, x, y, fontSize, fill } = options;
  const scaleX = options.scaleX ?? 1;
  const letterSpacing = options.letterSpacingEm ?? 0;
  const text = sanitizeForFont(getCardFont(font), options.text);
  const width = measureText(font, text, fontSize, letterSpacing) * scaleX;
  const startX = options.anchor === "end" ? x - width : options.anchor === "middle" ? x - width / 2 : x;
  const data = textPathData(font, text, fontSize, letterSpacing);
  if (!data) return "";

  const stroke = options.stroke
    ? ` stroke="${options.stroke.color}" stroke-width="${round(options.stroke.width / scaleX)}" stroke-linejoin="round" paint-order="stroke fill"`
    : "";
  return `<path transform="translate(${round(startX)} ${round(y)}) scale(${round(scaleX)} 1)" d="${data}" fill="${fill}"${stroke}/>`;
}

/** Widest compression allowed before the font size itself is reduced. */
export type FitLineOptions = {
  font: CardFontKey;
  text: string;
  maxWidth: number;
  fontSize: number;
  minFontSize?: number;
  minScaleX?: number;
  letterSpacingEm?: number;
};

export type FittedLine = { fontSize: number; scaleX: number; width: number };

/** Fits one line: first squeezes it horizontally, then reduces the size if needed. */
export function fitLine(options: FitLineOptions): FittedLine {
  const minScaleX = options.minScaleX ?? 0.6;
  const minFontSize = options.minFontSize ?? options.fontSize * 0.6;
  const text = sanitizeForFont(getCardFont(options.font), options.text);
  let fontSize = options.fontSize;

  while (fontSize >= minFontSize) {
    const width = measureText(options.font, text, fontSize, options.letterSpacingEm);
    if (width <= options.maxWidth) return { fontSize, scaleX: 1, width };
    const scaleX = options.maxWidth / width;
    if (scaleX >= minScaleX) return { fontSize, scaleX, width: options.maxWidth };
    fontSize -= 0.5;
  }

  const width = measureText(options.font, text, minFontSize, options.letterSpacingEm);
  return { fontSize: minFontSize, scaleX: Math.min(1, options.maxWidth / width), width: Math.min(width, options.maxWidth) };
}

/* ------------------------------------------------------------------------ */
/* Paragraph layout (effect text)                                            */
/* ------------------------------------------------------------------------ */

type Token = { kind: "word"; text: string; unitWidth: number } | { kind: "bullet" };

type LaidOutLine = { tokens: Token[]; justify: boolean; unitWidth: number };

export type TextBlockOptions = {
  font: CardFontKey;
  text: string;
  x: number;
  /** Top of the text area. */
  y: number;
  width: number;
  height: number;
  maxFontSize: number;
  minFontSize: number;
  /** Baseline-to-baseline distance as a ratio of the font size. */
  lineHeightRatio: number;
  fill: string;
  /** Compression tried at each size before going down a size. */
  minScaleX?: number;
  justify?: boolean;
  align?: "left" | "center";
};

export type FittedTextBlock = {
  fontSize: number;
  scaleX: number;
  lineHeight: number;
  lines: LaidOutLine[];
  overflow: boolean;
};

const BULLET_UNIT_WIDTH = 0.62;

function tokenize(fontKey: CardFontKey, paragraph: string): Token[] {
  const font = getCardFont(fontKey);
  const text = sanitizeForFont(font, paragraph);
  const tokens: Token[] = [];

  for (const raw of text.split(/ +/)) {
    if (!raw) continue;
    let rest = raw;
    while (rest.startsWith(BULLET)) {
      tokens.push({ kind: "bullet" });
      rest = rest.slice(BULLET.length);
    }
    const parts = rest.split(BULLET);
    parts.forEach((part, index) => {
      if (index > 0) tokens.push({ kind: "bullet" });
      if (part) tokens.push({ kind: "word", text: part, unitWidth: shapeText(fontKey, part).unitWidth });
    });
  }

  return tokens;
}

function tokenUnitWidth(token: Token): number {
  return token.kind === "bullet" ? BULLET_UNIT_WIDTH : token.unitWidth;
}

function spaceUnitWidth(fontKey: CardFontKey): number {
  return shapeText(fontKey, " ").unitWidth;
}

/** Greedy wrap at font size 1, `unitMaxWidth` = available width / font size. */
function wrapParagraphs(fontKey: CardFontKey, paragraphs: Token[][], unitMaxWidth: number): LaidOutLine[] {
  const space = spaceUnitWidth(fontKey);
  const lines: LaidOutLine[] = [];

  for (const tokens of paragraphs) {
    if (!tokens.length) {
      lines.push({ tokens: [], justify: false, unitWidth: 0 });
      continue;
    }

    let current: Token[] = [];
    let currentWidth = 0;

    for (const token of tokens) {
      const width = tokenUnitWidth(token);
      const nextWidth = current.length ? currentWidth + space + width : width;
      if (current.length && nextWidth > unitMaxWidth) {
        lines.push({ tokens: current, justify: true, unitWidth: currentWidth });
        current = [token];
        currentWidth = width;
      } else {
        current.push(token);
        currentWidth = nextWidth;
      }
    }

    lines.push({ tokens: current, justify: false, unitWidth: currentWidth });
  }

  return lines;
}

function splitParagraphs(fontKey: CardFontKey, text: string): Token[][] {
  return text
    .replaceAll("\r\n", "\n")
    .replaceAll("\r", "\n")
    .split("\n")
    .map((paragraph) => paragraph.trim())
    .filter((paragraph, index, all) => paragraph || (index > 0 && index < all.length - 1))
    .map((paragraph) => tokenize(fontKey, paragraph));
}

/** Finds the biggest font size (and mildest compression) that fits the box. */
export function fitTextBlock(options: TextBlockOptions): FittedTextBlock {
  const paragraphs = splitParagraphs(options.font, options.text);
  const minScaleX = options.minScaleX ?? 0.86;
  const scaleSteps = [1, 0.97, 0.94, 0.91, 0.88, 0.85, 0.82].filter((step) => step >= minScaleX - 0.001);

  for (let fontSize = options.maxFontSize; fontSize >= options.minFontSize; fontSize -= 0.25) {
    const lineHeight = fontSize * options.lineHeightRatio;
    // Line boxes: first line needs the cap height, the rest a full line each.
    const maxLines = Math.floor((options.height - fontSize * 0.78) / lineHeight) + 1;
    for (const scaleX of scaleSteps) {
      const lines = wrapParagraphs(options.font, paragraphs, options.width / scaleX / fontSize);
      if (lines.length <= maxLines) {
        return { fontSize, scaleX, lineHeight, lines, overflow: false };
      }
    }
  }

  const fontSize = options.minFontSize;
  const scaleX = scaleSteps[scaleSteps.length - 1] ?? 1;
  const lines = wrapParagraphs(options.font, paragraphs, options.width / scaleX / fontSize);
  return { fontSize, scaleX, lineHeight: fontSize * options.lineHeightRatio, lines, overflow: true };
}

/** Draws a fitted block: justified lines, hand-drawn bullets. */
export function drawTextBlock(options: TextBlockOptions, fitted: FittedTextBlock = fitTextBlock(options)): string {
  const { fontSize, scaleX, lineHeight, lines } = fitted;
  const space = spaceUnitWidth(options.font) * fontSize;
  const justify = options.justify ?? true;
  const firstBaseline = options.y + fontSize * 0.78;
  const parts: string[] = [];
  const pathParts: string[] = [];

  lines.forEach((line, lineIndex) => {
    if (!line.tokens.length) return;
    const baseline = firstBaseline + lineIndex * lineHeight;
    const naturalWidth = line.unitWidth * fontSize;
    // Widths are computed in "unscaled" space; the whole block is squeezed by scaleX.
    const available = options.width / scaleX;
    const gaps = line.tokens.length - 1;
    const extra = justify && line.justify && gaps > 0 ? (available - naturalWidth) / gaps : 0;
    const gap = space + Math.max(0, Math.min(extra, space * 2.6));
    const lineWidth = naturalWidth + (gap - space) * gaps;
    let cursor = options.align === "center" ? (available - lineWidth) / 2 : 0;

    line.tokens.forEach((token, tokenIndex) => {
      if (token.kind === "bullet") {
        const radius = fontSize * 0.2;
        const cx = cursor + (BULLET_UNIT_WIDTH * fontSize) / 2;
        parts.push(
          `<ellipse cx="${(options.x + cx * scaleX).toFixed(2)}" cy="${(baseline - fontSize * 0.27).toFixed(2)}" rx="${(radius * scaleX).toFixed(2)}" ry="${radius.toFixed(2)}" fill="${options.fill}"/>`,
        );
        cursor += BULLET_UNIT_WIDTH * fontSize;
      } else {
        const data = textPathData(options.font, token.text, fontSize, 0, cursor);
        if (data) {
          pathParts.push(`<path transform="translate(${options.x.toFixed(2)} ${baseline.toFixed(2)}) scale(${scaleX.toFixed(4)} 1)" d="${data}"/>`);
        }
        cursor += token.unitWidth * fontSize;
      }
      if (tokenIndex < line.tokens.length - 1) cursor += gap;
    });
  });

  return `<g fill="${options.fill}">${pathParts.join("")}${parts.join("")}</g>`;
}
