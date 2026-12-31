import type { FeedbackQuestion } from "./questions";

export const MAX_COMMENT_LENGTH = 2000;

export type ParsedAnswer = { assignmentId: string; number: number; rating: number; comment: string | null };

/** Validates raw form answers (keyed `${questionNumber}_${assignmentId}`) and converts them to stored marks. */
export function parseAnswers(questions: FeedbackQuestion[], assignmentIds: string[], answers: Record<string, unknown>): { error: string } | { rows: ParsedAnswer[] } {
  const rows: ParsedAnswer[] = [];
  for (const question of questions) for (const assignmentId of assignmentIds) {
    const value = String(answers[`${question.number}_${assignmentId}`] ?? "").trim();
    if (!value) {
      if (question.required) return { error: "Please complete every required answer before submitting." };
      continue;
    }
    if (question.type === "yesno" && !/^(yes|no)$/i.test(value)) return { error: "An invalid Yes or No response was received." };
    if (question.type === "likert" && !/^[1-5]$/.test(value)) return { error: "Statement ratings must be between 1 and 5." };
    if (question.type === "rating" && !/^([1-9]|10)$/.test(value)) return { error: "The overall rating must be between 1 and 10." };
    if (question.type === "text" && value.length > MAX_COMMENT_LENGTH) return { error: `Comments cannot exceed ${MAX_COMMENT_LENGTH} characters.` };
    const rating = question.type === "text" ? 0 : question.type === "yesno" ? (value.toLowerCase() === "yes" ? 1 : 0) : Number(value);
    rows.push({ assignmentId, number: Number(question.number), rating, comment: question.type === "text" ? value : null });
  }
  return { rows };
}
