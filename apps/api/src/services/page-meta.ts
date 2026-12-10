import { and, desc, eq, schema } from '@subtick/db'
import { mapName } from '@subtick/domain'
import type { Context } from '../context'
import { playedAt } from './highlights'
import { imageUrl, subtickIdentities } from './profile-images'
import { getProfiles, resolvePlayer } from './profiles'

const { highlight, clip, match, matchPlayer } = schema

const SITE = 'subtick'
const TAGLINE = 'CS2 highlights, found and clipped from your matches.'

export interface PageMeta {
  title: string
  description: string
  image?: { url: string; width?: number; height?: number }
  video?: { url: string; width: number; height: number }
}

const fallback: PageMeta = { title: SITE, description: TAGLINE }

const dateOf = (date: Date) =>
  date.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })

const clipMeta = async (ctx: Context, id: string): Promise<PageMeta | null> => {
  const [row] = await ctx.db
    .select({ highlight, clip, map: match.map, playedAt, playerName: matchPlayer.name })
    .from(highlight)
    .innerJoin(match, eq(match.id, highlight.matchId))
    .innerJoin(clip, eq(clip.highlightId, highlight.id))
    .innerJoin(
      matchPlayer,
      and(eq(matchPlayer.matchId, highlight.matchId), eq(matchPlayer.steamId, highlight.steamId)),
    )
    .where(and(eq(highlight.id, id), eq(highlight.status, 'recorded')))
  if (!row) return null

  const { width, height } = row.clip

  return {
    title: `${row.playerName} · ${row.highlight.title}`,
    description: `Round ${row.highlight.round} on ${mapName(row.map)}, ${dateOf(row.playedAt)}`,
    image: { url: `/api/meta/clips/${id}/poster`, width, height },
    video: { url: `/api/meta/clips/${id}/video`, width, height },
  }
}

const matchMeta = async (ctx: Context, id: string): Promise<PageMeta | null> => {
  const [row] = await ctx.db
    .select({
      map: match.map,
      playedAt,
      ct: match.scoreStartedCt,
      t: match.scoreStartedT,
    })
    .from(match)
    .where(eq(match.id, id))
  if (!row) return null

  const score = row.ct != null && row.t != null ? ` ${row.ct}:${row.t}` : ''

  return {
    title: `${row.map ? mapName(row.map) : 'CS2 match'}${score}`,
    description: `CS2 match played ${dateOf(row.playedAt)}, with its scoreboard and highlights.`,
  }
}

const playerMeta = async (ctx: Context, slug: string, tab?: string): Promise<PageMeta | null> => {
  const steamId = await resolvePlayer(ctx, slug)
  if (!steamId) return null

  const [identities, profiles, [last]] = await Promise.all([
    subtickIdentities(ctx, [steamId]),
    getProfiles(ctx, [steamId]),
    ctx.db
      .select({ name: matchPlayer.name })
      .from(matchPlayer)
      .innerJoin(match, eq(match.id, matchPlayer.matchId))
      .where(eq(matchPlayer.steamId, steamId))
      .orderBy(desc(playedAt))
      .limit(1),
  ])
  const identity = identities.get(steamId)
  const steam = profiles.get(steamId)
  if (!identity && !last) return null

  const name = identity?.name ?? steam?.personaName ?? last?.name ?? steamId
  const avatar = imageUrl(ctx, identity?.avatarKey ?? null) ?? steam?.avatarUrl

  return {
    title: tab === 'highlights' ? `${name}’s highlights` : name,
    description: `${name}’s CS2 stats, matches and highlight clips.`,
    image: avatar ? { url: avatar } : undefined,
  }
}

const routes: [RegExp, (ctx: Context, ...params: string[]) => Promise<PageMeta | null>][] = [
  [/^\/clips\/([0-9a-f-]{36})\/?$/i, clipMeta],
  [/^\/matches\/([^/]+)\/?$/, matchMeta],
  [/^\/players\/([\w-]{2,32})(?:\/(highlights))?\/?$/, playerMeta],
]

/** What a link preview shows for a web app path; the site's own card when it names nothing. */
export const pageMeta = async (ctx: Context, path: string): Promise<PageMeta> => {
  const route = routes
    .map(([pattern, resolve]) => ({ resolve, params: pattern.exec(path)?.slice(1) }))
    .find((r) => r.params)
  const meta = route && (await route.resolve(ctx, ...route.params!.filter((p) => p !== undefined)))

  return meta ? { ...meta, title: `${meta.title} · ${SITE}` } : fallback
}

const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  )

/** The `<head>` tags for a page, with relative URLs made absolute against `origin`. */
export const renderMeta = (meta: PageMeta, origin: string, path: string) => {
  const tags: [string, string | number | undefined][] = [
    ['og:site_name', SITE],
    ['og:type', meta.video ? 'video.other' : 'website'],
    ['og:url', new URL(path, origin).href],
    ['og:title', meta.title],
    ['og:description', meta.description],
    ['og:image', meta.image && new URL(meta.image.url, origin).href],
    ['og:image:width', meta.image?.width],
    ['og:image:height', meta.image?.height],
    ['og:video', meta.video && new URL(meta.video.url, origin).href],
    ['og:video:type', meta.video && 'video/mp4'],
    ['og:video:width', meta.video?.width],
    ['og:video:height', meta.video?.height],
    ['twitter:card', meta.image?.width ? 'summary_large_image' : 'summary'],
  ]

  return [
    `<title>${escape(meta.title)}</title>`,
    `<meta name="description" content="${escape(meta.description)}" />`,
    ...tags
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) =>
        key.startsWith('twitter:')
          ? `<meta name="${key}" content="${escape(String(value))}" />`
          : `<meta property="${key}" content="${escape(String(value))}" />`,
      ),
  ].join('\n')
}
