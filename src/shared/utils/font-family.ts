export const UI_FONT_FALLBACK =
  "system-ui, -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif"

export const CLOCK_FONT_FALLBACK =
  "'SF Pro Display', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif"

export const MAX_FONT_LIST_LENGTH = 2048

const GENERIC_FAMILIES = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-serif',
  'ui-sans-serif',
  'ui-monospace',
  'ui-rounded',
  'emoji',
  'math',
  'fangsong',
])

const CSS_WIDE_KEYWORDS = new Set([
  'inherit',
  'initial',
  'unset',
  'revert',
  'revert-layer',
  'default',
])
const isSeparator = (character: string) => character === ',' || character === '，'
const isQuote = (character: string) => character === '"' || character === "'"
const isEscapable = (character: string) => /["'\\,，\s]/u.test(character)

function cleanFontSyntax(value: string): string {
  return value
    .replace(/[\p{Cf}\p{Cs}]/gu, '')
    .replace(/\p{Cc}/gu, (character) => (/\s/u.test(character) ? ' ' : ''))
    .replace(/[;{}<>`]/gu, '')
    .replace(/\/\*[\s\S]*?(?:\*\/|$)/gu, ' ')
}

function cleanFamily(value: string): string | null {
  const family = cleanFontSyntax(value).replace(/\s+/gu, ' ').trim()

  // This input accepts family names, not declarations or CSS functions. Concrete
  // names are also quoted at the CSS boundary, so punctuation cannot become CSS.
  const cssCandidate = family.replace(/\\/gu, '')
  if (
    !family ||
    /:|!\s*important\b/iu.test(cssCandidate) ||
    /\b(?:url|var|env|attr|calc|local|expression)\s*\(/iu.test(cssCandidate) ||
    /@(?:import|font-face|supports|media|layer|keyframes)\b/iu.test(cssCandidate)
  ) {
    return null
  }

  const lower = family.toLowerCase()
  return GENERIC_FAMILIES.has(lower) ? lower : family
}

function serializeFamily(family: string): string {
  if (/^-?[\p{L}_][\p{L}\p{N}_-]*$/u.test(family) && !CSS_WIDE_KEYWORDS.has(family.toLowerCase())) {
    return family
  }
  return JSON.stringify(family)
}

/** Only a complete, bounded quoted token protects its commas. */
function closingQuote(value: string, start: number): number {
  for (let index = start + 1; index < value.length; index += 1) {
    if (value[index] === '\\' && isEscapable(value[index + 1] ?? '')) {
      index += 1
      continue
    }
    if (value[index] !== value[start]) continue
    let next = index + 1
    while (next < value.length && /\s/u.test(value[next])) next += 1
    // An unmatched opening quote must not swallow the following font entries.
    return next === value.length || isSeparator(value[next]) ? index : -1
  }
  return -1
}

function unescapeFamily(value: string): string {
  return value.replace(/\\(["'\\,，\s])/gu, '$1')
}

/** Parse family names without requesting access to the installed font list. */
export function parseFontFamilies(value: unknown): string[] {
  if (typeof value !== 'string' || value.length > MAX_FONT_LIST_LENGTH) return []

  // Comments must disappear before their commas or quotes can become tokens.
  const input = cleanFontSyntax(value)
  const families: string[] = []
  const seen = new Set<string>()
  let token = ''
  const addToken = () => {
    const family = cleanFamily(token)
    if (family && !seen.has(family.toLowerCase())) {
      seen.add(family.toLowerCase())
      families.push(family)
    }
    token = ''
  }

  for (let index = 0; index < input.length; index += 1) {
    const character = input[index]
    if (isSeparator(character)) {
      addToken()
    } else if (character === '\\' && isEscapable(input[index + 1] ?? '')) {
      token += input[index + 1]
      index += 1
    } else if (isQuote(character) && !token.trim()) {
      const close = closingQuote(input, index)
      if (close !== -1) {
        token += unescapeFamily(input.slice(index + 1, close))
        index = close
      }
      // Ignore an unmatched opening quote and resume ordinary comma parsing.
    } else if (isQuote(character)) {
      let next = index + 1
      while (next < input.length && /\s/u.test(input[next])) next += 1
      // Keep embedded literal quotes, but discard stray closing delimiters.
      if (token.includes(character) || (next < input.length && !isSeparator(input[next]))) {
        token += character
      }
    } else {
      token += character
    }
  }
  addToken()

  // Adding quotes/escapes can increase the length. Reject an oversized result
  // too, so saving and reloading the canonical value remains idempotent.
  return families.map(serializeFamily).join(', ').length <= MAX_FONT_LIST_LENGTH ? families : []
}

export function normalizeFontFamilyList(value: unknown): string | null {
  const families = parseFontFamilies(value)
  return families.length ? families.map(serializeFamily).join(', ') : null
}

export function fontFamilyStack(value: string | null, kind: 'ui' | 'clock'): string {
  const families = parseFontFamilies(value)
  if (!families.length) return kind === 'clock' ? CLOCK_FONT_FALLBACK : UI_FONT_FALLBACK

  const stack = families.map((family) =>
    GENERIC_FAMILIES.has(family) ? family : JSON.stringify(family),
  )
  if (!GENERIC_FAMILIES.has(families[families.length - 1])) stack.push('sans-serif')
  return stack.join(', ')
}
