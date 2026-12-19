import { Zen_Maru_Gothic } from "next/font/google";
import Link from "next/link";
import Background from "@/components/Background";
import Character from "@/components/Character";
import { ANSWER_LABELS, type AnswerLabel } from "@/schemas/game";
import styles from "./QuestionScreen.module.css";

const zenMaruGothic = Zen_Maru_Gothic({
  weight: "700",
  subsets: ["latin"],
  display: "swap",
});

/** 契約の並び順（はい → いいえ）に対応する表示ラベル。 */
export const ANSWER_TEXT: Record<AnswerLabel, string> = {
  yes: "はい",
  probably: "たぶんそう",
  neither: "どちらでも",
  probably_not: "たぶん違う",
  no: "いいえ",
};

/** 状態ごとの Guesser のセリフ。 */
const GUESSER_LINES = {
  loading: "ふむふむ…",
  thinking: "むむむ…見えてきたぞ",
  error: "あれれ、うまく聞こえなかった…",
} as const;

type Props = {
  mode: "asking" | "loading" | "thinking" | "error";
  progress: number;
  questionNumber?: number;
  text?: string;
  remark?: string;
  selected?: AnswerLabel;
  onAnswer?: (label: AnswerLabel) => void;
  onRetry?: () => void;
  onRestart?: () => void;
  onBack?: () => void;
};

export default function QuestionScreen({
  mode,
  progress,
  questionNumber,
  text,
  remark,
  selected,
  onAnswer,
  onRetry,
  onRestart,
  onBack,
}: Props) {
  const showAnswers = mode === "asking" || (mode === "loading" && text !== undefined);
  const bubbleText =
    mode === "thinking" || mode === "error"
      ? GUESSER_LINES[mode]
      : (text ?? GUESSER_LINES.loading);

  return (
    <main className={styles.viewport}>
      <div className={`${styles.frame} ${zenMaruGothic.className}`}>
        <Background variant="question" />
        <div className={styles.content}>
          <h1 className={styles.questionNumber} aria-live="polite">
            {questionNumber === undefined
              ? " "
              : `質問${questionNumber.toLocaleString("ja-JP-u-nu-fullwide", { useGrouping: false })}`}
          </h1>
          <div
            className={styles.progress}
            role="progressbar"
            aria-label="進み具合"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
          >
            <div className={styles.progressFill} style={{ width: `${progress * 100}%` }} />
          </div>
          <div className={styles.question} aria-busy={mode === "loading"}>
            <p>{bubbleText}</p>
          </div>
          <div className={styles.characterCircle}>
            <div className={styles.characterPosition}>
              <Character variant="question" />
            </div>
          </div>
          {showAnswers && remark && (
            <p className={styles.remark} aria-live="polite">
              {remark}
            </p>
          )}
          {showAnswers && (
            <div className={styles.answers}>
              {ANSWER_LABELS.map((label) => (
                <button
                  className={styles.answer}
                  key={label}
                  type="button"
                  disabled={mode !== "asking"}
                  data-selected={selected === label}
                  aria-label={selected === label ? `${ANSWER_TEXT[label]}（前回の回答）` : undefined}
                  onClick={() => onAnswer?.(label)}
                >
                  {ANSWER_TEXT[label]}
                </button>
              ))}
            </div>
          )}
          {mode === "error" && (
            <div className={styles.errorActions}>
              {onRetry && (
                <button className={styles.retry} type="button" onClick={onRetry}>
                  もう一回送る
                </button>
              )}
              <button className={styles.restart} type="button" onClick={onRestart}>
                最初から
              </button>
            </div>
          )}
          {showAnswers && questionNumber === 1 && (
            <Link className={styles.back} href="/">
              ← タイトルに戻る
            </Link>
          )}
          {showAnswers && questionNumber !== undefined && questionNumber > 1 && (
            <button className={styles.back} type="button" disabled={mode !== "asking"} onClick={onBack}>
              ← 1つ戻る
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
