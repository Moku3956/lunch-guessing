import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DISHES } from "../data/dishes.ts";
import { modelSchema, type Model } from "../schemas/model.ts";
import type { Dish } from "../types/game.ts";

/** コミット済みモデルファイルの場所（シードの隣）。 */
export const MODEL_PATH = join(process.cwd(), "src", "data", "model.json");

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

/** モデルファイルを読んで検証する。ファイルが無ければ null。 */
export function readModel(path: string = MODEL_PATH): Model | null {
  if (!existsSync(path)) return null;
  return modelSchema.parse(JSON.parse(readFileSync(path, "utf8")));
}

/** ゲーム API が使う Dish 一覧。モデルファイルが無ければシードをそのまま返す。 */
export function loadDishes(path: string = MODEL_PATH): Dish[] {
  const model = readModel(path);
  return model ? mergeModel(DISHES, model) : DISHES;
}

/** 壊れたモデルファイルでゲームを止めない。エラーを記録してシードで続行する。 */
export function loadDishesOrSeed(path: string = MODEL_PATH): Dish[] {
  try {
    return loadDishes(path);
  } catch (error) {
    console.error(`invalid model file, falling back to the seed: ${path}`, error);
    return DISHES;
  }
}

let cached: Dish[] | undefined;

/** プロセス内で 1 度だけ読み込む版（playStep 用）。 */
export function getDishes(): Dish[] {
  cached ??= loadDishesOrSeed();
  return cached;
}
