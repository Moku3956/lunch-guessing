import { afterEach, describe, expect, it, vi } from "vitest";
import { QUESTIONS } from "../data/dishes.ts";
import { MAX_QUESTIONS } from "../engine/akinator.ts";
import { playStep } from "./game.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

type Body = Record<string, any>;

function step(body: unknown): { status: number; body: Body } {
  const out = playStep(body);
  return { status: out.status, body: out.body as Body };
}

/** 返ってきた Question に同じ Answer を返し続けて Result まで進める。 */
function playUntilResult(answer: string): Body {
  const answers: { questionId: string; answer: string }[] = [];
  for (let i = 0; i <= MAX_QUESTIONS; i++) {
    const res = step({ answers });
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
  it("returns a Question and maxQuestions for an empty Answer list", () => {
    const res = step({ answers: [] });
    expect(res.status).toBe(200);
    expect(res.body.type).toBe("question");
    expect(QUESTIONS.map((q) => q.id)).toContain(res.body.question.id);
    expect(typeof res.body.question.text).toBe("string");
    expect(res.body.question.text.length).toBeGreaterThan(0);
    expect(res.body.maxQuestions).toBe(MAX_QUESTIONS);
  });

  it("returns a Question that has not been answered yet for a partial history", () => {
    const answers = [
      { questionId: "q_spicy", answer: "yes" },
      { questionId: "q_rice", answer: "no" },
    ];
    for (let i = 0; i < 20; i++) {
      const res = step({ answers });
      expect(res.status).toBe(200);
      expect(res.body.type).toBe("question");
      expect(["q_spicy", "q_rice"]).not.toContain(res.body.question.id);
    }
  });
});

describe("playStep: Result responses", () => {
  it("returns exactly 3 Dishes with non-increasing Match in 0-100 once the Game finishes", () => {
    const body = playUntilResult("yes");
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

  it("returns a Result once the maximum number of Answers is reached", () => {
    const answers = QUESTIONS.slice(0, MAX_QUESTIONS).map((q) => ({
      questionId: q.id,
      answer: "probably",
    }));
    const res = step({ answers });
    expect(res.status).toBe(200);
    expect(res.body.type).toBe("result");
    expect(res.body.dishes).toHaveLength(3);
  });

  it("sets isRandomPick to true and returns 3 distinct Dishes when the Answers don't single out any Dish", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.25);
    const res = step({ answers: INDECISIVE_ANSWERS });
    expect(res.status).toBe(200);
    expect(res.body.type).toBe("result");
    expect(res.body.isRandomPick).toBe(true);
    expect(res.body.dishes).toHaveLength(3);
    const ids = res.body.dishes.map((d: Body) => d.id);
    expect(new Set(ids).size).toBe(3);
  });

  it("sets isRandomPick to false when the Answers point to a Dish", () => {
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
    const res = step({ answers });
    expect(res.body.type).toBe("result");
    expect(res.body.isRandomPick).toBe(false);
  });
});

describe("playStep: nothing internal is exposed", () => {
  it("leaves traits, probabilities and confidence out of Question and Result responses", () => {
    const question = JSON.stringify(step({ answers: [] }).body);
    const result = JSON.stringify(playUntilResult("yes"));
    for (const text of [question, result]) {
      expect(text).not.toMatch(/traits|probabilit|confidence/i);
    }
  });
});

describe("playStep: 400 errors", () => {
  const code = (body: unknown) => {
    const res = step(body);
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
  ])("returns invalid_request for %s", (_name, body) => {
    expect(code(body)).toBe("invalid_request");
  });

  it("returns unknown_question for a Question id that does not exist", () => {
    expect(code({ answers: [{ questionId: "q_nope", answer: "yes" }] })).toBe("unknown_question");
  });

  it("returns duplicate_question when the same Question is answered twice", () => {
    expect(
      code({
        answers: [
          { questionId: "q_spicy", answer: "yes" },
          { questionId: "q_spicy", answer: "no" },
        ],
      }),
    ).toBe("duplicate_question");
  });

  it("returns too_many_answers when there are more Answers than the maximum", () => {
    const answers = QUESTIONS.slice(0, MAX_QUESTIONS + 1).map((q) => ({
      questionId: q.id,
      answer: "yes",
    }));
    expect(code({ answers })).toBe("too_many_answers");
  });
});
