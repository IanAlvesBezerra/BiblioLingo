import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import AdmZip from "adm-zip";
import type { BibleDatabase } from "./schemas.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../..");
const BIBLE_DIR = path.join(REPO_ROOT, "content", "bible");
const OUTPUT_PATH = path.join(BIBLE_DIR, "blivre.json");

const EBIBLE_VPL_URL = "https://ebible.org/Scriptures/porbr2018_vpl.zip";

// Normaliza códigos VPL do eBible para códigos canônicos USFM (compatíveis com API.Bible)
const VPL_TO_USFM: Record<string, string> = {
  SOL: "SNG",
  EZE: "EZK",
  JOE: "JOL",
  NAH: "NAM",
  MAR: "MRK",
  JOH: "JHN",
  PHI: "PHP",
  JAM: "JAS",
  "1JO": "1JN",
  "2JO": "2JN",
  "3JO": "3JN",
};

async function main() {
  fs.mkdirSync(BIBLE_DIR, { recursive: true });

  console.log(`Baixando Bíblia Livre (BLIVRE) de ${EBIBLE_VPL_URL}...`);
  const response = await fetch(EBIBLE_VPL_URL);
  if (!response.ok) {
    throw new Error(`Falha no download (${response.status} ${response.statusText})`);
  }

  const arrayBuffer = await response.arrayBuffer();
  const zipBuffer = Buffer.from(arrayBuffer);
  const zip = new AdmZip(zipBuffer);

  const vplEntry = zip
    .getEntries()
    .find((entry) => entry.entryName.toLowerCase().endsWith("_vpl.txt"));

  if (!vplEntry) {
    const names = zip.getEntries().map((e) => e.entryName).join(", ");
    throw new Error(`Arquivo *_vpl.txt não encontrado no ZIP. Entradas: ${names}`);
  }

  console.log(`Processando ${vplEntry.entryName}...`);
  const rawText = vplEntry.getData().toString("utf8");
  const lines = rawText.split(/\r?\n/);

  const books: BibleDatabase["books"] = {};
  let verseCount = 0;

  // Formato VPL do eBible.org: "GEN 1:1 No princípio criou Deus os céus e a terra."
  const lineRegex = /^([1-3]?[A-Z]{2,3})\s+(\d+):(\d+)\s+(.+)$/;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const match = lineRegex.exec(line);
    if (!match) continue;

    const [, rawBookCode, chapterStr, verseStr, verseText] = match;
    const bookCode = VPL_TO_USFM[rawBookCode] ?? rawBookCode;
    if (!books[bookCode]) books[bookCode] = {};
    if (!books[bookCode][chapterStr]) books[bookCode][chapterStr] = {};

    books[bookCode][chapterStr][verseStr] = verseText.trim();
    verseCount++;
  }

  if (verseCount < 30000) {
    throw new Error(
      `Número inesperado de versículos extraídos (${verseCount}). Verifique o formato do VPL.`
    );
  }

  const db: BibleDatabase = {
    translation_id: "blivre",
    name: "Bíblia Livre (BLIVRE)",
    license: "Creative Commons Atribuição Brasil (CC BY)",
    attribution:
      "Textos bíblicos da Bíblia Livre (BLIVRE), Copyright © Diego Santos, Mario Sérgio e Marco Teles. Licença Creative Commons Atribuição Brasil.",
    source_url: EBIBLE_VPL_URL,
    books,
  };

  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(db, null, 2), "utf8");
  console.log(
    `Sucesso! ${verseCount} versículos em ${Object.keys(books).length} livros salvos em:\n${OUTPUT_PATH}`
  );
}

main().catch((err) => {
  console.error("Erro ao baixar/processar BLIVRE:", err);
  process.exit(1);
});
