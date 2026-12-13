import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { DefaultTheme, HeadConfig, SiteConfig } from 'vitepress'

/*
 * Search engine metadata for every MAD DOC page.
 *
 * - createSeoHead()        <head> tags: canonical, hreflang, Open Graph,
 *                          Twitter card, keywords and one JSON-LD @graph.
 * - enrichStructuredData() adds the images a page actually renders to its
 *                          JSON-LD (image URLs are only known after Vite
 *                          has hashed them).
 * - enhanceSitemapItems()  hreflang alternates, accurate lastmod and image
 *                          entries for sitemap.xml.
 *
 * Per-page facts that cannot be derived from the build (the real author of
 * an archived or translated work, its licence, the source it summarises) are
 * declared in that page's frontmatter under `seo:`; see README.md.
 */

export const SITE_URL = 'https://doc.madproducer.top'
export const SITE_NAME = 'MAD DOC'
export const ZH_DESCRIPTION =
  'MAD DOC 是 MAD Producer 麦德工坊维护的 MAD·AMV 资料库：MAD 和 AMV 是什么、作品类型、历史、创作工具、比赛规范与来源索引'
export const EN_DESCRIPTION =
  'MAD DOC is a MAD·AMV knowledge base maintained by MAD Producer: what MAD and AMV are, types of works, history, creation tools, contest guidelines, and sources.'
const ZH_HOME_TITLE = 'MAD·AMV 资料库'
const EN_HOME_TITLE = 'MAD·AMV Knowledge Base'

const SITE_LICENSE = 'https://creativecommons.org/licenses/by-sa/4.0/'
const SOCIAL_IMAGE = `${SITE_URL}/covers/mad-doc-renewal-gfx-16x9-v3.png`
const LOGO_URL = `${SITE_URL}/brand/mad-producer-logo.webp`
const ORGANIZATION_ID = `${SITE_URL}/#organization`
const PARENT_ORGANIZATION_ID = 'https://madproducer.com/#organization'
const WEBSITE_ID = `${SITE_URL}/#website`
const X_HANDLE = '@Infinite_Team_X'

// ---------------------------------------------------------------------------
// Types

interface SeoPerson {
  type?: 'Person' | 'Organization'
  name: string
  alternateName?: string
  url?: string
}

interface SeoSource {
  type?: string
  name: string
  url?: string
  author?: SeoPerson
  inLanguage?: string
}

/** Optional per-page overrides, written in frontmatter under `seo:`. */
interface SeoFrontmatter {
  /** schema.org type of the main work, e.g. TechArticle or ScholarlyArticle. */
  type?: string
  /** Real author(s) when the text is not written by MAD Producer Studio. */
  author?: SeoPerson | SeoPerson[]
  /** Licence URL of this page's text, or false when no licence is stated. */
  license?: string | false
  /** Language of the original work when the Chinese page is the translation. */
  original?: 'zh' | 'en'
  /** When the underlying work was first written, if known (YYYY or YYYY-MM). */
  dateCreated?: string | number
  /** Institution the work was produced at. */
  sourceOrganization?: string
  /** Works this page summarises, translates or reproduces. */
  isBasedOn?: SeoSource | SeoSource[]
}

interface SeoPageData {
  relativePath: string
  title: string
  description: string
  frontmatter: Record<string, any>
  lastUpdated?: number
}

interface SitemapLink {
  lang: string
  hreflang?: string
  url: string
}

interface SitemapItem {
  url: string
  lastmod?: number | string
  links?: SitemapLink[]
  img?: { url: string }[]
}

type JsonLd = Record<string, any>

// ---------------------------------------------------------------------------
// Paths

function pagePath(relativePath: string): string {
  const withoutExtension = relativePath.replace(/\.md$/, '')

  if (withoutExtension === 'index') return '/'
  if (withoutExtension.endsWith('/index')) {
    return `/${withoutExtension.slice(0, -'index'.length)}`
  }

  return `/${withoutExtension}`
}

function absoluteUrl(path: string): string {
  return new URL(path, `${SITE_URL}/`).href
}

function markdownPath(relativePath: string): string {
  return `/${relativePath}`
}

function counterpartFile(relativePath: string): string {
  return relativePath.startsWith('en/')
    ? relativePath.slice('en/'.length)
    : `en/${relativePath}`
}

function isHomePath(path: string): boolean {
  return path === '/' || path === '/en/'
}

function safeJson(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}

// ---------------------------------------------------------------------------
// Dates from git history
//
// VitePress reads `git log -1` per file. In a shallow clone (common on build
// hosts) every page then reports the date of the newest commit, which would
// tell search engines that all pages changed today. Dates are only emitted
// when the full history is present; `npm run build` tries to fetch it first
// (scripts/ensure-git-history.mjs).

let historyComplete: boolean | undefined

function hasFullHistory(cwd: string): boolean {
  if (historyComplete !== undefined) return historyComplete
  try {
    const shallow = execFileSync('git', ['rev-parse', '--is-shallow-repository'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    }).trim()
    historyComplete = shallow === 'false'
  } catch {
    historyComplete = false
  }
  if (!historyComplete) {
    console.warn(
      '[seo] Git history is shallow or missing; datePublished, dateModified and sitemap lastmod are omitted.'
    )
  }
  return historyComplete
}

interface PageDates {
  published?: string
  modified?: string
}

const datesByFile = new Map<string, PageDates>()

function gitDates(file: string): PageDates {
  const cached = datesByFile.get(file)
  if (cached) return cached

  let dates: PageDates = {}
  const cwd = join(file, '..')
  if (existsSync(file) && hasFullHistory(cwd)) {
    try {
      const log = execFileSync('git', ['log', '--follow', '--format=%aI', '--', file], {
        cwd,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore']
      })
        .split('\n')
        .filter(Boolean)
      if (log.length) dates = { modified: log[0], published: log[log.length - 1] }
    } catch {
      dates = {}
    }
  }

  datesByFile.set(file, dates)
  return dates
}

function frontmatterDate(value: unknown): string | undefined {
  if (value instanceof Date && !Number.isNaN(+value)) {
    return value.toISOString().slice(0, 10)
  }
  if (typeof value === 'string' && /^\d{4}(-\d{2}){0,2}/.test(value)) return value
  return undefined
}

// ---------------------------------------------------------------------------
// Navigation (breadcrumbs and collection pages follow the sidebar)

const sidebars: { zh: DefaultTheme.SidebarItem[]; en: DefaultTheme.SidebarItem[] } = {
  zh: [],
  en: []
}

export function registerSidebars(
  zh: DefaultTheme.SidebarItem[],
  en: DefaultTheme.SidebarItem[]
) {
  sidebars.zh = zh
  sidebars.en = en
}

function findTrail(
  items: DefaultTheme.SidebarItem[],
  path: string,
  trail: DefaultTheme.SidebarItem[] = []
): DefaultTheme.SidebarItem[] | undefined {
  for (const item of items) {
    const next = [...trail, item]
    if (item.link === path) return next
    if (item.items) {
      const found = findTrail(item.items, path, next)
      if (found) return found
    }
  }
  return undefined
}

function firstLink(item: DefaultTheme.SidebarItem): string | undefined {
  if (item.link) return item.link
  for (const child of item.items ?? []) {
    const link = firstLink(child)
    if (link) return link
  }
  return undefined
}

function breadcrumbData(canonical: string, title: string, isEnglish: boolean, path: string) {
  if (isHomePath(path)) return undefined

  const items: { name: string; item: string }[] = [
    { name: isEnglish ? 'Home' : '首页', item: absoluteUrl(isEnglish ? '/en/' : '/') }
  ]

  const trail = findTrail(isEnglish ? sidebars.en : sidebars.zh, path) ?? []
  for (const ancestor of trail.slice(0, -1)) {
    const link = firstLink(ancestor)
    if (!link || !ancestor.text) continue
    const url = absoluteUrl(link)
    if (url === canonical || items.some((entry) => entry.item === url)) continue
    items.push({ name: ancestor.text, item: url })
  }
  items.push({ name: title, item: canonical })

  return {
    '@type': 'BreadcrumbList',
    '@id': `${canonical}#breadcrumb`,
    itemListElement: items.map((entry, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      ...entry
    }))
  }
}

function sectionName(isEnglish: boolean, path: string): string | undefined {
  const trail = findTrail(isEnglish ? sidebars.en : sidebars.zh, path)
  return trail && trail.length > 1 ? trail[0].text : undefined
}

/** Pages a collection page leads to: its sidebar children, or siblings below an index page. */
function collectionLinks(
  isEnglish: boolean,
  path: string,
  frontmatter: Record<string, any>
): { name: string; url: string; description?: string }[] {
  if (isHomePath(path)) {
    return (frontmatter.features ?? [])
      .filter((feature: any) => feature?.link && feature?.title)
      .map((feature: any) => ({
        name: feature.title,
        url: absoluteUrl(feature.link),
        description: feature.details
      }))
  }

  const trail = findTrail(isEnglish ? sidebars.en : sidebars.zh, path)
  if (!trail) return []
  const self = trail[trail.length - 1]

  let children: DefaultTheme.SidebarItem[] = self.items ?? []
  if (!children.length && path.endsWith('/') && trail.length > 1) {
    children = (trail[trail.length - 2].items ?? []).filter(
      (item) => item !== self && item.link?.startsWith(path)
    )
  }

  return children
    .filter((item) => item.link && item.text)
    .map((item) => ({ name: item.text!, url: absoluteUrl(item.link!) }))
}

// ---------------------------------------------------------------------------
// Markdown helpers (data is read from the page source, so it always matches the page)

function plainText(markdown: string): string {
  return markdown
    .replace(/<Badge[^>]*text="([^"]*)"[^>]*\/>/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/(^|[^*])\*([^*]+)\*/g, '$1$2')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\\\|/g, '|')
    .replace(/\s+/g, ' ')
    .trim()
}

function stripFrontmatter(source: string): string {
  return source.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '')
}

/** Two-column tables headed "术语 | 含义" or "Term | Meaning". */
function glossaryTerms(source: string): { name: string; description: string }[] {
  const terms: { name: string; description: string }[] = []
  let inTable = false

  for (const line of stripFrontmatter(source).split('\n')) {
    if (/^\|\s*(术语|Term)\s*\|\s*(含义|Meaning)\s*\|\s*$/.test(line)) {
      inTable = true
      continue
    }
    if (!inTable) continue
    if (/^\|\s*:?-+:?\s*\|/.test(line)) continue
    if (!line.startsWith('|')) {
      inTable = false
      continue
    }
    const cells = line
      .replace(/^\|/, '')
      .replace(/\|\s*$/, '')
      .split(/(?<!\\)\|/)
      .map((cell) => plainText(cell))
    if (cells.length >= 2 && cells[0] && cells[1]) {
      terms.push({ name: cells[0], description: cells.slice(1).join(' | ') })
    }
  }

  return terms
}

/** Questions under a `## … {#faq}` heading: each `### question` followed by its answer. */
function faqEntries(source: string): { question: string; answer: string }[] {
  const body = stripFrontmatter(source)
  const start = body.search(/^##\s.*\{#faq\}\s*$/m)
  if (start < 0) return []

  const rest = body.slice(start).split('\n').slice(1).join('\n')
  const end = rest.search(/^##\s/m)
  const section = end < 0 ? rest : rest.slice(0, end)

  return section
    .split(/^###\s+/m)
    .slice(1)
    .map((block) => {
      const [question, ...answer] = block.split('\n')
      return {
        question: plainText(question.replace(/\{#[^}]*\}/, '')),
        answer: plainText(answer.join('\n'))
      }
    })
    .filter((entry) => entry.question && entry.answer)
}

// ---------------------------------------------------------------------------
// Structured data

function organizationNodes(): JsonLd[] {
  return [
    {
      '@type': 'Organization',
      '@id': ORGANIZATION_ID,
      name: 'MAD Producer Studio',
      url: 'https://madproducer.com/',
      email: 'hi@madproducer.com',
      logo: {
        '@type': 'ImageObject',
        '@id': `${SITE_URL}/#logo`,
        url: LOGO_URL,
        contentUrl: LOGO_URL,
        width: 300,
        height: 300,
        caption: 'MAD Producer'
      },
      image: { '@id': `${SITE_URL}/#logo` },
      parentOrganization: { '@id': PARENT_ORGANIZATION_ID },
      sameAs: [
        'https://space.bilibili.com/3546821106338121',
        'https://www.youtube.com/@InfiniteTeamOfficial',
        'https://x.com/Infinite_Team_X',
        'https://github.com/MAD-Producer'
      ]
    },
    {
      '@type': 'Organization',
      '@id': PARENT_ORGANIZATION_ID,
      name: 'MAD Producer',
      alternateName: ['麦德工坊', 'MAD Producer 麦德工坊'],
      url: 'https://madproducer.com/',
      sameAs: ['https://madproducer.cn/']
    }
  ]
}

function websiteNode(): JsonLd {
  return {
    '@type': 'WebSite',
    '@id': WEBSITE_ID,
    url: `${SITE_URL}/`,
    name: SITE_NAME,
    alternateName: [ZH_HOME_TITLE, EN_HOME_TITLE, 'MAD Producer MAD DOC', '麦德工坊 MAD DOC'],
    description: ZH_DESCRIPTION,
    inLanguage: ['zh-CN', 'en-US'],
    publisher: { '@id': ORGANIZATION_ID },
    copyrightHolder: { '@id': ORGANIZATION_ID },
    license: SITE_LICENSE
  }
}

function asArray<T>(value: T | T[] | undefined): T[] {
  if (value === undefined || value === null) return []
  return Array.isArray(value) ? value : [value]
}

function personNode(person: SeoPerson): JsonLd {
  return {
    '@type': person.type ?? 'Person',
    name: person.name,
    ...(person.alternateName ? { alternateName: person.alternateName } : {}),
    ...(person.url ? { url: person.url } : {})
  }
}

function sourceNode(source: SeoSource): JsonLd {
  return {
    '@type': source.type ?? 'CreativeWork',
    name: source.name,
    ...(source.url ? { url: source.url } : {}),
    ...(source.inLanguage ? { inLanguage: source.inLanguage } : {}),
    ...(source.author ? { author: personNode(source.author) } : {})
  }
}

function keywordList(frontmatter: Record<string, any>): string[] {
  const value = frontmatter.keywords
  if (Array.isArray(value)) return value.map(String).filter(Boolean)
  if (typeof value === 'string') {
    return value
      .split(/[,，、]/)
      .map((keyword) => keyword.trim())
      .filter(Boolean)
  }
  return []
}

function defaultArticleType(path: string): string {
  const localPath = path.startsWith('/en/') ? path.slice(3) : path
  return localPath.startsWith('/tools/') ? 'TechArticle' : 'Article'
}

interface PageContext {
  pageData: SeoPageData
  source: string
  canonical: string
  counterpartCanonical?: string
  path: string
  title: string
  description: string
  isEnglish: boolean
  dates: PageDates
}

function structuredData(ctx: PageContext): JsonLd {
  const { pageData, source, canonical, path, title, description, isEnglish, dates } = ctx
  const frontmatter = pageData.frontmatter
  const seo: SeoFrontmatter = frontmatter.seo ?? {}
  const language = isEnglish ? 'en-US' : 'zh-CN'
  const isHome = isHomePath(path)
  const keywords = keywordList(frontmatter)
  const published = frontmatterDate(frontmatter.date) ?? dates.published
  const modified = dates.modified
  const license = seo.license === false ? undefined : seo.license ?? SITE_LICENSE

  const webPageId = `${canonical}#webpage`
  const articleId = `${canonical}#article`
  const breadcrumb = breadcrumbData(canonical, title, isEnglish, path)
  const links = collectionLinks(isEnglish, path, frontmatter)
  const terms = path.endsWith('/mad/glossary') ? glossaryTerms(source) : []
  const faq = faqEntries(source)

  const graph: JsonLd[] = [...organizationNodes(), websiteNode()]

  const webPage: JsonLd = {
    '@type': links.length ? 'CollectionPage' : 'WebPage',
    '@id': webPageId,
    url: canonical,
    name: title,
    description,
    inLanguage: language,
    isPartOf: { '@id': WEBSITE_ID },
    publisher: { '@id': ORGANIZATION_ID },
    primaryImageOfPage: {
      '@type': 'ImageObject',
      '@id': `${SITE_URL}/#cover`,
      url: SOCIAL_IMAGE,
      contentUrl: SOCIAL_IMAGE,
      width: 1920,
      height: 1080
    }
  }
  if (breadcrumb) webPage.breadcrumb = { '@id': breadcrumb['@id'] }
  if (published) webPage.datePublished = published
  if (modified) webPage.dateModified = modified
  if (keywords.length) webPage.keywords = keywords.join(', ')
  graph.push(webPage)

  if (isHome) {
    webPage.about = { '@id': WEBSITE_ID }
  } else {
    const authors = asArray(seo.author)
    const article: JsonLd = {
      '@type': seo.type ?? defaultArticleType(path),
      '@id': articleId,
      headline: title,
      name: title,
      description,
      url: canonical,
      inLanguage: language,
      mainEntityOfPage: { '@id': webPageId },
      isPartOf: { '@id': WEBSITE_ID },
      author: authors.length ? authors.map(personNode) : { '@id': ORGANIZATION_ID },
      publisher: { '@id': ORGANIZATION_ID },
      image: [SOCIAL_IMAGE],
      encoding: {
        '@type': 'MediaObject',
        encodingFormat: 'text/markdown',
        contentUrl: absoluteUrl(markdownPath(pageData.relativePath))
      }
    }
    if (authors.length) article.contributor = { '@id': ORGANIZATION_ID }
    if (license) article.license = license
    if (published) article.datePublished = published
    if (modified) article.dateModified = modified
    if (seo.dateCreated !== undefined) article.dateCreated = String(seo.dateCreated)
    if (seo.sourceOrganization) {
      article.sourceOrganization = {
        '@type': 'EducationalOrganization',
        name: seo.sourceOrganization
      }
    }
    const basedOn = asArray(seo.isBasedOn).map(sourceNode)
    if (basedOn.length) article.isBasedOn = basedOn.length === 1 ? basedOn[0] : basedOn
    const section = sectionName(isEnglish, path)
    if (section) article.articleSection = section
    if (keywords.length) article.keywords = keywords.join(', ')

    // Chinese is the original language unless the page says otherwise.
    if (ctx.counterpartCanonical) {
      const original = seo.original ?? 'zh'
      const isOriginal = (original === 'en') === isEnglish
      // The counterpart lives on another page, so describe it rather than
      // leave a bare @id that this document cannot resolve.
      article[isOriginal ? 'workTranslation' : 'translationOfWork'] = {
        '@type': 'CreativeWork',
        '@id': `${ctx.counterpartCanonical}#article`,
        url: ctx.counterpartCanonical,
        inLanguage: isEnglish ? 'zh-CN' : 'en-US'
      }
    }

    webPage.mainEntity = { '@id': articleId }
    graph.push(article)
  }

  if (links.length) {
    const list: JsonLd = {
      '@type': 'ItemList',
      '@id': `${canonical}#pages`,
      name: isHome ? (isEnglish ? 'Sections of MAD DOC' : 'MAD DOC 栏目') : title,
      numberOfItems: links.length,
      itemListElement: links.map((link, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: link.name,
        url: link.url,
        ...(link.description ? { description: link.description } : {})
      }))
    }
    webPage.hasPart = { '@id': list['@id'] }
    graph.push(list)
  }

  if (terms.length) {
    const termSetId = `${canonical}#terms`
    graph.push({
      '@type': 'DefinedTermSet',
      '@id': termSetId,
      name: title,
      description,
      inLanguage: language,
      url: canonical,
      hasDefinedTerm: terms.map((term) => ({
        '@type': 'DefinedTerm',
        name: term.name,
        description: term.description,
        inDefinedTermSet: { '@id': termSetId }
      }))
    })
    webPage.about = { '@id': termSetId }
  }

  if (faq.length) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${canonical}#faq`,
      url: canonical,
      name: isEnglish ? `${title}: FAQ` : `${title}：常见问题`,
      inLanguage: language,
      isPartOf: { '@id': webPageId },
      mainEntity: faq.map((entry) => ({
        '@type': 'Question',
        name: entry.question,
        acceptedAnswer: { '@type': 'Answer', text: entry.answer }
      }))
    })
  }

  if (breadcrumb) graph.push(breadcrumb)

  return { '@context': 'https://schema.org', '@graph': graph }
}

// ---------------------------------------------------------------------------
// <head>

interface PageRecord {
  modified?: string
  images?: string[]
}

/** Facts gathered while building, keyed by canonical URL, for the sitemap. */
const pageRecords = new Map<string, PageRecord>()

export function createSeoHead(pageData: SeoPageData, siteConfig: SiteConfig): HeadConfig[] {
  const isEnglish = pageData.relativePath.startsWith('en/')
  const path = pagePath(pageData.relativePath)
  const isHome = isHomePath(path)
  const canonical = absoluteUrl(path)
  const sourceFile = join(siteConfig.srcDir, pageData.relativePath)
  const source = existsSync(sourceFile) ? readFileSync(sourceFile, 'utf8') : ''
  const otherFile = counterpartFile(pageData.relativePath)
  const hasCounterpart = existsSync(join(siteConfig.srcDir, otherFile))
  const counterpartCanonical = hasCounterpart ? absoluteUrl(pagePath(otherFile)) : undefined
  const zhUrl = isEnglish ? counterpartCanonical : canonical
  const enUrl = isEnglish ? canonical : counterpartCanonical

  const title = pageData.title || (isEnglish ? EN_HOME_TITLE : ZH_HOME_TITLE)
  const description = pageData.description || (isEnglish ? EN_DESCRIPTION : ZH_DESCRIPTION)
  const seo: SeoFrontmatter = pageData.frontmatter.seo ?? {}
  const license = seo.license === false ? undefined : seo.license ?? SITE_LICENSE
  const keywords = keywordList(pageData.frontmatter)
  const dates = gitDates(sourceFile)
  const published = frontmatterDate(pageData.frontmatter.date) ?? dates.published
  const locale = isEnglish ? 'en_US' : 'zh_CN'
  const imageAlt = isEnglish ? 'MAD DOC: MAD·AMV Knowledge Base' : 'MAD DOC：MAD·AMV 资料库'

  pageRecords.set(canonical, { ...pageRecords.get(canonical), modified: dates.modified })

  const head: HeadConfig[] = [
    ['link', { rel: 'canonical', href: canonical }],
    [
      'link',
      {
        rel: 'alternate',
        type: 'text/markdown',
        title: isEnglish ? 'Markdown version' : 'Markdown 版本',
        href: absoluteUrl(markdownPath(pageData.relativePath))
      }
    ]
  ]

  if (zhUrl) head.push(['link', { rel: 'alternate', hreflang: 'zh-Hans', href: zhUrl }])
  if (enUrl) head.push(['link', { rel: 'alternate', hreflang: 'en', href: enUrl }])
  head.push(['link', { rel: 'alternate', hreflang: 'x-default', href: zhUrl ?? canonical }])
  if (license) head.push(['link', { rel: 'license', href: license }])

  head.push(
    [
      'meta',
      {
        name: 'robots',
        content: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
      }
    ],
    ['meta', { name: 'author', content: 'MAD Producer Studio' }]
  )
  if (keywords.length) head.push(['meta', { name: 'keywords', content: keywords.join(',') }])

  head.push(
    ['meta', { property: 'og:type', content: isHome ? 'website' : 'article' }],
    ['meta', { property: 'og:site_name', content: SITE_NAME }],
    ['meta', { property: 'og:title', content: title }],
    ['meta', { property: 'og:description', content: description }],
    ['meta', { property: 'og:url', content: canonical }],
    ['meta', { property: 'og:locale', content: locale }]
  )
  if (hasCounterpart) {
    head.push(['meta', { property: 'og:locale:alternate', content: isEnglish ? 'zh_CN' : 'en_US' }])
  }
  head.push(
    ['meta', { property: 'og:image', content: SOCIAL_IMAGE }],
    ['meta', { property: 'og:image:secure_url', content: SOCIAL_IMAGE }],
    ['meta', { property: 'og:image:type', content: 'image/png' }],
    ['meta', { property: 'og:image:width', content: '1920' }],
    ['meta', { property: 'og:image:height', content: '1080' }],
    ['meta', { property: 'og:image:alt', content: imageAlt }],
    ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
    ['meta', { name: 'twitter:site', content: X_HANDLE }],
    ['meta', { name: 'twitter:title', content: title }],
    ['meta', { name: 'twitter:description', content: description }],
    ['meta', { name: 'twitter:image', content: SOCIAL_IMAGE }],
    ['meta', { name: 'twitter:image:alt', content: imageAlt }]
  )

  if (!isHome) {
    if (published) head.push(['meta', { property: 'article:published_time', content: published }])
    if (dates.modified) {
      head.push(['meta', { property: 'article:modified_time', content: dates.modified }])
    }
    const section = sectionName(isEnglish, path)
    if (section) head.push(['meta', { property: 'article:section', content: section }])
    for (const keyword of keywords) {
      head.push(['meta', { property: 'article:tag', content: keyword }])
    }
  }

  head.push([
    'script',
    { type: 'application/ld+json' },
    safeJson(
      structuredData({
        pageData: { ...pageData, title },
        source,
        canonical,
        counterpartCanonical,
        path,
        title,
        description,
        isEnglish,
        dates
      })
    )
  ])

  return head
}

// ---------------------------------------------------------------------------
// Rendered HTML: content images

function contentImages(content: string): string[] {
  const images: string[] = []
  for (const match of content.matchAll(/<img\b[^>]*?\ssrc="([^"]+)"/g)) {
    const src = match[1]
    if (src.startsWith('data:') || src.startsWith('/brand/')) continue
    const url = absoluteUrl(src)
    if (!images.includes(url)) images.push(url)
  }
  return images
}

/**
 * Adds the images a page renders (with their final hashed URLs) to its
 * JSON-LD, and remembers them for the image sitemap.
 */
export function enrichStructuredData(html: string, page: string, content: string): string {
  if (page === '404.md') return html

  const canonical = absoluteUrl(pagePath(page))
  const images = contentImages(content)
  pageRecords.set(canonical, { ...pageRecords.get(canonical), images })
  if (!images.length) return html

  return html.replace(
    /(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/,
    (whole, open: string, json: string, close: string) => {
      let data: JsonLd
      try {
        data = JSON.parse(json)
      } catch {
        return whole
      }
      for (const node of data['@graph'] ?? []) {
        if (node['@id'] === `${canonical}#article`) {
          node.image = [...images.slice(0, 10), SOCIAL_IMAGE]
        }
      }
      return `${open}${safeJson(data)}${close}`
    }
  )
}

// ---------------------------------------------------------------------------
// Sitemap

export function enhanceSitemapItems<T extends SitemapItem>(items: T[]): T[] {
  return items.map((item) => {
    const record = pageRecords.get(absoluteUrl(`/${item.url}`))
    const next: T = { ...item }

    // Same source as the page's dateModified; left out when the git history
    // is shallow rather than reporting a wrong date.
    if (record?.modified) next.lastmod = record.modified
    else delete next.lastmod

    if (record?.images?.length) next.img = record.images.map((url) => ({ url }))

    if (item.links?.length) {
      const links = item.links.map((link) => ({
        ...link,
        lang: link.lang.toLowerCase().startsWith('zh') ? 'zh-Hans' : 'en'
      }))
      const defaultLink = links.find((link) => link.lang === 'zh-Hans')
      if (defaultLink) links.push({ lang: 'x-default', url: defaultLink.url })
      next.links = links
    }

    return next
  })
}
