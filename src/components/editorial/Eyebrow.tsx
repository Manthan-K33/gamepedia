import type { ReactNode } from 'react';

export function Eyebrow({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={`flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-sky-300 ${className}`}
    >
      <span aria-hidden="true" className="h-px w-5 bg-sky-400/70" />
      {children}
    </p>
  );
}
