import { Link, useLocation } from '@tanstack/react-router'
import { LogIn } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { fade, rowClass } from './rows'

interface RowProps {
  collapsed: boolean
  onNavigate?: () => void
  viewTransition?: boolean
}

/** Sign-in and sign-up bring a visitor back to the page they were on. */
const useHere = () => useLocation({ select: (location) => location.href })

/** Where a signed-in user's account menu goes: what an account adds, and the way to one. */
export const GuestBanner = ({ collapsed, onNavigate, viewTransition }: RowProps) => {
  const here = useHere()
  const tabIndex = collapsed ? -1 : undefined

  return (
    <div className={cn('w-full p-2', fade(collapsed))}>
      <p className="text-body font-medium">Clip your own matches</p>
      <p className="mt-1 text-small text-balance text-muted">
        Set up your account with Steam and matches will load automatically
      </p>
      <div className="mt-3 grid gap-1.5">
        <Button
          variant="primary"
          size="sm"
          tabIndex={tabIndex}
          render={
            <Link
              to="/signup"
              search={{ redirect: here }}
              onClick={onNavigate}
              viewTransition={viewTransition}
            />
          }
        >
          Sign up
        </Button>
        <Button
          variant="ghost"
          size="sm"
          tabIndex={tabIndex}
          render={
            <Link
              to="/login"
              search={{ redirect: here }}
              onClick={onNavigate}
              viewTransition={viewTransition}
            />
          }
        >
          Log in
        </Button>
      </div>
    </div>
  )
}

/** The banner has no room in the rail, so a visitor's way in there is a single row. */
export const GuestFooter = ({ collapsed, onNavigate, viewTransition }: RowProps) => {
  const here = useHere()

  return (
    <Button
      variant="ghost"
      size="lg"
      render={
        <Link
          to="/login"
          search={{ redirect: here }}
          onClick={onNavigate}
          viewTransition={viewTransition}
          aria-label={collapsed ? 'Log in' : undefined}
          title={collapsed ? 'Log in' : undefined}
        />
      }
      className={cn(
        rowClass(collapsed),
        'px-3 [&_svg]:size-5 desktop:px-2.75 desktop:[&_svg]:size-4.5',
      )}
    >
      <LogIn />
      <span className={fade(collapsed)}>Log in</span>
    </Button>
  )
}
