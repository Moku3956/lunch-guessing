import { beforeEach, describe, expect, it, vi } from "vitest";
import { getStore } from "../../../../server/infrastructure/default-store.ts";
import type { GameStore } from "../../../../server/infrastructure/game-store.ts";
import { createTestStore } from "../../../../server/infrastructure/test-store.ts";
import { errorResponseSchema } from "../../../../schemas/game.ts";
import { POST } from "./route.ts";

vi.mock("../../../../server/infrastructure/default-store.ts", () => ({ getStore: vi.fn() }));

describe("POST /api/game/choice", () => {
  it("returns an invalid_request error body for malformed JSON", async () => {
    const res = await POST(new Request("http://x/api/game/choice", { method: "POST", body: "{nope" }));
    expect(res.status).toBe(400);
    expect(errorResponseSchema.parse(await res.json()).error.code).toBe("invalid_request");
  });

  it("returns 500 (not a crash) when the store cannot be created", async () => {
    vi.mocked(getStore).mockImplementation(() => {
      throw new Error("bad TURSO_DATABASE_URL");
    });
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const body = JSON.stringify({ gameId: "3f2b8c1e-9d4a-4e5b-8a6c-1d2e3f4a5b6c", dishId: "curry" });
    const res = await POST(new Request("http://x/api/game/choice", { method: "POST", body }));
    expect(res.status).toBe(500);
    error.mockRestore();
  });
});

describe("POST /api/game/choice with a saved Game", () => {
  let store: GameStore;
  let gameId: string;

  beforeEach(async () => {
    store = await createTestStore();
    vi.mocked(getStore).mockReturnValue(store);
    gameId = await store.saveGame({
      answers: [{ questionId: "q_don", answer: "yes" }],
      resultDishIds: ["d1", "d2", "d3"],
      isRandomPick: false,
    });
  });

  function post(body: unknown): Promise<Response> {
    return POST(new Request("http://x/api/game/choice", { method: "POST", body: JSON.stringify(body) }));
  }

  async function errorOf(res: Response) {
    return errorResponseSchema.parse(await res.json()).error.code;
  }

  it("returns 204 with no body for a Result Dish", async () => {
    const res = await post({ gameId, dishId: "d2" });
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
  });

  it.each([
    ["missing dishId", () => ({ gameId })],
    ["non-string dishId", () => ({ gameId, dishId: 1 })],
    ["non-UUID gameId", () => ({ gameId: "abc", dishId: "d1" })],
    ["non-object body", () => "x"],
    ["null body", () => null],
  ])("returns 400 invalid_request for %s", async (_n, body) => {
    const res = await post(body());
    expect(res.status).toBe(400);
    expect(await errorOf(res)).toBe("invalid_request");
  });

  it("returns 400 dish_not_in_result for a Dish outside the Result", async () => {
    const res = await post({ gameId, dishId: "zzz" });
    expect(res.status).toBe(400);
    expect(await errorOf(res)).toBe("dish_not_in_result");
  });

  it("returns 404 unknown_game for an id with no saved Game", async () => {
    const res = await post({ gameId: crypto.randomUUID(), dishId: "d1" });
    expect(res.status).toBe(404);
    expect(await errorOf(res)).toBe("unknown_game");
  });

  it("returns 409 choice_already_made for a second Choice", async () => {
    await post({ gameId, dishId: "d1" });
    const res = await post({ gameId, dishId: "d3" });
    expect(res.status).toBe(409);
    expect(await errorOf(res)).toBe("choice_already_made");
  });
});
