# 0013: 入口・ユースケース・ドメイン・インフラの役割を分ける

- ステータス: 承認済み
- 日付: 2026-12-18

## 背景

[0011](0011-separate-schemas-and-server-directories.md) で、サーバーの処理は `src/server/` に置き、`route.ts` はリクエストの読み取りとレスポンスの組み立てだけを行うことにしました。しかし、選択の記録と学習（[0012](0012-collect-choices-and-train-incrementally.md)）を加えたあと、次の問題がレビューで指摘されました。

- `src/server/game.ts` が、リクエストの検証とステータスコードの決定まで行っていた。ゲームの処理（推定を呼び、結果を保存する）と HTTP の都合が混ざっている。
- `src/server/model.ts` に、`model.json` を読む処理と、学習した値を料理データに重ねる計算（`mergeModel`）が混ざっていた。
- `training-cli.ts` のように、ほかのファイルにもユースケースにあたる処理（モデルを読み、学習し、書き戻す）が混ざっていた。
- `src/server/` の中で、どのファイルがロジックで、どのファイルが DB やファイルを読み書きするのかがわかりにくい。

## 決定

役割ごとに置き場所を分けます。

| 役割 | 置き場所 | 内容 |
|---|---|---|
| 入口 | `src/app/api/`、`src/server/*-cli.ts` | route は JSON の読み取り、Zod スキーマでの検証、ユースケースの結果からステータスコードとエラーメッセージを決める（共通の処理は `src/app/api/game/http.ts`）。CLI は引数の解釈と出力 |
| ユースケース | `src/server/usecases/` | 検証済みの入力を受け取り、ドメインのロジックを呼び、インフラで読み書きする。ゲーム（`game.ts`）、Choice の書き出し（`choice-export.ts`）、学習（`train-model.ts`）。結果は `{ ok: true, ... }` か `{ ok: false, ... }` で返し、ステータスコードは知らない |
| ドメイン | `src/engine/` | 推定（`akinator.ts`）、回答の変換と検査（`answers.ts`）、`mergeModel`（`model.ts`）、学習の計算（`training.ts`）。DB やファイルを読み書きしない |
| インフラ | `src/server/infrastructure/` | DB（`db/`、`GameStore`）と、`model.json` の読み書き（`model-file.ts`） |

- 料理が実在するか、質問の重複がないかなど、データを見ないとわからない規則はユースケースで判定します。route は JSON の形だけを検証します。
- インフラの置き場所は、よく使われる名前に合わせて `store` ではなく `infrastructure` とします。

## 影響

- ユースケースは `Request` も HTTP のステータスも使わないので、型付きの入力で直接テストできます。検証とステータスコードのテストは `route.test.ts` に置きます。
- エラーコードとステータスの対応は route だけにあります。新しいエラーを足すときは、ユースケースに理由を、route に対応を足します。
- `pnpm db:migrate` のスクリプトの場所は `src/server/infrastructure/db/migrate-cli.ts` に変わります。
- マイグレーションは今のところ素の SQL のままです。規模が大きくなったら、スキーマから差分の SQL を作るフレームワークの導入を検討します。
