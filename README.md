# lunch-guessing

質問に答えると、今日のごはんを提案する Web アプリです。

要件と設計は [docs/](docs/requirements.md)、重要な決定は [docs/adr/](docs/adr/README.md) にあります。

## 開発環境のセットアップ

### 1. mise を入れる（PC ごとに 1 回）

```bash
curl https://mise.run | sh
echo 'eval "$(~/.local/bin/mise activate bash)"' >> ~/.bashrc
```

ターミナルを開き直し、`type mise` が `mise is a function` になれば有効です。

Windows の場合は WSL2 の中で実行してください。

### 2. リポジトリを準備する

```bash
git clone git@github.com:Moku3956/lunch-guessing.git  # 初めての場合
cd lunch-guessing
git pull
rm -rf node_modules  # npm 時代の node_modules が残っている場合
mise trust
mise install
pnpm install
```

`npm install` は使わないでください。`package-lock.json` が作られ、lock ファイルが 2 つになります。

### 3. 動作を確認する

```bash
node -v         # v22.x
pnpm --version  # 12.x
pnpm test
```

画面は実際のゲーム API とローカルの DB を使います。`pnpm dev` で「これにする」まで試すには、先に `pnpm db:migrate` を 1 回実行してください。

`node -v` が v22 にならない場合は、`which node` でどこの node が使われているか確認してください。nvm が優先されていることがあります。

## コマンド

| コマンド | 内容 |
|---|---|
| `pnpm dev` | 開発サーバーを起動 |
| `pnpm build` | 本番用にビルド |
| `pnpm start` | ビルドしたアプリを起動 |
| `pnpm typecheck` | 型チェック |
| `pnpm test` | テストを実行（Vitest） |
| `pnpm play` | 推定エンジンをターミナルで試す |
| `pnpm db:migrate` | DB のマイグレーションを適用（`TURSO_DATABASE_URL` 未設定ならローカルの `local.db`） |
| `pnpm train <ファイルまたはディレクトリ>...` | JSONL から Guesser を学習してモデルを更新し、Accuracy を表示。変更がなければモデルを書かない（`--model <path>`、`--last-choice-id <n>`） |
| `pnpm export-choices --out <ディレクトリ>` | 新しい Choice を DB から JSONL にエクスポート（出力先はリポジトリ外のみ） |

## 週次の学習（GitHub Action）

`.github/workflows/train.yml` が毎週月曜 03:00 UTC（と手動実行）に動き、プレイヤーの Choice を学習してモデルを更新します（ADR 0012）。

1. `pnpm db:migrate` のあと、`pnpm export-choices` で新しい Choice を `$RUNNER_TEMP`（リポジトリ外）の JSONL に書き出す
2. `training-data/` と書き出したファイルを `pnpm train` で学習する（新しい Choice がなければ `training-data/` のみ）
3. `src/data/model.json` が変わっていれば、そのファイルだけを `bot/training` ブランチに force push し、`stage` 向けの PR を 1 本だけ作成または更新する（本文に Accuracy を載せる）。変わっていなければ PR は作らない

書き出したデータはコミットしません。学習データに不正な行があるとジョブが失敗し、ログに `ファイル:行: メッセージ` が出ます。

必要なシークレット（リポジトリの Secrets）は `TURSO_DATABASE_URL` と `TURSO_AUTH_TOKEN` です（Turso の準備は issue 09）。

### 初回の動作確認（シークレット設定後）

1. GitHub の Actions タブで `Train` を選び、`Run workflow` を実行する（または `gh workflow run train.yml`）
2. ジョブが成功することを確認する。Choice がまだ無い間は `has_new=false` で、モデルも変わらず PR は作られない
3. Choice が溜まったあと再実行し、`bot/training` ブランチと `stage` 向けの PR ができ、本文に Accuracy が出ることを確認する
4. もう一度実行して、PR が増えず既存の PR が更新される（変更がなければ何も起きない）ことを確認する
5. PR をマージするとモデルがデプロイされる。確認後、`bot/training` ブランチは削除してよい

手元で試す場合は、`.env` 相当の環境変数を設定して `pnpm export-choices --out /tmp/choices` → `pnpm train training-data /tmp/choices/<出力ファイル> --last-choice-id <N>` を実行します。
