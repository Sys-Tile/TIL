import { PageHeader } from '@/components/ui';
import { useExam } from '@/hooks/useExam';
import { QUESTIONS } from '@/lib/questions';
import { ExamResultView } from './components/ExamResultView';
import { ExamRunner } from './components/ExamRunner';
import { ExamSetup } from './components/ExamSetup';

export default function ExamPage() {
  const exam = useExam(QUESTIONS);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="📝 SC-300 模試" description="本番形式: 回答中は正誤非表示・時間制限あり・最後にまとめて採点" />
      {exam.phase === 'setup' && <ExamSetup poolSize={QUESTIONS.length} onStart={exam.start} />}
      {exam.phase === 'running' && (
        <ExamRunner
          questions={exam.questions}
          answers={exam.answers}
          flags={exam.flags}
          current={exam.current}
          minutes={exam.minutes}
          answeredCount={exam.answeredCount}
          onAnswer={exam.answer}
          onToggleFlag={exam.toggleFlag}
          onGoTo={exam.goTo}
          onSubmit={exam.submit}
        />
      )}
      {exam.phase === 'finished' && exam.result && (
        <ExamResultView result={exam.result} questions={exam.questions} answers={exam.answers} bonusXp={exam.bonusXp} onRetry={exam.reset} />
      )}
    </div>
  );
}
