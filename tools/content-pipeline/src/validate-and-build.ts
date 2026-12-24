import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TrailBundleSchema, type TrailBundle } from "./schemas.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../..");
const GENERATED_DIR = path.join(REPO_ROOT, "content", "generated");
const MOBILE_CONTENT_DIR = path.join(REPO_ROOT, "apps", "mobile", "assets", "content");
// Pasta estática pronta para publicação via GitHub Pages (Settings -> Pages -> /docs) ou Cloudflare Pages
const PUBLIC_CDN_DIR = path.join(REPO_ROOT, "docs", "content");

function main() {
  if (!fs.existsSync(GENERATED_DIR)) {
    console.error(`Diretório não encontrado: ${GENERATED_DIR}`);
    process.exit(1);
  }

  const files = fs
    .readdirSync(GENERATED_DIR)
    .filter((f) => f.endsWith(".json"));

  if (files.length === 0) {
    console.warn("Nenhuma trilha gerada encontrada em content/generated.");
    process.exit(0);
  }

  fs.mkdirSync(MOBILE_CONTENT_DIR, { recursive: true });
  fs.mkdirSync(PUBLIC_CDN_DIR, { recursive: true });
  // Evita processamento Jekyll no GitHub Pages
  fs.writeFileSync(path.join(REPO_ROOT, "docs", ".nojekyll"), "", "utf8");

  const approvedTrails: TrailBundle[] = [];
  const skippedDrafts: string[] = [];

  for (const file of files) {
    const fullPath = path.join(GENERATED_DIR, file);
    const raw = JSON.parse(fs.readFileSync(fullPath, "utf8"));
    const parsed = TrailBundleSchema.parse(raw);

    if (parsed.review_status !== "approved") {
      skippedDrafts.push(parsed.id);
      continue;
    }

    approvedTrails.push(parsed);
    const serialized = JSON.stringify(parsed, null, 2);
    fs.writeFileSync(path.join(MOBILE_CONTENT_DIR, `${parsed.id}.json`), serialized, "utf8");
    fs.writeFileSync(path.join(PUBLIC_CDN_DIR, `${parsed.id}.json`), serialized, "utf8");
  }

  // Ordena trilhas de forma determinística no manifesto
  approvedTrails.sort((a, b) => {
    if (a.category !== b.category) return a.category === "main_path" ? -1 : 1;
    return (a.order_in_main_path ?? 999) - (b.order_in_main_path ?? 999);
  });

  const manifest = {
    schema_version: 1,
    generated_at: new Date().toISOString(),
    cloud: {
      sync_enabled: true,
      signup_enabled: true,
      maintenance_message: null,
    },
    trails: approvedTrails.map((t) => ({
      id: t.id,
      version: t.version,
      min_app_version: t.min_app_version ?? "1.0.0",
      file: `${t.id}.json`,
      category: t.category,
      order_in_main_path: t.order_in_main_path,
      title: t.title,
      subtitle: t.subtitle,
      season_start_mmdd: t.season_start_mmdd,
      season_end_mmdd: t.season_end_mmdd,
      available_from_date: t.available_from_date ?? null,
      theme_color: t.theme_color,
      theme_color_dark: t.theme_color_dark,
      lesson_count: t.lessons.length,
    })),
  };

  const manifestJson = JSON.stringify(manifest, null, 2);
  fs.writeFileSync(path.join(MOBILE_CONTENT_DIR, "index.json"), manifestJson, "utf8");
  fs.writeFileSync(path.join(PUBLIC_CDN_DIR, "index.json"), manifestJson, "utf8");

  console.log(`Trilhas aprovadas empacotadas: ${approvedTrails.length}`);
  console.log(`  - Bundle embutido: ${MOBILE_CONTENT_DIR}`);
  console.log(`  - Catálogo estático (GitHub Pages / CDN): ${PUBLIC_CDN_DIR}`);
  if (skippedDrafts.length > 0) {
    console.log(`Trilhas ignoradas por ainda estarem em draft: ${skippedDrafts.join(", ")}`);
  }
}

main();
