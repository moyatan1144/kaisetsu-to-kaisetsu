# 解説の解説

解説の「行間」を埋める、生徒向けの学習Webアプリ。生徒はURLを開くだけで使える（アカウント不要）。

1. 問題と解説の写真を入れる
2. AI が文字を読み取り、「意味のまとまり」「段落ごと」の2通りでブロックに分ける
3. 分からないブロックを選ぶと、省略された式変形・暗黙の知識・理由を補った「解説の解説」を出す

## 仕組み（すべて無料枠）

```
生徒のブラウザ ──► Cloudflare Pages（public/index.html）
                 └► /api/ai（functions/api/ai.js）──► Google Gemini API（無料枠）
```

- `public/index.html` … アプリ本体（1ファイル）
- `functions/api/ai.js` … APIキーを隠して Gemini に中継する小さなサーバー処理
- APIキーは Cloudflare の環境変数にだけ置き、リポジトリやブラウザには出さない

## 公開手順（初回だけ）

1. **Gemini の APIキーを作る**：https://aistudio.google.com で「Get API key」→ キーを作成（カード登録不要）
2. **Cloudflare Pages に接続**：Cloudflare ダッシュボード → Workers & Pages → 作成 → Pages → 「Git に接続」→ このリポジトリを選ぶ
   - フレームワーク：なし／ビルドコマンド：空欄／ビルド出力ディレクトリ：`public`
3. **環境変数を設定**：プロジェクトの Settings → Variables and Secrets
   | 名前 | 内容 | 必須 |
   |---|---|---|
   | `GEMINI_API_KEY` | 手順1のキー（種類は Secret） | ○ |
   | `CLASS_CODE` | 合言葉。設定すると知っている生徒だけ使える | 推奨 |
   | `GEMINI_MODEL` | モデル名（AI Studio の一覧からコピー）。既定は `gemini-flash-lite-latest` | 任意 |
4. 設定後に **再デプロイ**（Deployments → Retry deployment）。`https://<プロジェクト名>.pages.dev` を生徒に配る

以後は `main` に push するたびに自動で公開される。

## 注意

- 無料枠には1日・1分あたりの回数上限があり、プロジェクト全体（全生徒）で共有。超えると「上限に達しました」と表示され、翌日（太平洋時間0時）に回復する
- Gemini の無料枠では、送った内容が Google のサービス改善に使われることがある。写真に名前など個人情報を写さないよう案内する
- claude.ai 版（生徒が各自の claude.ai アカウントで使う版）も同じ `index.html` で動く：https://claude.ai/artifact/3wjY86DfNmM9xeHzb63PmA
