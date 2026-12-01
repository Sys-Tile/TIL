import { AnimatePresence, motion } from 'framer-motion';
import type { Question, QuizMode } from '@/types';
import { Button, Card, ProgressBar } from '@/components/ui';
import { useQuiz } from '@/hooks/useQuiz';
import { useKeyboardChoices } from '@/hooks/useKeyboardChoices';
import { ChoiceList } from './ChoiceList';
import { ExplanationPanel } from './ExplanationPanel';
import { QuestionHeader } from './QuestionHeader';
import { QuizSummary } from './QuizSummary';

export interface QuizSessionProps {
  questions: readonly Question[];
  mode: QuizMode;
  onExit: () => void;
}

/** 即時採点の演習セッション（各モード・苦手復習で共通利用） */
export function QuizSession({ questions, mode, onExit }: QuizSessionProps) {
  const quiz = useQuiz(questions, mode);
  const { current } = quiz;

  useKeyboardChoices({
    enabled: !quiz.isFinished,
    onSelect: quiz.select,
    onNext: quiz.isAnswered ? quiz.next : undefined,
  });

  if (quiz.isFinished) {
    return <QuizSummary questions={quiz.questions} answers={quiz.answers} xpEarned={quiz.xpEarned} onRetry={quiz.restart} onNewSet={onExit} />;
  }
  if (!current) return null;

  const lastXp = quiz.answers[quiz.answers.length - 1]?.xp;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <ProgressBar value={(quiz.index + (quiz.isAnswered ? 1 : 0)) / quiz.total} label="進捗" />
        <span className="shrink-0 text-xs tabular-nums text-slate-500 dark:text-slate-400">
          正解 {quiz.correctCount}/{quiz.answers.length}
        </span>
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={current.id} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.18 }}>
          <Card>
            <QuestionHeader question={current} index={quiz.index} total={quiz.total} />
            <h2 className="mb-4 whitespace-pre-line text-base font-semibold leading-relaxed sm:text-lg">{current.question}</h2>
            <ChoiceList
              choices={current.shuffledChoices}
              selected={quiz.selected}
              correctIndex={quiz.isAnswered ? current.shuffledAnswer : undefined}
              onSelect={quiz.select}
              disabled={quiz.isAnswered}
            />
            {quiz.isAnswered && <ExplanationPanel question={current} correct={quiz.isCorrect} xp={lastXp} />}
            <div className="mt-4 flex items-center justify-between gap-2">
              <Button variant="ghost" size="sm" onClick={onExit}>
                ← 設定に戻る
              </Button>
              <div className="flex items-center gap-3">
                <span className="hidden text-xs text-slate-500 sm:inline dark:text-slate-400">キー: 1-4 / A-D で回答、Enter で次へ</span>
                <Button onClick={quiz.next} disabled={!quiz.isAnswered}>
                  {quiz.index + 1 === quiz.total ? '結果を見る' : '次の問題 →'}
                </Button>
              </div>
            </div>
          </Card>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
