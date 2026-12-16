import { describe, expect, it, vi } from "vitest";
import { QUESTIONS } from "../../../../data/dishes.ts";
import { MAX_QUESTIONS } from "../../../../engine/akinator.ts";
import { getStore } from "../../../../server/store/default-store.ts";
import { errorResponseSchema } from "../../../../schemas/game.ts";
import { POST } from "./route.ts";

vi.mock("../../../../server/store/default-store.ts", () => ({ getStore: vi.fn() }));

describe("POST /api/game/step", () => {
  it("returns an invalid_request error body for malformed JSON", async () => {
    const res = await POST(new Request("http://x/api/game/step", { method: "POST", body: "{nope" }));
    expect(res.status).toBe(400);
    const parsed = errorResponseSchema.parse(await res.json());
    expect(parsed.error.code).toBe("invalid_request");
  });
});

describe("POST /api/game/step when storage is broken", () => {
  const finishedBody = JSON.stringify({
    answers: QUESTIONS.slice(0, MAX_QUESTIONS).map((q) => ({ questionId: q.id, answer: "yes" })),
  });

  it("still returns a Question", async () => {
    vi.mocked(getStore).mockImplementation(() => {
      throw new Error("bad TURSO_DATABASE_URL");
    });
    const res = await POST(new Request("http://x/api/game/step", { method: "POST", body: JSON.stringify({ answers: [] }) }));
    expect(res.status).toBe(200);
    expect((await res.json()).type).toBe("question");
  });

  it("returns a Result with gameId null and logs the failure", async () => {
    vi.mocked(getStore).mockImplementation(() => {
      throw new Error("bad TURSO_DATABASE_URL");
    });
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await POST(new Request("http://x/api/game/step", { method: "POST", body: finishedBody }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.type).toBe("result");
    expect(body.gameId).toBeNull();
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});
