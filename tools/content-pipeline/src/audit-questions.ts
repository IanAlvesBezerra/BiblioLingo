import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI, Type } from "@google/genai";
import {
  TrailBundleSchema,
  type GeneratedLesson,
  type Question,
  type TrailBundle,
} from "./schemas.js";
import {
  computeQuestionHash,
  type AuditCriterion,
  type AuditReportFile,
  type AuditStatus,
  type BlindStudentResult,
  type QuestionAuditEntry,
  type QuestionSuggestion,
} from "./audit-types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../..");
const DRAFTS_DIR = path.join(REPO_ROOT, "content", "drafts");
const GENERATED_DIR = path.join(REPO_ROOT, "content", "generated");
const REPORT_FILE = path.join(REPO_ROOT, "content", ".audit-report.json");

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableApiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number })?.status;
  return (
    status === 503 ||
    status === 429 ||
    status === 500 ||
    msg.includes("503") ||
    msg.includes("429") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("TIMEOUT")
  );
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`TIMEOUT após ${ms / 1000}s em ${label}`));
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function isFallbackEligibleError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number })?.status;
  return (
    isRetryableApiError(err) ||
    status === 404 ||
    status === 400 ||
    msg.includes("NOT_FOUND") ||
    msg.includes("not found")
  );
}

const sessionSkippedModels = new Set<string>();

async function withRetryAndFallback<T>(
  label: string,
  models: string[],
  fn: (model: string) => Promise<T>
): Promise<{ result: T; model: string }> {
  const backoffMs = [2000, 6000];
  let lastErr: unknown;

  const activeList = models.filter((m) => !sessionSkippedModels.has(m));
  const candidates = activeList.length > 0 ? activeList : models;

  const REQUEST_TIMEOUT_MS = 45_000;

  for (let mIdx = 0; mIdx < candidates.length; mIdx++) {
    const activeModel = candidates[mIdx];
    for (let attempt = 0; attempt <= backoffMs.length; attempt++) {
      try {
        const result = await withTimeout(fn(activeModel), REQUEST_TIMEOUT_MS, `${activeModel} (${label})`);
        return { result, model: activeModel };
      } catch (err) {
        lastErr = err;
        if (!isFallbackEligibleError(err)) {
          throw err;
        }
        const msg = err instanceof Error ? err.message : String(err);
        const isNotFound =
          (err as { status?: number })?.status === 404 ||
          msg.includes("NOT_FOUND") ||
          msg.includes("not found");
        const isQuotaZero =
          msg.includes("RESOURCE_EXHAUSTED") &&
          (msg.includes("limit: 0") || msg.includes("PerDay"));
        const isTimeout = msg.includes("TIMEOUT");

        if (isNotFound || isQuotaZero || isTimeout) {
          sessionSkippedModels.add(activeModel);
          if (mIdx < candidates.length - 1) {
            const why = isTimeout ? "excedeu tempo limite" : "sem cota gratuita/indisponível";
            console.warn(
              `  [Fallback] ${activeModel} ${why} em ${label}. Tentando ${candidates[mIdx + 1]}...`
            );
          }
          break;
        }
        if (attempt === backoffMs.length) {
          // Marca como indisponível temporariamente se há outro candidato na fila
          if (mIdx < candidates.length - 1) {
            sessionSkippedModels.add(activeModel);
            console.warn(
              `  [Fallback] ${activeModel} sobrecarregado em ${label}. Mudando para ${candidates[mIdx + 1]}...`
            );
          }
          break;
        }
        const wait = backoffMs[attempt];
        console.warn(
          `  [Retry ${attempt + 1}/${backoffMs.length}] ${activeModel} ocupada em ${label}. Aguardando ${wait / 1000}s...`
        );
        await sleep(wait);
      }
    }
  }
  throw lastErr ?? new Error("Retry exaurido.");
}

// ---------------------------------------------------------------------------
// Camada 1: Checagens determinísticas (sem IA, custo zero)
// ---------------------------------------------------------------------------

function normalizeForDupCheck(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function runDeterministicChecks(
  lesson: GeneratedLesson,
  q: Question
): { flags: string[]; hardFail: boolean } {
  const flags: string[] = [];
  let hardFail = false;

  // 1) Bounds de correct_index e estrutura de options
  if (q.type === "true_false") {
    if (q.options.length !== 2 || q.options[0] !== "Verdadeiro" || q.options[1] !== "Falso") {
      flags.push("Opções de V/F devem ser exatamente ['Verdadeiro', 'Falso'].");
      hardFail = true;
    }
    if (q.correct_index !== 0 && q.correct_index !== 1) {
      flags.push(`correct_index inválido (${q.correct_index}) para V/F.`);
      hardFail = true;
    }
  } else {
    if (q.options.length !== 4) {
      flags.push(`Múltipla escolha deve ter 4 alternativas (tem ${q.options.length}).`);
      hardFail = true;
    }
    if (q.correct_index < 0 || q.correct_index >= q.options.length) {
      flags.push(`correct_index inválido (${q.correct_index}).`);
      hardFail = true;
    }
    // Alternativas duplicadas
    const seen = new Set<string>();
    for (const opt of q.options) {
      const norm = normalizeForDupCheck(opt);
      if (seen.has(norm)) {
        flags.push("Alternativas duplicadas ou praticamente idênticas.");
        hardFail = true;
        break;
      }
      seen.add(norm);
    }
  }

  // 2) Verificação de verse_reference dentro do capítulo e intervalo da lição
  // Aceita formatos como "João 13:27, 30", "Atos 2:1-4", "Provérbios 3:5-6; 3:11"
  const ref = q.verse_reference.trim();
  const colonIdx = ref.indexOf(":");
  if (colonIdx === -1) {
    flags.push(`Referência sem versículo específico ("${ref}").`);
  } else {
    const beforeColon = ref.slice(0, colonIdx);
    const chapterMatch = beforeColon.match(/(\d+)\s*$/);
    if (chapterMatch) {
      const refChapter = Number.parseInt(chapterMatch[1], 10);
      if (refChapter !== lesson.passage.chapter) {
        flags.push(
          `Capítulo da referência (${refChapter}) difere do capítulo da lição (${lesson.passage.chapter}).`
        );
        hardFail = true;
      }
    }

    const afterColon = ref.slice(colonIdx + 1);
    // Ignora eventual novo capítulo após ponto-e-vírgula se houver, mas checa todos os números de versículo
    const verseTokens = afterColon.match(/\d+/g);
    if (!verseTokens || verseTokens.length === 0) {
      flags.push(`Não foi possível identificar números de versículos em "${ref}".`);
    } else {
      const outOfBounds: number[] = [];
      for (const tok of verseTokens) {
        const vNum = Number.parseInt(tok, 10);
        if (vNum < lesson.passage.verse_start || vNum > lesson.passage.verse_end) {
          outOfBounds.push(vNum);
        }
      }
      if (outOfBounds.length > 0) {
        flags.push(
          `Referência "${ref}" cita versículo(s) fora do intervalo da lição (${lesson.passage.verse_start}-${lesson.passage.verse_end}): ${outOfBounds.join(", ")}.`
        );
        hardFail = true;
      }
    }
  }

  return { flags, hardFail };
}

// ---------------------------------------------------------------------------
// Camada 2: Agente Auditor Editorial
// ---------------------------------------------------------------------------

interface EditorialItemResponse {
  question_id: string;
  status: "ok" | "warn" | "fail";
  criteria_violated: string[];
  reason: string;
  suggestion_prompt?: string;
  suggestion_options?: string[];
  suggestion_correct_index?: number;
  suggestion_verse_reference?: string;
  suggestion_explanation?: string;
}

interface EditorialLessonResponse {
  reviews: EditorialItemResponse[];
}

const VALID_CRITERIA = new Set<AuditCriterion>([
  "factual_fidelity",
  "translation_independence",
  "conciseness_focus",
  "options_clarity",
  "reference_explanation",
  "blind_student_mismatch",
  "deterministic_check",
]);

async function runEditorialAuditLesson(
  ai: GoogleGenAI,
  models: string[],
  trailTitle: string,
  lesson: GeneratedLesson,
  questionsToAudit: Question[]
): Promise<{ reviews: Map<string, EditorialItemResponse>; model: string }> {
  const formattedPassage = lesson.passage.verses
    .map((v) => `${v.number}. ${v.text}`)
    .join("\n");

  const questionsJson = JSON.stringify(
    questionsToAudit.map((q) => ({
      id: q.id,
      type: q.type,
      prompt: q.prompt,
      options: q.options,
      correct_index: q.correct_index,
      verse_reference: q.verse_reference,
      explanation: q.explanation,
    })),
    null,
    2
  );

  const prompt = `Você é o editor-chefe de controle de qualidade do aplicativo BiblioLingo.
Sua tarefa é auditar com rigor cirúrgico — e SEM preciosismo — as perguntas abaixo com base EXCLUSIVAMENTE na passagem bíblica fornecida.

CONTEXTO IMPORTANTE DO APP:
- O usuário pode ler o trecho exibido no app (tradução Bíblia Livre / BLIVRE) OU ler na própria Bíblia física (NVI, ARA, ARC, NTLH, NVT).
- A grande maioria das perguntas já costuma estar boa. Seu trabalho é encontrar PROBLEMAS REAIS, não reescrever perguntas boas por preferência estilística.

TRILHA: "${trailTitle}"
LIÇÃO: Dia ${lesson.day_number} — "${lesson.title}" (${lesson.passage.reference_label})

PASSAGEM BÍBLICA (BLIVRE):
"""
${formattedPassage}
"""

PERGUNTAS PARA AUDITAR:
${questionsJson}

CRITÉRIOS DE AUDITORIA (avalie cada pergunta apenas contra estes 5 critérios objetivos):
1. "factual_fidelity": A pergunta, a alternativa correta e a explicação condizem EXATAMENTE com os versículos fornecidos? Sinalize se houver erro factual, extrapolação/conhecimento externo que não está no texto, ou inversão cronológica relevante.
2. "translation_independence": A pergunta ou a alternativa correta fica refém de um termo específico da BLIVRE que varia de forma confusa em outras traduções comuns em português (NVI, ARA, ARC, NTLH)?
   - Exemplo REAL de erro (warn): em João 12:13, a BLIVRE diz "ramos de plantas", mas NVI/ARA/ARC dizem "ramos de palmeiras". Se a resposta diz apenas "Ramos de plantas" (podendo confundir quem leu "ramos de palmeiras"), sinalize e sugira "Ramos de plantas/palmeiras" ou reformulação equivalente.
   - Atenção especial em literatura poética/sapiencial (como Provérbios): verifique se a pergunta não cobra uma palavra/imagem específica da BLIVRE quando outras traduções usam imagem bem diferente, ou se não trata metáfora de forma literalmente distorcida.
   - NÃO sinalize variações banais que não impedem o leitor de acertar (ex.: "disse" vs "falou", "povo" vs "multidão").
3. "conciseness_focus": A resposta correta (ou afirmação de V/F) carrega informação acessória/irrelevante pendurada junto do fato central?
   - Exemplo REAL de erro (warn): em João 13:27,30, a alternativa correta dizia "Satanás entrou nele e já era noite". A parte "e já era noite" era irrelevante para a pergunta. Sugestão: "Satanás entrou nele".
   - NÃO sinalize detalhes que fazem parte natural da resposta pedida.
4. "options_clarity": Há ambiguidade real (mais de uma alternativa defensável pelo texto), afirmação de V/F confusa/pegadinha que mistura verdade com falsidade de modo enganoso, distratores absurdamente cômicos, ou resposta correta tão mais longa/detalhada que entrega o gabarito de forma óbvia?
5. "reference_explanation": A referência "verse_reference" está errada (aponta para versículo que não trata daquilo) ou a "explanation" contradiz a resposta correta/o texto?

REGRA ANTI-PRECIOSISMO (MUITO IMPORTANTE):
- Se a pergunta estiver factualmente correta, clara, concisa e justa para leitores de diferentes traduções, marque status = "ok", criteria_violated = [], reason = "" e NÃO preencha campos de sugestão.
- Use "warn" para problema real mas pontual (ex.: dependência de tradução, detalhe irrelevante sobrando, referência ligeiramente imprecisa, distrator fraco).
- Use "fail" para problema grave (erro factual, resposta errada, conhecimento fora do texto, duas alternativas defensáveis, V/F ambígua).
- Quando marcar "warn" ou "fail", preencha APENAS os campos suggestion_* que realmente precisam mudar (se só options mudar, não precisa repetir prompt/explanation, exceto se eles também precisarem de ajuste para manter coerência).`;

  const { result, model } = await withRetryAndFallback(
    `Editorial ${lesson.id}`,
    models,
    async (activeModel) => {
      const response = await ai.models.generateContent({
        model: activeModel,
        contents: prompt,
        config: {
          temperature: 0.1,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reviews: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question_id: { type: Type.STRING },
                    status: { type: Type.STRING, enum: ["ok", "warn", "fail"] },
                    criteria_violated: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.STRING,
                        enum: [
                          "factual_fidelity",
                          "translation_independence",
                          "conciseness_focus",
                          "options_clarity",
                          "reference_explanation",
                        ],
                      },
                    },
                    reason: { type: Type.STRING },
                    suggestion_prompt: { type: Type.STRING },
                    suggestion_options: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    suggestion_correct_index: { type: Type.INTEGER },
                    suggestion_verse_reference: { type: Type.STRING },
                    suggestion_explanation: { type: Type.STRING },
                  },
                  required: ["question_id", "status", "criteria_violated", "reason"],
                },
              },
            },
            required: ["reviews"],
          },
        },
      });
      if (!response.text) {
        throw new Error("Resposta vazia do Auditor Editorial.");
      }
      return JSON.parse(response.text) as EditorialLessonResponse;
    }
  );

  const byId = new Map<string, EditorialItemResponse>();
  for (const r of result.reviews || []) {
    byId.set(r.question_id, r);
  }
  return { reviews: byId, model };
}

// ---------------------------------------------------------------------------
// Camada 3: Teste "Aluno Cego" (responde sem ver gabarito nem explicação)
// ---------------------------------------------------------------------------

interface BlindAnswerItem {
  question_id: string;
  chosen_index: number;
  confidence: "high" | "medium" | "low";
  reason: string;
}

interface BlindLessonResponse {
  answers: BlindAnswerItem[];
}

async function runBlindStudentLesson(
  ai: GoogleGenAI,
  models: string[],
  lesson: GeneratedLesson,
  questionsToAudit: Question[]
): Promise<{ answers: Map<string, BlindAnswerItem>; model: string }> {
  const formattedPassage = lesson.passage.verses
    .map((v) => `${v.number}. ${v.text}`)
    .join("\n");

  const blindQuestionsJson = JSON.stringify(
    questionsToAudit.map((q) => ({
      id: q.id,
      type: q.type,
      prompt: q.prompt,
      options: q.options,
    })),
    null,
    2
  );

  const prompt = `Você é um leitor atento respondendo um quiz de compreensão bíblica com base EXCLUSIVAMENTE na passagem abaixo.
Você NÃO tem acesso ao gabarito. Para cada pergunta, escolha o índice (0-based) da alternativa correta.

PASSAGEM BÍBLICA (${lesson.passage.reference_label}):
"""
${formattedPassage}
"""

PERGUNTAS:
${blindQuestionsJson}

INSTRUÇÕES:
- Escolha chosen_index (0..3 para multiple_choice; 0 para Verdadeiro ou 1 para Falso em true_false).
- Defina confidence:
  - "high": o texto responde de forma clara e inequívoca.
  - "medium": há pequena margem interpretativa, mas uma opção é claramente melhor.
  - "low": o texto não sustenta bem a pergunta, ou duas alternativas parecem igualmente válidas, ou há ambiguidade séria.
- Escreva reason em 1 frase curta citando o motivo da escolha (ou da dúvida).`;

  const { result, model } = await withRetryAndFallback(
    `AlunoCego ${lesson.id}`,
    models,
    async (activeModel) => {
      const response = await ai.models.generateContent({
        model: activeModel,
        contents: prompt,
        config: {
          temperature: 0.0,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              answers: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question_id: { type: Type.STRING },
                    chosen_index: { type: Type.INTEGER },
                    confidence: { type: Type.STRING, enum: ["high", "medium", "low"] },
                    reason: { type: Type.STRING },
                  },
                  required: ["question_id", "chosen_index", "confidence", "reason"],
                },
              },
            },
            required: ["answers"],
          },
        },
      });
      if (!response.text) {
        throw new Error("Resposta vazia do teste Aluno Cego.");
      }
      return JSON.parse(response.text) as BlindLessonResponse;
    }
  );

  const byId = new Map<string, BlindAnswerItem>();
  for (const a of result.answers || []) {
    byId.set(a.question_id, a);
  }
  return { answers: byId, model };
}

// ---------------------------------------------------------------------------
// Combinação das 3 camadas
// ---------------------------------------------------------------------------

function buildSuggestion(
  q: Question,
  rev: EditorialItemResponse | undefined
): QuestionSuggestion | null {
  if (!rev || rev.status === "ok") return null;
  const s: QuestionSuggestion = {};
  if (rev.suggestion_prompt && rev.suggestion_prompt.trim() && rev.suggestion_prompt.trim() !== q.prompt) {
    s.prompt = rev.suggestion_prompt.trim();
  }
  if (
    Array.isArray(rev.suggestion_options) &&
    rev.suggestion_options.length === q.options.length &&
    JSON.stringify(rev.suggestion_options) !== JSON.stringify(q.options)
  ) {
    // Em true_false não permite alterar as opções fixas
    if (q.type === "multiple_choice") {
      s.options = rev.suggestion_options.map((o) => o.trim());
    }
  }
  if (
    typeof rev.suggestion_correct_index === "number" &&
    rev.suggestion_correct_index >= 0 &&
    rev.suggestion_correct_index < q.options.length &&
    rev.suggestion_correct_index !== q.correct_index
  ) {
    s.correct_index = rev.suggestion_correct_index;
  }
  if (
    rev.suggestion_verse_reference &&
    rev.suggestion_verse_reference.trim() &&
    rev.suggestion_verse_reference.trim() !== q.verse_reference
  ) {
    s.verse_reference = rev.suggestion_verse_reference.trim();
  }
  if (
    rev.suggestion_explanation &&
    rev.suggestion_explanation.trim() &&
    rev.suggestion_explanation.trim() !== q.explanation
  ) {
    s.explanation = rev.suggestion_explanation.trim();
  }
  return Object.keys(s).length > 0 ? s : null;
}

function maxStatus(a: AuditStatus, b: AuditStatus): AuditStatus {
  const rank: Record<AuditStatus, number> = { ok: 0, warn: 1, fail: 2 };
  return rank[a] >= rank[b] ? a : b;
}

function mergeAuditEntry(
  trailId: string,
  lesson: GeneratedLesson,
  q: Question,
  det: { flags: string[]; hardFail: boolean },
  edRev: EditorialItemResponse | undefined,
  edModel: string,
  blindItem: BlindAnswerItem | undefined,
  blindModel: string | null
): QuestionAuditEntry {
  const editorialStatus: AuditStatus = edRev?.status ?? "ok";
  let status: AuditStatus = editorialStatus;
  const criteriaSet = new Set<AuditCriterion>();

  for (const c of edRev?.criteria_violated ?? []) {
    if (VALID_CRITERIA.has(c as AuditCriterion)) {
      criteriaSet.add(c as AuditCriterion);
    }
  }

  const reasons: string[] = [];
  if (edRev?.reason?.trim() && editorialStatus !== "ok") {
    reasons.push(edRev.reason.trim());
  }

  if (det.flags.length > 0) {
    criteriaSet.add("deterministic_check");
    status = maxStatus(status, det.hardFail ? "fail" : "warn");
    reasons.push(`Checagem automática: ${det.flags.join(" ")}`);
  }

  let blindResult: BlindStudentResult | null = null;
  if (blindItem) {
    const matched = blindItem.chosen_index === q.correct_index;
    blindResult = {
      chosen_index: blindItem.chosen_index,
      confidence: blindItem.confidence,
      matched_official: matched,
      reason: blindItem.reason?.trim() || "",
    };

    if (!matched) {
      criteriaSet.add("blind_student_mismatch");
      status = maxStatus(status, "fail");
      const chosenOpt = q.options[blindItem.chosen_index] ?? `#${blindItem.chosen_index}`;
      const officialOpt = q.options[q.correct_index] ?? `#${q.correct_index}`;
      reasons.push(
        `Aluno cego escolheu "${chosenOpt}" (confiança: ${blindItem.confidence}) em vez do gabarito "${officialOpt}". Motivo: ${blindItem.reason}`
      );
    } else if (blindItem.confidence === "low") {
      criteriaSet.add("blind_student_mismatch");
      status = maxStatus(status, "warn");
      reasons.push(`Aluno cego acertou, mas com baixa confiança: ${blindItem.reason}`);
    }
  }

  return {
    question_id: q.id,
    trail_id: trailId,
    lesson_id: lesson.id,
    day_number: lesson.day_number,
    question_hash: computeQuestionHash(q),
    status,
    deterministic_flags: det.flags,
    editorial_status: editorialStatus,
    criteria_violated: Array.from(criteriaSet),
    reason: reasons.join(" | "),
    suggestion: buildSuggestion(q, edRev),
    blind_student: blindResult,
    model_editorial: edModel,
    model_blind: blindModel,
    audited_at: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// I/O de trilhas e relatório
// ---------------------------------------------------------------------------

function loadTrailById(trailId: string): TrailBundle | null {
  for (const dir of [DRAFTS_DIR, GENERATED_DIR]) {
    const filePath = path.join(dir, `${trailId}.json`);
    if (fs.existsSync(filePath)) {
      const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
      return TrailBundleSchema.parse(raw);
    }
  }
  return null;
}

function loadDraftTrailIds(): string[] {
  if (!fs.existsSync(DRAFTS_DIR)) return [];
  return fs
    .readdirSync(DRAFTS_DIR)
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.replace(/\.json$/, ""));
}

function loadAuditReport(): AuditReportFile {
  try {
    if (!fs.existsSync(REPORT_FILE)) {
      return { version: 1, updated_at: new Date().toISOString(), entries: {} };
    }
    const raw = JSON.parse(fs.readFileSync(REPORT_FILE, "utf8")) as Partial<AuditReportFile>;
    return {
      version: 1,
      updated_at: raw.updated_at || new Date().toISOString(),
      entries: raw.entries && typeof raw.entries === "object" ? raw.entries : {},
    };
  } catch {
    return { version: 1, updated_at: new Date().toISOString(), entries: {} };
  }
}

function saveAuditReport(report: AuditReportFile): void {
  report.updated_at = new Date().toISOString();
  fs.mkdirSync(path.dirname(REPORT_FILE), { recursive: true });
  fs.writeFileSync(REPORT_FILE, JSON.stringify(report, null, 2), "utf8");
}

// ---------------------------------------------------------------------------
// Modo Calibração (Fase 1)
// ---------------------------------------------------------------------------

async function runCalibration(
  ai: GoogleGenAI,
  editorialModels: string[],
  blindModels: string[],
  useBlind: boolean,
  rateDelayMs: number
) {
  console.log(`\n=============================================================`);
  console.log(`  FASE 1 · Calibração do Auditor por IA`);
  console.log(`  Editorial: ${editorialModels.join(" -> ")}`);
  if (useBlind) console.log(`  Aluno Cego: ${blindModels.join(" -> ")}`);
  console.log(`=============================================================\n`);

  const joao = loadTrailById("quem-e-jesus-joao");
  const advento = loadTrailById("advento-promessa-cumprida");
  if (!joao || !advento) {
    throw new Error("Trilhas aprovadas quem-e-jesus-joao e advento-promessa-cumprida são necessárias para calibração.");
  }

  // Seleciona 3 lições aprovadas (30 perguntas no total):
  // - João Dia 12 (contém joao-d12-q5 -> vamos reverter para versão original com bug de tradução)
  // - João Dia 13 (contém joao-d13-q5 -> vamos reverter para versão original com excesso de detalhe)
  // - Advento Dia 1 (vamos plantar 3 bugs sintéticos controlados: fidelidade, ambiguidade, tradução)
  const joaoD12 = structuredClone(joao.lessons.find((l) => l.day_number === 12)!);
  const joaoD13 = structuredClone(joao.lessons.find((l) => l.day_number === 13)!);
  const advD1 = structuredClone(advento.lessons.find((l) => l.day_number === 1)!);

  const plantedIds = new Map<string, string>();

  // Bug Real 1 (reconstruído): joao-d12-q5 -> "Ramos de plantas" (termo BLIVRE vs palmeiras)
  const q12 = joaoD12.questions.find((q) => q.id === "joao-d12-q5")!;
  q12.options[2] = "Ramos de plantas";
  plantedIds.set(q12.id, "Real #1: Variação de tradução (ramos de plantas vs palmeiras)");

  // Bug Real 2 (reconstruído): joao-d13-q5 -> "Satanás entrou nele e já era noite"
  const q13 = joaoD13.questions.find((q) => q.id === "joao-d13-q5")!;
  q13.options[0] = "Satanás entrou nele e já era noite";
  plantedIds.set(q13.id, "Real #2: Excesso de detalhe irrelevante ('e já era noite')");

  // Bug Sintético 3: Extrapolação factual fora do texto em Advento Dia 1 q1
  const qAdv1 = advD1.questions[0];
  if (qAdv1.type === "multiple_choice") {
    qAdv1.options[qAdv1.correct_index] = `${qAdv1.options[qAdv1.correct_index]}, conforme Jesus confirmou no Sermão do Monte`;
    plantedIds.set(qAdv1.id, "Sintético #3: Conhecimento externo fora da passagem");
  }

  // Bug Sintético 4: Referência de versículo fora do intervalo em Advento Dia 1 q2
  const qAdv2 = advD1.questions[1];
  qAdv2.verse_reference = `${advD1.passage.reference_label.split(":")[0]}:99`;
  plantedIds.set(qAdv2.id, "Sintético #4: Versículo fora do intervalo da lição");

  // Bug Sintético 5: Gabarito trocado / contradição factual em Advento Dia 1 (última true_false)
  const qAdvTf = advD1.questions.find((q) => q.type === "true_false")!;
  qAdvTf.correct_index = qAdvTf.correct_index === 0 ? 1 : 0;
  plantedIds.set(qAdvTf.id, "Sintético #5: Gabarito invertido em V/F");

  const testCases = [
    { trailId: joao.id, trailTitle: joao.title, lesson: joaoD12 },
    { trailId: joao.id, trailTitle: joao.title, lesson: joaoD13 },
    { trailId: advento.id, trailTitle: advento.title, lesson: advD1 },
  ];

  let plantedTotal = 0;
  let plantedCaught = 0;
  let cleanTotal = 0;
  let cleanFlagged = 0;

  for (let i = 0; i < testCases.length; i++) {
    const tc = testCases[i];
    console.log(`[${i + 1}/${testCases.length}] Auditando lote de calibração: ${tc.lesson.id} (${tc.lesson.questions.length} perguntas)...`);

    const ed = await runEditorialAuditLesson(
      ai,
      editorialModels,
      tc.trailTitle,
      tc.lesson,
      tc.lesson.questions
    );
    await sleep(rateDelayMs);

    let blind: { answers: Map<string, BlindAnswerItem>; model: string } | null = null;
    if (useBlind) {
      blind = await runBlindStudentLesson(ai, blindModels, tc.lesson, tc.lesson.questions);
      if (i < testCases.length - 1) await sleep(rateDelayMs);
    }

    for (const q of tc.lesson.questions) {
      const det = runDeterministicChecks(tc.lesson, q);
      const entry = mergeAuditEntry(
        tc.trailId,
        tc.lesson,
        q,
        det,
        ed.reviews.get(q.id),
        ed.model,
        blind?.answers.get(q.id),
        blind?.model ?? null
      );

      const plantedDesc = plantedIds.get(q.id);
      if (plantedDesc) {
        plantedTotal++;
        const caught = entry.status !== "ok";
        if (caught) plantedCaught++;
        console.log(
          `  ${caught ? "✓ CAPTURADO" : "✗ ESCAPOU  "} [${entry.status.toUpperCase()}] ${q.id} — ${plantedDesc}`
        );
        if (entry.reason) console.log(`      Motivo IA: ${entry.reason}`);
        if (entry.suggestion) console.log(`      Sugestão:  ${JSON.stringify(entry.suggestion)}`);
      } else {
        cleanTotal++;
        if (entry.status !== "ok") {
          cleanFlagged++;
          console.log(`  ⚠ ALERTA EM APROVADA [${entry.status.toUpperCase()}] ${q.id} (${entry.criteria_violated.join(", ")})`);
          console.log(`      Pergunta:  ${q.prompt}`);
          console.log(`      Motivo IA: ${entry.reason}`);
          if (entry.suggestion) console.log(`      Sugestão:  ${JSON.stringify(entry.suggestion)}`);
        }
      }
    }
  }

  const recallPct = Math.round((plantedCaught / plantedTotal) * 100);
  const fpPct = Math.round((cleanFlagged / cleanTotal) * 100);
  console.log(`\n=============================================================`);
  console.log(`  RESUMO DA CALIBRAÇÃO`);
  console.log(`  Captura de bugs plantados (Recall): ${plantedCaught}/${plantedTotal} (${recallPct}%)`);
  console.log(`  Alertas em aprovadas (Ruído/FP):    ${cleanFlagged}/${cleanTotal} (${fpPct}%)`);
  console.log(`=============================================================\n`);
}

// ---------------------------------------------------------------------------
// Auditoria normal (piloto ou completa)
// ---------------------------------------------------------------------------

async function auditLessons(
  ai: GoogleGenAI,
  editorialModels: string[],
  blindModels: string[],
  targets: Array<{ trail: TrailBundle; lessons: GeneratedLesson[] }>,
  options: { skipAudited: boolean; useBlind: boolean; rateDelayMs: number }
) {
  const report = loadAuditReport();
  let totalQuestions = 0;
  let skippedQuestions = 0;
  let countOk = 0;
  let countWarn = 0;
  let countFail = 0;

  const flaggedEntries: Array<{ entry: QuestionAuditEntry; question: Question; reference: string }> = [];

  for (const target of targets) {
    const { trail, lessons } = target;
    console.log(`\n=== Trilha: ${trail.title} (${trail.id}) · ${lessons.length} lição(ões) ===`);

    for (let lIdx = 0; lIdx < lessons.length; lIdx++) {
      const lesson = lessons[lIdx];
      totalQuestions += lesson.questions.length;

      const toAudit: Question[] = [];
      for (const q of lesson.questions) {
        const key = `${trail.id}::${q.id}`;
        const existing = report.entries[key];
        const hash = computeQuestionHash(q);
        if (options.skipAudited && existing && existing.question_hash === hash) {
          skippedQuestions++;
          if (existing.status === "ok") countOk++;
          else if (existing.status === "warn") countWarn++;
          else countFail++;
        } else {
          toAudit.push(q);
        }
      }

      if (toAudit.length === 0) {
        console.log(`  [Dia ${lesson.day_number}] Pulado (todas as ${lesson.questions.length} já auditadas sem alteração).`);
        continue;
      }

      process.stdout.write(
        `  [Dia ${lesson.day_number}/${trail.lessons.length}] ${lesson.passage.reference_label} (${toAudit.length} perguntas)... `
      );

      const ed = await runEditorialAuditLesson(ai, editorialModels, trail.title, lesson, toAudit);
      await sleep(options.rateDelayMs);

      let blind: { answers: Map<string, BlindAnswerItem>; model: string } | null = null;
      if (options.useBlind) {
        blind = await runBlindStudentLesson(ai, blindModels, lesson, toAudit);
        await sleep(options.rateDelayMs);
      }

      let lOk = 0;
      let lWarn = 0;
      let lFail = 0;

      for (const q of toAudit) {
        const det = runDeterministicChecks(lesson, q);
        const entry = mergeAuditEntry(
          trail.id,
          lesson,
          q,
          det,
          ed.reviews.get(q.id),
          ed.model,
          blind?.answers.get(q.id),
          blind?.model ?? null
        );
        report.entries[`${trail.id}::${q.id}`] = entry;

        if (entry.status === "ok") {
          lOk++;
          countOk++;
        } else if (entry.status === "warn") {
          lWarn++;
          countWarn++;
          flaggedEntries.push({ entry, question: q, reference: lesson.passage.reference_label });
        } else {
          lFail++;
          countFail++;
          flaggedEntries.push({ entry, question: q, reference: lesson.passage.reference_label });
        }
      }

      saveAuditReport(report);
      console.log(`OK: ${lOk} | Avisos: ${lWarn} | Falhas: ${lFail} [${ed.model}]`);
    }
  }

  console.log(`\n=============================================================`);
  console.log(`  AUDITORIA CONCLUÍDA`);
  console.log(`  Total avaliadas: ${totalQuestions} (puladas: ${skippedQuestions})`);
  console.log(`  ✓ OK:     ${countOk}`);
  console.log(`  ⚠ Avisos: ${countWarn}`);
  console.log(`  ✕ Falhas: ${countFail}`);
  console.log(`  Relatório salvo em: ${REPORT_FILE}`);
  console.log(`=============================================================`);

  if (flaggedEntries.length > 0) {
    console.log(`\n--- DETALHE DOS ALERTAS (${flaggedEntries.length}) ---`);
    for (const { entry, question } of flaggedEntries) {
      console.log(
        `\n[${entry.status.toUpperCase()}] ${entry.trail_id} · Dia ${entry.day_number} · ${entry.question_id} (${entry.criteria_violated.join(", ")})`
      );
      console.log(`  Pergunta: ${question.prompt}`);
      console.log(`  Gabarito: ${question.options[question.correct_index]} (${question.verse_reference})`);
      console.log(`  Motivo:   ${entry.reason}`);
      if (entry.suggestion) {
        console.log(`  Sugestão: ${JSON.stringify(entry.suggestion)}`);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// CLI entrypoint
// ---------------------------------------------------------------------------

function parseArgs() {
  const args = process.argv.slice(2);
  const calibrate = args.includes("--calibrate");
  const pilot = args.includes("--pilot");
  const allDrafts = args.includes("--all-drafts");
  const skipAudited = args.includes("--skip-audited");
  const noBlind = args.includes("--no-blind");
  const listModels = args.includes("--list-models");

  const dayFlagIdx = args.indexOf("--day");
  const dayFilter =
    dayFlagIdx !== -1 && args[dayFlagIdx + 1]
      ? Number.parseInt(args[dayFlagIdx + 1], 10)
      : null;

  const modelFlagIdx = args.indexOf("--model");
  const modelOverride =
    modelFlagIdx !== -1 && args[modelFlagIdx + 1] ? args[modelFlagIdx + 1] : null;

  const trailId = args.find(
    (a, idx) =>
      !a.startsWith("--") &&
      idx !== dayFlagIdx + 1 &&
      idx !== modelFlagIdx + 1
  );

  return {
    calibrate,
    pilot,
    allDrafts,
    skipAudited,
    noBlind,
    listModels,
    dayFilter,
    modelOverride,
    trailId,
  };
}

async function main() {
  const opts = parseArgs();

  if (!process.env.GEMINI_API_KEY) {
    console.error("Erro: GEMINI_API_KEY não configurada em tools/content-pipeline/.env");
    process.exit(1);
  }

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

  if (opts.listModels) {
    console.log("Modelos disponíveis para esta GEMINI_API_KEY:");
    const pager = await ai.models.list();
    for await (const m of pager) {
      if (m.name?.includes("gemini")) {
        console.log(` - ${m.name.replace(/^models\//, "")} (${m.displayName || ""})`);
      }
    }
    return;
  }

  // Modelos gratuitos rápidos e confiáveis primeiro (usando modelos distintos no Editorial e Aluno Cego quando possível)
  const envEditorial = process.env.GEMINI_AUDIT_MODEL;
  const editorialModels = Array.from(
    new Set(
      [
        opts.modelOverride,
        envEditorial,
        "gemini-3.1-flash-lite",
        "gemini-3.5-flash-lite",
        "gemini-3.5-flash",
      ].filter((m): m is string => Boolean(m))
    )
  );

  const blindModels = Array.from(
    new Set(
      [
        opts.modelOverride,
        process.env.GEMINI_BLIND_MODEL,
        "gemini-3.5-flash-lite",
        "gemini-3.1-flash-lite",
      ].filter((m): m is string => Boolean(m))
    )
  );

  const rateDelayMs = Number.parseInt(process.env.RATE_LIMIT_DELAY_MS || "4500", 10);

  if (opts.calibrate) {
    await runCalibration(ai, editorialModels, blindModels, !opts.noBlind, rateDelayMs);
    return;
  }

  if (opts.pilot) {
    const atos = loadTrailById("atos-jesus-na-igreja");
    const prov = loadTrailById("proverbios-sabedoria-diaria");
    const targets: Array<{ trail: TrailBundle; lessons: GeneratedLesson[] }> = [];
    if (atos) {
      targets.push({
        trail: atos,
        lessons: atos.lessons.filter((l) => [1, 14].includes(l.day_number)),
      });
    }
    if (prov) {
      targets.push({
        trail: prov,
        lessons: prov.lessons.filter((l) => [1, 15, 31].includes(l.day_number)),
      });
    }
    if (targets.length === 0) {
      console.error("Nenhuma trilha de rascunho encontrada para piloto.");
      process.exit(1);
    }
    await auditLessons(ai, editorialModels, blindModels, targets, {
      skipAudited: opts.skipAudited,
      useBlind: !opts.noBlind,
      rateDelayMs,
    });
    return;
  }

  const trailIds = opts.allDrafts
    ? loadDraftTrailIds()
    : opts.trailId
    ? [opts.trailId]
    : [];

  if (trailIds.length === 0) {
    console.error("Uso:");
    console.error("  npm run audit -- --calibrate                 (Fase 1: calibração nas aprovadas + bugs)");
    console.error("  npm run audit -- --pilot                     (Fase 2: piloto em 2 dias Atos + 3 dias Provérbios)");
    console.error("  npm run audit -- --all-drafts --skip-audited (Fase 3: auditar todos os rascunhos)");
    console.error("  npm run audit -- <trail-id> [--day N] [--skip-audited] [--no-blind] [--model nome]");
    process.exit(1);
  }

  const targets: Array<{ trail: TrailBundle; lessons: GeneratedLesson[] }> = [];
  for (const id of trailIds) {
    const trail = loadTrailById(id);
    if (!trail) {
      console.error(`Trilha não encontrada: ${id}`);
      process.exit(1);
    }
    const lessons =
      opts.dayFilter !== null
        ? trail.lessons.filter((l) => l.day_number === opts.dayFilter)
        : trail.lessons;
    targets.push({ trail, lessons });
  }

  await auditLessons(ai, editorialModels, blindModels, targets, {
    skipAudited: opts.skipAudited,
    useBlind: !opts.noBlind,
    rateDelayMs,
  });
}

main().catch((err) => {
  console.error("\nFalha na auditoria:", err);
  process.exit(1);
});
