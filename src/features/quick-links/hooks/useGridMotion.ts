import { useLayoutEffect, useRef, type RefObject } from 'react'

const EASING = 'cubic-bezier(0.22, 1, 0.36, 1)'

/** Animate visual children so dnd-kit's sortable transforms retain their own coordinate space. */
export function useGridMotion(
  scope: RefObject<HTMLElement | null>,
  revision: unknown,
  reducedMotion: boolean,
  dragging: boolean,
) {
  const previous = useRef(new Map<string, DOMRect>())
  useLayoutEffect(() => {
    const next = new Map<string, DOMRect>()
    const animations: Animation[] = []
    scope.current?.querySelectorAll<HTMLElement>('[data-item-motion]').forEach((element) => {
      const id = element.dataset.itemMotion!
      const rect = element.getBoundingClientRect()
      const before = previous.current.get(id)
      next.set(id, rect)
      if (reducedMotion || dragging || !element.animate) return
      if (before) {
        const x = before.left - rect.left
        const y = before.top - rect.top
        if (Math.abs(x) > 1 || Math.abs(y) > 1) {
          animations.push(
            element.animate(
              [{ transform: `translate(${x}px, ${y}px)` }, { transform: 'translate(0, 0)' }],
              { duration: 240, easing: EASING },
            ),
          )
        }
      } else if (previous.current.size) {
        animations.push(
          element.animate(
            [
              { opacity: 0, transform: 'scale(0.9)' },
              { opacity: 1, transform: 'scale(1)' },
            ],
            { duration: 220, easing: EASING },
          ),
        )
      }
    })
    previous.current = next
    return () => animations.forEach((animation) => animation.cancel())
  }, [scope, revision, reducedMotion, dragging])
}
