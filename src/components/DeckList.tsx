"use client";

import { Minus, Plus, X } from "lucide-react";
import { cardImageUrl } from "@/lib/card-image-url";
import type { DeckCard } from "@/types/deck.types";

interface DeckListProps {
  title: string;
  cards: DeckCard[];
  showHeader?: boolean;
  maxQuantity: number;
  onRemoveCard: (instanceId: string) => void;
  onQuantityChange: (instanceId: string, quantity: number) => void;
  onVariantChange: (instanceId: string, variant: string) => void;
}

export function DeckList({ title, cards, showHeader = true, maxQuantity, onRemoveCard, onQuantityChange, onVariantChange }: DeckListProps) {
  const cardCount = cards.reduce((total, card) => total + card.quantity, 0);

  return (
    <section className="space-y-3">
      {showHeader ? (
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-black uppercase tracking-normal text-stone-600">{title}</h2>
          <span className="shrink-0 rounded-full bg-stone-950 px-3 py-1 text-xs font-black text-white">{cardCount}</span>
        </div>
      ) : null}
      <div className="grid gap-2">
        {cards.length ? (
          cards.map((card) => (
            <div
              key={card.instanceId}
              className="grid min-w-0 grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-stone-200 bg-white p-2 sm:gap-3"
            >
              <img
                src={cardImageUrl(card.id, card.language, card.variant, "preview")}
                alt={card.name}
                loading="lazy"
                className="aspect-[813/1185] h-auto w-[3.5rem] rounded bg-stone-100 object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="clamp-2 wrap-anywhere text-sm font-black leading-snug text-stone-950">{card.name}</p>
                <p className="wrap-anywhere mt-0.5 text-xs font-semibold leading-snug text-stone-500">{card.humanReadableCardType}</p>
                {card.variants.length > 1 ? (
                  <select
                    value={card.variant}
                    onChange={(event) => onVariantChange(card.instanceId, event.target.value)}
                    className="mt-1 max-w-full rounded border border-stone-200 bg-stone-50 px-1.5 py-1 text-xs font-bold text-stone-700"
                    aria-label={`Versão de ${card.name}`}
                  >
                    {card.variants.map((variant) => (
                      <option key={variant.key} value={variant.key}>
                        {variant.label}
                      </option>
                    ))}
                  </select>
                ) : null}
              </div>
              <div className="grid justify-items-end gap-1.5">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onQuantityChange(card.instanceId, card.quantity - 1)}
                    disabled={card.quantity <= 1}
                    className="grid h-8 w-8 place-items-center rounded-lg border border-stone-200 text-stone-700 disabled:opacity-40"
                    aria-label="Menos uma cópia"
                  >
                    <Minus size={14} />
                  </button>
                  <span className="grid h-8 min-w-8 place-items-center rounded-lg bg-stone-100 px-2 text-sm font-black text-stone-950" aria-label={`${card.quantity} cópias`}>
                    {card.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => onQuantityChange(card.instanceId, card.quantity + 1)}
                    disabled={card.quantity >= maxQuantity}
                    className="grid h-8 w-8 place-items-center rounded-lg border border-stone-200 text-stone-700 disabled:opacity-40"
                    aria-label="Mais uma cópia"
                  >
                    <Plus size={14} />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveCard(card.instanceId)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-black text-red-700 hover:bg-red-50"
                  aria-label={`Remover ${card.name}`}
                >
                  <X size={14} />
                  Remover
                </button>
              </div>
            </div>
          ))
        ) : (
          <div className="rounded-lg border border-dashed border-stone-300 bg-white/70 p-4 text-sm font-semibold text-stone-500">0 cartas</div>
        )}
      </div>
    </section>
  );
}
