import styles from "./Character.module.css";

const layers = [
  { name: "floating-sparkles", className: styles.floatingSparkles },
  { name: "steam", className: styles.steam },
  { name: "bowl-arms", className: styles.bowlArms },
  { name: "rice", className: styles.rice },
  { name: "wizard-hat", className: styles.wizardHat },
  { name: "rice-bowl", className: styles.riceBowl },
  { name: "magic-wand", className: styles.magicWand },
  { name: "wand-holding-hand", className: styles.wandHoldingHand },
];

export default function Character({
  variant = "title",
}: {
  variant?: "title" | "question";
}) {
  const visibleLayers = layers.filter(
    (layer) =>
      variant === "title" ||
      !["bowl-arms", "magic-wand", "wand-holding-hand"].includes(layer.name),
  );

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
      {visibleLayers.map((layer) => (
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
