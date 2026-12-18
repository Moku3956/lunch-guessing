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
  return (
    <main className={styles.viewport}>
      <div className={`${styles.frame} ${zenMaruGothic.className}`}>
        <Background variant="question" />
        <div className={styles.content}>
          <ol className={styles.dishes} aria-label="おすすめ3品" role="list">
            {dishes.map(({ id, name, match }, index) => {
              const { medal, color } = MEDALS[index];
              return (
              <li key={id} className={`${styles.card} ${chosenId === id ? styles.chosen : ""}`}>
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
                  <a className={styles.link} href={mapUrl(name)} target="_blank" rel="noopener noreferrer">
                    近くのお店
                  </a>
                  <a className={styles.link} href={recipeUrl(name)} target="_blank" rel="noopener noreferrer">
                    レシピ
                  </a>
                  {canChoose && (
                    <button
                      className={styles.choose}
                      type="button"
                      disabled={locked}
                      onClick={() => onChoose(id)}
                    >
                      {chosenId === id ? "これに決定！" : "これにする"}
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
          <button className={styles.retry} type="button" onClick={onRestart}>
            もう一回
          </button>
        </div>
      </div>
    </main>
  );
}
