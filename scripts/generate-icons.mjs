import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { crc32, deflateSync, inflateSync } from 'node:zlib'
import { chromium } from '@playwright/test'

function readPngChunks(png, size) {
  assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a')
  const chunks = []
  for (let offset = 8; offset < png.length; ) {
    assert.ok(offset + 12 <= png.length, 'Truncated PNG chunk')
    const end = offset + png.readUInt32BE(offset) + 12
    assert.ok(end <= png.length, 'Truncated PNG chunk data')
    const raw = png.subarray(offset, end)
    assert.equal(crc32(raw.subarray(4, -4)), raw.readUInt32BE(raw.length - 4))
    chunks.push({ type: raw.toString('ascii', 4, 8), raw })
    offset = end
  }
  assert.equal(chunks[0]?.type, 'IHDR')
  assert.equal(chunks[0].raw.length, 25)
  assert.equal(chunks[0].raw.readUInt32BE(8), size)
  assert.equal(chunks[0].raw.readUInt32BE(12), size)
  assert.equal(chunks.at(-1)?.type, 'IEND')
  assert.equal(chunks.at(-1).raw.length, 12)
  return chunks
}

function optimizePng(png, size) {
  const chunks = readPngChunks(png, size)
  const idat = chunks.filter(({ type }) => type === 'IDAT')
  assert.ok(idat.length > 0, 'PNG image data is missing')
  const filtered = inflateSync(Buffer.concat(idat.map(({ raw }) => raw.subarray(8, -4))))
  // Recompress the original filter bytes; never change pixels, profiles or metadata.
  const compressed = deflateSync(filtered, { level: 9, memLevel: 9 })
  assert.deepEqual(inflateSync(compressed), filtered)
  const replacement = Buffer.alloc(compressed.length + 12)
  replacement.writeUInt32BE(compressed.length)
  replacement.write('IDAT', 4, 'ascii')
  compressed.copy(replacement, 8)
  replacement.writeUInt32BE(crc32(replacement.subarray(4, -4)), replacement.length - 4)
  const optimized = Buffer.concat([
    png.subarray(0, 8),
    ...chunks.flatMap((chunk) =>
      chunk.type !== 'IDAT' ? [chunk.raw] : chunk === idat[0] ? [replacement] : [],
    ),
  ])
  const verified = readPngChunks(optimized, size)
  assert.deepEqual(
    verified.filter(({ type }) => type !== 'IDAT'),
    chunks.filter(({ type }) => type !== 'IDAT'),
  )
  return optimized.length < png.length ? optimized : png
}

function buildIco(frames) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(frames.length, 4)
  const entries = Buffer.alloc(16 * frames.length)
  let offset = header.length + entries.length
  frames.forEach(({ size, png }, index) => {
    const entry = index * 16
    entries.writeUInt8(size >= 256 ? 0 : size, entry)
    entries.writeUInt8(size >= 256 ? 0 : size, entry + 1)
    entries.writeUInt16LE(1, entry + 4)
    entries.writeUInt16LE(32, entry + 6)
    entries.writeUInt32LE(png.length, entry + 8)
    entries.writeUInt32LE(offset, entry + 12)
    offset += png.length
  })
  return Buffer.concat([header, entries, ...frames.map(({ png }) => png)])
}

/** Every app icon and favicon is rasterized from this one brand source. */
const asset = (path) => fileURLToPath(new URL(`../public/${path}`, import.meta.url))
const source = await readFile(asset('assets/tmtab-icon.svg'), 'utf8')
const browser = await chromium.launch()

const outputs = [
  { size: 16, paths: ['icons/icon-16.png', 'favicon-16x16.png'] },
  { size: 32, paths: ['icons/icon-32.png', 'favicon-32x32.png'] },
  { size: 48, paths: ['icons/icon-48.png'] },
  { size: 64, paths: ['favicon-light.png', 'favicon-dark.png'] },
  { size: 128, paths: ['icons/icon-128.png'] },
  { size: 180, paths: ['apple-touch-icon-180x180.png'] },
  { size: 192, paths: ['icon-192x192.png'] },
  { size: 512, paths: ['icon-512x512.png'] },
]

async function render(page, size, scale = 1) {
  const base64 = await page.evaluate(
    async ({ svg, size, scale }) => {
      const image = new Image()
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = size
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Canvas 2D context is unavailable')
      const content = size * scale
      const offset = (size - content) / 2
      context.drawImage(image, offset, offset, content, content)
      return canvas.toDataURL('image/png').split(',')[1]
    },
    { svg: source, size, scale },
  )
  return optimizePng(Buffer.from(base64, 'base64'), size)
}

try {
  const page = await browser.newPage()
  const rendered = new Map()
  for (const { size, paths } of outputs) {
    const png = await render(page, size)
    rendered.set(size, png)
    for (const path of paths) {
      await writeFile(asset(path), png)
      console.log(`${path}: ${size} × ${size}, ${png.length} bytes`)
    }
  }

  // Keep the painted mark inside the inner 80% maskable safe zone. Scaling the
  // already-padded 512px master to 90% preserves its clear space and proportions.
  const maskable = await render(page, 512, 0.9)
  await writeFile(asset('icon-512x512-maskable.png'), maskable)
  console.log(`icon-512x512-maskable.png: 512 × 512, ${maskable.length} bytes`)

  const ico = buildIco(
    [16, 32, 48].map((size) => ({ size, png: rendered.get(size) ?? assert.fail() })),
  )
  await writeFile(asset('favicon.ico'), ico)
  console.log(`favicon.ico: 16, 32 and 48 frames, ${ico.length} bytes`)
} finally {
  await browser.close()
}
