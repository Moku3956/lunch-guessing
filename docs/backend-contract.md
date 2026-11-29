# Backend contract: Game API

This is the contract between the frontend and the backend for playing a Game. It lets you build screens without reading server code. Terms (Game, Answer, Dish, Result, Match and so on) follow the project glossary, which lives outside this repo. The decision behind the shape is in [ADR 0009](adr/0009-stateless-game-api.md).

**Source of truth:** the Zod schemas in `src/api/game-schema.ts`. The TypeScript types are derived from them and can be imported from the same file. If this doc and the schemas disagree, the schemas win. Please fix the doc.

## Endpoint

```
POST /api/game/step
Content-Type: application/json
```

There is only one endpoint. It starts a Game and continues it.

The endpoint is **stateless**. There is no session and no Game id, and the server stores nothing. On every call, send **every Answer given so far in the Game**. To start a Game, send an empty list. The server replies with either the next Question or the Result.

Request body:

```ts
{ answers: { questionId: string; answer: AnswerLabel }[] }
```

The order of `answers` is not checked against what the Guesser would have asked. Each `questionId` must be a known Question and may appear only once. There can be at most `maxQuestions` Answers.

## Answer labels

An Answer is sent as one of five **strings**. Never send numbers.

| `answer` value | Button text |
| --- | --- |
| `"yes"` | はい |
| `"probably"` | たぶんそう |
| `"neither"` | どちらでも |
| `"probably_not"` | たぶん違う |
| `"no"` | いいえ |

## Responses

A successful call returns HTTP 200 and a body whose `type` is either `"question"` or `"result"`. Use `type` to decide which screen to show.

### Question

```ts
{ type: "question"; question: { id: string; text: string }; maxQuestions: number }
```

Show `question.text`. When the player answers, send `question.id` back with the Answer label.

`maxQuestions` is the most Questions a Game can have (currently 8). It is sent with every Question response. Use it for the progress bar, for example "Question N of `maxQuestions`", where N is the number of Answers you have sent plus one.

### Result

```ts
{ type: "result"; isRandomPick: boolean; dishes: { id: string; name: string; match: number }[] }
```

- `dishes` has exactly three Dishes, in rank order (first place first).
- `match` is the Match as a percentage, from 0 to 100.
- `isRandomPick` is `true` when the Guesser could not decide and picked Dishes at random. The Guesser can say so on the Result screen.

A Game ends when the Guesser is confident or when `maxQuestions` Questions have been answered. **A Result can arrive before `maxQuestions` Answers have been sent.** When it does, the progress bar should jump to full.

### Errors

Bad requests return HTTP 400:

```ts
{ error: { code: "invalid_request" | "unknown_question" | "duplicate_question" | "too_many_answers"; message: string } }
```

Switch on `code`. `message` is for debugging and is not meant to be shown to players. Its wording may change.

| `code` | When |
| --- | --- |
| `invalid_request` | The body is not valid JSON, has the wrong shape, or has an Answer label that is not one of the five |
| `unknown_question` | A `questionId` is not a known Question |
| `duplicate_question` | The same `questionId` appears more than once |
| `too_many_answers` | There are more Answers than `maxQuestions` |

## Examples

These were produced by calling the running endpoint.

### First call of a Game

Request:

```json
{ "answers": [] }
```

Response (200):

```json
{
  "type": "question",
  "question": { "id": "q_sweet", "text": "少し甘みを感じる味付けがいい？" },
  "maxQuestions": 8
}
```

### Mid-Game call

Send all earlier Answers again, plus the new one.

Request:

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

Response (200):

```json
{
  "type": "question",
  "question": { "id": "q_calorie", "text": "カロリーは気にする？（控えめにしたい？）" },
  "maxQuestions": 8
}
```

### Result

This request ends the Game after 8 Answers.

Request:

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

Response (200):

```json
{
  "type": "result",
  "isRandomPick": false,
  "dishes": [
    { "id": "kakeudon", "name": "かけうどん", "match": 97 },
    { "id": "jiro_ramen", "name": "二郎系ラーメン", "match": 82 },
    { "id": "tonkotsu_ramen", "name": "とんこつラーメン", "match": 82 }
  ]
}
```

### Undecided Result (`isRandomPick: true`)

When the Answers do not narrow the Dishes down, the Result can come back with `isRandomPick: true`. The three Dishes are then picked at random and have equal Match values. This happens when the Answers leave no Dish clearly ahead, for example a mixed set of Answers that pull in different directions (see `INDECISIVE_ANSWERS` in `src/api/game.test.ts`). Do not rely on a specific set of Answers to trigger it. Answering `"neither"` to every Question does not do it.

Possible response (200):

```json
{
  "type": "result",
  "isRandomPick": true,
  "dishes": [
    { "id": "jiro_ramen", "name": "二郎系ラーメン", "match": 33 },
    { "id": "sandwich", "name": "サンドイッチ", "match": 33 },
    { "id": "tonjiru", "name": "豚汁", "match": 33 }
  ]
}
```

### Errors (400)

`invalid_request`, for an Answer label that is not one of the five:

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

`invalid_request` is also returned when the body is not valid JSON or `answers` is missing. For a body that is not valid JSON the message is `"request body must be valid JSON"`.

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

`too_many_answers`, for example 9 Answers when `maxQuestions` is 8 (request body omitted):

```json
{ "error": { "code": "too_many_answers", "message": "answers must have at most 8 items" } }
```

## Things to know

- **Randomness is accepted.** The Guesser picks the next Question at random from its top candidates, and in the undecided case it picks the Result Dishes at random. Sending the same Answers again, for example on a retry, can return a different Question or a different Result. Do not cache or compare responses and assume they will match.
- **「戻る」 is undecided.** Because of the randomness above, going back could reuse the earlier response or ask again. The team has not decided which. Until then, do not build behaviour that depends on either.
- The server never sends Dish traits or internal probabilities. The only Dish data in a Result is `id`, `name`, and `match`.
