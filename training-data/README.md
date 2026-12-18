# training-data

チームが集めた学習データ（JSONL）を置くディレクトリです。`pnpm train training-data` で、まだ学習していないファイルだけがモデルに反映されます。

## 形式

1 行に 1 ゲーム。最終的に選ばれた Dish（Choice）とそれまでの Answer を書きます。空行は無視されます。

```jsonl
{"answers":[{"questionId":"q_noodle","answer":"yes"},{"questionId":"q_soup","answer":"no"}],"dishId":"yakisoba"}
```

- `questionId` / `dishId` は `src/data/dishes.ts` の id、`answer` は API と同じラベル（`yes` / `probably` / `neither` / `probably_not` / `no`）を使います。
- 1 レコード内で同じ Question は 1 回まで。Answer は 1 つ以上必要です。
- 1 つでも不正な行があると全体が拒否され、ファイル名と行番号が表示されます。

## ルール

- 学習済みのファイルは編集しないでください。同じ名前で内容が変わるとエラーになります。新しいデータは新しいファイル名で追加します。
- **プレイヤーのデータ（Turso からのエクスポートなど）は絶対にここへ置かない・コミットしない**でください（ADR 0012）。ここに置くのはアンケートなど、チームが集めたデータだけです。
