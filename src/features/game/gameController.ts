import type { AnswerLabel, ResultResponse, SavedAnswer } from "@/schemas/game";
import type { GameClient } from "./gameClient";

export type Question = { id: string; text: string };

/** 質問画面に出す共通の情報。Question 番号と進捗は answers から導く。 */
type Asked = {
  question: Question;
  answers: SavedAnswer[];
  questionNumber: number;
  maxQuestions: number;
};

export type GameState =
  | { status: "idle" }
  | ({ status: "asking" } & Asked)
  | ({ status: "loading" } & Asked)
  | { status: "thinking"; maxQuestions: number; result: ResultResponse }
  | { status: "result"; maxQuestions: number; result: ResultResponse }
  | { status: "error"; maxQuestions: number };

export type GameController = {
  getState(): GameState;
  subscribe(listener: (state: GameState) => void): () => void;
  start(): Promise<void>;
  answer(label: AnswerLabel): Promise<void>;
  restart(): Promise<void>;
};

export type GameControllerOptions = {
  /** Result を出す前の Thinking の長さ（ミリ秒）。 */
  thinkingMs?: number;
};

const DEFAULT_THINKING_MS = 1500;
const DEFAULT_MAX_QUESTIONS = 8;

export function createGameController(
  client: GameClient,
  { thinkingMs = DEFAULT_THINKING_MS }: GameControllerOptions = {},
): GameController {
  let state: GameState = { status: "idle" };
  // restart 後に古い応答が状態を上書きしないための世代番号
  let generation = 0;
  const listeners = new Set<(state: GameState) => void>();

  function set(next: GameState) {
    state = next;
    for (const listener of [...listeners]) listener(state);
  }

  /** answers を送り、応答に合わせて状態を進める。 */
  async function step(answers: SavedAnswer[]) {
    const gen = generation;
    const maxQuestions = "maxQuestions" in state ? state.maxQuestions : DEFAULT_MAX_QUESTIONS;
    try {
      const response = await client.step(answers);
      if (gen !== generation) return;
      if (response.type === "question") {
        set({
          status: "asking",
          question: response.question,
          answers,
          questionNumber: answers.length + 1,
          maxQuestions: response.maxQuestions,
        });
        return;
      }
      set({ status: "thinking", maxQuestions, result: response });
      await new Promise((resolve) => setTimeout(resolve, thinkingMs));
      if (gen !== generation) return;
      set({ status: "result", maxQuestions, result: response });
    } catch {
      if (gen !== generation) return;
      set({ status: "error", maxQuestions });
    }
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    start: () => step([]),
    async answer(label) {
      if (state.status !== "asking") return;
      const answers = [...state.answers, { questionId: state.question.id, answer: label }];
      set({ ...state, status: "loading", answers });
      await step(answers);
    },
    restart() {
      generation += 1;
      state = { status: "idle" };
      return step([]);
    },
  };
}

/** 進捗バーの割合（0〜1）。Result が届いたら満杯。 */
export function progressOf(state: GameState): number {
  if (state.status === "idle") return 0;
  if (state.status === "thinking" || state.status === "result") return 1;
  if (state.status === "error") return 0;
  return Math.min(state.questionNumber / state.maxQuestions, 1);
}
