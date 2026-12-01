import { useRef, useState } from 'react';
import type { ThemeMode } from '@/types';
import { Button, Card, ChipGroup, PageHeader } from '@/components/ui';
import { useTheme } from '@/hooks/useTheme';
import { exportStorage, importStorage } from '@/lib/storage';
import { useProgressStore } from '@/store/useProgressStore';
import { LEVELS, XP_BONUS, XP_TABLE } from '@/lib/level';

const THEME_LABELS: Record<ThemeMode, string> = { light: '☀️ ライト', dark: '🌙 ダーク', system: '💻 システム' };

export default function SettingsPage() {
  const { mode, setMode } = useTheme();
  const resetProgress = useProgressStore((s) => s.resetProgress);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleExport = () => {
    const blob = new Blob([exportStorage()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sc300-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (file: File) => {
    const ok = importStorage(await file.text());
    if (ok) {
      await useProgressStore.persist.rehydrate();
      setMessage('学習データを復元しました。');
    } else {
      setMessage('ファイルの読み込みに失敗しました。');
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title="⚙️ 設定" />

      <Card title="テーマ">
        <ChipGroup<ThemeMode> ariaLabel="テーマ" single options={['light', 'dark', 'system']} value={[mode]} onChange={(v) => setMode(v[0] ?? 'system')} renderLabel={(m) => THEME_LABELS[m]} />
      </Card>

      <Card title="学習データ (localStorage)">
        <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">
          学習履歴はこのブラウザにのみ保存されます。別の端末へ移す場合はエクスポート / インポートを使ってください。
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={handleExport}>
            ⬇ エクスポート
          </Button>
          <Button variant="secondary" onClick={() => fileRef.current?.click()}>
            ⬆ インポート
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleImport(file);
              e.target.value = '';
            }}
          />
          {confirmReset ? (
            <>
              <Button
                variant="danger"
                onClick={() => {
                  resetProgress();
                  setConfirmReset(false);
                  setMessage('学習データをリセットしました。');
                }}
              >
                本当にリセットする
              </Button>
              <Button variant="ghost" onClick={() => setConfirmReset(false)}>
                キャンセル
              </Button>
            </>
          ) : (
            <Button variant="danger" onClick={() => setConfirmReset(true)}>
              🗑 リセット
            </Button>
          )}
        </div>
        {message && (
          <p className="mt-3 text-sm text-azure-700 dark:text-night-accent" role="status">
            {message}
          </p>
        )}
      </Card>

      <Card title="経験値 (XP) システム">
        <div className="grid gap-4 sm:grid-cols-2">
          <table className="text-sm">
            <thead className="text-left text-xs text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-1 font-medium">難易度</th>
                <th className="py-1 text-right font-medium">正解</th>
                <th className="py-1 text-right font-medium">不正解</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(XP_TABLE).map(([d, xp]) => (
                <tr key={d}>
                  <td className="py-1">{d}</td>
                  <td className="py-1 text-right tabular-nums">+{xp.correct}</td>
                  <td className="py-1 text-right tabular-nums">+{xp.wrong}</td>
                </tr>
              ))}
              <tr>
                <td className="py-1" colSpan={2}>模試完了 / 合格</td>
                <td className="py-1 text-right tabular-nums">
                  +{XP_BONUS.examComplete} / +{XP_BONUS.examPassed}
                </td>
              </tr>
              <tr>
                <td className="py-1" colSpan={2}>苦手克服 / カード評価</td>
                <td className="py-1 text-right tabular-nums">
                  +{XP_BONUS.reviewCleared} / +{XP_BONUS.flashcardReviewed}
                </td>
              </tr>
            </tbody>
          </table>
          <ol className="space-y-1 text-sm">
            {LEVELS.map((lv) => (
              <li key={lv.level} className="flex justify-between">
                <span>
                  Lv.{lv.level} {lv.title}
                </span>
                <span className="tabular-nums text-slate-500 dark:text-slate-400">{lv.minXp} XP〜</span>
              </li>
            ))}
          </ol>
        </div>
      </Card>

      <Card title="このアプリについて">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          問題の解説には Microsoft Learn の出典リンクを付けています。Microsoft Entra / Graph の仕様は頻繁に更新されるため、受験前に必ず最新ドキュメントで確認してください。本アプリは Microsoft の公式製品ではありません。
        </p>
      </Card>
    </div>
  );
}
