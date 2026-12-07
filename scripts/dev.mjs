// npm run dev: a local server that renders each page fresh on every request, drafts included.
// Edit a Markdown file or the stylesheet, then reload the page to see it.
import { readFileSync } from 'node:fs'
import { createServer as createHttpServer } from 'node:http'
import { join, resolve } from 'node:path'
import { createServer } from 'vite'

const root = resolve(import.meta.dirname, '..')
const port = Number(process.env.PORT ?? 5210)
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom' })

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
}

createHttpServer((req, res) => {
  vite.middlewares(req, res, async () => {
    const path = new URL(req.url ?? '/', 'http://localhost').pathname
    try {
      const { renderSite, renderParks, fillTemplate } = await vite.ssrLoadModule('/src/entry-server.tsx')
      const park = /^\/park\/\d+\.svg$/.test(path) ? renderParks().find((p) => p.path === path) : undefined
      if (park) {
        res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8' })
        res.end(park.body)
        return
      }
      const pages = renderSite(join(root, 'content'), { includeDrafts: true })
      if (!path.endsWith('/') && pages.some((p) => p.path === `${path}/`)) {
        res.writeHead(301, { Location: `${path}/` })
        res.end()
        return
      }
      const page = pages.find((p) => p.path === path) ?? pages.find((p) => p.path === '/404.html')
      const shell = await vite.transformIndexHtml(path, readFileSync(join(root, 'index.html'), 'utf8'))
      res.writeHead(page.path === path ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end(fillTemplate(shell, page))
    } catch (error) {
      vite.ssrFixStacktrace(error)
      res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end(`<h1>Something in content/ needs fixing</h1><pre>${escapeHtml(String(error.message))}</pre>`)
    }
  })
}).listen(port, '127.0.0.1', () => console.log(`Site running at http://localhost:${port}/ (this computer only)`))
