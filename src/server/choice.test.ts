import { createClient, type Client } from "@libsql/client";
import { beforeEach, describe, expect, it } from "vitest";
import { runMigrations } from "./db/migrate.ts";
import { recordChoice } from "./game.ts";
import { createLibsqlGameStore } from "./store/libsql-game-store.ts";
import type { GameStore } from "./store/game-store.ts";

let client: Client;
let store: GameStore;
let gameId: string;
const RESULT = ["d1", "d2", "d3"];

beforeEach(async () => {
  client = createClient({ url: ":memory:" });
  await runMigrations(client);
  store = createLibsqlGameStore(client);
  gameId = await store.saveGame({
    answers: [{ questionId: "q_don", answer: "yes" }],
    resultDishIds: RESULT,
    isRandomPick: false,
  });
});

async function savedChoices() {
  const rs = await client.execute("SELECT game_id, dish_id FROM choices");
  return rs.rows.map((r) => ({ gameId: r.game_id, dishId: r.dish_id }));
}

describe("recordChoice", () => {
  it("records a Choice for a Result Dish and returns 204 with no body", async () => {
    const out = await recordChoice({ gameId, dishId: "d2" }, store);
    expect(out).toEqual({ status: 204 });
    expect(await savedChoices()).toEqual([{ gameId, dishId: "d2" }]);
  });

  it.each([
    ["missing dishId", { gameId }],
    ["non-string dishId", { gameId, dishId: 1 }],
    ["non-UUID gameId", { gameId: "abc", dishId: "d1" }],
    ["non-object body", "x"],
    ["null body", null],
  ])("rejects %s with 400 invalid_request", async (_n, body) => {
    const out = await recordChoice(body, store);
    expect(out.status).toBe(400);
    expect((out as any).body.error.code).toBe("invalid_request");
  });

  it("rejects a Dish outside the Result with 400 dish_not_in_result", async () => {
    const out = await recordChoice({ gameId, dishId: "zzz" }, store);
    expect(out.status).toBe(400);
    expect((out as any).body.error.code).toBe("dish_not_in_result");
    expect(await savedChoices()).toEqual([]);
  });

  it("returns 404 unknown_game for an id with no saved Game", async () => {
    const out = await recordChoice({ gameId: crypto.randomUUID(), dishId: "d1" }, store);
    expect(out.status).toBe(404);
    expect((out as any).body.error.code).toBe("unknown_game");
  });

  it("returns 409 choice_already_made for a second Choice, keeping the first", async () => {
    await recordChoice({ gameId, dishId: "d1" }, store);
    const out = await recordChoice({ gameId, dishId: "d3" }, store);
    expect(out.status).toBe(409);
    expect((out as any).body.error.code).toBe("choice_already_made");
    expect(await savedChoices()).toEqual([{ gameId, dishId: "d1" }]);
  });

  it("lets only one of two simultaneous Choices succeed", async () => {
    const outs = await Promise.all([
      recordChoice({ gameId, dishId: "d1" }, store),
      recordChoice({ gameId, dishId: "d2" }, store),
    ]);
    expect(outs.map((o) => o.status).sort()).toEqual([204, 409]);
  });
});
