import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider, createRouter } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MotionConfig } from 'motion/react'
import { ErrorPage } from './components/error-page'
import { Toaster } from './components/ui/toaster'
import { initAnalytics } from './lib/analytics'
import { ApiError } from './lib/api'
import { trackOpeners } from './lib/back'
import { notifyError } from './lib/notify'
import { isSessionError, meQuery } from './lib/queries'
import { routeTree } from './routeTree.gen'
import './styles.css'

/** Whether the last /me answer had a user, to drop their data once the session ends. */
let hadUser = false

const queryClient = new QueryClient({
  // The app opens on the stored user before /me answers. A dead session turns /me null, and the
  // app layout leaves pages visitors can't open; a rejected one (403) signs out here.
  queryCache: new QueryCache({
    onSuccess: (data, query) => {
      if (query.queryHash !== JSON.stringify(meQuery.queryKey)) return
      if (hadUser && data === null) queryClient.removeQueries({ predicate: (q) => q !== query })
      hadUser = data !== null
    },
    onError: (error, query) => {
      // The account isn't approved (any more), or the session ended: a fresh /me sends the app
      // layout to /pending, or turns the app into a visitor's.
      const signedOut = error instanceof ApiError && error.status === 401
      if (
        error instanceof ApiError &&
        (error.message === 'pending_approval' || (signedOut && query.queryKey[0] !== 'me'))
      ) {
        void queryClient.invalidateQueries({ queryKey: meQuery.queryKey }, { cancelRefetch: false })

        return
      }
      if (query.queryKey[0] !== 'me' || !isSessionError(error)) {
        // A first load shows its own error state; a failed refresh of data already on screen
        // would otherwise go unnoticed, leaving it quietly stale.
        if (query.state.data !== undefined && !isSessionError(error))
          notifyError('Couldn’t refresh', error, query.queryHash)

        return
      }
      queryClient.clear()
      if (['/login', '/signup'].includes(router.state.location.pathname)) return
      void router.navigate({ to: '/login', search: { redirect: router.state.location.href } })
    },
  }),
  // Mutations that show their own error (a form's message) opt out with `meta: { inlineError }`.
  mutationCache: new MutationCache({
    onError: (error, _variables, _context, mutation) => {
      if (!mutation.meta?.inlineError) notifyError('That didn’t go through', error)
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
    },
  },
})

let firstPageShown = false

const isClip = (path?: string) => !!path && /^\/clips\/[^/]+\/?$/.test(path)
const isAuth = (path?: string) => !!path && /^\/(?:login|signup|pending)\/?$/.test(path)

const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultErrorComponent: ({ error, reset }) => <ErrorPage error={error} reset={reset} />,
  defaultNotFoundComponent: () => <ErrorPage />,
  defaultPreload: 'intent',
  defaultPreloadStaleTime: 0,
  scrollRestoration: true,
  // Page changes only: not the first load or its redirects, and not filters (search params) or
  // the clip dialog, which keep the page in place. Switching between highlights stays on the same
  // dialog, so it doesn't transition either. Crossing between the app shell and auth screens uses
  // `shell` to fade the whole screen through the background color instead of keeping chrome pinned.
  defaultViewTransition: {
    types: ({ pathChanged, fromLocation, toLocation }) => {
      if (!firstPageShown || !pathChanged) return false
      if (isClip(fromLocation?.pathname) && isClip(toLocation.pathname)) return false
      if (isAuth(fromLocation?.pathname) !== isAuth(toLocation.pathname)) return ['shell']

      return ['page']
    },
  },
})

trackOpeners(router)

const stopWatchingFirstLoad = router.subscribe('onResolved', () => {
  firstPageShown = true
  stopWatchingFirstLoad()
})

// index.html's empty shell stays behind the page until the first route is on screen.
const stopWatchingFirstRender = router.subscribe('onRendered', () => {
  delete document.documentElement.dataset.bootShell
  stopWatchingFirstRender()
})

declare module '@tanstack/react-query' {
  interface Register {
    mutationMeta: { inlineError?: boolean }
  }
}

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

initAnalytics()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* Reduced motion keeps fades but drops movement (transforms and layout animations). */}
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
        <Toaster />
      </QueryClientProvider>
    </MotionConfig>
  </StrictMode>,
)
