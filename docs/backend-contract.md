# バックエンド契約: ゲーム API

ゲームを進めるための、フロントエンドとバックエンドの間の契約です。サーバーのコードを読まなくても画面を作れるようにするためのものです。用語（ゲーム、回答、料理、結果、一致度など）は、このリポジトリの外にあるプロジェクトの用語集（GLOSSARY）に従います。この形にした理由は [ADR 0009](adr/0009-stateless-game-api.md) にあります。

**正とするもの:** `src/schemas/game.ts` の Zod スキーマです。TypeScript の型はスキーマから作られていて、同じファイルからインポートできます。このドキュメントとスキーマが食い違う場合はスキーマが正しいので、ドキュメントを直してください。

## エンドポイント

```
POST /api/game/step
Content-Type: application/json
```

エンドポイントは 1 つだけで、ゲームの開始と続行の両方をこれで行います。

エンドポイントは**ステートレス**です。セッションもゲーム ID もなく、サーバーは何も保存しません。毎回、**そのゲームでこれまでに答えたすべての回答**を送ってください。ゲームを始めるときは空のリストを送ります。サーバーは、次の質問か結果のどちらかを返します。

リクエストボディ:

```ts
{ answers: { questionId: string; answer: AnswerLabel }[] }
```

`answers` の順序は、ゲッサーが実際に質問した順序と照合されません。各 `questionId` は既知の質問で、1 回しか使えません。回答は最大 `maxQuestions` 件までです。

## 回答ラベル

回答は、次の 5 つのうちどれかの**文字列**で送ります。数値は送らないでください。

| `answer` の値 | ボタンの文言 |
| --- | --- |
| `"yes"` | はい |
| `"probably"` | たぶんそう |
| `"neither"` | どちらでも |
| `"probably_not"` | たぶん違う |
| `"no"` | いいえ |

## レスポンス

成功すると HTTP 200 が返り、ボディの `type` は `"question"` か `"result"` のどちらかです。どちらの画面を出すかは `type` で決めてください。

### 質問

```ts
{ type: "question"; question: { id: string; text: string }; maxQuestions: number }
```

`question.text` を表示します。プレイヤーが答えたら、`question.id` と回答ラベルを送り返してください。

`maxQuestions` は 1 ゲームで出る質問の最大数です（現在は 8）。質問のレスポンスには毎回含まれます。進捗バーに使えます（例:「質問 N / `maxQuestions`」。N は、これまでに送った回答の数に 1 を足した数です）。

### 結果

```ts
{ type: "result"; gameId: string | null; isRandomPick: boolean; dishes: { id: string; name: string; match: number }[] }
```

- `gameId` は、サーバーがこのゲームを保存できたときの UUID です。保存に失敗したときは `null` で、結果（`dishes` など）はそのまま返ります。`null` のときは、選択を送れないので選択ボタンを隠してください。
- `dishes` はちょうど 3 品で、順位順（1 位が先頭）です。
- `match` は一致度で、0 から 100 のパーセントです。
- `isRandomPick` は、ゲッサーが決めきれずに料理をランダムに選んだときに `true` になります。結果の画面でその旨を伝えられます。

ゲームは、ゲッサーが確信したとき、または `maxQuestions` 問に答え終えたときに終わります。**`maxQuestions` 件の回答を送る前に結果が返ってくることがあります。** その場合、進捗バーは一気に満タンにしてください。

### エラー

不正なリクエストには HTTP 400 が返ります。

```ts
{ error: { code: "invalid_request" | "unknown_question" | "duplicate_question" | "too_many_answers"; message: string } }
```

`code` で分岐してください。`message` はデバッグ用で、プレイヤーに見せるものではありません。文言は変わることがあります。

| `code` | 発生する場合 |
| --- | --- |
| `invalid_request` | ボディが正しい JSON でない、形が違う、または回答ラベルが 5 つのどれでもない |
| `unknown_question` | `questionId` が既知の質問でない |
| `duplicate_question` | 同じ `questionId` が複数回ある |
| `too_many_answers` | 回答の数が `maxQuestions` を超えている |

## 例

実際に動いているエンドポイントを呼び出して得たものです。

### ゲームの最初の呼び出し

リクエスト:

```json
{ "answers": [] }
```

レスポンス（200）:

```json
{
  "type": "question",
  "question": { "id": "q_sweet", "text": "少し甘みを感じる味付けがいい？" },
  "maxQuestions": 8
}
```

### ゲームの途中の呼び出し

これまでの回答をすべてもう一度送り、新しい回答を加えます。

リクエスト:

```json
{
  "answers": [
    { "questionId": "q_noodle", "answer": "yes" },
    { "questionId": "q_soup", "answer": "yes" },
    { "questionId": "q_jp", "answer": "yes" },
    { "questionId": "q_warm", "answer": "no" },
    { "questionId": "q_fried", "answer": "no" }
  ]
}
```

レスポンス（200）:

```json
{
  "type": "question",
  "question": { "id": "q_calorie", "text": "カロリーは気にする？（控えめにしたい？）" },
  "maxQuestions": 8
}
```

### 結果

このリクエストは、回答 8 件でゲームを終わらせます。

リクエスト:

```json
{
  "answers": [
    { "questionId": "q_noodle", "answer": "yes" },
    { "questionId": "q_soup", "answer": "yes" },
    { "questionId": "q_jp", "answer": "yes" },
    { "questionId": "q_warm", "answer": "yes" },
    { "questionId": "q_fried", "answer": "no" },
    { "questionId": "q_don", "answer": "no" },
    { "questionId": "q_rice", "answer": "no" },
    { "questionId": "q_chinese", "answer": "no" }
  ]
}
```

レスポンス（200）:

```json
{
  "type": "result",
  "gameId": "3f2b8c1e-9d4a-4e5b-8a6c-1d2e3f4a5b6c",
  "isRandomPick": false,
  "dishes": [
    { "id": "kakeudon", "name": "かけうどん", "match": 97 },
    { "id": "jiro_ramen", "name": "二郎系ラーメン", "match": 82 },
    { "id": "tonkotsu_ramen", "name": "とんこつラーメン", "match": 82 }
  ]
}
```

### 決めきれなかった結果（`isRandomPick: true`）

回答で料理を絞り込めなかったとき、結果が `isRandomPick: true` で返ることがあります。このとき 3 品はランダムに選ばれ、一致度は同じ値になります。これは、回答によって抜きん出た料理がない場合に起こります。たとえば、回答が別々の方向を向いている場合です（`src/server/game.test.ts` の `INDECISIVE_ANSWERS` を参照）。特定の回答でこれが起きることを前提にしないでください。すべての質問に `"neither"` と答えても起きません。

レスポンスの例（200）:

```json
{
  "type": "result",
  "gameId": null,
  "isRandomPick": true,
  "dishes": [
    { "id": "jiro_ramen", "name": "二郎系ラーメン", "match": 33 },
    { "id": "sandwich", "name": "サンドイッチ", "match": 33 },
    { "id": "tonjiru", "name": "豚汁", "match": 33 }
  ]
}
```

### エラー（400）

`invalid_request`（回答ラベルが 5 つのどれでもない場合）:

```json
{ "answers": [{ "questionId": "q_noodle", "answer": "maybe" }] }
```

```json
{
  "error": {
    "code": "invalid_request",
    "message": "answers.0.answer: Invalid option: expected one of \"yes\"|\"probably\"|\"neither\"|\"probably_not\"|\"no\""
  }
}
```

`invalid_request` は、ボディが正しい JSON でない場合や `answers` がない場合にも返ります。正しい JSON でないときの `message` は `"request body must be valid JSON"` です。

`unknown_question`:

```json
{ "answers": [{ "questionId": "q_pizza", "answer": "yes" }] }
```

```json
{ "error": { "code": "unknown_question", "message": "unknown questionId: q_pizza" } }
```

`duplicate_question`:

```json
{
  "answers": [
    { "questionId": "q_noodle", "answer": "yes" },
    { "questionId": "q_noodle", "answer": "no" }
  ]
}
```

```json
{ "error": { "code": "duplicate_question", "message": "questionId appears more than once: q_noodle" } }
```

`too_many_answers`（例: `maxQuestions` が 8 のときに回答が 9 件ある場合。リクエストボディは省略）:

```json
{ "error": { "code": "too_many_answers", "message": "answers must have at most 8 items" } }
```

## 知っておくこと

- **ランダムさは許容します。** ゲッサーは次の質問を上位の候補からランダムに選び、決めきれなかった場合は結果の料理もランダムに選びます。同じ回答を送り直す（たとえばリトライする）と、別の質問や別の結果が返ることがあります。レスポンスをキャッシュしたり、同じになることを前提に比較したりしないでください。
- **「戻る」の挙動は未定です。** 上のランダムさのため、戻ったときに前のレスポンスを使い回すか、もう一度サーバーに聞くかを選べます。チームはまだどちらにするか決めていません。決まるまでは、どちらかを前提にした動作は作らないでください。
- サーバーは料理の属性値や内部の確率を送りません。結果に含まれる料理のデータは `id`、`name`、`match` だけです。
