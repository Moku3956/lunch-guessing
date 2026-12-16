import type { AnswerLabel } from "@/schemas/game";

export interface SavedAnswer {
  questionId: string;
  answer: AnswerLabel;
}

export interface NewGame {
  answers: SavedAnswer[];
  /** 順位順の料理 id（3 件）。 */
  resultDishIds: string[];
  isRandomPick: boolean;
}

export interface SavedGame extends NewGame {
  id: string;
  createdAt: string;
}

export type RecordChoiceResult = { ok: true } | { ok: false; reason: "already_chosen" | "game_not_found" };

/** Choice に Game の回答を結合したもの（エクスポート用）。 */
export interface ChoiceWithAnswers {
  /** choices.id（自動採番の整数）。エクスポートのカーソル。 */
  id: number;
  dishId: string;
  answers: SavedAnswer[];
}

export interface GameStore {
  saveGame(game: NewGame): Promise<string>;
  getGame(gameId: string): Promise<SavedGame | null>;
  recordChoice(gameId: string, dishId: string): Promise<RecordChoiceResult>;
  /** id が afterChoiceId より大きい Choice を、id の昇順（古い順）で返す。 */
  listChoicesAfter(afterChoiceId: number): Promise<ChoiceWithAnswers[]>;
}
