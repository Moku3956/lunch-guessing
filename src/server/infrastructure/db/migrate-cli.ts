import { createDbClient } from "./client.ts";
import { runMigrations } from "./migrate.ts";

const client = createDbClient();
const applied = await runMigrations(client);
console.log(applied.length ? `適用: ${applied.join(", ")}` : "適用するマイグレーションはありません");
client.close();
