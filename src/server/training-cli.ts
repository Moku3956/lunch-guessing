import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { modelSchema } from "../schemas/model.ts";
import { MODEL_PATH, readModel } from "./store/model-file.ts";
import { train, type TrainingFile } from "./training.ts";

const USAGE = `使い方: pnpm train <ファイルまたはディレクトリ>... [--model <path>] [--last-choice-id <n>]`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    model: { type: "string", default: MODEL_PATH },
    "last-choice-id": { type: "string" },
  },
});

if (positionals.length === 0) {
  console.error(USAGE);
  process.exit(2);
}

let lastChoiceId: number | undefined;
if (values["last-choice-id"] !== undefined) {
  lastChoiceId = Number(values["last-choice-id"]);
  if (!Number.isInteger(lastChoiceId) || lastChoiceId < 0) {
    console.error("--last-choice-id は 0 以上の整数で指定してください");
    process.exit(2);
  }
}

function collect(path: string): string[] {
  if (!statSync(path).isDirectory()) return [path];
  return readdirSync(path)
    .filter((name) => name.endsWith(".jsonl"))
    .map((name) => join(path, name));
}

const files: TrainingFile[] = [];
for (const path of positionals.flatMap(collect)) {
  const name = basename(path);
  if (files.some((f) => f.name === name)) {
    console.error(`同じ名前のファイルが複数あります: ${name}`);
    process.exit(2);
  }
  files.push({ name, content: readFileSync(path, "utf8") });
}

const model = readModel(values.model) ?? modelSchema.parse({});
const result = train(model, files, { date: new Date().toISOString().slice(0, 10) });

if ("errors" in result) {
  for (const e of result.errors) {
    console.error(`${e.file}${e.line ? `:${e.line}` : ""}: ${e.message}`);
  }
  console.error(`${result.errors.length} 件のエラーがあるため、学習を中止しました（モデルは変更していません）`);
  process.exit(1);
}

const next = lastChoiceId === undefined ? result.model : { ...result.model, lastExportedChoiceId: lastChoiceId };
// 欠けているファイルは空モデルとして比べる。変化がなければ書かない（Action が空の PR を作らないように）。
if (isDeepStrictEqual(next, model)) {
  console.log("モデルに変更はありません");
} else {
  writeFileSync(values.model, JSON.stringify(next, null, 2) + "\n");
}

if (result.accuracy.length === 0) {
  console.log("新しいファイルはありません");
} else {
  for (const a of result.accuracy) {
    console.log(
      `${a.source}: ${a.records} 件  top-1 ${(a.top1 * 100).toFixed(1)}%  top-3 ${(a.top3 * 100).toFixed(1)}%`,
    );
  }
}
