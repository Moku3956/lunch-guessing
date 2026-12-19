import { QUESTIONS } from "../../data/dishes.ts";
import { MAX_QUESTIONS, stepGame } from "../../engine/akinator.ts";
import { findAnswerProblems, toAnswerHistory } from "../../engine/answers.ts";
import { getDishes } from "../infrastructure/model-file.ts";
import type { GameStore } from "../infrastructure/game-store.ts";
import type { ChoiceRequest, StepRequest, StepResponse } from "../../schemas/game.ts";

/**
 * ゲームのユースケース。推定エンジンを呼び、結果を store に保存する。
 * 入力は route でスキーマ検証済み。HTTP（ステータスコードやエラーメッセージ）は知らない。
 */

export type StepRejection =
  | { reason: "too_many_answers"; max: number }
  | { reason: "unknown_question"; questionId: string }
  | { reason: "duplicate_question"; questionId: string };

export type PlayStepOutcome = { ok: true; response: StepResponse } | { ok: false; rejection: StepRejection };

export type ChoiceRejection = { reason: "unknown_game" | "dish_not_in_result" | "choice_already_made" };

export type RecordChoiceOutcome = { ok: true } | { ok: false; rejection: ChoiceRejection };

/** store は結果の保存時にだけ要る。作れなくても（保存失敗と同じく）ゲームは止めない。 */
export async function playStep(request: StepRequest, getStore: () => GameStore): Promise<PlayStepOutcome> {
  const { answers } = request;

  if (answers.length > MAX_QUESTIONS) {
    return { ok: false, rejection: { reason: "too_many_answers", max: MAX_QUESTIONS } };
  }

  const problem = findAnswerProblems(answers, new Set(QUESTIONS.map((q) => q.id)))[0];
  if (problem) {
    return { ok: false, rejection: { reason: problem.kind, questionId: problem.questionId } };
  }

  const result = stepGame(getDishes(), QUESTIONS, toAnswerHistory(answers));

  if (!result.isFinished && result.nextQuestion) {
    return {
      ok: true,
      response: {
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
    ok: true,
    response: {
      type: "result",
      gameId,
      isRandomPick: result.isRandomPick,
      dishes,
    },
  };
}

/** Choice を記録する。 */
export async function recordChoice(request: ChoiceRequest, store: GameStore): Promise<RecordChoiceOutcome> {
  const { gameId, dishId } = request;

  const game = await store.getGame(gameId);
  if (!game) return { ok: false, rejection: { reason: "unknown_game" } };
  if (!game.resultDishIds.includes(dishId)) {
    return { ok: false, rejection: { reason: "dish_not_in_result" } };
  }

  const recorded = await store.recordChoice(gameId, dishId);
  if (recorded.ok) return { ok: true };
  if (recorded.reason === "already_chosen") {
    return { ok: false, rejection: { reason: "choice_already_made" } };
  }
  return { ok: false, rejection: { reason: "unknown_game" } };
}
