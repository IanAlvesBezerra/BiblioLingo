import { z } from "zod";

export const QUESTIONS_PER_LESSON = 10;

function hexLuminance(hex: string): number {
  const clean = hex.replace("#", "");
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

const LightThemeColorSchema = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Deve ser uma cor hexadecimal #RRGGBB.")
  .refine(
    (hex) => hexLuminance(hex) < 0.52,
    "theme_color (modo claro) está muito clara para o texto claro (#FBF8F2) no banner. Escolha um tom mais escuro (luminância < 0.52)."
  );

const DarkThemeColorSchema = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Deve ser uma cor hexadecimal #RRGGBB.")
  .refine(
    (hex) => hexLuminance(hex) >= 0.48,
    "theme_color_dark (modo escuro) está muito escura para o texto escuro (#1A1512) no banner. Escolha um tom mais claro (luminância >= 0.48)."
  );

export const PassageRefSchema = z.object({
  book_code: z.string().min(3).max(3),
  chapter: z.number().int().positive(),
  verse_start: z.number().int().positive(),
  verse_end: z.number().int().positive(),
});

export const TrailPlanLessonSchema = z.object({
  id: z.string().min(1),
  day_number: z.number().int().positive(),
  title: z.string().min(3),
  estimated_minutes: z.number().int().min(3).max(30),
  context_intro: z.string().min(10),
  passage: PassageRefSchema,
});

export const TrailPlanSchema = z.object({
  id: z.string().min(1),
  version: z.number().int().positive(),
  min_app_version: z.string().regex(/^\d+\.\d+\.\d+$/).default("1.0.0"),
  category: z.enum(["main_path", "seasonal"]),
  order_in_main_path: z.number().int().positive().nullable(),
  title: z.string().min(3),
  subtitle: z.string().min(5),
  season_start_mmdd: z.string().regex(/^\d{2}-\d{2}$/).nullable(),
  season_end_mmdd: z.string().regex(/^\d{2}-\d{2}$/).nullable(),
  available_from_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  theme_color: LightThemeColorSchema,
  theme_color_dark: DarkThemeColorSchema,
  lessons: z.array(TrailPlanLessonSchema).min(1),
});

export const VerseSchema = z.object({
  number: z.number().int().positive(),
  text: z.string().min(1),
});

export const QuestionSchema = z
  .discriminatedUnion("type", [
    z.object({
      id: z.string().min(1),
      type: z.literal("multiple_choice"),
      prompt: z.string().min(10),
      options: z.array(z.string().min(1)).length(4),
      correct_index: z.number().int().min(0).max(3),
      verse_reference: z.string().min(3),
      explanation: z.string().min(10),
    }),
    z.object({
      id: z.string().min(1),
      type: z.literal("true_false"),
      prompt: z.string().min(10),
      options: z.tuple([z.literal("Verdadeiro"), z.literal("Falso")]),
      correct_index: z.number().int().min(0).max(1),
      verse_reference: z.string().min(3),
      explanation: z.string().min(10),
    }),
  ]);

export const LessonNotificationsSchema = z.object({
  daily_title: z.string().min(8).max(80),
  daily_body: z.string().min(15).max(160),
  reengage_title: z.string().min(8).max(80),
  reengage_body: z.string().min(15).max(160),
});

export const GeneratedLessonSchema = z.object({
  id: z.string().min(1),
  day_number: z.number().int().positive(),
  title: z.string().min(3),
  estimated_minutes: z.number().int().min(3).max(30),
  context_intro: z.string().min(10),
  christ_connection: z.string().min(15),
  notifications: LessonNotificationsSchema.optional(),
  passage: z.object({
    translation_id: z.string().min(1),
    reference_label: z.string().min(3),
    book_code: z.string().min(3).max(3),
    chapter: z.number().int().positive(),
    verse_start: z.number().int().positive(),
    verse_end: z.number().int().positive(),
    verses: z.array(VerseSchema).min(1),
  }),
  questions: z.array(QuestionSchema).length(QUESTIONS_PER_LESSON),
});

export const TrailBundleSchema = z.object({
  id: z.string().min(1),
  version: z.number().int().positive(),
  min_app_version: z.string().regex(/^\d+\.\d+\.\d+$/).default("1.0.0"),
  category: z.enum(["main_path", "seasonal"]),
  order_in_main_path: z.number().int().positive().nullable(),
  title: z.string().min(3),
  subtitle: z.string().min(5),
  season_start_mmdd: z.string().regex(/^\d{2}-\d{2}$/).nullable(),
  season_end_mmdd: z.string().regex(/^\d{2}-\d{2}$/).nullable(),
  available_from_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  theme_color: LightThemeColorSchema,
  theme_color_dark: DarkThemeColorSchema,
  review_status: z.enum(["draft", "approved"]),
  lessons: z.array(GeneratedLessonSchema).min(1),
});

export type TrailPlan = z.infer<typeof TrailPlanSchema>;
export type TrailBundle = z.infer<typeof TrailBundleSchema>;
export type GeneratedLesson = z.infer<typeof GeneratedLessonSchema>;
export type Question = z.infer<typeof QuestionSchema>;

export interface BibleDatabase {
  translation_id: string;
  name: string;
  license: string;
  attribution: string;
  source_url: string;
  books: Record<string, Record<string, Record<string, string>>>;
}
