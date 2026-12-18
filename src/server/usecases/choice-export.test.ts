import { describe, expect, it } from "vitest";
import { DISHES, QUESTIONS } from "../../data/dishes.ts";
import { modelSchema } from "../../schemas/model.ts";
import { exportChoices } from "./choice-export.ts";
import { createTestStore } from "../infrastructure/test-store.ts";
import { train } from "../../engine/training.ts";

const [q1, q2] = QUESTIONS.map((q) => q.id);
const [d1, d2, d3] = DISHES.map((d) => d.id);

const newGame = (answer: "yes" | "no") => ({
  answers: [
    { questionId: q1, answer },
    { questionId: q2, answer: "probably_not" as const },
  ],
  resultDishIds: [d1, d2, d3],
  isRandomPick: false,
});

async function choose(store: Awaited<ReturnType<typeof createTestStore>>, answer: "yes" | "no", dishId: string) {
  const id = await store.saveGame(newGame(answer));
  await store.recordChoice(id, dishId);
}

const lines = (content: string) => content.split("\n").filter(Boolean).map((l) => JSON.parse(l));

describe("exportChoices", () => {
  it("exports Choices in Training format, oldest first, joined with the Game's Answers", async () => {
    const store = await createTestStore();
    await choose(store, "yes", d2);
    await choose(store, "no", d1);
    const { content, lastChoiceId } = await exportChoices(store, 0);
    expect(content.endsWith("\n")).toBe(true);
    expect(lines(content)).toEqual([
      { answers: newGame("yes").answers, dishId: d2 },
      { answers: newGame("no").answers, dishId: d1 },
    ]);
    expect(lastChoiceId).toBe(2);
  });

  it("exports only Choices after the cursor", async () => {
    const store = await createTestStore();
    await choose(store, "yes", d1);
    await choose(store, "no", d2);
    const { content, lastChoiceId } = await exportChoices(store, 1);
    expect(lines(content)).toEqual([{ answers: newGame("no").answers, dishId: d2 }]);
    expect(lastChoiceId).toBe(2);
  });

  it("skips Games without a Choice", async () => {
    const store = await createTestStore();
    await store.saveGame(newGame("yes"));
    await choose(store, "no", d3);
    await store.saveGame(newGame("yes"));
    const { content, lastChoiceId } = await exportChoices(store, 0);
    expect(lines(content)).toHaveLength(1);
    expect(lastChoiceId).toBe(1);
  });

  it("returns empty content and the same cursor when nothing is new", async () => {
    const store = await createTestStore();
    expect(await exportChoices(store, 0)).toEqual({ content: "", lastChoiceId: 0 });
    await choose(store, "yes", d1);
    expect(await exportChoices(store, 1)).toEqual({ content: "", lastChoiceId: 1 });
    expect(await exportChoices(store, 7)).toEqual({ content: "", lastChoiceId: 7 });
  });

  it("produces content that Training accepts without errors", async () => {
    const store = await createTestStore();
    await choose(store, "yes", d1);
    await choose(store, "no", d2);
    const { content } = await exportChoices(store, 0);
    const result = train(modelSchema.parse({}), [{ name: "choices-1-2.jsonl", content }], { date: "2026-12-16" });
    expect("errors" in result).toBe(false);
  });
});
