import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Sidebar } from './Sidebar';
import { ThemeToggle } from './ThemeToggle';
import { LevelPill } from './LevelPill';
import logo from '@/assets/logo.svg';

/** Azure Portal 風: 上部の濃色ヘッダー + 左ナビ */
export function AppLayout() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setDrawerOpen(false);
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-night-bg dark:text-slate-100">
      <header className="sticky top-0 z-30 flex min-h-12 items-center gap-3 bg-azure-800 pb-1.5 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-[max(0.375rem,env(safe-area-inset-top))] text-white dark:border-b dark:border-night-border dark:bg-night-surface">
        <button
          type="button"
          className="inline-flex h-9 w-9 items-center justify-center rounded hover:bg-white/10 lg:hidden"
          aria-label="メニューを開く"
          aria-expanded={drawerOpen}
          onClick={() => setDrawerOpen(true)}
        >
          ☰
        </button>
        <Link to="/" className="flex items-center gap-2 font-semibold">
          <img src={logo} alt="" className="h-6 w-6" />
          <span>SC-300 Study Hub</span>
        </Link>
        <span className="hidden text-xs text-white/70 md:inline">Microsoft Identity and Access Administrator</span>
        <div className="ml-auto flex items-center gap-2">
          <LevelPill />
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto flex max-w-[1400px]">
        <aside className="sticky top-12 hidden h-[calc(100vh-3rem)] w-60 shrink-0 overflow-y-auto border-r border-slate-200 bg-white dark:border-night-border dark:bg-night-bg lg:block">
          <Sidebar />
        </aside>

        <AnimatePresence>
          {drawerOpen && (
            <>
              <motion.div
                className="fixed inset-0 z-40 bg-black/40 lg:hidden"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setDrawerOpen(false)}
              />
              <motion.aside
                className="fixed inset-y-0 left-0 z-50 w-72 overflow-y-auto bg-white pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] shadow-xl dark:bg-night-surface lg:hidden"
                initial={{ x: -300 }}
                animate={{ x: 0 }}
                exit={{ x: -300 }}
                transition={{ type: 'tween', duration: 0.2 }}
                aria-label="モバイルメニュー"
              >
                <div className="flex h-12 items-center justify-between border-b border-slate-200 px-4 font-semibold dark:border-night-border">
                  メニュー
                  <button type="button" aria-label="メニューを閉じる" onClick={() => setDrawerOpen(false)}>
                    ✕
                  </button>
                </div>
                <Sidebar onNavigate={() => setDrawerOpen(false)} />
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        <main className="min-w-0 flex-1 px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 sm:px-6 lg:px-8">
          <motion.div key={location.pathname} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
            <Outlet />
          </motion.div>
        </main>
      </div>
    </div>
  );
}
