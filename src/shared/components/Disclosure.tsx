import { useId, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '../utils/cn'

interface DisclosureProps {
  readonly title: string
  readonly description?: string
  readonly children: ReactNode
  readonly defaultOpen?: boolean
  readonly open?: boolean
  readonly onOpenChange?: (open: boolean) => void
  readonly className?: string
}

export function Disclosure({
  title,
  description,
  children,
  defaultOpen = false,
  open,
  onOpenChange,
  className,
}: DisclosureProps) {
  const contentId = useId()
  const [localOpen, setLocalOpen] = useState(defaultOpen)
  const expanded = open ?? localOpen

  return (
    <section className={cn('disclosure', className)}>
      <button
        type="button"
        className="disclosure-trigger"
        aria-expanded={expanded}
        aria-controls={contentId}
        onClick={() => {
          setLocalOpen(!expanded)
          onOpenChange?.(!expanded)
        }}
      >
        <span className="disclosure-label">
          <span>{title}</span>
          {description && <span className="disclosure-description">{description}</span>}
        </span>
        <ChevronDown size={16} strokeWidth={1.7} aria-hidden="true" />
      </button>
      <div id={contentId} className="disclosure-content" hidden={!expanded}>
        {children}
      </div>
    </section>
  )
}
