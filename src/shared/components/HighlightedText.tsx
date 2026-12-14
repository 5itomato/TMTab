import { splitMatchedText } from '@/shared/utils/text-match'

export function HighlightedText({
  text,
  query,
}: {
  readonly text: string
  readonly query: string
}) {
  return (
    <>
      {splitMatchedText(text, query).map((segment, index) =>
        segment.matched ? (
          <mark key={index} className="match-highlight">
            {segment.text}
          </mark>
        ) : (
          segment.text
        ),
      )}
    </>
  )
}
