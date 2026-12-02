import { lazy, Suspense } from 'react';
import { createHashRouter, Link, RouterProvider } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { EmptyState, Button } from '@/components/ui';
import { useTheme } from '@/hooks/useTheme';

// ページ単位でコード分割
const DashboardPage = lazy(() => import('@/features/dashboard/DashboardPage'));
const QuizPage = lazy(() => import('@/features/quiz/QuizPage'));
const FlashcardsPage = lazy(() => import('@/features/flashcards/FlashcardsPage'));
const ReviewPage = lazy(() => import('@/features/review/ReviewPage'));
const StatsPage = lazy(() => import('@/features/stats/StatsPage'));
const ExamPage = lazy(() => import('@/features/exam/ExamPage'));
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage'));

function PageLoader() {
  return <div className="py-24 text-center text-sm text-slate-500">読み込み中…</div>;
}

function NotFound() {
  return (
    <EmptyState
      icon="🧭"
      title="ページが見つかりません"
      action={
        <Link to="/">
          <Button>ダッシュボードへ</Button>
        </Link>
      }
    />
  );
}

const withSuspense = (node: JSX.Element) => <Suspense fallback={<PageLoader />}>{node}</Suspense>;

// HashRouter: GitHub Pages のサブパス / file:// (単一 HTML 版) / PWA のどれでもリロードで 404 にならない
const router = createHashRouter([
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: withSuspense(<DashboardPage />) },
      { path: 'quiz/:mode', element: withSuspense(<QuizPage />) },
      { path: 'flashcards', element: withSuspense(<FlashcardsPage />) },
      { path: 'review', element: withSuspense(<ReviewPage />) },
      { path: 'exam', element: withSuspense(<ExamPage />) },
      { path: 'stats', element: withSuspense(<StatsPage />) },
      { path: 'settings', element: withSuspense(<SettingsPage />) },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

export default function App() {
  // テーマを常時適用（OS 設定の変更にも追従）
  useTheme();
  return <RouterProvider router={router} />;
}
