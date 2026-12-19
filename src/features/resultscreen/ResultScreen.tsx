import { useEffect, useRef, useState } from "react";
import { Noto_Emoji, Zen_Maru_Gothic } from "next/font/google";
import Background from "@/components/Background";
import Character from "@/components/Character";
import { SILLY_ANSWER_LINES, type ChoiceState, type SillyAnswer } from "@/features/game/gameController";
import type { ResultResponse } from "@/schemas/game";
import styles from "./ResultScreen.module.css";

const zenMaruGothic = Zen_Maru_Gothic({
  weight: "700",
  subsets: ["latin"],
  display: "swap",
});

const notoEmoji = Noto_Emoji({
  weight: "400",
  subsets: ["emoji"],
  display: "swap",
});

const MEDALS = [
  { medal: "🥇", color: "#b88b22" },
  { medal: "🥈", color: "#84919b" },
  { medal: "🥉", color: "#b47747" },
];

type Props = {
  dishes: ResultResponse["dishes"];
  /** Game が保存されていて Choice を送れるか。false なら Choice ボタンを出さない。 */
  canChoose: boolean;
  /** 決めきれずランダムに選んだ Result。Match % は意味がないので出さない。 */
  isRandomPick: boolean;
  /** すべて「はい」またはすべて「どちらでも」で終わったときのツッコミ種別。 */
  sillyAnswer?: SillyAnswer;
  choice: ChoiceState;
  onChoose: (dishId: string) => void;
  onRestart: () => void;
};

/** 状態ごとの Guesser の一言（2 行）。ランダムに選んだ Result は、Choice 前だけ randomPick を使う。 */
const GUESSER_LINES: Record<ChoiceState["status"] | "randomPick", [string, string]> = {
  randomPick: ["うーん、決めきれなかった…", "この中からどう？"],
  none: ["こんなのは", "どうかな？"],
  sending: ["決めてるところ", "だよ…"],
  chosen: ["いいね！", "おいしそう！"],
  failed: ["記録できなかった…", "もう一回押してね"],
};

const mapUrl = (name: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}`;
const recipeUrl = (name: string) => `https://cookpad.com/jp/search/${encodeURIComponent(name)}`;

export default function ResultScreen({
  dishes,
  canChoose,
  isRandomPick,
  sillyAnswer,
  choice,
  onChoose,
  onRestart,
}: Props) {
  const locked = choice.status === "sending" || choice.status === "chosen";
  const chosenId = choice.status === "chosen" ? choice.dishId : null;
  const [guesserFirstLine, guesserSecondLine]: [string, string] =
    choice.status === "none" && sillyAnswer
      ? [SILLY_ANSWER_LINES[sillyAnswer], "この中からどう？"]
      : isRandomPick && choice.status === "none"
        ? GUESSER_LINES.randomPick
        : GUESSER_LINES[choice.status];
function DishLinks({ name }: { name: string }) {
  return (
    <>
      <a className={styles.link} href={mapUrl(name)} target="_blank" rel="noopener noreferrer">
        近くのお店
      </a>
      <a className={styles.link} href={recipeUrl(name)} target="_blank" rel="noopener noreferrer">
        レシピ
      </a>
    </>
  );
}

function Decision({ name, match }: { name: string; match: number | null }) {
  const [message, setMessage] = useState("");

  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, []);

  async function share() {
    const text = `今日のごはんは「${name}」に決定！`;
    const url = new URL("/", window.location.href).href;
    setMessage("");
    try {
      if (navigator.share) {
        await navigator.share({ text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setMessage("料理名とリンクをコピーしました");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setMessage("共有できませんでした。もう一度お試しください");
    }
  }

  return (
    <>
      <section className={styles.decisionCard}>
        <span className={styles.label}>今日のごはんはこれに決定！</span>
        <Character variant="question" />
        <h1 className={styles.decisionName} ref={heading} tabIndex={-1}>
          {name}
        </h1>
        {match !== null && <span className={styles.score}>一致度 {match}%</span>}
        <div className={styles.actions}>
          <DishLinks name={name} />
        </div>
      </section>
      <button className={styles.actionButton} type="button" onClick={share}>
        <svg width="1.2em" height="1.2em" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 15V3m-5 5 5-5 5 5M5 12H3v9h18v-9h-2" />
        </svg>
        共有
      </button>
      <span className={styles.feedback} role="status">{message}</span>
    </>
  );
}

export default function ResultScreen(props: Props) {
  const { dishes, choice, isRandomPick, onRestart } = props;
  const selected = choice.status === "chosen" ? dishes.find(({ id }) => id === choice.dishId) : null;

  return (
    <main className={styles.viewport}>
      <div className={`${styles.frame} ${zenMaruGothic.className}`}>
        <Background variant="question" />
        <div className={`${styles.content} ${selected ? styles.decision : ""}`}>
          {selected ? (
            <Decision name={selected.name} match={isRandomPick ? null : selected.match} />
          ) : (
            <Recommendations {...props} />
          )}
          <button className={styles.actionButton} type="button" onClick={onRestart}>
            もう一回
          </button>
        </div>
      </div>
    </main>
  );
}

function Recommendations({ dishes, canChoose, isRandomPick, choice, onChoose }: Props) {
  const locked = choice.status === "sending" || choice.status === "chosen";
  const [guesserFirstLine, guesserSecondLine] =
    isRandomPick && choice.status === "none" ? GUESSER_LINES.randomPick : GUESSER_LINES[choice.status];
  return (
    <>
      <ol className={styles.dishes} aria-label="おすすめ3品" role="list">
        {dishes.map(({ id, name, match }, index) => {
          const { medal, color } = MEDALS[index];
          return (
            <li key={id} className={styles.card}>
              <div className={styles.top}>
                <div className={styles.dishDetails}>
                  <span
                    className={`${styles.medal} ${notoEmoji.className}`}
                    style={{ color }}
                    role="img"
                    aria-label={`${index + 1}位`}
                  >
                    {medal}
                  </span>
                  <span className={styles.dishName}>{name}</span>
                </div>
                {!isRandomPick && <span className={styles.match}>{match}%</span>}
              </div>
              <div className={styles.actions}>
                <DishLinks name={name} />
                {canChoose && (
                  <button
                    className={styles.choose}
                    type="button"
                    disabled={locked}
                    onClick={() => onChoose(id)}
                  >
                    これにする
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <div className={styles.comment}>
        <p className={styles.bubble} role="status">
          <span>{guesserFirstLine}</span>
          <span>{guesserSecondLine}</span>
        </p>
        <div className={styles.characterSlot}>
          <div className={styles.characterPosition}>
            <Character variant="question" />
          </div>
        </div>
      </div>
    </>
  );
}
