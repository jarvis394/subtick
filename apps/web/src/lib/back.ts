import type { QueryClient } from '@tanstack/react-query'
import type { AnyRouter, ParsedLocation } from '@tanstack/react-router'
import type { Player } from '@/lib/queries'

/** A page a back link leads to. */
export interface BackPage {
  pathname: string
  search?: Record<string, unknown>
  hash?: string
}

/** A page's back link: where it leads, and what it says. */
export interface BackTarget extends BackPage {
  label: string
}

const KEY = 'subtick:back'
const LIMIT = 200

/** The page each history entry was opened from, by entry key. Kept for the tab, so a reload keeps it. */
const read = (): Record<string, BackPage> => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? '{}') as Record<string, BackPage>
  } catch {
    return {}
  }
}

let opener = read()

const remember = (key: string, page: BackPage) => {
  opener = Object.fromEntries([...Object.entries(opener), [key, page] as const].slice(-LIMIT))
  try {
    sessionStorage.setItem(KEY, JSON.stringify(opener))
  } catch {
    // Not persisted; back links fall back to their page's parent after a reload.
  }
}

/** The router's id for a history entry, and its place in the tab's history. */
const entryOf = ({ state }: Pick<ParsedLocation, 'state'>) => {
  const { __TSR_key: key, __TSR_index: index } = state

  return { key, index }
}

export const entryKey = (location: Pick<ParsedLocation, 'state'>) => entryOf(location).key

/** The page without its open clip, so going back lands on the list rather than the viewer. */
const pageOf = ({ pathname, search, hash }: ParsedLocation): BackPage => {
  const { clip: _, ...rest } = search as Record<string, unknown>

  return { pathname, search: rest, hash }
}

/**
 * Records where each page was opened from. A new page remembers the one before it; a filter, tab
 * or redirect on the same entry keeps what that entry had. Going back through history records
 * nothing: those entries already know.
 */
export const trackOpeners = (router: AnyRouter) =>
  router.subscribe('onBeforeNavigate', ({ fromLocation, toLocation, pathChanged }) => {
    if (!fromLocation) return
    const to = entryOf(toLocation)
    const from = entryOf(fromLocation)
    if (!to.key || to.key in opener || to.index < from.index) return
    const page =
      to.index > from.index && pathChanged ? pageOf(fromLocation) : from.key && opener[from.key]
    if (page) remember(to.key, page)
  })

/** What a back link to a page says; null for pages that don't list others (settings, setup). */
const labelOf = ({ pathname, search }: BackPage, queryClient: QueryClient) => {
  const player = /^\/players\/([^/]+)(\/highlights)?\/?$/.exec(pathname)
  if (player?.[2]) return 'Highlights'
  if (player && search?.tab === 'matches') return 'Matches'
  if (player) {
    const cached = queryClient.getQueryData<Player>(['player', decodeURIComponent(player[1]!)])

    return cached?.name ?? 'Profile'
  }
  if (/^\/matches\/\d+\/?$/.test(pathname)) return 'Match'

  return (
    { '/': 'Highlights', '/matches': 'Matches', '/sessions': 'Sessions', '/queue': 'Queue' }[
      pathname
    ] ?? null
  )
}

/** Where the entry `key` was opened from, when that's a page back links lead to. */
export const openerOf = (key: string | undefined, queryClient: QueryClient): BackTarget | null => {
  const page = key ? opener[key] : undefined
  const label = page && labelOf(page, queryClient)

  return page && label ? { ...page, label } : null
}
