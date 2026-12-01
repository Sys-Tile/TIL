import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { QUIZ_MODES } from '@/lib/constants';

const EXTRA = [
  { to: '/flashcards', icon: '🃏', title: 'フラッシュカード', description: 'コマンドと概念を表裏で確認' },
  { to: '/review', icon: '🔁', title: '苦手復習', description: '間違えた問題だけを出題' },
  { to: '/exam', icon: '📝', title: '模試', description: '20 / 40 / 60 問の本番形式' },
];

export function ModeGrid() {
  const items = [...QUIZ_MODES.map((m) => ({ to: `/quiz/${m.mode}`, icon: m.icon, title: m.title, description: m.description })), ...EXTRA];
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((item, i) => (
        <motion.div key={item.to} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
          <Link
            to={item.to}
            className="group flex h-full gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-card transition hover:border-azure-400 hover:shadow-md dark:border-night-border dark:bg-night-surface dark:hover:border-night-accent"
          >
            <span className="text-2xl" aria-hidden>
              {item.icon}
            </span>
            <span>
              <span className="block font-semibold group-hover:text-azure-600 dark:group-hover:text-night-accent">{item.title}</span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">{item.description}</span>
            </span>
          </Link>
        </motion.div>
      ))}
    </div>
  );
}
