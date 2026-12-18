import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QUESTIONS } from "@/data/dishes";
import { FAKE_SCENARIOS } from "./fakeGameClient";
import { GameClientError } from "./gameClient";
import { getGameClient } from "./getGameClient";

const API_QUESTION = { type: "question", question: { id: "q_api", text: "API の質問" }, maxQuestions: 8 };

/** 選ばれた client が実 API（fetch）と話すかどうか。 */
async function usesApi(scenario?: string): Promise<boolean> {
  const response = await getGameClient(scenario).step([]);
  return response.type === "question" && response.question.id === "q_api";
}

describe("getGameClient", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", async () => Response.json(API_QUESTION));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  describe.each(["development", "production"])("%s", (env) => {
    beforeEach(() => vi.stubEnv("NODE_ENV", env));

    it("scenario がなければ実 API を使う", async () => {
      expect(await usesApi()).toBe(true);
    });

    it("知らない scenario でも実 API を使う", async () => {
      expect(await usesApi("unknown")).toBe(true);
    });
  });

  it.each(FAKE_SCENARIOS)("開発時は scenario=%s で偽の client を使う", async (scenario) => {
    vi.stubEnv("NODE_ENV", "development");
    expect(await usesApi(scenario)).toBe(false);
  });

  it("開発時は、指定した scenario のとおりに動く", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const answers = QUESTIONS.slice(0, 3).map((q) => ({ questionId: q.id, answer: "yes" as const }));
    await expect(getGameClient("error").step(answers)).rejects.toBeInstanceOf(GameClientError);
  });

  it.each(FAKE_SCENARIOS)("本番では scenario=%s を無視して実 API を使う", async (scenario) => {
    vi.stubEnv("NODE_ENV", "production");
    expect(await usesApi(scenario)).toBe(true);
  });
});
