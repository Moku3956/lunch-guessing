import type { ErrorCode, SavedAnswer, StepResponse } from "@/schemas/game";

/**
 * UI がゲームと話す唯一の入口（docs/backend-contract.md と同じ形）。
 * 実装を差し替える場所は getGameClient() だけ。
 */
export interface GameClient {
  /** これまでの全 Answer を送り、次の Question か Result を受け取る。 */
  step(answers: SavedAnswer[]): Promise<StepResponse>;
  /** Choice を記録する。失敗時は GameClientError で reject する。 */
  choose(gameId: string, dishId: string): Promise<void>;
}

/** 契約のエラー code を持つ失敗。code が null のときは、契約の code が無い失敗（5xx など）。 */
export class GameClientError extends Error {
  readonly code: ErrorCode | null;

  constructor(code: ErrorCode | null, message: string) {
    super(message);
    this.name = "GameClientError";
    this.code = code;
  }
}
