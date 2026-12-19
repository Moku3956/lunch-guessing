import { describe, expect, it } from "vitest";
import { QUESTIONS } from "../data/dishes.ts";
import { MAX_QUESTIONS } from "../engine/akinator.ts";
import { playStep } from "../server/usecases/game.ts";
import { createTestStore } from "../server/infrastructure/test-store.ts";
import { resultResponseSchema, questionResponseSchema, stepResponseSchema } from "./game.ts";

const dish = (match: number) => ({ id: "a", name: "A", match });

describe("response schemas follow the contract", () => {
  it("requires exactly 3 dishes in a Result", () => {
    const base = { type: "result", gameId: null, isRandomPick: false };
    expect(resultResponseSchema.safeParse({ ...base, dishes: [dish(1), dish(1)] }).success).toBe(false);
    expect(resultResponseSchema.safeParse({ ...base, dishes: [dish(1), dish(1), dish(1)] }).success).toBe(true);
    expect(resultResponseSchema.safeParse({ ...base, dishes: Array(4).fill(dish(1)) }).success).toBe(false);
  });

  it("requires match to be an integer from 0 to 100", () => {
    const parse = (m: number) =>
      resultResponseSchema.safeParse({ type: "result", gameId: null, isRandomPick: false, dishes: Array(3).fill(dish(m)) }).success;
    expect(parse(0)).toBe(true);
    expect(parse(100)).toBe(true);
    expect(parse(101)).toBe(false);
    expect(parse(-1)).toBe(false);
    expect(parse(33.3)).toBe(false);
  });

  it("requires maxQuestions to be a positive integer", () => {
    const parse = (n: number) =>
      questionResponseSchema.safeParse({ type: "question", question: { id: "q", text: "t" }, maxQuestions: n }).success;
    expect(parse(8)).toBe(true);
    expect(parse(0)).toBe(false);
    expect(parse(2.5)).toBe(false);
  });

  it("requires gameId to be a UUID or null", () => {
    const parse = (gameId: unknown) =>
      resultResponseSchema.safeParse({ type: "result", gameId, isRandomPick: false, dishes: Array(3).fill(dish(1)) }).success;
    expect(parse(null)).toBe(true);
    expect(parse("3f2b8c1e-9d4a-4e5b-8a6c-1d2e3f4a5b6c")).toBe(true);
    expect(parse("not-a-uuid")).toBe(false);
    expect(parse(undefined)).toBe(false);
  });

  it("is satisfied by real playStep output", async () => {
    const store = await createTestStore();
    const empty = await playStep({ answers: [] }, () => store);
    expect(stepResponseSchema.safeParse(empty.ok && empty.response).success).toBe(true);
    const full = await playStep({
      answers: QUESTIONS.slice(0, MAX_QUESTIONS).map((q) => ({ questionId: q.id, answer: "probably" as const })),
    }, () => store);
    expect(stepResponseSchema.safeParse(full.ok && full.response).success).toBe(true);
  });
});
