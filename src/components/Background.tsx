import styles from "./Background.module.css";

export default function Background({
  variant = "title",
}: {
  variant?: "title" | "question";
}) {
  return (
    <img
      className={styles.background}
      src={
        variant === "question"
          ? "/questionscreen/background.svg"
          : "/titlepage/background.svg"
      }
      width={402}
      height={874}
      alt=""
      aria-hidden="true"
      draggable={false}
    />
  );
}
