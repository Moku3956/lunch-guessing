import { describe, expect, it, vi } from "vitest";
import { getStore } from "../../../../server/store/default-store.ts";
import { errorResponseSchema } from "../../../../schemas/game.ts";
import { POST } from "./route.ts";

vi.mock("../../../../server/store/default-store.ts", () => ({ getStore: vi.fn() }));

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
