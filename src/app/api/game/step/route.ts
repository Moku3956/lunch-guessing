import { createDbClient } from "../../../../server/db/client.ts";
import { fail, playStep } from "../../../../server/game.ts";
import { createLibsqlGameStore } from "../../../../server/store/libsql-game-store.ts";
import type { GameStore } from "../../../../server/store/game-store.ts";

let store: GameStore | undefined;

/** libsql の store は初回リクエストで作り、以降は使い回す。 */
function getStore(): GameStore {
  store ??= createLibsqlGameStore(createDbClient());
  return store;
}

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    const { status, body: errorBody } = fail("invalid_request", "request body must be valid JSON");
    return Response.json(errorBody, { status });
  }
  const { status, body: responseBody } = await playStep(body, getStore());
  return Response.json(responseBody, { status });
}
