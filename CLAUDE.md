# 解説の解説

生徒向けの「解説の解説」Web アプリ。まず `docs/PROGRESS.md`(決定事項・できていること・未決事項・次の候補)を読むこと。
ログイン・立場(管理者/教室/講師/生徒)・画面の流れと見た目は一ア当九(moyatan1144/photo-quiz-app)と同じ作りにしている。迷ったらそちらに合わせる。
数式の表示(`MathText.tsx`・`ChemFit.tsx`・`src/lib/latex.ts`)は質問解説アプリ(moyatan1144/shitsumon-kaisetsu-app)から持ってきたもの(直すときは両方)。

## 作業の進め方

- 利用者とのやり取りは日本語。専門用語は避けて、平易に説明する
- 作業の記録は `docs/PROGRESS.md` と目標ノート(Addness)の両方に残す。`docs/PROGRESS.md` の「やること」を上から順に進め、終わったら状態を更新する
  - 目標ノートでは、ワークスペース「制作物」の目標「解説の解説アプリの作成」の下に、やることを ToDo として管理している。終わったら完了にし、進めた内容や決まったことは日付つきでメモに残す。新しいやることを増やしたら ToDo も作る
  - 詳しい経緯・決定事項の正本は `docs/PROGRESS.md`。目標ノートには進み具合と要点を書く
- 変更のたびに `docs/PROGRESS.md` の「変更履歴」に日付と内容(何を・なぜ)を書き、commit して `main` に push する(公開版は push で自動更新)
- commit の作者は `moyatan1144 <moyatan1144@users.noreply.github.com>`(公開リポジトリなので個人のメールアドレスは使わない)
- AI への依頼文の調整は `src/lib/prompts.ts` で行う
- 画面を変えたらブラウザで実際に操作して確認する(エミュレーター + 仮の AI)。利用者が `localhost:3000` で触っていることがあるので、確認は `127.0.0.1:3000` の別タブで行う
- `firestore.rules` を変えたら `scripts/rules-check.mjs` で確かめる(使い方はファイルの先頭)

## よく使うコマンド

```bash
npm run emu        # Firebase のエミュレーター(練習用の偽物。Java が要る)
npm run dev        # 開発サーバー(http://localhost:3000。.env で エミュレーター + 仮の AI)
npm test           # 小さなテスト
npm run build      # 型チェック + 本番用の組み立て(公開前の確認)
```

## 構成

- React + Vite + TypeScript。Firebase(Authentication / Firestore / Hosting / AI Logic + App Check)
- 入口ごとにログインが別:生徒 `/`、教室・講師 `/classroom`、管理者 `/owner`(`src/firebase.ts` の `ENTRY`)
- `src/lib/ai/` AI の差し込み口(`VITE_AI=mock` なら仮の AI、それ以外は Firebase AI Logic)
  - 読み取りは軽いモデル(`VITE_GEMINI_LIGHT_MODEL`)→ だめなら賢いモデル。解説は賢いモデル(`VITE_GEMINI_MODEL`)→ だめなら軽いモデル
- データ:`users/{uid}`(立場・所属・使った回数)、`users/{uid}/sessions/{id}`(解説の解説1回分)、`classrooms`・`classroomCodes`・`joinCodes`(一ア当九と同じ)
- 公開は Firebase Hosting(`.github/workflows/deploy.yml`)。手順は `docs/SETUP.md`。管理者の登録は Actions の「管理者を登録する」

## 決まりごと

- 写真は保存しない(AI に送るだけ)。保存するのは文字(ブロック・解説・追い質問)だけ
- AI の答えは HTML として読み込まない(`Markdown.tsx` で決まった形だけを表示する)
- 解説の解説は本文だけ。挨拶・前置き・励まし・締めの言葉を入れない(依頼文を変えるときもこれを崩さない)
- 秘密の値(サービスアカウント JSON・reCAPTCHA のシークレットキー)はリポジトリやチャットに入れない
