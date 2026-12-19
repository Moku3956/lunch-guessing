import { isDeepStrictEqual } from "node:util";
import { train, type TrainingError, type TrainingFile } from "../../engine/training.ts";
import { modelSchema, type AccuracyEntry } from "../../schemas/model.ts";
import { readModel, writeModel } from "../infrastructure/model-file.ts";

export interface TrainModelOptions {
  modelPath: string;
  /** Accuracy エントリに書く日付。 */
  date: string;
  /** 指定すると、モデルの lastExportedChoiceId をこの値にする。 */
  lastChoiceId?: number;
}

export type TrainModelOutcome =
  | { ok: true; changed: boolean; accuracy: AccuracyEntry[] }
  | { ok: false; errors: TrainingError[] };

/**
 * 学習のユースケース。モデルファイルを読み、学習し、変化があれば書き戻す。
 * 不正なレコードがあればモデルは変更しない。
 */
export function trainModel(files: TrainingFile[], options: TrainModelOptions): TrainModelOutcome {
  const model = readModel(options.modelPath) ?? modelSchema.parse({});
  const result = train(model, files, { date: options.date });
  if ("errors" in result) return { ok: false, errors: result.errors };

  const next =
    options.lastChoiceId === undefined ? result.model : { ...result.model, lastExportedChoiceId: options.lastChoiceId };
  // 欠けているファイルは空モデルとして比べる。変化がなければ書かない（Action が空の PR を作らないように）。
  const changed = !isDeepStrictEqual(next, model);
  if (changed) writeModel(options.modelPath, next);
  return { ok: true, changed, accuracy: result.accuracy };
}
