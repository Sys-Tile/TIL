import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useChartTheme } from '@/hooks/useChartTheme';
import { ChartTooltip } from './ChartTooltip';

export function DailyChart({ data }: { data: { date: string; answered: number }[] }) {
  const t = useChartTheme();
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={t.grid} />
        <XAxis dataKey="date" tick={{ fill: t.axis, fontSize: 11 }} tickLine={false} axisLine={{ stroke: t.grid }} interval="preserveStartEnd" />
        <YAxis allowDecimals={false} tick={{ fill: t.axis, fontSize: 11 }} tickLine={false} axisLine={false} />
        <Tooltip content={<ChartTooltip unit=" 問" />} cursor={{ fill: t.grid, opacity: 0.4 }} />
        <Bar dataKey="answered" name="回答数" fill={t.primary} radius={[4, 4, 0, 0]} maxBarSize={28} />
      </BarChart>
    </ResponsiveContainer>
  );
}
