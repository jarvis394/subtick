import { and, desc, eq, inArray, lt, schema, sql } from '@subtick/db'
import { comparePerformance, isCancelled, isShareCode } from '@subtick/domain'
import { Elysia } from 'elysia'
import { z } from 'zod'
import type { Context } from '../context'
import { actorOf, cancelMatch, importShareCode, retryMatch } from '../services/matches'
import { syncNow } from '../services/sync-now'
import { withParties } from '../services/parties'
import { getProfiles } from '../services/profiles'
import { notOneKill, withClipUrls } from '../services/highlights'
import { earlierStats } from '../services/baseline'
import { authGuard, connectedUserIds } from './guard'

const PAGE_SIZE = 20

const {
  match,
  userMatch,
  matchPlayer,
  round,
  kill,
  highlight,
  clip,
  steamLink,
  user: account,
} = schema

export const matchRoutes = (ctx: Context) => {
  const { db, auth } = ctx

  /** Newest played first; a match not resolved yet sorts by when it was found. */
  const playedOrDiscovered = sql`coalesce(${match.playedAt}, ${userMatch.discoveredAt})`

  /** Spending or stopping pipeline work is for people who have the match, and admins. */
  const canManage = async (
    user: { id: string; role?: string | null },
    headers: Headers,
    matchId: string,
  ) => {
    if (user.role === 'admin') return true
    const ids = await connectedUserIds(auth, headers, user.id)
    const [own] = await db
      .select({ matchId: userMatch.matchId })
      .from(userMatch)
      .where(and(eq(userMatch.matchId, matchId), inArray(userMatch.userId, ids)))

    return Boolean(own)
  }

  return new Elysia({ prefix: '/matches' })
    .use(authGuard(auth))
    .get(
      '/',
      async ({ user, query, request }) => {
        // Every account signed in here: the list is the browser's, not just the active account's.
        const ids = await connectedUserIds(auth, request.headers, user.id)
        const rows = await db
          .select({
            id: match.id,
            status: match.status,
            error: match.error,
            map: match.map,
            playedAt: match.playedAt,
            roundsPlayed: match.roundsPlayed,
            scoreStartedCt: match.scoreStartedCt,
            scoreStartedT: match.scoreStartedT,
            discoveredAt: userMatch.discoveredAt,
            steamId: userMatch.steamId,
            /** Which signed-in account the match is listed for. */
            userId: userMatch.userId,
            mode: match.mode,
            shareCode: match.shareCode,
            /** Valve's copy, until it expires; subtick keeps its own for parsing. */
            demoUrl: match.demoUrl,
            demoExpiresAt: match.demoExpiresAt,
            player: {
              startingSide: matchPlayer.startingSide,
              stats: matchPlayer.stats,
              rank: matchPlayer.rank,
            },
            highlightCount: sql<number>`(
              select count(*)::int from ${highlight}
              where ${highlight.matchId} = ${match.id} and ${highlight.steamId} = ${userMatch.steamId}
                and ${notOneKill}
            )`,
          })
          .from(userMatch)
          .innerJoin(match, eq(match.id, userMatch.matchId))
          .leftJoin(
            matchPlayer,
            and(eq(matchPlayer.matchId, match.id), eq(matchPlayer.steamId, userMatch.steamId)),
          )
          .where(
            and(
              inArray(userMatch.userId, ids),
              query.cursor ? lt(playedOrDiscovered, new Date(query.cursor)) : undefined,
            ),
          )
          .orderBy(desc(playedOrDiscovered))
          .limit(query.limit)

        // Two accounts here may share a match; it's listed once, as the active account's if theirs.
        const byMatch = new Map<string, (typeof rows)[number]>()
        for (const row of rows) {
          if (!byMatch.has(row.id) || row.userId === user.id) byMatch.set(row.id, row)
        }

        return {
          items: rows
            .filter((row) => byMatch.get(row.id) === row)
            .map(({ error, ...row }) => ({
              ...row,
              cancelled: isCancelled({ status: row.status, error }),
            })),
          nextCursor:
            rows.length === query.limit
              ? (rows.at(-1)!.playedAt ?? rows.at(-1)!.discoveredAt).toISOString()
              : null,
        }
      },
      {
        auth: true,
        query: z.object({
          cursor: z.iso.datetime().optional(),
          limit: z.coerce.number().int().min(1).max(PAGE_SIZE).default(PAGE_SIZE),
        }),
      },
    )
    .get(
      '/:id',
      async ({ user, params, status, request }) => {
        const [row] = await db.select().from(match).where(eq(match.id, params.id))
        if (!row) return status(404, { error: 'not_found' as const })

        const ids = user ? await connectedUserIds(auth, request.headers, user.id) : []
        const [players, rounds, kills, highlights, viewers] = await Promise.all([
          db.select().from(matchPlayer).where(eq(matchPlayer.matchId, row.id)),
          db.select().from(round).where(eq(round.matchId, row.id)).orderBy(round.number),
          db.select().from(kill).where(eq(kill.matchId, row.id)).orderBy(kill.tick),
          db
            .select({ highlight, clip })
            .from(highlight)
            .leftJoin(clip, eq(clip.highlightId, highlight.id))
            .where(and(eq(highlight.matchId, row.id), notOneKill))
            .orderBy(desc(highlight.score)),
          db
            .select({ steamId: userMatch.steamId, userId: userMatch.userId })
            .from(userMatch)
            .where(and(eq(userMatch.matchId, row.id), inArray(userMatch.userId, ids))),
        ])
        // The active account's player decides the perspective; another account here stands in.
        const viewer = viewers.find((v) => v.userId === user?.id) ?? viewers[0]

        const requesterIds = [
          ...new Set(
            highlights.flatMap((h) => (h.highlight.requestedBy ? [h.highlight.requestedBy] : [])),
          ),
        ]
        const [profiles, partied, requesters] = await Promise.all([
          getProfiles(
            ctx,
            players.map((p) => p.steamId),
          ),
          withParties(ctx, row.id, players),
          requesterIds.length
            ? db
                .select({ id: account.id, name: account.name, image: account.image })
                .from(account)
                .where(inArray(account.id, requesterIds))
            : [],
        ])
        const requesterById = new Map(requesters.map((r) => [r.id, r]))
        const own = viewer && players.find((p) => p.steamId === viewer.steamId)
        const earlier = await earlierStats(
          ctx,
          players.map((p) => p.steamId),
          row,
        )
        const admin = user?.role === 'admin'
        const owns = Boolean(viewer)
        const { shareCode: _, demoKey: __, error: ___, parties: ____, ...publicMatch } = row

        return {
          match: { ...publicMatch, cancelled: isCancelled(row) },
          /** The viewer's player in this match, if they played it. */
          viewerSteamId: viewer?.steamId ?? null,
          /** Every player here from an account signed in to this browser. */
          viewerSteamIds: [...new Set(viewers.map((v) => v.steamId))],
          /** The viewer's stats here against their usual level; empty without enough history. */
          performance: own ? comparePerformance(own.stats, earlier.get(own.steamId) ?? []) : [],
          players: partied.map((p) => ({
            /** Impact against the player's own median of earlier matches; null without enough. */
            personal:
              comparePerformance(p.stats, earlier.get(p.steamId) ?? []).find(
                (c) => c.metric === 'impact',
              )?.delta ?? null,
            ...p,
            avatarUrl: profiles.get(p.steamId)?.avatarUrl ?? null,
            vanity: profiles.get(p.steamId)?.vanity ?? null,
          })),
          rounds,
          kills,
          highlights: withClipUrls(ctx, highlights).map((h, i) => {
            const { requestedBy } = highlights[i]!.highlight
            const requester = requestedBy ? requesterById.get(requestedBy) : undefined

            return {
              ...h,
              /** Who asked for it to be recorded; null when subtick queued it itself. */
              requester: requester
                ? {
                    name: requester.name,
                    image: requester.image ?? null,
                    isViewer: requester.id === user?.id,
                  }
                : null,
              /** The viewer may take it off the queue (mirrors the cancel endpoint's rule). */
              canCancel: admin || requestedBy === user?.id || (requestedBy === null && owns),
            }
          }),
        }
      },
      { viewer: true, params: z.object({ id: z.string().regex(/^\d+$/) }) },
    )
    .post(
      '/import',
      async ({ user, body, status }) => {
        const links = await db
          .select({ steamId: steamLink.steamId })
          .from(steamLink)
          .where(eq(steamLink.userId, user.id))
        const steamId = body.steamId ?? links[0]?.steamId
        if (!steamId || !links.some((l) => l.steamId === steamId)) {
          return status(409, { error: 'steam_not_linked' as const })
        }

        return importShareCode(ctx, { userId: user.id, steamId, shareCode: body.shareCode })
      },
      {
        auth: true,
        body: z.object({
          shareCode: z
            .string()
            .trim()
            .refine(isShareCode, 'Expected CSGO-xxxxx-xxxxx-xxxxx-xxxxx-xxxxx'),
          steamId: z.string().optional(),
        }),
      },
    )
    .post(
      '/:id/retry',
      async ({ user, params, status, request }) => {
        if (!(await canManage(user, request.headers, params.id))) {
          return status(403, { error: 'forbidden' as const })
        }
        const result = await retryMatch(ctx, params.id)
        if (!result) return status(404, { error: 'not_found' as const })

        return { status: result }
      },
      { auth: true, params: z.object({ id: z.string().regex(/^\d+$/) }) },
    )
    .post(
      '/:id/cancel',
      async ({ user, params, status }) => {
        // Who may stop what (stages, other people's requests) is decided per item inside.
        const result = await cancelMatch(ctx, params.id, actorOf(user))
        if (!result) return status(404, { error: 'not_found' as const })
        if (result === 'forbidden') return status(403, { error: 'forbidden' as const })

        return { status: result }
      },
      { auth: true, params: z.object({ id: z.string().regex(/^\d+$/) }) },
    )
    .post(
      '/refresh',
      async ({ user }) => {
        const links = await db
          .select({ steamId: steamLink.steamId })
          .from(steamLink)
          .where(eq(steamLink.userId, user.id))

        return syncNow(
          ctx,
          user.id,
          links.map((l) => l.steamId),
        )
      },
      { auth: true },
    )
}
