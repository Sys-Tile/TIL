import { useTheme } from './useTheme';

/** Recharts 用のテーマ色（ライト/ダークで個別に選定） */
export function useChartTheme() {
  const { isDark } = useTheme();
  return isDark
    ? { primary: '#38BDF8', grid: '#334155', axis: '#94A3B8', reference: '#64748B', tooltipBg: '#1E293B', tooltipBorder: '#334155', text: '#F1F5F9' }
    : { primary: '#0078D4', grid: '#E2E8F0', axis: '#64748B', reference: '#94A3B8', tooltipBg: '#FFFFFF', tooltipBorder: '#CBD5E1', text: '#0F172A' };
}
