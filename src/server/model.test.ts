import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { DISHES, QUESTIONS } from "../data/dishes.ts";
import { stepGame } from "../engine/akinator.ts";
import { loadDishes, loadDishesOrSeed, mergeModel } from "./model.ts";
import { modelSchema } from "../schemas/model.ts";
import { playStep } from "./game.ts";
import { createTestStore } from "./store/test-store.ts";

describe("mergeModel", () => {
  it("returns the seed values for an empty model", () => {
    expect(mergeModel(DISHES, modelSchema.parse({}))).toEqual(DISHES);
  });

  it("uses the model fit and falls back to the seed for fits it lacks", () => {
    const seedCurry = DISHES.find((d) => d.id === "curry")!;
    const model = modelSchema.parse({ fits: { curry: { q_spicy: { fit: -1, count: 5 } } } });
    const merged = mergeModel(DISHES, model).find((d) => d.id === "curry")!;
    expect(merged.traits.q_spicy).toBe(-1);
    expect(merged.traits.q_meat).toBe(seedCurry.traits.q_meat);
    expect(merged.name).toBe(seedCurry.name);
  });

  it("ignores model entries for unknown dishes or questions", () => {
    const model = modelSchema.parse({
      fits: { ghost: { q_spicy: { fit: 1, count: 1 } }, curry: { q_ghost: { fit: 1, count: 1 } } },
    });
    expect(mergeModel(DISHES, model)).toEqual(DISHES);
  });

  it("makes the Result follow a model that strongly favours one Dish", () => {
    const fits = Object.fromEntries(
      QUESTIONS.map((q) => [q.id, { fit: 1, count: 50 }]),
    );
    const model = modelSchema.parse({ fits: { zarusoba: fits } });
    const history = QUESTIONS.slice(0, 5).map((q) => ({ questionId: q.id, answer: 1.0 as const }));
    const result = stepGame(mergeModel(DISHES, model), QUESTIONS, history);
    expect(result.topDishes[0].dish.id).toBe("zarusoba");
  });
});

describe("loadDishes", () => {
  it("returns the seed as is when the model file does not exist", () => {
    expect(loadDishes(join(tmpdir(), "no-such-dir", "model.json"))).toBe(DISHES);
  });

  it("merges a model file from disk", () => {
    const dir = mkdtempSync(join(tmpdir(), "model-"));
    const path = join(dir, "model.json");
    writeFileSync(path, JSON.stringify({ fits: { curry: { q_spicy: { fit: -1, count: 2 } } } }));
    const curry = loadDishes(path).find((d) => d.id === "curry")!;
    expect(curry.traits.q_spicy).toBe(-1);
  });

  it("throws on an invalid model file", () => {
    const dir = mkdtempSync(join(tmpdir(), "model-"));
    const path = join(dir, "model.json");
    writeFileSync(path, JSON.stringify({ fits: { curry: { q_spicy: { fit: 9, count: 2 } } } }));
    expect(() => loadDishes(path)).toThrow();
  });
});

describe("loadDishesOrSeed", () => {
  it("logs the error and falls back to the seed on an invalid model file", () => {
    const dir = mkdtempSync(join(tmpdir(), "model-"));
    const path = join(dir, "model.json");
    writeFileSync(path, "{not json");
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(loadDishesOrSeed(path)).toBe(DISHES);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});

describe("playStep with no committed model file", () => {
  it("still plays", async () => {
    const store = await createTestStore();
    expect((await playStep({ answers: [] }, () => store)).status).toBe(200);
  });
});
