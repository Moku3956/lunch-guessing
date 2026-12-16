import { createHash } from "node:crypto";
import { z } from "zod";
import { calculateProbabilities } from "../engine/akinator.ts";
import { DISHES, QUESTIONS } from "../data/dishes.ts";
import { answerLabelSchema } from "../schemas/game.ts";
import type { AccuracyEntry, Model } from "../schemas/model.ts";
import { ANSWER_SCALE, type AnswerHistory, type Dish, type Question } from "../types/game.ts";
import { mergeModel } from "./model.ts";

/** シードの値が「何ゲーム分」の重みを持つか。 */
export const SEED_WEIGHT = 20;

export interface TrainingFile {
  name: string;
  content: string;
}

/** 検証エラー。line は 1 始まり。ファイル全体のエラーでは省略。 */
export interface TrainingError {
  file: string;
  line?: number;
  message: string;
}

export interface TrainOptions {
  /** Accuracy エントリに書く日付（純粋関数にするため呼び出し側が渡す）。 */
  date: string;
  /** テスト用。省略時は本物のシード。 */
  seed?: { dishes: Dish[]; questions: Question[] };
}

export type TrainResult =
  | { model: Model; accuracy: AccuracyEntry[] }
  | { errors: TrainingError[] };

const recordSchema = z.object({
  answers: z.array(z.object({ questionId: z.string(), answer: answerLabelSchema })),
  dishId: z.string(),
});
type TrainingRecord = z.infer<typeof recordSchema>;

const hashOf = (content: string) => createHash("sha256").update(content).digest("hex");

function parseFile(
  file: TrainingFile,
  dishIds: Set<string>,
  questionIds: Set<string>,
  errors: TrainingError[],
): TrainingRecord[] {
  const records: TrainingRecord[] = [];
  file.content.split(/\r?\n/).forEach((text, index) => {
    if (text.trim() === "") return;
    const line = index + 1;
    const fail = (message: string) => errors.push({ file: file.name, line, message });

    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      return fail("JSON として読めません");
    }
    const parsed = recordSchema.safeParse(json);
    if (!parsed.success) return fail(`形式が正しくありません: ${parsed.error.issues[0]?.message}`);
    const record = parsed.data;

    const problems: string[] = [];
    if (record.answers.length === 0) problems.push("answers が空です");
    const seen = new Set<string>();
    for (const { questionId } of record.answers) {
      if (!questionIds.has(questionId)) problems.push(`未知の Question: ${questionId}`);
      else if (seen.has(questionId)) problems.push(`Question が重複しています: ${questionId}`);
      seen.add(questionId);
    }
    if (!dishIds.has(record.dishId)) problems.push(`未知の Dish: ${record.dishId}`);
    if (problems.length > 0) return fail(problems.join(" / "));
    records.push(record);
  });
  return records;
}

/** 学習前のモデルで、各レコードの Dish が確率順位の何位に来るかから top-1 / top-3 を出す。 */
function measureAccuracy(dishes: Dish[], records: TrainingRecord[], source: string, date: string): AccuracyEntry {
  let top1 = 0;
  let top3 = 0;
  for (const record of records) {
    const history: AnswerHistory[] = record.answers.map((a) => ({
      questionId: a.questionId,
      answer: ANSWER_SCALE[a.answer],
    }));
    const probabilities = calculateProbabilities(dishes, history);
    // 確率の降順。同率はシードの並び順（安定ソート）。
    const ranked = dishes.map((d) => d.id).sort((x, y) => probabilities[y] - probabilities[x]);
    const rank = ranked.indexOf(record.dishId);
    if (rank === 0) top1++;
    if (rank < 3) top3++;
  }
  return { date, source, records: records.length, top1: top1 / records.length, top3: top3 / records.length };
}

/**
 * JSONL ファイルから Guesser を学習する純粋関数。ファイル I/O はしない。
 * 検証エラーが 1 つでもあれば全体を拒否し、{ errors } を返す。
 */
export function train(model: Model, files: TrainingFile[], options: TrainOptions): TrainResult {
  const { dishes: seedDishes, questions } = options.seed ?? { dishes: DISHES, questions: QUESTIONS };
  const dishIds = new Set(seedDishes.map((d) => d.id));
  const questionIds = new Set(questions.map((q) => q.id));
  const sorted = [...files].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  const errors: TrainingError[] = [];
  const batches: { name: string; records: TrainingRecord[] }[] = [];
  for (const file of sorted) {
    const learned = model.learnedFiles.find((f) => f.name === file.name);
    if (learned) {
      if (learned.hash !== hashOf(file.content)) {
        errors.push({ file: file.name, message: "学習済みのファイルと同じ名前で内容が変わっています。新しいデータは新しいファイルに入れてください" });
      }
      continue;
    }
    batches.push({ name: file.name, records: parseFile(file, dishIds, questionIds, errors) });
  }
  if (errors.length > 0) return { errors };

  // Accuracy は実行前のモデルで測る
  const current = mergeModel(seedDishes, model);
  const accuracy = batches
    .filter((b) => b.records.length > 0)
    .map((b) => measureAccuracy(current, b.records, b.name, options.date));

  const fits = structuredClone(model.fits);
  const seedById = new Map(seedDishes.map((d) => [d.id, d]));
  for (const { records } of batches) {
    for (const record of records) {
      const dishFits = (fits[record.dishId] ??= {});
      for (const { questionId, answer } of record.answers) {
        if (answer === "neither") continue;
        const entry = (dishFits[questionId] ??= {
          fit: seedById.get(record.dishId)?.traits[questionId] ?? 0,
          count: 0,
        });
        entry.fit = (entry.fit * (SEED_WEIGHT + entry.count) + ANSWER_SCALE[answer]) / (SEED_WEIGHT + entry.count + 1);
        entry.count += 1;
      }
    }
  }

  return {
    model: {
      ...model,
      fits,
      learnedFiles: [
        ...model.learnedFiles,
        ...batches.map((b) => ({ name: b.name, hash: hashOf(files.find((f) => f.name === b.name)!.content) })),
      ],
      accuracy: [...model.accuracy, ...accuracy],
    },
    accuracy,
  };
}
