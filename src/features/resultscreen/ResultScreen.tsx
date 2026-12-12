import { Noto_Emoji, Zen_Maru_Gothic } from "next/font/google";
import Link from "next/link";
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

const dishes = [
  { name: "テスト料理1", medal: "🥇", color: "#b88b22" },
  { name: "テスト料理2", medal: "🥈", color: "#84919b" },
  { name: "テスト料理3", medal: "🥉", color: "#b47747" },
];

export default function ResultScreen() {
  return (
    <main className={styles.viewport}>
      <div className={`${styles.frame} ${zenMaruGothic.className}`}>
        <Background variant="question" />
        <div className={styles.content}>
          <ol className={styles.dishes} aria-label="おすすめ3品" role="list">
            {dishes.map(({ name, medal, color }, index) => (
              <li key={name} className={styles.card}>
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
                <div className={styles.imagePlaceholder} aria-hidden="true" />
              </li>
            ))}
          </ol>
          <div className={styles.comment}>
            <p className={styles.bubble}>
              <span>今夜はこれで</span>
              <span>決まりかな？</span>
            </p>
            <div className={styles.characterSlot}>
              <div className={styles.characterPosition}>
                <Character variant="question" />
              </div>
            </div>
          </div>
          <Link className={styles.retry} href="/question">
            もう一回
          </Link>
        </div>
      </div>
    </main>
  );
}
