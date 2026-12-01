import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Question } from '@/types';
import { Badge, Button, Card, DifficultyBadge, EmptyState, PageHeader } from '@/components/ui';
import { useStudyStats } from '@/hooks/useStudyStats';
import { CATEGORY_LABELS } from '@/lib/constants';
import { shuffle } from '@/lib/quiz';
import { MASTERY_STREAK, useProgressStore } from '@/store/useProgressStore';
import { QuizSession } from '@/features/quiz/components/QuizSession';

export default function ReviewPage() {
  const { weakQuestions } = useStudyStats();
  const questionStats = useProgressStore((s) => s.questionStats);
  const [session, setSession] = useState<{ id: number; questions: Question[] } | null>(null);

  if (session) {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader title="🔁 苦手復習" description={`${MASTERY_STREAK} 回連続で正解すると苦手リストから外れます`} />
        <QuizSession key={session.id} questions={session.questions} mode="review" onExit={() => setSession(null)} />
      </div>
    );
  }

  const sorted = [...weakQuestions].sort((a, b) => {
    const sa = questionStats[a.id];
    const sb = questionStats[b.id];
    return (sa ? sa.correct / sa.attempts : 0) - (sb ? sb.correct / sb.attempts : 0);
  });

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="🔁 苦手復習"
        description={`誤答した問題は自動で保存されます（localStorage）。${MASTERY_STREAK} 回連続正解で克服扱いになります。`}
        action={
          weakQuestions.length > 0 && (
            <Button size="lg" onClick={() => setSession({ id: Date.now(), questions: shuffle(weakQuestions) })}>
              {weakQuestions.length} 問を復習
            </Button>
          )
        }
      />
      {sorted.length === 0 ? (
        <EmptyState
          icon="🎉"
          title="苦手問題はありません"
          description="演習で間違えた問題がここに表示されます。"
          action={
            <Link to="/quiz/all">
              <Button>演習を始める</Button>
            </Link>
          }
        />
      ) : (
        <Card title={`苦手問題一覧 (${sorted.length})`} padded={false}>
          <ul className="divide-y divide-slate-200 dark:divide-night-border">
            {sorted.map((q) => {
              const stat = questionStats[q.id];
              return (
                <li key={q.id} className="px-5 py-3">
                  <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
                    <Badge>{CATEGORY_LABELS[q.category]}</Badge>
                    <DifficultyBadge difficulty={q.difficulty} />
                    {stat && (
                      <span className="ml-auto tabular-nums text-slate-500 dark:text-slate-400">
                        正解 {stat.correct}/{stat.attempts} ・ 連続正解 {stat.streak}/{MASTERY_STREAK}
                      </span>
                    )}
                  </div>
                  <p className="text-sm">{q.question}</p>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
