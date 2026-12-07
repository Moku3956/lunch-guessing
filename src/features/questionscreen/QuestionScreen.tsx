"use client";

import { Zen_Maru_Gothic } from "next/font/google";
import Link from "next/link";
import { useState } from "react";
import Background from "@/components/Background";
import Character from "@/components/Character";
import styles from "./QuestionScreen.module.css";

const zenMaruGothic = Zen_Maru_Gothic({
  weight: "700",
  subsets: ["latin"],
  display: "swap",
});

export default function QuestionScreen() {
  const [questionNumber, setQuestionNumber] = useState(1);

  return (
    <main className={styles.viewport}>
      <div className={`${styles.frame} ${zenMaruGothic.className}`}>
        <Background variant="question" />
        <div className={styles.content}>
          <h1 className={styles.questionNumber} aria-live="polite">
            質問
            {questionNumber.toLocaleString("ja-JP-u-nu-fullwide", {
              useGrouping: false,
            })}
          </h1>
          <div className={styles.question}>
            <p>質問文</p>
          </div>
          <div className={styles.characterCircle}>
            <div className={styles.characterPosition}>
              <Character variant="question" />
            </div>
          </div>
          <div className={styles.answers}>
            {["はい", "どちらでも", "いいえ"].map((answer) => (
              <button
                className={styles.answer}
                key={answer}
                type="button"
                onClick={() => setQuestionNumber((number) => number + 1)}
              >
                {answer}
              </button>
            ))}
          </div>
          {questionNumber === 1 ? (
            <Link className={styles.back} href="/">
              ← タイトルに戻る
            </Link>
          ) : (
            <button
              className={styles.back}
              type="button"
              onClick={() => setQuestionNumber((number) => number - 1)}
            >
              ← 1つ戻る
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
