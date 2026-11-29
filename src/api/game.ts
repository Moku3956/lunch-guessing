import { DISHES, QUESTIONS } from "../data/dishes.ts";
import { MAX_QUESTIONS, stepGame } from "../engine/akinator.ts";
import type { AnswerHistory, AnswerValue } from "../types/game.ts";
import {
  stepRequestSchema,
  type AnswerLabel,
  type ErrorCode,
  type ErrorResponse,
  type StepResponse,
} from "./game-schema.ts";

export interface PlayStepOutput {
  status: 200 | 400;
  body: StepResponse | ErrorResponse;
}

// 回答ラベルからエンジンの数値スケールへの変換（サーバー内だけで使う）
const ANSWER_VALUES: Record<AnswerLabel, AnswerValue> = {
  yes: 1.0,
  probably: 0.5,
  neither: 0.0,
  probably_not: -0.5,
  no: -1.0,
};

function fail(code: ErrorCode, message: string): PlayStepOutput {
  return { status: 400, body: { error: { code, message } } };
}

/**
 * リクエストボディ（未検証）を受け取り、ステータスコードとレスポンスボディを返す。
 * ゲームのロジックはすべてここにある。HTTP には依存しない。
 */
export function playStep(rawBody: unknown): PlayStepOutput {
  const parsed = stepRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    const message = parsed.error.issues
      .map((i) => `${i.path.join(".") || "body"}: ${i.message}`)
      .join("; ");
    return fail("invalid_request", message);
  }
  const { answers } = parsed.data;

  if (answers.length > MAX_QUESTIONS) {
    return fail("too_many_answers", `answers must have at most ${MAX_QUESTIONS} items`);
  }

  const knownIds = new Set(QUESTIONS.map((q) => q.id));
  const seen = new Set<string>();
  for (const { questionId } of answers) {
    if (!knownIds.has(questionId)) {
      return fail("unknown_question", `unknown questionId: ${questionId}`);
    }
    if (seen.has(questionId)) {
      return fail("duplicate_question", `questionId appears more than once: ${questionId}`);
    }
    seen.add(questionId);
  }

  const history: AnswerHistory[] = answers.map((a) => ({
    questionId: a.questionId,
    answer: ANSWER_VALUES[a.answer],
  }));
  const result = stepGame(DISHES, QUESTIONS, history);

  if (!result.isFinished && result.nextQuestion) {
    return {
      status: 200,
      body: {
        type: "question",
        question: { id: result.nextQuestion.id, text: result.nextQuestion.text },
        maxQuestions: MAX_QUESTIONS,
      },
    };
  }

  return {
    status: 200,
    body: {
      type: "result",
      isRandomPick: result.isRandomPick,
      dishes: result.topDishes.map((r) => ({
        id: r.dish.id,
        name: r.dish.name,
        match: r.matchRate,
      })),
    },
  };
}
