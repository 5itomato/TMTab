import { normalizeLinkUrl } from './link-url'

export type SiteBrand = 'google' | 'github' | 'youtube' | 'bilibili' | 'zhihu' | 'wikipedia'

const BRAND_DOMAINS: readonly [SiteBrand, readonly string[]][] = [
  ['google', ['google.com']],
  ['github', ['github.com']],
  ['youtube', ['youtube.com', 'youtu.be']],
  ['bilibili', ['bilibili.com']],
  ['zhihu', ['zhihu.com']],
  ['wikipedia', ['wikipedia.org']],
]

/** URL paths, credentials, query strings, fragments and ports never leave this boundary. */
export function getSiteHostname(url: string): string | undefined {
  try {
    return new URL(normalizeLinkUrl(url)).hostname.toLowerCase().replace(/\.$/, '')
  } catch {
    return undefined
  }
}

export function getSiteBrand(hostname: string | undefined): SiteBrand | undefined {
  if (!hostname) return undefined
  return BRAND_DOMAINS.find(([, domains]) =>
    domains.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`)),
  )?.[0]
}

/** Generate a crisp 1-2 character text mark when no HD brand logo is available. */
export function getShortcutTextMark(title: string, url = ''): string {
  const t = title.trim()
  if (!t)
    return (
      getSiteHostname(url)
        ?.replace(/^www\./, '')[0]
        ?.toUpperCase() || '链'
    )
  const c = Array.from(t)
  if (!/^[A-Za-z0-9]$/.test(c[0])) return c[0].toUpperCase()
  const w = t.split(/[\s\-_./]+/).filter(Boolean)
  if (w.length > 1 && /^[A-Za-z0-9]/.test(w[1])) return (w[0][0] + w[1][0]).toUpperCase()
  return (c.length === 2 && /^[A-Za-z0-9]{2}$/.test(t) ? t : c[0]).toUpperCase()
}
