function elementFor(target: EventTarget | null): Element | null {
  return target instanceof Element ? target : target instanceof Node ? target.parentElement : null
}

function isEditable(element: Element | null): boolean {
  if (!element) return false
  return Boolean(
    element.closest('input, textarea, select') ||
    element.closest<HTMLElement>('[contenteditable]')?.isContentEditable,
  )
}

function isTextInput(element: Element | null): boolean {
  return (
    element instanceof HTMLTextAreaElement ||
    (element instanceof HTMLInputElement &&
      ['text', 'search', 'url', 'tel', 'email', 'password', 'number'].includes(element.type)) ||
    Boolean(element?.closest<HTMLElement>('[contenteditable]')?.isContentEditable)
  )
}

function isShortcutSurface(target: EventTarget | null): boolean {
  const element = elementFor(target)
  return Boolean(element?.closest('.quick-links') && !isEditable(element))
}

function clearShortcutSelection(): void {
  const selection = document.getSelection()
  if (
    !selection?.rangeCount ||
    isEditable(document.activeElement) ||
    isEditable(elementFor(selection.anchorNode)) ||
    isEditable(elementFor(selection.focusNode))
  )
    return
  selection.removeAllRanges()
}

/** Presentation state survives the independently bundled startup and React code. */
export function isShortcutKeyboardInput(): boolean {
  return document.documentElement.dataset.shortcutInput !== 'pointer'
}

export function focusShortcutFromKeyboard(target: HTMLElement | null | undefined): void {
  if (isShortcutKeyboardInput()) target?.focus({ preventScroll: true })
}

/** Preserve keyboard origin when an explicit navigation completes after deferred loading. */
export function focusKeyboardTarget(target: HTMLElement | null | undefined): void {
  if (!target) return
  document.documentElement.dataset.shortcutInput = 'keyboard'
  target.focus({ preventScroll: true })
}

/** One delegated policy covers both the static markup and interactive shortcut grids. */
export function installShortcutInteraction(): void {
  const root = document.documentElement
  if (root.dataset.shortcutInteraction === 'installed') return
  root.dataset.shortcutInteraction = 'installed'
  document.addEventListener(
    'pointerdown',
    (event) => {
      root.dataset.shortcutInput = 'pointer'
      if (event.button === 0 && event.isPrimary && isShortcutSurface(event.target))
        clearShortcutSelection()
    },
    true,
  )
  document.addEventListener(
    'keydown',
    (event) => {
      if (
        event.isComposing ||
        event.keyCode === 229 ||
        ['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)
      )
        return
      // Typing in a pointer-focused field is editing, not keyboard navigation.
      if (isTextInput(elementFor(event.target)) && !['Tab', 'Escape'].includes(event.key)) return
      root.dataset.shortcutInput = 'keyboard'
    },
    true,
  )
  // Observe custom input navigation after React's bubbling handlers move focus.
  document.addEventListener('keydown', (event) => {
    if (
      !event.isComposing &&
      event.keyCode !== 229 &&
      isEditable(elementFor(event.target)) &&
      document.activeElement !== event.target
    )
      root.dataset.shortcutInput = 'keyboard'
  })
  for (const type of ['selectstart', 'dragstart']) {
    document.addEventListener(
      type,
      (event) => {
        if (isShortcutSurface(event.target)) event.preventDefault()
      },
      true,
    )
  }
}
