# 0015: 画面は HttpGameClient で実際のゲーム API と話す

- ステータス: 承認済み
- 日付: 2026-12-18

## 背景

[0014](0014-back-locally-and-game-client-seam.md) では、API をつなぐまで `getGameClient()` が偽の `GameClient`（`FakeGameClient`）を返すことにしていました。ゲーム API ができたので、画面を実際の API につなぎます。そのために、応答の検証、失敗の扱い、待つ時間の上限、偽のクライアントの残し方を決める必要があります。

## 決定

- `getGameClient()` は、通常は実 API と HTTP で話す `HttpGameClient` を返します。開発時に既知の `?scenario=` を指定したときだけ `FakeGameClient` を返します。知らないシナリオと、本番ビルド（`NODE_ENV` が `production`）では、実 API を使います。
- `HttpGameClient` は、`step` の応答とエラーのボディを共有スキーマ（`src/schemas/game.ts`）で実行時に検証します。Zod の分だけブラウザのバンドルが大きくなることは許容します。
- `HttpGameClient` の失敗は、すべて `GameClientError` で reject します。`code` が入るのは、4xx で契約のエラーのボディが返ったときだけです。ネットワークの失敗、時間切れ、5xx、契約と違うステータスやボディでは `code` を `null` にします。controller は、`step` では `null` の失敗だけを再送できるものとして扱います。
- どちらの呼び出しも、ボディを読む時間を含めて 10 秒であきらめます。自動では再送せず、プレイヤーの操作で再送します。

## 影響

- 画面、controller、API、契約は変わりません。0014 の「戻る」と `GameClient` の境界の決定もそのままです。
- 時間切れでも、サーバーでは処理が終わっていることがあります。最後の `step` を再送すると Game が 2 件保存されることがありますが、学習は Choice のある Game だけを使うので許容します。`choose` の再送は `choice_already_made` になり、完了として扱います。
- `pnpm dev` でも実 API を使うので、Choice まで試すには先に `pnpm db:migrate` が必要です。マイグレーションしていないと Game を保存できず、Result の `gameId` が `null` になって「これにする」は出ません。
