import { createClient } from "@libsql/client";
import { runMigrations } from "../db/migrate.ts";
import { createLibsqlGameStore } from "./libsql-game-store.ts";
import type { GameStore } from "./game-store.ts";

/** テスト用: マイグレーション済みの空のインメモリ store を返す。 */
export async function createTestStore(): Promise<GameStore> {
  const client = createClient({ url: ":memory:" });
  await runMigrations(client);
  return createLibsqlGameStore(client);
}
