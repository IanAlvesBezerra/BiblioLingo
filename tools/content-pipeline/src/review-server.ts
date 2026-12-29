import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { TrailBundleSchema, type TrailBundle } from "./schemas.js";
import {
  computeQuestionHash,
  type AuditReportFile,
  type QuestionAuditEntry,
} from "./audit-types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../..");
const DRAFTS_DIR = path.join(REPO_ROOT, "content", "drafts");
const GENERATED_DIR = path.join(REPO_ROOT, "content", "generated");
const PROGRESS_FILE = path.join(REPO_ROOT, "content", ".review-progress.json");
const AUDIT_REPORT_FILE = path.join(REPO_ROOT, "content", ".audit-report.json");
const UI_HTML_PATH = path.join(__dirname, "review-ui.html");
const PIPELINE_ROOT = path.resolve(__dirname, "..");

const HOST = "127.0.0.1";
const PORT = Number.parseInt(process.env.REVIEW_PORT || "4321", 10);
const SESSION_TOKEN = crypto.randomBytes(24).toString("hex");
const ALLOWED_HOSTS = new Set([`${HOST}:${PORT}`, `localhost:${PORT}`]);

interface ReviewProgressMap {
  // Chave: `${trailId}::${questionId}` -> true se revisada e aprovada pelo editor
  approvedQuestions: Record<string, boolean>;
}

function loadProgress(): ReviewProgressMap {
  try {
    if (!fs.existsSync(PROGRESS_FILE)) {
      return { approvedQuestions: {} };
    }
    const raw = JSON.parse(fs.readFileSync(PROGRESS_FILE, "utf8")) as Partial<ReviewProgressMap>;
    return {
      approvedQuestions:
        raw.approvedQuestions && typeof raw.approvedQuestions === "object"
          ? raw.approvedQuestions
          : {},
    };
  } catch {
    return { approvedQuestions: {} };
  }
}

function saveProgress(progress: ReviewProgressMap): void {
  fs.mkdirSync(path.dirname(PROGRESS_FILE), { recursive: true });
  fs.writeFileSync(PROGRESS_FILE, JSON.stringify(progress, null, 2), "utf8");
}

function loadAuditReport(): AuditReportFile {
  try {
    if (!fs.existsSync(AUDIT_REPORT_FILE)) {
      return { version: 1, updated_at: "", entries: {} };
    }
    const raw = JSON.parse(fs.readFileSync(AUDIT_REPORT_FILE, "utf8")) as Partial<AuditReportFile>;
    return {
      version: 1,
      updated_at: typeof raw.updated_at === "string" ? raw.updated_at : "",
      entries: raw.entries && typeof raw.entries === "object" ? raw.entries : {},
    };
  } catch {
    return { version: 1, updated_at: "", entries: {} };
  }
}

function annotateAuditEntries(
  trails: TrailBundle[],
  report: AuditReportFile
): Record<string, QuestionAuditEntry & { stale: boolean }> {
  const annotated: Record<string, QuestionAuditEntry & { stale: boolean }> = {};
  for (const trail of trails) {
    for (const lesson of trail.lessons) {
      for (const q of lesson.questions) {
        const key = `${trail.id}::${q.id}`;
        const entry = report.entries[key];
        if (entry) {
          annotated[key] = {
            ...entry,
            stale: computeQuestionHash(q) !== entry.question_hash,
          };
        }
      }
    }
  }
  return annotated;
}

function loadTrailsFromDir(dir: string): TrailBundle[] {
  if (!fs.existsSync(dir)) return [];
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json"));
  const list: TrailBundle[] = [];

  for (const file of files) {
    try {
      const raw = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
      const parsed = TrailBundleSchema.parse(raw);
      list.push(parsed);
    } catch (err) {
      console.warn(`[Painel] Aviso ao ler ${path.join(dir, file)}:`, err instanceof Error ? err.message : err);
    }
  }
  return list;
}

function loadAllTrails(): TrailBundle[] {
  const byId = new Map<string, TrailBundle>();

  // 1) Aprovadas (versionadas no Git)
  for (const trail of loadTrailsFromDir(GENERATED_DIR)) {
    byId.set(trail.id, trail);
  }
  // 2) Rascunhos em andamento (content/drafts, ignorados pelo Git; sobrescreve na UI se houver edição pendente)
  for (const draft of loadTrailsFromDir(DRAFTS_DIR)) {
    byId.set(draft.id, draft);
  }

  const trails = Array.from(byId.values());
  trails.sort((a, b) => {
    if (a.category !== b.category) return a.category === "main_path" ? -1 : 1;
    if (a.category === "main_path") {
      return (a.order_in_main_path ?? 999) - (b.order_in_main_path ?? 999);
    }
    return a.title.localeCompare(b.title);
  });

  return trails;
}

function sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function readJsonBody(req: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

    req.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_BYTES) {
        reject(new Error("Payload muito grande."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error("JSON inválido no corpo da requisição."));
      }
    });
    req.on("error", reject);
  });
}

function runBuildBundles(): Promise<{ ok: boolean; output: string }> {
  return new Promise((resolve) => {
    const tsxBin = path.join(
      PIPELINE_ROOT,
      "node_modules",
      ".bin",
      process.platform === "win32" ? "tsx.cmd" : "tsx"
    );
    const scriptPath = path.join(__dirname, "validate-and-build.ts");

    execFile(
      tsxBin,
      [scriptPath],
      { cwd: PIPELINE_ROOT, shell: process.platform === "win32" },
      (error, stdout, stderr) => {
        const combined = [stdout, stderr].filter(Boolean).join("\n").trim();
        if (error) {
          resolve({ ok: false, output: combined || error.message });
          return;
        }
        resolve({ ok: true, output: combined || "Bundles gerados com sucesso!" });
      }
    );
  });
}

const server = http.createServer(async (req, res) => {
  const hostHeader = (req.headers.host || "").toLowerCase();
  if (!ALLOWED_HOSTS.has(hostHeader)) {
    sendJson(res, 403, { error: "Host não autorizado." });
    return;
  }

  const urlObj = new URL(req.url || "/", `http://${HOST}:${PORT}`);
  const pathname = urlObj.pathname;

  try {
    // 1. Página principal do painel editorial (injeta token anti-CSRF da sessão)
    if (req.method === "GET" && pathname === "/") {
      const rawHtml = fs.readFileSync(UI_HTML_PATH, "utf8");
      const html = rawHtml.replace(
        "<head>",
        `<head>\n  <meta name="review-csrf-token" content="${SESSION_TOKEN}" />`
      );
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(html);
      return;
    }

    // Todas as rotas /api/* exigem o token anti-CSRF da sessão atual
    if (pathname.startsWith("/api/")) {
      const clientToken = req.headers["x-review-token"];
      if (typeof clientToken !== "string" || clientToken !== SESSION_TOKEN) {
        sendJson(res, 403, { error: "Token de sessão inválido ou ausente. Recarregue a página." });
        return;
      }
    }

    // 2. Listar todas as trilhas + progresso de revisão + relatório de auditoria IA
    if (req.method === "GET" && pathname === "/api/trails") {
      const trails = loadAllTrails();
      const progress = loadProgress();
      const report = loadAuditReport();
      const auditEntries = annotateAuditEntries(trails, report);
      sendJson(res, 200, {
        trails,
        progress,
        auditEntries,
        auditUpdatedAt: report.updated_at || null,
      });
      return;
    }

    // 3. Salvar uma trilha completa (validada via Zod)
    //    - review_status === "approved" -> salva em content/generated/ e remove de content/drafts/
    //    - review_status === "draft"    -> salva em content/drafts/ (fora do Git) e remove de content/generated/
    if (req.method === "PUT" && pathname.startsWith("/api/trails/")) {
      const trailId = decodeURIComponent(pathname.slice("/api/trails/".length));
      if (!/^[a-z0-9-]+$/i.test(trailId)) {
        sendJson(res, 400, { error: "ID de trilha inválido." });
        return;
      }
      const approvedPath = path.join(GENERATED_DIR, `${trailId}.json`);
      const draftPath = path.join(DRAFTS_DIR, `${trailId}.json`);
      if (!fs.existsSync(approvedPath) && !fs.existsSync(draftPath)) {
        sendJson(res, 404, { error: `Trilha "${trailId}" não encontrada.` });
        return;
      }

      const body = await readJsonBody(req);
      const parsed = TrailBundleSchema.safeParse(body);
      if (!parsed.success) {
        sendJson(res, 400, {
          error: "Falha na validação da trilha (Zod).",
          details: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`),
        });
        return;
      }

      if (parsed.data.id !== trailId) {
        sendJson(res, 400, { error: "O campo id da trilha não pode ser alterado." });
        return;
      }

      const serialized = JSON.stringify(parsed.data, null, 2);
      if (parsed.data.review_status === "approved") {
        fs.mkdirSync(GENERATED_DIR, { recursive: true });
        fs.writeFileSync(approvedPath, serialized, "utf8");
        if (fs.existsSync(draftPath)) {
          fs.unlinkSync(draftPath);
        }
      } else {
        fs.mkdirSync(DRAFTS_DIR, { recursive: true });
        fs.writeFileSync(draftPath, serialized, "utf8");
        if (fs.existsSync(approvedPath)) {
          fs.unlinkSync(approvedPath);
        }
      }

      sendJson(res, 200, { ok: true, trail: parsed.data });
      return;
    }

    // 4. Atualizar checkmarks de perguntas revisadas (salvo em content/.review-progress.json)
    if (req.method === "PUT" && pathname === "/api/review-progress") {
      const body = (await readJsonBody(req)) as {
        updates?: Record<string, boolean>;
      };
      const progress = loadProgress();
      if (body.updates && typeof body.updates === "object") {
        for (const [k, v] of Object.entries(body.updates)) {
          if (v) {
            progress.approvedQuestions[k] = true;
          } else {
            delete progress.approvedQuestions[k];
          }
        }
      }
      saveProgress(progress);
      sendJson(res, 200, { ok: true, progress });
      return;
    }

    // 5. Empacotar todas as trilhas aprovadas (apps/mobile/assets/content + docs/content)
    if (req.method === "POST" && pathname === "/api/build-bundles") {
      const result = await runBuildBundles();
      sendJson(res, result.ok ? 200 : 500, result);
      return;
    }

    sendJson(res, 404, { error: "Rota não encontrada." });
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : "Erro interno no servidor local.",
    });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`\n=============================================================`);
  console.log(`  BiblioLingo · Painel Editorial Privado (Localhost Only)`);
  console.log(`  Acesse no navegador: http://${HOST}:${PORT}`);
  console.log(`  Aprovadas (Git):     ${GENERATED_DIR}`);
  console.log(`  Rascunhos (local):   ${DRAFTS_DIR}`);
  console.log(`  Pressione Ctrl+C para encerrar.`);
  console.log(`=============================================================\n`);
});
