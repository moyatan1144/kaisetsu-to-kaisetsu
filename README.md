# 解説の解説

解説を読んでも分からない「行間」を埋める、生徒向けの Web アプリ（スマホ向け。ホーム画面に追加して使える）。
ログイン（メール / Google）と、管理者・教室・生徒の立場は、一ア当九（photo-quiz-app）と同じ仕組み。

## 今の状態

- 生徒の流れ：写真（解説）を入れる → AI が「意味のまとまり」「段落ごと」の2通りでブロックに分ける → 分からないブロックを選ぶ → 解説の解説 → 追い質問
- 追い質問：もっと噛み砕いて/図でイメージ/類題を1問/どう気づけばいい？/自由入力
- 結果（ブロック・解説・追い質問）は生徒のアカウントに保存され、「履歴」から続きができる。写真は保存しない
- 教室・講師は、自分の教室の生徒が使った回数と記録を見られる。管理者は教室を作り、コードを発行する
- 入口は3つ：生徒 `/`、教室・講師 `/classroom`、管理者 `/owner`（ログインもそれぞれ別）

## 構成（すべて無料枠で運用できる構成）

| 役割 | 使うもの |
|---|---|
| 画面 | React + Vite（PWA：ホーム画面に追加して使う） |
| ログイン | Firebase Authentication（メール / Google） |
| データ | Cloud Firestore（文字だけ。写真は保存しない） |
| AI | Firebase AI Logic 経由の Google Gemini（無料枠）。App Check で守る（家計アプリと同じ方式） |
| 公開 | Firebase Hosting（`main` に push すると GitHub Actions が自動で公開） |

公開までの手順は **[docs/SETUP.md](docs/SETUP.md)**（コマンド不要）、作業の経緯・決定事項・次の候補は **[docs/PROGRESS.md](docs/PROGRESS.md)**。

## 手元で動かす（別のPCで始めるときも同じ）

1. Node.js（LTS版）・Git・Java（21以上）を入れる
2. 次を実行（OneDrive の外に置くのがおすすめ）

```bash
git clone https://github.com/moyatan1144/kaisetsu-to-kaisetsu.git
cd kaisetsu-to-kaisetsu
cp .env.example .env
npm install
```

3. ターミナルを2つ開き、片方で `npm run emu`（Firebase の練習用の偽物）、もう片方で `npm run dev`
4. ブラウザで http://localhost:3000 を開く（AI は仮の AI。本物は公開版で動く）
   - 管理者を試すとき：`/owner` でメール登録したあと、`FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 node scripts/set-owner.mjs そのメール`

## ファイルの場所

| 場所 | 役割 |
| --- | --- |
| `src/pages/Kaisetsu.tsx` | 生徒の画面（写真 → ブロック → 解説の解説） |
| `src/pages/History.tsx` | 生徒の履歴 |
| `src/pages/Classroom.tsx`・`StudentView.tsx` | 教室・講師の画面（生徒の一覧・記録） |
| `src/pages/OwnerHome.tsx` | 管理者の画面（教室の一覧・教室を作る） |
| `src/pages/Login.tsx`・`JoinClass.tsx` | ログイン・コードで登録（一ア当九と同じ） |
| `src/lib/prompts.ts` | AI への依頼文（チューニングはここ） |
| `src/lib/ai/` | AI の差し込み口（`firebase.ts` 本物 / `mock.ts` 仮） |
| `src/lib/db.ts` | データの読み書き |
| `firestore.rules` | 誰が何を見られるか（`scripts/rules-check.mjs` で確認） |
| `src/components/MathText.tsx` | 数式の表示（質問解説アプリと同じもの） |
