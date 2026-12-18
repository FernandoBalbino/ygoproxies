import { artThumbUrl, cardImageUrl } from "@/lib/card-image-url";
import { getEmulaFiles } from "@/services/emula.service";
import type { CardLanguage, CardSummary, CardVariant, NormalizedCard } from "@/types/card.types";

/** Printable versions of a card, best first. */
export async function buildVariants(card: NormalizedCard, language: CardLanguage): Promise<CardVariant[]> {
  const variants: CardVariant[] = [];

  if (language === "pt") {
    const files = await getEmulaFiles(card.id);
    files.forEach((file, index) => {
      const key = `hd:${file}`;
      variants.push({
        key,
        kind: "hd",
        label: files.length > 1 ? `HD PT ${index + 1}` : "HD PT",
        thumbUrl: cardImageUrl(card.id, "pt", key, "preview"),
      });
    });
  }

  const artworkIds = card.artworkIds.length ? card.artworkIds : [card.imageId];
  artworkIds.forEach((imageId, index) => {
    variants.push({
      key: `art:${imageId}`,
      kind: "art",
      label: artworkIds.length > 1 ? `Gerada · arte ${index + 1}` : "Gerada",
      thumbUrl: cardImageUrl(card.id, language, `art:${imageId}`, "preview"),
    });
  });

  return variants;
}

export async function toCardSummary(card: NormalizedCard, language: CardLanguage): Promise<CardSummary> {
  return {
    id: card.id,
    name: card.name,
    originalName: card.originalName,
    humanReadableCardType: card.humanReadableCardType,
    frameType: card.frameType,
    textLanguage: card.textLanguage,
    deckType: card.deckType,
    isSupported: card.isSupported,
    unsupportedReason: card.unsupportedReason,
    thumbUrl: artThumbUrl(card.imageId),
    variants: card.isSupported ? await buildVariants(card, language) : [],
  };
}
