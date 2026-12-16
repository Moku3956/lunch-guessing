import { createClient } from "@libsql/client";
import { runMigrations } from "../db/migrate";
import { createLibsqlGameStore } from "./libsql-game-store";
import type { GameStore } from "./game-store";

/** テスト用: マイグレーション済みの空のインメモリ store を返す。 */
export async function createTestStore(): Promise<GameStore> {
  const client = createClient({ url: ":memory:" });
  await runMigrations(client);
  return createLibsqlGameStore(client);
}
