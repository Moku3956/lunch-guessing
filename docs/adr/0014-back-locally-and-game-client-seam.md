# 0014: 「戻る」はローカルで取り消し、UI は GameClient 越しに API と話す

- ステータス: 承認済み
- 日付: 2026-12-18

## 背景

ゲーム API をステートレスにした 0009 では、送り直しで質問が変わることへの対応（「戻る」の挙動など）を決めていませんでした。フロントエンド MVP では「戻る」を作る必要があります。また、API がつながる前から画面を作って確かめる必要があります。

## 決定

- 「戻る」は、クライアントが持っている履歴から最後の Answer を取り除き、前の Question をそのまま再表示します。リクエストは送りません。以降の `step` では、残った Answer をすべて送ります。
- 画面は API と `GameClient`（`src/features/game/gameClient.ts`）だけを通して話します。`fetch` を画面や controller から直接呼びません。
- どの `GameClient` を使うかは、`getGameClient()` だけで決めます。通常は実 API と HTTP で話す `HttpGameClient` を返します。
- `HttpGameClient` は、`step` の応答とエラーのボディを共有スキーマ（`src/schemas/game.ts`）で実行時に検証します。契約のエラーは `code` をそのまま `GameClientError` に載せます。Zod の分だけブラウザのバンドルが大きくなることは許容します。
- 開発中の確認用に、`?scenario=` でエラーや早期の Result などの固定シナリオを選べます。既知のシナリオを指定したときだけ、偽の `GameClient`（`FakeGameClient`）を返します。知らないシナリオと、本番ビルド（`NODE_ENV` が `production`）では、実 API を使います。
- 偽のクライアントも 0009 を守り、料理の属性値や推定エンジンをブラウザに持ち込みません。必要な Question の id と文言、料理の id と名前だけを自分で持ちます。

## 影響

- 「戻る」は通信を伴わないので、すぐに動き、失敗しません。戻って答え直すと、そこから先の Question はサーバーが選び直すので、以前と違う Question が出ることがあります。0009 の「ランダムさは許容する」に沿います。
- Question の文言を偽のクライアントにも持つため、共有データと食い違うことがあります。テストで、id と文言が共有データと一致することを確認します。
- 実 API への切り替えは `getGameClient()` の 1 か所で済み、画面と controller は変わりませんでした。
- `pnpm dev` でも実 API を使うので、Choice まで試すには先に `pnpm db:migrate` が必要です。マイグレーションしていないと Game を保存できず、Result の `gameId` が `null` になって「これにする」は出ません。
