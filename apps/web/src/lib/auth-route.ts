import type { QueryClient } from '@tanstack/react-query'
import { redirect } from '@tanstack/react-router'
import { z } from 'zod'
import { meQuery } from '@/lib/queries'

/** Search params shared by /login and /signup. */
export const authSearch = z.object({
  redirect: z.string().optional(),
  error: z.string().optional(),
})

/** Pages a visitor without an account can open: auth, the highlights feed, profiles, matches and clips. */
const PUBLIC_PATHS = [
  /^\/$/,
  /^\/login\/?$/,
  /^\/signup\/?$/,
  /^\/players\/[^/]+(?:\/highlights)?\/?$/,
  /^\/matches\/\d+\/?$/,
  /^\/clips\/[^/]+\/?$/,
]

export const isPublicPath = (pathname: string) => PUBLIC_PATHS.some((path) => path.test(pathname))

/** The signed-in user, fresh if stale, or null for a visitor. */
export const loadViewer = (queryClient: QueryClient) =>
  queryClient.ensureQueryData({ ...meQuery, revalidateIfStale: true })

/** The signed-in user; signed out → /login, back to `from` after. */
export const requireMe = async (queryClient: QueryClient, from?: string) => {
  const me = await loadViewer(queryClient)
  if (!me) throw redirect({ to: '/login', search: { redirect: from } })

  return me
}

/** Signed-in visitors go straight to the app. */
export const redirectIfSignedIn = async ({
  context,
}: {
  context: { queryClient: QueryClient }
}) => {
  const me = await context.queryClient.fetchQuery(meQuery).catch(() => null)
  if (me) throw redirect({ to: '/' })
}
