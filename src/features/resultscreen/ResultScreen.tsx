import { Noto_Emoji, Zen_Maru_Gothic } from "next/font/google";
import Background from "@/components/Background";
import Character from "@/components/Character";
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
  dishes: { id: string; name: string; match: number }[];
  onRestart: () => void;
};

export default function ResultScreen({ dishes, onRestart }: Props) {
  return (
    <main className={styles.viewport}>
      <div className={`${styles.frame} ${zenMaruGothic.className}`}>
        <Background variant="question" />
        <div className={styles.content}>
          <ol className={styles.dishes} aria-label="おすすめ3品" role="list">
            {dishes.map(({ id, name, match }, index) => {
              const { medal, color } = MEDALS[index];
              return (
              <li key={id} className={styles.card}>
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
                <span className={styles.match}>{match}%</span>
              </li>
              );
            })}
          </ol>
          <div className={styles.comment}>
            <p className={styles.bubble}>
              <span>こんなのは</span>
              <span>どうかな？</span>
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
