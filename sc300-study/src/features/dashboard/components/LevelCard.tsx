import type { LevelInfo } from '@/types';
import { Card, ProgressBar } from '@/components/ui';
import { LEVELS } from '@/lib/level';
import { cn } from '@/lib/cn';

export function LevelCard({ level, xp }: { level: LevelInfo; xp: number }) {
  return (
    <Card title="レベル">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Level {level.level}</p>
          <p className="text-xl font-semibold text-azure-700 dark:text-night-accent">{level.title}</p>
        </div>
        <p className="text-sm tabular-nums text-slate-600 dark:text-slate-300">
          {xp} XP{level.nextXp !== null && <span className="text-slate-400"> / {level.nextXp}</span>}
        </p>
      </div>
      <ProgressBar className="mt-3" value={level.progress} label="次のレベルまで" />
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
        {level.nextXp === null ? '最高レベルに到達しました 🎉' : `次のレベルまで ${level.nextXp - xp} XP`}
      </p>
      <ol className="mt-4 grid grid-cols-5 gap-1 text-center text-[10px] leading-tight">
        {LEVELS.map((lv) => (
          <li
            key={lv.level}
            className={cn(
              'rounded px-1 py-1.5',
              lv.level <= level.level
                ? 'bg-azure-100 font-semibold text-azure-800 dark:bg-sky-400/15 dark:text-night-accent'
                : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500',
            )}
            title={`${lv.minXp} XP`}
          >
            Lv{lv.level}
            <br />
            <span className="hidden sm:inline">{lv.title}</span>
          </li>
        ))}
      </ol>
    </Card>
  );
}
