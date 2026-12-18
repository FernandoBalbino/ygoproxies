import { readFileSync, writeFileSync } from "node:fs";
import { cleanEmulaCard } from "@/services/render/emula-cleaner";

async function main() {
  const [input, output] = process.argv.slice(2);
  writeFileSync(output, await cleanEmulaCard(readFileSync(input)));
}
main().catch((error) => { console.error(error); process.exit(1); });
