import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { DISHES } from "../../data/dishes.ts";
import { loadDishes, loadDishesOrSeed } from "./model-file.ts";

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
