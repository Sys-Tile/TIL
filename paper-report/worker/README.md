# 変更用 Worker（パスワードでキーワード変更・手動実行）

Web アプリから、登録した人だけが「名前＋パスワード」でキーワード変更とレポートの手動作成をできるようにする、小さな Cloudflare Worker です。
GitHub のトークンはこの Worker の Secret にだけ保存し、利用者には渡しません。利用者は GitHub アカウントがなくても使えます。

```
iPhone の Web アプリ ──(名前・パスワード)──▶ Cloudflare Worker ──(トークン)──▶ GitHub
                                              ├ パスワード照合（PBKDF2 ハッシュ）
                                              └ 失敗5回で15分ロック（名前ごと・IP ごと）
```

- 変更できるのは `theme`・`keywords`・`top_n` だけです（重みや期間などは変更できません）
- コミットメッセージに変更した人の名前が残ります（例: `Update paper report keywords (by Lu)`）。リポジトリが公開なので、名前は公開されてもよいものにしてください
- Cloudflare Workers の無料プランで動きます

## セットアップ手順（すべてブラウザで完結します）

### 1. GitHub のトークンを作る

1. GitHub → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token
2. Repository access: **Only select repositories** → `Sys-Tile/TIL`
3. Permissions → Repository permissions:
   - **Contents: Read and write**
   - **Actions: Read and write**
4. 有効期限を決めて作成し、表示されたトークンを控えます（この画面を閉じると二度と見られません）

### 2. 許可する人のパスワード文字列を作る

1. https://sys-tile.github.io/TIL/paper-report/hash.html を開きます
2. 名前とパスワード（12文字以上）を入れて「この人を追加」。人数分くり返します
3. 「USERS に貼り付ける内容」をコピーします
   （パスワードはブラウザ内で計算するだけで、どこにも送信されません）

### 3. Cloudflare で Worker を作る

1. https://dash.cloudflare.com/ で無料アカウントを作り、ログインします
2. **Workers & Pages** → **Create** → **Create Worker**（Hello World のテンプレートで可）
3. 名前を `paper-report` にして Deploy
4. **Edit code** を開き、中身をすべて消して [`worker.js`](./worker.js) の内容を貼り付け、**Deploy**

### 4. 試行回数の記録先（KV）を作ってつなぐ

1. **Storage & Databases** → **Workers KV** → **Create** で、名前 `paper-report-attempts` の KV を作ります
2. 作成した Worker → **Settings** → **Bindings** → **Add** → **KV namespace**
   - Variable name: **`ATTEMPTS`**
   - KV namespace: `paper-report-attempts`

### 5. Secret と変数を登録する

Worker → **Settings** → **Variables and Secrets** → **Add**

| 種類 | 名前 | 値 |
|---|---|---|
| Secret | `GITHUB_TOKEN` | 手順1のトークン |
| Secret | `USERS` | 手順2でコピーした文字列 |
| Text | `ALLOWED_ORIGIN` | `https://sys-tile.github.io` |
| Text | `REPO` | `Sys-Tile/TIL` |

保存すると自動で再デプロイされます。

### 6. Web アプリに Worker の URL を入れる

Worker の URL（例: `https://paper-report.あなたのサブドメイン.workers.dev`）を、
Web アプリの 設定 →「接続先（通常は変更不要）」→「変更用サーバーのURL」に入れて保存します。
現在の URL `https://paper-report.sys-tile.workers.dev` はアプリに組み込み済みなので、各端末での入力は不要です。

## 人を追加・削除するとき

ハッシュから元のパスワードは戻せないため、`hash.html` で **全員分を作り直して** `USERS` を上書きしてください。
特定の人を止めたいときは、その人を除いて作り直すだけです。

## 弱点（理解した上でお使いください）

- パスワード方式なので、パスワードが漏れればその人として変更できます。人ごとに別のパスワードにし、漏れたらその人だけ作り直してください
- 試行回数の記録（KV）は反映に最大1分ほどかかることがあり、短時間に大量に試されるとロック前に5回を少し超えることがあります
- 他人の名前でわざと失敗を重ねると、その人を15分ロックできてしまいます（いたずら対策としての限界です）
- トークンは Cloudflare に預けることになります。権限は TIL だけ・Contents と Actions だけに絞ってください
