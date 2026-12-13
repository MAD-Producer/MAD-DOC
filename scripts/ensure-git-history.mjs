// Page dates (datePublished, dateModified, sitemap lastmod) come from git.
// Build hosts often clone with --depth=1, which makes every page look as if
// it changed in the latest commit. Fetch the full history when possible;
// if that fails, the build carries on and .vitepress/seo.ts leaves the
// dates out instead of publishing wrong ones.
import { execFileSync } from 'node:child_process'

function git(args, options = {}) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    ...options
  }).trim()
}

try {
  if (git(['rev-parse', '--is-shallow-repository']) === 'true') {
    console.log('[seo] Shallow clone detected; fetching full git history for page dates…')
    git(['fetch', '--unshallow', '--quiet'], { timeout: 120_000 })
    console.log('[seo] Full git history fetched.')
  }
} catch (error) {
  console.warn(
    `[seo] Could not fetch full git history (${error.message.split('\n')[0]}); page dates will be omitted.`
  )
}
