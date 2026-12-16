import { z } from "zod";

/** 1 つの Dish × Question の学習済みフィット値と、学習に使った Answer の件数。 */
export const fitEntrySchema = z.object({
  fit: z.number().min(-1).max(1),
  count: z.number().int().nonnegative(),
});

export const learnedFileSchema = z.object({
  name: z.string(),
  hash: z.string(),
});

export const accuracyEntrySchema = z.object({
  date: z.string(),
  source: z.string(),
  records: z.number().int().nonnegative(),
  top1: z.number().min(0).max(1),
  top3: z.number().min(0).max(1),
});

/** コミットされるモデルファイル（src/data/model.json）の形。 */
export const modelSchema = z.object({
  /** dishId -> questionId -> フィット値と件数。無いものはシードの値を使う。 */
  fits: z.record(z.string(), z.record(z.string(), fitEntrySchema)).default({}),
  learnedFiles: z.array(learnedFileSchema).default([]),
  /** 最後にエクスポートした Choice の id。未エクスポートは 0。 */
  lastExportedChoiceId: z.number().int().nonnegative().default(0),
  accuracy: z.array(accuracyEntrySchema).default([]),
});

export type FitEntry = z.infer<typeof fitEntrySchema>;
export type LearnedFile = z.infer<typeof learnedFileSchema>;
export type AccuracyEntry = z.infer<typeof accuracyEntrySchema>;
export type Model = z.infer<typeof modelSchema>;
