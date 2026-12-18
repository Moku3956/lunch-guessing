import type { SavedAnswer, StepResponse } from "@/schemas/game";
import { GameClientError, type GameClient } from "./gameClient";

const MAX_QUESTIONS = 8;
const DEFAULT_LATENCY_MS = 400;
// error シナリオで最初の送信が失敗する Answer の数（3 問目の回答）
const ERROR_AT_ANSWER_COUNT = 3;
const FIXED_GAME_ID = "00000000-0000-4000-8000-000000000001";
// 固定順の Question。料理の属性値やエンジンはブラウザに持ち込まない（ADR 0009）ので、
// 共有データ（src/data/dishes.ts）は import せず、必要な id と文言だけここに持つ。
const QUESTION_ORDER = [
  { id: "q_spicy", text: "辛いもの、またはスパイスの効いたものがいい？" },
  { id: "q_meat", text: "お肉をガッツリ食べたい？" },
  { id: "q_warm", text: "温まりたい？" },
  { id: "q_noodle", text: "麺類がいい？" },
  { id: "q_chinese", text: "中華の気分？" },
  { id: "q_junk", text: "こってりジャンキー・背徳感マシマシがいい？" },
  { id: "q_don", text: "丼の気分？" },
  { id: "q_bread", text: "パンがいい？" },
];
const RESULT_DISHES = [
  { id: "curry", name: "カレー" },
  { id: "karaage", name: "唐揚げ" },
  { id: "napolitan", name: "ナポリタン" },
];
const RESULT_MATCHES = [86, 71, 54];

// early シナリオで Result を返す Answer の数
const EARLY_AT_ANSWER_COUNT = 5;
// random シナリオの、3 品とも同じ Match
const RANDOM_MATCH = 33;

function cannedResult(scenario?: FakeScenario): StepResponse {
  return {
    type: "result",
    gameId: scenario === "nosave" ? null : FIXED_GAME_ID,
    isRandomPick: scenario === "random",
    dishes: RESULT_DISHES.map(({ id, name }, i) => ({
      id,
      name,
      match: scenario === "random" ? RANDOM_MATCH : RESULT_MATCHES[i],
    })),
  };
}

/** 開発時に ?scenario= で選べるシナリオ。FakeScenario 型と getGameClient の検証の元。 */
export const FAKE_SCENARIOS = ["error", "choice409", "early", "random", "nosave"] as const;

export type FakeScenario = (typeof FAKE_SCENARIOS)[number];

export type FakeGameClientOptions = {
  scenario?: FakeScenario;
  /** 各呼び出しの遅延（ミリ秒）。テストでは 0 にする。 */
  latencyMs?: number;
};

/** 固定シナリオの GameClient。 */
export class FakeGameClient implements GameClient {
  private readonly scenario?: FakeScenario;
  private readonly latencyMs: number;
  private hasFailedOnce = false;

  constructor({ scenario, latencyMs = DEFAULT_LATENCY_MS }: FakeGameClientOptions = {}) {
    this.scenario = scenario;
    this.latencyMs = latencyMs;
  }

  async step(answers: SavedAnswer[]): Promise<StepResponse> {
    await new Promise((resolve) => setTimeout(resolve, this.latencyMs));
    if (this.scenario === "error" && !this.hasFailedOnce && answers.length === ERROR_AT_ANSWER_COUNT) {
      this.hasFailedOnce = true;
      throw new GameClientError(null, "fake network error");
    }
    const resultAt = this.scenario === "early" ? EARLY_AT_ANSWER_COUNT : MAX_QUESTIONS;
    if (answers.length >= resultAt) return cannedResult(this.scenario);
    return { type: "question", question: QUESTION_ORDER[answers.length], maxQuestions: MAX_QUESTIONS };
  }

  async choose(_gameId: string, _dishId: string): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, this.latencyMs));
    if (this.scenario === "choice409") {
      throw new GameClientError("choice_already_made", "this game already has a choice");
    }
  }
}
