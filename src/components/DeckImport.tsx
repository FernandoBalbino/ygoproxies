"use client";

import { FileUp, Loader2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { parseDeck, type ParsedDeck } from "@/lib/deck-import";

interface DeckImportProps {
  isImporting: boolean;
  onImport: (deck: ParsedDeck, includeSide: boolean) => void;
  onError: (message: string) => void;
}

export function DeckImport({ isImporting, onImport, onError }: DeckImportProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [text, setText] = useState("");
  const [includeSide, setIncludeSide] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  function submit(content: string) {
    const deck = parseDeck(content);
    if (!deck || deck.main.length + deck.extra.length + deck.side.length === 0) {
      onError("Não reconheci o deck. Cole um link ydke:// ou o conteúdo de um arquivo .ydk.");
      return;
    }
    onImport(deck, includeSide);
    setText("");
  }

  async function handleFile(file: File | undefined) {
    if (!file) return;
    submit(await file.text());
    if (fileInput.current) fileInput.current.value = "";
  }

  return (
    <section className="min-w-0 rounded-lg border border-stone-200 bg-white shadow-card">
      <button
        type="button"
        onClick={() => setIsOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-3 p-3 text-left"
        aria-expanded={isOpen}
      >
        <span className="flex min-w-0 items-center gap-2">
          <FileUp size={18} className="shrink-0 text-stone-700" />
          <span className="min-w-0">
            <span className="block text-sm font-black text-stone-950">Importar deck</span>
            <span className="block text-xs font-semibold text-stone-500">.ydk ou YDKe (EDOPro, YGOPRODeck, Master Duel Meta…)</span>
          </span>
        </span>
        <span className="text-xs font-black text-emerald-800">{isOpen ? "Fechar" : "Abrir"}</span>
      </button>

      {isOpen ? (
        <div className="grid gap-2 border-t border-stone-100 p-3">
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={3}
            placeholder={"ydke://...  ou  #main\n89631139\n..."}
            className="min-h-20 w-full rounded-lg border border-stone-200 bg-stone-50 p-2 font-mono text-xs text-stone-900 outline-none focus:border-emerald-800"
          />
          <label className="flex items-center gap-2 text-sm font-bold text-stone-700">
            <input
              type="checkbox"
              checked={includeSide}
              onChange={(event) => setIncludeSide(event.target.checked)}
              className="h-4 w-4 accent-emerald-800"
            />
            Incluir side deck
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              disabled={isImporting}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-stone-300 px-3 text-sm font-black text-stone-800 disabled:opacity-50"
            >
              <Upload size={16} />
              Abrir .ydk
            </button>
            <button
              type="button"
              onClick={() => submit(text)}
              disabled={isImporting || !text.trim()}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-stone-950 px-3 text-sm font-black text-white disabled:bg-stone-400"
            >
              {isImporting ? <Loader2 size={16} className="animate-spin" /> : null}
              {isImporting ? "Importando..." : "Importar"}
            </button>
          </div>
          <input
            ref={fileInput}
            type="file"
            accept=".ydk,.txt,text/plain"
            className="hidden"
            onChange={(event) => handleFile(event.target.files?.[0])}
          />
          <p className="text-xs font-semibold leading-snug text-stone-500">O deck importado substitui o deck atual. Cartas sem versão em português vêm em inglês.</p>
        </div>
      ) : null}
    </section>
  );
}
