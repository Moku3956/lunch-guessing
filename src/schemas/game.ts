import { z } from "zod";

export const ANSWER_LABELS = ["yes", "probably", "neither", "probably_not", "no"] as const;

export const answerLabelSchema = z.enum(ANSWER_LABELS);

/** 1 つの回答。API・学習データ・保存済み Game で共通。 */
export const savedAnswerSchema = z.object({
  questionId: z.string(),
  answer: answerLabelSchema,
});

export const stepRequestSchema = z.object({
  answers: z.array(savedAnswerSchema),
});

export const choiceRequestSchema = z.object({
  gameId: z.uuid(),
  dishId: z.string(),
});

export const questionResponseSchema = z.object({
  type: z.literal("question"),
  question: z.object({ id: z.string(), text: z.string() }),
  maxQuestions: z.number().int().positive(),
});

export const resultResponseSchema = z.object({
  type: z.literal("result"),
  gameId: z.uuid().nullable(),
  isRandomPick: z.boolean(),
  dishes: z
    .array(z.object({ id: z.string(), name: z.string(), match: z.number().int().min(0).max(100) }))
    .length(3),
});

export const errorCodeSchema = z.enum([
  "invalid_request",
  "unknown_question",
  "duplicate_question",
  "too_many_answers",
  "dish_not_in_result",
  "unknown_game",
  "choice_already_made",
]);

export const errorResponseSchema = z.object({
  error: z.object({ code: errorCodeSchema, message: z.string() }),
});

export const stepResponseSchema = z.union([questionResponseSchema, resultResponseSchema]);

export type SavedAnswer = z.infer<typeof savedAnswerSchema>;
export type AnswerLabel = z.infer<typeof answerLabelSchema>;
export type StepRequest = z.infer<typeof stepRequestSchema>;
export type ChoiceRequest = z.infer<typeof choiceRequestSchema>;
export type QuestionResponse = z.infer<typeof questionResponseSchema>;
export type ResultResponse = z.infer<typeof resultResponseSchema>;
export type ErrorCode = z.infer<typeof errorCodeSchema>;
export type ErrorResponse = z.infer<typeof errorResponseSchema>;
export type StepResponse = z.infer<typeof stepResponseSchema>;
