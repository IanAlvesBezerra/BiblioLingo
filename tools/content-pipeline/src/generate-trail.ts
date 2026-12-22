import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI, Type } from "@google/genai";
import { formatPassageLabel } from "./books.js";
import {
  QUESTIONS_PER_LESSON,
  TrailBundleSchema,
  TrailPlanSchema,
  type BibleDatabase,
  type GeneratedLesson,
  type Question,
  type TrailBundle,
} from "./schemas.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../..");
const BIBLE_PATH = path.join(REPO_ROOT, "content", "bible", "blivre.json");
const PLANS_DIR = path.join(REPO_ROOT, "content", "plans");
const DRAFTS_DIR = path.join(REPO_ROOT, "content", "drafts");
const GENERATED_DIR = path.join(REPO_ROOT, "content", "generated");

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseArgs() {
  const args = process.argv.slice(2);
  const trailId = args.find((a) => !a.startsWith("--"));
  const dayFlagIdx = args.indexOf("--day");
  const dayFilter =
    dayFlagIdx !== -1 && args[dayFlagIdx + 1]
      ? Number.parseInt(args[dayFlagIdx + 1], 10)
      : null;
  const skipExisting = args.includes("--skip-existing");

  if (!trailId) {
    console.error("Uso: npm run generate -- <trail-id> [--day <numero>] [--skip-existing]");
    console.error("Exemplo: npm run generate -- quem-e-jesus-joao --skip-existing");
    process.exit(1);
  }
  return { trailId, dayFilter, skipExisting };
}

function cleanVerseText(text: string): string {
  // Remove colchetes de notas do VPL da BLIVRE (ex.: "[veio ]" -> "veio") e normaliza espaços
  return text
    .replace(/\[\s*([^\]]*?)\s*\]/g, "$1")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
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
    msg.includes("RESOURCE_EXHAUSTED")
  );
}

function isFallbackEligibleError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number })?.status;
  return isRetryableApiError(err) || status === 404 || msg.includes("NOT_FOUND");
}

async function withRetryAndFallback<T>(
  label: string,
  models: string[],
  fn: (model: string) => Promise<T>
): Promise<T> {
  const backoffMs = [4000, 10000, 20000];
  let lastErr: unknown;

  for (let mIdx = 0; mIdx < models.length; mIdx++) {
    const activeModel = models[mIdx];
    for (let attempt = 0; attempt <= backoffMs.length; attempt++) {
      try {
        return await fn(activeModel);
      } catch (err) {
        lastErr = err;
        if (!isFallbackEligibleError(err)) {
          throw err;
        }
        const isNotFound =
          (err as { status?: number })?.status === 404 ||
          (err instanceof Error && err.message.includes("NOT_FOUND"));
        if (isNotFound || attempt === backoffMs.length) {
          if (mIdx < models.length - 1) {
            console.warn(
              `  [Fallback] ${activeModel} indisponível em ${label}. Tentando ${models[mIdx + 1]}...`
            );
          }
          break;
        }
        const wait = backoffMs[attempt];
        console.warn(
          `  [Retry ${attempt + 1}/${backoffMs.length}] ${activeModel} ocupada (503/429) em ${label}. Aguardando ${wait / 1000}s...`
        );
        await sleep(wait);
      }
    }
  }
  throw lastErr ?? new Error("Retry exaurido.");
}

function extractVerses(
  bible: BibleDatabase,
  bookCode: string,
  chapter: number,
  verseStart: number,
  verseEnd: number
): Array<{ number: number; text: string }> {
  const chapterObj = bible.books[bookCode]?.[String(chapter)];
  if (!chapterObj) {
    throw new Error(`Capítulo não encontrado na base BLIVRE: ${bookCode} ${chapter}`);
  }

  const verses: Array<{ number: number; text: string }> = [];
  for (let v = verseStart; v <= verseEnd; v++) {
    const text = chapterObj[String(v)];
    if (text) {
      verses.push({ number: v, text: cleanVerseText(text) });
    }
  }

  if (verses.length === 0) {
    throw new Error(
      `Nenhum versículo encontrado para ${bookCode} ${chapter}:${verseStart}-${verseEnd}`
    );
  }
  return verses;
}

interface GeminiQuizResponse {
  christ_connection: string;
  notifications: {
    daily_title: string;
    daily_body: string;
    reengage_title: string;
    reengage_body: string;
  };
  questions: Array<{
    type: "multiple_choice" | "true_false";
    prompt: string;
    options: string[];
    correct_index: number;
    verse_reference: string;
    explanation: string;
  }>;
}

async function generateLessonQuiz(
  ai: GoogleGenAI,
  model: string,
  trailTitle: string,
  lessonTitle: string,
  contextIntro: string,
  referenceLabel: string,
  verses: Array<{ number: number; text: string }>
): Promise<GeminiQuizResponse> {
  const formattedPassage = verses.map((v) => `${v.number}. ${v.text}`).join("\n");

  const prompt = `Você é um editor bíblico cristão responsável por criar perguntas de compreensão para o aplicativo BiblioLingo.
O propósito central do aplicativo é ajudar o leitor a criar o hábito diário de leitura da Bíblia e perceber como TODA a Escritura aponta para Cristo, direta ou indiretamente.

Trilha: "${trailTitle}"
Lição: "${lessonTitle}"
Contexto introdutório dado ao leitor: "${contextIntro}"
Passagem bíblica (${referenceLabel}):
"""
${formattedPassage}
"""

TAREFA:
1. Escreva uma nota curta "christ_connection" (1 a 2 frases claras em português do Brasil) explicando como esta passagem revela quem Jesus é ou aponta para Cristo.
2. Crie um objeto "notifications" com 2 pares de mensagens curtas, acolhedoras e magnéticas (estilo curiosidade aberta, sem culpa/agressividade) para atrair o leitor a abrir esta leitura específica:
   - "daily_title" (até 60 caracteres, pode começar com 1 emoji discreto como 📖) e "daily_body" (até 120 caracteres): convite principal do dia despertando curiosidade sobre esta passagem.
   - "reengage_title" (até 60 caracteres, ex.: com ✝️) e "reengage_body" (até 120 caracteres): convite gentil focado em Cristo caso o leitor esteja há alguns dias sem abrir o app.
3. Crie EXATAMENTE ${QUESTIONS_PER_LESSON} perguntas de compreensão baseadas EXCLUSIVAMENTE na passagem bíblica fornecida acima:
   - Crie 7 perguntas do tipo "multiple_choice" (cada uma com EXATAMENTE 4 alternativas plausíveis, sem alternativas absurdas/cômicas, apenas 1 correta).
   - Crie 3 perguntas do tipo "true_false" (com options EXATAMENTE ["Verdadeiro", "Falso"] e correct_index 0 para Verdadeiro ou 1 para Falso).

REGRAS OBRIGATÓRIAS:
- PROIBIDO criar perguntas de completar lacunas ou que dependam de palavras literais exatas que mudem entre traduções bíblicas (o leitor pode ler na BLIVRE no app ou em NVI/ARA/ARC/NTLH). Quando um objeto ou termo variar entre traduções comuns (ex.: "ramos de plantas" vs. "ramos de palmeiras"), use uma formulação abrangente ou foque no fato/ensinamento central.
- PROIBIDO cobrar conhecimento externo que não esteja no texto fornecido ou inverter a ordem cronológica dos acontecimentos.
- PROIBIDO incluir detalhes acessórios/irrelevantes na alternativa correta ou em afirmações de V/F (ex.: acrescentar "e já era noite" quando o foco da pergunta é outro). Cada alternativa deve ser concisa e ter tamanho parecido com os distratores para não entregar o gabarito.
- PROIBIDO perguntar números de versículos.
- Distribua as 10 perguntas ao longo de toda a passagem (início, meio e fim).
- Varie o índice correto (correct_index) entre 0, 1, 2 e 3 nas perguntas de múltipla escolha.
- Cada pergunta deve incluir "verse_reference" dentro do intervalo exato da passagem (ex: "${referenceLabel.split(":")[0]}:14") e "explanation" curta (1 a 2 frases) confirmando a resposta com base no texto.
- Responda em português do Brasil natural, claro e respeitoso.`;

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      temperature: 0.4,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          christ_connection: {
            type: Type.STRING,
            description: "1 a 2 frases explicando como o texto aponta para Cristo.",
          },
          notifications: {
            type: Type.OBJECT,
            description: "Mensagens curtas de notificação sob medida para esta leitura.",
            properties: {
              daily_title: { type: Type.STRING },
              daily_body: { type: Type.STRING },
              reengage_title: { type: Type.STRING },
              reengage_body: { type: Type.STRING },
            },
            required: ["daily_title", "daily_body", "reengage_title", "reengage_body"],
          },
          questions: {
            type: Type.ARRAY,
            description: `Exatamente ${QUESTIONS_PER_LESSON} perguntas (7 multiple_choice e 3 true_false).`,
            items: {
              type: Type.OBJECT,
              properties: {
                type: {
                  type: Type.STRING,
                  enum: ["multiple_choice", "true_false"],
                },
                prompt: { type: Type.STRING },
                options: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                correct_index: { type: Type.INTEGER },
                verse_reference: { type: Type.STRING },
                explanation: { type: Type.STRING },
              },
              required: [
                "type",
                "prompt",
                "options",
                "correct_index",
                "verse_reference",
                "explanation",
              ],
            },
          },
        },
        required: ["christ_connection", "notifications", "questions"],
      },
    },
  });

  if (!response.text) {
    throw new Error("Resposta vazia da API Gemini.");
  }

  return JSON.parse(response.text) as GeminiQuizResponse;
}

async function main() {
  const { trailId, dayFilter, skipExisting } = parseArgs();

  if (!process.env.GEMINI_API_KEY) {
    console.error("Erro: GEMINI_API_KEY não configurada.");
    console.error("Copie .env.example para .env e adicione sua chave gratuita do Google AI Studio.");
    process.exit(1);
  }

  if (!fs.existsSync(BIBLE_PATH)) {
    console.error(`Base bíblica não encontrada em ${BIBLE_PATH}.`);
    console.error("Execute primeiro: npm run fetch-blivre");
    process.exit(1);
  }

  const planPath = path.join(PLANS_DIR, `${trailId}.json`);
  if (!fs.existsSync(planPath)) {
    console.error(`Plano de trilha não encontrado: ${planPath}`);
    process.exit(1);
  }

  const bible = JSON.parse(fs.readFileSync(BIBLE_PATH, "utf8")) as BibleDatabase;
  const plan = TrailPlanSchema.parse(JSON.parse(fs.readFileSync(planPath, "utf8")));

  fs.mkdirSync(DRAFTS_DIR, { recursive: true });
  const outputPath = path.join(DRAFTS_DIR, `${trailId}.json`);
  const approvedFallbackPath = path.join(GENERATED_DIR, `${trailId}.json`);

  // Preserva lições já geradas (lê primeiro de content/drafts e, se não existir, de content/generated)
  let existingLessonsById = new Map<string, GeneratedLesson>();
  const existingSourcePath = fs.existsSync(outputPath)
    ? outputPath
    : fs.existsSync(approvedFallbackPath)
    ? approvedFallbackPath
    : null;
  if (existingSourcePath) {
    const existingRaw = JSON.parse(fs.readFileSync(existingSourcePath, "utf8")) as Partial<TrailBundle>;
    if (Array.isArray(existingRaw.lessons)) {
      for (const l of existingRaw.lessons) {
        if (l && l.id) existingLessonsById.set(l.id, l);
      }
    }
  }

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const primaryModel = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const modelCandidates = Array.from(
    new Set([
      primaryModel,
      "gemini-3.5-flash",
      "gemini-3.1-flash-lite",
      primaryModel,
    ])
  );
  // Permite tentar o modelo principal novamente após fallback caso o pico de 503 tenha passado
  const fallbackChain = [primaryModel, "gemini-3.5-flash", "gemini-3.1-flash-lite", primaryModel];
  void modelCandidates;
  const delayMs = Number.parseInt(process.env.RATE_LIMIT_DELAY_MS || "5500", 10);

  const lessonsToProcess = plan.lessons.filter((l) => {
    if (dayFilter !== null && l.day_number !== dayFilter) return false;
    if (skipExisting && existingLessonsById.has(l.id)) return false;
    return true;
  });

  if (lessonsToProcess.length === 0) {
    if (skipExisting) {
      console.log(`Todas as lições de "${plan.title}" já foram geradas em ${outputPath}.`);
      return;
    }
    throw new Error(`Dia ${dayFilter} não encontrado no plano ${trailId}.`);
  }

  console.log(
    `Gerando ${lessonsToProcess.length} lição(ões) para "${plan.title}" usando ${primaryModel} (fallback: ${modelCandidates.slice(1).join(", ")})...`
  );

  const persistProgress = () => {
    const orderedLessons = plan.lessons
      .map((lp) => existingLessonsById.get(lp.id))
      .filter((l): l is GeneratedLesson => Boolean(l));

    const bundle: TrailBundle = TrailBundleSchema.parse({
      id: plan.id,
      version: plan.version,
      category: plan.category,
      order_in_main_path: plan.order_in_main_path,
      title: plan.title,
      subtitle: plan.subtitle,
      season_start_mmdd: plan.season_start_mmdd,
      season_end_mmdd: plan.season_end_mmdd,
      available_from_date: plan.available_from_date ?? null,
      theme_color: plan.theme_color,
      theme_color_dark: plan.theme_color_dark,
      review_status: "draft",
      lessons: orderedLessons,
    });
    fs.writeFileSync(outputPath, JSON.stringify(bundle, null, 2), "utf8");
  };

  for (let i = 0; i < lessonsToProcess.length; i++) {
    const lessonPlan = lessonsToProcess[i];
    const { book_code, chapter, verse_start, verse_end } = lessonPlan.passage;
    const referenceLabel = formatPassageLabel(book_code, chapter, verse_start, verse_end);
    const verses = extractVerses(bible, book_code, chapter, verse_start, verse_end);

    console.log(
      `[Dia ${lessonPlan.day_number}] ${lessonPlan.title} (${referenceLabel} — ${verses.length} versículos)...`
    );

    const generated = await withRetryAndFallback(
      `Dia ${lessonPlan.day_number}`,
      fallbackChain,
      (activeModel) =>
        generateLessonQuiz(
          ai,
          activeModel,
          plan.title,
          lessonPlan.title,
          lessonPlan.context_intro,
          referenceLabel,
          verses
        )
    );

    const normalizedQuestions: Question[] = generated.questions.map((q, idx) => {
      const id = `${lessonPlan.id}-q${idx + 1}`;
      if (q.type === "true_false") {
        return {
          id,
          type: "true_false",
          prompt: q.prompt.trim(),
          options: ["Verdadeiro", "Falso"],
          correct_index: q.correct_index === 0 ? 0 : 1,
          verse_reference: q.verse_reference.trim(),
          explanation: q.explanation.trim(),
        };
      }
      return {
        id,
        type: "multiple_choice",
        prompt: q.prompt.trim(),
        options: q.options.map((o) => o.trim()),
        correct_index: q.correct_index,
        verse_reference: q.verse_reference.trim(),
        explanation: q.explanation.trim(),
      };
    });

    const lessonObj: GeneratedLesson = {
      id: lessonPlan.id,
      day_number: lessonPlan.day_number,
      title: lessonPlan.title,
      estimated_minutes: lessonPlan.estimated_minutes,
      context_intro: lessonPlan.context_intro,
      christ_connection: generated.christ_connection.trim(),
      notifications: {
        daily_title: generated.notifications.daily_title.trim(),
        daily_body: generated.notifications.daily_body.trim(),
        reengage_title: generated.notifications.reengage_title.trim(),
        reengage_body: generated.notifications.reengage_body.trim(),
      },
      passage: {
        translation_id: bible.translation_id,
        reference_label: referenceLabel,
        book_code,
        chapter,
        verse_start,
        verse_end,
        verses,
      },
      questions: normalizedQuestions,
    };

    existingLessonsById.set(lessonObj.id, lessonObj);
    persistProgress();
    console.log(`  ✓ Dia ${lessonPlan.day_number} salvo em ${outputPath}`);

    if (i < lessonsToProcess.length - 1 && delayMs > 0) {
      await sleep(delayMs);
    }
  }

  console.log(`\nRascunho completo salvo e validado com Zod em:\n${outputPath}`);
  console.log(
    `Revise e aprove pelo painel (npm run review) — ao aprovar, o arquivo é movido para content/generated/ pronto para build-bundles e git commit.`
  );
}

main().catch((err) => {
  console.error("Erro na geração da trilha:", err);
  process.exit(1);
});
