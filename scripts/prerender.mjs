// Injects the prerendered landing and FAQPage structured data into dist/index.html,
// and writes prerendered static SEO guide routes into dist/<slug>/index.html.
// Run after `vite build` and `vite build --ssr src/prerender.tsx --outDir dist-ssr` (see the build script in package.json).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const distDir = new URL('../dist/', import.meta.url)
const htmlPath = new URL('index.html', distDir)
const { render, faqJsonLd, renderGuide, seoGuides, guideJsonLd } = await import(new URL('../dist-ssr/prerender.js', import.meta.url).href)

const template = readFileSync(htmlPath, 'utf8')
const root = '<div id="root"></div>'
if (!template.includes(root)) throw new Error('prerender: empty #root not found in dist/index.html')

const ldPattern = /(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/
const match = template.match(ldPattern)
if (!match) throw new Error('prerender: JSON-LD script not found in dist/index.html')

const escapeAttr = (value) => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const serializeJsonLd = (data) => JSON.stringify(data, null, 2).replaceAll('<', '\\u003c')

// 1. Homepage: inject prerendered landing HTML + FAQPage into the static @graph.
const homeData = JSON.parse(match[2])
homeData['@graph'].push(faqJsonLd())
const homeHtml = template
  .replace(root, () => `<div id="root"><div class="prerendered">${render()}</div></div>`)
  .replace(ldPattern, () => `${match[1]}\n${serializeJsonLd(homeData)}\n${match[3]}`)

writeFileSync(htmlPath, homeHtml)
console.log('prerender: landing + FAQPage JSON-LD injected into dist/index.html')

// 2. High-intent SEO guide routes: generate dist/<slug>/index.html with route-specific meta, canonical, JSON-LD, and HTML.
for (const guide of seoGuides) {
  const url = `https://workoutforge.app/${guide.slug}`
  const title = escapeAttr(guide.title)
  const description = escapeAttr(guide.description)
  const guideHtml = template
    .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${title}</title>`)
    .replace(/<meta name="description" content="[^"]*"\s*\/?>/, () => `<meta name="description" content="${description}" />`)
    .replace(/<link rel="canonical" href="[^"]*"\s*\/?>/, () => `<link rel="canonical" href="${url}" />`)
    .replace(/<meta property="og:url" content="[^"]*"\s*\/?>/, () => `<meta property="og:url" content="${url}" />`)
    .replace(/<meta property="og:title" content="[^"]*"\s*\/?>/, () => `<meta property="og:title" content="${title}" />`)
    .replace(/<meta property="og:description" content="[^"]*"\s*\/?>/, () => `<meta property="og:description" content="${description}" />`)
    .replace(/<meta name="twitter:title" content="[^"]*"\s*\/?>/, () => `<meta name="twitter:title" content="${title}" />`)
    .replace(/<meta name="twitter:description" content="[^"]*"\s*\/?>/, () => `<meta name="twitter:description" content="${description}" />`)
    .replace(ldPattern, () => `${match[1]}\n${serializeJsonLd(guideJsonLd(guide))}\n${match[3]}`)
    .replace(root, () => `<div id="root"><div class="prerendered">${renderGuide(guide.slug)}</div></div>`)

  const outDir = new URL(`${guide.slug}/`, distDir)
  mkdirSync(outDir, { recursive: true })
  writeFileSync(new URL('index.html', outDir), guideHtml)
  console.log(`prerender: wrote dist/${guide.slug}/index.html`)
}
