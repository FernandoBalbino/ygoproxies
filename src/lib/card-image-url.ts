import type { CardImageQuality, CardLanguage } from "@/types/card.types";

/** Bump when the renderer output changes, so CDN copies are refreshed. */
export const RENDER_VERSION = "2";

export function cardImageUrl(id: number, language: CardLanguage, variant: string, quality: CardImageQuality): string {
  const params = new URLSearchParams({ id: String(id), lang: language, v: variant, q: quality, r: RENDER_VERSION });
  return `/api/card-image?${params.toString()}`;
}

export function artThumbUrl(imageId: number): string {
  return `/api/card-art?id=${imageId}`;
}
