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
});
