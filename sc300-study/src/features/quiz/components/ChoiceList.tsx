import { motion } from 'framer-motion';
import { cn } from '@/lib/cn';

const LETTERS = ['A', 'B', 'C', 'D'] as const;
const CODE_LIKE = /(^[A-Z][a-z]+-Mg)|(^[A-Z][A-Za-z]+\.[A-Za-z.]+$)|(^-)|(^\(user\.)/;

export interface ChoiceListProps {
  choices: readonly string[];
  selected: number | null;
  /** 正解を表示する場合のみ指定（模試の回答中は undefined） */
  correctIndex?: number;
  onSelect: (index: number) => void;
  disabled?: boolean;
}

export function ChoiceList({ choices, selected, correctIndex, onSelect, disabled }: ChoiceListProps) {
  const reveal = correctIndex !== undefined;
  return (
    <ul className="grid gap-2" role="list">
      {choices.map((choice, i) => {
        const isSelected = selected === i;
        const isCorrect = reveal && i === correctIndex;
        const isWrong = reveal && isSelected && i !== correctIndex;
        return (
          <li key={`${i}-${choice}`}>
            <motion.button
              type="button"
              whileTap={disabled ? undefined : { scale: 0.99 }}
              disabled={disabled}
              onClick={() => onSelect(i)}
              aria-pressed={isSelected}
              className={cn(
                'flex w-full items-start gap-3 rounded-md border px-4 py-3 text-left text-sm transition-colors',
                'disabled:cursor-default',
                isCorrect && 'border-emerald-500 bg-emerald-50 dark:border-emerald-400 dark:bg-emerald-400/10',
                isWrong && 'border-rose-500 bg-rose-50 dark:border-rose-400 dark:bg-rose-400/10',
                !isCorrect && !isWrong && isSelected && 'border-azure-500 bg-azure-50 dark:border-night-accent dark:bg-sky-400/10',
                !isCorrect &&
                  !isWrong &&
                  !isSelected &&
                  'border-slate-200 bg-white hover:border-azure-300 hover:bg-azure-50/50 dark:border-night-border dark:bg-night-bg dark:hover:border-sky-700 dark:hover:bg-slate-800',
              )}
            >
              <span
                className={cn(
                  'mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-xs font-bold',
                  isCorrect
                    ? 'bg-emerald-600 text-white'
                    : isWrong
                      ? 'bg-rose-600 text-white'
                      : isSelected
                        ? 'bg-azure-500 text-white dark:bg-night-accent dark:text-night-bg'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-200',
                )}
              >
                {LETTERS[i]}
              </span>
              <span className={cn('min-w-0 flex-1 break-words', CODE_LIKE.test(choice) && 'font-mono text-[13px]')}>{choice}</span>
              {isCorrect && <span aria-label="正解">✅</span>}
              {isWrong && <span aria-label="不正解">❌</span>}
            </motion.button>
          </li>
        );
      })}
    </ul>
  );
}
