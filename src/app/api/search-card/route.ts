import { NextResponse } from "next/server";
import { normalizeCardData } from "@/services/card-normalizer.service";
import { toCardSummary } from "@/services/card-variants.service";
import { searchCardsByName, YgoProServiceError } from "@/services/ygopro.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const name = searchParams.get("name")?.trim() ?? "";
  const language = searchParams.get("language") === "en" ? "en" : "pt";

  if (!name) {
    return NextResponse.json({ error: "Digite o nome de uma carta." }, { status: 400 });
  }

  try {
    const cards = await searchCardsByName(name, language);
    const summaries = await Promise.all(
      cards.slice(0, 30).map((card) => toCardSummary(normalizeCardData(card, language), language)),
    );
    return NextResponse.json(
      { cards: summaries },
      { headers: { "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400" } },
    );
  } catch (error) {
    const status = error instanceof YgoProServiceError && error.status ? 502 : 500;
    return NextResponse.json({ error: "Falha ao buscar cartas. Tente novamente." }, { status });
  }
}
