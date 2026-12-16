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

export interface GameStore {
  saveGame(game: NewGame): Promise<string>;
  getGame(gameId: string): Promise<SavedGame | null>;
  recordChoice(gameId: string, dishId: string): Promise<RecordChoiceResult>;
}
