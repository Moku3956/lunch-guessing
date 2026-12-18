import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { trainModel } from "./train-model.ts";

const DATE = "2026-12-18";
const GOOD = {
  name: "a.jsonl",
  content: JSON.stringify({ answers: [{ questionId: "q_spicy", answer: "yes" }], dishId: "curry" }) + "\n",
};

function modelPath(): string {
  return join(mkdtempSync(join(tmpdir(), "train-model-")), "model.json");
}

describe("trainModel", () => {
  it("writes the model when it changes, then reports no change on a rerun", () => {
    const path = modelPath();
    const first = trainModel([GOOD], { modelPath: path, date: DATE });
    expect(first).toMatchObject({ ok: true, changed: true });
    const written = readFileSync(path, "utf8");

    const second = trainModel([GOOD], { modelPath: path, date: DATE });
    expect(second).toMatchObject({ ok: true, changed: false });
    expect(readFileSync(path, "utf8")).toBe(written);
  });

  it("sets lastExportedChoiceId when given", () => {
    const path = modelPath();
    trainModel([], { modelPath: path, date: DATE, lastChoiceId: 7 });
    expect(JSON.parse(readFileSync(path, "utf8")).lastExportedChoiceId).toBe(7);
  });

  it("returns the errors and leaves the model file alone for invalid records", () => {
    const path = modelPath();
    const out = trainModel([{ name: "bad.jsonl", content: "{nope\n" }], { modelPath: path, date: DATE });
    expect(out.ok).toBe(false);
    expect(existsSync(path)).toBe(false);
  });
});
