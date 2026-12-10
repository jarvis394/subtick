import { and, eq, schema } from '@subtick/db'
import { Elysia } from 'elysia'
import { z } from 'zod'
import type { Context } from '../context'
import { pageMeta, renderMeta } from '../services/page-meta'

const { highlight, clip } = schema

/**
 * Link previews for the web app. nginx includes `/api/meta?path=` into index.html's `<head>`
 * (SSI), so crawlers that don't run scripts still see each page's title and card.
 */
export const metaRoutes = (ctx: Context) => {
  const recordedClip = async (id: string) => {
    const [row] = await ctx.db
      .select({ videoKey: clip.videoKey, thumbnailKey: clip.thumbnailKey })
      .from(clip)
      .innerJoin(highlight, eq(highlight.id, clip.highlightId))
      .where(and(eq(clip.highlightId, id), eq(highlight.status, 'recorded')))

    return row
  }

  return (
    new Elysia({ prefix: '/meta' })
      .get(
        '/',
        async ({ query, set }) => {
          const meta = await pageMeta(ctx, query.path).catch((error: unknown) => {
            ctx.log.warn({ path: query.path }, 'page meta failed', error)

            return pageMeta(ctx, '/')
          })
          set.headers['content-type'] = 'text/html; charset=utf-8'
          set.headers['cache-control'] = 'no-store'

          return renderMeta(meta, ctx.env.PUBLIC_URL, query.path)
        },
        { query: z.object({ path: z.string().startsWith('/').max(512) }) },
      )
      // Stable URLs for preview cards: a presigned one would expire in a crawler's cache.
      .get(
        '/clips/:id/:file',
        async ({ params, status, redirect }) => {
          const row = await recordedClip(params.id)
          if (!row) return status(404, { error: 'not_found' as const })

          return redirect(
            ctx.clips.presign(params.file === 'video' ? row.videoKey : row.thumbnailKey),
            302,
          )
        },
        { params: z.object({ id: z.uuid(), file: z.enum(['poster', 'video']) }) },
      )
  )
}
