import { NextResponse } from "next/server";
import { normalizeCardData } from "@/services/card-normalizer.service";
import { toCardSummary } from "@/services/card-variants.service";
import { getCardsByIds } from "@/services/ygopro.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Batch lookup by passcode, used by the .ydk / YDKe deck import. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const language = searchParams.get("language") === "en" ? "en" : "pt";
  const ids = (searchParams.get("ids") ?? "")
    .split(",")
    .map((value) => Number(value.trim()))
    .filter((value) => Number.isInteger(value) && value > 0);

  if (!ids.length) {
    return NextResponse.json({ error: "Nenhuma carta informada." }, { status: 400 });
  }

  try {
    const cards = await getCardsByIds(ids, language);
    const summaries = await Promise.all(cards.map((card) => toCardSummary(normalizeCardData(card, language), language)));
    // Tell the client which requested passcode each card answers (alternate arts).
    const lookup: Record<number, number> = {};
    for (const id of ids) {
      const card = cards.find((item) => item.id === id || item.card_images?.some((image) => image.id === id));
      if (card) lookup[id] = card.id;
    }
    return NextResponse.json({ cards: summaries, lookup }, { headers: { "Cache-Control": "public, s-maxage=3600" } });
  } catch {
    return NextResponse.json({ error: "Falha ao carregar as cartas do deck." }, { status: 502 });
  }
}
