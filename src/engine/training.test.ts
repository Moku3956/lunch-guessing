import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { modelSchema, type Model } from "../schemas/model.ts";
import type { Dish, Question } from "../types/game.ts";
import { train, type TrainResult } from "./training.ts";

const questions: Question[] = [
  { id: "q1", text: "one" },
  { id: "q2", text: "two" },
];
const dishes: Dish[] = [
  { id: "a", name: "A", traits: { q1: 1, q2: 1 } },
  { id: "b", name: "B", traits: { q1: -1, q2: -1 } },
  { id: "c", name: "C", traits: { q1: 0, q2: 0 } },
  { id: "d", name: "D", traits: { q1: 1, q2: -1 } },
];
const seed = { dishes, questions };
const options = { date: "2026-12-16", seed };

const empty = (): Model => modelSchema.parse({});
const line = (dishId: string, answers: [string, string][]) =>
  JSON.stringify({ dishId, answers: answers.map(([questionId, answer]) => ({ questionId, answer })) });
const hash = (content: string) => createHash("sha256").update(content).digest("hex");

function ok(result: TrainResult) {
  if ("errors" in result) throw new Error(JSON.stringify(result.errors));
  return result;
}
function errors(result: TrainResult) {
  if (!("errors" in result)) throw new Error("expected errors");
  return result.errors;
}

describe("train: update rule", () => {
  it("moves the chosen dish's fit toward the answer with seed weight 20", () => {
    const content = line("a", [["q1", "no"]]) + "\n";
    const { model } = ok(train(empty(), [{ name: "x.jsonl", content }], options));
    // seed 1, answer -1: (1*20 + -1) / 21
    expect(model.fits.a.q1.fit).toBeCloseTo(19 / 21, 10);
    expect(model.fits.a.q1.count).toBe(1);
  });

  it("updates only the chosen dish and only answered questions", () => {
    const content = line("a", [["q1", "no"]]);
    const { model } = ok(train(empty(), [{ name: "x.jsonl", content }], options));
    expect(Object.keys(model.fits)).toEqual(["a"]);
    expect(Object.keys(model.fits.a)).toEqual(["q1"]);
  });

  it("skips neither answers", () => {
    const content = line("a", [["q1", "neither"], ["q2", "yes"]]);
    const { model } = ok(train(empty(), [{ name: "x.jsonl", content }], options));
    expect(model.fits.a.q1).toBeUndefined();
    expect(model.fits.a.q2.count).toBe(1);
  });

  it("builds on an existing fit and count", () => {
    const base = modelSchema.parse({ fits: { a: { q1: { fit: 0.5, count: 10 } } } });
    const content = line("a", [["q1", "probably_not"]]);
    const { model } = ok(train(base, [{ name: "x.jsonl", content }], options));
    // (0.5*30 + -0.5) / 31
    expect(model.fits.a.q1.fit).toBeCloseTo(14.5 / 31, 10);
    expect(model.fits.a.q1.count).toBe(11);
  });

  it("applies lines in order and files in name order", () => {
    const f1 = { name: "b.jsonl", content: line("a", [["q1", "yes"]]) };
    const f2 = { name: "a.jsonl", content: line("a", [["q1", "no"]]) };
    const r1 = ok(train(empty(), [f1, f2], options));
    const r2 = ok(train(empty(), [f2, f1], options));
    expect(r1).toEqual(r2);
    expect(r1.accuracy.map((e) => e.source)).toEqual(["a.jsonl", "b.jsonl"]);
    // a.jsonl first: 1 -> 19/21, then yes: (19/21*21 + 1)/22 = 20/22
    expect(r1.model.fits.a.q1.fit).toBeCloseTo(20 / 22, 10);
  });

  it("does not mutate the input model", () => {
    const base = empty();
    ok(train(base, [{ name: "x.jsonl", content: line("a", [["q1", "no"]]) }], options));
    expect(base).toEqual(empty());
  });

  it("records the learned file with name and content hash", () => {
    const content = line("a", [["q1", "no"]]) + "\n";
    const { model } = ok(train(empty(), [{ name: "x.jsonl", content }], options));
    expect(model.learnedFiles).toEqual([{ name: "x.jsonl", hash: hash(content) }]);
  });

  it("ignores blank lines", () => {
    const content = `\n${line("a", [["q1", "no"]])}\n\n   \n${line("a", [["q1", "no"]])}\n`;
    const { model } = ok(train(empty(), [{ name: "x.jsonl", content }], options));
    expect(model.fits.a.q1.count).toBe(2);
  });
});

describe("train: learned files", () => {
  it("skips a file whose name and hash are already learned, with no accuracy entry", () => {
    const content = line("a", [["q1", "no"]]);
    const first = ok(train(empty(), [{ name: "x.jsonl", content }], options));
    const second = ok(train(first.model, [{ name: "x.jsonl", content }], options));
    expect(second.model).toEqual(first.model);
    expect(second.accuracy).toEqual([]);
  });

  it("rejects a learned name with changed content", () => {
    const first = ok(train(empty(), [{ name: "x.jsonl", content: line("a", [["q1", "no"]]) }], options));
    const errs = errors(train(first.model, [{ name: "x.jsonl", content: line("a", [["q1", "yes"]]) }], options));
    expect(errs).toHaveLength(1);
    expect(errs[0].file).toBe("x.jsonl");
  });

  it("does not validate the body of a skipped file", () => {
    const content = "not json";
    const model = modelSchema.parse({ learnedFiles: [{ name: "x.jsonl", hash: hash(content) }] });
    const result = ok(train(model, [{ name: "x.jsonl", content }], options));
    expect(result.model).toEqual(model);
  });
});

describe("train: validation", () => {
  const bad = (content: string) => errors(train(empty(), [{ name: "f.jsonl", content }], options));

  it("reports bad JSON with file and line", () => {
    const errs = bad(`${line("a", [["q1", "yes"]])}\n\n{oops`);
    expect(errs).toHaveLength(1);
    expect(errs[0]).toMatchObject({ file: "f.jsonl", line: 3 });
  });

  it("reports wrong shape", () => {
    expect(bad(JSON.stringify({ dishId: "a" }))).toHaveLength(1);
    expect(bad(JSON.stringify({ answers: [{ questionId: "q1" }], dishId: "a" }))).toHaveLength(1);
  });

  it("reports unknown question, duplicate question, unknown label, unknown dish, no answers", () => {
    expect(bad(line("a", [["zzz", "yes"]]))).toHaveLength(1);
    expect(bad(line("a", [["q1", "yes"], ["q1", "no"]]))).toHaveLength(1);
    expect(bad(line("a", [["q1", "maybe"]]))).toHaveLength(1);
    expect(bad(line("zzz", [["q1", "yes"]]))).toHaveLength(1);
    expect(bad(line("a", []))).toHaveLength(1);
  });

  it("lists every bad record across files and returns no model", () => {
    const result = train(
      empty(),
      [
        { name: "b.jsonl", content: `${line("zzz", [["q1", "yes"]])}\n${line("a", [["q1", "yes"]])}\n{bad` },
        { name: "a.jsonl", content: line("a", [["q9", "yes"]]) },
      ],
      options,
    );
    const errs = errors(result);
    expect(errs.map((e) => [e.file, e.line])).toEqual([
      ["a.jsonl", 1],
      ["b.jsonl", 1],
      ["b.jsonl", 3],
    ]);
    expect("model" in result).toBe(false);
  });
});

describe("train: accuracy", () => {
  it("measures top-1 and top-3 with the pre-run model, one entry per file", () => {
    const content = [
      line("a", [["q1", "yes"], ["q2", "yes"]]), // a ranks 1st
      line("c", [["q1", "yes"], ["q2", "yes"]]), // c ranks 3rd (a, d?, ...) see below
      line("b", [["q1", "yes"], ["q2", "yes"]]), // b ranks last
    ].join("\n");
    const { accuracy } = ok(train(empty(), [{ name: "x.jsonl", content }], options));
    expect(accuracy).toHaveLength(1);
    expect(accuracy[0]).toMatchObject({ date: "2026-12-16", source: "x.jsonl", records: 3 });
    // yes,yes: a best, then c (0.5 both) vs d (q1 match 1, q2 mismatch 0): c > d, b worst
    // ranks: a=1, c=2, b=4 -> top1 1/3, top3 2/3
    expect(accuracy[0].top1).toBeCloseTo(1 / 3, 10);
    expect(accuracy[0].top3).toBeCloseTo(2 / 3, 10);
  });

  it("scores later files with the pre-run model, not the one updated by earlier files", () => {
    const rec = line("c", [["q1", "yes"], ["q2", "yes"]]);
    // many records teaching c towards yes/yes would change the ranking if the model were updated between files
    const teach = Array.from({ length: 200 }, () => rec).join("\n");
    const { accuracy } = ok(
      train(empty(), [
        { name: "1.jsonl", content: teach },
        { name: "2.jsonl", content: rec },
      ], options),
    );
    expect(accuracy[0].top1).toBe(0); // c is never first with seed
    expect(accuracy[1].top1).toBe(0);
  });

  it("uses learned fits of the existing model, not only the seed", () => {
    const model = modelSchema.parse({ fits: { a: { q1: { fit: -1, count: 5 } }, c: { q1: { fit: 1, count: 5 }, q2: { fit: 1, count: 5 } } } });
    const { accuracy } = ok(train(model, [{ name: "x.jsonl", content: line("c", [["q1", "yes"], ["q2", "yes"]]) }], options));
    expect(accuracy[0].top1).toBe(1);
  });

  it("is deterministic", () => {
    const files = [{ name: "x.jsonl", content: line("a", [["q1", "yes"]]) }];
    expect(train(empty(), files, options)).toEqual(train(empty(), files, options));
  });

  it("works against the real seed by default", () => {
    const result = ok(
      train(empty(), [{ name: "x.jsonl", content: line("kakeudon", [["q_noodle", "yes"]]) }], { date: "2026-12-16" }),
    );
    expect(result.model.fits.kakeudon.q_noodle.count).toBe(1);
  });
});
