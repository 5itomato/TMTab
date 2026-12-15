import type { ReactNode } from 'react'

export type BuiltinBrandId =
  | 'google'
  | 'github'
  | 'youtube'
  | 'bilibili'
  | 'zhihu'
  | 'wikipedia'
  | 'x'
  | 'openai'
  | 'claude'
  | 'gemini'
  | 'notion'
  | 'figma'
  | 'discord'
  | 'reddit'
  | 'gitlab'
  | 'vercel'
  | 'cloudflare'
  | 'telegram'
  | 'spotify'
  | 'microsoft'
  | 'apple'
  | 'bing'
  | 'baidu'
  | 'gmail'
  | 'npm'
  | 'docker'
  | 'stackoverflow'
  | 'linear'
  | 'twitch'
  | 'netflix'

const BUILTIN_BRAND_DOMAINS: readonly [BuiltinBrandId, readonly string[]][] = [
  ['gmail', ['mail.google.com']],
  ['gemini', ['gemini.google.com']],
  ['google', ['google.com']],
  ['github', ['github.com']],
  ['youtube', ['youtube.com', 'youtu.be']],
  ['bilibili', ['bilibili.com', 'b23.tv']],
  ['zhihu', ['zhihu.com']],
  ['wikipedia', ['wikipedia.org']],
  ['x', ['x.com', 'twitter.com']],
  ['openai', ['openai.com', 'chatgpt.com']],
  ['claude', ['claude.ai', 'anthropic.com']],
  ['notion', ['notion.so', 'notion.site']],
  ['figma', ['figma.com']],
  ['discord', ['discord.com', 'discord.gg']],
  ['reddit', ['reddit.com']],
  ['gitlab', ['gitlab.com']],
  ['vercel', ['vercel.com']],
  ['cloudflare', ['cloudflare.com']],
  ['telegram', ['t.me', 'telegram.org', 'web.telegram.org']],
  ['spotify', ['spotify.com']],
  ['bing', ['bing.com']],
  ['microsoft', ['microsoft.com', 'live.com', 'office.com']],
  ['apple', ['apple.com', 'icloud.com']],
  ['baidu', ['baidu.com']],
  ['npm', ['npmjs.com']],
  ['docker', ['docker.com']],
  ['stackoverflow', ['stackoverflow.com']],
  ['linear', ['linear.app']],
  ['twitch', ['twitch.tv']],
  ['netflix', ['netflix.com']],
]

export function getBuiltinBrandId(hostname: string | undefined): BuiltinBrandId | undefined {
  if (!hostname) return undefined
  return BUILTIN_BRAND_DOMAINS.find(([, domains]) =>
    domains.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`)),
  )?.[0]
}

export function isBuiltinGraphicBrand(brand: BuiltinBrandId | undefined): boolean {
  return Boolean(brand && brand !== 'zhihu' && brand !== 'wikipedia')
}

export function renderBuiltinBrandMark(brand: BuiltinBrandId): ReactNode {
  switch (brand) {
    case 'google':
      return (
        <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-2 3.02v2.51h3.24c1.9-1.75 2.98-4.33 2.98-7.36Z"
          />
          <path
            fill="#34A853"
            d="M12 22c2.7 0 4.96-.9 6.62-2.41l-3.24-2.51c-.9.6-2.04.97-3.38.97-2.6 0-4.8-1.76-5.6-4.13H3.05v2.6A10 10 0 0 0 12 22Z"
          />
          <path
            fill="#FBBC05"
            d="M6.4 13.92A6 6 0 0 1 6.08 12c0-.67.12-1.32.32-1.92v-2.6H3.05A10 10 0 0 0 2 12c0 1.61.39 3.14 1.05 4.52l3.35-2.6Z"
          />
          <path
            fill="#EA4335"
            d="M12 5.95c1.48 0 2.8.51 3.85 1.5l2.89-2.89A9.63 9.63 0 0 0 12 2a10 10 0 0 0-8.95 5.48l3.35 2.6c.8-2.37 3-4.13 5.6-4.13Z"
          />
        </svg>
      )
    case 'gmail':
      return (
        <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
          <path fill="#4285F4" d="M3 18.5V9.3l3.8 2.8v7.4H4.5A1.5 1.5 0 0 1 3 18.5Z" />
          <path fill="#34A853" d="M17.2 19.5v-7.4L21 9.3v9.2a1.5 1.5 0 0 1-1.5 1h-2.3Z" />
          <path fill="#EA4335" d="M6.8 12.1 12 16l5.2-3.9V7.5L12 11.4 6.8 7.5v4.6Z" />
          <path fill="#FBBC05" d="M21 6.7v2.6l-3.8 2.8V7.5l1.6-1.2c.9-.7 2.2 0 2.2 1.1v-.7Z" />
          <path fill="#C5221F" d="M3 6.7v2.6l3.8 2.8V7.5L5.2 6.3C4.3 5.6 3 6.3 3 7.4v-.7Z" />
        </svg>
      )
    case 'gemini':
      return (
        <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
          <path
            fill="#4E86F5"
            d="M12 2c.6 5.2 4.8 9.4 10 10-5.2.6-9.4 4.8-10 10-.6-5.2-4.8-9.4-10-10 5.2-.6 9.4-4.8 10-10Z"
          />
        </svg>
      )
    case 'github':
      return (
        <svg width="29" height="29" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.18-3.37-1.18-.46-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.89 1.53 2.34 1.09 2.91.83.09-.64.35-1.09.64-1.34-2.22-.25-4.56-1.11-4.56-4.95 0-1.09.39-1.99 1.03-2.69-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.03A9.6 9.6 0 0 1 12 6.97a9.6 9.6 0 0 1 2.5.34c1.91-1.3 2.75-1.03 2.75-1.03.55 1.38.2 2.4.1 2.65.64.7 1.03 1.6 1.03 2.69 0 3.85-2.34 4.69-4.57 4.94.36.31.68.92.68 1.86v2.59c0 .27.18.58.69.48A10 10 0 0 0 12 2Z" />
        </svg>
      )
    case 'youtube':
      return (
        <svg viewBox="0 0 32 24" width="30" height="25" aria-hidden="true">
          <rect x="1" y="3" width="30" height="19" rx="6" fill="#E44F48" />
          <path d="m13 8 8 4.5-8 4.5Z" fill="#fff" />
        </svg>
      )
    case 'bilibili':
      return (
        <svg
          viewBox="0 0 32 32"
          width="29"
          height="29"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <rect x="3" y="9" width="26" height="20" rx="5" />
          <path d="m10 3 4 6m8-6-4 6M9 17v4m14-4v4m-10 3h6" />
        </svg>
      )
    case 'zhihu':
      return <span className="mark-zhihu">知</span>
    case 'wikipedia':
      return <span className="mark-wikipedia">W</span>
    case 'x':
      return (
        <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      )
    case 'openai':
      return (
        <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor" aria-hidden="true">
          <path d="M22.28 9.82a5.98 5.98 0 0 0-.52-4.91 6.05 6.05 0 0 0-6.51-2.9A6.07 6.07 0 0 0 4.98 4.18a5.98 5.98 0 0 0-4 2.9 6.05 6.05 0 0 0 .74 7.1 5.98 5.98 0 0 0 .51 4.91 6.05 6.05 0 0 0 6.51 2.9 5.98 5.98 0 0 0 4.5 2.01 6.06 6.06 0 0 0 5.77-4.21 5.99 5.99 0 0 0 4-2.9 6.06 6.06 0 0 0-.73-7.07Zm-9.02 12.6a4.48 4.48 0 0 1-2.88-1.04l.14-.08 4.78-2.76a.8.8 0 0 0 .39-.68v-6.74l2.02 1.17a.07.07 0 0 1 .04.05v5.58a4.5 4.5 0 0 1-4.49 4.5Zm-9.66-4.12a4.47 4.47 0 0 1-.54-3.01l.14.09 4.78 2.76a.77.77 0 0 0 .78 0l5.84-3.37v2.33a.08.08 0 0 1-.03.06l-4.84 2.79a4.5 4.5 0 0 1-6.13-1.65ZM2.34 7.9a4.49 4.49 0 0 1 2.37-1.97V11.6a.77.77 0 0 0 .39.68l5.81 3.35-2.02 1.17a.08.08 0 0 1-.07 0l-4.83-2.79A4.5 4.5 0 0 1 2.34 7.9Zm16.6 3.86L13.1 8.36l2.02-1.16a.08.08 0 0 1 .07 0l4.83 2.79a4.5 4.5 0 0 1-.68 8.1v-5.67a.79.79 0 0 0-.4-.66Zm2.01-3.02-.14-.09-4.77-2.78a.78.78 0 0 0-.79 0L9.41 9.23V6.9a.07.07 0 0 1 .03-.06l4.83-2.79a4.5 4.5 0 0 1 6.68 4.66ZM8.31 12.86 6.29 11.7a.08.08 0 0 1-.04-.06V6.07a4.5 4.5 0 0 1 7.38-3.45l-.14.08-4.78 2.76a.8.8 0 0 0-.4.68v6.72Zm1.1-2.36 2.6-1.5 2.6 1.5v3l-2.6 1.5-2.6-1.5v-3Z" />
        </svg>
      )
    case 'claude':
      return (
        <svg viewBox="0 0 24 24" width="28" height="28" fill="#D97757" aria-hidden="true">
          <path d="M12 2.5 13.7 9l5.3-4-2.5 6.2L22.5 12l-6 1.8 2.5 6.2-5.3-4L12 21.5 10.3 16 5 20l2.5-6.2L1.5 12l6-1.8L5 4l5.3 4L12 2.5Z" />
        </svg>
      )
    case 'notion':
      return (
        <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor" aria-hidden="true">
          <path d="M4.46 4.21c.75.6 1.03.56 2.43.47l13.21-.8c.28 0 .05-.28-.04-.32l-2.2-1.6c-.42-.32-.98-.7-2.05-.6L3.01 2.3c-.47.04-.56.28-.37.46l1.82 1.45Zm.79 3.08v13.9c0 .75.38 1.03 1.22.98l14.52-.84c.84-.04.94-.56.94-1.16V6.35c0-.6-.24-.93-.75-.88l-15.18.88c-.56.05-.75.33-.75.94Zm14.34.74c.09.42 0 .84-.42.89l-.7.14v10.26c-.61.33-1.17.52-1.64.52-.75 0-.93-.24-1.5-.94l-4.57-7.18v6.95l1.45.33s0 .84-1.17.84l-3.22.18c-.09-.18 0-.65.33-.74l.84-.24V9.85l-1.17-.09c-.09-.42.14-1.03.8-1.07l3.45-.24 4.76 7.28V9.29l-1.21-.14c-.1-.51.28-.89.75-.93l3.22-.19ZM1.94 1.04 15.25.06c1.63-.14 2.05-.05 3.08.7l4.25 2.98c.7.52.93.66.93 1.22v16.38c0 1.02-.37 1.63-1.68 1.72L6.37 24c-.98.05-1.45-.1-1.96-.75L1.28 19.2c-.56-.75-.8-1.31-.8-1.96V2.67c0-.84.38-1.54 1.46-1.63Z" />
        </svg>
      )
    case 'figma':
      return (
        <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
          <path fill="#0ACF83" d="M8.5 22a3.5 3.5 0 0 0 3.5-3.5V15H8.5a3.5 3.5 0 1 0 0 7Z" />
          <path fill="#A259FF" d="M5 12a3.5 3.5 0 0 1 3.5-3.5H12v7H8.5A3.5 3.5 0 0 1 5 12Z" />
          <path fill="#F24E1E" d="M5 5.5A3.5 3.5 0 0 1 8.5 2H12v7H8.5A3.5 3.5 0 0 1 5 5.5Z" />
          <path fill="#FF7262" d="M12 2h3.5a3.5 3.5 0 1 1 0 7H12V2Z" />
          <circle cx="15.5" cy="12" r="3.5" fill="#1ABCFE" />
        </svg>
      )
    case 'discord':
      return (
        <svg viewBox="0 0 24 24" width="28" height="28" fill="#5865F2" aria-hidden="true">
          <path d="M19.8 5.2a16.5 16.5 0 0 0-4.1-1.3l-.5 1a15.4 15.4 0 0 0-6.4 0l-.5-1a16.5 16.5 0 0 0-4.1 1.3C1.6 9.1.9 12.9 1.2 16.6a16.7 16.7 0 0 0 5 2.5l1.1-1.7a10.6 10.6 0 0 1-1.7-.8l.4-.3a11.7 11.7 0 0 0 12 0l.4.3c-.6.3-1.1.6-1.7.8l1.1 1.7a16.7 16.7 0 0 0 5-2.5c.4-4.3-.7-8-3-11.4ZM8.7 14.3c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Zm6.6 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Z" />
        </svg>
      )
    case 'reddit':
      return (
        <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
          <circle cx="12" cy="12" r="10.5" fill="#FF4500" />
          <path
            fill="#FFFFFF"
            d="M17.5 12.2a1.4 1.4 0 0 0-2.4-.9 7 7 0 0 0-3.1-1l.6-2.8 2 .4a1.1 1.1 0 1 0 .2-.8l-2.4-.5a.4.4 0 0 0-.5.3l-.7 3.3a7 7 0 0 0-3.2 1 1.4 1.4 0 1 0-1.5 2.3 2.5 2.5 0 0 0 0 .5c0 2.1 2.4 3.8 5.5 3.8s5.5-1.7 5.5-3.8v-.5a1.4 1.4 0 0 0 0-1.3ZM9.4 13.5a1 1 0 1 1 1-1 1 1 0 0 1-1 1Zm5.2 2.4a3.6 3.6 0 0 1-5.2 0 .3.3 0 0 1 .4-.4 3 3 0 0 0 4.4 0 .3.3 0 0 1 .4.4Zm0-2.4a1 1 0 1 1 1-1 1 1 0 0 1-1 1Z"
          />
        </svg>
      )
    case 'gitlab':
      return (
        <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
          <path fill="#E24329" d="m12 21.4 3.7-11.4H8.3L12 21.4Z" />
          <path fill="#FC6D26" d="M12 21.4 8.3 10H3.1L12 21.4Zm0 0 3.7-11.4h5.2L12 21.4Z" />
          <path
            fill="#FCA326"
            d="M3.1 10 2 13.4a.8.8 0 0 0 .3.9L12 21.4 3.1 10Zm17.8 0 1.1 3.4a.8.8 0 0 1-.3.9L12 21.4 20.9 10Z"
          />
          <path
            fill="#E24329"
            d="M3.1 10h5.2L6.1 3.2a.4.4 0 0 0-.8 0L3.1 10Zm17.8 0h-5.2l2.2-6.8a.4.4 0 0 1 .8 0L20.9 10Z"
          />
        </svg>
      )
    case 'vercel':
      return (
        <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true">
          <path d="M12 3 22 20H2L12 3Z" />
        </svg>
      )
    case 'cloudflare':
      return (
        <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
          <path
            fill="#F38020"
            d="M16.6 17.5H6a3.5 3.5 0 0 1-.4-7A5.3 5.3 0 0 1 15.8 9a3.6 3.6 0 0 1 3.7 3.7 3 3 0 0 1-2.9 4.8Z"
          />
          <path
            fill="#FAAD3F"
            d="M17.2 12.3a3 3 0 0 1 4.4 2.7 2.5 2.5 0 0 1-2.5 2.5h-2.5a3.5 3.5 0 0 0 .6-5.2Z"
          />
        </svg>
      )
    case 'telegram':
      return (
        <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
          <circle cx="12" cy="12" r="10.5" fill="#26A5E4" />
          <path
            fill="#FFFFFF"
            d="M16.8 7.5 6.4 11.5c-.7.3-.7.7-.1.9l2.6.8 6.2-3.9c.3-.2.6-.1.3.1l-5 4.5-.2 2.8c.3 0 .4-.1.6-.3l1.4-1.3 2.8 2.1c.5.3.9.1 1-.5l1.8-8.6c.2-.7-.3-1-1-.6Z"
          />
        </svg>
      )
    case 'spotify':
      return (
        <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
          <circle cx="12" cy="12" r="10.5" fill="#1DB954" />
          <path
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.7"
            strokeLinecap="round"
            d="M7.2 9.8c3.2-1 6.8-.8 9.6.8M8 12.9c2.6-.8 5.5-.6 7.9.7M8.8 15.8c2-.6 4.2-.4 6 .6"
          />
        </svg>
      )
    case 'microsoft':
      return (
        <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
          <rect x="2.5" y="2.5" width="9" height="9" fill="#F25022" />
          <rect x="12.5" y="2.5" width="9" height="9" fill="#7FBA00" />
          <rect x="2.5" y="12.5" width="9" height="9" fill="#00A4EF" />
          <rect x="12.5" y="12.5" width="9" height="9" fill="#FFB900" />
        </svg>
      )
    case 'apple':
      return (
        <svg viewBox="0 0 24 24" width="27" height="27" fill="currentColor" aria-hidden="true">
          <path d="M16.4 12.6c0-2.2 1.8-3.3 1.9-3.4-1-1.5-2.6-1.7-3.2-1.8-1.3-.1-2.6.8-3.3.8-.7 0-1.7-.8-2.9-.8-1.5 0-2.8.9-3.6 2.2-1.5 2.7-.4 6.6 1.1 8.8.7 1.1 1.6 2.2 2.8 2.2 1.1 0 1.5-.7 2.9-.7 1.3 0 1.7.7 2.9.7 1.2 0 1.9-1.1 2.7-2.2.8-1.2 1.2-2.4 1.2-2.5-.1 0-2.5-1-2.5-3.3ZM14.2 6c.6-.8 1-1.8.9-2.8-.9 0-2 .6-2.6 1.3-.6.7-1.1 1.7-.9 2.7 1 .1 2-.5 2.6-1.2Z" />
        </svg>
      )
    case 'bing':
      return (
        <svg viewBox="0 0 24 24" width="27" height="27" fill="#008373" aria-hidden="true">
          <path d="M5.7 2.5 9.6 4v11.6l5.4-3.1-2.7-1.3-1.7-4.1 8.4 3v4.4l-9.4 5.4-3.9-2.2V2.5Z" />
        </svg>
      )
    case 'baidu':
      return (
        <svg viewBox="0 0 24 24" width="28" height="28" fill="#2932E1" aria-hidden="true">
          <ellipse cx="9.2" cy="6.2" rx="2.1" ry="2.7" />
          <ellipse cx="14.8" cy="6.2" rx="2.1" ry="2.7" />
          <ellipse cx="5.2" cy="10.8" rx="1.9" ry="2.5" />
          <ellipse cx="18.8" cy="10.8" rx="1.9" ry="2.5" />
          <path d="M12 10.6c-3 0-5.8 2.7-5.8 5.6 0 2.2 1.7 3.8 4 3.8 1.1 0 1.4-.4 1.8-.4s.7.4 1.8.4c2.3 0 4-1.6 4-3.8 0-2.9-2.8-5.6-5.8-5.6Z" />
        </svg>
      )
    case 'npm':
      return (
        <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
          <rect x="2" y="2" width="20" height="20" rx="3" fill="#CB3837" />
          <path fill="#FFFFFF" d="M6 6h12v12h-3V9h-3v9H6V6Z" />
        </svg>
      )
    case 'docker':
      return (
        <svg viewBox="0 0 24 24" width="28" height="28" fill="#2496ED" aria-hidden="true">
          <path d="M13 6h2.4v2.3H13V6Zm-3 0h2.4v2.3H10V6Zm-3 3h2.4v2.3H7V9Zm3 0h2.4v2.3H10V9Zm3 0h2.4v2.3H13V9Zm3 0h2.4v2.3H16V9ZM4 9h2.4v2.3H4V9Zm16.8 2.5c-.5-.3-1.6-.4-2.4-.2-.2-1-.9-1.9-1.7-2.4l-.3-.2-.2.3c-.4.7-.6 1.8-.4 2.7.1.4.3.8.6 1.1-.6.3-1.4.4-2.1.4H2.3c-.2 1.3.1 3 1 4.4 1 1.6 2.7 2.6 5.2 2.6 4.7 0 8.2-2.2 9.9-6.2.7 0 2.2 0 3-1.5l.1-.3-.7-.7Z" />
        </svg>
      )
    case 'stackoverflow':
      return (
        <svg viewBox="0 0 24 24" width="27" height="27" aria-hidden="true">
          <path fill="#BCBBBB" d="M17.3 19.3v-4.8h1.7V21H4.5v-6.5h1.7v4.8h11.1Z" />
          <path
            fill="#F48024"
            d="M7.9 16h8.2v1.6H7.9V16Zm.2-3.7 8 1.7.3-1.6-8-1.7-.3 1.6Zm1-3.8 7.4 3.5.7-1.5-7.4-3.5-.7 1.5Zm2-3.6 6.3 5.2 1-1.3L12.1 3.6l-1 1.3Zm4-2.9-1.3 1 4.9 6.5 1.3-1L15.1 2Z"
          />
        </svg>
      )
    case 'linear':
      return (
        <svg viewBox="0 0 24 24" width="27" height="27" fill="#5E6AD2" aria-hidden="true">
          <path d="M2.6 14.3 9.7 21.4a9.8 9.8 0 0 1-7.1-7.1Zm-.4-3.1 10.6 10.6c-.7.1-1.4.2-2.1.1L2.1 13.3c-.1-.7 0-1.4.1-2.1Zm1.3-3.1 12.4 12.4c-.5.3-1 .6-1.6.8L2.7 9.7c.2-.6.5-1.1.8-1.6Zm2.2-2.4A9.8 9.8 0 0 1 18.3 18.3L5.7 5.7Z" />
        </svg>
      )
    case 'twitch':
      return (
        <svg viewBox="0 0 24 24" width="27" height="27" fill="#9146FF" aria-hidden="true">
          <path d="M4.3 2 3 5.4V19h4.6v3l3-3h3.6l6.8-6.8V2H4.3Zm14.9 9.4-3 3h-4.6l-2.6 2.6v-2.6H5.9V3.7h13.3v7.7Zm-4.6-4.7v4.3H13V6.7h1.6Zm-4.3 0v4.3H8.7V6.7h1.6Z" />
        </svg>
      )
    case 'netflix':
      return (
        <svg viewBox="0 0 24 24" width="26" height="26" fill="#E50914" aria-hidden="true">
          <path d="M5.5 2h3.7l5.6 14.8V2h3.7v20h-3.6L9.2 7.2V22H5.5V2Z" />
        </svg>
      )
  }
}
