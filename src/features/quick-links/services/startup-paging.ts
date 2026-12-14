import { gridCapacity } from './grid-capacity'
import { renderStartupPageControls } from './startup-links'
import type { ShortcutPageLayout } from './shortcut-paging'

export function setStartupPage(pager: HTMLElement, page: number): ShortcutPageLayout {
  const items = pager.querySelectorAll<HTMLElement>('.links-grid > *')
  const capacity = Number(pager.dataset.capacity)
  const pages = Math.max(1, Math.ceil(items.length / capacity))
  page = Math.max(0, Math.min(page, pages - 1))
  pager.dataset.page = String(page)
  items.forEach((item, index) => {
    item.hidden = Math.floor(index / capacity) !== page
  })
  pager.querySelectorAll('.shortcut-page-dots button').forEach((button, index) => {
    button.ariaCurrent = index === page ? 'page' : 'false'
  })
  pager.querySelector('[role="status"]')!.textContent = `第 ${page + 1} 页，共 ${pages} 页`
  return { page, capacity }
}

export function prepareStartupPaging(section: HTMLElement, page = 0): ShortcutPageLayout {
  const pager = section.querySelector<HTMLElement>('.shortcut-pager')!
  const viewport = pager.querySelector<HTMLElement>('.shortcut-pages-viewport')!
  const grid = pager.querySelector<HTMLElement>('.links-grid')!
  const card = grid.querySelector<HTMLElement>('.link-anchor')
  const style = getComputedStyle(grid)
  const columns = style.gridTemplateColumns.split(' ').filter(Boolean).length
  const row = card ? parseFloat(getComputedStyle(card).height) : 0
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const capacity = gridCapacity(
      viewport.clientWidth,
      viewport.clientHeight,
      columns,
      row,
      parseFloat(style.rowGap) || 0,
    )
    if (capacity === Number(pager.dataset.capacity)) break
    pager.dataset.capacity = String(capacity)
    const pages = Math.max(1, Math.ceil(grid.childElementCount / capacity))
    pager.querySelector('.shortcut-page-dots')!.innerHTML = renderStartupPageControls(pages, 0)
    setStartupPage(pager, page)
  }
  return setStartupPage(pager, page)
}
