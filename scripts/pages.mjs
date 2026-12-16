// Pages serves main at the repository root. Reuse the tracked public/
// directory for all game data and ship only Vite's bundles alongside it.
import { readFileSync, writeFileSync, cpSync, rmSync } from 'node:fs'
const page = readFileSync('dist/index.html', 'utf8')
  .replace('<head>', '<head>\n<base href="./public/">')
  .replaceAll('"./assets/', '"../pages-assets/')
rmSync('pages-assets', { recursive: true, force: true })
cpSync('dist/assets', 'pages-assets', { recursive: true })
writeFileSync('index.html', page)
writeFileSync('.nojekyll', '')
