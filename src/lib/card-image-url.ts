import type { CardImageQuality, CardLanguage } from "@/types/card.types";

/** Bump when the renderer output changes, so CDN copies of the generated cards are refreshed. */
export const RENDER_VERSION = "6";
/** Bump when the cleaning of the Emula Animes HD cards changes. */
export const HD_VERSION = "2";

export function cardImageUrl(id: number, language: CardLanguage, variant: string, quality: CardImageQuality): string {
  const version = variant.startsWith("hd:") ? HD_VERSION : RENDER_VERSION;
  const params = new URLSearchParams({ id: String(id), lang: language, v: variant, q: quality, r: version });
  return `/api/card-image?${params.toString()}`;
}

export function artThumbUrl(imageId: number): string {
  return `/api/card-art?id=${imageId}`;
}
