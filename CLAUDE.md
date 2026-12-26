# 解説の解説

生徒向けの「解説の解説」Web アプリ。まず `docs/PROGRESS.md`(決定事項・できていること・未決事項・次の候補)を読むこと。
質問解説アプリ(moyatan1144/shitsumon-kaisetsu-app)と同じ作り方にそろえている。迷ったらそちらに合わせる。

## 作業の進め方

- 利用者とのやり取りは日本語。専門用語は避けて、平易に説明する
- 作業の記録は `docs/PROGRESS.md` と目標ノート(Addness)の両方に残す。`docs/PROGRESS.md` の「やること」を上から順に進め、終わったら状態を更新する
  - 目標ノートでは、ワークスペース「制作物」の目標「解説の解説アプリの作成」の下に、やることを ToDo として管理している。終わったら完了にし、進めた内容や決まったことは日付つきでメモに残す。新しいやることを増やしたら ToDo も作る
  - 詳しい経緯・決定事項の正本は `docs/PROGRESS.md`。目標ノートには進み具合と要点を書く
- 変更のたびに `docs/PROGRESS.md` の「変更履歴」に日付と内容(何を・なぜ)を書き、commit して `main` に push する(公開版は push で自動更新)
- commit の作者は `moyatan1144 <moyatan1144@users.noreply.github.com>`(公開リポジトリなので個人のメールアドレスは使わない)
- AI への依頼文の調整は `src/lib/prompts.ts` で行う
- 画面を変えたらブラウザで実際に操作して確認する。利用者が `localhost:3000` で触っていることがあるので、確認は `127.0.0.1:3000` の別タブで行う

## よく使うコマンド

```bash
npm run dev        # 開発サーバー(http://localhost:3000)
npm run ai:check   # Gemini の接続確認と、使えるモデル名の一覧
npx tsc --noEmit   # 型チェック
npm run build      # 本番用の組み立て(公開前の確認)
```

## 構成

- Next.js 15(App Router)+ TypeScript + Tailwind CSS 4。データベースなし
- `src/lib/ai/` AI の差し込み口(`GEMINI_API_KEY` があれば Gemini、なければ mock)
  - 読み取りは軽いモデル(`GEMINI_LIGHT_MODEL`)→ だめなら賢いモデル。解説は賢いモデル(`GEMINI_MODEL`)→ だめなら軽いモデル
- `src/lib/prompts.ts` 依頼文。`src/lib/latex.ts`・`src/components/MathText.tsx`・`ChemFit.tsx` は質問解説アプリからそのまま持ってきたもの(直すときは両方)
- 公開は Render の無料プラン(`render.yaml`)。手順は `docs/DEPLOY.md`
- `.github/workflows/keepalive.yml` 公開版が休止しないよう10分ごとに `/api/status` を開く(公開版のURLを変えたらここも直す)

## 決まりごと

- 写真はサーバーに保存しない。結果は生徒のブラウザ(localStorage)にだけ残す
- AI の答えは HTML として読み込まない(`Markdown.tsx` で決まった形だけを表示する)
- 公開版では `CLASS_CODE`(合言葉)を必ず設定する
- 解説の解説は本文だけ。挨拶・前置き・励まし・締めの言葉を入れない(依頼文を変えるときもこれを崩さない)
