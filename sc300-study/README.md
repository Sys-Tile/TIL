# SC-300 Study Hub

SC-300（Microsoft Identity and Access Administrator）合格のための学習 Web アプリです。
Graph PowerShell コマンド・Microsoft Graph 権限・Entra ID・PIM・条件付きアクセス・アクセスレビューを、
**試験対策 / 実務理解 / 反復学習** の 3 軸で学べます。

```bash
npm install
npm run dev            # http://localhost:5173
npm run build          # 型チェック + 本番ビルド
npm run lint           # ESLint (typescript-eslint strict)
npm run validate:data  # 問題 JSON の整合性チェック
```

---

## スマホ / Windows で使う

| 方法 | 対象 | オフライン | 備考 |
|---|---|---|---|
| **A. Web アプリをインストール (PWA)** | iPhone / Android / Windows | ○ | GitHub Pages で公開。ホーム画面・スタートメニューに追加 |
| **B. 単一 HTML ファイル** | Windows | ○ | `sc300-study.html` をダブルクリック。インストール不要 |
| C. 開発サーバー | Windows / Mac | — | Node.js 20.19+ または 22.12+ で `npm install && npm run dev` |

### A. GitHub Pages で公開してインストール

1. GitHub のリポジトリ **Settings → Pages → Build and deployment → Source** を **GitHub Actions** にする（初回のみ）
2. `sc300-study/` を push すると `.github/workflows/deploy-sc300.yml` が自動でビルド・公開
3. 公開 URL（`https://<owner>.github.io/<repo>/`）を開いてインストール
   - **iPhone (Safari)**: 共有ボタン → 「ホーム画面に追加」
   - **Android (Chrome)**: メニュー → 「アプリをインストール」
   - **Windows (Edge / Chrome)**: アドレスバー右の「アプリをインストール」アイコン

一度開けば全画面・問題データがキャッシュされ、機内モードでも学習できます。

### B. 単一 HTML（Windows）

```bash
npm run build:single   # → dist-single/sc300-study.html
```

公開サイトからも `https://<owner>.github.io/<repo>/sc300-study.html` でダウンロードできます。
Edge / Chrome でダブルクリックして開けば動作します（サーバー不要）。

### 注意

- 学習データは **端末・ブラウザ・起動方法ごとに別々** に保存されます（スマホの PWA と Windows の HTML 版は共有されません）。移行は「設定 → エクスポート / インポート」で行ってください。
- iPhone の Safari では、ホーム画面に追加せずに使うと、7 日間操作がないサイトのデータが削除されることがあります。**ホーム画面に追加して使ってください**（[WebKit Blog](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)）。

---

## 1. システム設計

| 層 | 役割 | 実装 |
|---|---|---|
| Data | 問題 134 問・フラッシュカード 42 枚 (JSON) | `src/data/*.json` → `lib/questions.ts` で実行時バリデーションして型付け |
| Domain | 出題・シャッフル・採点・レベル計算・日付 | `src/lib/*`（React 非依存の純粋関数） |
| State | 学習履歴・XP・テーマ | Zustand + `persist` → `lib/storage.ts`（安全な localStorage アダプタ） |
| Hooks | 画面ロジック | `useQuiz` / `useExam` / `useStudyStats` / `useTheme` / `useCountdown` / `useKeyboardChoices` / `useChartTheme` |
| UI | 再利用部品 + 機能別画面 | `components/ui` + `features/*`（ページ単位で lazy load） |

- **即時採点モード**（Graph / Permission / シナリオ / 比較 / ミックス / 苦手復習）は `useQuiz` を共有。
- **模試**は `useExam`：回答中は正誤非表示・見直しフラグ・タイマー・提出時一括採点。
- 出題時に**選択肢をシャッフル**し、位置の丸暗記を防ぎます。
- 回答はすべて `recordAnswer` を通り、XP・日別ログ・問題別統計（苦手判定）を同時に更新します。

## 2. ディレクトリ構成

```
src/
├── App.tsx / main.tsx / index.css
├── types/index.ts                 # ドメイン型（Strict）
├── data/questions.json            # 問題データ (134 問)
├── data/flashcards.json           # フラッシュカード (42 枚)
├── lib/                           # 純粋関数
│   ├── questions.ts  quiz.ts  level.ts  date.ts  storage.ts  constants.ts  cn.ts
├── store/
│   ├── useProgressStore.ts        # 学習進捗（persist）
│   └── useThemeStore.ts           # テーマ（persist）
├── hooks/                         # Custom Hooks
├── components/
│   ├── ui/                        # Button, Card, Badge, ChipGroup, ProgressBar, StatCard ...
│   └── layout/                    # AppLayout(Azure Portal 風), Sidebar, ThemeToggle, LevelPill
└── features/
    ├── dashboard/  quiz/  flashcards/  review/  stats/  exam/  settings/
scripts/validate-questions.mjs
```

## 3. データモデル

```ts
interface Question {
  id: string;                       // "GC-001" など
  category: Category;               // 8 カテゴリ
  type: 'command' | 'permission' | 'scenario' | 'comparison' | 'concept';
  difficulty: 'Easy' | 'Medium' | 'Hard';
  question: string;
  choices: [string, string, string, string];
  answer: number;                   // 0-3
  explanation: string;
  reference?: string;               // Microsoft Learn の出典 URL
  tags?: string[];
}
```

進捗 (`localStorage: sc300:progress`)

| キー | 内容 |
|---|---|
| `xp` | 累計経験値 |
| `attempts[]` | 回答履歴（最大 5000 件）— 正答率推移・分野別分析に使用 |
| `questionStats{id}` | 問題別の回答数・正解数・連続正解数 → **苦手判定**（誤答歴あり かつ 連続正解 < 2） |
| `daily{YYYY-MM-DD}` | 日別の回答数・正解数・XP → 今日の学習数・連続学習日数 |
| `examHistory[]` | 模試結果（分野別スコア含む、最大 50 件） |
| `flashcardKnown{id}` | フラッシュカード習得状況 |

## 4. 問題データの内訳（134 問）

| カテゴリ | 問題数 | | タイプ | 問題数 |
|---|---|---|---|---|
| Graph Commands | 25 | | command | 35 |
| Permissions | 21 | | concept | 40 |
| PIM | 15 | | comparison（頻出比較） | 28 |
| Conditional Access | 17 | | scenario | 19 |
| Access Reviews | 15 | | permission | 12 |
| Service Principals | 13 | | | |
| Application Registrations | 12 | | 難易度 Easy / Medium / Hard | 28 / 75 / 31 |
| Role Management | 16 | | | |

頻出比較（Application vs Service Principal / Delegated vs Application / RBAC vs PIM /
Security Group vs Microsoft 365 Group / Authentication vs Authorization）は問題文に【A vs B】と明記しています。

## 5. レベル / XP

| Lv | 称号 | 必要 XP |
|---|---|---|
| 1 | Graph Beginner | 0 |
| 2 | Identity Operator | 300 |
| 3 | Entra Specialist | 900 |
| 4 | SC-300 Ready | 1800 |
| 5 | Identity Architect | 3200 |

正解 Easy +10 / Medium +15 / Hard +25、不正解でも +2〜5（継続を評価）。模試完了 +50、合格 +100、苦手克服 +5、カード評価 +2。

## 6. 模試

- 20 問 / 30 分、40 問 / 60 分、60 問 / 100 分。8 分野からラウンドロビンで均等に出題。
- 合格判定は正答率 70% 以上。本番は 1000 点満点中 700 点で合格ですが、スケールスコアのため素点の割合とは一致しません
  （[Microsoft Learn: Exam scoring](https://learn.microsoft.com/en-us/credentials/certifications/exam-scoring-reports)）。

## 7. ダークモード

`tailwind.config.js` の `darkMode: 'class'`。`useThemeStore`（light / dark / system）を `useTheme` が `<html class="dark">` に反映し、
`system` は `prefers-color-scheme` に追従します。`index.html` のインラインスクリプトで描画前に適用し、ちらつきを防いでいます。
配色: Light = White / Gray / Azure Blue (#0078D4)、Dark = #0F172A / #1E293B / #38BDF8。

## 注意

解説の出典は Microsoft Learn へのリンクです。Entra / Graph の仕様（権限名・ライセンス要件・コマンド名）は更新されるため、
受験前に [SC-300 Study Guide](https://learn.microsoft.com/en-us/credentials/certifications/resources/study-guides/sc-300) で最新範囲を確認してください。
本アプリは Microsoft の公式製品ではありません。
