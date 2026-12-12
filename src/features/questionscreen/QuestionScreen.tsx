"use client";

import { Zen_Maru_Gothic } from "next/font/google";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Background from "@/components/Background";
import Character from "@/components/Character";
import styles from "./QuestionScreen.module.css";

const zenMaruGothic = Zen_Maru_Gothic({
  weight: "700",
  subsets: ["latin"],
  display: "swap",
});

const answers = ["はい", "どちらでも", "いいえ"] as const;
const questionText = "質問文";
const lastQuestion = 8;

type QuestionStep = {
  text: string;
  answer?: (typeof answers)[number];
};

export default function QuestionScreen() {
  const router = useRouter();
  const [steps, setSteps] = useState<QuestionStep[]>([{ text: questionText }]);
  const questionNumber = steps.length;
  const currentStep = steps[questionNumber - 1];

  function answerQuestion(answer: (typeof answers)[number]) {
    setSteps((previous) => {
      const answered = [
        ...previous.slice(0, -1),
        { ...previous[previous.length - 1], answer },
      ];
      return previous.length === lastQuestion
        ? answered
        : [...answered, { text: questionText }];
    });

    if (questionNumber === lastQuestion) {
      router.push("/result");
    }
  }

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
            <p>{currentStep.text}</p>
          </div>
          <div className={styles.characterCircle}>
            <div className={styles.characterPosition}>
              <Character variant="question" />
            </div>
          </div>
          <div className={styles.answers}>
            {answers.map((answer) => (
              <button
                className={styles.answer}
                key={answer}
                type="button"
                data-selected={currentStep.answer === answer}
                aria-label={
                  currentStep.answer === answer ? `${answer}（前回の回答）` : undefined
                }
                onClick={() => answerQuestion(answer)}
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
              onClick={() => setSteps((previous) => previous.slice(0, -1))}
            >
              ← 1つ戻る
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
