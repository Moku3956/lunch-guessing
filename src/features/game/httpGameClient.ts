import { errorResponseSchema, stepResponseSchema, type SavedAnswer, type StepResponse } from "@/schemas/game";
import { GameClientError, type GameClient } from "./gameClient";

/** ゲーム API（docs/backend-contract.md）と HTTP で話す GameClient。 */
export class HttpGameClient implements GameClient {
  async step(answers: SavedAnswer[]): Promise<StepResponse> {
    const response = await post("/api/game/step", { answers });
    return stepResponseSchema.parse(await response.json());
  }

  async choose(gameId: string, dishId: string): Promise<void> {
    await post("/api/game/choice", { gameId, dishId });
  }
}

/** JSON を送る。成功以外の応答は、契約の code を持つ GameClientError にする（契約の形でなければ code は null）。 */
async function post(path: string, body: unknown): Promise<Response> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const parsed = errorResponseSchema.safeParse(await response.json().catch(() => null));
    if (parsed.success) throw new GameClientError(parsed.data.error.code, parsed.data.error.message);
    throw new GameClientError(null, `${path} returned HTTP ${response.status}`);
  }
  return response;
}
