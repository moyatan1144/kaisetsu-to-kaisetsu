# 解説の解説 — 作業ルール

## 公開先
- 配布は claude.ai のアーティファクト（AIは `sample` 機能で、各生徒の claude.ai アカウントの無料枠で動く。APIキー・課金なし）
- アーティファクト slug: `17d6a7ae-6b6c-4a48-b827-50b167e7e739`
- 公開URL: https://claude.ai/artifact/3wjY86DfNmM9xeHzb63PmA
- 宣言済み capability: `{"sample": {"images": true}}`（publish で消えないが、変更時は declare_capabilities で全体を渡し直す）

## 変更のたびにやること（このリポジトリが正本）
1. `index.html` を編集する
2. `CHANGELOG.md` の先頭に日付と変更内容を追記する（何を・なぜ）
3. コミットして `main` に push する
4. claude-artifacts の `publish_files` で `index.html` を上の slug に再公開する（base_version は get_artifact で取得）
5. 公開URLの版とコミットが一致していることを CHANGELOG に残す

## 方針
- 1ファイル完結（`index.html`）。外部読み込みは cdnjs の KaTeX のみ
- AIの出力は必ずエスケープしてから表示する（自前の簡易 Markdown + KaTeX auto-render）
- 写真はブラウザ内でのみ扱い、保存しない。結果は localStorage のみ
