import { describe, expect, it, vi } from "vitest";
import { QUESTIONS } from "../../../../data/dishes.ts";
import { MAX_QUESTIONS } from "../../../../engine/akinator.ts";
import { getStore } from "../../../../server/infrastructure/default-store.ts";
import { errorResponseSchema } from "../../../../schemas/game.ts";
import { POST } from "./route.ts";

vi.mock("../../../../server/infrastructure/default-store.ts", () => ({ getStore: vi.fn() }));

describe("POST /api/game/step", () => {
  it("returns an invalid_request error body for malformed JSON", async () => {
    const res = await POST(new Request("http://x/api/game/step", { method: "POST", body: "{nope" }));
    expect(res.status).toBe(400);
    const parsed = errorResponseSchema.parse(await res.json());
    expect(parsed.error.code).toBe("invalid_request");
  });
});

function post(body: unknown): Promise<Response> {
  return POST(new Request("http://x/api/game/step", { method: "POST", body: JSON.stringify(body) }));
}

describe("POST /api/game/step: 400 errors", () => {
  const code = async (body: unknown) => {
    const res = await post(body);
    expect(res.status).toBe(400);
    return errorResponseSchema.parse(await res.json()).error.code;
  };

  it.each([
    ["a string body", "hello"],
    ["null", null],
    ["an array", []],
    ["a missing answers field", {}],
    ["answers that is not a list", { answers: "yes" }],
    ["an unknown Answer label", { answers: [{ questionId: "q_spicy", answer: "maybe" }] }],
    ["a numeric Answer", { answers: [{ questionId: "q_spicy", answer: 1 }] }],
  ])("returns invalid_request for %s", async (_name, body) => {
    expect(await code(body)).toBe("invalid_request");
  });

  it("returns unknown_question for a Question id that does not exist", async () => {
    expect(await code({ answers: [{ questionId: "q_nope", answer: "yes" }] })).toBe("unknown_question");
  });

  it("returns duplicate_question when the same Question is answered twice", async () => {
    expect(
      await code({
        answers: [
          { questionId: "q_spicy", answer: "yes" },
          { questionId: "q_spicy", answer: "no" },
        ],
      }),
    ).toBe("duplicate_question");
  });

  it("returns too_many_answers when there are more Answers than the maximum", async () => {
    const answers = QUESTIONS.slice(0, MAX_QUESTIONS + 1).map((q) => ({ questionId: q.id, answer: "yes" }));
    expect(await code({ answers })).toBe("too_many_answers");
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
