import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Category } from '@/types';
import { useChartTheme } from '@/hooks/useChartTheme';
import { CATEGORY_LABELS } from '@/lib/constants';
import { ChartTooltip } from './ChartTooltip';

export interface CategoryDatum {
  category: Category;
  accuracy: number;
  total: number;
}

export function CategoryChart({ data, height = 300 }: { data: CategoryDatum[]; height?: number }) {
  const t = useChartTheme();
  const rows = data.map((d) => ({ name: CATEGORY_LABELS[d.category], accuracy: d.total > 0 ? d.accuracy : 0 }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 24, left: 8, bottom: 0 }}>
        <CartesianGrid horizontal={false} stroke={t.grid} />
        <XAxis type="number" domain={[0, 100]} tick={{ fill: t.axis, fontSize: 11 }} tickLine={false} axisLine={{ stroke: t.grid }} tickFormatter={(v: number) => `${v}%`} />
        <YAxis type="category" dataKey="name" width={130} tick={{ fill: t.axis, fontSize: 11 }} tickLine={false} axisLine={false} />
        <Tooltip content={<ChartTooltip unit="%" />} cursor={{ fill: t.grid, opacity: 0.4 }} />
        <Bar dataKey="accuracy" name="正答率" fill={t.primary} radius={[0, 4, 4, 0]} maxBarSize={18} />
      </BarChart>
    </ResponsiveContainer>
  );
}
