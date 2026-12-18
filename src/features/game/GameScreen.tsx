"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import QuestionScreen from "@/features/questionscreen/QuestionScreen";
import ResultScreen from "@/features/resultscreen/ResultScreen";
import { getGameClient } from "./getGameClient";
import { createGameController, progressOf } from "./gameController";

/** 1 つの Game を保持し、controller の状態を画面に描画する。リロードで新しい Game になる。 */
export default function GameScreen({ scenario }: { scenario?: string }) {
  const [game] = useState(() => createGameController(getGameClient(scenario)));
  const state = useSyncExternalStore(game.subscribe, game.getState, game.getState);

  useEffect(() => {
    // 開発時の StrictMode 二重実行でも、idle のときだけ開始する
    if (game.getState().status === "idle") void game.start();
  }, [game]);

  switch (state.status) {
    case "idle":
      return <QuestionScreen mode="loading" progress={0} />;
    case "asking":
    case "loading": {
      const previous = state.answers[state.questionNumber - 1];
      return (
        <QuestionScreen
          mode={state.status}
          questionNumber={state.questionNumber}
          text={state.question.text}
          progress={progressOf(state)}
          selected={state.status === "asking" ? previous?.answer : state.answers.at(-1)?.answer}
          onAnswer={(label) => void game.answer(label)}
        />
      );
    }
    case "thinking":
      return <QuestionScreen mode="thinking" progress={progressOf(state)} />;
    case "result":
      return <ResultScreen
          dishes={state.result.dishes}
          canChoose={state.result.gameId !== null}
          choice={state.choice}
          onChoose={(dishId) => void game.choose(dishId)}
          onRestart={() => void game.restart()}
        />;
    case "error":
      return (
        <QuestionScreen mode="error" progress={progressOf(state)} onRestart={() => void game.restart()} />
      );
  }
}
