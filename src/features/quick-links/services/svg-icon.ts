export const SVG_ICON_MAX_BYTES = 64 * 1024

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg'
const MAX_NODES = 512
const MAX_DEPTH = 32
const ID = /^[A-Za-z_][A-Za-z0-9_.-]{0,127}$/
const NUMBER = '[+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][+-]?\\d+)?'
const LENGTH = new RegExp(`^${NUMBER}(?:px|%)?$`)
const NUMBER_LIST = new RegExp(`^${NUMBER}(?:[\\s,]+${NUMBER})*$`)
const LOCAL_REFERENCE = /^url\(\s*(['"]?)#([A-Za-z_][A-Za-z0-9_.-]{0,127})\1\s*\)$/i
const PRESENTATION = new Set([
  'fill',
  'stroke',
  'color',
  'fill-rule',
  'clip-rule',
  'fill-opacity',
  'stroke-opacity',
  'opacity',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-miterlimit',
  'stroke-dasharray',
  'stroke-dashoffset',
  'vector-effect',
  'clip-path',
  'stop-color',
  'stop-opacity',
])
const ELEMENT_ATTRIBUTES: Record<string, ReadonlySet<string>> = Object.fromEntries(
  Object.entries({
    svg: [],
    g: [],
    defs: [],
    title: [],
    desc: [],
    path: ['d', 'pathLength'],
    circle: ['cx', 'cy', 'r', 'pathLength'],
    ellipse: ['cx', 'cy', 'rx', 'ry', 'pathLength'],
    rect: ['x', 'y', 'width', 'height', 'rx', 'ry', 'pathLength'],
    line: ['x1', 'y1', 'x2', 'y2', 'pathLength'],
    polyline: ['points', 'pathLength'],
    polygon: ['points', 'pathLength'],
    linearGradient: ['x1', 'y1', 'x2', 'y2', 'gradientUnits', 'gradientTransform', 'spreadMethod'],
    radialGradient: [
      'cx',
      'cy',
      'r',
      'fx',
      'fy',
      'fr',
      'gradientUnits',
      'gradientTransform',
      'spreadMethod',
    ],
    stop: ['offset'],
    clipPath: ['clipPathUnits'],
  }).map(([name, attributes]) => [name, new Set(attributes)]),
)

function inputError(): Error {
  return new Error('SVG 内容无效，请选择有效的 SVG 文件或完整源码。')
}

function enforceSize(source: string): void {
  if (new TextEncoder().encode(source).byteLength > SVG_ICON_MAX_BYTES) {
    throw new Error('SVG 图标不能超过 64 KB，请精简后重试。')
  }
}

function decodeInput(input: string): string {
  // Percent encoding can use three characters per byte; bound work before decoding.
  if (input.length > SVG_ICON_MAX_BYTES * 3 + 100) {
    throw new Error('SVG 图标不能超过 64 KB，请精简后重试。')
  }
  const value = input.trim()
  if (!value) throw inputError()
  if (!/^data:/i.test(value)) return value
  const match = /^data:image\/svg\+xml(?:;charset=utf-8)?(;base64)?,([\s\S]*)$/i.exec(value)
  if (!match) throw inputError()
  try {
    if (!match[1]) return decodeURIComponent(match[2])
    const binary = atob(match[2])
    return new TextDecoder('utf-8', { fatal: true }).decode(
      Uint8Array.from(binary, (character) => character.charCodeAt(0)),
    )
  } catch {
    throw inputError()
  }
}

function enforceComplexity(root: Element): void {
  const stack: Array<{ node: Node; depth: number }> = [{ node: root, depth: 1 }]
  let count = 0
  while (stack.length) {
    const current = stack.pop()!
    if (++count > MAX_NODES || current.depth > MAX_DEPTH) {
      throw new Error('SVG 图标过于复杂，请减少图形数量或嵌套层级。')
    }
    for (const node of current.node.childNodes) stack.push({ node, depth: current.depth + 1 })
  }
}

function numericList(value: string): boolean {
  return (
    NUMBER_LIST.test(value) && value.split(/[\s,]+/).every((part) => Number.isFinite(Number(part)))
  )
}

function paint(value: string): boolean {
  return (
    /^(?:#[\da-f]{3,4}|#[\da-f]{6}|#[\da-f]{8}|[a-z]+)$/i.test(value) ||
    /^(?:rgb|rgba|hsl|hsla)\([\d\s.,%+\-/]+\)$/i.test(value) ||
    LOCAL_REFERENCE.test(value)
  )
}

function validAttribute(name: string, value: string): boolean {
  // CSS escapes/comments are unnecessary for icon drawings and can disguise URLs.
  if (!value || /[\\<>]|\/\*|\*\//.test(value)) return false
  if (name === 'fill' || name === 'stroke') return paint(value)
  if (name === 'color' || name === 'stop-color') return paint(value) && !LOCAL_REFERENCE.test(value)
  if (name === 'clip-path') return value === 'none' || LOCAL_REFERENCE.test(value)
  if (name === 'fill-rule' || name === 'clip-rule') return /^(nonzero|evenodd)$/.test(value)
  if (name === 'stroke-linecap') return /^(butt|round|square)$/.test(value)
  if (name === 'stroke-linejoin') return /^(miter|round|bevel|miter-clip|arcs)$/.test(value)
  if (name === 'vector-effect') return /^(none|non-scaling-stroke)$/.test(value)
  if (name === 'gradientUnits' || name === 'clipPathUnits')
    return /^(userSpaceOnUse|objectBoundingBox)$/.test(value)
  if (name === 'spreadMethod') return /^(pad|reflect|repeat)$/.test(value)
  if (name === 'points' || name === 'stroke-dasharray')
    return value === 'none' || numericList(value)
  if (name === 'd') return /^[MmZzLlHhVvCcSsQqTtAaEe\d\s.,+-]+$/.test(value)
  if (name === 'transform' || name === 'gradientTransform') {
    const transforms = value.match(/(?:matrix|translate|scale|rotate|skewX|skewY)\([^()]*\)/g)
    return (
      !!transforms &&
      transforms.join('').replace(/\s/g, '') ===
        value.replace(/[\s,]+(?=[a-zA-Z]|$)/g, '').replace(/\s/g, '') &&
      transforms.every((transform) =>
        numericList(transform.slice(transform.indexOf('(') + 1, -1).trim()),
      )
    )
  }
  return LENGTH.test(value) && Number.isFinite(Number.parseFloat(value))
}

function rootViewBox(source: Element): string {
  const supplied = source.getAttribute('viewBox')?.trim()
  if (supplied !== undefined) {
    if (!numericList(supplied)) throw inputError()
    const parts = supplied.split(/[\s,]+/).map(Number)
    if (parts.length !== 4 || parts[2] <= 0 || parts[3] <= 0) throw inputError()
    return parts.join(' ')
  }
  const dimension = (name: string) => {
    const value = source.getAttribute(name)?.trim() ?? ''
    return new RegExp(`^${NUMBER}(?:px)?$`).test(value) &&
      Number.parseFloat(value) > 0 &&
      Number.isFinite(Number.parseFloat(value))
      ? Number.parseFloat(value)
      : 24
  }
  return `0 0 ${dimension('width')} ${dimension('height')}`
}

export function sanitizeSvgIcon(input: string): string {
  const source = decodeInput(input)
  enforceSize(source)
  if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(source)) throw inputError()
  const parsed = new DOMParser().parseFromString(source, 'image/svg+xml')
  const root = parsed.documentElement
  if (
    parsed.getElementsByTagNameNS('*', 'parsererror').length ||
    root.localName !== 'svg' ||
    (root.namespaceURI !== null && root.namespaceURI !== SVG_NAMESPACE)
  )
    throw inputError()
  enforceComplexity(root)
  const viewBox = rootViewBox(root)
  const output = document.implementation.createDocument(SVG_NAMESPACE, 'svg', null)
  const ids = new Map<string, Element>()
  const elements: Element[] = []

  const copy = (original: Element, target: Element, inClipPath: boolean) => {
    elements.push(target)
    const allowed = ELEMENT_ATTRIBUTES[original.localName]
    const setAttribute = (name: string, rawValue: string) => {
      const value = rawValue.trim()
      if (name === 'id') {
        if (ID.test(value) && !ids.has(value)) {
          target.setAttribute(name, value)
          ids.set(value, target)
        }
        return
      }
      if (
        !(PRESENTATION.has(name) || allowed.has(name) || name === 'transform') ||
        !validAttribute(name, value)
      )
        return
      const reference = LOCAL_REFERENCE.exec(value)
      if (reference) {
        // Clip definitions cannot reference themselves or other resources indirectly.
        if (inClipPath) return
        target.setAttribute(name, `url(#${reference[2]})`)
      } else target.setAttribute(name, value)
    }
    for (const attribute of original.attributes) {
      if (attribute.namespaceURI === null && attribute.name !== 'style')
        setAttribute(attribute.name, attribute.value)
    }
    for (const declaration of (original.getAttribute('style') ?? '').split(';')) {
      const separator = declaration.indexOf(':')
      if (separator < 0) continue
      const name = declaration.slice(0, separator).trim().toLowerCase()
      if (PRESENTATION.has(name)) setAttribute(name, declaration.slice(separator + 1))
    }
    if (original.localName === 'title' || original.localName === 'desc') {
      target.textContent = original.textContent
      return
    }
    for (const child of original.children) {
      if (
        !Object.hasOwn(ELEMENT_ATTRIBUTES, child.localName) ||
        child.localName === 'svg' ||
        (child.namespaceURI !== null && child.namespaceURI !== SVG_NAMESPACE)
      )
        continue
      const next = output.createElementNS(SVG_NAMESPACE, child.localName)
      target.appendChild(next)
      copy(child, next, inClipPath || child.localName === 'clipPath')
    }
  }
  copy(root, output.documentElement, false)
  for (const element of elements) {
    for (const name of ['fill', 'stroke', 'clip-path']) {
      const reference = LOCAL_REFERENCE.exec(element.getAttribute(name) ?? '')
      if (!reference) continue
      const resource = ids.get(reference[2])
      const expected = name === 'clip-path' ? ['clipPath'] : ['linearGradient', 'radialGradient']
      if (!resource || !expected.includes(resource.localName)) element.removeAttribute(name)
    }
  }
  output.documentElement.setAttribute('viewBox', viewBox)
  output.documentElement.setAttribute('preserveAspectRatio', 'xMidYMid meet')
  const clean = new XMLSerializer().serializeToString(output.documentElement)
  enforceSize(clean)
  const binary = Array.from(new TextEncoder().encode(clean), (byte) =>
    String.fromCharCode(byte),
  ).join('')
  return `data:image/svg+xml;base64,${btoa(binary)}`
}

export function isSvgIconFile(file: File): boolean {
  return file.type.toLowerCase() === 'image/svg+xml' || /\.svg$/i.test(file.name)
}

export async function readSvgIconFile(file: File): Promise<string> {
  if (!isSvgIconFile(file)) throw new Error('请选择 SVG 图标文件。')
  if (file.size === 0) throw new Error('SVG 图标是空文件，请选择其它文件。')
  if (file.size > SVG_ICON_MAX_BYTES) throw new Error('SVG 图标不能超过 64 KB，请精简后重试。')
  if (typeof file.text === 'function') {
    const source = await file.text().catch(() => {
      throw new Error('无法读取 SVG 图标，请重新选择文件。')
    })
    return sanitizeSvgIcon(source)
  }
  const source = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () =>
      typeof reader.result === 'string' ? resolve(reader.result) : reject(inputError())
    reader.onerror = () => reject(new Error('无法读取 SVG 图标，请重新选择文件。'))
    reader.onabort = () => reject(new Error('SVG 图标读取已取消，请重新选择文件。'))
    reader.readAsText(file, 'UTF-8')
  })
  return sanitizeSvgIcon(source)
}
