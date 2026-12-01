import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Category } from '@/types';
import { CATEGORIES } from '@/types';
import { Button, ChipGroup, PageHeader, ProgressBar } from '@/components/ui';
import { CATEGORY_LABELS } from '@/lib/constants';
import { FLASHCARDS } from '@/lib/questions';
import { shuffle } from '@/lib/quiz';
import { useProgressStore } from '@/store/useProgressStore';
import { FlipCard } from './components/FlipCard';

type Filter = 'all' | 'unknown';

export default function FlashcardsPage() {
  const known = useProgressStore((s) => s.flashcardKnown);
  const markFlashcard = useProgressStore((s) => s.markFlashcard);
  const [categories, setCategories] = useState<Category[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [seed, setSeed] = useState(0);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const available = useMemo(() => CATEGORIES.filter((c) => FLASHCARDS.some((f) => f.category === c)), []);

  // 評価のたびにデッキが組み替わらないよう、習得状況はフィルター変更時点のスナップショットを使う
  const deck = useMemo(() => {
    const knownAtBuild = useProgressStore.getState().flashcardKnown;
    const base = FLASHCARDS.filter(
      (c) => (categories.length === 0 || categories.includes(c.category)) && (filter === 'all' || knownAtBuild[c.id] !== true),
    );
    return seed === 0 ? base : shuffle(base);
  }, [categories, filter, seed]);

  const card = deck[index];
  const knownCount = FLASHCARDS.filter((c) => known[c.id]).length;

  const go = useCallback(
    (delta: number) => {
      setFlipped(false);
      setIndex((i) => (deck.length === 0 ? 0 : (i + delta + deck.length) % deck.length));
    },
    [deck.length],
  );

  const rate = (isKnown: boolean) => {
    if (!card) return;
    markFlashcard(card.id, isKnown);
    go(1);
  };

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === ' ') {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [go]);

  const resetDeck = (fn: () => void) => {
    fn();
    setIndex(0);
    setFlipped(false);
  };

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="🃏 フラッシュカード" description={`覚えた: ${knownCount} / ${FLASHCARDS.length} 枚`} />
      <ProgressBar value={knownCount / FLASHCARDS.length} label="フラッシュカード習得率" className="mb-4" />

      <div className="mb-4 space-y-3">
        <ChipGroup
          ariaLabel="カテゴリ"
          options={available}
          value={categories}
          onChange={(v) => resetDeck(() => setCategories(v))}
          renderLabel={(c) => CATEGORY_LABELS[c]}
        />
        <div className="flex flex-wrap items-center gap-2">
          <ChipGroup<Filter>
            ariaLabel="表示対象"
            single
            options={['all', 'unknown']}
            value={[filter]}
            onChange={(v) => resetDeck(() => setFilter(v[0] ?? 'all'))}
            renderLabel={(f) => (f === 'all' ? 'すべて' : '未習得のみ')}
          />
          <Button variant="ghost" size="sm" onClick={() => resetDeck(() => setSeed((s) => s + 1))}>
            🔀 シャッフル
          </Button>
        </div>
      </div>

      {card ? (
        <>
          <p className="mb-2 text-center text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {index + 1} / {deck.length} {known[card.id] && '・✔ 習得済み'}
          </p>
          <FlipCard key={card.id} card={card} flipped={flipped} onFlip={() => setFlipped((f) => !f)} />
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Button variant="secondary" onClick={() => go(-1)}>
              ← 前へ
            </Button>
            <Button variant="danger" onClick={() => rate(false)}>
              まだ
            </Button>
            <Button onClick={() => rate(true)}>覚えた ✔</Button>
            <Button variant="secondary" onClick={() => go(1)}>
              次へ →
            </Button>
          </div>
          <p className="mt-2 text-center text-xs text-slate-400">← → で移動 / Space で裏返す</p>
        </>
      ) : (
        <p className="py-12 text-center text-slate-500">表示できるカードがありません。すべて習得済みです 🎉</p>
      )}
    </div>
  );
}
