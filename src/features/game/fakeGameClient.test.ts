import { describe, expect, it } from "vitest";
import { QUESTIONS } from "@/data/dishes";
import { ANSWER_LABELS, errorCodeSchema, stepResponseSchema, type SavedAnswer } from "@/schemas/game";
import { GameClientError, type GameClient } from "./gameClient";
import { FakeGameClient } from "./fakeGameClient";

/** GameClient 経由で 8 問答え切って、各応答を集める。 */
async function playThrough(client: GameClient) {
  const answers: SavedAnswer[] = [];
  const responses = [];
  for (let i = 0; i <= 8; i++) {
    const response = await client.step(answers);
    responses.push(response);
    if (response.type === "result") break;
    answers.push({ questionId: response.question.id, answer: ANSWER_LABELS[i % 5] });
  }
  return responses;
}

describe("FakeGameClient（ハッピーパス）", () => {
  const client = new FakeGameClient();

  it("すべての応答が共有スキーマに通る", async () => {
    for (const response of await playThrough(client)) {
      expect(() => stepResponseSchema.parse(response)).not.toThrow();
    }
  });

  it("実在する Question id を maxQuestions 8 で返す", async () => {
    const responses = await playThrough(client);
    const ids = QUESTIONS.map((q) => q.id);
    const questions = responses.filter((r) => r.type === "question");
    expect(questions).toHaveLength(8);
    for (const r of questions) {
      expect(ids).toContain(r.question.id);
      expect(r.maxQuestions).toBe(8);
    }
  });

  it("8 問目のあとに、Match が降順の 3 品と UUID の gameId を返す", async () => {
    const last = (await playThrough(client)).at(-1);
    expect(last?.type).toBe("result");
    if (last?.type !== "result") return;
    expect(last.gameId).toMatch(/^[0-9a-f-]{36}$/);
    expect(last.isRandomPick).toBe(false);
    const matches = last.dishes.map((d) => d.match);
    expect(matches).toEqual([...matches].sort((a, b) => b - a));
    expect(new Set(matches).size).toBe(3);
  });
});

describe("FakeGameClient（choice409）", () => {
  it("choose が共有スキーマの choice_already_made で reject する", async () => {
    const client = new FakeGameClient({ scenario: "choice409" });
    const error = await client.choose("00000000-0000-4000-8000-000000000001", "curry").catch((e) => e);
    expect(error).toBeInstanceOf(GameClientError);
    expect(errorCodeSchema.parse(error.code)).toBe("choice_already_made");
  });

  it("シナリオなしの choose は成功する", async () => {
    await expect(new FakeGameClient().choose("00000000-0000-4000-8000-000000000001", "curry")).resolves.toBeUndefined();
  });
});

describe("FakeGameClient（error シナリオ）", () => {
  it("ある Answer の最初の送信だけ失敗し、同じ内容の再送は成功する", async () => {
    const client = new FakeGameClient({ scenario: "error", latencyMs: 0 });
    const answers: SavedAnswer[] = [];
    let failures = 0;
    for (let i = 0; i < 8; i++) {
      const first = await client.step(answers).catch((e) => e);
      const response = first instanceof Error ? (failures++, await client.step(answers)) : first;
      if (first instanceof Error) expect(first).toBeInstanceOf(GameClientError);
      if (response.type !== "question") throw new Error("question expected");
      answers.push({ questionId: response.question.id, answer: "yes" });
    }
    expect(failures).toBe(1);
    expect((await client.step(answers)).type).toBe("result");
  });
});
