import { Folder } from 'lucide-react'
import type { QuickLinkFolder, QuickLinkItem } from '../types'
import { SiteMark } from './SiteMark'
import { shortcutStyle } from '../services/shortcut-style'

export function FolderMark({ folder }: { readonly folder: QuickLinkFolder }) {
  return (
    <span className="site-mark folder-mark" aria-hidden="true">
      {folder.children.length ? (
        <span className="folder-miniatures">
          {folder.children.slice(0, 4).map((link) => (
            <SiteMark
              key={link.id}
              title={link.title}
              url={link.url}
              svg={link.iconSvg}
              assetId={link.iconAssetId}
              iconSource={link.iconSource}
            />
          ))}
        </span>
      ) : (
        <Folder size={26} strokeWidth={1.4} />
      )}
    </span>
  )
}

export function ShortcutPreview({ item }: { readonly item: QuickLinkItem }) {
  return (
    <div className="quick-link shortcut-preview" aria-hidden="true" style={shortcutStyle(item)}>
      <div className="link-anchor">
        {item.kind === 'folder' ? (
          <FolderMark folder={item} />
        ) : (
          <SiteMark
            title={item.title}
            url={item.url}
            svg={item.iconSvg}
            assetId={item.iconAssetId}
            iconSource={item.iconSource}
          />
        )}
        <span className="link-title">{item.title}</span>
      </div>
    </div>
  )
}
