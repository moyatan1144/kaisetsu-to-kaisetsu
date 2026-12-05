# 解説の解説

解説を読んでも分からない「行間」を埋める、生徒向けの Web アプリ。生徒はURLを開くだけで使える(アカウント不要)。

## 今の状態

- 画面の流れ: 写真(問題・解説)を入れる → AI が「意味のまとまり」「段落ごと」の2通りでブロックに分ける → 分からないブロックを選ぶ → 解説の解説 → 追い質問
- 追い質問: もっと噛み砕いて/図でイメージ/類題を1問/どう気づけばいい？/自由入力
- 合言葉(`CLASS_CODE`)を知っている人だけ AI を使える
- 写真はサーバーに保存しない。結果は生徒のブラウザにだけ残る(データベースなし)
- AI は Google Gemini(無料枠)。キーがなければ仮の AI で動く

## 起動方法(別のPCで始めるときも同じ)

1. Node.js(LTS版)と Git を入れる: https://nodejs.org/ja / https://git-scm.com/
2. リポジトリを取ってきて、そのフォルダで以下を実行(OneDrive の外に置くのがおすすめ)

```bash
git clone https://github.com/moyatan1144/kaisetsu-to-kaisetsu.git
cd kaisetsu-to-kaisetsu
cp .env.example .env
npm install
npm run dev
```

3. ブラウザで http://localhost:3000 を開く

本物の AI で試すときは `.env` に `GEMINI_API_KEY` を書き、`npm run ai:check` で接続とモデル名を確かめる。

公開版の作り方は `docs/DEPLOY.md`、作業の経緯・決定事項・次の候補は `docs/PROGRESS.md` を参照。

## 構成

| 場所 | 役割 |
| --- | --- |
| `src/components/KaisetsuApp.tsx` | 画面(写真 → ブロック → 解説の解説) |
| `src/components/Markdown.tsx` | AI の答えの表示(見出し・箇条書き・赤ペンのひと言・数式) |
| `src/components/MathText.tsx` | 数式の表示(質問解説アプリと同じもの) |
| `src/lib/prompts.ts` | AI への依頼文(チューニングはここ) |
| `src/lib/ai/` | AI の差し込み口(`gemini.ts` 本物 / `mock.ts` 仮) |
| `src/app/api/split` | 写真の読み取り・ブロック分け |
| `src/app/api/explain` | 解説の解説(少しずつ返す) |
| `src/lib/access.ts` | 合言葉の確認 |
