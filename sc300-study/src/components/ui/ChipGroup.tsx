import { cn } from '@/lib/cn';

export interface ChipGroupProps<T extends string | number> {
  options: readonly T[];
  value: readonly T[];
  onChange: (value: T[]) => void;
  /** true: 単一選択 */
  single?: boolean;
  renderLabel?: (option: T) => string;
  ariaLabel: string;
}

/** 複数/単一選択のチップ（フィルター UI） */
export function ChipGroup<T extends string | number>({ options, value, onChange, single, renderLabel, ariaLabel }: ChipGroupProps<T>) {
  const toggle = (option: T) => {
    if (single) {
      onChange([option]);
      return;
    }
    onChange(value.includes(option) ? value.filter((v) => v !== option) : [...value, option]);
  };
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={ariaLabel}>
      {options.map((option) => {
        const active = value.includes(option);
        return (
          <button
            key={String(option)}
            type="button"
            aria-pressed={active}
            onClick={() => toggle(option)}
            className={cn(
              'rounded-full px-3 py-1 text-sm ring-1 ring-inset transition-colors',
              active
                ? 'bg-azure-500 text-white ring-azure-500 dark:bg-night-accent dark:text-night-bg dark:ring-night-accent'
                : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50 dark:bg-night-bg dark:text-slate-300 dark:ring-night-border dark:hover:bg-slate-800',
            )}
          >
            {renderLabel ? renderLabel(option) : String(option)}
          </button>
        );
      })}
    </div>
  );
}
