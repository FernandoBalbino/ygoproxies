export async function downloadCardImage(imageUrl: string): Promise<Buffer> {
  if (!imageUrl) {
    throw new Error("Imagem da carta nao encontrada.");
  }

  const response = await fetch(imageUrl, {
    cache: "no-store",
    headers: {
      Accept: "image/jpeg,image/*",
      "User-Agent": "ygoproxies-vercel/0.1",
    },
  });

  if (!response.ok) {
    throw new Error("Falha ao baixar a imagem da carta.");
  }

  const contentType = response.headers.get("content-type")?.split(";")[0] || "image/jpeg";
  if (!contentType.startsWith("image/")) {
    throw new Error("A URL retornou um arquivo que nao e imagem.");
  }

  const imageBuffer = Buffer.from(await response.arrayBuffer());
  if (!imageBuffer.length) {
    throw new Error("Imagem da carta nao encontrada.");
  }

  return imageBuffer;
}

/** Art upscaled 4x (Real-ESRGAN, on a GPU) for the cards of the "Qual deck" lists, served by GitHub Pages. Two repositories: each stays under the 1 GB limit. */
const HD_ART_BASES = (process.env.HD_ART_URL ?? "https://fernandobalbino.github.io/ygoproxies-hd-art,https://fernandobalbino.github.io/ygoproxies-hd-art-2").split(",");

/** The upscaled art of this image id (AVIF, 2108 px), or null when there is none: callers fall back to YGOPRODeck. */
export async function downloadHdArt(imageId: number): Promise<Buffer | null> {
  for (const base of HD_ART_BASES) {
    try {
      const response = await fetch(`${base}/art/${imageId}.avif`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (!response.ok) continue;
      const buffer = Buffer.from(await response.arrayBuffer());
      if (buffer.length) return buffer;
    } catch {
      // This repository did not answer: try the next one.
    }
  }
  return null;
}
