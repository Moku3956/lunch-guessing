import { z } from "zod";

export const ANSWER_LABELS = ["yes", "probably", "neither", "probably_not", "no"] as const;

export const answerLabelSchema = z.enum(ANSWER_LABELS);

export const stepRequestSchema = z.object({
  answers: z.array(
    z.object({
      questionId: z.string(),
      answer: answerLabelSchema,
    }),
  ),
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
]);

export const errorResponseSchema = z.object({
  error: z.object({ code: errorCodeSchema, message: z.string() }),
});

export const stepResponseSchema = z.union([questionResponseSchema, resultResponseSchema]);

export type AnswerLabel = z.infer<typeof answerLabelSchema>;
export type StepRequest = z.infer<typeof stepRequestSchema>;
export type QuestionResponse = z.infer<typeof questionResponseSchema>;
export type ResultResponse = z.infer<typeof resultResponseSchema>;
export type ErrorCode = z.infer<typeof errorCodeSchema>;
export type ErrorResponse = z.infer<typeof errorResponseSchema>;
export type StepResponse = z.infer<typeof stepResponseSchema>;
