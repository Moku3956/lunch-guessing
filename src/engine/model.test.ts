import { describe, expect, it } from "vitest";
import { DISHES, QUESTIONS } from "../data/dishes.ts";
import { modelSchema } from "../schemas/model.ts";
import { stepGame } from "./akinator.ts";
import { mergeModel } from "./model.ts";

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
