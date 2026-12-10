import { Elysia } from 'elysia'
import type { Context } from './context'
import { adminRoutes } from './routes/admin'
import { devRoutes } from './routes/dev'
import { eventRoutes } from './routes/events'
import { highlightRoutes } from './routes/highlights'
import { matchRoutes } from './routes/matches'
import { meRoutes } from './routes/me'
import { metaRoutes } from './routes/meta'
import { playerRoutes } from './routes/players'
import { queueRoutes } from './routes/queue'
import { recorderAgentRoutes } from './routes/recorder-agent'
import { steamLinkRoutes } from './routes/steam-links'

export const createApp = (ctx: Context) =>
  new Elysia()
    // better-auth owns /api/auth/* (email + password, Steam OpenID, sessions).
    .mount(ctx.auth.handler)
    .group('/api', (api) =>
      api
        .get('/health', () => ({ ok: true as const }))
        .use(meRoutes(ctx))
        .use(metaRoutes(ctx))
        .use(steamLinkRoutes(ctx))
        .use(matchRoutes(ctx))
        .use(playerRoutes(ctx))
        .use(highlightRoutes(ctx))
        .use(queueRoutes(ctx))
        .use(eventRoutes(ctx))
        .use(adminRoutes(ctx))
        .use(recorderAgentRoutes(ctx))
        .use(devRoutes(ctx)),
    )
    .onError(({ code, error, request }) => {
      if (code === 'VALIDATION' || code === 'NOT_FOUND') return
      ctx.log.error({ method: request.method, url: request.url, code }, 'request failed', error)
    })

/** Imported by the web app for an end-to-end typed Eden Treaty client. */
export type App = ReturnType<typeof createApp>
