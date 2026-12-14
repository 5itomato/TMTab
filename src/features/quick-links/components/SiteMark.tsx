import { useState } from 'react'
import { History } from 'lucide-react'
import { isHistoryShortcut } from '../services/link-url'
import { useAssetUrl } from '@/shared/hooks/useAssetUrl'
import { getSiteBrand, getSiteHostname } from '../services/site-brand'
import type { QuickLinkIconSource } from '../types'

interface SiteMarkProps {
  readonly url: string
  readonly title: string
  readonly assetId?: string
  readonly svg?: string
  readonly iconSource?: QuickLinkIconSource
  readonly previewUrl?: string | null
}

export function SiteMark({ url, title, assetId, svg, iconSource, previewUrl }: SiteMarkProps) {
  // Preserve old records and backups while no longer displaying cached remote favicons.
  const asset = useAssetUrl(iconSource === 'auto' || svg ? undefined : assetId)
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const imageUrl = previewUrl ?? (iconSource === 'auto' ? undefined : svg) ?? asset.url
  const brand = getSiteBrand(getSiteHostname(url)) ?? 'custom'
  const displayedImageUrl = imageUrl && imageUrl !== failedUrl ? imageUrl : undefined
  const isGraphic =
    Boolean(displayedImageUrl) || ['google', 'github', 'youtube', 'bilibili'].includes(brand)

  let mark
  if (isHistoryShortcut(url)) {
    mark = <History size={28} aria-hidden="true" />
  } else if (brand === 'google') {
    mark = (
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
  } else if (brand === 'github') {
    mark = (
      <svg width="29" height="29" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.18-3.37-1.18-.46-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.89 1.53 2.34 1.09 2.91.83.09-.64.35-1.09.64-1.34-2.22-.25-4.56-1.11-4.56-4.95 0-1.09.39-1.99 1.03-2.69-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.03A9.6 9.6 0 0 1 12 6.97a9.6 9.6 0 0 1 2.5.34c1.91-1.3 2.75-1.03 2.75-1.03.55 1.38.2 2.4.1 2.65.64.7 1.03 1.6 1.03 2.69 0 3.85-2.34 4.69-4.57 4.94.36.31.68.92.68 1.86v2.59c0 .27.18.58.69.48A10 10 0 0 0 12 2Z" />
      </svg>
    )
  } else if (brand === 'youtube') {
    mark = (
      <svg viewBox="0 0 32 24" width="30" height="25" aria-hidden="true">
        <rect x="1" y="3" width="30" height="19" rx="6" fill="#E44F48" />
        <path d="m13 8 8 4.5-8 4.5Z" fill="#fff" />
      </svg>
    )
  } else if (brand === 'bilibili') {
    mark = (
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
  } else if (brand === 'zhihu') {
    mark = <span className="mark-zhihu">知</span>
  } else if (brand === 'wikipedia') {
    mark = <span className="mark-wikipedia">W</span>
  } else {
    mark = <span className="mark-letter">{Array.from(title.trim())[0]?.toUpperCase() || '链'}</span>
  }

  return (
    <span
      className={`site-mark site-mark-${brand}${isGraphic ? ' site-mark-graphic' : ''}`}
      aria-hidden="true"
    >
      {displayedImageUrl ? (
        <img
          src={displayedImageUrl}
          alt=""
          draggable={false}
          onError={() => setFailedUrl(displayedImageUrl)}
        />
      ) : (
        mark
      )}
    </span>
  )
}
