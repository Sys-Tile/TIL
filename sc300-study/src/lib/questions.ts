import rawQuestions from '@/data/questions.json';
import rawFlashcards from '@/data/flashcards.json';
import type { Flashcard, Question } from '@/types';
import { CATEGORIES, DIFFICULTIES, QUESTION_TYPES } from '@/types';

/**
 * JSON は型が緩いため、読み込み時に実行時バリデーションを行い
 * Strict TypeScript の型 (Question) に絞り込む。
 */
function isQuestion(value: unknown): value is Question {
  if (typeof value !== 'object' || value === null) return false;
  const q = value as Record<string, unknown>;
  return (
    typeof q.id === 'string' &&
    typeof q.question === 'string' &&
    typeof q.explanation === 'string' &&
    (CATEGORIES as readonly unknown[]).includes(q.category) &&
    (DIFFICULTIES as readonly unknown[]).includes(q.difficulty) &&
    (QUESTION_TYPES as readonly unknown[]).includes(q.type) &&
    Array.isArray(q.choices) &&
    q.choices.length === 4 &&
    q.choices.every((c) => typeof c === 'string') &&
    typeof q.answer === 'number' &&
    q.answer >= 0 &&
    q.answer < 4
  );
}

function isFlashcard(value: unknown): value is Flashcard {
  if (typeof value !== 'object' || value === null) return false;
  const c = value as Record<string, unknown>;
  return (
    typeof c.id === 'string' &&
    typeof c.front === 'string' &&
    typeof c.back === 'string' &&
    typeof c.note === 'string' &&
    (CATEGORIES as readonly unknown[]).includes(c.category)
  );
}

function load<T>(raw: unknown, guard: (v: unknown) => v is T, label: string): T[] {
  if (!Array.isArray(raw)) throw new Error(`${label}: 配列ではありません`);
  const valid = raw.filter(guard);
  if (valid.length !== raw.length && import.meta.env.DEV) {
    console.warn(`[data] ${label}: ${raw.length - valid.length} 件の不正データを除外しました`);
  }
  return valid;
}

export const QUESTIONS: readonly Question[] = load(rawQuestions as unknown, isQuestion, 'questions');
export const FLASHCARDS: readonly Flashcard[] = load(rawFlashcards as unknown, isFlashcard, 'flashcards');

export const QUESTION_MAP: ReadonlyMap<string, Question> = new Map(QUESTIONS.map((q) => [q.id, q]));
