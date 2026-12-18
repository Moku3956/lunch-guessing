import { describe, expect, it } from "vitest";
import type { StepResponse } from "@/schemas/game";
import type { GameClient } from "./gameClient";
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
