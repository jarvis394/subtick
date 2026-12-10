import { type QueryClient, useQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { CircleStop, Plus, RotateCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { BackLink } from '@/components/back-link'
import { ClipViewerDialog } from '@/components/clip-viewer'
import { FadeSwap } from '@/components/fade-swap'
import { HighlightCard, HighlightCardSkeleton } from '@/components/highlight-card'
import { PlayerPicker } from '@/components/highlight-filters/player-picker'
import { MapIcon, matchName } from '@/components/map-icon'
import { perspectiveScore } from '@/components/match-table'
import { MatchPerformance } from '@/components/match-performance'
import { MatchProgress } from '@/components/match-progress'
import { MatchStatusBadge, isProcessing } from '@/components/match-status'
import { MomentRow } from '@/components/moment-row'
import { RoundTimeline } from '@/components/round-timeline'
import { Scoreboard } from '@/components/scoreboard'
import { Button } from '@/components/ui/button'
import { AutoHeight, FadeItem, FadeList, Presence } from '@/components/ui/presence'
import { Skeleton } from '@/components/ui/surface'
import { useCancelMatch, useRetryMatch } from '@/hooks/use-match-actions'
import { useMatchProgress } from '@/hooks/use-match-events'
import { useViewer } from '@/hooks/use-viewer'
import { formatDate } from '@/lib/format'
import { type PlayerSearch, clipMask, clipViewerSearch } from '@/lib/highlights'
import { matchPlayerScope } from '@/lib/match-players'
import { type MatchDetail, type MatchListItem, matchQuery } from '@/lib/queries'
import { markSeen } from '@/lib/new-matches'
import { cn } from '@/lib/utils'

/** Everything the page header shows, so it can render before the full match has loaded. */
interface MatchHead {
  map: string | null
  playedAt: Date | string | null
  roundsPlayed: number | null
  mode: string | null
  status: MatchListItem['status']
  cancelled: boolean
  /** The viewer played it (so may stop or restart it). */
  mine: boolean
  score: ReturnType<typeof perspectiveScore>
  hasPlayer: boolean
}

const headFromDetail = (data: MatchDetail): MatchHead => {
  const me = data.players.find((p) => p.steamId === data.viewerSteamId)

  return {
    map: data.match.map,
    playedAt: data.match.playedAt ?? data.match.createdAt,
    roundsPlayed: data.match.roundsPlayed,
    mode: data.match.mode,
    status: data.match.status,
    cancelled: data.match.cancelled,
    mine: data.viewerSteamId !== null,
    score: perspectiveScore(data.match, me?.startingSide ?? 'CT'),
    hasPlayer: Boolean(me),
  }
}

const headFromList = (m: MatchListItem): MatchHead => ({
  map: m.map,
  playedAt: m.playedAt ?? m.discoveredAt,
  roundsPlayed: m.roundsPlayed,
  mode: m.mode,
  status: m.status,
  cancelled: m.cancelled,
  mine: true,
  score: perspectiveScore(m, m.player?.startingSide ?? 'CT'),
  hasPlayer: Boolean(m.player?.startingSide),
})

/** The match as the lists already know it (sidebar "Recent", Matches page), if cached. */
const cachedHead = (queryClient: QueryClient, id: string) => {
  const caches = queryClient.getQueriesData<
    { items: MatchListItem[] } | { pages: { items: MatchListItem[] }[] }
  >({ queryKey: ['matches'] })
  for (const [, cache] of caches) {
    if (!cache) continue
    const items = 'pages' in cache ? cache.pages.flatMap((p) => p.items) : cache.items
    const found = items.find((m) => m.id === id)
    if (found) return headFromList(found)
  }

  return null
}

export const Route = createFileRoute('/_app/matches/$id')({
  head: () => ({ meta: [{ title: 'Match · subtick' }] }),
  // Not awaited: the page opens straight away on the header the lists already have, and the
  // rest fades in when the match arrives.
  loader: ({ context, params }) => {
    void context.queryClient.prefetchQuery(matchQuery(params.id))

    return { preview: cachedHead(context.queryClient, params.id) }
  },
  // Another match is a new page: its clips and queue don't animate in as a change, and the scope
  // resets. Search params (the open clip) keep it mounted.
  remountDeps: ({ params }) => params.id,
  validateSearch: clipViewerSearch,
  component: MatchPage,
})

function MatchPage() {
  const { id } = Route.useParams()
  // oxlint-disable-next-line subtick/no-unreasoned-state-sync -- records the opened match in localStorage for the "new" dots
  useEffect(() => markSeen(id), [id])
  const { preview } = Route.useLoaderData()
  const { clip } = Route.useSearch()
  const navigate = Route.useNavigate()
  const { data, error } = useQuery(matchQuery(id))
  if (error) throw error
  const head = data ? headFromDetail(data) : preview

  return (
    <div className="grid gap-10">
      <MatchHeader id={id} head={head} />
      {/* Until the demo is analyzed there's nothing but its progress; the match fades in after. */}
      <FadeSwap
        swapKey={data ? (analyzed(data) ? 'ready' : 'pending') : 'loading'}
        enterDelay={data ? 0 : 120}
      >
        {data ? (
          analyzed(data) ? (
            <MatchBody data={data} />
          ) : (
            <MatchProgress match={data.match} />
          )
        ) : (
          <BodySkeleton />
        )}
      </FadeSwap>
      <ClipViewerDialog
        clipId={clip}
        source={{ match: id }}
        onSelect={(next) =>
          navigate({
            search: { clip: next },
            mask: clipMask(next),
            replace: true,
            resetScroll: false,
          })
        }
        onClose={() => navigate({ search: {}, resetScroll: false })}
      />
    </div>
  )
}

/** The parser has written the match's stats; before that it only has a pipeline status. */
const analyzed = (data: MatchDetail) =>
  data.players.length > 0 || data.match.status === 'ready' || data.match.status === 'recording'

/** The Highlights section as it will look: its heading, and stand-ins for the buttons and cards. */
const BodySkeleton = () => (
  <section aria-hidden className="min-w-0">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <h2 className="font-display text-heading tracking-tight">Highlights</h2>
      <div className="flex items-center gap-3">
        <Skeleton className="h-9 w-20 rounded-control sm:w-32" />
        <Skeleton className="h-9 w-36 rounded-control" />
      </div>
    </div>
    <div className="grid gap-x-5 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 3 }, (_, i) => (
        <HighlightCardSkeleton key={i} />
      ))}
    </div>
  </section>
)

function MatchHeader({ id, head }: { id: string; head: MatchHead | null }) {
  const me = useViewer()
  const retry = useRetryMatch({ inlineError: true })
  const cancel = useCancelMatch({ inlineError: true })
  const progress = useMatchProgress(id, head?.status ?? 'ready')
  const canManage = Boolean(me && head && (head.mine || me.user.isAdmin))
  const canRetry = canManage && head && (head.status === 'failed' || head.status === 'expired')
  const canCancel = canManage && head && isProcessing(head.status)
  const error = retry.error ?? cancel.error

  return (
    <div>
      <BackLink
        fallback={
          me ? { pathname: '/matches', label: 'Matches' } : { pathname: '/', label: 'Highlights' }
        }
        className="mb-4"
      />
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between md:gap-4">
        <FadeSwap swapKey={head ? 'ready' : 'pending'}>
          {head ? (
            <div className="flex items-center gap-4">
              <MapIcon map={head.map} className="size-14 text-section" />
              <div>
                <h1 className="font-display text-hero tracking-tight">
                  {matchName(head.map, head.status)}
                </h1>
                <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 text-body text-muted">
                  <span>{formatDate(head.playedAt)}</span>
                  {head.roundsPlayed !== null && (
                    <>
                      <span aria-hidden>·</span>
                      <span>{head.roundsPlayed} rounds</span>
                    </>
                  )}
                  {head.mode && head.mode !== 'other' && (
                    <>
                      <span aria-hidden>·</span>
                      <span className="capitalize">{head.mode}</span>
                    </>
                  )}
                  <MatchStatusBadge
                    status={head.status}
                    cancelled={head.cancelled}
                    progress={progress}
                    className="ml-1.5"
                  />
                  {/* The buttons overhang the 20px line instead of making it taller. */}
                  {canRetry && (
                    <Button
                      size="sm"
                      variant="secondary"
                      className="-my-2 ml-1"
                      onClick={() => retry.mutate(id)}
                      loading={retry.isPending}
                    >
                      <RotateCw /> {head.cancelled ? 'Resume' : 'Retry'}
                    </Button>
                  )}
                  {canCancel && (
                    <Button
                      size="sm"
                      variant="ghost"
                      tone="danger"
                      className="-my-2 ml-1"
                      onClick={() => cancel.mutate(id)}
                      loading={cancel.isPending}
                    >
                      <CircleStop /> Cancel
                    </Button>
                  )}
                </p>
                {error && (
                  <p className="mt-1.5 text-body text-danger select-text">
                    {error.message === 'forbidden'
                      ? 'Only players who imported this match can change its processing.'
                      : 'Something went wrong. Try again in a moment.'}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-4">
              <Skeleton className="size-14" />
              <div>
                <Skeleton className="h-10 w-48" />
                <Skeleton className="mt-1.5 h-5 w-56" />
              </div>
            </div>
          )}
        </FadeSwap>
        {head?.score && (
          <div className="flex justify-center border-t pt-6 transition-opacity duration-200 ease-out-quart starting:opacity-0 md:justify-end md:border-0 md:pt-0">
            {/* Equal side columns keep the colon (and the result under it) at the true center. */}
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-x-3 font-mono text-hero tabular-nums">
              <span
                className={cn(
                  'text-right',
                  head.hasPlayer && head.score.result === 'win' && 'text-success',
                  head.hasPlayer && head.score.result === 'loss' && 'text-danger',
                )}
              >
                {head.score.own}
              </span>
              <span className="text-muted">:</span>
              <span>{head.score.enemy}</span>
              {head.hasPlayer && (
                <span className="col-span-3 mt-3 text-center font-sans md:mt-1.5 text-body text-muted capitalize">
                  {head.score.result}
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function MatchBody({ data }: { data: MatchDetail }) {
  const signedIn = useViewer() !== null
  const myPlayer = data.players.find((p) => p.steamId === data.viewerSteamId)
  const [shown, setShown] = useState<PlayerSearch>({ me: myPlayer ? true : undefined })
  const scope = matchPlayerScope(
    data,
    data.highlights.filter((h) => h.clip),
    shown,
  )

  const highlights = data.highlights.filter((h) => scope.includes(h.steamId))
  const clips = highlights.filter((h) => h.clip)
  // Asked for and not out yet; candidates are picked on the Create highlights page.
  // In the order the recorder works through them (demo order).
  const queue = highlights
    .filter((h) => !h.clip && (h.status === 'queued' || h.status === 'failed'))
    .toSorted((a, b) => a.startTick - b.startTick)
  const canCreate = data.highlights.some((h) => h.status === 'candidate')
  const offerCreate = signedIn && canCreate
  const players = new Map(
    data.players.map((p) => [p.steamId, { name: p.name, avatarUrl: p.avatarUrl }]),
  )

  const playerOf = (steamId: string) => players.get(steamId) ?? { name: 'Unknown', avatarUrl: null }

  return (
    <div className="grid gap-10">
      {/* A grid item grows to its widest row unless told not to; that widened the whole page. */}
      <section className="min-w-0">
        {/* Title, Create and the tabs don't fit a phone side by side: the actions wrap under. */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <h2 className="font-display text-heading tracking-tight">Highlights</h2>
          <div className="flex items-center gap-3">
            {offerCreate && (
              <Button
                variant="primary"
                size="sm"
                render={<Link to="/matches/$id/create" params={{ id: data.match.id }} />}
              >
                <Plus />
                {/* One flex item, so the button's gap doesn't widen the space before "more". */}
                <span>
                  Create<span className="max-sm:hidden"> more</span>
                </span>
              </Button>
            )}
            {data.highlights.length > 0 && (
              <PlayerPicker
                players={scope.players}
                mySteamIds={scope.mySteamIds}
                playedWith={scope.hasParty}
                align="end"
                search={shown}
                onChange={setShown}
              />
            )}
          </div>
        </div>
        {/* Placeholder and sections are always mounted, so each fades in and out (and the page
          eases to the new height) as clips and the queue come and go. */}
        <Presence show={clips.length === 0 && queue.length === 0}>
          <p className="rounded-2xl border border-dashed px-6 py-10 text-center text-body text-muted">
            {data.match.status !== 'ready'
              ? 'Highlights appear once the demo is analyzed.'
              : canCreate
                ? 'Nothing recorded yet.'
                : 'No standout moments in this match.'}
          </p>
        </Presence>
        {/* No gap: the Queue's box stays (at no height) while empty, so it spaces itself. */}
        <div className="grid grid-cols-[minmax(0,1fr)]">
          {/* The box eases to the grid's height as clips come and go. */}
          <AutoHeight innerClassName="grid gap-x-5 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
            <FadeList>
              {clips.map((h) => (
                <FadeItem key={h.id}>
                  <HighlightCard
                    highlight={{ ...h, clip: h.clip!, map: data.match.map }}
                    player={playerOf(h.steamId)}
                    context={`Round ${h.round}`}
                  />
                </FadeItem>
              ))}
            </FadeList>
          </AutoHeight>
          {/* Cancelled and recorded moments fade out; the block goes with the last one. */}
          <Presence show={queue.length > 0}>
            {/* Long titles truncate instead of widening the page. */}
            <div className={cn('min-w-0', clips.length > 0 && 'pt-10')}>
              <h3 className="mb-2 text-body font-medium text-muted">Queue</h3>
              {/* Eases to its new height as rows come and go, so the border never jumps. */}
              <AutoHeight className="-mx-4 border-y bg-surface md:mx-0 md:rounded-2xl md:border-x">
                <FadeList>
                  {queue.map((m) => (
                    <FadeItem key={m.id} className="border-b last:border-0">
                      <MomentRow
                        moment={m}
                        match={data}
                        player={scope.single ? undefined : playerOf(m.steamId)}
                        owner={playerOf(m.steamId)}
                      />
                    </FadeItem>
                  ))}
                </FadeList>
              </AutoHeight>
            </div>
          </Presence>
        </div>
      </section>

      {data.rounds.length > 0 && (
        <RoundTimeline
          data={data}
          viewerSteamId={myPlayer?.steamId}
          viewerTeam={myPlayer?.startingSide}
        />
      )}
      {data.players.length > 0 && <Scoreboard data={data} viewerSteamId={data.viewerSteamId} />}
      {data.performance.length > 0 && <MatchPerformance comparison={data.performance} />}
    </div>
  )
}
