import { getAttributeIconPath } from "@/config/attribute-map";
import { getDeckType, getUnsupportedReason } from "@/config/deck-rules";
import { getSubfamilyIconPath } from "@/config/subfamily-map";
import type { NormalizedCard } from "@/types/card.types";
import type { YgoProCard } from "@/types/ygopro.types";

const TYPE_TRANSLATIONS: Record<string, string> = {
  "Normal Monster": "Monstro Normal",
  "Normal Tuner Monster": "Monstro Normal Regulador",
  "Effect Monster": "Monstro de Efeito",
  "Flip Effect Monster": "Monstro de Efeito Virar",
  "Flip Tuner Effect Monster": "Monstro de Efeito Virar Regulador",
  "Gemini Monster": "Monstro Gêmeos",
  "Spirit Monster": "Monstro Espírito",
  "Toon Monster": "Monstro Toon",
  "Tuner Monster": "Monstro Regulador",
  "Union Effect Monster": "Monstro de Efeito União",
  "Ritual Monster": "Monstro Ritual",
  "Ritual Effect Monster": "Monstro de Efeito Ritual",
  "Fusion Monster": "Monstro de Fusão",
  "Pendulum Normal Monster": "Monstro Pêndulo Normal",
  "Pendulum Effect Monster": "Monstro Pêndulo de Efeito",
  "Pendulum Flip Effect Monster": "Monstro Pêndulo de Efeito Virar",
  "Pendulum Tuner Effect Monster": "Monstro Pêndulo Regulador",
  "Pendulum Effect Fusion Monster": "Monstro Pêndulo de Fusão",
  "Pendulum Effect Ritual Monster": "Monstro Pêndulo Ritual",
  "Synchro Pendulum Effect Monster": "Monstro Pêndulo Sincro",
  "XYZ Pendulum Effect Monster": "Monstro Pêndulo Xyz",
  "Synchro Monster": "Monstro Sincro",
  "Synchro Tuner Monster": "Monstro Sincro Regulador",
  "XYZ Monster": "Monstro Xyz",
  "Link Monster": "Monstro Link",
  "Spell Card": "Card de Magia",
  "Trap Card": "Card de Armadilha",
  Token: "Ficha",
  "Normal Spell": "Magia Normal",
  "Continuous Spell": "Magia Contínua",
  "Equip Spell": "Magia de Equipamento",
  "Field Spell": "Magia de Campo",
  "Quick-Play Spell": "Magia Rápida",
  "Ritual Spell": "Magia de Ritual",
  "Normal Trap": "Armadilha Normal",
  "Continuous Trap": "Armadilha Contínua",
  "Counter Trap": "Armadilha de Resposta",
};

const RACE_TRANSLATIONS: Record<string, string> = {
  Aqua: "Aqua",
  Beast: "Besta",
  "Beast-Warrior": "Besta-Guerreira",
  "Creator-God": "Deus Criador",
  "Creator God": "Deus Criador",
  Cyberse: "Ciberso",
  Dinosaur: "Dinossauro",
  "Divine-Beast": "Besta Divina",
  Dragon: "Dragão",
  Fairy: "Fada",
  Fiend: "Demônio",
  Fish: "Peixe",
  Illusion: "Ilusão",
  Insect: "Inseto",
  Machine: "Máquina",
  Plant: "Planta",
  Psychic: "Psíquico",
  Pyro: "Piro",
  Reptile: "Réptil",
  Rock: "Rocha",
  "Sea Serpent": "Serpente Marinha",
  Spellcaster: "Mago",
  Thunder: "Trovão",
  Warrior: "Guerreiro",
  "Winged Beast": "Besta Alada",
  Wyrm: "Wyrm",
  Zombie: "Zumbi",
  Normal: "Normal",
  Field: "Campo",
  Equip: "Equipamento",
  Continuous: "Contínua",
  "Quick-Play": "Rápida",
  Ritual: "Ritual",
  Counter: "Resposta",
};

const TYPELINE_TRANSLATIONS: Record<string, string> = {
  Normal: "Normal",
  Effect: "Efeito",
  Fusion: "Fusão",
  Synchro: "Sincro",
  Xyz: "Xyz",
  XYZ: "Xyz",
  Link: "Link",
  Ritual: "Ritual",
  Tuner: "Regulador",
  Flip: "Virar",
  Gemini: "Gêmeos",
  Spirit: "Espírito",
  Toon: "Toon",
  Union: "União",
  Pendulum: "Pêndulo",
};

function translateTerm(value: string, dictionary: Record<string, string>): string {
  return dictionary[value] ?? value;
}

/** "Toon Effect Monster" -> "Monstro de Efeito Toon" when there is no exact entry. */
function translateCardType(value: string): string {
  if (TYPE_TRANSLATIONS[value]) return TYPE_TRANSLATIONS[value];
  const words = value.replace(/ Monster$/, "").split(" ").filter(Boolean);
  if (!value.endsWith(" Monster") || !words.length) return value;
  const hasEffect = words.includes("Effect");
  const rest = words.filter((word) => word !== "Effect").map((word) => TYPELINE_TRANSLATIONS[word] ?? word);
  return ["Monstro", hasEffect ? "de Efeito" : "", ...rest].filter(Boolean).join(" ");
}

function translateTypelineTerm(value: string): string {
  return TYPELINE_TRANSLATIONS[value] ?? RACE_TRANSLATIONS[value] ?? value;
}

function normalizeTypeline(card: YgoProCard, language: "pt" | "en"): string[] {
  if (card.frameType === "spell" || card.frameType === "trap") {
    if (card.race && card.race !== "Normal") {
      return language === "pt" ? [translateTerm(card.race, RACE_TRANSLATIONS)] : [card.race];
    }
    return [];
  }

  if (card.typeline?.length) {
    return language === "pt" ? card.typeline.map(translateTypelineTerm) : card.typeline;
  }

  if (card.frameType === "token") {
    return [];
  }

  const race = card.race ? (language === "pt" ? [translateTerm(card.race, RACE_TRANSLATIONS)] : [card.race]) : [];
  const typePieces = card.type
    .replace(" Monster", "")
    .split(" ")
    .filter(Boolean);
  
  const formattedPieces = language === "pt" 
    ? typePieces.map((term) => translateTerm(term, TYPELINE_TRANSLATIONS))
    : typePieces;

  return [...race, ...formattedPieces];
}

function isPendulumCard(card: YgoProCard): boolean {
  return card.frameType.toLowerCase().includes("pendulum")
    || card.type.toLowerCase().includes("pendulum")
    || card.typeline?.some((type) => type.toLowerCase() === "pendulum") === true;
}

function stripYgoQuotes(value?: string): string {
  return value?.replaceAll(/^''|''$/g, "").trim() ?? "";
}

function splitPendulumDescription(description: string): { monsterDescription: string; pendulumDescription: string } {
  const normalized = description.replaceAll("\r\n", "\n").replaceAll("\r", "\n");
  const match = normalized.match(/\[?\s*Pendulum Effect\s*\]?\n([\s\S]*?)\n\[?\s*Monster Effect\s*\]?\n([\s\S]*)/i);

  if (!match) {
    return {
      monsterDescription: normalized,
      pendulumDescription: "",
    };
  }

  return {
    pendulumDescription: match[1]?.trim() ?? "",
    monsterDescription: match[2]?.trim() ?? normalized,
  };
}

function normalizeDescriptions(card: YgoProCard): { monsterDescription: string; pendulumDescription?: string } {
  if (!isPendulumCard(card)) {
    return { monsterDescription: card.desc };
  }

  const fallback = splitPendulumDescription(card.desc);
  return {
    monsterDescription: stripYgoQuotes(card.monster_desc) || fallback.monsterDescription,
    pendulumDescription: stripYgoQuotes(card.pend_desc) || fallback.pendulumDescription,
  };
}

export function translateCardData(card: YgoProCard): YgoProCard {
  return card;
}

export function normalizeCardData(card: YgoProCard, language: "pt" | "en" = "pt"): NormalizedCard {
  const firstImage = card.card_images?.[0];
  const frameType = card.frameType.toLowerCase();
  const descriptions = normalizeDescriptions(card);
  const croppedImageUrl = firstImage?.image_url_cropped ?? firstImage?.image_url ?? "";
  const unsupportedReason = getUnsupportedReason(card.type, frameType);
  const isSupported = !unsupportedReason;
  const deckType = isSupported ? getDeckType(card.type, frameType) : undefined;
  // YGOPRODeck sends name_en only when the text is localized.
  const textLanguage = language === "pt" && card.name_en ? "pt" : "en";
  // A card with no PT text is printed fully in English (type line included).
  const typeLanguage = textLanguage;
  const typeKey = card.humanReadableCardType ?? card.type;

  return {
    id: card.id,
    imageId: firstImage?.id ?? card.id,
    name: card.name,
    originalName: card.name_en,
    desc: descriptions.monsterDescription,
    pendulumDescription: descriptions.pendulumDescription,
    type: typeLanguage === "pt" ? translateTerm(card.type, TYPE_TRANSLATIONS) : card.type,
    humanReadableCardType: typeLanguage === "pt" ? translateCardType(typeKey) : typeKey,
    frameType,
    race: card.race ? (typeLanguage === "pt" ? translateTerm(card.race, RACE_TRANSLATIONS) : card.race) : undefined,
    typeline: normalizeTypeline(card, typeLanguage),
    atk: card.atk ?? null,
    def: card.def ?? null,
    level: card.level ?? null,
    pendulumScale: card.scale ?? null,
    attribute: card.attribute ?? null,
    linkval: card.linkval ?? null,
    linkmarkers: card.linkmarkers ?? [],
    croppedImageUrl,
    fullImageUrl: firstImage?.image_url,
    artworkIds: (card.card_images ?? []).map((image) => image.id).filter((id) => Number.isFinite(id)),
    textLanguage,
    attributeIconPath: isSupported ? getAttributeIconPath(card.attribute, frameType) ?? undefined : undefined,
    subfamilyIconPath: isSupported ? getSubfamilyIconPath(card.race) ?? undefined : undefined,
    deckType,
    isSupported,
    unsupportedReason,
  };
}
