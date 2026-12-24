import type { YgoProCard, YgoProResponse } from "@/types/ygopro.types";
import officialPt from "@/data/pt-oficial.json";
import communityPt from "@/data/pt-nossa.json";

const YGOPRO_ENDPOINT = "https://db.ygoprodeck.com/api/v7/cardinfo.php";
const PORTUGUESE_CATALOG_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_SEARCH_RESULTS = 30;

let portugueseCatalogCache: { cards: YgoProCard[]; expiresAt: number } | null = null;
let portugueseCatalogRequest: Promise<YgoProCard[]> | null = null;

export class YgoProServiceError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
    this.name = "YgoProServiceError";
  }
}

/**
 * PT name and text for cards YGOPRODeck has not translated yet: id -> [name, text, pendulum text].
 * Konami's official text first; `pt-nossa.json` is our own translation, only for cards Konami never published in PT.
 */
const EXTRA_PT = { ...communityPt, ...officialPt } as unknown as Record<string, [string, string, string?]>;

function withPortuguese(card: YgoProCard): YgoProCard {
  // YGOPRODeck sometimes lists a card in its PT catalog with the English name and text
  const translated = card.name_en && card.name_en !== card.name;
  const extra = EXTRA_PT[card.id];
  if (!extra) return card;
  // ...and most Pendulum cards with the monster text in PT and the Pendulum text still in English
  if (translated) return extra[2] ? { ...card, monster_desc: extra[1], pend_desc: extra[2] } : card;
  const [name, desc, pendulum] = extra;
  return { ...card, name, name_en: card.name_en ?? card.name, desc, monster_desc: desc, pend_desc: pendulum ?? card.pend_desc };
}

type RequestCache = { revalidate?: number };

async function requestCards(params: URLSearchParams, cache: RequestCache = {}): Promise<YgoProCard[]> {
  const response = await fetch(`${YGOPRO_ENDPOINT}?${params.toString()}`, {
    ...(cache.revalidate ? { next: { revalidate: cache.revalidate } } : { cache: "no-store" as const }),
    headers: {
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(20000),
  });

  const payload = (await response.json().catch(() => ({}))) as YgoProResponse;

  if (response.status === 400 || response.status === 404 || payload.error) {
    return [];
  }

  if (!response.ok) {
    throw new YgoProServiceError("A API do YGOPRODeck não respondeu corretamente.", response.status);
  }

  return payload.data ?? [];
}

async function requestCardsBestEffort(params: URLSearchParams, cache: RequestCache = {}): Promise<YgoProCard[]> {
  try {
    return await requestCards(params, cache);
  } catch {
    return [];
  }
}

async function getPortugueseCatalog(): Promise<YgoProCard[]> {
  const now = Date.now();

  if (portugueseCatalogCache && portugueseCatalogCache.expiresAt > now) {
    return portugueseCatalogCache.cards;
  }

  portugueseCatalogRequest ??= requestCards(new URLSearchParams({ language: "pt" }))
    .then((cards) => {
      if (cards.length) {
        portugueseCatalogCache = {
          cards,
          expiresAt: Date.now() + PORTUGUESE_CATALOG_TTL_MS,
        };

        return cards;
      }

      return portugueseCatalogCache?.cards ?? [];
    })
    .finally(() => {
      portugueseCatalogRequest = null;
    });

  try {
    return await portugueseCatalogRequest;
  } catch {
    return portugueseCatalogCache?.cards ?? [];
  }
}

async function getPortugueseCatalogBestEffort(): Promise<YgoProCard[]> {
  try {
    return await getPortugueseCatalog();
  } catch {
    return [];
  }
}

function normalizeSearchValue(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/["'`´’]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .toLowerCase();
}

function getSearchScore(card: Pick<YgoProCard, "name" | "name_en">, term: string, tokens: string[]): number {
  const names = [card.name, card.name_en].filter((value): value is string => Boolean(value));
  const normalizedNames = names.map(normalizeSearchValue);

  for (const name of normalizedNames) {
    if (name === term) return 0;
  }

  for (const name of normalizedNames) {
    if (name.startsWith(term)) return 1;
  }

  for (const name of normalizedNames) {
    if (name.includes(term)) return 2;
  }

  for (const name of normalizedNames) {
    if (tokens.every((token) => name.includes(token))) return 3;
  }

  return Number.POSITIVE_INFINITY;
}

function rankByName<T extends Pick<YgoProCard, "name" | "name_en">>(cards: T[], term: string): T[] {
  const normalizedTerm = normalizeSearchValue(term);
  if (!normalizedTerm) {
    return [];
  }

  const tokens = normalizedTerm.split(" ").filter(Boolean);

  return cards
    .map((card) => ({
      card,
      score: getSearchScore(card, normalizedTerm, tokens),
    }))
    .filter(({ score }) => Number.isFinite(score))
    .sort((left, right) => {
      if (left.score !== right.score) return left.score - right.score;
      return left.card.name.localeCompare(right.card.name, "pt-BR");
    })
    .slice(0, MAX_SEARCH_RESULTS)
    .map(({ card }) => card);
}

/** Cards whose PT name exists only in our tables: YGOPRODeck cannot find them by that name. */
async function searchExtraPortuguese(term: string): Promise<YgoProCard[]> {
  const names = Object.entries(EXTRA_PT).map(([id, [name]]) => ({ id: Number(id), name }));
  const ids = rankByName(names, term).map((card) => card.id);
  return ids.length ? getCardsByIds(ids, "pt") : [];
}

async function getCachedPortugueseCardsByIds(cardIds: number[]): Promise<YgoProCard[]> {
  if (!cardIds.length) {
    return [];
  }

  const catalog = await getPortugueseCatalogBestEffort();
  if (!catalog.length) {
    return [];
  }

  const cardsById = new Map(catalog.map((card) => [card.id, card]));
  return cardIds.flatMap((cardId) => {
    const card = cardsById.get(cardId);
    return card ? [card] : [];
  });
}

export async function searchCardsByName(name: string, language: "pt" | "en" = "pt"): Promise<YgoProCard[]> {
  const term = name.trim();
  if (!term) {
    return [];
  }

  if (language === "en") {
    const params = new URLSearchParams({ fname: term });
    return requestCards(params);
  }

  const [found, extra] = await Promise.all([searchYgoProDeckInPortuguese(term), searchExtraPortuguese(term)]);
  if (!extra.length) return found;
  const extraIds = new Set(extra.map((card) => card.id));
  const cards = [...extra, ...found.filter((card) => !extraIds.has(card.id))];
  const ranked = rankByName(cards, term);
  return [...new Set([...ranked, ...cards])].slice(0, MAX_SEARCH_RESULTS);
}

async function searchYgoProDeckInPortuguese(term: string): Promise<YgoProCard[]> {
  const portugueseParams = new URLSearchParams({
    fname: term,
    language: "pt",
  });

  const portugueseCards = await requestCardsBestEffort(portugueseParams);
  if (portugueseCards.length) {
    return portugueseCards.map(withPortuguese);
  }

  const cachedPortugueseCards = rankByName(await getPortugueseCatalogBestEffort(), term);

  const fallbackParams = new URLSearchParams({
    fname: term,
  });
  const fallbackCards = await requestCardsBestEffort(fallbackParams);
  const fallbackIds = fallbackCards.slice(0, MAX_SEARCH_RESULTS).map((card) => card.id);

  if (!fallbackIds.length) {
    return cachedPortugueseCards;
  }

  const localizedParams = new URLSearchParams({
    id: fallbackIds.join(","),
    language: "pt",
  });

  const localizedCards = await requestCardsBestEffort(localizedParams);
  const cachedCardsById = await getCachedPortugueseCardsByIds(fallbackIds);
  const portugueseCardsById = new Map(
    [...localizedCards, ...cachedCardsById].map((card) => [card.id, card]),
  );
  const mergedFallbackCards = fallbackCards
    .slice(0, MAX_SEARCH_RESULTS)
    .map((card) => withPortuguese(portugueseCardsById.get(card.id) ?? card));
  const mergedIds = new Set(mergedFallbackCards.map((card) => card.id));
  const cachedOnlyCards = cachedPortugueseCards.filter((card) => !mergedIds.has(card.id));

  return [...mergedFallbackCards, ...cachedOnlyCards].slice(0, MAX_SEARCH_RESULTS);
}

const CARD_CACHE = { revalidate: 86400 };

export async function getCardById(cardId: number, language: "pt" | "en" = "pt"): Promise<YgoProCard | null> {
  const englishParams = new URLSearchParams({
    id: String(cardId),
  });

  if (language === "pt") {
    const portugueseParams = new URLSearchParams(englishParams);
    portugueseParams.set("language", "pt");
    const portugueseCards = await requestCardsBestEffort(portugueseParams, CARD_CACHE);
    if (portugueseCards[0]) {
      return withPortuguese(portugueseCards[0]);
    }

    const cachedPortugueseCards = await getCachedPortugueseCardsByIds([cardId]);
    if (cachedPortugueseCards[0]) {
      return withPortuguese(cachedPortugueseCards[0]);
    }
  }

  const cards = await requestCards(englishParams, CARD_CACHE);
  if (!cards[0]) return null;
  return language === "pt" ? withPortuguese(cards[0]) : cards[0];
}

/**
 * Many cards at once (deck import). In PT, cards without a Portuguese text
 * come back in English.
 */
export async function getCardsByIds(cardIds: number[], language: "pt" | "en" = "pt"): Promise<YgoProCard[]> {
  const ids = [...new Set(cardIds.filter((id) => Number.isInteger(id) && id > 0))].slice(0, 200);
  if (!ids.length) return [];

  const byId = new Map<number, YgoProCard>();
  const chunks: number[][] = [];
  for (let index = 0; index < ids.length; index += 50) chunks.push(ids.slice(index, index + 50));

  if (language === "pt") {
    for (const chunk of chunks) {
      const cards = await requestCardsBestEffort(new URLSearchParams({ id: chunk.join(","), language: "pt" }), CARD_CACHE);
      cards.forEach((card) => byId.set(card.id, withPortuguese(card)));
    }
    const missing = ids.filter((id) => !byId.has(id));
    (await getCachedPortugueseCardsByIds(missing)).forEach((card) => byId.set(card.id, withPortuguese(card)));
  }

  const missing = ids.filter((id) => !byId.has(id));
  for (let index = 0; index < missing.length; index += 50) {
    const chunk = missing.slice(index, index + 50);
    const cards = await requestCardsBestEffort(new URLSearchParams({ id: chunk.join(",") }), CARD_CACHE);
    cards.forEach((card) => byId.set(card.id, language === "pt" ? withPortuguese(card) : card));
  }

  // Alternate-art passcodes point to the same card: map them back.
  const resolved: YgoProCard[] = [];
  for (const id of ids) {
    const card = byId.get(id) ?? [...byId.values()].find((item) => item.card_images?.some((image) => image.id === id));
    if (card) resolved.push(card);
  }
  return resolved;
}
