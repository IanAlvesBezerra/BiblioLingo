import crypto from "node:crypto";
import type { Question } from "./schemas.js";

export type AuditStatus = "ok" | "warn" | "fail";

export type AuditCriterion =
  | "factual_fidelity"
  | "translation_independence"
  | "conciseness_focus"
  | "options_clarity"
  | "reference_explanation"
  | "blind_student_mismatch"
  | "deterministic_check";

export interface QuestionSuggestion {
  prompt?: string;
  options?: string[];
  correct_index?: number;
  verse_reference?: string;
  explanation?: string;
}

export interface BlindStudentResult {
  chosen_index: number;
  confidence: "high" | "medium" | "low";
  matched_official: boolean;
  reason: string;
}

export interface QuestionAuditEntry {
  question_id: string;
  trail_id: string;
  lesson_id: string;
  day_number: number;
  question_hash: string;
  status: AuditStatus;
  deterministic_flags: string[];
  editorial_status: AuditStatus;
  criteria_violated: AuditCriterion[];
  reason: string;
  suggestion: QuestionSuggestion | null;
  blind_student: BlindStudentResult | null;
  model_editorial: string;
  model_blind: string | null;
  audited_at: string;
}

export interface AuditReportFile {
  version: 1;
  updated_at: string;
  /** Chave: `${trailId}::${questionId}` */
  entries: Record<string, QuestionAuditEntry>;
}

export function computeQuestionHash(q: Question): string {
  const payload = JSON.stringify({
    type: q.type,
    prompt: q.prompt,
    options: q.options,
    correct_index: q.correct_index,
    verse_reference: q.verse_reference,
    explanation: q.explanation,
  });
  return crypto.createHash("sha256").update(payload, "utf8").digest("hex").slice(0, 16);
}
