import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface CardProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  title?: ReactNode;
  action?: ReactNode;
  padded?: boolean;
}

export function Card({ title, action, padded = true, className, children, ...rest }: CardProps) {
  return (
    <section
      className={cn(
        'rounded-lg border border-slate-200 bg-white shadow-card dark:border-night-border dark:bg-night-surface',
        className,
      )}
      {...rest}
    >
      {(title ?? action) && (
        <header className="flex items-center justify-between gap-2 border-b border-slate-200 px-5 py-3 dark:border-night-border">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{title}</h2>
          {action}
        </header>
      )}
      <div className={cn(padded && 'p-5')}>{children}</div>
    </section>
  );
}
