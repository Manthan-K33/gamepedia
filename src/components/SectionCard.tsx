import type { LucideIcon } from 'lucide-react';
import { Eyebrow } from '@/components/editorial/Eyebrow';

export function SectionCard({
  id,
  title,
  eyebrow,
  icon: Icon,
  action,
  children,
  className = '',
}: {
  id?: string;
  title: string;
  eyebrow?: string;
  icon?: LucideIcon;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      className={`scroll-mt-32 rounded-xl border border-white/10 bg-ink-800 p-5 sm:p-6 ${className}`}
    >
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/5 pb-3">
        <div>
          {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
          <h2
            className={`flex items-center gap-2 font-display text-lg font-bold tracking-display text-white ${
              eyebrow ? 'mt-1.5' : ''
            }`}
          >
            {Icon && <Icon className="h-4 w-4 text-sky-400" />}
            {title}
          </h2>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </section>
  );
}
