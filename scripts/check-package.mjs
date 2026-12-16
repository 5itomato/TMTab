import assert from 'node:assert/strict'
import { readFile, readdir, stat } from 'node:fs/promises'
import { resolve, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = fileURLToPath(new URL('../', import.meta.url))

export async function collectFiles(directory) {
  const files = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) files.push(...(await collectFiles(path)))
    else if (entry.isFile()) files.push(path)
  }
  return files.sort()
}

export async function checkPackage() {
  const dist = resolve(root, 'dist')
  const manifest = JSON.parse(await readFile(join(dist, 'manifest.json'), 'utf8'))
  const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
  assert.equal(manifest.manifest_version, 3)
  assert.equal(manifest.name, 'TMTab')
  assert.equal(manifest.version, pkg.version)
  assert.equal(manifest.minimum_chrome_version, '120')
  assert.equal(manifest.chrome_url_overrides?.newtab, 'index.html')
  assert.deepEqual(manifest.permissions, ['storage', 'history', 'favicon'])
  assert.deepEqual(manifest.optional_permissions, ['bookmarks'])
  assert.equal(manifest.permissions.includes('bookmarks'), false)
  assert.equal(manifest.host_permissions?.length ?? 0, 0)
  assert.equal(manifest.key, undefined, 'Keep existing unpacked extension identities unchanged')
  assert.equal(manifest.optional_host_permissions?.length ?? 0, 0)
  assert.equal(manifest.content_scripts?.length ?? 0, 0)
  assert.equal(manifest.background, undefined)
  assert.equal(
    manifest.content_security_policy.extension_pages,
    "script-src 'self'; object-src 'none';",
  )
  for (const size of ['16', '32', '48', '128']) {
    const icon = resolve(dist, manifest.icons[size])
    assert.ok(icon.startsWith(dist + sep), 'Icon path must stay inside the package')
    const png = await readFile(icon)
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a')
    assert.equal(png.readUInt32BE(16), Number(size))
    assert.equal(png.readUInt32BE(20), Number(size))
  }
  for (const asset of [
    'backgrounds/mist.webp',
    'backgrounds/mountains.webp',
    'backgrounds/forest.webp',
    'backgrounds/ATTRIBUTION.md',
    'fonts/outfit-latin.woff2',
    'fonts/OFL.txt',
    'assets/tmtab-icon.svg',
    'assets/tmtab-logo-horizontal.svg',
    'favicon.ico',
    'favicon-light.png',
    'favicon-dark.png',
    'favicon-16x16.png',
    'favicon-32x32.png',
    'apple-touch-icon-180x180.png',
    'icon-192x192.png',
    'icon-512x512.png',
    'icon-512x512-maskable.png',
    'site.webmanifest',
  ]) {
    assert.ok((await stat(join(dist, asset))).size > 0, `Missing packaged resource: ${asset}`)
  }
  for (const [asset, size] of [
    ['favicon-16x16.png', 16],
    ['favicon-32x32.png', 32],
    ['favicon-light.png', 64],
    ['favicon-dark.png', 64],
    ['apple-touch-icon-180x180.png', 180],
  ]) {
    const png = await readFile(join(dist, asset))
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a')
    assert.equal(png.readUInt32BE(16), size)
    assert.equal(png.readUInt32BE(20), size)
  }
  const iconSource = await readFile(join(dist, 'assets/tmtab-icon.svg'), 'utf8')
  assert.match(iconSource, /viewBox="0 0 512 512"/)
  assert.match(iconSource, /id="tmtab-mark"/)
  assert.doesNotMatch(iconSource, /<text\b/)
  const horizontalSource = await readFile(join(dist, 'assets/tmtab-logo-horizontal.svg'), 'utf8')
  assert.match(horizontalSource, /viewBox="0 0 1411\.78 691\.45"/)
  assert.match(horizontalSource, /id="tmtab-wordmark"/)
  assert.doesNotMatch(horizontalSource, /<text\b/)
  const webManifest = JSON.parse(await readFile(join(dist, 'site.webmanifest'), 'utf8'))
  assert.equal(webManifest.name, 'TMTab')
  assert.equal(webManifest.short_name, 'TMTab')
  assert.equal(webManifest.theme_color, '#F1332C')
  assert.ok(
    webManifest.icons.some((icon) => icon.purpose === 'maskable'),
    'PWA manifest must provide a maskable icon',
  )
  for (const icon of webManifest.icons) {
    assert.match(icon.src, /^\/[a-z0-9.-]+\.png$/, 'PWA icon must use a packaged root PNG')
    const [width, height] = icon.sizes.split('x').map(Number)
    const png = await readFile(join(dist, icon.src.slice(1)))
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a')
    assert.equal(png.readUInt32BE(16), width)
    assert.equal(png.readUInt32BE(20), height)
  }
  const ico = await readFile(join(dist, 'favicon.ico'))
  assert.equal(ico.readUInt16LE(0), 0)
  assert.equal(ico.readUInt16LE(2), 1)
  assert.equal(ico.readUInt16LE(4), 3)
  for (const [index, size] of [16, 32, 48].entries()) {
    const entry = 6 + index * 16
    assert.equal(ico.readUInt8(entry), size)
    assert.equal(ico.readUInt8(entry + 1), size)
    const length = ico.readUInt32LE(entry + 8)
    const offset = ico.readUInt32LE(entry + 12)
    const frame = ico.subarray(offset, offset + length)
    assert.equal(frame.length, length)
    assert.equal(frame.toString('hex', 0, 8), '89504e470d0a1a0a')
    assert.equal(frame.readUInt32BE(16), size)
    assert.equal(frame.readUInt32BE(20), size)
  }
  const html = await readFile(join(dist, 'index.html'), 'utf8')
  assert.match(html, /lang="zh-CN"/)
  assert.match(html, /<title>TMTab<\/title>/)
  assert.match(html, /data-startup="loading"/)
  for (const [relation, href] of [
    ['icon', '/favicon.ico'],
    ['icon', '/favicon-32x32.png'],
    ['icon', '/favicon-16x16.png'],
    ['apple-touch-icon', '/apple-touch-icon-180x180.png'],
    ['manifest', '/site.webmanifest'],
  ]) {
    assert.ok(
      html.includes(`rel="${relation}"`) && html.includes(`href="${href}"`),
      `Missing packaged head resource: ${href}`,
    )
  }
  assert.ok(
    Buffer.byteLength(html) <= 100 * 1024,
    'Static first-screen HTML must stay within 100 KiB',
  )
  assert.doesNotMatch(
    html,
    /id=["']startup-shell["']|class=["'][^"']*startup-(?:clock|search|sites)/,
    'The package must not substitute a skeleton for real content',
  )
  assert.match(html, /<main\b[^>]*\bid="main-content"/, 'The real main must be present in the HTML')
  assert.match(
    html,
    /<input\b[^>]*\bclass="search-input"/,
    'The native search input must exist before React',
  )
  assert.match(
    html,
    /<form\b[^>]*\bclass="search-form"/,
    'The first screen must contain the working search form',
  )
  assert.match(
    html,
    /<time\b[^>]*>[^<]+<\/time>/,
    'The first screen must include a real clock/date',
  )
  for (const title of ['Google', 'GitHub', 'YouTube', '哔哩哔哩', '知乎', '维基百科']) {
    assert.ok(html.includes(`>${title}</span>`), `Missing first-screen shortcut: ${title}`)
  }
  assert.match(html, /<svg\b[\s\S]*?<path\b/, 'First-screen icons must be embedded')
  assert.match(
    html,
    /@font-face\s*\{[^}]*url\(["']?data:font\/woff2;base64,/,
    'The first-screen font must be embedded in critical CSS',
  )
  assert.doesNotMatch(
    html,
    /<link\b[^>]*\brel=["']stylesheet["']/i,
    'External stylesheets must not block the first screen',
  )
  const startup = html.match(/<script\b[^>]*\bsrc="\/startup\.js"[^>]*>/)?.[0]
  assert.ok(startup, 'The first-paint bootstrap must be packaged in the head')
  assert.doesNotMatch(startup, /\b(?:async|defer|type)\s*(?:=|>)/)
  assert.match(startup, /blocking="render"/)
  assert.ok(
    html.indexOf(startup) < html.indexOf('</head>'),
    'Appearance must run synchronously in the head',
  )
  const content = html.match(/<script\b[^>]*\bsrc="\/startup-content\.js"[^>]*>/)?.[0]
  assert.ok(content, 'The synchronous content bootstrap must be packaged')
  assert.doesNotMatch(content, /\b(?:async|type)\s*(?:=|>)/)
  assert.match(content, /\bdefer(?:\s|>)/)
  assert.match(content, /blocking="render"/)
  assert.ok(
    html.indexOf(content) < html.indexOf('</head>') &&
      html.indexOf(content) < html.indexOf('<script type="module"'),
    'Cached content must run from a render-blocking head script before application modules',
  )
  let startupBytes = 0
  for (const name of ['startup.js', 'startup-content.js']) {
    const code = await readFile(join(dist, name), 'utf8')
    assert.ok(code.length > 0, `Empty startup script: ${name}`)
    startupBytes += Buffer.byteLength(code)
    assert.doesNotMatch(
      code,
      /react(?:\.transitional)?\.element|react-dom|__REACT|react\.production|react\.development|hydrateRoot|createRoot/,
      `React must not enter the synchronous first-paint script: ${name}`,
    )
  }
  assert.ok(
    startupBytes <= 40 * 1024,
    'Combined synchronous startup scripts must stay within 40 KiB',
  )
  assert.doesNotMatch(html, /<script\b[^>]*\bsrc=["']https?:/i)
  for (const match of html.matchAll(/(?:src|href)="(\/?(?:assets|fonts|icons)\/[^"?#]+)"/g)) {
    await stat(join(dist, match[1].replace(/^\//, '')))
  }
  const files = await collectFiles(dist)
  for (const file of files.filter((path) => /\.(?:html|css|js|json)$/.test(path))) {
    const code = await readFile(file, 'utf8')
    assert.doesNotMatch(
      code,
      /(?:localhost|127\.0\.0\.1):\d+|@vite\/client|vite\/dist\/client/,
      `Development runtime in ${relative(dist, file)}`,
    )
    assert.doesNotMatch(
      code,
      /\beval\s*\(|new\s+Function\s*\(/,
      `Dynamic script execution in ${relative(dist, file)}`,
    )
    if (file.endsWith('.css')) assert.doesNotMatch(code, /(?:url\(|@import\s+)["']?https?:/i)
  }
  console.log(
    `Package verified: MV3, real static first screen (${Buffer.byteLength(html)} B HTML, ${startupBytes} B synchronous JS), local data with appearance sync, no remote hosts, ${files.length} local files, version ${manifest.version}`,
  )
  return { dist, files, version: manifest.version }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  await checkPackage()
