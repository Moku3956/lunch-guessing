import type { GameStore } from "../infrastructure/game-store.ts";

export interface ChoiceExport {
  /** Training 形式の JSONL（1 行 1 Choice、末尾改行つき）。新しい Choice がなければ空文字。 */
  content: string;
  /** エクスポートした最大の Choice id。何もなければ入力の afterChoiceId。 */
  lastChoiceId: number;
}

/** afterChoiceId より後の Choice を、古い順に Training 形式の JSONL にする。 */
export async function exportChoices(store: GameStore, afterChoiceId: number): Promise<ChoiceExport> {
  const choices = await store.listChoicesAfter(afterChoiceId);
  if (choices.length === 0) return { content: "", lastChoiceId: afterChoiceId };
  const content = choices
    .map((c) => JSON.stringify({ answers: c.answers.map((a) => ({ questionId: a.questionId, answer: a.answer })), dishId: c.dishId }))
    .join("\n");
  return { content: content + "\n", lastChoiceId: choices[choices.length - 1].id };
}
