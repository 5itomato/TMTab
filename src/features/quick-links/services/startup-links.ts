import { readFirstFrameImage, readVisibleIcon } from '@/shared/services/startup-images'
import { escapeHtml as escape } from '@/shared/utils/html'
import type { LayoutMode } from '@/features/workspace/types'
import type { QuickLink, QuickLinkFolder, QuickLinkItem } from '../types'
import { normalizeQuickLinks } from './link-operations'
import { getSafeLinkUrl, isHistoryShortcut } from './link-url'
import { getSiteBrand, getSiteHostname } from './site-brand'
import { shortcutStyle } from './shortcut-style'

export const STARTUP_LINKS_KEY = 'tmt_startup_links_v1'

/** Disposable display cache. The repository remains authoritative for every mutation. */
export function readStartupLinks(): QuickLinkItem[] | undefined {
  try {
    const cached = JSON.parse(localStorage.getItem(STARTUP_LINKS_KEY) ?? 'null')
    if (cached?.version !== 1 || !Array.isArray(cached.items)) return undefined
    return normalizeQuickLinks({ schemaVersion: 2, items: cached.items })
  } catch {
    return undefined
  }
}

export function cacheStartupLinks(items: readonly QuickLinkItem[]): void {
  try {
    const normalized = normalizeQuickLinks({ schemaVersion: 2, items })
    const value = JSON.stringify({ version: 1, items: normalized })
    if (localStorage.getItem(STARTUP_LINKS_KEY) !== value)
      localStorage.setItem(STARTUP_LINKS_KEY, value)
  } catch {
    // A full/disabled cache must not turn a successful repository write into a failure.
  }
}

const decorative = 'aria-hidden="true"'
const shortcutMenuAttributes =
  'aria-describedby="shortcut-menu-instructions" aria-keyshortcuts="Shift+F10"'
const svg = (body: string, size = 15) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${decorative}>${body}</svg>`
const plus = svg('<path d="M12 5v14M5 12h14"/>')
const folderPlus = svg(
  '<path d="M12 10v6M9 13h6M20 20H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2Z"/>',
)
const arrowUpRight = svg('<path d="M7 7h10v10M7 17 17 7"/>', 15)
const marks: Record<string, string> = {
  google: `<svg viewBox="0 0 24 24" width="28" height="28" ${decorative}><path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-2 3.02v2.51h3.24c1.9-1.75 2.98-4.33 2.98-7.36Z"/><path fill="#34A853" d="M12 22c2.7 0 4.96-.9 6.62-2.41l-3.24-2.51c-.9.6-2.04.97-3.38.97-2.6 0-4.8-1.76-5.6-4.13H3.05v2.6A10 10 0 0 0 12 22Z"/><path fill="#FBBC05" d="M6.4 13.92A6 6 0 0 1 6.08 12c0-.67.12-1.32.32-1.92v-2.6H3.05A10 10 0 0 0 2 12c0 1.61.39 3.14 1.05 4.52l3.35-2.6Z"/><path fill="#EA4335" d="M12 5.95c1.48 0 2.8.51 3.85 1.5l2.89-2.89A9.63 9.63 0 0 0 12 2a10 10 0 0 0-8.95 5.48l3.35 2.6c.8-2.37 3-4.13 5.6-4.13Z"/></svg>`,
  github: `<svg width="29" height="29" viewBox="0 0 24 24" fill="currentColor" ${decorative}><path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.18-3.37-1.18-.46-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.89 1.53 2.34 1.09 2.91.83.09-.64.35-1.09.64-1.34-2.22-.25-4.56-1.11-4.56-4.95 0-1.09.39-1.99 1.03-2.69-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.03A9.6 9.6 0 0 1 12 6.97a9.6 9.6 0 0 1 2.5.34c1.91-1.3 2.75-1.03 2.75-1.03.55 1.38.2 2.4.1 2.65.64.7 1.03 1.6 1.03 2.69 0 3.85-2.34 4.69-4.57 4.94.36.31.68.92.68 1.86v2.59c0 .27.18.58.69.48A10 10 0 0 0 12 2Z"/></svg>`,
  youtube: `<svg viewBox="0 0 32 24" width="30" height="25" ${decorative}><rect x="1" y="3" width="30" height="19" rx="6" fill="#E44F48"/><path d="m13 8 8 4.5-8 4.5Z" fill="#fff"/></svg>`,
  bilibili: `<svg viewBox="0 0 32 32" width="29" height="29" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" ${decorative}><rect x="3" y="9" width="26" height="20" rx="5"/><path d="m10 3 4 6m8-6-4 6M9 17v4m14-4v4m-10 3h6"/></svg>`,
  zhihu: '<span class="mark-zhihu">知</span>',
  wikipedia: '<span class="mark-wikipedia">W</span>',
}

function renderMark(link: QuickLink, initial: boolean): string {
  const brand = getSiteBrand(getSiteHostname(link.url)) ?? 'custom'
  const image =
    link.iconSource !== 'auto'
      ? (link.iconSvg ??
        (link.iconAssetId
          ? initial
            ? readFirstFrameImage(link.iconAssetId)
            : readVisibleIcon(link.iconAssetId)
          : undefined))
      : undefined
  const graphic = image || ['google', 'github', 'youtube', 'bilibili'].includes(brand)
  const content = image
    ? `<img src="${escape(image)}" alt="" draggable="false"/>`
    : isHistoryShortcut(link.url)
      ? svg('<path d="M3 12a9 9 0 1 0 2.5-6.2L3 8M3 3v5h5M12 7v5l4 2"/>', 28)
      : (marks[brand] ??
        `<span class="mark-letter">${escape(Array.from(link.title.trim())[0]?.toUpperCase() || '链')}</span>`)
  return `<span class="site-mark site-mark-${brand}${graphic ? ' site-mark-graphic' : ''}" ${decorative}>${content}</span>`
}

function renderItem(item: QuickLinkItem, initial: boolean): string {
  const title = escape(item.title)
  const id = escape(item.id)
  const style = escape(
    Object.entries(shortcutStyle(item))
      .map(([property, value]) => `${property}:${value}`)
      .join(';'),
  )
  let control: string
  if (item.kind === 'folder') {
    const miniature = item.children.length
      ? `<span class="folder-miniatures">${item.children
          .slice(0, 4)
          .map((link) => renderMark(link, initial))
          .join('')}</span>`
      : svg(
          '<path d="M20 20H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2Z"/>',
          26,
        )
    control = `<button type="button" class="link-anchor" aria-label="${title}" ${shortcutMenuAttributes} aria-expanded="false" aria-controls="quick-links-folder-panel" title="${title}，${item.children.length} 个网站"><span class="site-mark folder-mark" ${decorative}>${miniature}</span><span class="link-title">${title}</span><span class="sr-only">${item.children.length} 个网站</span></button>`
  } else {
    const url = getSafeLinkUrl(item.url)
    const history = isHistoryShortcut(item.url)
    const tag = url ? 'a' : 'button'
    control = `<${tag} ${url ? `href="${escape(url)}" draggable="false"` : 'type="button"'} ${history ? 'aria-haspopup="dialog"' : ''} class="link-anchor" title="${title}" aria-label="${title}${url || history ? '' : '，网址无效，请编辑'}" ${shortcutMenuAttributes}>${renderMark(item, initial)}<span class="link-title">${title}</span></${tag}>`
  }
  return `<div data-item-id="${id}" data-item-kind="${item.kind}" class="sortable-link"><div data-item-motion="${id}"><div class="quick-link${item.kind === 'folder' ? ' folder-card' : ''}" style="${style}">${control}</div></div></div>`
}

function renderDashboardTile(link: QuickLink, initial: boolean, compact: boolean): string {
  const title = escape(link.title)
  const id = escape(link.id)
  const url = getSafeLinkUrl(link.url)
  const history = isHistoryShortcut(link.url)
  const host = escape(
    history ? '浏览历史' : (getSiteHostname(link.url)?.replace(/^www\./, '') ?? '网址无效'),
  )
  const tag = url ? 'a' : 'button'
  const tint = link.backgroundColor && link.backgroundColor !== 'transparent'
  const iconStyle = tint ? ` style="--dash-icon-tint:${escape(link.backgroundColor)}"` : ''
  const cls = `link-anchor ${compact ? 'dash-subtile' : 'dash-tile'}`
  const arrow = compact ? '' : `<span class="dash-tile-arrow">${arrowUpRight}</span>`
  return `<div class="dash-tile-slot" data-item-id="${id}" data-item-kind="link"><${tag} ${url ? `href="${escape(url)}" draggable="false"` : 'type="button"'} ${history ? 'aria-haspopup="dialog"' : ''} class="${cls}" title="${title}" aria-label="${title}" ${shortcutMenuAttributes}><span class="dash-tile-icon${tint ? ' has-tint' : ''}"${iconStyle} ${decorative}>${renderMark(link, initial)}</span><span class="dash-tile-meta"><span class="dash-tile-title">${title}</span><span class="dash-tile-host">${host}</span></span>${arrow}</${tag}></div>`
}

function renderDashboardGroup(folder: QuickLinkFolder, initial: boolean): string {
  const title = escape(folder.title)
  const id = escape(folder.id)
  const tint = folder.backgroundColor && folder.backgroundColor !== 'transparent'
  const dotStyle = tint ? ` style="background-color:${escape(folder.backgroundColor)}"` : ''
  const body = folder.children.length
    ? folder.children.map((child) => renderDashboardTile(child, initial, true)).join('')
    : `<button type="button" class="dash-group-empty" data-startup-action="add-link">${plus}<span>添加网站到此分组</span></button>`
  return `<article class="dash-group-card" data-item-id="${id}" data-item-kind="folder"><header class="dash-group-header"><div class="dash-group-title-wrap"><span class="dash-group-dot"${dotStyle} ${decorative}></span><h3 class="dash-group-title">${title}</h3><span class="dash-group-count">${folder.children.length}</span></div></header><div class="dash-group-body">${body}</div></article>`
}

function renderDashboardLinks(items: readonly QuickLinkItem[], initial: boolean): string {
  const rootLinks = items.filter((item): item is QuickLink => item.kind === 'link')
  const folders = items.filter((item): item is QuickLinkFolder => item.kind === 'folder')
  const totalLinks =
    rootLinks.length + folders.reduce((sum, folder) => sum + folder.children.length, 0)
  const stats = `${totalLinks} 站点${folders.length > 0 ? ` · ${folders.length} 分组` : ''}`
  const toolbar = `<div class="dash-toolbar"><div class="dash-toolbar-heading"><h2>常用网站</h2><span class="dash-stats-pill">${stats}</span></div><div class="dash-toolbar-actions"><button type="button" class="dash-action-button" data-startup-action="add-folder">${folderPlus}<span>新建分组</span></button><button type="button" class="dash-action-button is-primary" data-startup-action="add-link" data-add-website>${plus}<span>添加网站</span></button></div></div><p id="shortcut-menu-instructions" class="sr-only">右键或按 Shift+F10 打开菜单，拖动排序或归入分组。</p>`
  if (!items.length) {
    return `${toolbar}<div class="dash-empty-card"><p class="dash-empty-title">把常用网站整理到你的控制台</p><p class="dash-empty-desc">添加快捷入口，或创建分组卡片来按场景分类管理书签。</p><div class="dash-empty-actions"><button type="button" class="button button-primary" data-startup-action="add-link">${plus}添加第一个网站</button></div></div>`
  }
  const rootMarkup = rootLinks.length
    ? `<div class="dash-root-section">${folders.length ? '<h3 class="dash-subheading">快捷入口</h3>' : ''}<div class="dash-root-grid">${rootLinks.map((link) => renderDashboardTile(link, initial, false)).join('')}</div></div>`
    : ''
  const groupsMarkup = folders.length
    ? `<div class="dash-groups-section">${rootLinks.length ? '<h3 class="dash-subheading">分组卡片</h3>' : ''}<div class="dash-groups-grid">${folders.map((folder) => renderDashboardGroup(folder, initial)).join('')}</div></div>`
    : ''
  return `${toolbar}<div class="dash-canvas">${rootMarkup}${groupsMarkup}</div>`
}

/** Shared by the parser-blocking bootstrap and React's first render; no framework is imported. */
export function renderStartupPageControls(pages: number, page: number): string {
  const buttons =
    pages > 1
      ? Array.from(
          { length: pages },
          (_, index) =>
            `<button type="button" aria-label="第 ${index + 1} 页"${index === page ? ' aria-current="page"' : ''} data-page="${index}"><span></span></button>`,
        ).join('')
      : ''
  return `${buttons}<span class="sr-only" role="status">第 ${page + 1} 页，共 ${pages} 页</span>`
}

export function renderStartupLinks(
  items: readonly QuickLinkItem[],
  initial = false,
  layoutMode: LayoutMode = 'centered',
): string {
  if (layoutMode === 'dashboard') return renderDashboardLinks(items, initial)
  const content = items.length
    ? items.map((item) => renderItem(item, initial)).join('')
    : `<button type="button" class="empty-links" data-startup-action="add-link">${svg('<path d="M12 5v14M5 12h14"/>', 20)}<span>把常去的网站放在这里</span> <span class="empty-link-action">添加第一个网站</span></button>`
  return `<div class="section-heading"><h2>常用网站</h2><div class="quick-links-actions"><button type="button" class="add-link-button" data-startup-action="add-folder">${folderPlus}<span>新建文件夹</span></button><button type="button" class="add-link-button" data-startup-action="add-link" data-add-website>${plus}<span>添加网站</span></button></div></div><p id="shortcut-menu-instructions" class="sr-only">右键／长按或 Shift+F10 打开菜单，拖动排序。</p><div class="shortcut-stage"><div class="shortcut-pager" data-page="0" data-capacity="${items.length || 1}"><div class="shortcut-pages-viewport"><div class="links-grid">${content}</div></div><nav class="shortcut-page-dots" aria-label="快捷方式分页">${renderStartupPageControls(1, 0)}</nav></div></div>`
}
