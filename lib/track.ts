/**
 * One place for site events. Each event goes to Google Analytics (when NEXT_PUBLIC_GA_ID is set)
 * and to the Meta Pixel. Never pass anything a visitor typed: no names, towns, emails or phones.
 */

type Params = Record<string, string | number>

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
    fbq?: (...args: unknown[]) => void
  }
}

export function track(event: string, params: Params = {}) {
  if (typeof window === 'undefined') return
  window.gtag?.('event', event, params)
  window.fbq?.('trackCustom', event, params)
}

const SOURCE_KEY = 'kn_source'

/** Remembers how this visit began: the first page, and the site or campaign that sent them. */
export function rememberSource() {
  try {
    if (sessionStorage.getItem(SOURCE_KEY)) return
    const url = new URL(window.location.href)
    let from = url.searchParams.get('utm_source') ?? ''
    if (!from && document.referrer) {
      const host = new URL(document.referrer).hostname
      if (host !== url.hostname) from = host
    }
    const campaign = url.searchParams.get('utm_campaign')
    sessionStorage.setItem(
      SOURCE_KEY,
      `${from || 'direct'}${campaign ? ` (${campaign})` : ''}, landed on ${url.pathname}`.slice(0, 200),
    )
  } catch {
    // Storage can be blocked; the lead still sends without a source.
  }
}

export function getSource(): string {
  try {
    return sessionStorage.getItem(SOURCE_KEY) ?? 'unknown'
  } catch {
    return 'unknown'
  }
}
