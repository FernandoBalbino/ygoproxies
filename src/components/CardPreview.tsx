"use client";

import { Download, Loader2, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { cardImageUrl } from "@/lib/card-image-url";
import type { CardLanguage, CardSummary } from "@/types/card.types";

interface CardPreviewProps {
  card: CardSummary | null;
  language: CardLanguage;
  variant: string;
  maxQuantity: number;
  onVariantChange: (variant: string) => void;
  onAddToDeck: (quantity: number) => void;
}

function CardImage({ src, alt }: { src: string; alt: string }) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    setState("loading");
  }, [src]);

  return (
    <div className="relative mx-auto aspect-[813/1185] w-full max-w-[320px] overflow-hidden rounded-[3.5%] bg-stone-200 shadow-[0_18px_40px_rgba(28,25,23,0.28)]">
      <img
        key={src}
        src={src}
        alt={alt}
        onLoad={() => setState("ready")}
        onError={() => setState("error")}
        className={`h-full w-full object-cover transition-opacity duration-300 ${state === "ready" ? "opacity-100" : "opacity-0"}`}
      />
      {state !== "ready" ? (
        <div className="absolute inset-0 grid place-items-center px-6 text-center text-sm font-bold text-stone-500">
          {state === "loading" ? (
            <span className="grid justify-items-center gap-2">
              <Loader2 className="animate-spin" size={26} />
              Montando carta em alta qualidade...
            </span>
          ) : (
            "Não foi possível gerar esta versão. Tente outra."
          )}
        </div>
      ) : null}
    </div>
  );
}

export function CardPreview({ card, language, variant, maxQuantity, onVariantChange, onAddToDeck }: CardPreviewProps) {
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    setQuantity(1);
  }, [card?.id]);

  if (!card) {
    return null;
  }

  const targetDeck = card.deckType === "extra" ? "Extra Deck" : "Deck Principal";
  const canAdd = card.isSupported && Boolean(variant);
  const previewUrl = canAdd ? cardImageUrl(card.id, language, variant, "preview") : "";
  const hdUrl = canAdd ? cardImageUrl(card.id, language, variant, "hd") : "";

  return (
    <section className="min-w-0 space-y-3">
      <h2 className="text-sm font-black uppercase tracking-normal text-stone-600">Prévia</h2>
      <div className="rounded-lg border border-stone-200 bg-white p-3 shadow-card">
        {canAdd ? (
          <CardImage src={previewUrl} alt={card.name} />
        ) : (
          <div className="mx-auto grid aspect-[813/1185] w-full max-w-[320px] place-items-center rounded-md bg-stone-100 px-5 text-center text-sm font-bold text-stone-500">
            {card.unsupportedReason ?? card.name}
          </div>
        )}

        {card.variants.length > 1 ? (
          <div className="mt-3">
            <p className="mb-1.5 text-xs font-black uppercase tracking-normal text-stone-500">Versão da carta</p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {card.variants.map((item) => {
                const isActive = item.key === variant;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onVariantChange(item.key)}
                    title={item.label}
                    className={`grid w-[4.5rem] shrink-0 gap-1 rounded-lg border p-1 text-center transition active:scale-[0.98] ${
                      isActive ? "border-emerald-800 bg-emerald-50" : "border-stone-200 bg-white hover:border-stone-300"
                    }`}
                  >
                    <img src={item.thumbUrl} alt="" loading="lazy" className="aspect-[813/1185] w-full rounded bg-stone-100 object-cover" />
                    <span className={`truncate text-[0.65rem] font-black leading-tight ${item.kind === "hd" ? "text-amber-700" : "text-stone-600"}`}>
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <div className="min-w-0">
            <p className="clamp-2 wrap-anywhere text-base font-black leading-snug text-stone-950">{card.name}</p>
            <p className="text-sm font-semibold text-stone-600">{targetDeck}</p>
            {canAdd ? (
              <a
                href={hdUrl}
                download={`${card.name.replace(/[\\/:*?"<>|]+/g, "")}.jpg`}
                className="mt-1 inline-flex items-center gap-1 text-xs font-black text-emerald-800 underline-offset-2 hover:underline"
              >
                <Download size={14} />
                Baixar imagem Full HD (grátis)
              </a>
            ) : null}
          </div>
          <div className="grid gap-2 sm:w-36">
            <button
              type="button"
              onClick={() => onAddToDeck(quantity)}
              disabled={!canAdd}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 text-sm font-black text-white transition active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-stone-400"
            >
              <Plus size={18} />
              Adicionar
            </button>
            <label className="grid gap-1 text-xs font-black uppercase tracking-normal text-stone-500">
              Cópias (máx. {maxQuantity})
              <input
                type="number"
                min={1}
                max={maxQuantity}
                step={1}
                inputMode="numeric"
                value={quantity}
                onChange={(event) => {
                  const next = Number(event.target.value);
                  setQuantity(Number.isFinite(next) ? Math.min(maxQuantity, Math.max(1, Math.trunc(next))) : 1);
                }}
                disabled={!canAdd}
                className="min-h-10 rounded-lg border border-stone-200 bg-stone-50 px-3 text-center text-base font-black text-stone-950 outline-none focus:border-emerald-800 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-400"
              />
            </label>
          </div>
        </div>
      </div>
    </section>
  );
}
