import type { QuickLink } from '@/features/quick-links/types'

export const DEFAULT_QUICK_LINKS: readonly QuickLink[] = [
  { kind: 'link', id: 'default-google', title: 'Google', url: 'https://www.google.com/', order: 0 },
  { kind: 'link', id: 'default-github', title: 'GitHub', url: 'https://github.com/', order: 1 },
  {
    kind: 'link',
    id: 'default-youtube',
    title: 'YouTube',
    url: 'https://www.youtube.com/',
    order: 2,
  },
  {
    kind: 'link',
    id: 'default-bilibili',
    title: '哔哩哔哩',
    url: 'https://www.bilibili.com/',
    order: 3,
  },
  { kind: 'link', id: 'default-zhihu', title: '知乎', url: 'https://www.zhihu.com/', order: 4 },
  {
    kind: 'link',
    id: 'default-wikipedia',
    title: '维基百科',
    url: 'https://zh.wikipedia.org/',
    order: 5,
  },
]
