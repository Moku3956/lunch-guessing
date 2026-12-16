import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QUESTIONS } from "../data/dishes.ts";
import { MAX_QUESTIONS } from "../engine/akinator.ts";
import { playStep } from "./game.ts";
import type { GameStore } from "./store/game-store.ts";
import { createTestStore } from "./store/test-store.ts";

let store: GameStore;

beforeEach(async () => {
  store = await createTestStore();
});

afterEach(() => {
  vi.restoreAllMocks();
});

type Body = Record<string, any>;

async function step(body: unknown, s: GameStore = store): Promise<{ status: number; body: Body }> {
  const out = await playStep(body, () => s);
  return { status: out.status, body: out.body as Body };
}

/** 返ってきた Question に同じ Answer を返し続けて Result まで進める。 */
async function playUntilResult(answer: string): Promise<Body> {
  const answers: { questionId: string; answer: string }[] = [];
  for (let i = 0; i <= MAX_QUESTIONS; i++) {
    const res = await step({ answers });
    expect(res.status).toBe(200);
    if (res.body.type === "result") return res.body;
    answers.push({ questionId: res.body.question.id, answer });
  }
  throw new Error("game did not finish within the maximum number of questions");
}

// 実データで、8問の回答後に1位の確率がエンジンの「定まらない」しきい値以下になる履歴。
// neither を8回返すだけでは1位が十分高く、ランダム選出にはならない。
const INDECISIVE_ANSWERS = [
  { questionId: "q_don", answer: "probably" },
  { questionId: "q_vege", answer: "probably_not" },
  { questionId: "q_noodle", answer: "neither" },
  { questionId: "q_chinese", answer: "probably_not" },
  { questionId: "q_warm", answer: "neither" },
  { questionId: "q_meat", answer: "neither" },
  { questionId: "q_sweet", answer: "neither" },
  { questionId: "q_rice", answer: "probably_not" },
];

describe("playStep: Question responses", () => {
  it("returns a Question and maxQuestions for an empty Answer list", async () => {
    const res = await step({ answers: [] });
    expect(res.status).toBe(200);
    expect(res.body.type).toBe("question");
    expect(QUESTIONS.map((q) => q.id)).toContain(res.body.question.id);
    expect(typeof res.body.question.text).toBe("string");
    expect(res.body.question.text.length).toBeGreaterThan(0);
    expect(res.body.maxQuestions).toBe(MAX_QUESTIONS);
  });

  it("returns a Question that has not been answered yet for a partial history", async () => {
    const answers = [
      { questionId: "q_spicy", answer: "yes" },
      { questionId: "q_rice", answer: "no" },
    ];
    for (let i = 0; i < 20; i++) {
      const res = await step({ answers });
      expect(res.status).toBe(200);
      expect(res.body.type).toBe("question");
      expect(["q_spicy", "q_rice"]).not.toContain(res.body.question.id);
    }
  });
});

describe("playStep: Result responses", () => {
  it("returns exactly 3 Dishes with non-increasing Match in 0-100 once the Game finishes", async () => {
    const body = await playUntilResult("yes");
    expect(body.type).toBe("result");
    expect(typeof body.isRandomPick).toBe("boolean");
    expect(body.dishes).toHaveLength(3);
    for (const dish of body.dishes) {
      expect(typeof dish.id).toBe("string");
      expect(typeof dish.name).toBe("string");
      expect(dish.match).toBeGreaterThanOrEqual(0);
      expect(dish.match).toBeLessThanOrEqual(100);
    }
    const [a, b, c] = body.dishes.map((d: Body) => d.match);
    expect(a).toBeGreaterThanOrEqual(b);
    expect(b).toBeGreaterThanOrEqual(c);
  });

  it("returns a Result once the maximum number of Answers is reached", async () => {
    const answers = QUESTIONS.slice(0, MAX_QUESTIONS).map((q) => ({
      questionId: q.id,
      answer: "probably",
    }));
    const res = await step({ answers });
    expect(res.status).toBe(200);
    expect(res.body.type).toBe("result");
    expect(res.body.dishes).toHaveLength(3);
  });

  it("sets isRandomPick to true and returns 3 distinct Dishes when the Answers don't single out any Dish", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0.25);
    const res = await step({ answers: INDECISIVE_ANSWERS });
    expect(res.status).toBe(200);
    expect(res.body.type).toBe("result");
    expect(res.body.isRandomPick).toBe(true);
    expect(res.body.dishes).toHaveLength(3);
    const ids = res.body.dishes.map((d: Body) => d.id);
    expect(new Set(ids).size).toBe(3);
  });

  it("sets isRandomPick to false when the Answers point to a Dish", async () => {
    const answers = [
      { questionId: "q_spicy", answer: "yes" },
      { questionId: "q_chinese", answer: "yes" },
      { questionId: "q_rice", answer: "yes" },
      { questionId: "q_noodle", answer: "no" },
      { questionId: "q_warm", answer: "yes" },
      { questionId: "q_meat", answer: "no" },
      { questionId: "q_vege", answer: "yes" },
      { questionId: "q_sweet", answer: "no" },
    ];
    const res = await step({ answers });
    expect(res.body.type).toBe("result");
    expect(res.body.isRandomPick).toBe(false);
  });
});

describe("playStep: nothing internal is exposed", () => {
  it("leaves traits, probabilities and confidence out of Question and Result responses", async () => {
    const question = JSON.stringify((await step({ answers: [] })).body);
    const result = JSON.stringify(await playUntilResult("yes"));
    for (const text of [question, result]) {
      expect(text).not.toMatch(/traits|probabilit|confidence/i);
    }
  });
});

describe("playStep: 400 errors", () => {
  const code = async (body: unknown) => {
    const res = await step(body);
    expect(res.status).toBe(400);
    expect(typeof res.body.error.message).toBe("string");
    return res.body.error.code;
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
    const answers = QUESTIONS.slice(0, MAX_QUESTIONS + 1).map((q) => ({
      questionId: q.id,
      answer: "yes",
    }));
    expect(await code({ answers })).toBe("too_many_answers");
  });
});

describe("playStep: saving the Game", () => {
  const RESULT_ANSWERS = [
    { questionId: "q_spicy", answer: "yes" },
    { questionId: "q_chinese", answer: "yes" },
    { questionId: "q_rice", answer: "yes" },
    { questionId: "q_noodle", answer: "no" },
    { questionId: "q_warm", answer: "yes" },
    { questionId: "q_meat", answer: "no" },
    { questionId: "q_vege", answer: "yes" },
    { questionId: "q_sweet", answer: "no" },
  ];

  it("returns a UUID gameId with a Result and saves the Game so it reads back", async () => {
    const res = await step({ answers: RESULT_ANSWERS });
    expect(res.body.type).toBe("result");
    expect(res.body.gameId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
    const saved = await store.getGame(res.body.gameId);
    expect(saved?.answers).toEqual(RESULT_ANSWERS);
    expect(saved?.resultDishIds).toEqual(res.body.dishes.map((d: Body) => d.id));
    expect(saved?.isRandomPick).toBe(res.body.isRandomPick);
  });

  it("returns the Result with gameId null when saving throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const broken: GameStore = {
      ...store,
      saveGame: async () => {
        throw new Error("db down");
      },
    };
    const res = await step({ answers: RESULT_ANSWERS }, broken);
    expect(res.status).toBe(200);
    expect(res.body.type).toBe("result");
    expect(res.body.gameId).toBeNull();
    expect(res.body.dishes).toHaveLength(3);
  });

  it("saves nothing for a Question response", async () => {
    const saveGame = vi.fn(store.saveGame);
    const res = await step({ answers: [] }, { ...store, saveGame });
    expect(res.body.type).toBe("question");
    expect(res.body).not.toHaveProperty("gameId");
    expect(saveGame).not.toHaveBeenCalled();
  });
});
