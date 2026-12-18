import { FakeGameClient } from "./fakeGameClient";
import type { GameClient } from "./gameClient";

/** GameClient を選ぶ唯一の場所。実 API をつなぐときはここを差し替える。 */
export function getGameClient(scenario?: string): GameClient {
  return new FakeGameClient({ scenario: scenario === "error" || scenario === "choice409" ? scenario : undefined });
}
