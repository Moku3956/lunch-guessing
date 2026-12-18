import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { createDbClient } from "./infrastructure/db/client.ts";
import { exportChoices } from "./usecases/choice-export.ts";
import { choiceFileName, isInside } from "./choice-export-cli-lib.ts";
import { MODEL_PATH, readModel } from "./infrastructure/model-file.ts";
import { createLibsqlGameStore } from "./infrastructure/libsql-game-store.ts";

const USAGE = `使い方: pnpm export-choices --out <リポジトリ外のディレクトリ> [--model <path>]`;

const { values } = parseArgs({
  options: {
    out: { type: "string" },
    model: { type: "string", default: MODEL_PATH },
  },
});

if (!values.out) {
  console.error(USAGE);
  process.exit(2);
}

function repoRoot(): string {
  try {
    return execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return process.cwd();
  }
}

/** 存在する最も近い祖先を realpath で解決し、シンボリックリンク越しの抜け道を塞ぐ。 */
function realResolve(path: string): string {
  let current = resolve(path);
  const rest: string[] = [];
  while (!existsSync(current) && dirname(current) !== current) {
    rest.unshift(current.slice(dirname(current).length + 1));
    current = dirname(current);
  }
  return join(realpathSync(current), ...rest);
}

const outDir = realResolve(values.out);
if (isInside(realResolve(repoRoot()), outDir)) {
  console.error(`出力先がリポジトリ内です: ${outDir}（プレイヤーのデータはリポジトリに置かないでください）`);
  process.exit(2);
}

const after = readModel(values.model)?.lastExportedChoiceId ?? 0;
const client = createDbClient();
let result;
try {
  result = await exportChoices(createLibsqlGameStore(client), after);
} finally {
  client.close();
}

let file = "";
if (result.content !== "") {
  mkdirSync(outDir, { recursive: true });
  file = join(outDir, choiceFileName(after, result.lastChoiceId));
  writeFileSync(file, result.content);
}

// 機械可読な出力（GITHUB_OUTPUT 形式の key=value）。新しい Choice がなければ file は空。
const lines = [`file=${file}`, `last_choice_id=${result.lastChoiceId}`, `has_new=${file !== ""}`];
console.log(lines.join("\n"));
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, lines.join("\n") + "\n");
