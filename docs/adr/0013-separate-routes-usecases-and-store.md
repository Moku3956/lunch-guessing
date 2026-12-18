# 0013: route・ユースケース・ドメイン・store の役割を分ける

- ステータス: 承認済み
- 日付: 2026-12-18

## 背景

[0011](0011-separate-schemas-and-server-directories.md) で、サーバーの処理は `src/server/` に置き、`route.ts` はリクエストの読み取りとレスポンスの組み立てだけを行うことにしました。しかし、選択の記録と学習（[0012](0012-collect-choices-and-train-incrementally.md)）を加えたあと、次の問題がレビューで指摘されました。

- `src/server/game.ts` が、リクエストの検証とステータスコードの決定まで行っていた。ゲームの処理（推定を呼び、結果を保存する）と HTTP の都合が混ざっている。
- `src/server/model.ts` に、`model.json` を読む処理と、学習した値を料理データに重ねる計算（`mergeModel`）が混ざっていた。
- `src/server/` の中で、どのファイルがロジックで、どのファイルが DB やファイルを読み書きするのかがわかりにくい。

## 決定

役割ごとに置き場所を分けます。

| 役割 | 置き場所 | 内容 |
|---|---|---|
| route | `src/app/api/` | JSON の読み取り、Zod スキーマでの検証、ユースケースの結果からステータスコードとエラーメッセージを決める。共通の処理は `src/app/api/game/http.ts` |
| ユースケース | `src/server/usecases/` | 検証済みの入力を受け取り、ドメインのロジックを呼び、store に保存する。結果は `{ ok: true, ... }` か、理由（`reason`）付きの `{ ok: false, rejection }` で返し、ステータスコードは知らない |
| ドメイン | `src/engine/` | 推定と、モデルを料理データに重ねる `mergeModel`。I/O をしない |
| store（インフラ） | `src/server/store/` | DB（`GameStore`）と、`model.json` の読み込み（`model-file.ts`） |

- 料理が実在するか、質問の重複がないかなど、データを見ないとわからない規則はユースケースで判定します。route は JSON の形だけを検証します。

## 影響

- ユースケースは `Request` も HTTP のステータスも使わないので、型付きの入力で直接テストできます。検証とステータスコードのテストは `route.test.ts` に置きます。
- エラーコードとステータスの対応は route だけにあります。新しいエラーを足すときは、ユースケースに `reason` を、route に対応を足します。
- 学習（`training.ts`）と書き出し（`choice-export.ts`）とその CLI は、今回は `src/server/` 直下に残します。必要になったら同じ考え方で分けます。
