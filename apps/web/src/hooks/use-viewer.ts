import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { meQuery } from '@/lib/queries'

/** The signed-in user, or null for a visitor on a public page. */
export const useViewer = () => useSuspenseQuery(meQuery).data

/** The signed-in user, on pages only they can open: the app layout sends a visitor to /login first. */
export const useMe = () => {
  const me = useSuspenseQuery(meQuery).data
  if (!me) throw new Error('Signed out')

  return me
}

/** Whether someone is signed in, without suspending; for queries only an account may make. */
export const useSignedIn = () => Boolean(useQuery(meQuery).data)
