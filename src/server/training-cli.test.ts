import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const CLI = join(process.cwd(), "src", "server", "training-cli.ts");

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "train-cli-"));
  const data = join(dir, "data");
  mkdirSync(data);
  return { dir, data, model: join(dir, "model.json") };
}

function run(args: string[]): string {
  return execFileSync("node", [CLI, ...args], { encoding: "utf8" });
}

describe("training CLI", () => {
  it("does not create a model file when there is nothing to learn", () => {
    const { data, model } = setup();
    const out = run([data, "--model", model]);
    expect(existsSync(model)).toBe(false);
    expect(out).toContain("変更はありません");
  });

  it("writes the model when new data is learned, then leaves it alone on a rerun", () => {
    const { data, model } = setup();
    const record = { answers: [{ questionId: "q_noodle", answer: "yes" }], dishId: "curry" };
    writeFileSync(join(data, "a.jsonl"), JSON.stringify(record) + "\n");
    run([data, "--model", model]);
    expect(existsSync(model)).toBe(true);
    const first = readFileSync(model, "utf8");
    const out = run([data, "--model", model]);
    expect(readFileSync(model, "utf8")).toBe(first);
    expect(out).toContain("変更はありません");
  });
});
