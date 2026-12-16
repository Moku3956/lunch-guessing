import { QUESTIONS } from "../data/dishes.ts";
import { getDishes } from "./model.ts";
import { MAX_QUESTIONS, stepGame } from "../engine/akinator.ts";
import { ANSWER_SCALE, type AnswerHistory } from "../types/game.ts";
import type { GameStore } from "./store/game-store.ts";
import {
  choiceRequestSchema,
  stepRequestSchema,
  type ErrorCode,
  type ErrorResponse,
  type StepResponse,
} from "../schemas/game.ts";


export interface ErrorOutput {
  status: 400 | 404 | 409;
  body: ErrorResponse;
}

/** エラーのレスポンスを組み立てる。エラーボディの形はここだけで作る。 */
export function fail(
  code: ErrorCode,
  message: string,
  status: ErrorOutput["status"] = 400,
): ErrorOutput {
  return { status, body: { error: { code, message } } };
}

function describeIssues(error: { issues: { path: PropertyKey[]; message: string }[] }): string {
  return error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ");
}

export type PlayStepOutput = { status: 200; body: StepResponse } | ErrorOutput;

export type RecordChoiceOutput = { status: 204 } | ErrorOutput;

/** Choice を記録する。成功なら 204（ボディなし）、失敗ならエラーを返す。 */
export async function recordChoice(rawBody: unknown, store: GameStore): Promise<RecordChoiceOutput> {
  const parsed = choiceRequestSchema.safeParse(rawBody);
  if (!parsed.success) return fail("invalid_request", describeIssues(parsed.error));
  const { gameId, dishId } = parsed.data;

  const game = await store.getGame(gameId);
  if (!game) return fail("unknown_game", `no saved game: ${gameId}`, 404);
  if (!game.resultDishIds.includes(dishId)) {
    return fail("dish_not_in_result", `dishId is not in this game's result: ${dishId}`);
  }

  const recorded = await store.recordChoice(gameId, dishId);
  if (recorded.ok) return { status: 204 };
  if (recorded.reason === "already_chosen") {
    return fail("choice_already_made", "this game already has a choice", 409);
  }
  return fail("unknown_game", `no saved game: ${gameId}`, 404);
}

/**
 * リクエストボディ（未検証）を受け取り、ステータスコードとレスポンスボディを返す。
 * ゲームのロジックはすべてここにある。HTTP には依存しない。
 */
/** store は結果の保存時にだけ要る。作れなくても（保存失敗と同じく）ゲームは止めない。 */
export async function playStep(rawBody: unknown, getStore: () => GameStore): Promise<PlayStepOutput> {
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
    gameId = await getStore().saveGame({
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
