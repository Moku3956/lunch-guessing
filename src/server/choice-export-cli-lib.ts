import { relative, isAbsolute } from "node:path";

/** 学習済みファイルの名前と衝突しないよう、Choice id の範囲で名前を付ける。 */
export function choiceFileName(afterChoiceId: number, lastChoiceId: number): string {
  return `choices-${afterChoiceId + 1}-${lastChoiceId}.jsonl`;
}

/** target が dir 自身またはその配下なら true（どちらも絶対パス）。 */
export function isInside(dir: string, target: string): boolean {
  const rel = relative(dir, target);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}
