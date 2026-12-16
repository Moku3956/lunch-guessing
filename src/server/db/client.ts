import { createClient, type Client } from "@libsql/client";

/** TURSO_DATABASE_URL / TURSO_AUTH_TOKEN から接続する。未設定ならローカルの SQLite ファイル。 */
export function createDbClient(env: NodeJS.ProcessEnv = process.env): Client {
  return createClient({
    url: env.TURSO_DATABASE_URL || "file:local.db",
    authToken: env.TURSO_AUTH_TOKEN || undefined,
  });
}
