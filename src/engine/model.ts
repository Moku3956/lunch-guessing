import type { Model } from "../schemas/model.ts";
import type { Dish } from "../types/game.ts";

/**
 * シードの Dish にモデルのフィット値を重ねる。
 * モデルに無いフィットはシードの値を使う。Dish 一覧・名前はシードのまま。
 */
export function mergeModel(seed: Dish[], model: Model): Dish[] {
  return seed.map((dish) => {
    const learned = model.fits[dish.id];
    if (!learned) return dish;
    const traits = { ...dish.traits };
    for (const questionId of Object.keys(traits)) {
      const entry = learned[questionId];
      if (entry) traits[questionId] = entry.fit;
    }
    return { ...dish, traits };
  });
}
