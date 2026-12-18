import { DISHES, QUESTIONS } from "@/data/dishes";
import type { SavedAnswer, StepResponse } from "@/schemas/game";
import { GameClientError, type GameClient } from "./gameClient";

const MAX_QUESTIONS = 8;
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

export type FakeGameClientOptions = { scenario?: string };

/** 固定シナリオの GameClient。シナリオなしはハッピーパス。 */
export class FakeGameClient implements GameClient {
  private readonly scenario: string | undefined;

  constructor({ scenario }: FakeGameClientOptions = {}) {
    this.scenario = scenario;
  }

  async step(answers: SavedAnswer[]): Promise<StepResponse> {
    if (answers.length >= MAX_QUESTIONS) return cannedResult();
    return { type: "question", question: QUESTION_ORDER[answers.length], maxQuestions: MAX_QUESTIONS };
  }

  async choose(_gameId: string, _dishId: string): Promise<void> {
    if (this.scenario === "choice409") {
      throw new GameClientError("choice_already_made", "this game already has a choice");
    }
  }
}
