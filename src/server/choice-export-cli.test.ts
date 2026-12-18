import { describe, expect, it } from "vitest";
import { resolve } from "node:path";
import { choiceFileName, isInside } from "./choice-export-cli-lib.ts";

describe("choice export CLI helpers", () => {
  it("names the file by Choice id range", () => {
    expect(choiceFileName(3, 10)).toBe("choices-4-10.jsonl");
  });

  it("detects paths inside a directory", () => {
    const repo = resolve("/work/repo");
    expect(isInside(repo, resolve("/work/repo/out"))).toBe(true);
    expect(isInside(repo, repo)).toBe(true);
    expect(isInside(repo, resolve("/work/repo/../elsewhere"))).toBe(false);
    expect(isInside(repo, resolve("/work/repo-other"))).toBe(false);
  });
});
