# 論文収集・要約レポート（大気汚染）

設定したキーワードに関連する査読済み論文を毎月集め、上位10本を日本語で要約し、全体のトレンドレポートを作ります。
処理は GitHub Actions で動き、結果はこのリポジトリの `paper-report/reports/` に保存されます。iPhone アプリはそれを読むだけなので、サーバーは不要です。

```
GitHub Actions（毎月1日 9:00 JST）
  ├─ PubMed（E-utilities） ┐
  ├─ OpenAlex              ┴→ 重複除去・既出除外 → スコア付け → 上位10本
  ├─ Claude Haiku 5.5 で要約・翻訳、ヒット全件の集計からトレンド分析
  └─ reports/YYYY-MM.json / .md をコミット
iPhone アプリ（SwiftUI）
  └─ GitHub API で reports/ を読む・config.json のキーワードを編集・手動実行
```

## 選定ルール

- **査読済みのみ**: PubMed は `journal article[pt]` を必須にし、プレプリント・撤回・訂正・コメント・論説・レターを除外。OpenAlex は `type:article` かつ掲載先が `journal` のものに絞り、撤回論文とプレプリントサーバー名を除外します。
- **スコア** = 新しさ×0.5 ＋ キーワード関連度×0.3 ＋ 引用数×0.2（`config.json` の `weights` で変更可）
  - 新しさ: 対象期間（既定35日）の中で新しいほど高い
  - キーワード関連度: タイトル一致は2点、アブストラクト・MeSH一致は1点
  - 引用数: OpenAlex の被引用数（対数）
- **候補の取り方**: 対象期間（既定35日）全体から関連度順に、各ソース最大500件を取得します（新着順だと直近数日に偏るため）。
- **テーマ外の除外**: キーワードがタイトルか MeSH・著者キーワードに含まれる、またはアブストラクトに2回以上出る論文だけを選びます。研究計画（プロトコル）論文も除外します。
- **検索条件（AND / OR）**: `keywords` は「いずれかを含む（OR）」、`required_keywords` は「必ず含む（AND）」です。
  例: `keywords: ["6PPDQ", "tire wear"]`, `required_keywords: ["liver"]` → `(6PPDQ OR tire wear) AND liver`
- **研究の種類**: `study_type: {"type": "animal" | "human" | "in_vitro", "mode": "only" | "prefer" | "exclude"}`。
  `only` は検索式に種類の語（PubMed は `animals[mh:noexp]` など）を足した上で判定で絞り込み、`prefer` はスコアに `weights.study_type`（既定0.3）を加点、`exclude` は当てはまる論文を外します。
  判定は MeSH とタイトル・アブストラクトの語による推定で、取りこぼし・誤判定があります。
- **検索期間**: 既定は「直近 `lookback_days` 日」。`date_from` / `date_to`（YYYY-MM-DD）を入れると、手動の取り直しのときだけその期間で `reports/range_<開始>_<終了>.json` を別に作ります（既出の論文も対象、`seen.json` は更新しません）。毎月の自動実行は常に直近の日数で作ります。
- **一覧**: 各レポートの `hits` に、取り込んだ論文（条件に合うもの → 弱く一致して要約対象から外したもの、最大500件、アブストラクトなし）を保存し、アプリの「一覧」タブで見られます。
- 過去のレポートで紹介した論文（`reports/seen.json`）は再掲しません。
- トレンドレポートは、ヒット全件の集計（キーワード別件数、国・掲載誌・キーワードの上位。PubMed の件数検索と OpenAlex の `group_by` を使用）と、関連度上位サンプルの頻出用語、前月比をもとに作ります。

## セットアップ

1. リポジトリの **Settings → Secrets and variables → Actions** に `ANTHROPIC_API_KEY` を登録します。
   任意で `OPENALEX_API_KEY`（無料、[OpenAlex](https://openalex.org/) で取得）と `NCBI_API_KEY` も登録できます。
2. **Actions → Monthly paper report → Run workflow** で一度手動実行して、`reports/` にレポートができることを確認します。
3. スケジュール実行は **既定ブランチ** にあるワークフローだけが動きます。この変更が既定ブランチに入っている必要があります。

オフラインテスト（ネットワーク・Claude 不要。PR のたびに GitHub Actions でも動きます）:

```bash
cd paper-report
python -m unittest discover -s tests
node --test tests/worker.test.mjs tests/worker-security.test.mjs
```

依存パッケージは `requirements.in` に範囲を書き、`requirements.txt` に版とハッシュを固定しています。更新するとき:

```bash
cd paper-report
uv pip compile requirements.in --upgrade --generate-hashes --python-version 3.12 --python-platform linux -o requirements.txt
```

ローカルで試すとき:

```bash
cd paper-report
pip install -r requirements.txt
python scripts/collect.py --no-llm      # Claude を呼ばずに収集・選定だけ
ANTHROPIC_API_KEY=... python scripts/collect.py
```

## 費用の目安

Claude Haiku 5.5（入力 $0.10 / 出力 $0.50 per 1M tokens）で、1回あたり入力 約3〜5万トークン、出力 約1万トークン程度の想定です。月数セント程度に収まる見込みですが、実際の使用量は各レポートの `usage` に記録されます。

## iPhone で読む（Web アプリ）

`paper-report/web/` の Web アプリを GitHub Pages で公開しています（SC-300 アプリと同じ Pages に `/paper-report/` として同梱）。

1. iPhone の Safari で https://sys-tile.github.io/TIL/paper-report/ を開きます。
2. 共有ボタン →「ホーム画面に追加」で、アプリのように全画面で使えます。
3. レポートは開くたびにこのリポジトリから最新を読み込みます。オフライン時は前回のデータを表示します。
4. 論文カード・論文詳細・一覧の ☆ でお気に入りに追加でき、画面上部の ★ からお気に入りの一覧を見返せます。お気に入りはその端末のブラウザに保存され、端末どうしでは共有されません。
5. キーワードの変更と「今すぐ作成」は、登録された人だけが名前とパスワードで行えます。GitHub のトークンは利用者に渡さず、小さな Cloudflare Worker が持ちます。設定方法は [worker/README.md](./worker/README.md) を参照してください。

## iPhone アプリ（ネイティブ版・Mac が必要）

> ネイティブ版はまだ GitHub トークン方式のままです。通常は上の Web アプリをお使いください。

`ios/` に SwiftUI のソースがあります（iOS 17 以上）。

1. Mac に Xcode と [XcodeGen](https://github.com/yonaskolb/XcodeGen) を入れ、`cd paper-report/ios && xcodegen` で `PaperReport.xcodeproj` を作ります。
2. Xcode でプロジェクトを開き、Signing でご自身の Apple ID のチームを選んで、iPhone を接続して実行します。
   無料の Apple ID の場合、アプリは7日ごとに再インストールが必要です。Apple Developer Program（年額）なら1年有効です。
3. アプリの設定画面で、オーナー `Sys-Tile`・リポジトリ `TIL` を確認します。キーワードの変更と「今すぐ作成」を使うには、
   このリポジトリだけに **Contents: Read and write** と **Actions: Read and write** を付けた Fine-grained token を登録してください。

### 画面

- レポート一覧（月ごと）
- レポート詳細: 「論文」（日本語タイトル・要約・主な知見・方法・意義・元URL）／「トレンド」／「集計」（キーワード別件数のグラフなど）
- 設定: リポジトリ、トークン、テーマ・キーワード・本数の編集、手動実行

## 注意

- このリポジトリは公開リポジトリなので、レポートとキーワードは誰でも見られます。非公開にしたい場合はリポジトリを private にし、アプリにトークンを登録すれば読めます。
- 要約はアブストラクトだけをもとにした機械要約です。重要な判断には必ず原文を確認してください。
- 「査読済み」の判定は掲載先の種別による近似です。OpenAlex には査読の有無そのものを示す項目がないため、まれに査読のない雑誌記事が混じる可能性があります。
