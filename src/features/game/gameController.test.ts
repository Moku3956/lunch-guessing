import { describe, expect, it } from "vitest";
import type { StepResponse } from "@/schemas/game";
import { GameClientError, type GameClient } from "./gameClient";
import {
  createGameController,
  progressOf,
  remarkOf,
  SILLY_ANSWER_LINES,
  sillyAnswerOf,
  type GameState,
} from "./gameController";

const RESULT: StepResponse = {
  type: "result",
  gameId: "11111111-1111-4111-8111-111111111111",
  isRandomPick: false,
  dishes: [
    { id: "a", name: "A", match: 90 },
    { id: "b", name: "B", match: 60 },
    { id: "c", name: "C", match: 30 },
  ],
};

/** 3 問目の回答で Result を返す stub。受け取った answers を記録する。 */
function stubClient() {
  const calls: number[] = [];
  const client: GameClient = {
    async step(answers) {
      calls.push(answers.length);
      if (answers.length >= 3) return RESULT;
      return {
        type: "question",
        question: { id: `q${answers.length}`, text: `質問${answers.length}` },
        maxQuestions: 8,
      };
    },
    async choose() {},
  };
  return { client, calls };
}

/** 指定した呼び出し（0 始まり）だけ失敗する client。送られた answers を記録する。 */
function failingClient(failAt: number, error: GameClientError) {
  const sent: string[][] = [];
  const client: GameClient = {
    async step(answers) {
      sent.push(answers.map((a) => a.answer));
      if (sent.length - 1 === failAt) throw error;
      return {
        type: "question",
        question: { id: `q${answers.length}`, text: `質問${answers.length}` },
        maxQuestions: 8,
      };
    },
    async choose() {},
  };
  return { client, sent };
}

describe("Game controller", () => {
  it("開始すると最初の Question を asking で表示する", async () => {
    const { client } = stubClient();
    const game = createGameController(client, { thinkingMs: 0 });
    await game.start();
    const s = game.getState();
    expect(s).toMatchObject({ status: "asking", questionNumber: 1, maxQuestions: 8 });
  });

  it("回答を重ねて Result まで進み、毎回すべての Answer を送る", async () => {
    const { client, calls } = stubClient();
    const game = createGameController(client, { thinkingMs: 0 });
    await game.start();
    await game.answer("yes");
    expect(game.getState()).toMatchObject({ status: "asking", questionNumber: 2 });
    await game.answer("no");
    await game.answer("neither");
    expect(game.getState()).toMatchObject({ status: "result", result: { gameId: RESULT.type === "result" ? RESULT.gameId : null } });
    expect(calls).toEqual([0, 1, 2, 3]);
  });

  it("回答の送信中は loading になる", async () => {
    const { client } = stubClient();
    const game = createGameController(client, { thinkingMs: 0 });
    await game.start();
    const pending = game.answer("yes");
    expect(game.getState().status).toBe("loading");
    await pending;
  });

  it("Result の前に thinking を挟む", async () => {
    const { client } = stubClient();
    const game = createGameController(client, { thinkingMs: 0 });
    const seen: string[] = [];
    game.subscribe((s: GameState) => seen.push(s.status));
    await game.start();
    await game.answer("yes");
    await game.answer("yes");
    await game.answer("yes");
    expect(seen.slice(-2)).toEqual(["thinking", "result"]);
  });

  it("restart で新しい Game が最初の Question から始まる", async () => {
    const { client, calls } = stubClient();
    const game = createGameController(client, { thinkingMs: 0 });
    await game.start();
    await game.answer("yes");
    await game.restart();
    expect(game.getState()).toMatchObject({ status: "asking", questionNumber: 1 });
    expect(calls.at(-1)).toBe(0);
  });

  it("8 問より前の Result でも進捗バーは満杯になる", async () => {
    const { client } = stubClient();
    const game = createGameController(client, { thinkingMs: 0 });
    await game.start();
    await game.answer("yes");
    await game.answer("no");
    await game.answer("neither");
    const s = game.getState();
    expect(s).toMatchObject({ status: "result", maxQuestions: 8 });
    expect(progressOf(s)).toBe(1);
  });

  it("isRandomPick を Result の状態に載せる", async () => {
    const client: GameClient = {
      async step() {
        return { ...RESULT, isRandomPick: true } as StepResponse;
      },
      async choose() {},
    };
    const game = createGameController(client, { thinkingMs: 0 });
    await game.start();
    expect(game.getState()).toMatchObject({ status: "result", result: { isRandomPick: true } });
  });

  describe("送信の失敗", () => {
    it("ネットワークエラーは retryable なエラーになり、retry で同じ Answer を再送する", async () => {
      const { client, sent } = failingClient(1, new GameClientError(null, "network"));
      const game = createGameController(client, { thinkingMs: 0 });
      await game.start();
      await game.answer("yes");
      expect(game.getState()).toMatchObject({ status: "error", retryable: true });
      await game.retry();
      expect(sent).toEqual([[], ["yes"], ["yes"]]);
      expect(game.getState()).toMatchObject({ status: "asking", questionNumber: 2 });
    });

    it("400 系のエラー code は fatal になり、retry しても何も送らない", async () => {
      const { client, sent } = failingClient(1, new GameClientError("invalid_request", "bad"));
      const game = createGameController(client, { thinkingMs: 0 });
      await game.start();
      await game.answer("yes");
      expect(game.getState()).toMatchObject({ status: "error", retryable: false });
      await game.retry();
      expect(sent).toHaveLength(2);
      expect(game.getState()).toMatchObject({ status: "error", retryable: false });
    });

    it("loading 中の answer は無視される", async () => {
      const { client, sent } = failingClient(99, new GameClientError(null, "x"));
      const game = createGameController(client, { thinkingMs: 0 });
      await game.start();
      const first = game.answer("yes");
      expect(game.getState().status).toBe("loading");
      await game.answer("no");
      await first;
      expect(sent).toEqual([[], ["yes"]]);
    });
  });

  describe("送信の失敗（追加）", () => {
    it("最初の送信が失敗したとき、retry を二重に呼んでも送るのは 1 回だけ", async () => {
      const sent: number[] = [];
      let fail = true;
      const client: GameClient = {
        async step(answers) {
          sent.push(answers.length);
          if (fail) {
            fail = false;
            throw new GameClientError(null, "network");
          }
          return { type: "question", question: { id: "q0", text: "質問" }, maxQuestions: 8 };
        },
        async choose() {},
      };
      const game = createGameController(client, { thinkingMs: 0 });
      await game.start();
      expect(game.getState()).toMatchObject({ status: "error", retryable: true });
      const first = game.retry();
      const second = game.retry();
      await Promise.all([first, second]);
      expect(sent).toEqual([0, 0]);
      expect(game.getState()).toMatchObject({ status: "asking", questionNumber: 1 });
    });

    it("途中で失敗しても、失敗した送信の Question 番号と進捗を保つ", async () => {
      const { client } = failingClient(2, new GameClientError(null, "network"));
      const game = createGameController(client, { thinkingMs: 0 });
      await game.start();
      await game.answer("yes");
      await game.answer("no");
      const s = game.getState();
      expect(s).toMatchObject({ status: "error", retryable: true, questionNumber: 2 });
      expect(progressOf(s)).toBe(2 / 8);
    });

    it("GameClientError 以外の例外は fatal として扱う", async () => {
      const client: GameClient = {
        async step(answers) {
          if (answers.length === 1) throw new TypeError("parse bug");
          return { type: "question", question: { id: "q0", text: "質問" }, maxQuestions: 8 };
        },
        async choose() {},
      };
      const game = createGameController(client, { thinkingMs: 0 });
      await game.start();
      await game.answer("yes");
      expect(game.getState()).toMatchObject({ status: "error", retryable: false });
    });
  });

  describe("restart", () => {
    it("購読者に idle への変化がすぐ届く", async () => {
      const { client } = failingClient(1, new GameClientError("invalid_request", "bad"));
      const game = createGameController(client, { thinkingMs: 0 });
      await game.start();
      await game.answer("yes");
      expect(game.getState().status).toBe("error");
      const seen: string[] = [];
      game.subscribe((s) => seen.push(s.status));
      const pending = game.restart();
      expect(seen).toEqual(["idle"]);
      await pending;
    });

    it("restart の前に出した送信の応答が、restart のあとに届いても無視する", async () => {
      const resolvers: ((r: StepResponse) => void)[] = [];
      const client: GameClient = {
        step: (answers) =>
          answers.length === 0 && resolvers.length === 0
            ? Promise.resolve({ type: "question", question: { id: "q0", text: "質問" }, maxQuestions: 8 })
            : new Promise((resolve) => resolvers.push(resolve)),
        async choose() {},
      };
      const game = createGameController(client, { thinkingMs: 0 });
      await game.start();
      const stale = game.answer("yes");
      const fresh = game.restart();
      resolvers[0]({ type: "question", question: { id: "stale", text: "古い" }, maxQuestions: 8 });
      await stale;
      expect(game.getState().status).toBe("idle");
      resolvers[1]({ type: "question", question: { id: "q0", text: "質問" }, maxQuestions: 8 });
      await fresh;
      expect(game.getState()).toMatchObject({ status: "asking", questionNumber: 1, question: { id: "q0" } });
    });
  });

  describe("back", () => {
    it("リクエストなしで直前の Question に戻り、前の Answer を選択済みにする", async () => {
      const { client, calls } = stubClient();
      const game = createGameController(client, { thinkingMs: 0 });
      await game.start();
      const first = game.getState();
      await game.answer("yes");
      game.back();
      const s = game.getState();
      expect(s).toMatchObject({ status: "asking", questionNumber: 1, answers: [], selected: "yes" });
      expect(s.status === "asking" && first.status === "asking" && s.question).toEqual(
        first.status === "asking" ? first.question : null,
      );
      expect(calls).toEqual([0, 1]);
    });

    it("Question 1 では何も起きない", async () => {
      const { client, calls } = stubClient();
      const game = createGameController(client, { thinkingMs: 0 });
      await game.start();
      const before = game.getState();
      game.back();
      expect(game.getState()).toBe(before);
      expect(calls).toEqual([0]);
    });

    it("戻って答え直すと、訂正した Answer 列を送る", async () => {
      const received: string[][] = [];
      const client: GameClient = {
        async step(answers) {
          received.push(answers.map((a) => a.answer));
          if (answers.length >= 3) return RESULT;
          return { type: "question", question: { id: `q${answers.length}`, text: "?" }, maxQuestions: 8 };
        },
        async choose() {},
      };
      const game = createGameController(client, { thinkingMs: 0 });
      await game.start();
      await game.answer("yes");
      await game.answer("no");
      game.back();
      expect(game.getState()).toMatchObject({ questionNumber: 2, selected: "no" });
      await game.answer("probably");
      expect(received.at(-1)).toEqual(["yes", "probably"]);
      expect(game.getState()).toMatchObject({ status: "asking", questionNumber: 3 });
    });
  });
});

/** Result まで進んだ controller。choose の挙動だけ差し替える。 */
async function atResult(choose: GameClient["choose"], result: StepResponse = RESULT) {
  const chooseCalls: [string, string][] = [];
  const client: GameClient = {
    async step(answers) {
      if (answers.length >= 1) return result;
      return { type: "question", question: { id: "q0", text: "質問" }, maxQuestions: 8 };
    },
    async choose(gameId, dishId) {
      chooseCalls.push([gameId, dishId]);
      return choose(gameId, dishId);
    },
  };
  const game = createGameController(client, { thinkingMs: 0 });
  await game.start();
  await game.answer("yes");
  return { game, chooseCalls };
}

function choiceOf(game: ReturnType<typeof createGameController>) {
  const s = game.getState();
  if (s.status !== "result") throw new Error(`result ではない: ${s.status}`);
  return s.choice;
}

describe("Game controller の Choice", () => {
  it("最初は Choice なしで、choose すると送信中を経て chosen になる", async () => {
    const { game, chooseCalls } = await atResult(async () => {});
    expect(choiceOf(game)).toEqual({ status: "none" });
    const pending = game.choose("b");
    expect(choiceOf(game)).toEqual({ status: "sending", dishId: "b" });
    await pending;
    expect(choiceOf(game)).toEqual({ status: "chosen", dishId: "b" });
    expect(chooseCalls).toEqual([[RESULT.type === "result" ? RESULT.gameId : "", "b"]]);
  });

  it("choice_already_made は成功として扱う", async () => {
    const { game } = await atResult(async () => {
      throw new GameClientError("choice_already_made", "dup");
    });
    await game.choose("a");
    expect(choiceOf(game)).toEqual({ status: "chosen", dishId: "a" });
  });

  it("ほかの失敗は failed になり、Result を残したままもう一度選べる", async () => {
    let fail = true;
    const { game } = await atResult(async () => {
      if (fail) throw new GameClientError(null, "network");
    });
    await game.choose("a");
    expect(choiceOf(game)).toEqual({ status: "failed", dishId: "a" });
    expect(game.getState()).toMatchObject({ status: "result", result: RESULT });
    fail = false;
    await game.choose("c");
    expect(choiceOf(game)).toEqual({ status: "chosen", dishId: "c" });
  });

  it("送信中や決定後の choose は無視する", async () => {
    const { game, chooseCalls } = await atResult(async () => {});
    const first = game.choose("a");
    await game.choose("b");
    await first;
    await game.choose("c");
    expect(chooseCalls).toHaveLength(1);
    expect(choiceOf(game)).toEqual({ status: "chosen", dishId: "a" });
  });

  it("gameId が null のときは choose できない", async () => {
    const { game, chooseCalls } = await atResult(async () => {}, { ...RESULT, gameId: null } as StepResponse);
    await game.choose("a");
    expect(chooseCalls).toHaveLength(0);
    expect(choiceOf(game)).toEqual({ status: "none" });
  });

  it("restart すると Choice は消える", async () => {
    const { game } = await atResult(async () => {});
    await game.choose("a");
    await game.restart();
    await game.answer("yes");
    expect(choiceOf(game)).toEqual({ status: "none" });
  });
});

describe("sillyAnswerOf", () => {
  const make = (labels: Array<"yes" | "probably" | "neither" | "probably_not" | "no">) =>
    labels.map((answer, i) => ({ questionId: `q${i + 1}`, answer }));

  it("4 問未満では null を返す", () => {
    expect(sillyAnswerOf(make([]))).toBeNull();
    expect(sillyAnswerOf(make(["yes", "yes", "yes"]))).toBeNull();
    expect(sillyAnswerOf(make(["neither", "neither", "neither"]))).toBeNull();
  });

  it("4 問以上すべて yes なら yes を返し、セリフが定義されている", () => {
    expect(sillyAnswerOf(make(["yes", "yes", "yes", "yes"]))).toBe("yes");
    expect(SILLY_ANSWER_LINES.yes).toBe("あなたYesマン？？");
  });

  it("4 問以上すべて neither なら neither を返し、セリフが定義されている", () => {
    expect(sillyAnswerOf(make(["neither", "neither", "neither", "neither"]))).toBe("neither");
    expect(SILLY_ANSWER_LINES.neither).toBe("あらあんた優柔不断やなー");
  });

  it("別の回答が混ざる場合や no 連続では null を返す", () => {
    expect(sillyAnswerOf(make(["yes", "yes", "yes", "no"]))).toBeNull();
    expect(sillyAnswerOf(make(["neither", "probably", "neither", "neither"]))).toBeNull();
    expect(sillyAnswerOf(make(["no", "no", "no", "no"]))).toBeNull();
  });
});

describe("remarkOf", () => {
  it("直前の回答が q_junk=yes または q_garlic=yes のときは『ニンニクいれますか？』を返す", () => {
    expect(remarkOf([{ questionId: "q_junk", answer: "yes" }])).toBe("ニンニクいれますか？");
    expect(remarkOf([{ questionId: "q_garlic", answer: "yes" }])).toBe("ニンニクいれますか？");
    expect(
      remarkOf([
        { questionId: "q_rice", answer: "yes" },
        { questionId: "q_vege", answer: "yes" },
        { questionId: "q_sweet", answer: "yes" },
        { questionId: "q_junk", answer: "yes" },
      ]),
    ).toBe("ニンニクいれますか？");
  });

  it("q_junk が yes 以外、または次の質問に進んだら『ニンニクいれますか？』は消える", () => {
    expect(remarkOf([{ questionId: "q_junk", answer: "probably" }])).toBeUndefined();
    expect(
      remarkOf([
        { questionId: "q_junk", answer: "yes" },
        { questionId: "q_rice", answer: "no" },
      ]),
    ).toBeUndefined();
  });
});
