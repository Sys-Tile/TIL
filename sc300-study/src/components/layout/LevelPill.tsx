import { useProgressStore } from '@/store/useProgressStore';
import { getLevelInfo } from '@/lib/level';

export function LevelPill() {
  const xp = useProgressStore((s) => s.xp);
  const level = getLevelInfo(xp);
  return (
    <div className="hidden items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs sm:flex" title={`${xp} XP`}>
      <span className="font-semibold">Lv.{level.level}</span>
      <span className="opacity-90">{level.title}</span>
      <span className="tabular-nums opacity-75">{xp} XP</span>
    </div>
  );
}
