export interface TextMatchSegment {
  readonly text: string
  readonly matched: boolean
}

/** Split text into matched/unmatched spans for safe React highlighting without HTML injection. */
export function splitMatchedText(text: string, query: string): readonly TextMatchSegment[] {
  const terms = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
  if (!text || !terms.length) return [{ text, matched: false }]
  const lower = text.toLowerCase()
  const ranges: [number, number][] = []
  for (const term of terms) {
    let start = 0
    while (start < lower.length) {
      const index = lower.indexOf(term, start)
      if (index === -1) break
      ranges.push([index, index + term.length])
      start = index + term.length
    }
  }
  if (!ranges.length) return [{ text, matched: false }]
  ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1])
  const merged: [number, number][] = [ranges[0]]
  for (let i = 1; i < ranges.length; i += 1) {
    const [start, end] = ranges[i]
    const last = merged[merged.length - 1]
    if (start <= last[1]) last[1] = Math.max(last[1], end)
    else merged.push([start, end])
  }
  const segments: TextMatchSegment[] = []
  let cursor = 0
  for (const [start, end] of merged) {
    if (start > cursor) segments.push({ text: text.slice(cursor, start), matched: false })
    segments.push({ text: text.slice(start, end), matched: true })
    cursor = end
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), matched: false })
  return segments
}
