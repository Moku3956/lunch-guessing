import { describe, expect, it } from "vitest";
import { createTestStore } from "./test-store.ts";
import type { NewGame } from "./game-store.ts";

const game: NewGame = {
  answers: [
    { questionId: "q_noodle", answer: "yes" },
    { questionId: "q_meat", answer: "probably_not" },
  ],
  resultDishIds: ["kakeudon", "ramen", "soba"],
  isRandomPick: false,
};

describe("game store", () => {
  it("reads back a saved Game unchanged", async () => {
    const store = await createTestStore();
    const id = await store.saveGame(game);
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    const saved = await store.getGame(id);
    expect(saved).toMatchObject({ id, ...game });
  });

  it("keeps the random-pick flag", async () => {
    const store = await createTestStore();
    const id = await store.saveGame({ ...game, isRandomPick: true });
    expect((await store.getGame(id))?.isRandomPick).toBe(true);
  });

  it("returns null for an unknown id", async () => {
    const store = await createTestStore();
    expect(await store.getGame("00000000-0000-0000-0000-000000000000")).toBeNull();
  });

  it("records one Choice and refuses a second for the same Game", async () => {
    const store = await createTestStore();
    const id = await store.saveGame(game);
    expect(await store.recordChoice(id, "ramen")).toEqual({ ok: true });
    expect(await store.recordChoice(id, "soba")).toEqual({ ok: false, reason: "already_chosen" });
  });

  it("refuses a Choice for an unknown Game", async () => {
    const store = await createTestStore();
    expect(await store.recordChoice("nope", "ramen")).toEqual({ ok: false, reason: "game_not_found" });
  });

  it("refuses two simultaneous Choices for the same Game with exactly one winner", async () => {
    const store = await createTestStore();
    const id = await store.saveGame(game);
    const results = await Promise.all([store.recordChoice(id, "ramen"), store.recordChoice(id, "soba")]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
  });
});
