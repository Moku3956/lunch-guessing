import { DISHES, QUESTIONS } from "@/data/dishes";
import type { SavedAnswer, StepResponse } from "@/schemas/game";
import { GameClientError, type GameClient } from "./gameClient";

const MAX_QUESTIONS = 8;
const DEFAULT_LATENCY_MS = 400;
// error シナリオで最初の送信が失敗する Answer の数（3 問目の回答）
const ERROR_AT_ANSWER_COUNT = 3;
const FIXED_GAME_ID = "00000000-0000-4000-8000-000000000001";
// 固定順の Question。サーバーのエンジンはブラウザに持ち込まない（ADR 0009）。
const QUESTION_ORDER = QUESTIONS.slice(0, MAX_QUESTIONS);
const RESULT_DISH_IDS = ["curry", "karaage", "napolitan"];
const RESULT_MATCHES = [86, 71, 54];

function cannedResult(): StepResponse {
  return {
    type: "result",
    gameId: FIXED_GAME_ID,
    isRandomPick: false,
    dishes: RESULT_DISH_IDS.map((id, i) => {
      const dish = DISHES.find((d) => d.id === id);
      if (!dish) throw new Error(`unknown dish: ${id}`);
      return { id: dish.id, name: dish.name, match: RESULT_MATCHES[i] };
    }),
  };
}

export type FakeScenario = "error" | "choice409";

export type FakeGameClientOptions = {
  scenario?: FakeScenario;
  /** 各呼び出しの遅延（ミリ秒）。テストでは 0 にする。 */
  latencyMs?: number;
};

/** 固定シナリオの GameClient。 */
export class FakeGameClient implements GameClient {
  private readonly scenario?: FakeScenario;
  private readonly latencyMs: number;
  private errorSent = false;

  constructor({ scenario, latencyMs = DEFAULT_LATENCY_MS }: FakeGameClientOptions = {}) {
    this.scenario = scenario;
    this.latencyMs = latencyMs;
  }

  async step(answers: SavedAnswer[]): Promise<StepResponse> {
    await new Promise((resolve) => setTimeout(resolve, this.latencyMs));
    if (this.scenario === "error" && !this.errorSent && answers.length === ERROR_AT_ANSWER_COUNT) {
      this.errorSent = true;
      throw new GameClientError(null, "fake network error");
    }
    if (answers.length >= MAX_QUESTIONS) return cannedResult();
    return { type: "question", question: QUESTION_ORDER[answers.length], maxQuestions: MAX_QUESTIONS };
  }

  async choose(_gameId: string, _dishId: string): Promise<void> {
    if (this.scenario === "choice409") {
      throw new GameClientError("choice_already_made", "this game already has a choice");
    }
  }
}
