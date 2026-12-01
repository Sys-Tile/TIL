import { Link } from 'react-router-dom';
import { Button, Card, PageHeader, ProgressBar, StatCard } from '@/components/ui';
import { useStudyStats } from '@/hooks/useStudyStats';
import { CATEGORY_LABELS, SOURCES } from '@/lib/constants';
import { LevelCard } from './components/LevelCard';
import { ModeGrid } from './components/ModeGrid';

export default function DashboardPage() {
  const stats = useStudyStats();

  return (
    <div className="space-y-6">
      <PageHeader
        title="ダッシュボード"
        description={
          <>
            SC-300 合格に向けた学習状況です。試験範囲は{' '}
            <a className="text-azure-600 underline dark:text-night-accent" href={SOURCES.studyGuide} target="_blank" rel="noreferrer noopener">
              公式 Study Guide
            </a>{' '}
            で最新版を確認してください。
          </>
        }
        action={
          <Link to={stats.weakQuestions.length > 0 ? '/review' : '/quiz/all'}>
            <Button size="lg">{stats.weakQuestions.length > 0 ? `苦手 ${stats.weakQuestions.length} 問を復習` : '今日の学習を始める'}</Button>
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="総問題数" icon="📚" value={stats.totalQuestions} sub={`回答済み ${stats.answeredUnique} 問 (${stats.coverage}%)`} />
        <StatCard label="今日の学習数" icon="📅" value={stats.todayAnswered} sub={stats.todayAnswered > 0 ? `今日の正答率 ${stats.todayAccuracy}%` : 'まだ学習していません'} />
        <StatCard label="正答率" icon="🎯" value={`${stats.accuracy}%`} sub={`${stats.totalCorrect} / ${stats.totalAnswered} 回答`} />
        <StatCard label="連続学習日数" icon="🔥" value={`${stats.streak} 日`} sub={`累計 ${stats.studyDays} 日`} />
        <StatCard
          label="苦手分野"
          icon="⚠️"
          value={<span className="text-base">{stats.weakCategories[0] ? CATEGORY_LABELS[stats.weakCategories[0].category] : '—'}</span>}
          sub={stats.weakCategories[0] ? `正答率 ${stats.weakCategories[0].accuracy}%` : '3 問以上回答で判定'}
        />
        <StatCard label="レベル" icon="⭐" value={`Lv.${stats.level.level}`} sub={stats.level.title} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-1">
          <LevelCard level={stats.level} xp={stats.xp} />
        </div>
        <Card title="分野別の正答率" className="lg:col-span-2" action={<Link className="text-xs text-azure-600 hover:underline dark:text-night-accent" to="/stats">詳細 →</Link>}>
          <ul className="grid gap-3 sm:grid-cols-2">
            {stats.categoryAccuracy.map((c) => (
              <li key={c.category}>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="font-medium">{CATEGORY_LABELS[c.category]}</span>
                  <span className="tabular-nums text-slate-500 dark:text-slate-400">{c.total > 0 ? `${c.accuracy}% (${c.correct}/${c.total})` : '未回答'}</span>
                </div>
                <ProgressBar value={c.total > 0 ? c.accuracy / 100 : 0} label={`${c.category} 正答率`} />
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <section>
        <h2 className="mb-3 text-lg font-semibold">学習モード</h2>
        <ModeGrid />
      </section>
    </div>
  );
}
