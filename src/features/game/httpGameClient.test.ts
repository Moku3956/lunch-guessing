import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as postChoice } from "@/app/api/game/choice/route";
import { POST as postStep } from "@/app/api/game/step/route";
import { QUESTIONS } from "@/data/dishes";
import { getStore } from "@/server/infrastructure/default-store";
import { createTestStore } from "@/server/infrastructure/test-store";
import type { ResultResponse, SavedAnswer } from "@/schemas/game";
import { GameClientError } from "./gameClient";
import { HttpGameClient } from "./httpGameClient";

vi.mock("@/server/infrastructure/default-store", () => ({ getStore: vi.fn() }));

const ROUTES: Record<string, (request: Request) => Promise<Response>> = {
  "/api/game/step": postStep,
  "/api/game/choice": postChoice,
};

/** fetch を、ネットワークを通さずに本物の Route Handler へ渡す。 */
async function fetchFromRoutes(path: string, init?: RequestInit): Promise<Response> {
  const request = new Request(new URL(path, "http://localhost"), init);
  const route = request.method === "POST" ? ROUTES[path] : undefined;
  return route ? route(request) : new Response(null, { status: 404 });
}

/** client で Result が出るまで答える。 */
async function playToResult(client: HttpGameClient): Promise<ResultResponse> {
  const answers: SavedAnswer[] = [];
  for (let i = 0; i <= 8; i++) {
    const response = await client.step(answers);
    if (response.type === "result") return response;
    answers.push({ questionId: response.question.id, answer: "yes" });
  }
  throw new Error("no result");
}

describe("HttpGameClient（本物の Route Handler と一時 DB）", () => {
  const client = new HttpGameClient();

  beforeEach(async () => {
    vi.mocked(getStore).mockReturnValue(await createTestStore());
    vi.stubGlobal("fetch", fetchFromRoutes);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("Answer なしの step で、最初の Question を受け取る", async () => {
    const response = await client.step([]);
    if (response.type !== "question") throw new Error("question expected");
    expect(QUESTIONS).toContainEqual(expect.objectContaining(response.question));
    expect(response.maxQuestions).toBe(8);
  });

  it("答え続けると、保存された Game の gameId と 3 品の Result を受け取る", async () => {
    const result = await playToResult(client);
    expect(result.gameId).not.toBeNull();
    expect(result.dishes).toHaveLength(3);
  });

  it("choose で、Result の Dish を Choice として記録する", async () => {
    const { gameId, dishes } = await playToResult(client);
    await expect(client.choose(gameId!, dishes[1].id)).resolves.toBeUndefined();
    const choices = await getStore().listChoicesAfter(0);
    expect(choices.map((c) => c.dishId)).toEqual([dishes[1].id]);
  });

  it("2 回目の choose は choice_already_made で reject する", async () => {
    const { gameId, dishes } = await playToResult(client);
    await client.choose(gameId!, dishes[0].id);
    const error = await client.choose(gameId!, dishes[1].id).catch((e) => e);
    expect(error).toBeInstanceOf(GameClientError);
    expect(error.code).toBe("choice_already_made");
  });

  it("API が 400 で断った step は、契約の code で reject する", async () => {
    const answer: SavedAnswer = { questionId: QUESTIONS[0].id, answer: "yes" };
    const error = await client.step([answer, answer]).catch((e) => e);
    expect(error).toBeInstanceOf(GameClientError);
    expect(error.code).toBe("duplicate_question");
  });

  it("Game を保存できないときは、gameId が null の Result を受け取る", async () => {
    vi.mocked(getStore).mockImplementation(() => {
      throw new Error("storage is broken");
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await playToResult(client);
    expect(result.gameId).toBeNull();
    expect(result.dishes).toHaveLength(3);
  });
});
