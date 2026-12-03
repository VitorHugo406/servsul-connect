// Desktop tabs have NO page title (owner 03/12/2026: "retire todos os cabeçalhos de todas as abas"). This component
// keeps its old props for compatibility but only renders the tab's actions/children in a slim right-aligned row;
// with neither it renders nothing. `title`/`subtitle`/`icon`/`eyebrow` are ignored on purpose.
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function PageHeader({ actions, children, className }: {
  icon?: ReactNode; eyebrow?: string; title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children?: ReactNode; className?: string;
}) {
  if (!actions && !children) return null;
  return (
    <div className={cn('pro-page-actions', className)}>
      {actions ? <div className="flex flex-wrap items-center justify-end gap-2">{actions}</div> : null}
      {children ? <div className={actions ? 'mt-3' : ''}>{children}</div> : null}
    </div>
  );
}
