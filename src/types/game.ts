export type AnswerValue = 1.0 | 0.5 | 0.0 | -0.5 | -1.0;

/** 5段階の回答ラベルと数値の対応（唯一の定義）。API と CLI が共有する。 */
export const ANSWER_SCALE = {
  yes: 1.0,
  probably: 0.5,
  neither: 0.0,
  probably_not: -0.5,
  no: -1.0,
} as const satisfies Record<string, AnswerValue>;

export interface Question {
  id: string;
  text: string;
}

export interface Dish {
  id: string;
  name: string;
  traits: Record<string, number>;
}

export interface AnswerHistory {
  questionId: string;
  answer: AnswerValue;
}

export interface RankedDish {
  dish: Dish;
  probability: number;
  matchRate: number;
}

export interface EngineResult {
  isFinished: boolean;
  isRandomPick: boolean;
  probabilities: Record<string, number>;
  topDishes: RankedDish[];
  confidence: number;
  nextQuestion?: Question;
}
