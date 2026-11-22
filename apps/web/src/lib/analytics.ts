import { OpenPanel } from '@openpanel/web'

const apiUrl = import.meta.env.VITE_OPENPANEL_API_URL || 'https://openpanel.yekushev.dev/api'

let instance: OpenPanel | null = null

export function initAnalytics() {
  if (instance) return instance

  const clientId = import.meta.env.VITE_OPENPANEL_CLIENT_ID
  if (!clientId) return null

  instance = new OpenPanel({
    clientId,
    apiUrl,
    trackScreenViews: true,
    trackOutgoingLinks: true,
    trackAttributes: true,
  })

  return instance
}
