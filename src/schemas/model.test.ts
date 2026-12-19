import { describe, expect, it } from "vitest";
import { modelSchema } from "./model.ts";

describe("modelSchema", () => {
  it("accepts a full model and rejects a fit outside [-1, 1]", () => {
    const ok = {
      fits: { curry: { q_spicy: { fit: 0.9, count: 3 } } },
      learnedFiles: [{ name: "a.jsonl", hash: "abc" }],
      lastExportedChoiceId: 12,
      accuracy: [{ date: "2026-12-16", source: "a.jsonl", records: 10, top1: 0.4, top3: 0.7 }],
    };
    expect(modelSchema.parse(ok)).toEqual(ok);
    const bad = { ...ok, fits: { curry: { q_spicy: { fit: 1.5, count: 3 } } } };
    expect(modelSchema.safeParse(bad).success).toBe(false);
  });

  it("fills defaults for an empty object", () => {
    expect(modelSchema.parse({})).toEqual({
      fits: {},
      learnedFiles: [],
      lastExportedChoiceId: 0,
      accuracy: [],
    });
  });
});
