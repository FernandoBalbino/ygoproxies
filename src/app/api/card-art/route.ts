import sharp from "sharp";

export const runtime = "nodejs";

/** Small card picture for search results (proxied so we don't hotlink YGOPRODeck). */
export async function GET(request: Request) {
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return new Response("Carta inválida.", { status: 400 });

  const response = await fetch(`https://images.ygoprodeck.com/images/cards_small/${id}.jpg`, {
    signal: AbortSignal.timeout(10000),
  }).catch(() => null);
  if (!response?.ok) return new Response("Imagem indisponível.", { status: 404, headers: { "Cache-Control": "no-store" } });

  const image = await sharp(Buffer.from(await response.arrayBuffer())).webp({ quality: 82 }).toBuffer();
  return new Response(new Uint8Array(image), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=604800, s-maxage=31536000, immutable",
    },
  });
}
