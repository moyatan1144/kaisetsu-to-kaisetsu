# 解説の解説 — 作業ルール

## 公開先
- 本番は Cloudflare Pages（`main` への push で自動公開）。生徒はアカウント不要
  - `public/` が静的サイト、`functions/api/ai.js` が Gemini API への中継（APIキーは Cloudflare の環境変数 `GEMINI_API_KEY`）
  - 無料枠前提：Pages Functions は無料プランの CPU 10ms 制限があるので、中継で本文を解析・加工しない
- 予備として claude.ai アーティファクト版も維持（同じ `index.html`。`/api/ai` が無いと claude.ai の `sample` 機能に切り替わる）
- アーティファクト slug: `17d6a7ae-6b6c-4a48-b827-50b167e7e739`
- 公開URL: https://claude.ai/artifact/3wjY86DfNmM9xeHzb63PmA
- 宣言済み capability: `{"sample": {"images": true}}`（publish で消えないが、変更時は declare_capabilities で全体を渡し直す）

## 変更のたびにやること（このリポジトリが正本）
1. `public/index.html`（必要なら `functions/api/ai.js`）を編集する
2. `CHANGELOG.md` の先頭に日付と変更内容を追記する（何を・なぜ）
3. コミットして `main` に push する
4. claude-artifacts の `publish_files` で `public/index.html` を `index.html` として上の slug に再公開する（base_version は get_artifact で取得）
5. 公開URLの版とコミットが一致していることを CHANGELOG に残す

## 方針
- ページは1ファイル完結（`public/index.html`）。外部読み込みは cdnjs の KaTeX のみ
- AI呼び出しは `ai.json()` / `ai.chat()` のアダプタ経由（Gemini と claude.ai の両対応）。プロンプトは共通
- AIの出力は必ずエスケープしてから表示する（自前の簡易 Markdown + KaTeX auto-render）
- 写真はAIに送るだけで保存しない。結果は localStorage のみ
