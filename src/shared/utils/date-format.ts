import type { DateFormat, ClockFormat } from '../types/settings'

const pad = (value: number) => String(value).padStart(2, '0')
const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']

export function formatTime(date: Date, format: ClockFormat): string {
  const hours = format === '12h' ? String(date.getHours() % 12 || 12) : pad(date.getHours())
  return `${hours}:${pad(date.getMinutes())}`
}

export function formatDate(date: Date, format: DateFormat): string {
  const month = date.getMonth() + 1
  const day = date.getDate()
  if (format === 'iso') return `${date.getFullYear()}-${pad(month)}-${pad(day)}`
  if (format === 'short') return `${month}月${day}日`
  return `${month}月${day}日，${WEEKDAYS[date.getDay()]}`
}
