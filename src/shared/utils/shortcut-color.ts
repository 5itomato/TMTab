/** Parse only literal colors; never allow CSS functions, variables or URLs into settings. */
export function parseShortcutColor(
  value: unknown,
): { hex: string; alpha: number; css: string } | null {
  if (typeof value !== 'string') return null
  const source = value.trim()
  const hexMatch = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.exec(source)
  if (hexMatch) {
    let digits = hexMatch[1].toUpperCase()
    if (digits.length <= 4) digits = [...digits].map((digit) => digit + digit).join('')
    return {
      hex: `#${digits.slice(0, 6)}`,
      alpha: digits.length === 8 ? parseInt(digits.slice(6), 16) / 255 : 1,
      css: `#${digits}`,
    }
  }
  const rgb = /^(rgb|rgba)\(\s*(.*?)\s*\)$/i.exec(source)
  if (!rgb) return null
  const channels = rgb[2].split(/\s*,\s*/)
  if (channels.length !== (rgb[1].toLowerCase() === 'rgba' ? 4 : 3)) return null
  if (channels.some((channel) => !/^(?:\d+(?:\.\d*)?|\.\d+)%?$/.test(channel))) return null
  const values = channels.map((channel, index) =>
    channel.endsWith('%')
      ? (Number(channel.slice(0, -1)) / 100) * (index === 3 ? 1 : 255)
      : Number(channel),
  )
  if (values.some((channel, index) => channel < 0 || channel > (index === 3 ? 1 : 255) + 1e-10))
    return null
  const [red, green, blue] = values.map(Math.round)
  const alpha = values[3] ?? 1
  const hex = `#${[red, green, blue]
    .map((channel) => channel.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`
  return {
    hex,
    alpha,
    css: alpha === 1 ? hex : `rgba(${red}, ${green}, ${blue}, ${Number(alpha.toFixed(6))})`,
  }
}

export const normalizeShortcutColor = (value: unknown): string | null =>
  parseShortcutColor(value)?.css ?? null
