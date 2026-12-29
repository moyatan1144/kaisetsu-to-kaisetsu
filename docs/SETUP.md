# 公開の手順（コマンド不要版）

一ア当九（photo-quiz-app）の `docs/SETUP.md` と同じ流れです。ブラウザで設定するだけで、公開は GitHub Actions が自動で行います。
Firebase のプロジェクトは一ア当九とは**別に新しく作ります**（アカウントとデータは別々）。

| 値 | 置き場所 | 秘密？ |
|---|---|---|
| Firebase ウェブ設定・reCAPTCHA のサイトキー | `.env.production`（リポジトリにコミット） | いいえ（アプリに埋め込まれて公開される値） |
| サービスアカウント JSON | GitHub Secrets `FIREBASE_SERVICE_ACCOUNT` | **はい** |

秘密の値はチャットやファイルに貼らず、決まった場所にだけ入れてください。
GitHub の場合は **Settings → Secrets and variables → Actions → New repository secret** です。

## ステップ1：Firebase プロジェクト
1. https://console.firebase.google.com →「プロジェクトを作成」（名前の例：`kaisetsu-kaisetsu`。Google アナリティクスはオフで可）
2. **構築 → Authentication →「始める」** → ログイン方法で **メール/パスワード** と **Google** を有効化
3. **構築 → Firestore Database →「データベースの作成」** → ロケーション `asia-northeast1 (Tokyo)` → 本番環境モード
4. **プロジェクトの概要の横の⚙ → プロジェクトの設定 → 全般 → マイアプリ → ウェブ(</>)** でアプリを登録（Hosting のチェックは不要）
   → 表示される `firebaseConfig` の中身を Claude に渡す → `.env.production` に入れます（公開される値なのでチャットに貼って大丈夫）

## ステップ2：デプロイ用の鍵
1. 設定画面の **サービスアカウント →「新しい秘密鍵を生成」** → JSON ファイルがダウンロードされる
2. その JSON をテキストエディタで開き、中身全部を GitHub Secrets の `FIREBASE_SERVICE_ACCOUNT` に貼る（**チャットには貼らない**）
3. https://console.cloud.google.com/iam-admin/iam （同じプロジェクトを選択）で
   `firebase-adminsdk-…@…iam.gserviceaccount.com` の行の鉛筆 →「別のロールを追加」→ **Firebase 管理者**（Firebase Admin）→ 保存
4. ダウンロードした JSON はパソコンから削除してよい（必要になれば再発行できる）

## ステップ3：AI（家計アプリと同じ方式）
AI のキーはブラウザに出さず、Firebase が中継します（Firebase AI Logic）。他人のサイトから使われないよう、App Check で「このアプリからの呼び出し」だけを通します。

1. Firebase コンソール → 左のメニュー **「AI Logic」**（「構築」や「AI」の中）→「始める」→ **Gemini Developer API** を選ぶ（料金プランの変更は不要）
2. https://console.cloud.google.com/security/recaptcha?project=<プロジェクトID> で reCAPTCHA Enterprise のキーを作る（家計アプリと同じ方式。シークレットキーは要らない）
   - 「キーを作成」→ 種類は **ウェブ**、ドメインに `<プロジェクトID>.web.app` と `<プロジェクトID>.firebaseapp.com`、チャレンジ（チェックボックス）はオフ
   - できた **キー ID**（`6L…`）→ Claude に渡す（`.env.production` の `VITE_RECAPTCHA_SITE_KEY` に入れます。公開されても大丈夫）
3. Firebase コンソール → **App Check** →「アプリ」タブ → ウェブアプリを選ぶ → **reCAPTCHA Enterprise** を選び、キー ID を貼って保存
4. 「API」タブで **Firebase AI Logic** が「適用」になっていることを確認

## ステップ3.5：iPhone のホーム画面アプリで Google ログインできるようにする
iPhone は別の住所どうしの情報のやりとりを止めるため、ログインの経由先（`authDomain`）をアプリと同じ住所 `<プロジェクトID>.web.app` にしている。そのために Google 側で許可を足す。
1. https://console.cloud.google.com/apis/credentials?project=<プロジェクトID> →「Web client (auto created by Google Service)」
2. 承認済みの JavaScript 生成元に `https://<プロジェクトID>.web.app`、承認済みのリダイレクト URI に `https://<プロジェクトID>.web.app/__/auth/handler` を足して保存（`firebaseapp.com` の行は残す）
3. そのあとで `.env.production` の `VITE_FIREBASE_AUTH_DOMAIN` を `<プロジェクトID>.web.app` にする（順番が逆だと、どの端末でも Google ログインができなくなる）

## ステップ4：公開
- `.env.production` に値が入って `main` に push されると、自動でデプロイされる（GitHub の Actions →「アプリのデプロイ」で進み具合が見られる）
- 公開URL：`https://<プロジェクトID>.web.app`

## ステップ5：管理者・教室・生徒
1. **管理者**（教室を作る大元）：`https://<プロジェクトID>.web.app/owner` を開いて、Google かメールでログイン
   →「管理者として登録されていません」と出たら、GitHub の Actions →「**管理者を登録する**」→ Run workflow → そのメールアドレスを入れて実行
   → `/owner` を開き直すと「教室の一覧」が出る
2. 管理者が **教室を作る** → 教室を開いて「アカウント」タブに3つのコードが出る
   - 教室用コード：教室のアカウント（生徒の記録を見る＋コードの作り直し）
   - 講師用コード：講師（見るだけ）
   - 生徒用コード：生徒
3. **教室**：`/classroom` →「はじめての人」→ 教室用コード（講師は講師用コード）と名前 → Google かメールで登録
4. **生徒**：`/` →「はじめての人」→ 生徒用コードと名前 → Google かメールで登録

## 入口（URL）— ログインはそれぞれ別
- 生徒用：`https://<プロジェクトID>.web.app/`
- 教室用：`https://<プロジェクトID>.web.app/classroom`
- 管理者用：`https://<プロジェクトID>.web.app/owner`

## ステップ6：以前の公開版（Render）を止める
新しい公開版で生徒が使えることを確かめたら、https://dashboard.render.com で `kaisetsu-to-kaisetsu` のサービスを開き、Settings → 一番下の「Delete Web Service」で消す。

## うまくいかないとき
| 症状 | 原因と対処 |
|---|---|
| Google でログインすると「unauthorized-domain」 | Authentication → 設定 → 承認済みドメイン に公開ドメインがあるか確認（`*.web.app` は最初から入っている） |
| 「このログイン方法はまだ使えるようになっていません」 | ステップ1の2（メール/パスワードと Google の有効化）が済んでいない |
| 「AIがまだ使えるようになっていません」 | ステップ3の1（AI Logic を始める）が済んでいない |
| 「AIを使う許可が確認できませんでした」 | App Check の設定（ステップ3の2〜4）。キーのドメインに公開URLが入っているか、キーの種類（Enterprise / v3）が `.env.production` の `VITE_RECAPTCHA_PROVIDER` と合っているか |
| 「AIの無料枠の今日の上限に達しました」 | Gemini の無料枠（モデルごとに1日の回数）。日本時間の16〜17時ごろに戻る。生徒が増えたら有料に切り替える（アプリの作り替えは不要） |
| デプロイが「.env.production に VITE_FIREBASE_PROJECT_ID がありません」で止まる | ステップ1の4の値がまだ入っていない |
