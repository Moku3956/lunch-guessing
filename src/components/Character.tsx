import styles from "./Character.module.css";

const layers = [
  { name: "floating-sparkles", className: styles.floatingSparkles },
  { name: "steam", className: styles.steam },
  { name: "rice", className: styles.rice },
  { name: "wizard-hat", className: styles.wizardHat },
  { name: "rice-bowl", className: styles.riceBowl },
];

export default function Character({
  variant = "title",
}: {
  variant?: "title" | "question";
}) {
  return (
    <div
      className={
        variant === "question"
          ? `${styles.character} ${styles.question}`
          : styles.character
      }
      role="img"
      aria-label="ごはんの魔法使い"
    >
      {layers.map((layer) => (
        <img
          className={`${styles.layer} ${layer.className}`}
          key={layer.name}
          src={`/${variant === "question" ? "questionscreen" : "titlepage"}/${layer.name}.svg`}
          alt=""
          draggable={false}
        />
      ))}
    </div>
  );
}
