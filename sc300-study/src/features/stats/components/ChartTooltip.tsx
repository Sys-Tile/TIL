import type { TooltipProps } from 'recharts';
import { useChartTheme } from '@/hooks/useChartTheme';

/** 値はテキスト色で表示し、系列色はマーカーのみに使う */
export function ChartTooltip({ active, payload, label, unit = '' }: TooltipProps<number, string> & { unit?: string }) {
  const theme = useChartTheme();
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-md border px-3 py-2 text-xs shadow-lg" style={{ background: theme.tooltipBg, borderColor: theme.tooltipBorder, color: theme.text }}>
      <p className="mb-1 font-semibold">{label}</p>
      {payload.map((p) => (
        <p key={String(p.dataKey)} className="flex items-center gap-2">
          <span className="inline-block h-2 w-2 rounded-full" style={{ background: p.color }} />
          <span>{p.name}</span>
          <span className="ml-auto pl-3 font-semibold tabular-nums">
            {p.value ?? '—'}
            {unit}
          </span>
        </p>
      ))}
    </div>
  );
}
