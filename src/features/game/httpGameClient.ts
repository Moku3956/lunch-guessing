import { errorResponseSchema, stepResponseSchema, type SavedAnswer, type StepResponse } from "@/schemas/game";
import { GameClientError, type GameClient } from "./gameClient";

/** ゲーム API（docs/backend-contract.md）と HTTP で話す GameClient。失敗はすべて GameClientError で reject する。 */
export class HttpGameClient implements GameClient {
  async step(answers: SavedAnswer[]): Promise<StepResponse> {
    return post("/api/game/step", { answers }, 200, async (response) =>
      stepResponseSchema.parse(await response.json()),
    );
  }

  async choose(gameId: string, dishId: string): Promise<void> {
    await post("/api/game/choice", { gameId, dishId }, 204, async () => undefined);
  }
}

/**
 * JSON を送り、契約どおりの成功ステータスなら read でボディを読む。
 * 4xx の契約のエラーは、その code を持つ GameClientError にする。それ以外の失敗は code を null にする。
 */
async function post<T>(
  path: string,
  body: unknown,
  successStatus: number,
  read: (response: Response) => Promise<T>,
): Promise<T> {
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (response.status === successStatus) return await read(response);
    if (response.status >= 400 && response.status < 500) {
      const parsed = errorResponseSchema.safeParse(await response.json().catch(() => null));
      if (parsed.success) throw new GameClientError(parsed.data.error.code, parsed.data.error.message);
    }
    throw new GameClientError(null, `${path} returned HTTP ${response.status}`);
  } catch (e) {
    if (e instanceof GameClientError) throw e;
    throw new GameClientError(null, `${path} failed: ${e instanceof Error ? e.message : String(e)}`);
  }
}
