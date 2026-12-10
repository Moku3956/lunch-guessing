import { Zen_Maru_Gothic } from "next/font/google";
import Link from "next/link";
import Background from "@/components/Background";
import Character from "@/components/Character";
import styles from "./TitlePage.module.css";

const zenMaruGothic = Zen_Maru_Gothic({
  weight: ["700", "900"],
  subsets: ["latin"],
  display: "swap",
});

export default function TitlePage() {
  return (
    <main className={styles.viewport}>
      <div className={`${styles.frame} ${zenMaruGothic.className}`}>
        <Background />
        <div className={styles.content}>
          <h1 className={styles.title}>
            <span className={styles.dinner}>晩御飯</span>
            <span className={styles.name}>アキネーター（仮）</span>
          </h1>
          <Character />
          <Link className={styles.startButton} href="/question">
            はじめる
          </Link>
        </div>
      </div>
    </main>
  );
}
