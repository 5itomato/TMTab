import { resolve } from 'node:path'
import { readFile } from 'node:fs/promises'
import { build, createServer, type Plugin } from 'vite'
import postcss from 'postcss'
import tailwind from 'tailwindcss'
import autoprefixer from 'autoprefixer'
import { transform as minifyCss } from 'lightningcss'

const DEFERRED_CLASSES = [
  'modal',
  'modal-heading',
  'settings-drawer',
  'settings-tabs',
  'settings-content',
  'settings-footer',
  'link-form',
  'dialog-content',
  'segmented',
  'color-pair',
  'engine-menu',
  'shortcut-item-controls',
  'shortcut-item-color',
  'shortcut-item-sizes',
  'shortcut-item-range',
  'shortcut-form-preview',
  'svg-icon-input',
  'shortcut-context-menu',
  'shortcut-menu-item',
  'shortcut-drag-overlay',
  'shortcut-settlement',
  'shortcut-preview',
  'folder-expansion',
  'folder-expansion-clip',
  'folder-return-target',
  'folder-panel',
  'folder-panel-heading',
  'folder-heading-title',
  'drag-hint',
  'insert-before',
  'insert-after',
  'is-dragging',
  'is-settling',
  'is-group-candidate',
  'is-group-pending',
  'is-group-ready',
  'empty-drop-target',
  'dash-drag-overlay',
  'is-drop-over',
  'is-drop-placeholder',
  'dash-root-drop-hint',
  'dash-group-actions',
  'dash-group-btn',
  'page-notice',
  'background-warning',
]
const UNUSED_PREFLIGHT =
  /^(?:abbr\b|blockquote|dl|dd|figure|hr|pre|samp|sub|sup|table|progress|summary|audio|canvas|embed|iframe|object|video|fieldset|legend|textarea|optgroup|dialog|ol|ul|menu|b|strong|small|code)\b|:?-moz-/
const deferredSelector = new RegExp(
  `(?:\\.(?:${DEFERRED_CLASSES.join('|')})(?![\\w-])|\\[data-page-edge\\b|input\\[type=['"]?(?:range|color)['"]?\\])`,
)

function firstScreenCss(source: string): string {
  const stylesheet = postcss.parse(source)
  stylesheet.walkDecls(
    /^--(?:tw-|ui-shadow-panel|ui-backdrop|ui-motion-drawer|ui-motion-page|ui-action|ui-focus-ring|ui-type-caption|ui-type-fine|ui-letter-spacing|danger|shadow-color|glass-alpha)/,
    (declaration) => {
      declaration.remove()
    },
  )
  stylesheet.walkRules((rule) => {
    const selectors = rule.selectors.filter(
      (selector) => !deferredSelector.test(selector) && !UNUSED_PREFLIGHT.test(selector.trim()),
    )
    if (selectors.length && rule.nodes?.length) rule.selectors = selectors
    else rule.remove()
  })
  stylesheet.walkAtRules('keyframes', (rule) => {
    if (rule.params === 'folder-dwell' || rule.params === 'shortcut-insertion-enter') rule.remove()
  })
  stylesheet.walkAtRules((rule) => {
    if (rule.nodes?.length === 0) rule.remove()
  })
  return stylesheet.toString()
}

/** Generate the first document from the live view and CSS, so takeover cannot drift. */
export function startupPlugin(): Plugin {
  let projectRoot = ''
  let isBuild = false
  let rendered: Promise<{ markup: string; css: string }> | undefined
  const alias = () => ({ '@': resolve(projectRoot, 'src') })
  const bundle = async (entry: string) => {
    const result = await build({
      configFile: false,
      root: projectRoot,
      publicDir: false,
      logLevel: 'silent',
      resolve: { alias: alias() },
      build: {
        write: false,
        target: 'chrome120',
        minify: true,
        lib: {
          entry: resolve(projectRoot, `src/app/${entry}.ts`),
          name: 'TMTabStartup',
          formats: ['iife'],
        },
      },
    })
    const output = Array.isArray(result) ? result[0] : result
    if (!('output' in output)) throw new Error('Startup script was not built')
    const script = output.output.find((entry) => entry.type === 'chunk')
    if (!script || script.type !== 'chunk') throw new Error('Startup script is empty')
    return script.code
  }
  const render = async () => {
    const server = await createServer({
      configFile: false,
      root: projectRoot,
      publicDir: false,
      logLevel: 'error',
      resolve: { alias: alias() },
      // This server renders once and closes. A recursive watcher is unnecessary and
      // can starve SSR file reads on Windows while scanning a large workspace.
      server: { middlewareMode: true, watch: null },
      appType: 'custom',
      optimizeDeps: { noDiscovery: true },
    })
    let markup: string
    try {
      const module = await server.ssrLoadModule('/scripts/render-startup.tsx')
      markup = module.renderStartup()
    } finally {
      await server.close()
    }
    const globals = postcss.parse(
      await readFile(resolve(projectRoot, 'src/styles/globals.css'), 'utf8'),
    )
    const sources = await Promise.all(
      [
        'src/styles/quick-links.css',
        'src/features/quick-access/components/quick-access-trigger.css',
        'src/styles/tokens.css',
        'src/styles/home.css',
        'src/styles/dashboard.css',
        'src/features/workspace/workspace.css',
      ].map((path) => readFile(resolve(projectRoot, path), 'utf8')),
    )
    const processed = await postcss([
      tailwind({
        // Deferred UI utilities belong to runtime CSS; startup views use feature CSS.
        content: [{ raw: markup, extension: 'html' }],
        safelist: [
          'startup-recovery',
          'empty-links',
          'empty-link-action',
          'mark-letter',
          'url-input',
          'page-notice',
          'background-warning',
        ],
        corePlugins: { preflight: true },
      }),
      autoprefixer(),
    ]).process(firstScreenCss(globals.toString()), { from: undefined })
    const font = (await readFile(resolve(projectRoot, 'public/fonts/outfit-latin.woff2'))).toString(
      'base64',
    )
    const css =
      `@font-face{font-family:Outfit;src:url(data:font/woff2;base64,${font}) format('woff2');font-style:normal;font-weight:300 500;font-display:block}` +
      firstScreenCss(processed.css) +
      sources.map(firstScreenCss).join('\n') +
      '\n[hidden]{display:none!important}'
    return {
      markup,
      css: minifyCss({
        filename: 'startup.css',
        code: Buffer.from(css),
        minify: true,
        targets: { chrome: 120 << 16 },
      }).code.toString(),
    }
  }
  return {
    name: 'tmt-startup',
    configResolved(config) {
      projectRoot = config.root
      isBuild = config.command === 'build'
    },
    async buildStart() {
      if (!isBuild) return
      for (const entry of ['startup', 'startup-content']) {
        this.emitFile({ type: 'asset', fileName: `${entry}.js`, source: await bundle(entry) })
      }
    },
    configureServer(server) {
      for (const entry of ['startup', 'startup-content'])
        server.middlewares.use(`/${entry}.js`, (_request, response, next) => {
          void bundle(entry).then((code) => {
            response.setHeader('Content-Type', 'text/javascript')
            response.setHeader('Cache-Control', 'no-cache')
            response.end(code)
          }, next)
        })
    },
    transformIndexHtml: {
      order: 'post',
      handler: async (html) => {
        const { markup, css } = await (isBuild ? (rendered ??= render()) : render())
        const head = `<style>${css}</style><script src="/startup.js" blocking="render"></script><script src="/startup-content.js" defer blocking="render"></script>`
        return html
          .replace('<!--tmt-critical-css-->', '')
          .replace('<!--tmt-startup-->', '')
          .replace(/<script\b/, `${head}<script`)
          .replace(/<div id="root">[\s\S]*?<\/div>/, `<div id="root">${markup}</div>`)
          .replace('<!--tmt-startup-content-->', '')
      },
    },
  }
}
