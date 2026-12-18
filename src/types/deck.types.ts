import type { CardLanguage, CardVariant, DeckType } from "@/types/card.types";

export interface DeckCard {
  instanceId: string;
  id: number;
  name: string;
  humanReadableCardType: string;
  frameType: string;
  deckType: DeckType;
  language: CardLanguage;
  /** Variant key ("hd:<file>" or "art:<id>"). */
  variant: string;
  variants: CardVariant[];
  quantity: number;
}

export interface DeckState {
  main: DeckCard[];
  extra: DeckCard[];
}
