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

/**
 * Where a signed-in user's account menu goes: expanded, what an account adds and the way to one;
 * collapsed in the rail, a single Log in icon row. Both stay mounted so collapsing smoothly folds
 * the banner's height and crossfades to the icon on the sidebar's own curve.
 */
export const GuestFooter = ({ collapsed, onNavigate, viewTransition }: RowProps) => {
  const here = useHere()
  const bannerTabIndex = collapsed ? -1 : undefined
  const railTabIndex = collapsed ? undefined : -1

  return (
    <div
      className={cn(
        'relative grid w-full transition-[grid-template-rows] duration-200 ease-out-quart motion-reduce:transition-none',
        collapsed ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]',
      )}
    >
      {/*
       * The track interpolates directly between the banner's full height (1fr) and the collapsed
       * icon row's height (min-h), clipping the banner cleanly as it fades out.
       */}
      <div className="min-h-11.5 overflow-hidden desktop:min-h-10">
        <div aria-hidden={collapsed} className={cn('w-full p-2', fade(collapsed))}>
          <p className="text-body font-medium">Clip your own matches</p>
          <p className="mt-1 text-small text-balance text-muted">
            Set up your account with Steam and matches will load automatically
          </p>
          <div className="mt-3 grid gap-1.5">
            <Button
              variant="primary"
              size="sm"
              tabIndex={bannerTabIndex}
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
              tabIndex={bannerTabIndex}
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
      </div>

      <Button
        variant="ghost"
        size="lg"
        tabIndex={railTabIndex}
        aria-hidden={!collapsed}
        render={
          <Link
            to="/login"
            search={{ redirect: here }}
            onClick={onNavigate}
            viewTransition={viewTransition}
            aria-label="Log in"
            title="Log in"
          />
        }
        className={cn(
          rowClass(true),
          'absolute bottom-0 left-0 px-3 transition-[opacity,color] duration-150 ease-out [&_svg]:size-5 desktop:px-2.75 desktop:[&_svg]:size-4.5 motion-reduce:transition-none',
          !collapsed && 'pointer-events-none opacity-0',
        )}
      >
        <LogIn />
      </Button>
    </div>
  )
}
