import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DISHES } from "../../data/dishes.ts";
import { mergeModel } from "../../engine/model.ts";
import { modelSchema, type Model } from "../../schemas/model.ts";
import type { Dish } from "../../types/game.ts";

/** コミット済みモデルファイルの場所（シードの隣）。 */
export const MODEL_PATH = join(process.cwd(), "src", "data", "model.json");

/** モデルファイルを読んで検証する。ファイルが無ければ null。 */
export function readModel(path: string = MODEL_PATH): Model | null {
  if (!existsSync(path)) return null;
  return modelSchema.parse(JSON.parse(readFileSync(path, "utf8")));
}

/** モデルファイルを書く（整形した JSON、末尾改行つき）。 */
export function writeModel(path: string, model: Model): void {
  writeFileSync(path, JSON.stringify(model, null, 2) + "\n");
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
