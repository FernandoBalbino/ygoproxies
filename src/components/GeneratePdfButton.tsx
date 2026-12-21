"use client";

import { FileDown, Loader2, Settings2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { cardImageUrl } from "@/lib/card-image-url";
import {
  computeLayout,
  DEFAULT_PRINT_OPTIONS,
  downloadPdf,
  generateDeckPdf,
  PAGE_SIZES,
  type PaperSize,
  type PdfProgress,
  type PrintOptions,
} from "@/services/pdf-generator.service";
import type { DeckCard } from "@/types/deck.types";

interface GeneratePdfButtonProps {
  cards: DeckCard[];
  onError: (message: string) => void;
}

const CARD_BACKS = [
  { url: null, label: "Sem verso" },
  { url: "/backs/verso-1.webp", label: "Verso 1" },
  { url: "/backs/verso-2.webp", label: "Verso 2" },
  { url: "/backs/verso-3.webp", label: "Verso 3" },
  { url: "/backs/verso-4.webp", label: "Verso 4" },
  { url: "/backs/verso-5.webp", label: "Verso 5" },
  { url: "/backs/Back-EN.webp", label: "Oficial TCG" },
  { url: "/backs/Back-JP.webp", label: "Oficial OCG" },
] as const;

// v2: the default size became 102.5%, so options saved with the old 100% start over.
const OPTIONS_STORAGE_KEY = "ygoproxies.print.v2";

type PrintQuality = "hd" | "4k";

/** 4K uses the cards our engine generates: the Emula Animes HD cards are 813 px wide. */
function printVariant(card: DeckCard, quality: PrintQuality): string {
  if (quality === "hd" || !card.variant.startsWith("hd:")) return card.variant;
  return (card.variants.find((variant) => variant.key === `art:${card.id}`) ?? card.variants.find((variant) => variant.kind === "art"))?.key ?? card.variant;
}

const formatPercent = (value: number) => value.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

function loadOptions(): PrintOptions {
  if (typeof window === "undefined") return DEFAULT_PRINT_OPTIONS;
  try {
    const stored = JSON.parse(window.localStorage.getItem(OPTIONS_STORAGE_KEY) ?? "null") as Partial<PrintOptions> | null;
    if (!stored) return DEFAULT_PRINT_OPTIONS;
    return {
      paper: stored.paper && stored.paper in PAGE_SIZES ? stored.paper : DEFAULT_PRINT_OPTIONS.paper,
      scale: Number.isFinite(stored.scale) ? Math.min(130, Math.max(70, Number(stored.scale))) : DEFAULT_PRINT_OPTIONS.scale,
      gap: Number.isFinite(stored.gap) ? Math.min(10, Math.max(0, Number(stored.gap))) : DEFAULT_PRINT_OPTIONS.gap,
      cropMarks: typeof stored.cropMarks === "boolean" ? stored.cropMarks : DEFAULT_PRINT_OPTIONS.cropMarks,
      backUrl: CARD_BACKS.some((back) => back.url === stored.backUrl) ? (stored.backUrl ?? null) : null,
    };
  } catch {
    return DEFAULT_PRINT_OPTIONS;
  }
}

export function GeneratePdfButton({ cards, onError }: GeneratePdfButtonProps) {
  const [options, setOptions] = useState<PrintOptions>(DEFAULT_PRINT_OPTIONS);
  const [showOptions, setShowOptions] = useState(false);
  const [progress, setProgress] = useState<PdfProgress | null>(null);
  const [quality, setQuality] = useState<PrintQuality>("hd");

  useEffect(() => {
    setOptions(loadOptions());
  }, []);

  const cardCount = useMemo(() => cards.reduce((total, card) => total + card.quantity, 0), [cards]);
  const layout = computeLayout(options, cardCount);
  const isGenerating = Boolean(progress);

  // Leaving the page throws the PDF away: the browser asks before closing while it is being built.
  useEffect(() => {
    if (!isGenerating) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isGenerating]);

  function updateOptions(patch: Partial<PrintOptions>) {
    setOptions((current) => {
      const next = { ...current, ...patch };
      try {
        window.localStorage.setItem(OPTIONS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Options still work for this visit.
      }
      return next;
    });
  }

  async function handleGenerate(nextQuality: PrintQuality) {
    if (!cardCount) {
      onError("Adicione cartas ao deck para gerar o PDF.");
      return;
    }

    const cardUrls = cards.flatMap((card) =>
      Array.from({ length: card.quantity }, () => cardImageUrl(card.id, card.language, printVariant(card, nextQuality), nextQuality)),
    );
    onError("");
    setQuality(nextQuality);
    setProgress({ done: 0, total: 1, label: "Preparando..." });
    try {
      const pdf = await generateDeckPdf(cardUrls, options, setProgress, nextQuality === "4k" ? 3 : 4);
      downloadPdf(pdf, `ygo-proxies-${cardUrls.length}-cartas${nextQuality === "4k" ? "-4k" : ""}.pdf`);
    } catch (error) {
      onError(error instanceof Error ? error.message : "Falha ao gerar o PDF.");
    } finally {
      setProgress(null);
    }
  }

  const percent = progress ? Math.round((progress.done / Math.max(1, progress.total)) * 100) : 0;

  return (
    <section className="min-w-0 rounded-lg border border-stone-200 bg-white p-3 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-black uppercase tracking-normal text-stone-600">Imprimir</h2>
          <p className="mt-0.5 text-xs font-semibold leading-snug text-stone-500">
            PDF Full HD ou 4K grátis · {cardCount} {cardCount === 1 ? "carta" : "cartas"} · {layout.pages}{" "}
            {layout.pages === 1 ? "folha" : "folhas"} {options.backUrl ? "(+ versos)" : ""} · {layout.perPage} por folha
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowOptions((value) => !value)}
          className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg border ${showOptions ? "border-emerald-800 bg-emerald-50 text-emerald-900" : "border-stone-200 text-stone-700"}`}
          aria-expanded={showOptions}
          aria-label="Opções de impressão"
          title="Opções de impressão"
        >
          <Settings2 size={18} />
        </button>
      </div>

      {showOptions ? (
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-3 border-t border-stone-100 pt-3 text-sm">
          <div className="grid grid-cols-2 gap-2 [&>label]:min-w-0">
            <label className="grid gap-1 text-xs font-black uppercase tracking-normal text-stone-500">
              Papel
              <select
                value={options.paper}
                onChange={(event) => updateOptions({ paper: event.target.value as PaperSize })}
                className="min-h-10 w-full min-w-0 rounded-lg border border-stone-200 bg-stone-50 px-2 text-sm font-bold normal-case text-stone-900"
              >
                {Object.entries(PAGE_SIZES).map(([key, size]) => (
                  <option key={key} value={key}>
                    {size.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-xs font-black uppercase tracking-normal text-stone-500">
              Espaço
              <select
                value={options.gap}
                onChange={(event) => updateOptions({ gap: Number(event.target.value) })}
                className="min-h-10 w-full min-w-0 rounded-lg border border-stone-200 bg-stone-50 px-2 text-sm font-bold normal-case text-stone-900"
              >
                {[0, 0.5, 1, 2, 3, 5].map((gap) => (
                  <option key={gap} value={gap}>
                    {gap === 0 ? "Coladas" : `${String(gap).replace(".", ",")} mm`}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="grid gap-1 text-xs font-black uppercase tracking-normal text-stone-500">
            Tamanho da carta: {formatPercent(options.scale)}% ({((59 * options.scale) / 100).toFixed(1).replace(".", ",")} ×{" "}
            {((86 * options.scale) / 100).toFixed(1).replace(".", ",")} mm)
            <input
              type="range"
              min={70}
              max={130}
              step={0.5}
              value={options.scale}
              onChange={(event) => updateOptions({ scale: Number(event.target.value) })}
              className="w-full accent-emerald-800"
            />
            <span className="text-[0.7rem] font-semibold normal-case text-stone-400">
              100% = tamanho oficial (59 × 86 mm). O padrão, 102,5%, compensa o corte à mão.
            </span>
          </label>

          <label className="flex items-center gap-2 text-sm font-bold text-stone-700">
            <input
              type="checkbox"
              checked={options.cropMarks}
              onChange={(event) => updateOptions({ cropMarks: event.target.checked })}
              className="h-4 w-4 accent-emerald-800"
            />
            Marcas de corte
          </label>

          <div>
            <p className="mb-1.5 text-xs font-black uppercase tracking-normal text-stone-500">Verso (frente e verso, borda longa)</p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {CARD_BACKS.map((back) => {
                const isActive = back.url === options.backUrl;
                return (
                  <button
                    key={back.label}
                    type="button"
                    onClick={() => updateOptions({ backUrl: back.url })}
                    className={`grid w-14 shrink-0 gap-1 rounded-lg border p-1 text-center ${isActive ? "border-emerald-800 bg-emerald-50" : "border-stone-200"}`}
                    title={back.label}
                  >
                    {back.url ? (
                      <img src={back.url} alt="" loading="lazy" className="aspect-[59/86] w-full rounded-sm object-cover" />
                    ) : (
                      <span className="grid aspect-[59/86] w-full place-items-center rounded-sm border border-dashed border-stone-300 text-[0.6rem] font-black text-stone-400">
                        —
                      </span>
                    )}
                    <span className="truncate text-[0.6rem] font-black leading-tight text-stone-600">{back.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <p className="text-xs font-semibold leading-snug text-stone-500">
            Imprima em 100% (tamanho real), sem “ajustar à página”. Full HD: cartas geradas a ~700 dpi e cartas HD em português
            a ~350 dpi. 4K: todas as cartas geradas a ~1.200 dpi (PDF cerca de 2× maior).
          </p>
        </div>
      ) : null}

      <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2">
        <button
          type="button"
          onClick={() => handleGenerate("hd")}
          disabled={!cardCount || isGenerating}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-red-800 px-4 text-sm font-black text-white shadow-card transition active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-stone-400"
        >
          {isGenerating && quality === "hd" ? <Loader2 size={18} className="animate-spin" /> : <FileDown size={18} />}
          {isGenerating && quality === "hd" ? `${progress?.label} (${percent}%)` : "Baixar PDF Full HD"}
        </button>
        <button
          type="button"
          onClick={() => handleGenerate("4k")}
          disabled={!cardCount || isGenerating}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border-2 border-red-800 bg-white px-4 text-sm font-black text-red-900 transition active:scale-[0.98] disabled:cursor-not-allowed disabled:border-stone-300 disabled:text-stone-400"
        >
          {isGenerating && quality === "4k" ? <Loader2 size={18} className="animate-spin" /> : <FileDown size={18} />}
          {isGenerating && quality === "4k" ? `${progress?.label} (${percent}%)` : "Baixar PDF 4K (qualidade máxima)"}
        </button>
      </div>
      {isGenerating ? (
        <>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-100" aria-hidden="true">
            <div className="h-full rounded-full bg-red-700 transition-[width]" style={{ width: `${percent}%` }} />
          </div>
          <p role="status" className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-bold leading-snug text-amber-900">
            Não saia nem feche esta página até o PDF baixar. {quality === "4k" ? "No 4K a primeira vez pode levar alguns minutos." : ""}
          </p>
        </>
      ) : null}
    </section>
  );
}
