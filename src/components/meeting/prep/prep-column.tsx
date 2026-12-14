import { cn } from '@/lib/utils'

/**
 * One column of the live prep window: a fixed heading, a body that scrolls on
 * its own, and an optional footer for the column's one action.
 */
export function PrepColumn({
  icon,
  title,
  meta,
  footer,
  testId,
  children,
}: {
  icon: React.ReactNode
  title: string
  /** Right of the title: a status, a date, a small control. */
  meta?: React.ReactNode
  footer?: React.ReactNode
  testId?: string
  children: React.ReactNode
}) {
  return (
    <section
      data-testid={testId}
      className="flex min-w-0 flex-col bg-surface-1 lg:min-h-0"
    >
      <header className="flex min-h-12 flex-shrink-0 items-center gap-2 border-b border-line px-4 py-2.5">
        <span className="flex-shrink-0 text-ink-3">{icon}</span>
        <h3 className="truncate text-sm font-semibold text-ink">{title}</h3>
        {meta && (
          <div className="ml-auto flex flex-shrink-0 items-center gap-1.5">
            {meta}
          </div>
        )}
      </header>
      <div className="px-4 py-4 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
        {children}
      </div>
      {footer && (
        <footer className="flex flex-shrink-0 items-center gap-2 border-t border-line px-4 py-2.5">
          {footer}
        </footer>
      )}
    </section>
  )
}

/** A column with nothing to show: what is missing, in a line, and what to do. */
export function PrepEmpty({
  icon,
  children,
  action,
  className,
}: {
  icon: React.ReactNode
  children: React.ReactNode
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-3 px-4 py-10 text-center',
        className,
      )}
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-3 text-ink-4">
        {icon}
      </span>
      <p className="max-w-[26ch] text-sm leading-relaxed text-ink-3">
        {children}
      </p>
      {action}
    </div>
  )
}

export function PrepSkeleton() {
  return (
    <div className="space-y-4" aria-hidden>
      {[0, 1, 2].map(i => (
        <div key={i} className="animate-pulse space-y-2">
          <div className="h-2.5 w-2/5 rounded bg-surface-3" />
          <div className="h-2.5 w-full rounded bg-surface-3" />
          <div className="h-2.5 w-4/5 rounded bg-surface-3" />
        </div>
      ))}
    </div>
  )
}
