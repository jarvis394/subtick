import { useQueryClient } from '@tanstack/react-query'
import { Link, useRouterState } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { type BackTarget, entryKey, openerOf } from '@/lib/back'
import { cn } from '@/lib/utils'

/**
 * Back to the list this page was opened from (a profile's matches, a session, the highlights), or
 * to `fallback`, its usual parent, when it was opened from a link or elsewhere.
 */
export const BackLink = ({ fallback, className }: { fallback: BackTarget; className?: string }) => {
  // The resolved entry, not the pending one: a leaving page re-renders during its view transition.
  const key = useRouterState({
    select: (state) => entryKey(state.resolvedLocation ?? state.location),
  })
  const back = openerOf(key, useQueryClient()) ?? fallback

  return (
    <Link
      to={back.pathname}
      search={back.search}
      hash={back.hash}
      className={cn(
        'inline-flex items-center gap-1 rounded-md text-body text-muted outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
    >
      <ArrowLeft className="size-4" /> {back.label}
    </Link>
  )
}
