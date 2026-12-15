import { useState } from 'react'
import { History } from 'lucide-react'
import { useSettings } from '@/shared/contexts/SettingsContext'
import { useAssetUrl } from '@/shared/hooks/useAssetUrl'
import { historyFaviconUrl } from '@/features/history/services/history-service'
import {
  getBuiltinBrandId,
  isBuiltinGraphicBrand,
  renderBuiltinBrandMark,
} from '../services/brand-icons'
import { isHistoryShortcut, normalizeLinkUrl } from '../services/link-url'
import { getShortcutTextMark, getSiteHostname } from '../services/site-brand'
import type { QuickLinkIconSource } from '../types'

interface SiteMarkProps {
  readonly url: string
  readonly title: string
  readonly assetId?: string
  readonly svg?: string
  readonly iconSource?: QuickLinkIconSource
  readonly previewUrl?: string | null
  readonly useBrowserFavicon?: boolean
}

export function SiteMark({
  url,
  title,
  assetId,
  svg,
  iconSource,
  previewUrl,
  useBrowserFavicon,
}: SiteMarkProps) {
  const { settings } = useSettings()
  const allowBrowserFavicon = useBrowserFavicon ?? settings.useBrowserFavicon
  // Preserve legacy records while ignoring deprecated auto-cached raster assets.
  const asset = useAssetUrl(iconSource === 'auto' || svg ? undefined : assetId)
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const hostname = getSiteHostname(url)
  const builtinBrand = getBuiltinBrandId(hostname)
  const history = isHistoryShortcut(url)

  // Priority: live preview -> custom icon -> auto HD brand SVG -> built-in HD brand SVG -> optional browser cache -> text mark.
  const primaryImageUrl = previewUrl ?? svg ?? (iconSource === 'auto' ? undefined : asset.url)
  const validPrimaryUrl =
    primaryImageUrl && primaryImageUrl !== failedUrl ? primaryImageUrl : undefined

  let browserFaviconUrl: string | undefined
  if (!validPrimaryUrl && !builtinBrand && !history && allowBrowserFavicon) {
    try {
      browserFaviconUrl = historyFaviconUrl(normalizeLinkUrl(url))
    } catch {
      browserFaviconUrl = undefined
    }
  }
  const validBrowserFavicon =
    browserFaviconUrl && browserFaviconUrl !== failedUrl ? browserFaviconUrl : undefined

  const displayedImageUrl = validPrimaryUrl ?? validBrowserFavicon
  const isGraphic = Boolean(displayedImageUrl) || isBuiltinGraphicBrand(builtinBrand)
  const textMark = getShortcutTextMark(title, url)

  let mark
  if (history) {
    mark = <History size={28} aria-hidden="true" />
  } else if (builtinBrand) {
    mark = renderBuiltinBrandMark(builtinBrand)
  } else {
    mark = <span className={`mark-letter${textMark.length > 1 ? ' is-pair' : ''}`}>{textMark}</span>
  }

  return (
    <span
      className={`site-mark site-mark-${builtinBrand ?? 'custom'}${isGraphic ? ' site-mark-graphic' : ''}`}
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
