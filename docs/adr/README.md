# ADR（Architecture Decision Records）

このプロジェクトの重要な決定と、その背景を記録します。

## 書き方

- ファイル名は `NNNN-決定の内容.md` とし、番号は連番にします。
- 内容は「ステータス」「背景」「決定」「影響」の 4 項目で書きます。
- ステータスは「提案中」「承認済み」「廃止」のいずれかです。別の ADR に置き換えた場合は「廃止」にし、置き換え先の ADR へのリンクを書きます。
- 承認済みの ADR の決定内容は書き換えず、変更する場合は新しい ADR を追加します。

## 一覧

| 番号 | タイトル | ステータス |
|---|---|---|
| [0001](0001-use-cloudflare-workers-and-d1.md) | 実行環境に Cloudflare Workers、DB に D1 を使う | 廃止（0005 に置き換え） |
| [0002](0002-use-mise-for-dev-environment.md) | 開発環境の統一に mise を使う | 承認済み |
| [0003](0003-use-nextjs-typescript-react.md) | フロントエンドに Next.js、TypeScript、React を使う | 廃止（0004 に置き換え） |
| [0004](0004-use-hono-and-react.md) | アプリを Hono、React、TypeScript で構成する | 廃止（0006 に置き換え） |
| [0005](0005-use-vercel-and-turso.md) | 実行環境に Vercel、DB に Turso を使う | 承認済み |
| [0006](0006-use-nextjs-react-typescript.md) | アプリを Next.js、React、TypeScript で構成する | 承認済み |
| [0007](0007-train-models-in-typescript.md) | 機械学習をすべて TypeScript で行い、学習はローカルで実行する | 廃止（0012 に置き換え） |
| [0008](0008-use-pnpm.md) | パッケージマネージャーに pnpm を使う | 承認済み |
| [0009](0009-stateless-game-api.md) | ゲーム API をステートレスにし、推定エンジンはサーバーで動かす | 承認済み（一部を 0012 で変更。「戻る」は 0014 で決定） |
| [0010](0010-separate-frontend-directories.md) | フロントエンドを app・components・features に分ける | 承認済み |
| [0011](0011-separate-schemas-and-server-directories.md) | 通信の形を schemas、サーバーの処理を server に置く | 承認済み |
| [0012](0012-collect-choices-and-train-incrementally.md) | プレイヤーの選択を集め、定期実行で少しずつ学習する | 承認済み |
| [0013](0013-separate-routes-usecases-domain-and-infrastructure.md) | 入口・ユースケース・ドメイン・インフラの役割を分ける | 承認済み |
| [0014](0014-back-locally-and-game-client-seam.md) | 「戻る」はローカルで取り消し、UI は GameClient 越しに API と話す | 承認済み（一部を 0015 で変更） |
| [0015](0015-connect-ui-to-game-api-over-http.md) | 画面は HttpGameClient で実際のゲーム API と話す | 承認済み |
