import { createDbClient } from "../db/client.ts";
import { createLibsqlGameStore } from "./libsql-game-store.ts";
import type { GameStore } from "./game-store.ts";

let store: GameStore | undefined;

/** libsql の store は初回リクエストで作り、以降は使い回す。Route Handler 共通。 */
export function getStore(): GameStore {
  store ??= createLibsqlGameStore(createDbClient());
  return store;
}
