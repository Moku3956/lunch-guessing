# AGENTS.md

## プロジェクト概要

質問に答えると、今日のごはんを提案する Web アプリです。5段階（はい、たぶんそう、どちらでも、たぶん違う、いいえ）の回答から料理ごとの一致度を計算し、上位 3 品を一致度 % 付きで表示します。

要件は [docs/requirements.md](docs/requirements.md)、システム設計は [docs/system-design.md](docs/system-design.md)、UI 設計は [docs/ui-design.md](docs/ui-design.md) にあります。

重要な決定とその背景は [docs/adr/](docs/adr/README.md) に記録します。新しい決定をしたら ADR を追加してください。

## 現状

- 推定エンジン（`src/engine/`）、料理と質問のデータ（`src/data/`）、テストがあります。ゲーム API は `POST /api/game/step`（ADR 0009）と `POST /api/game/choice` で、Result を返すときに Game を DB に保存して `gameId` を返し、プレイヤーが選んだ料理（Choice）を記録します。保存に失敗しても Result は返します（`gameId: null`）。契約は [docs/backend-contract.md](docs/backend-contract.md) にあります。
- 画面（`/play`）は実際のゲーム API につながっています。画面と controller は `GameClient` だけを通して API と話し、使う client は `src/features/game/getGameClient.ts` で決めます（ADR 0014、0015）。通常は `HttpGameClient` です。開発時に既知の `?scenario=`（`error`、`choice409`、`early`、`random`、`nosave`）を付けたときだけ、`FakeGameClient` の固定シナリオになります。
- DB は Turso（libsql、`@libsql/client`）です。`TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN` で接続し、未設定ならローカルの `local.db` を使います。スキーマは `src/server/infrastructure/db/migrations/` のマイグレーションで管理し、`pnpm db:migrate` で適用します。DB へのアクセスは `src/server/infrastructure/` の `GameStore` を通します。
- 学習は ADR 0012 の方針です。`pnpm export-choices` で新しい Choice を JSONL に書き出し、`pnpm train` で Guesser を学習して `src/data/model.json` を更新します（学習データは `training-data/`）。`.github/workflows/train.yml` が毎週これを実行し、変更があれば `stage` 向けの PR を作ります。モデルはシードに重ねて使います。
- 技術スタックは、実行環境が Vercel、DB が Turso、画面と API が Next.js（React）、言語が TypeScript、機械学習も TypeScript、開発環境の統一が mise です。ORM は使いません。
- サーバー側の役割分担は ADR 0013 のとおりです。`src/app/api/` の `route.ts` と `src/server/*-cli.ts` が入口（検証、ステータスコード、引数と出力）、`src/server/usecases/` がユースケース（ゲーム、Choice の書き出し、学習）、`src/engine/` がドメイン（推定、`mergeModel`、学習の計算）、`src/server/infrastructure/` が DB と `model.json` の読み書きを担当します。
- `src/server/` のファイルは、plain node の CLI からも読み込むため、相対パスと `.ts` 拡張子で import します（`@/` は使いません）。

## コマンド

開発環境のセットアップ手順は [README.md](README.md) にあります。

Node と pnpm のバージョンは `mise.toml` で揃えます（Node 22、pnpm 12）。依存関係は `pnpm install` で入れます。`npm install` は使わないでください。`package-lock.json` が作られ、lock ファイルが 2 つになります。

| コマンド | 内容 |
|---|---|
| `pnpm dev` | 開発サーバーを起動 |
| `pnpm build` | 本番用にビルド |
| `pnpm start` | ビルドしたアプリを起動 |
| `pnpm typecheck` | 型チェック |
| `pnpm test` | テストを実行（Vitest） |
| `pnpm play` | 推定エンジンをターミナルで試す |
| `pnpm db:migrate` | DB のマイグレーションを適用（`TURSO_DATABASE_URL` 未設定ならローカルの `local.db`） |
| `pnpm train <ファイルまたはディレクトリ>...` | JSONL から Guesser を学習してモデルを更新し、Accuracy を表示（`--model <path>`、`--last-choice-id <n>` で最後にエクスポートした Choice の id を設定） |
| `pnpm export-choices --out <ディレクトリ> [--model <path>]` | モデルの `lastExportedChoiceId` より後の Choice を DB（`TURSO_DATABASE_URL`、未設定ならローカルの `local.db`）から JSONL にエクスポート。出力先はリポジトリ外のみ。`file=`、`last_choice_id=`、`has_new=` を出力し、新しい Choice がなければファイルは作らない |

ここにないコマンドは推測しないでください。追加したら、この表も更新してください。

## 進め方

- 最初に、`docs/system-design.md` の料理×属性の表を作るデータ設計から進めます。
- 質問プールは、まず固定のものを使います。AI による質問生成は後から追加する +α 機能です。
- ドキュメントは、既存のものに合わせて日本語で書きます。

## ブランチ運用

- `stage` がデフォルトブランチです。作業ブランチは `stage` から切り、PR も `stage` に向けて出します。
- `main` は基本的に使いません。明示的に指示された場合を除き、`main` に PR を出さないでください。
- `stage` と `main` では、直接 push、force push、ブランチの削除が禁止されています。
- マージには PR の承認が 1 件必要です。最後の push は、push した本人以外の承認が必要です。
- Admin のバイパスは、明示的に指示された場合を除いて使わないでください。

## ステータスチェック

- CI は `.github/workflows/ci.yml` で、`stage` と `main` 向けの PR と、`stage` への push で実行されます。ジョブ `ci` で、型チェック、テスト、ビルドを順に実行します。
- `main` では、このジョブ `ci` が必須のチェックです。ジョブ名を変えると `main` にマージできなくなるので、変えないでください。
- `stage` に必須チェックはありません。技術スタックが決まって CI を導入するときに設定します。

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
