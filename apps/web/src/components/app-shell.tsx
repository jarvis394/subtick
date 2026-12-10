import { Drawer } from '@base-ui/react/drawer'
import { Menu as MenuIcon } from 'lucide-react'
import { Link, useLocation, useRouterState } from '@tanstack/react-router'
import { type ReactNode, Suspense, lazy, useRef, useState } from 'react'
import { SidebarContent } from '@/components/sidebar'
import { Button, IconButton } from '@/components/ui/button'
import { Wordmark } from '@/components/wordmark'
import { useLocalStorage } from '@/hooks/use-local-storage'
import { useMatchEvents } from '@/hooks/use-match-events'
import { useSignedIn } from '@/hooks/use-viewer'
import { cn } from '@/lib/utils'

/** Dev builds only; the import is dropped from production bundles. */
const DevMenu = import.meta.env.DEV ? lazy(() => import('@/components/dev-menu')) : null

/**
 * Sidebar on md+, a full-screen drawer under the page below that. Opening slides the page right off the
 * drawer while its content settles in from 98% scale; a left swipe drags the page back, following the finger.
 * `Drawer.Indent` carries the swipe progress (0 open, 1 closed) and `data-active` while open.
 */
export const AppShell = ({ children }: { children: ReactNode }) => {
  const [collapsed, setCollapsed] = useLocalStorage('subtick:sidebar-collapsed', false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerLayer, setDrawerLayer] = useState<HTMLDivElement | null>(null)
  const drawerRef = useRef<HTMLDivElement>(null)
  // A tap in the drawer keeps it open (its row shimmering) until the new page has loaded, so the
  // drawer doesn't slide away to reveal the old page still sitting there.
  const [closeOnArrival, setCloseOnArrival] = useState(false)
  const navigating = useRouterState({ select: (s) => s.status === 'pending' })
  if (closeOnArrival && !navigating) {
    setCloseOnArrival(false)
    setDrawerOpen(false)
  }
  const signedIn = useSignedIn()
  const here = useLocation({ select: (location) => location.href })
  useMatchEvents(signedIn)
  // Insets grow by the safe area: a landscape phone at md+ has a notch on one side.
  const frameRect =
    'pointer-events-none fixed top-[calc(--spacing(2)+var(--safe-top))] right-[calc(--spacing(2)+var(--safe-right))] bottom-[calc(--spacing(2)+var(--safe-bottom))] left-(--sidebar-width) hidden rounded-2xl transition-[left] duration-200 ease-out-quart md:block motion-reduce:transition-none'

  return (
    <Drawer.Provider>
      <Drawer.Indent
        // styles.css keys the page-transition backdrop off this.
        data-app-shell=""
        className={cn(
          'group/indent relative overflow-x-clip',
          collapsed
            ? '[--sidebar-width:calc(--spacing(14)+var(--safe-left))]'
            : '[--sidebar-width:calc(--spacing(64)+var(--safe-left))]',
          // Base UI's `--drawer-swipe-progress` doesn't inherit (and the popup resets it for
          // itself), so the page and the drawer's content read this copy instead.
          '[--nav-progress:var(--drawer-swipe-progress)]',
          // Instant while a finger drags (progress > 0), the drawer's settle otherwise. Keyed off
          // progress rather than `data-swiping`, which outlives the release by a moment and would
          // snap the drawer's content instead of easing it.
          '[--nav-duration:calc(400ms*(1-clamp(0,var(--drawer-swipe-progress)*100000,1)))]',
        )}
      >
        {/* First stop for keyboard users, so they can pass over the sidebar. */}
        <a
          href="#content"
          className="sr-only rounded-control bg-surface px-3 py-2 text-body font-medium shadow-lg focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:ring-2 focus:ring-ring"
        >
          Skip to content
        </a>
        {/* The drawer portals in here, under the page (which stacks above it with z-10). */}
        <div ref={setDrawerLayer} />

        <div
          className={cn(
            // The page is the raised surface; the sidebar and the drawer sit on the background.
            // From md the frame's own layer paints the surface, so the sidebar's space stays the
            // background while its content fades in, as index.html's empty shell paints it.
            'relative z-10 flex min-h-dvh bg-surface md:bg-background',
            // Pushed fully off to the right while open, less the swipe progress while dragged back.
            'max-md:group-data-active/indent:[translate:calc(100%*(1-var(--nav-progress)))_0]',
            '[transition:translate_var(--nav-duration)_var(--ease-drawer)]',
            'motion-reduce:[transition:none]',
          )}
        >
          {/* The sidebar is fixed, so page overscroll doesn't drag it; this keeps its place in the row. */}
          <div
            className={cn(
              'hidden w-(--sidebar-width) shrink-0 transition-[width] duration-200 ease-out-quart md:block motion-reduce:transition-none',
            )}
          >
            {/* Captured apart from the page (class `chrome`), so page transitions leave it in place. */}
            <aside
              className={cn(
                '[view-transition-class:chrome] [view-transition-name:sidebar]',
                'fixed top-0 left-0 z-40 h-dvh w-(--sidebar-width) overflow-hidden bg-background pt-(--safe-top) pb-(--safe-bottom) pl-(--safe-left) transition-[width,opacity] duration-200 ease-out-quart starting:opacity-0 motion-reduce:transition-none',
              )}
            >
              <SidebarContent collapsed={collapsed} onToggle={() => setCollapsed(!collapsed)} />
            </aside>
          </div>

          {/* The inset frame on md+: a hairline-bordered rounded window whose spread shadow paints the
              background around it, so the page keeps scrolling the document and only looks inset. */}
          <div
            aria-hidden
            className={cn(
              '[view-transition-class:chrome] [view-transition-name:app-frame]',
              frameRect,
              'z-30 border shadow-[0_0_0_100vmax_var(--color-background)]',
            )}
          />
          {/* Behind the page, so overscroll inside the frame shows the surface, not the background. */}
          <div aria-hidden className={cn(frameRect, '-z-10 bg-surface')} />

          <div className="@container min-w-0 flex-1 md:pt-[calc(--spacing(2)+var(--safe-top))] md:pr-[calc(--spacing(2)+var(--safe-right))] md:pb-[calc(--spacing(2)+var(--safe-bottom))]">
            {/* styles.css pins it in place during page transitions (data-mobile-header). */}
            <header
              data-mobile-header=""
              className="sticky top-0 z-20 flex h-(--mobile-header) [view-transition-class:chrome] [view-transition-name:mobile-header] items-center gap-2 border-b bg-surface/85 pt-(--safe-top) pr-[max(--spacing(2),var(--safe-right))] pl-[max(--spacing(2),var(--safe-left))] backdrop-blur-md md:hidden"
            >
              <Drawer.Root open={drawerOpen} onOpenChange={setDrawerOpen} swipeDirection="left">
                <Drawer.Trigger render={<IconButton size="lg" label="Open menu" tooltip={false} />}>
                  <MenuIcon />
                </Drawer.Trigger>
                <Drawer.Portal container={drawerLayer}>
                  <Drawer.Viewport className="fixed inset-0 md:hidden">
                    <Drawer.Popup
                      ref={drawerRef}
                      // Keyboard users land on the first link; a tap focuses the panel itself so
                      // no focus ring appears on the logo.
                      initialFocus={(type) => (type === 'keyboard' ? true : drawerRef.current)}
                      className={cn(
                        'group/drawer h-full w-full overflow-hidden bg-background outline-none touch-auto select-none',
                        // Base UI drags the popup with an inline transform; it stays centred here
                        // and only scales and fades, while the page is what moves.
                        'transform-none!',
                        // The visible motion is the page's and the content's; this near-invisible
                        // fade only keeps the popup mounted until the page has slid back over it.
                        'transition-opacity duration-400 data-ending-style:opacity-[0.9999]',
                      )}
                    >
                      <div
                        className={cn(
                          'h-full pt-(--safe-top) pb-(--safe-bottom) pl-(--safe-left)',
                          // Settles from 98% / 0.8 as the page leaves, and back as it's dragged in.
                          '[scale:calc(1-0.02*var(--nav-progress))] opacity-[calc(1-0.2*var(--nav-progress))]',
                          'group-data-starting-style/drawer:[scale:0.98] group-data-starting-style/drawer:opacity-80',
                          'group-data-ending-style/drawer:[scale:0.98] group-data-ending-style/drawer:opacity-80',
                          '[transition:scale_var(--nav-duration)_var(--ease-drawer),opacity_var(--nav-duration)_var(--ease-drawer)]',
                          // A swipe dismissal sets the ending style a frame before it zeroes the
                          // progress, so the close would otherwise snap rather than ease.
                          'group-data-ending-style/drawer:[transition-duration:400ms]',
                          'motion-reduce:transition-none',
                        )}
                      >
                        <Drawer.Title className="sr-only">Navigation</Drawer.Title>
                        <SidebarContent
                          collapsed={false}
                          onToggle={() => setDrawerOpen(false)}
                          toggleLabel="Close menu"
                          onNavigate={() => setCloseOnArrival(true)}
                          viewTransition={false}
                        />
                      </div>
                    </Drawer.Popup>
                  </Drawer.Viewport>
                </Drawer.Portal>
              </Drawer.Root>
              <Link
                to="/"
                className="rounded-md px-1 outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Wordmark />
              </Link>
              {!signedIn && (
                <Button
                  size="sm"
                  className="ml-auto"
                  render={<Link to="/login" search={{ redirect: here }} />}
                >
                  Log in
                </Button>
              )}
            </header>
            <main
              id="content"
              tabIndex={-1}
              // Fades in over the prerendered empty frame, as the sidebar's content does.
              className="mx-auto w-full max-w-6xl pt-6 pr-[max(--spacing(4),var(--safe-right))] pb-[calc(--spacing(6)+var(--safe-bottom))] pl-[max(--spacing(4),var(--safe-left))] outline-none transition-opacity duration-200 ease-out-quart starting:opacity-0 md:px-8 md:py-10 motion-reduce:transition-none"
            >
              {children}
            </main>
          </div>
        </div>
      </Drawer.Indent>
      {DevMenu && (
        <Suspense>
          <DevMenu />
        </Suspense>
      )}
    </Drawer.Provider>
  )
}
