import { useMemo, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import type { Question, QuizMode } from '@/types';
import { PageHeader } from '@/components/ui';
import { QUIZ_MODES } from '@/lib/constants';
import { applyFilter, filterByMode, type QuizFilter } from '@/lib/quiz';
import { QUESTIONS } from '@/lib/questions';
import { QuizSession } from './components/QuizSession';
import { QuizSetup } from './components/QuizSetup';

const PRACTICE_MODES: QuizMode[] = ['graph', 'permission', 'scenario', 'comparison', 'all'];

function isPracticeMode(value: string | undefined): value is QuizMode {
  return value !== undefined && (PRACTICE_MODES as string[]).includes(value);
}

export default function QuizPage() {
  const { mode } = useParams<{ mode: string }>();
  if (!isPracticeMode(mode)) return <Navigate to="/" replace />;
  // mode が変わったら state をリセットするため key を付与
  return <QuizModeView key={mode} mode={mode} />;
}

function QuizModeView({ mode }: { mode: QuizMode }) {
  const meta = QUIZ_MODES.find((m) => m.mode === mode);
  const pool = useMemo(() => filterByMode(QUESTIONS, mode), [mode]);
  const [session, setSession] = useState<{ id: number; questions: Question[] } | null>(null);

  const start = (filter: QuizFilter) => setSession({ id: Date.now(), questions: applyFilter(pool, filter) });

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={`${meta?.icon ?? ''} ${meta?.title ?? 'クイズ'}`} description={`${meta?.description ?? ''}（全 ${pool.length} 問）`} />
      {session ? (
        <QuizSession key={session.id} questions={session.questions} mode={mode} onExit={() => setSession(null)} />
      ) : (
        <QuizSetup pool={pool} onStart={start} />
      )}
    </div>
  );
}
