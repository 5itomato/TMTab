import type { PointerEventHandler } from 'react'
import type { QuickLink } from '../types'
import { getSafeLinkUrl, isHistoryShortcut } from '../services/link-url'
import { SiteMark } from './SiteMark'
import { shortcutStyle } from '../services/shortcut-style'

interface LinkCardProps {
  readonly link: QuickLink
  readonly onEdit: (link: QuickLink) => void
  readonly onHistory: () => void
  readonly onPointerDown?: PointerEventHandler<HTMLElement>
  readonly disabled?: boolean
}

export function LinkCard({ link, onEdit, onHistory, onPointerDown, disabled }: LinkCardProps) {
  const safeUrl = getSafeLinkUrl(link.url)
  const history = isHistoryShortcut(link.url)
  return (
    <div className="quick-link" style={shortcutStyle(link)}>
      {safeUrl ? (
        <a
          href={safeUrl}
          className="link-anchor"
          title={link.title}
          aria-label={link.title}
          aria-describedby="shortcut-menu-instructions"
          aria-keyshortcuts="Shift+F10"
          draggable={false}
          onPointerDown={onPointerDown}
        >
          <SiteMark
            url={link.url}
            title={link.title}
            svg={link.iconSvg}
            assetId={link.iconAssetId}
            iconSource={link.iconSource}
          />
          <span className="link-title">{link.title}</span>
        </a>
      ) : (
        <button
          type="button"
          className="link-anchor"
          title={link.title}
          aria-label={history ? link.title : `${link.title}，网址无效，请编辑`}
          aria-haspopup={history ? 'dialog' : undefined}
          aria-describedby="shortcut-menu-instructions"
          aria-keyshortcuts="Shift+F10"
          disabled={disabled}
          onClick={() => (history ? onHistory() : onEdit(link))}
          onPointerDown={onPointerDown}
        >
          <SiteMark
            url={link.url}
            title={link.title}
            svg={link.iconSvg}
            assetId={link.iconAssetId}
            iconSource={link.iconSource}
          />
          <span className="link-title">{link.title}</span>
        </button>
      )}
    </div>
  )
}
