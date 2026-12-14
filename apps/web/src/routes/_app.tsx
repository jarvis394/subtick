import { useQuery } from '@tanstack/react-query'
import { Navigate, Outlet, createFileRoute, redirect, useRouterState } from '@tanstack/react-router'
import { AppShell } from '@/components/app-shell'
import { AuthDialog } from '@/components/auth-dialog'
import {
  dismissPendingAccount,
  leavePendingAccount,
  showPendingAccount,
  usePendingAccountNotice,
} from '@/lib/pending-account'
import { isPublicPath, loadViewer, requireMe } from '@/lib/auth-route'
import { meQuery } from '@/lib/queries'
import { isSetUp, setupSkipped } from '@/lib/setup'

/**
 * The app. Visitors without a session may open public pages; anything else → /login. Awaiting
 * approval → another approved account signed in here, else /pending; without match history
 * access → /setup (except for settings and admin pages, or once the user skipped setup here).
 */
export const Route = createFileRoute('/_app')({
  beforeLoad: async ({ context, location }) => {
    const viewer = await loadViewer(context.queryClient)
    if (!viewer && isPublicPath(location.pathname)) return
    let me = viewer ?? (await requireMe(context.queryClient, location.href))
    if (me.user.pending) {
      const left = await leavePendingAccount(context.queryClient)
      if (!left) throw redirect({ to: '/pending' })
      showPendingAccount(left)
      me = await requireMe(context.queryClient, location.href)
    }
    // Admin pages don't need the admin's own match history.
    const exempt =
      location.pathname === '/setup' ||
      location.pathname === '/settings' ||
      (me.user.isAdmin && location.pathname.startsWith('/admin'))
    if (!isSetUp(me) && !exempt && !setupSkipped()) {
      throw redirect({ to: '/setup' })
    }
  },
  component: AppLayout,
})

/**
 * A /me answer that turns out pending (a stale stored hint, or a 403 refetching it) leaves the app,
 * and one that turns out signed out leaves a page visitors can't open. An account the guard
 * switched away from shows its wait in a dialog over it.
 */
function AppLayout() {
  const { data: me } = useQuery(meQuery)
  // Guard the rendered route, not an in-flight navigation (e.g. to /signup) whose beforeLoad is
  // still running while AppLayout is mounted.
  const location = useRouterState({ select: (s) => s.resolvedLocation })
  const notice = usePendingAccountNotice()

  if (me?.user.pending) return <Navigate to="/pending" />
  if (me === null && location && !isPublicPath(location.pathname))
    return <Navigate to="/login" search={{ redirect: location.href }} />

  return (
    <>
      <AppShell>
        <Outlet />
      </AppShell>
      {notice.accountId && (
        <AuthDialog
          open={notice.open}
          view={{ kind: 'pending', accountId: notice.accountId }}
          onOpenChange={(open) => !open && dismissPendingAccount()}
          onPending={showPendingAccount}
        />
      )}
    </>
  )
}
