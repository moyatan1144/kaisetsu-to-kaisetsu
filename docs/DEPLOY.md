# 公開版の作り方(無料)

質問解説アプリと同じく、Render の無料プランで動かす。データベースは使わない。

| 役わり | サービス | 無料プランの主な制限 |
| --- | --- | --- |
| アプリを動かす | Render(Web Service / Free) | 15分アクセスがないと寝る(次の表示に1分ほど)。メモリ 512MB |
| AI | Google Gemini API(無料枠) | モデルごとに1日の回数の上限あり(解説用の gemini-3.5-flash は1日20回、軽いモデルはもっと多い)。上限に当たると自動で軽いモデルに切り替える |

## 1. Gemini の APIキー

1. https://aistudio.google.com/apikey で「Create API key」
2. **質問解説アプリとは別の「プロジェクト」で作る**(無料枠はプロジェクトごと。同じプロジェクトだと2つのアプリで回数を取り合う)
3. パソコンの `.env` に `GEMINI_API_KEY="…"` と書き、`npm run ai:check` で使えるモデル名を確かめる

## 2. Render(アプリ)

1. https://render.com に GitHub アカウントでログイン
2. 「New」→「Blueprint」→ GitHub のリポジトリ `kaisetsu-to-kaisetsu` を選ぶ
3. `render.yaml` の内容で作られる。入力を求められる値を入れる:
   - GEMINI_API_KEY(1 で作ったキー)
   - CLASS_CODE: 生徒に伝える合言葉
4. 組み立て(数分)が終わると公開される。`https://kaisetsu-to-kaisetsu.onrender.com` を開き、合言葉を入れて写真で試す

## 生徒への配り方

合言葉入りのリンクを配る。生徒は開くだけで、合言葉を入力しなくてよい(端末に保存され、アドレスからは消える)。

```
https://kaisetsu-to-kaisetsu.onrender.com/?k=合言葉
```

合言葉を変えたら(Render の CLASS_CODE を変更)、新しいリンクを配り直す。

## うまく動かないとき

- 画面のエラーに `(400: …)` のような番号と説明が出る。番号と説明をそのまま Claude に伝える
- Render の画面 → サービス →「Logs」に `[split] … で失敗:` などの詳しい記録が出る
- `(400: User location is not supported for the API use.)` → Render のサーバーの場所を Google が断っている。シンガポールで起きたので Oregon にした。場所はあとから変えられないため、サービスを消して Blueprint から作り直す
- `(400: User location is not supported for the API use.)` → Render のサーバーの場所を Google が断っている。シンガポールで起きたので Oregon にした。
  場所はあとから変えられないため、サービスを消して Blueprint から作り直す

以後は `main` に push するたびに自動で公開版が更新される。

## 注意

- Gemini の無料枠では、送った内容が Google のサービス改善に使われることがある。生徒には写真に名前などを写さないよう伝える(画面にも注意書きあり)
- 生徒が増えて無料枠が足りなくなったら、Google AI Studio で有料に切り替えればよい(アプリ側の変更は不要)
