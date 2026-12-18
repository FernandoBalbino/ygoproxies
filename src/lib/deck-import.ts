/**
 * Deck formats used by the community (ported from lucasfrag/yugioh-proxy):
 * - YDKe: "ydke://<main>!<extra>!<side>!", each part base64 with 32-bit
 *   little-endian passcodes (YGOPRODeck, Master Duel Meta, EDOPro, YGO Omega).
 * - YDK: text with #main, #extra and !side sections, one passcode per line.
 */

export interface ParsedDeck {
  main: number[];
  extra: number[];
  side: number[];
}

function decodeYdkePart(base64: string): number[] {
  if (!base64) return [];
  const binary = atob(base64);
  const ids: number[] = [];
  for (let index = 0; index + 3 < binary.length; index += 4) {
    ids.push(
      (binary.charCodeAt(index) |
        (binary.charCodeAt(index + 1) << 8) |
        (binary.charCodeAt(index + 2) << 16) |
        (binary.charCodeAt(index + 3) << 24)) >>>
        0,
    );
  }
  return ids;
}

function readYdke(text: string): ParsedDeck | null {
  const match = /ydke:\/\/([A-Za-z0-9+/=]*)!([A-Za-z0-9+/=]*)!([A-Za-z0-9+/=]*)!?/.exec(text);
  if (!match) return null;
  return { main: decodeYdkePart(match[1]), extra: decodeYdkePart(match[2]), side: decodeYdkePart(match[3]) };
}

function readYdk(text: string): ParsedDeck | null {
  const deck: ParsedDeck = { main: [], extra: [], side: [] };
  let section: keyof ParsedDeck = "main";
  let foundId = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const marker = line.toLowerCase();
    if (marker === "#main") {
      section = "main";
      continue;
    }
    if (marker === "#extra") {
      section = "extra";
      continue;
    }
    if (marker === "!side") {
      section = "side";
      continue;
    }
    if (line.startsWith("#") || line.startsWith("!")) continue;
    const id = /^\d+/.exec(line);
    if (!id) continue;
    deck[section].push(Number(id[0]));
    foundId = true;
  }
  return foundId ? deck : null;
}

/** Reads a pasted deck (YDKe or .ydk content); null when it is not a deck. */
export function parseDeck(text: string): ParsedDeck | null {
  if (!text?.trim()) return null;
  try {
    return readYdke(text) ?? readYdk(text);
  } catch {
    return null;
  }
}

/** Groups passcodes into [{ id, quantity }], keeping first-appearance order. */
export function groupIds(ids: number[]): Array<{ id: number; quantity: number }> {
  const counts = new Map<number, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts].map(([id, quantity]) => ({ id, quantity }));
}

/** Builds a .ydk file for the deck (so it can be opened in EDOPro / YGO Omega). */
export function buildYdk(main: Array<{ id: number; quantity: number }>, extra: Array<{ id: number; quantity: number }>): string {
  const expand = (cards: Array<{ id: number; quantity: number }>) => cards.flatMap((card) => Array(card.quantity).fill(String(card.id)));
  return ["#created by YGO Proxies", "#main", ...expand(main), "#extra", ...expand(extra), "!side", ""].join("\n");
}
