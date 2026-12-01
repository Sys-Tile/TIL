import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useChartTheme } from '@/hooks/useChartTheme';
import { EXAM_PASS_PERCENT } from '@/lib/constants';
import { ChartTooltip } from './ChartTooltip';

export function AccuracyTrendChart({ data }: { data: { n: number; accuracy: number }[] }) {
  const t = useChartTheme();
  return (
    <ResponsiveContainer width="100%" height={240}>
      <LineChart data={data} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={t.grid} />
        <XAxis dataKey="n" tick={{ fill: t.axis, fontSize: 11 }} tickLine={false} axisLine={{ stroke: t.grid }} tickFormatter={(v: number) => `${v}問`} />
        <YAxis domain={[0, 100]} tick={{ fill: t.axis, fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={(v: number) => `${v}%`} />
        <ReferenceLine y={EXAM_PASS_PERCENT} stroke={t.reference} strokeDasharray="4 4" label={{ value: `目標 ${EXAM_PASS_PERCENT}%`, fill: t.axis, fontSize: 10, position: 'insideTopRight' }} />
        <Tooltip content={<ChartTooltip unit="%" />} labelFormatter={(v) => `${String(v)} 問目まで`} />
        <Line type="monotone" dataKey="accuracy" name="直近20問の正答率" stroke={t.primary} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: t.tooltipBg }} activeDot={{ r: 5 }} />
      </LineChart>
    </ResponsiveContainer>
  );
}
