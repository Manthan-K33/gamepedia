import type { LucideIcon } from 'lucide-react';

export function SectionCard({
  id,
  title,
  icon: Icon,
  action,
  children,
  className = '',
}: {
  id?: string;
  title: string;
  icon?: LucideIcon;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      className={`scroll-mt-32 rounded-lg border border-white/5 bg-[#1a1a22] p-5 ${className}`}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-400">
          {Icon && <Icon className="h-3.5 w-3.5" />}
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}
