import { motion } from 'framer-motion';
import type { Flashcard } from '@/types';
import { Badge, SourceLink } from '@/components/ui';
import { CATEGORY_LABELS } from '@/lib/constants';

export function FlipCard({ card, flipped, onFlip }: { card: Flashcard; flipped: boolean; onFlip: () => void }) {
  return (
    <div className="[perspective:1200px]">
      <motion.button
        type="button"
        onClick={onFlip}
        aria-label={flipped ? 'カードを表に戻す' : 'カードを裏返す'}
        className="relative block h-72 w-full text-left [transform-style:preserve-3d] sm:h-80"
        animate={{ rotateY: flipped ? 180 : 0 }}
        transition={{ duration: 0.45, ease: 'easeInOut' }}
      >
        {/* 表 */}
        <div className="absolute inset-0 flex flex-col rounded-xl border border-slate-200 bg-white p-6 shadow-card [backface-visibility:hidden] dark:border-night-border dark:bg-night-surface">
          <Badge>{CATEGORY_LABELS[card.category]}</Badge>
          <div className="flex flex-1 items-center justify-center text-center text-xl font-semibold sm:text-2xl">{card.front}</div>
          <p className="text-center text-xs text-slate-400">クリック / Space で裏返す</p>
        </div>
        {/* 裏 */}
        <div className="absolute inset-0 flex flex-col overflow-y-auto rounded-xl border border-azure-300 bg-azure-50 p-6 shadow-card [backface-visibility:hidden] [transform:rotateY(180deg)] dark:border-sky-700 dark:bg-slate-900">
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
            <p className="whitespace-pre-line break-words font-mono text-lg font-semibold text-azure-800 sm:text-xl dark:text-night-accent">{card.back}</p>
            <p className="whitespace-pre-line text-sm text-slate-700 dark:text-slate-300">{card.note}</p>
          </div>
          <div onClick={(e) => e.stopPropagation()} role="presentation">
            <SourceLink href={card.reference} />
          </div>
        </div>
      </motion.button>
    </div>
  );
}
