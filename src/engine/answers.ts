import type { SavedAnswer } from "../schemas/game.ts";
import { ANSWER_SCALE, type AnswerHistory } from "../types/game.ts";

/** API・学習データ共通: 回答ラベルをエンジンの数値に直す。 */
export function toAnswerHistory(answers: SavedAnswer[]): AnswerHistory[] {
  return answers.map((a) => ({ questionId: a.questionId, answer: ANSWER_SCALE[a.answer] }));
}

export interface AnswerProblem {
  kind: "unknown_question" | "duplicate_question";
  questionId: string;
}

/** 知らない questionId と重複を、出てきた順にすべて返す。 */
export function findAnswerProblems(answers: SavedAnswer[], questionIds: Set<string>): AnswerProblem[] {
  const problems: AnswerProblem[] = [];
  const seen = new Set<string>();
  for (const { questionId } of answers) {
    if (!questionIds.has(questionId)) problems.push({ kind: "unknown_question", questionId });
    else if (seen.has(questionId)) problems.push({ kind: "duplicate_question", questionId });
    seen.add(questionId);
  }
  return problems;
}
