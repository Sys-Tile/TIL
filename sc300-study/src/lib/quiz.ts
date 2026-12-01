import type { Category, Difficulty, PreparedQuestion, Question, QuizMode } from '@/types';
import { CATEGORIES } from '@/types';

/** Fisher–Yates シャッフル（非破壊） */
export function shuffle<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i] as T;
    arr[i] = arr[j] as T;
    arr[j] = tmp;
  }
  return arr;
}

/** 選択肢の位置を暗記しないよう、出題時に選択肢をシャッフルする */
export function prepareQuestion(question: Question): PreparedQuestion {
  const order = shuffle([0, 1, 2, 3]);
  return {
    ...question,
    shuffledChoices: order.map((i) => question.choices[i] ?? ''),
    shuffledAnswer: order.indexOf(question.answer),
  };
}

export function filterByMode(questions: readonly Question[], mode: QuizMode): Question[] {
  switch (mode) {
    case 'graph':
      return questions.filter((q) => q.type === 'command');
    case 'permission':
      return questions.filter((q) => q.type === 'permission' || q.category === 'Permissions');
    case 'scenario':
      return questions.filter((q) => q.type === 'scenario');
    case 'comparison':
      return questions.filter((q) => q.type === 'comparison');
    default:
      return [...questions];
  }
}

export interface QuizFilter {
  categories: Category[];
  difficulties: Difficulty[];
  count: number;
}

export function applyFilter(questions: readonly Question[], filter: QuizFilter): Question[] {
  const filtered = questions.filter(
    (q) =>
      (filter.categories.length === 0 || filter.categories.includes(q.category)) &&
      (filter.difficulties.length === 0 || filter.difficulties.includes(q.difficulty)),
  );
  return shuffle(filtered).slice(0, filter.count);
}

/**
 * 模試用の出題: カテゴリが偏らないようラウンドロビンで選ぶ
 */
export function pickExamQuestions(questions: readonly Question[], count: number): Question[] {
  const pools = CATEGORIES.map((c) => shuffle(questions.filter((q) => q.category === c)));
  const picked: Question[] = [];
  let round = 0;
  while (picked.length < count && pools.some((p) => p.length > round)) {
    for (const pool of shuffle(pools)) {
      const q = pool[round];
      if (q && picked.length < count) picked.push(q);
    }
    round += 1;
  }
  return shuffle(picked);
}

export function percent(correct: number, total: number): number {
  return total === 0 ? 0 : Math.round((correct / total) * 100);
}
