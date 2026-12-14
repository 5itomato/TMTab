export function isEditingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    (Boolean(
      target.closest(
        'input, textarea, select, [role="textbox"], [role="combobox"], [contenteditable="true"], [contenteditable=""]',
      ),
    ) ||
      (target instanceof HTMLElement && target.isContentEditable))
  )
}

export function quickAccessKey(event: KeyboardEvent): 'open' | 'search' | null {
  if (
    event.defaultPrevented ||
    event.repeat ||
    event.isComposing ||
    event.keyCode === 229 ||
    isEditingTarget(event.target)
  )
    return null
  if (event.ctrlKey || event.metaKey || event.shiftKey) return null
  if (event.altKey && event.code === 'KeyK') return 'open'
  if (!event.altKey && event.key === '/') return 'search'
  return null
}
