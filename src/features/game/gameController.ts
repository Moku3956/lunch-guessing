import type { AnswerLabel, ResultResponse, SavedAnswer } from "@/schemas/game";
import { GameClientError, type GameClient } from "./gameClient";

export type Question = { id: string; text: string };

/** 質問画面に出す共通の情報。Question 番号と進捗は answers から導く。 */
type Asked = {
  question: Question;
  answers: SavedAnswer[];
  questionNumber: number;
  maxQuestions: number;
  /** 戻ってきたときに、前回の Answer を印として出すためのもの。 */
  selected?: AnswerLabel;
};

/** Result 上の Choice の進み具合。 */
export type ChoiceState =
  | { status: "none" }
  | { status: "sending"; dishId: string }
  | { status: "chosen"; dishId: string }
  | { status: "failed"; dishId: string };

export type GameState =
  | { status: "idle" }
  | ({ status: "asking" } & Asked)
  | ({ status: "loading" } & Asked)
  | { status: "thinking"; maxQuestions: number; result: ResultResponse }
  | { status: "result"; maxQuestions: number; result: ResultResponse; choice: ChoiceState }
  | {
      status: "error";
      maxQuestions: number;
      /** true: 同じ Answer を再送できる。false: 最初からやり直すしかない。 */
      retryable: boolean;
      /** 失敗した送信の Answer。retry で同じものを再送する。 */
      answers: SavedAnswer[];
      /** 失敗時に表示していた Question（無ければ最初の送信の失敗）。 */
      question?: Question;
    };

export type GameController = {
  getState(): GameState;
  subscribe(listener: (state: GameState) => void): () => void;
  start(): Promise<void>;
  answer(label: AnswerLabel): Promise<void>;
  /** gameId がある Result でだけ働く。送信中と決定後は無視する。 */
  choose(dishId: string): Promise<void>;
  retry(): Promise<void>;
  /** 1つ前の Question に、リクエストなしで戻る。Question 1 では何もしない。 */
  back(): void;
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
  // これまでに見せた Question。asked[i] が Question i+1。戻ったとき同じ Question を出す
  let asked: Question[] = [];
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
        asked = [...asked.slice(0, answers.length), response.question];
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
      set({ status: "result", maxQuestions, result: response, choice: { status: "none" } });
    } catch (e) {
      if (gen !== generation) return;
      // code があれば 400 系（クライアントのバグ）。code が無い（ネットワーク、5xx）なら再送できる。
      const retryable = !(e instanceof GameClientError && e.code !== null);
      const question = "question" in state ? state.question : undefined;
      set({ status: "error", maxQuestions, retryable, answers, question });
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
    async choose(dishId) {
      if (state.status !== "result" || !state.result.gameId) return;
      if (state.choice.status === "sending" || state.choice.status === "chosen") return;
      const gen = generation;
      const { gameId } = state.result;
      set({ ...state, choice: { status: "sending", dishId } });
      let choice: ChoiceState = { status: "chosen", dishId };
      try {
        await client.choose(gameId, dishId);
      } catch (error) {
        // 二重タップなどで記録済みなら、成功と同じに扱う
        if (!(error instanceof GameClientError && error.code === "choice_already_made")) {
          choice = { status: "failed", dishId };
        }
      }
      if (gen !== generation || state.status !== "result") return;
      set({ ...state, choice });
    },
    async retry() {
      if (state.status !== "error" || !state.retryable) return;
      const { answers, question, maxQuestions } = state;
      if (question) {
        set({ status: "loading", question, answers, questionNumber: answers.length, maxQuestions });
      }
      await step(answers);
    },
    back() {
      if (state.status !== "asking" || state.answers.length === 0) return;
      const answers = state.answers.slice(0, -1);
      set({
        status: "asking",
        question: asked[answers.length],
        answers,
        questionNumber: answers.length + 1,
        maxQuestions: state.maxQuestions,
        selected: state.answers.at(-1)?.answer,
      });
    },
    restart() {
      generation += 1;
      asked = [];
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
