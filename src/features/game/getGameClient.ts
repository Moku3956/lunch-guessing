import { FakeGameClient, type FakeScenario } from "./fakeGameClient";
import type { GameClient } from "./gameClient";

/** GameClient を選ぶ唯一の場所。実 API をつなぐときはここを差し替える。 */
const SCENARIOS: readonly string[] = ["error", "choice409", "early", "random", "nosave"] satisfies FakeScenario[];

export function getGameClient(scenario?: string): GameClient {
  return new FakeGameClient({ scenario: scenario !== undefined && SCENARIOS.includes(scenario) ? (scenario as FakeScenario) : undefined });
}
