import styles from "./Background.module.css";

export default function Background() {
  return (
    <img
      className={styles.background}
      src="/titlepage/background.svg"
      width={402}
      height={874}
      alt=""
      aria-hidden="true"
      draggable={false}
    />
  );
}
