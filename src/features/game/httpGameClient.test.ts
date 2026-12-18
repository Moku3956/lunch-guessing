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

const GAME_ID = "11111111-1111-4111-8111-111111111111";
const HTML = "<!DOCTYPE html><title>Error</title>";

/** 契約のエラーの形をしたボディ。 */
function errorBody(code: string): string {
  return JSON.stringify({ error: { code, message: "for debugging" } });
}

/** reject した値を返す。成功したらテストを失敗させる。 */
async function rejectionOf(promise: Promise<unknown>): Promise<unknown> {
  return promise.then(
    () => {
      throw new Error("rejection expected");
    },
    (e: unknown) => e,
  );
}

/** 両方の呼び出しを同じ失敗で確かめるための一覧。 */
const CALLS: [string, (client: HttpGameClient) => Promise<unknown>][] = [
  ["step", (client) => client.step([])],
  ["choose", (client) => client.choose(GAME_ID, "a")],
];

describe.each(CALLS)("HttpGameClient の失敗（%s）", (_name, call) => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each<[string, () => Promise<Response>]>([
    ["ネットワークの失敗", async () => Promise.reject(new TypeError("Failed to fetch"))],
    ["HTML の 500", async () => new Response(HTML, { status: 500 })],
    ["契約の code が入った 503", async () => new Response(errorBody("invalid_request"), { status: 503 })],
    ["HTML の 404", async () => new Response(HTML, { status: 404 })],
    ["契約にない code の 400", async () => new Response(errorBody("unheard_of"), { status: 400 })],
    ["HTML の 200", async () => new Response(HTML, { status: 200 })],
    ["契約と形が違う JSON の 200", async () => Response.json({ type: "question" })],
  ])("%s は、code が null の GameClientError で reject する", async (_kind, fetchStub) => {
    vi.stubGlobal("fetch", fetchStub);
    const error = await rejectionOf(call(new HttpGameClient()));
    expect(error).toBeInstanceOf(GameClientError);
    expect(error).toHaveProperty("code", null);
  });
});
