import { FAKE_SCENARIOS, FakeGameClient, type FakeScenario } from "./fakeGameClient";
import type { GameClient } from "./gameClient";

function toScenario(scenario: string | undefined): FakeScenario | undefined {
  // シナリオ切り替えは開発専用。本番ビルドでは無視する。
  if (process.env.NODE_ENV === "production") return undefined;
  return FAKE_SCENARIOS.find((s) => s === scenario);
}

/** GameClient を選ぶ唯一の場所。実 API をつなぐときはここを差し替える。 */
export function getGameClient(scenario?: string): GameClient {
  return new FakeGameClient({ scenario: toScenario(scenario) });
}
