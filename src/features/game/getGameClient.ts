import { FAKE_SCENARIOS, FakeGameClient } from "./fakeGameClient";
import type { GameClient } from "./gameClient";
import { HttpGameClient } from "./httpGameClient";

/** GameClient を選ぶ唯一の場所。通常は実 API を使い、開発時に既知の scenario を指定したときだけ偽の client を使う。 */
export function getGameClient(scenario?: string): GameClient {
  if (process.env.NODE_ENV !== "production") {
    const known = FAKE_SCENARIOS.find((s) => s === scenario);
    if (known) return new FakeGameClient({ scenario: known });
  }
  return new HttpGameClient();
}
