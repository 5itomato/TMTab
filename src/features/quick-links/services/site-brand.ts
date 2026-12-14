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
