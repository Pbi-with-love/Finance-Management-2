import * as React from 'react'
import { Link, useMatches } from 'react-router'

interface CrumbHandle {
  crumb?: string
  parent?: {
    label: string
    to: string
  }
}

interface CrumbEntry {
  label: string
  to?: string
}

export function Breadcrumbs() {
  const matches = useMatches()

  const crumbs = React.useMemo(() => {
    const entries: CrumbEntry[] = []
    for (const match of matches) {
      const handle = match.handle as CrumbHandle | undefined
      if (!handle?.crumb) continue
      if (
        handle.parent &&
        !entries.some(
          (entry) =>
            entry.label === handle.parent?.label &&
            entry.to === handle.parent?.to,
        )
      ) {
        entries.push({ label: handle.parent.label, to: handle.parent.to })
      }
      entries.push({ label: handle.crumb, to: match.pathname })
    }
    return entries
  }, [matches])

  if (crumbs.length === 0) return null

  return (
    <nav
      aria-label="Breadcrumb"
      className="flex min-w-0 items-center gap-1.5 text-sm"
    >
      {crumbs.map((entry, idx) => {
        const isLast = idx === crumbs.length - 1
        return (
          <React.Fragment key={`${entry.label}-${idx}`}>
            {idx > 0 ? (
              <span
                aria-hidden="true"
                className="shrink-0 text-muted-foreground/60 select-none"
              >
                /
              </span>
            ) : null}
            {isLast || !entry.to ? (
              <span
                aria-current={isLast ? 'page' : undefined}
                className="truncate font-medium text-foreground"
              >
                {entry.label}
              </span>
            ) : (
              <Link
                to={entry.to}
                className="truncate text-muted-foreground transition-colors hover:text-foreground"
              >
                {entry.label}
              </Link>
            )}
          </React.Fragment>
        )
      })}
    </nav>
  )
}
