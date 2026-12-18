import { describe, expect, it } from "vitest";
import type { StepResponse } from "@/schemas/game";
import { GameClientError, type GameClient } from "./gameClient";
import { createGameController, type GameState } from "./gameController";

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

  describe("送信の失敗", () => {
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
