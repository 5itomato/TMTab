export const HISTORY_SHORTCUT_URL = 'chrome://history/'

export function isHistoryShortcut(input: string): boolean {
  return /^chrome:\/\/history\/?$/i.test(input.trim())
}

export function getSafeLinkUrl(input: string): string | null {
  try {
    const url = new URL(input)
    return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password
      ? url.href
      : null
  } catch {
    return null
  }
}

export function normalizeLinkUrl(input: string): string {
  if (isHistoryShortcut(input)) return HISTORY_SHORTCUT_URL
  const value = input.trim()
  const hasControlOrSpace = Array.from(value).some(
    (character) => character.charCodeAt(0) <= 0x20 || character.charCodeAt(0) === 0x7f,
  )
  if (!value || hasControlOrSpace) throw new Error('请输入有效的网站地址，例如 example.com。')
  const hasProtocol = /^[a-z][a-z\d+.-]*:/i.test(value) && !/^[^/:]+:\d+(?:[/?#]|$)/.test(value)
  const normalized = getSafeLinkUrl(hasProtocol ? value : `https://${value}`)
  if (!normalized) throw new Error('只支持 HTTP 或 HTTPS 网站地址。')
  return normalized
}

export function normalizeLinkTitle(title: string): string {
  const value = title.trim()
  if (!value) throw new Error('请填写网站名称。')
  if (value.length > 80) throw new Error('网站名称不能超过 80 个字符。')
  return value
}
