import { createClient, type Client } from "@libsql/client";
import { beforeEach, describe, expect, it } from "vitest";
import { runMigrations } from "../infrastructure/db/migrate.ts";
import { recordChoice } from "./game.ts";
import { createLibsqlGameStore } from "../infrastructure/libsql-game-store.ts";
import type { GameStore } from "../infrastructure/game-store.ts";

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
  it("records a Choice for a Result Dish", async () => {
    const out = await recordChoice({ gameId, dishId: "d2" }, store);
    expect(out).toEqual({ ok: true });
    expect(await savedChoices()).toEqual([{ gameId, dishId: "d2" }]);
  });

  it("rejects a Dish outside the Result with dish_not_in_result", async () => {
    const out = await recordChoice({ gameId, dishId: "zzz" }, store);
    expect(out).toEqual({ ok: false, rejection: { reason: "dish_not_in_result" } });
    expect(await savedChoices()).toEqual([]);
  });

  it("rejects an id with no saved Game with unknown_game", async () => {
    const out = await recordChoice({ gameId: crypto.randomUUID(), dishId: "d1" }, store);
    expect(out).toEqual({ ok: false, rejection: { reason: "unknown_game" } });
  });

  it("rejects a second Choice with choice_already_made, keeping the first", async () => {
    await recordChoice({ gameId, dishId: "d1" }, store);
    const out = await recordChoice({ gameId, dishId: "d3" }, store);
    expect(out).toEqual({ ok: false, rejection: { reason: "choice_already_made" } });
    expect(await savedChoices()).toEqual([{ gameId, dishId: "d1" }]);
  });

  it("lets only one of two simultaneous Choices succeed", async () => {
    const outs = await Promise.all([
      recordChoice({ gameId, dishId: "d1" }, store),
      recordChoice({ gameId, dishId: "d2" }, store),
    ]);
    expect(outs.filter((o) => o.ok)).toHaveLength(1);
  });
});
