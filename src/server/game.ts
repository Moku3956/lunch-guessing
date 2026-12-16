import { QUESTIONS } from "../data/dishes.ts";
import { getDishes } from "./model.ts";
import { MAX_QUESTIONS, stepGame } from "../engine/akinator.ts";
import { ANSWER_SCALE, type AnswerHistory } from "../types/game.ts";
import type { GameStore } from "./store/game-store.ts";
import {
  stepRequestSchema,
  type ErrorCode,
  type ErrorResponse,
  type StepResponse,
} from "../schemas/game.ts";

export interface PlayStepOutput {
  status: 200 | 400;
  body: StepResponse | ErrorResponse;
}

/** 400 エラーのレスポンスを組み立てる。エラーボディの形はここだけで作る。 */
export function fail(code: ErrorCode, message: string): PlayStepOutput {
  return { status: 400, body: { error: { code, message } } };
}

/**
 * リクエストボディ（未検証）を受け取り、ステータスコードとレスポンスボディを返す。
 * ゲームのロジックはすべてここにある。HTTP には依存しない。
 */
export async function playStep(rawBody: unknown, store: GameStore): Promise<PlayStepOutput> {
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
    answer: ANSWER_SCALE[a.answer],
  }));
  const result = stepGame(getDishes(), QUESTIONS, history);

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

  const dishes = result.topDishes.map((r) => ({
    id: r.dish.id,
    name: r.dish.name,
    match: r.matchRate,
  }));

  let gameId: string | null = null;
  try {
    gameId = await store.saveGame({
      answers,
      resultDishIds: dishes.map((d) => d.id),
      isRandomPick: result.isRandomPick,
    });
  } catch (error) {
    console.error("failed to save Game", error);
  }

  return {
    status: 200,
    body: {
      type: "result",
      gameId,
      isRandomPick: result.isRandomPick,
      dishes,
    },
  };
}
