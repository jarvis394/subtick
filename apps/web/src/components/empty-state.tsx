import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { useViewer } from '@/hooks/use-viewer'
import { isSetUp } from '@/lib/setup'

/**
 * A dashed placeholder for a page with nothing to show. Until setup is done, nothing can show up,
 * so it says so and links there instead of the usual description and action.
 */
export const EmptyState = ({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode
  title: string
  description: string
  /** One way forward, such as clearing the filters that emptied the page. */
  action?: ReactNode
}) => {
  const me = useViewer()
  // A visitor has nothing to set up; the page's own description fits them.
  const setUp = !me || isSetUp(me)

  return (
    <div className="grid justify-items-center rounded-2xl border border-dashed px-6 py-16 text-center">
      <span className="mb-4 grid size-11 place-items-center rounded-xl border bg-surface text-muted [&_svg]:size-5">
        {icon}
      </span>
      <p className="font-display text-heading">{title}</p>
      <p className="mt-1.5 max-w-sm text-body text-balance text-muted">
        {setUp ? description : 'Finish setup to start picking up your matches.'}
      </p>
      {!setUp ? (
        <Button size="sm" className="mt-5" render={<Link to="/setup" />}>
          Finish setup
        </Button>
      ) : (
        action && <div className="mt-5">{action}</div>
      )}
    </div>
  )
}
