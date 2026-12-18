"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CardPreview } from "@/components/CardPreview";
import { CardSearchResults } from "@/components/CardSearchResults";
import { Credits } from "@/components/Credits";
import { DeckDock } from "@/components/DeckDock";
import { DeckImport } from "@/components/DeckImport";
import { GeneratePdfButton } from "@/components/GeneratePdfButton";
import { SearchCardForm } from "@/components/SearchCardForm";
import { SearchHintModal } from "@/components/SearchHintModal";
import { groupIds, type ParsedDeck } from "@/lib/deck-import";
import type { CardLanguage, CardSummary, DeckType } from "@/types/card.types";
import type { DeckCard, DeckState } from "@/types/deck.types";

const MAX_CARD_COPIES = 3;
const DECK_STORAGE_KEY = "ygoproxies.deck.v2";
const LEGACY_DECK_STORAGE_KEY = "ygoproxies.deck.v1";

function createInstanceId(cardId: number): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `${cardId}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function clampQuantity(quantity: number): number {
  if (!Number.isFinite(quantity)) return 1;
  return Math.min(MAX_CARD_COPIES, Math.max(1, Math.trunc(quantity)));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function toDeckCard(card: CardSummary, language: CardLanguage, variant: string, quantity: number): DeckCard {
  return {
    instanceId: createInstanceId(card.id),
    id: card.id,
    name: card.name,
    humanReadableCardType: card.humanReadableCardType,
    frameType: card.frameType,
    deckType: card.deckType ?? "main",
    language,
    variant,
    variants: card.variants,
    quantity,
  };
}

/** Reads the saved deck; cards from the old version (base64 images) become "generated" cards. */
function readStoredCard(value: unknown, deckType: DeckType): DeckCard | null {
  if (!isRecord(value)) return null;
  const id = Number(value.id);
  const name = typeof value.name === "string" ? value.name : "";
  if (!Number.isInteger(id) || id <= 0 || !name) return null;

  const language: CardLanguage = value.language === "en" || value.renderLanguage === "en" ? "en" : "pt";
  const variants = Array.isArray(value.variants) ? (value.variants as DeckCard["variants"]) : [];
  const variant = typeof value.variant === "string" && value.variant ? value.variant : `art:${id}`;

  return {
    instanceId: typeof value.instanceId === "string" ? value.instanceId : createInstanceId(id),
    id,
    name,
    humanReadableCardType: typeof value.humanReadableCardType === "string" ? value.humanReadableCardType : "",
    frameType: typeof value.frameType === "string" ? value.frameType : "",
    deckType,
    language,
    variant,
    variants,
    quantity: clampQuantity(Number(value.quantity ?? 1)),
  };
}

function readStoredDeck(value: unknown): DeckState | null {
  if (!isRecord(value)) return null;
  const read = (cards: unknown, deckType: DeckType) =>
    Array.isArray(cards) ? cards.map((card) => readStoredCard(card, deckType)).filter((card): card is DeckCard => Boolean(card)) : [];
  return { main: read(value.main, "main"), extra: read(value.extra, "extra") };
}

function countCopies(deck: DeckState, cardId: number): number {
  return [...deck.main, ...deck.extra].filter((card) => card.id === cardId).reduce((total, card) => total + card.quantity, 0);
}

export default function Home() {
  const [query, setQuery] = useState("");
  const [language, setLanguage] = useState<CardLanguage>("pt");
  const [results, setResults] = useState<CardSummary[]>([]);
  const [selectedCard, setSelectedCard] = useState<CardSummary | null>(null);
  const [selectedVariant, setSelectedVariant] = useState("");
  const [deck, setDeck] = useState<DeckState>({ main: [], extra: [] });
  const [activeDeck, setActiveDeck] = useState<DeckType | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [hasLoadedStoredDeck, setHasLoadedStoredDeck] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const allCards = useMemo(() => [...deck.main, ...deck.extra], [deck]);
  const totalCopies = useMemo(() => allCards.reduce((total, card) => total + card.quantity, 0), [allCards]);
  const closeDeck = useCallback(() => setActiveDeck(null), []);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(DECK_STORAGE_KEY) ?? window.localStorage.getItem(LEGACY_DECK_STORAGE_KEY);
      const parsed = stored ? readStoredDeck(JSON.parse(stored)) : null;
      if (parsed) setDeck(parsed);
      // The old version kept a base64 PNG per card here (several MB): free that space.
      window.localStorage.removeItem(LEGACY_DECK_STORAGE_KEY);
    } catch {
      window.localStorage.removeItem(LEGACY_DECK_STORAGE_KEY);
    } finally {
      setHasLoadedStoredDeck(true);
    }
  }, []);

  useEffect(() => {
    if (!hasLoadedStoredDeck) return;
    try {
      if (deck.main.length || deck.extra.length) {
        window.localStorage.setItem(DECK_STORAGE_KEY, JSON.stringify(deck));
      } else {
        window.localStorage.removeItem(DECK_STORAGE_KEY);
      }
    } catch {
      // The deck still works in memory if localStorage is unavailable.
    }
  }, [deck, hasLoadedStoredDeck]);

  function showError(message: string) {
    setError(message);
    if (message) setNotice("");
  }

  async function handleSearch() {
    const term = query.trim();
    if (!term) {
      showError("Digite o nome de uma carta.");
      return;
    }

    setIsSearching(true);
    showError("");
    setNotice("");
    setResults([]);

    try {
      const response = await fetch(`/api/search-card?name=${encodeURIComponent(term)}&language=${language}`);
      const payload = (await response.json()) as { cards?: CardSummary[]; error?: string };

      if (!response.ok) {
        throw new Error(payload.error ?? "Falha ao buscar cartas.");
      }

      const cards = payload.cards ?? [];
      setResults(cards);
      if (!cards.length) {
        showError("Carta não encontrada. Tente o nome em inglês.");
      } else if (cards.length === 1) {
        handleSelectCard(cards[0]);
      }
    } catch (searchError) {
      showError(searchError instanceof Error ? searchError.message : "Falha ao buscar cartas.");
    } finally {
      setIsSearching(false);
    }
  }

  function handleSelectCard(card: CardSummary) {
    setSelectedCard(card);
    setSelectedVariant(card.variants[0]?.key ?? "");
    showError(card.isSupported ? "" : card.unsupportedReason ?? "Este tipo de carta ainda não é suportado.");
  }

  function handleAddToDeck(quantity: number) {
    if (!selectedCard?.isSupported || !selectedVariant) return;

    const available = MAX_CARD_COPIES - countCopies(deck, selectedCard.id);
    if (available <= 0) {
      showError("Esta carta já está com 3 cópias no deck.");
      return;
    }

    const toAdd = Math.min(clampQuantity(quantity), available);
    const deckType = selectedCard.deckType ?? "main";
    showError("");
    setNotice(`${toAdd}× ${selectedCard.name} adicionada ao ${deckType === "extra" ? "Extra Deck" : "Deck Principal"}.`);

    setDeck((current) => {
      const list = current[deckType];
      const existing = list.find((card) => card.id === selectedCard.id && card.variant === selectedVariant && card.language === language);
      if (existing) {
        return {
          ...current,
          [deckType]: list.map((card) => (card === existing ? { ...card, quantity: card.quantity + toAdd } : card)),
        };
      }
      return { ...current, [deckType]: [...list, toDeckCard(selectedCard, language, selectedVariant, toAdd)] };
    });
  }

  function updateCard(instanceId: string, update: (card: DeckCard) => DeckCard | null) {
    setDeck((current) => ({
      main: current.main.map((card) => (card.instanceId === instanceId ? update(card) : card)).filter((card): card is DeckCard => Boolean(card)),
      extra: current.extra.map((card) => (card.instanceId === instanceId ? update(card) : card)).filter((card): card is DeckCard => Boolean(card)),
    }));
  }

  function handleQuantityChange(instanceId: string, quantity: number) {
    updateCard(instanceId, (card) => {
      const others = countCopies(deck, card.id) - card.quantity;
      return { ...card, quantity: Math.max(1, Math.min(clampQuantity(quantity), MAX_CARD_COPIES - others)) };
    });
  }

  async function handleImport(parsed: ParsedDeck, includeSide: boolean) {
    const ids = [...parsed.main, ...parsed.extra, ...(includeSide ? parsed.side : [])];
    if (deck.main.length + deck.extra.length > 0 && !window.confirm("Substituir o deck atual pelo deck importado?")) return;

    setIsImporting(true);
    showError("");
    try {
      const uniqueIds = [...new Set(ids)];
      const response = await fetch(`/api/cards?ids=${uniqueIds.join(",")}&language=${language}`);
      const payload = (await response.json()) as { cards?: CardSummary[]; lookup?: Record<string, number>; error?: string };
      if (!response.ok || !payload.cards) throw new Error(payload.error ?? "Falha ao importar o deck.");

      const byId = new Map(payload.cards.map((card) => [card.id, card]));
      const next: DeckState = { main: [], extra: [] };
      const missing: number[] = [];
      let unsupported = 0;

      for (const { id, quantity } of groupIds(ids)) {
        const card = byId.get(payload.lookup?.[id] ?? id);
        if (!card) {
          missing.push(id);
          continue;
        }
        if (!card.isSupported || !card.variants.length) {
          unsupported += quantity;
          continue;
        }
        // An alternate-art passcode keeps its own artwork.
        const variant =
          id !== card.id && card.variants.some((item) => item.key === `art:${id}`)
            ? `art:${id}`
            : card.variants[0].key;
        const deckType = card.deckType ?? "main";
        const existing = next[deckType].find((item) => item.id === card.id && item.variant === variant);
        if (existing) {
          existing.quantity = Math.min(MAX_CARD_COPIES, existing.quantity + quantity);
        } else {
          next[deckType].push(toDeckCard(card, language, variant, Math.min(MAX_CARD_COPIES, quantity)));
        }
      }

      setDeck(next);
      const imported = [...next.main, ...next.extra].reduce((total, card) => total + card.quantity, 0);
      const problems = [
        missing.length ? `${missing.length} não encontradas` : "",
        unsupported ? `${unsupported} de tipo ainda não suportado` : "",
      ].filter(Boolean);
      setNotice(`Deck importado: ${imported} cartas.${problems.length ? ` (${problems.join(", ")})` : ""}`);
    } catch (importError) {
      showError(importError instanceof Error ? importError.message : "Falha ao importar o deck.");
    } finally {
      setIsImporting(false);
    }
  }

  return (
    <>
      <SearchHintModal />

      <main className="mx-auto flex min-h-screen w-full max-w-xl flex-col gap-5 px-3 py-4 pb-32 sm:max-w-2xl sm:px-5 sm:py-5 md:max-w-5xl md:pb-36">
        <header className="flex min-w-0 items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-black uppercase tracking-normal text-red-800">Yu-Gi-Oh!</p>
            <h1 className="truncate text-3xl font-black tracking-normal text-stone-950 sm:text-4xl">YGO Proxies</h1>
            <p className="text-sm font-semibold text-stone-600">Cartas em português, em HD e com PDF Full HD grátis.</p>
          </div>
          <div className="shrink-0 rounded-lg bg-stone-950 px-3 py-2 text-right text-white">
            <p className="text-xs font-bold text-stone-300">Total</p>
            <p className="text-xl font-black">{totalCopies}</p>
          </div>
        </header>

        <section className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(320px,380px)] md:items-start">
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5">
            <SearchCardForm
              query={query}
              language={language}
              isLoading={isSearching}
              onQueryChange={setQuery}
              onLanguageChange={setLanguage}
              onSearch={handleSearch}
            />

            {error ? (
              <div className="wrap-anywhere rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-bold leading-snug text-red-800">{error}</div>
            ) : null}
            {notice ? (
              <div className="wrap-anywhere rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm font-bold leading-snug text-emerald-900">{notice}</div>
            ) : null}

            <CardSearchResults cards={results} selectedCardId={selectedCard?.id} isLoading={isSearching} onSelectCard={handleSelectCard} />

            <DeckImport isImporting={isImporting} onImport={handleImport} onError={showError} />
          </div>

          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 md:sticky md:top-5">
            <CardPreview
              card={selectedCard}
              language={language}
              variant={selectedVariant}
              maxQuantity={MAX_CARD_COPIES}
              onVariantChange={setSelectedVariant}
              onAddToDeck={handleAddToDeck}
            />

            <GeneratePdfButton cards={allCards} onError={showError} />
          </div>
        </section>

        <Credits />
      </main>

      <DeckDock
        deck={deck}
        activeDeck={activeDeck}
        onOpenDeck={setActiveDeck}
        onCloseDeck={closeDeck}
        maxQuantity={MAX_CARD_COPIES}
        onRemoveCard={(instanceId) => updateCard(instanceId, () => null)}
        onQuantityChange={handleQuantityChange}
        onVariantChange={(instanceId, variant) => updateCard(instanceId, (card) => ({ ...card, variant }))}
      />
    </>
  );
}
