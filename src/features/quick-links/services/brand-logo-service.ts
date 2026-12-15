import { getBuiltinBrandId } from './brand-icons'
import { getSiteHostname } from './site-brand'
import { SVG_ICON_MAX_BYTES, sanitizeSvgIcon } from './svg-icon'

const SIMPLE_ICONS_CDN = 'https://cdn.simpleicons.org'
const FETCH_TIMEOUT_MS = 3_000

const MULTI_PART_TLDS = new Set([
  'co.uk',
  'org.uk',
  'ac.uk',
  'com.cn',
  'org.cn',
  'net.cn',
  'gov.cn',
  'edu.cn',
  'com.hk',
  'com.tw',
  'co.jp',
  'ne.jp',
  'or.jp',
  'com.au',
  'co.kr',
  'com.sg',
  'com.br',
])

const RESERVED_HOSTS = new Set([
  'localhost',
  'example.com',
  'example.org',
  'example.net',
  'example.edu',
])

const DOMAIN_SLUG_ALIASES: Readonly<Record<string, string>> = {
  'nextjs.org': 'nextdotjs',
  'react.dev': 'react',
  'reactjs.org': 'react',
  'vuejs.org': 'vuedotjs',
  'nodejs.org': 'nodedotjs',
  'typescriptlang.org': 'typescript',
  'tailwindcss.com': 'tailwindcss',
  'vitejs.dev': 'vite',
  'vitest.dev': 'vitest',
  'playwright.dev': 'playwright',
  'svelte.dev': 'svelte',
  'astro.build': 'astro',
  'nuxt.com': 'nuxtdotjs',
  'angular.dev': 'angular',
  'angular.io': 'angular',
  'bun.sh': 'bun',
  'deno.com': 'deno',
  'deno.land': 'deno',
  'python.org': 'python',
  'pypi.org': 'pypi',
  'rust-lang.org': 'rust',
  'crates.io': 'rust',
  'go.dev': 'go',
  'golang.org': 'go',
  'flutter.dev': 'flutter',
  'developer.mozilla.org': 'mdnwebdocs',
  'mdn.dev': 'mdnwebdocs',
  'huggingface.co': 'huggingface',
  'perplexity.ai': 'perplexity',
  'deepseek.com': 'deepseek',
  'cursor.com': 'cursor',
  'cursor.sh': 'cursor',
  'raycast.com': 'raycast',
  'obsidian.md': 'obsidian',
  'feishu.cn': 'lark',
  'yuque.com': 'yuque',
  'aliyun.com': 'alibabacloud',
  'leetcode.com': 'leetcode',
  'leetcode.cn': 'leetcode',
  'music.163.com': 'neteasecloudmusic',
  'store.steampowered.com': 'steam',
  'steamcommunity.com': 'steam',
  'drive.google.com': 'googledrive',
  'docs.google.com': 'googledocs',
  'calendar.google.com': 'googlecalendar',
  'maps.google.com': 'googlemaps',
  'cloud.google.com': 'googlecloud',
  'aws.amazon.com': 'amazonaws',
  'azure.microsoft.com': 'microsoftazure',
  'home-assistant.io': 'homeassistant',
  'proton.me': 'proton',
  'protonmail.com': 'protonmail',
  'juejin.cn': 'juejin',
  'gitee.com': 'gitee',
  'weibo.com': 'sinaweibo',
  'douban.com': 'douban',
  'xiaohongshu.com': 'xiaohongshu',
  'taobao.com': 'taobao',
  'jd.com': 'jd',
  'douyin.com': 'tiktok',
  'tiktok.com': 'tiktok',
  'codepen.io': 'codepen',
  'codesandbox.io': 'codesandbox',
  'dribbble.com': 'dribbble',
  'behance.net': 'behance',
  'medium.com': 'medium',
  'substack.com': 'substack',
  'dropbox.com': 'dropbox',
  'trello.com': 'trello',
  'atlassian.com': 'atlassian',
  'postman.com': 'postman',
  'jetbrains.com': 'jetbrains',
  'supabase.com': 'supabase',
  'stripe.com': 'stripe',
  'netlify.com': 'netlify',
  'shopify.com': 'shopify',
  'canva.com': 'canva',
  'miro.com': 'miro',
  'airtable.com': 'airtable',
  'webflow.com': 'webflow',
  'sentry.io': 'sentry',
  'grafana.com': 'grafana',
  'kubernetes.io': 'kubernetes',
  'terraform.io': 'terraform',
  'bitbucket.org': 'bitbucket',
  'kaggle.com': 'kaggle',
  'coursera.org': 'coursera',
  'duolingo.com': 'duolingo',
  'unsplash.com': 'unsplash',
  'pexels.com': 'pexels',
  'pinterest.com': 'pinterest',
  'whatsapp.com': 'whatsapp',
  'paypal.com': 'paypal',
  'adobe.com': 'adobe',
  'zoom.us': 'zoom',
  'loom.com': 'loom',
  'mongodb.com': 'mongodb',
  'redis.io': 'redis',
  'postgresql.org': 'postgresql',
  'prisma.io': 'prisma',
  'blender.org': 'blender',
  'bitwarden.com': 'bitwarden',
  'tailscale.com': 'tailscale',
  'plex.tv': 'plex',
  'jellyfin.org': 'jellyfin',
  'linkedin.com': 'linkedin',
  'slack.com': 'slack',
  'amazon.com': 'amazon',
}

export type BrandLogoResolution =
  | { readonly kind: 'builtin' }
  | { readonly kind: 'svg'; readonly dataUri: string }
  | { readonly kind: 'none' }

function isPrivateOrReservedHost(hostname: string): boolean {
  if (!hostname || RESERVED_HOSTS.has(hostname)) return true
  if (
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.test') ||
    hostname.endsWith('.invalid') ||
    hostname.endsWith('.example')
  ) {
    return true
  }
  // IPv4 or bracketed IPv6 literals
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname) || hostname.includes(':')) return true
  return false
}

export function hasBuiltinBrandLogo(url: string): boolean {
  return Boolean(getBuiltinBrandId(getSiteHostname(url)))
}

export function resolveBrandLogoSlug(hostname: string | undefined): string | null {
  if (!hostname || isPrivateOrReservedHost(hostname)) return null
  const normalized = hostname.replace(/^www\./, '')
  if (DOMAIN_SLUG_ALIASES[normalized]) return DOMAIN_SLUG_ALIASES[normalized]
  const parts = normalized.split('.').filter(Boolean)
  if (parts.length < 2) return null
  const tailTwo = parts.slice(-2).join('.')
  const registrable =
    MULTI_PART_TLDS.has(tailTwo) && parts.length >= 3 ? parts.slice(-3).join('.') : tailTwo
  if (DOMAIN_SLUG_ALIASES[registrable]) return DOMAIN_SLUG_ALIASES[registrable]
  const sld =
    MULTI_PART_TLDS.has(tailTwo) && parts.length >= 3
      ? parts[parts.length - 3]
      : parts[parts.length - 2]
  const slug = sld.toLowerCase().replace(/[^a-z0-9]/g, '')
  return slug.length >= 3 && slug.length <= 32 ? slug : null
}

function isVeryDarkHex(hex: string): boolean {
  const match = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex.trim())
  if (!match) return false
  const [r, g, b] = match.slice(1).map((part) => parseInt(part, 16) / 255)
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return luminance < 0.08
}

/** Wrap near-black monochrome SVGs in a subtle light rounded plate so they remain legible in dark mode. */
function adaptMonochromeBrandSvg(source: string): string {
  const rootMatch = /<svg\b([^>]*)>([\s\S]*?)<\/svg>/i.exec(source)
  if (!rootMatch) return source
  const attrs = rootMatch[1]
  const inner = rootMatch[2]
  const fillMatch = /\bfill=["'](#[0-9a-f]{6})["']/i.exec(attrs)
  if (!fillMatch || !isVeryDarkHex(fillMatch[1])) return source
  const fill = fillMatch[1]
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="5.5" fill="#FFFFFF"/><g fill="${fill}" transform="translate(3.5 3.5) scale(0.7083)">${inner}</g></svg>`
}

/**
 * Resolve an HD brand logo for a website URL during explicit Add or Refresh actions.
 * Priority: built-in HD vector mark -> CORS HD vector brand SVG -> none (falls back to text or optional browser cache).
 */
export async function fetchBrandLogoSvg(
  url: string,
  cancellation?: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<BrandLogoResolution> {
  if (cancellation?.aborted) throw cancellation.reason
  const hostname = getSiteHostname(url)
  if (!hostname) return { kind: 'none' }
  if (getBuiltinBrandId(hostname)) return { kind: 'builtin' }
  const slug = resolveBrandLogoSlug(hostname)
  if (!slug) return { kind: 'none' }

  const controller = new AbortController()
  const onAbort = () => controller.abort(cancellation?.reason)
  cancellation?.addEventListener('abort', onAbort, { once: true })
  const timer = setTimeout(() => controller.abort(new Error('timeout')), FETCH_TIMEOUT_MS)
  try {
    const response = await fetcher(`${SIMPLE_ICONS_CDN}/${encodeURIComponent(slug)}`, {
      method: 'GET',
      mode: 'cors',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
    })
    if (!response.ok) return { kind: 'none' }
    const contentType = response.headers.get('content-type')?.toLowerCase() ?? ''
    if (!contentType.includes('svg')) return { kind: 'none' }
    const text = await response.text()
    if (!text || new TextEncoder().encode(text).byteLength > SVG_ICON_MAX_BYTES) {
      return { kind: 'none' }
    }
    const adapted = adaptMonochromeBrandSvg(text)
    const dataUri = sanitizeSvgIcon(adapted)
    return { kind: 'svg', dataUri }
  } catch (error) {
    if (cancellation?.aborted) throw error
    return { kind: 'none' }
  } finally {
    clearTimeout(timer)
    cancellation?.removeEventListener('abort', onAbort)
  }
}
