import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QUESTIONS } from "../../data/dishes.ts";
import { MAX_QUESTIONS } from "../../engine/akinator.ts";
import type { AnswerLabel, StepRequest } from "../../schemas/game.ts";
import { playStep, type StepRejection } from "./game.ts";
import type { GameStore } from "../infrastructure/game-store.ts";
import { createTestStore } from "../infrastructure/test-store.ts";

let store: GameStore;

beforeEach(async () => {
  store = await createTestStore();
});

afterEach(() => {
  vi.restoreAllMocks();
});

type Body = Record<string, any>;

/** Question か Result が返ることを確かめ、その中身を返す。 */
async function step(request: StepRequest, s: GameStore = store): Promise<Body> {
  const out = await playStep(request, () => s);
  if (!out.ok) throw new Error(`unexpected rejection: ${out.rejection.reason}`);
  return out.response as Body;
}

async function rejection(request: StepRequest): Promise<StepRejection> {
  const out = await playStep(request, () => store);
  if (out.ok) throw new Error("expected a rejection");
  return out.rejection;
}

/** 返ってきた Question に同じ Answer を返し続けて Result まで進める。 */
async function playUntilResult(answer: AnswerLabel): Promise<Body> {
  const answers: StepRequest["answers"] = [];
  for (let i = 0; i <= MAX_QUESTIONS; i++) {
    const body = await step({ answers });
    if (body.type === "result") return body;
    answers.push({ questionId: body.question.id, answer });
  }
  throw new Error("game did not finish within the maximum number of questions");
}

// 実データで、8問の回答後に1位の確率がエンジンの「定まらない」しきい値以下になる履歴。
// neither を8回返すだけでは1位が十分高く、ランダム選出にはならない。
const INDECISIVE_ANSWERS: StepRequest["answers"] = [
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
    expect(res.type).toBe("question");
    expect(QUESTIONS.map((q) => q.id)).toContain(res.question.id);
    expect(typeof res.question.text).toBe("string");
    expect(res.question.text.length).toBeGreaterThan(0);
    expect(res.maxQuestions).toBe(MAX_QUESTIONS);
  });

  it("returns a Question that has not been answered yet for a partial history", async () => {
    const answers: StepRequest["answers"] = [
      { questionId: "q_spicy", answer: "yes" },
      { questionId: "q_rice", answer: "no" },
    ];
    for (let i = 0; i < 20; i++) {
      const res = await step({ answers });
        expect(res.type).toBe("question");
      expect(["q_spicy", "q_rice"]).not.toContain(res.question.id);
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
      answer: "probably" as const,
    }));
    const res = await step({ answers });
    expect(res.type).toBe("result");
    expect(res.dishes).toHaveLength(3);
  });

  it("sets isRandomPick to true and returns 3 distinct Dishes when the Answers don't single out any Dish", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0.25);
    const res = await step({ answers: INDECISIVE_ANSWERS });
    expect(res.type).toBe("result");
    expect(res.isRandomPick).toBe(true);
    expect(res.dishes).toHaveLength(3);
    const ids = res.dishes.map((d: Body) => d.id);
    expect(new Set(ids).size).toBe(3);
  });

  it("sets isRandomPick to false when the Answers point to a Dish", async () => {
    const answers: StepRequest["answers"] = [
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
    expect(res.type).toBe("result");
    expect(res.isRandomPick).toBe(false);
  });
});

describe("playStep: nothing internal is exposed", () => {
  it("leaves traits, probabilities and confidence out of Question and Result responses", async () => {
    const question = JSON.stringify(await step({ answers: [] }));
    const result = JSON.stringify(await playUntilResult("yes"));
    for (const text of [question, result]) {
      expect(text).not.toMatch(/traits|probabilit|confidence/i);
    }
  });
});

describe("playStep: rejections", () => {
  it("rejects a Question id that does not exist", async () => {
    expect(await rejection({ answers: [{ questionId: "q_nope", answer: "yes" }] })).toEqual({
      reason: "unknown_question",
      questionId: "q_nope",
    });
  });

  it("rejects the same Question answered twice", async () => {
    expect(
      await rejection({
        answers: [
          { questionId: "q_spicy", answer: "yes" },
          { questionId: "q_spicy", answer: "no" },
        ],
      }),
    ).toEqual({ reason: "duplicate_question", questionId: "q_spicy" });
  });

  it("rejects more Answers than the maximum", async () => {
    const answers = QUESTIONS.slice(0, MAX_QUESTIONS + 1).map((q) => ({
      questionId: q.id,
      answer: "yes" as const,
    }));
    expect(await rejection({ answers })).toEqual({ reason: "too_many_answers", max: MAX_QUESTIONS });
  });
});

describe("playStep: saving the Game", () => {
  const RESULT_ANSWERS: StepRequest["answers"] = [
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
    expect(res.type).toBe("result");
    expect(res.gameId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
    const saved = await store.getGame(res.gameId);
    expect(saved?.answers).toEqual(RESULT_ANSWERS);
    expect(saved?.resultDishIds).toEqual(res.dishes.map((d: Body) => d.id));
    expect(saved?.isRandomPick).toBe(res.isRandomPick);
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
    expect(res.type).toBe("result");
    expect(res.gameId).toBeNull();
    expect(res.dishes).toHaveLength(3);
  });

  it("saves nothing for a Question response", async () => {
    const saveGame = vi.fn(store.saveGame);
    const res = await step({ answers: [] }, { ...store, saveGame });
    expect(res.type).toBe("question");
    expect(res).not.toHaveProperty("gameId");
    expect(saveGame).not.toHaveBeenCalled();
  });
});
