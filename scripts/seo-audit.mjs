import { readFileSync } from 'node:fs'

const DIST_DIR = new URL('../dist/', import.meta.url)
const SITE_ORIGIN = 'https://doc.madproducer.top'
const errors = []

function readDist(relativePath) {
  return readFileSync(new URL(relativePath, DIST_DIR), 'utf8')
}

function matches(html, pattern) {
  return [...html.matchAll(pattern)].map((match) => match[1])
}

function htmlFileFor(urlString) {
  const { pathname } = new URL(urlString)

  if (pathname === '/') return 'index.html'
  if (pathname.endsWith('/')) return `${pathname.slice(1)}index.html`
  return `${pathname.slice(1)}.html`
}

function assert(condition, message) {
  if (!condition) errors.push(message)
}

const sitemap = readDist('sitemap.xml')
const sitemapUrls = matches(sitemap, /<loc>([^<]+)<\/loc>/g)
const uniqueSitemapUrls = new Set(sitemapUrls)

assert(sitemapUrls.length > 0, 'sitemap.xml does not contain any URLs')
assert(
  sitemapUrls.length === uniqueSitemapUrls.size,
  'sitemap.xml contains duplicate URLs'
)

const titles = new Map()
const descriptions = new Map()
const hreflangByUrl = new Map()

for (const url of sitemapUrls) {
  const file = htmlFileFor(url)
  let html

  try {
    html = readDist(file)
  } catch {
    errors.push(`${url}: expected output file ${file} is missing`)
    continue
  }

  const title = matches(html, /<title>([^<]*)<\/title>/g)
  const description = matches(
    html,
    /<meta\s+name="description"\s+content="([^"]*)"/g
  )
  const canonical = matches(
    html,
    /<link\s+rel="canonical"\s+href="([^"]*)"/g
  )
  const robots = matches(
    html,
    /<meta\s+name="robots"\s+content="([^"]*)"/g
  )
  const languages = matches(
    html,
    /<link\s+rel="alternate"\s+hreflang="([^"]*)"/g
  )
  const alternateLinks = [...html.matchAll(
    /<link\s+rel="alternate"\s+hreflang="([^"]*)"\s+href="([^"]*)"/g
  )].map((match) => ({ language: match[1], url: match[2] }))
  const structuredData = matches(
    html,
    /<script\s+type="application\/ld\+json">([^<]+)<\/script>/g
  )

  assert(title.length === 1 && title[0], `${url}: expected one non-empty title`)
  assert(
    description.length === 1 && description[0],
    `${url}: expected one non-empty meta description`
  )
  assert(
    canonical.length === 1 && canonical[0] === url,
    `${url}: canonical must exactly match the sitemap URL`
  )
  assert(
    robots.length === 1 && robots[0].includes('index, follow'),
    `${url}: expected one index, follow robots directive`
  )
  assert(
    ['zh-Hans', 'en', 'x-default'].every((lang) => languages.includes(lang)),
    `${url}: missing one or more hreflang values`
  )
  assert(
    alternateLinks.length === 3,
    `${url}: expected exactly three hreflang links`
  )
  assert(
    html.includes(`<html lang="${new URL(url).pathname.startsWith('/en/') ? 'en-US' : 'zh-CN'}"`),
    `${url}: HTML language does not match the localized route`
  )
  assert(
    !html.includes('<title>404') && !html.includes('content="Not Found"'),
    `${url}: rendered with 404 metadata`
  )
  assert(structuredData.length === 1, `${url}: expected one JSON-LD block`)
  hreflangByUrl.set(url, alternateLinks)

  for (const json of structuredData) {
    try {
      JSON.parse(json)
    } catch {
      errors.push(`${url}: JSON-LD is not valid JSON`)
    }
  }

  if (title[0]) {
    assert(
      !titles.has(title[0]),
      `${url}: duplicate title shared with ${titles.get(title[0])}`
    )
    titles.set(title[0], url)
  }

  if (description[0]) {
    assert(
      !descriptions.has(description[0]),
      `${url}: duplicate description shared with ${descriptions.get(description[0])}`
    )
    descriptions.set(description[0], url)
  }
}

for (const [url, links] of hreflangByUrl) {
  for (const link of links) {
    assert(
      uniqueSitemapUrls.has(link.url),
      `${url}: hreflang ${link.language} points outside the canonical sitemap`
    )

    if (link.language === 'x-default') continue

    const reciprocalLinks = hreflangByUrl.get(link.url) ?? []
    assert(
      reciprocalLinks.some((candidate) => candidate.url === url),
      `${url}: hreflang ${link.language} is not reciprocal`
    )
  }
}

const notFound = readDist('404.html')
assert(
  /<meta\s+name="robots"\s+content="noindex, follow"/.test(notFound),
  '404.html must contain a noindex robots directive'
)
assert(
  !/<link\s+rel="canonical"/.test(notFound),
  '404.html must not declare a canonical URL'
)

const robotsTxt = readDist('robots.txt')
assert(/User-agent:\s*\*/i.test(robotsTxt), 'robots.txt is missing User-agent: *')
assert(/Allow:\s*\//i.test(robotsTxt), 'robots.txt is missing Allow: /')
assert(
  robotsTxt.includes(`${SITE_ORIGIN}/sitemap.xml`),
  'robots.txt does not reference the canonical sitemap URL'
)

for (const verificationFile of [
  'google857d3e5d3bc7bb1c.html',
  'BingSiteAuth.xml'
]) {
  try {
    readDist(verificationFile)
  } catch {
    errors.push(`${verificationFile} is missing from the build output`)
  }
}

for (const machineFile of ['llms.txt', 'llms-full.txt', 'en/llms-full.txt']) {
  try {
    const text = readDist(machineFile)
    assert(text.length > 1000, `${machineFile} looks empty`)
  } catch {
    errors.push(`${machineFile} is missing from the build output`)
  }
}

for (const url of sitemapUrls) {
  const html = readDist(htmlFileFor(url))
  const markdown = matches(
    html,
    /<link\s+rel="alternate"\s+type="text\/markdown"[^>]*href="([^"]*)"/g
  )
  assert(markdown.length === 1, `${url}: expected one Markdown alternate link`)
  if (markdown[0]) {
    try {
      readDist(new URL(markdown[0]).pathname.slice(1))
    } catch {
      errors.push(`${url}: Markdown copy ${markdown[0]} is missing`)
    }
  }
}

// ---------------------------------------------------------------------------
// Structured data, social tags and the image sitemap

const ARTICLE_TYPES = new Set(['Article', 'TechArticle', 'ScholarlyArticle'])
const warnings = []

function isHome(url) {
  const { pathname } = new URL(url)
  return pathname === '/' || pathname === '/en/'
}

function collectIdReferences(value, references = []) {
  if (Array.isArray(value)) {
    for (const item of value) collectIdReferences(item, references)
  } else if (value && typeof value === 'object') {
    const keys = Object.keys(value)
    if (keys.length === 1 && keys[0] === '@id') references.push(value['@id'])
    for (const key of keys) collectIdReferences(value[key], references)
  }
  return references
}

for (const url of sitemapUrls) {
  const html = readDist(htmlFileFor(url))
  const [json] = matches(html, /<script\s+type="application\/ld\+json">([^<]+)<\/script>/g)
  let data
  try {
    data = JSON.parse(json)
  } catch {
    continue // already reported above
  }

  const graph = data['@graph'] ?? []
  const byId = new Map(graph.filter((node) => node['@id']).map((node) => [node['@id'], node]))
  const declaredIds = new Set()
  ;(function collectIds(value) {
    if (Array.isArray(value)) value.forEach(collectIds)
    else if (value && typeof value === 'object') {
      if (value['@id'] && Object.keys(value).length > 1) declaredIds.add(value['@id'])
      Object.values(value).forEach(collectIds)
    }
  })(graph)
  const types = (node) => [node['@type']].flat()
  const ofType = (type) => graph.filter((node) => types(node).includes(type))

  assert(data['@context'] === 'https://schema.org', `${url}: JSON-LD @context must be https://schema.org`)
  assert(ofType('WebSite').length === 1, `${url}: JSON-LD needs one WebSite node`)
  assert(ofType('Organization').length >= 1, `${url}: JSON-LD needs an Organization node`)

  for (const reference of collectIdReferences(graph)) {
    assert(declaredIds.has(reference), `${url}: JSON-LD reference ${reference} has no matching node`)
  }

  const webPage = byId.get(`${url}#webpage`)
  assert(webPage, `${url}: JSON-LD has no WebPage node for the canonical URL`)
  if (webPage) {
    assert(webPage.url === url, `${url}: WebPage url does not match the canonical URL`)
    assert(webPage.name && webPage.description, `${url}: WebPage needs a name and description`)
  }

  if (isHome(url)) {
    const faq = ofType('FAQPage')[0]
    assert(faq?.mainEntity?.length > 0, `${url}: home page should carry its FAQ as FAQPage`)
    assert(ofType('ItemList')[0]?.itemListElement?.length > 0, `${url}: home page should list its sections`)
  } else {
    const article = graph.find((node) => types(node).some((type) => ARTICLE_TYPES.has(type)))
    assert(article, `${url}: expected an Article, TechArticle or ScholarlyArticle node`)
    if (article) {
      for (const field of ['headline', 'author', 'publisher', 'image', 'mainEntityOfPage']) {
        assert(article[field], `${url}: ${article['@type']} is missing ${field}`)
      }
      if (article.datePublished && article.dateModified) {
        assert(
          new Date(article.datePublished) <= new Date(article.dateModified),
          `${url}: datePublished is later than dateModified`
        )
      }
    }

    const breadcrumb = ofType('BreadcrumbList')[0]
    const crumbs = breadcrumb?.itemListElement ?? []
    assert(crumbs.length >= 2, `${url}: expected a breadcrumb with at least two items`)
    assert(crumbs.at(-1)?.item === url, `${url}: last breadcrumb item must be the page itself`)
    crumbs.forEach((crumb, index) => {
      assert(crumb.position === index + 1 && crumb.name && crumb.item, `${url}: malformed breadcrumb item ${index + 1}`)
    })
  }

  if (new URL(url).pathname.endsWith('/mad/glossary')) {
    assert(ofType('DefinedTermSet')[0]?.hasDefinedTerm?.length > 20, `${url}: glossary terms are missing from JSON-LD`)
  }

  for (const [attribute, name] of [
    ['property', 'og:title'],
    ['property', 'og:description'],
    ['property', 'og:image'],
    ['property', 'og:url'],
    ['name', 'twitter:card'],
    ['name', 'keywords']
  ]) {
    assert(
      new RegExp(`<meta\\s+${attribute}="${name}"\\s+content="[^"]+"`).test(html),
      `${url}: missing ${name}`
    )
  }
  const ogUrl = matches(html, /<meta\s+property="og:url"\s+content="([^"]*)"/g)[0]
  assert(ogUrl === url, `${url}: og:url must match the canonical URL`)

  const [title] = matches(html, /<title>([^<]*)<\/title>/g)
  if (title && [...title].length > 70) warnings.push(`${url}: title is ${[...title].length} characters`)
}

const lastmods = matches(sitemap, /<lastmod>([^<]+)<\/lastmod>/g)
assert(
  lastmods.length === 0 || lastmods.length === sitemapUrls.length,
  'sitemap.xml must give lastmod for every URL or for none'
)
for (const image of new Set(matches(sitemap, /<image:loc>([^<]+)<\/image:loc>/g))) {
  try {
    readFileSync(new URL(new URL(image).pathname.slice(1), DIST_DIR))
  } catch {
    errors.push(`sitemap.xml lists image ${image}, which is not in the build output`)
  }
}

for (const warning of warnings) console.warn(`SEO audit warning: ${warning}`)

if (errors.length) {
  console.error(`SEO audit failed with ${errors.length} issue(s):`)
  for (const error of errors) console.error(`- ${error}`)
  process.exit(1)
}

console.log(`SEO audit passed for ${sitemapUrls.length} canonical pages.`)
