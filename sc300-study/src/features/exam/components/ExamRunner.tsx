import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { PreparedQuestion } from '@/types';
import { Button, Card, ProgressBar } from '@/components/ui';
import { useCountdown } from '@/hooks/useCountdown';
import { useKeyboardChoices } from '@/hooks/useKeyboardChoices';
import { formatDuration } from '@/lib/date';
import { cn } from '@/lib/cn';
import { ChoiceList } from '@/features/quiz/components/ChoiceList';
import { QuestionHeader } from '@/features/quiz/components/QuestionHeader';
import { ExamNavigator } from './ExamNavigator';

export interface ExamRunnerProps {
  questions: PreparedQuestion[];
  answers: (number | null)[];
  flags: boolean[];
  current: number;
  minutes: number;
  answeredCount: number;
  onAnswer: (choice: number) => void;
  onToggleFlag: () => void;
  onGoTo: (index: number) => void;
  onSubmit: () => void;
}

export function ExamRunner(props: ExamRunnerProps) {
  const { questions, answers, flags, current, minutes, answeredCount, onAnswer, onToggleFlag, onGoTo, onSubmit } = props;
  const [confirming, setConfirming] = useState(false);
  const remaining = useCountdown(minutes * 60, true, onSubmit);
  const question = questions[current];

  useKeyboardChoices({ enabled: !confirming, onSelect: onAnswer, onNext: () => onGoTo(current + 1) });

  if (!question) return null;
  const unanswered = questions.length - answeredCount;
  const flaggedCount = flags.filter(Boolean).length;

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
      <div className="space-y-3">
        {/* スマホでも残り時間が常に見えるよう、ヘッダー直下に固定 */}
        <div className="sticky top-[calc(2.625rem+max(0.375rem,env(safe-area-inset-top)))] z-20 -mx-1 flex items-center gap-3 bg-slate-50/95 px-1 py-2 backdrop-blur dark:bg-night-bg/95 lg:static lg:mx-0 lg:bg-transparent lg:px-0 lg:py-0 lg:backdrop-blur-none">
          <ProgressBar value={answeredCount / questions.length} label="回答進捗" />
          <span
            className={cn(
              'shrink-0 rounded px-2 py-1 font-mono text-sm font-semibold tabular-nums',
              remaining <= 300 ? 'bg-rose-100 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300' : 'bg-slate-100 dark:bg-slate-800',
            )}
            aria-live="off"
            title="残り時間"
          >
            ⏱ {formatDuration(remaining)}
          </span>
        </div>
        <AnimatePresence mode="wait">
          <motion.div key={question.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
            <Card>
              <QuestionHeader question={question} index={current} total={questions.length} />
              <h2 className="mb-4 text-base font-semibold leading-relaxed sm:text-lg">{question.question}</h2>
              <ChoiceList choices={question.shuffledChoices} selected={answers[current] ?? null} onSelect={onAnswer} />
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <Button variant="secondary" onClick={() => onGoTo(current - 1)} disabled={current === 0}>
                  ← 前へ
                </Button>
                <Button variant={flags[current] ? 'primary' : 'ghost'} onClick={onToggleFlag} aria-pressed={flags[current]}>
                  🚩 {flags[current] ? '見直し中' : '見直しフラグ'}
                </Button>
                {current < questions.length - 1 ? (
                  <Button onClick={() => onGoTo(current + 1)}>次へ →</Button>
                ) : (
                  <Button onClick={() => setConfirming(true)}>提出へ</Button>
                )}
              </div>
            </Card>
          </motion.div>
        </AnimatePresence>
      </div>

      <aside className="space-y-3">
        <Card title="問題一覧">
          <ExamNavigator total={questions.length} current={current} answers={answers} flags={flags} onJump={onGoTo} />
        </Card>
        <Card>
          <p className="text-sm">
            回答済み <span className="font-semibold tabular-nums">{answeredCount}</span> / {questions.length}
          </p>
          {flaggedCount > 0 && <p className="text-xs text-slate-500 dark:text-slate-400">見直し {flaggedCount} 問</p>}
          {confirming ? (
            <div className="mt-3 space-y-2">
              <p className="text-sm font-medium">
                {unanswered > 0 ? `未回答が ${unanswered} 問あります。` : ''}提出して採点しますか？
              </p>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => setConfirming(false)}>
                  戻る
                </Button>
                <Button size="sm" onClick={onSubmit}>
                  提出する
                </Button>
              </div>
            </div>
          ) : (
            <Button className="mt-3 w-full" variant="secondary" onClick={() => setConfirming(true)}>
              試験を終了して採点
            </Button>
          )}
        </Card>
      </aside>
    </div>
  );
}
