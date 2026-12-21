// @hostal/client from Curie-and-Co/hostal-kit (source commit 0b30d76). Keep this line when you copy the file.
/**
 * @hostal/client — Zero-dependency SDK for Use Case 1 external client sites (e.g. metfix.org).
 *
 * Works in:
 *   - Build-time / SSR (Astro, Next.js, Cloudflare Workers, Node): `fetchCopy`, `fetchPage`, `resolveMediaUrl`
 *   - Browser Live Preview: `connectLivePreview`, `applyCopyToDom`, `isHostalPreview`
 */

/**
 * SEO an editor or agent set on a copy set. Empty values mean "keep your site's own tag";
 * pass it to `seoHeadTags` together with your defaults.
 */
export type HostalCopySeo = {
  description: string
  image: string
  noIndex: boolean
  title: string
}

export type HostalCopyPayload = {
  copy: Record<string, string>
  kind: 'copy'
  path: string
  /** Missing on copy published before SEO settings existed. */
  seo?: HostalCopySeo
  slug: string
  title: string
}

/** A Hostal page's resolved SEO: the owner's settings with smart defaults filled in. */
export type HostalPageSeo = {
  canonical: string
  description: string
  image: string
  robots: string
  siteName: string
  title: string
  type: string
}

export type HostalSectionCard = {
  ctaHref?: string
  ctaLabel?: string
  description?: string
  details?: string
  id?: string
  imageSrc?: string
  meta?: string
  subtitle?: string
  title?: string
  tone?: string
}

export type HostalSection = {
  body?: string
  bullets?: string[]
  calloutBody?: string
  calloutTitle?: string
  cards?: HostalSectionCard[]
  columns?: string
  heading?: string
  id?: string
  imageAlt?: string
  imageSrc?: string
  kind?: string
  blockType?: string
  headline?: string
  subheadline?: string
  subheading?: string
  primaryHref?: string
  primaryLabel?: string
  secondaryHref?: string
  secondaryLabel?: string
  tone?: string
}

export type HostalPagePayload = {
  description?: string
  seo?: HostalPageSeo
  kind?: 'page' | 'post'
  path?: string
  sections?: HostalSection[]
  slug?: string
  title: string
}

export type FetchOptions = {
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

function normalizeOrigin(origin: string): string {
  return origin.replace(/\/+$/, '')
}

/**
 * Resolves a Hostal edge media path (`/_media/<filename>`) against `siteOrigin`.
 * Leaves full `https://` URLs and non-media paths untouched.
 */
export function resolveMediaUrl(siteOrigin: string, value: string): string {
  const trimmed = value.trim()
  if (trimmed.startsWith('/_media/')) {
    return `${normalizeOrigin(siteOrigin)}${trimmed}`
  }
  return trimmed
}

/**
 * Fetch published copy for a page slug (`/_data/copy/<slug>.json`) and merge over
 * `defaults`. Never throws: if Hostal is unreachable or not yet published, returns
 * `defaults` with `source: 'fallback'`.
 */
export async function fetchCopy<T extends Record<string, string>>(
  siteOrigin: string,
  slug: string,
  defaults: T,
  opts: FetchOptions = {},
): Promise<{ copy: T; seo: HostalCopySeo | null; source: 'fallback' | 'published' }> {
  const origin = normalizeOrigin(siteOrigin)
  const url = `${origin}/_data/copy/${encodeURIComponent(slug)}.json`
  try {
    const res = await (opts.fetchImpl ?? fetch)(url, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 5_000),
    })
    if (!res.ok) return { copy: { ...defaults }, seo: null, source: 'fallback' }
    const payload = (await res.json()) as Partial<HostalCopyPayload>
    if (!payload?.copy || typeof payload.copy !== 'object') {
      return { copy: { ...defaults }, seo: null, source: 'fallback' }
    }
    const merged: Record<string, string> = { ...defaults }
    for (const [k, v] of Object.entries(payload.copy)) {
      if (typeof v === 'string') merged[k] = resolveMediaUrl(origin, v)
    }
    const seo = payload.seo && typeof payload.seo === 'object' ? payload.seo : null
    return {
      copy: merged as T,
      seo: seo ? { ...seo, image: seo.image ? resolveMediaUrl(origin, seo.image) : '' } : null,
      source: 'published',
    }
  } catch {
    return { copy: { ...defaults }, seo: null, source: 'fallback' }
  }
}

/**
 * Fetch a published landing page (`/_data/<slug>.json`, or `/_data/index.json` for `home`).
 * Falls back to `fallback` (or `null`) if Hostal is unreachable or the page is not published.
 */
export async function fetchPage(
  siteOrigin: string,
  slug: string,
  fallback: HostalPagePayload | null = null,
  opts: FetchOptions = {},
): Promise<{ page: HostalPagePayload | null; source: 'fallback' | 'published' }> {
  const origin = normalizeOrigin(siteOrigin)
  const dataPath = slug === 'home' || slug === '/' ? '/_data/index.json' : `/_data/${encodeURIComponent(slug)}.json`
  try {
    const res = await (opts.fetchImpl ?? fetch)(`${origin}${dataPath}`, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 5_000),
    })
    if (!res.ok) return { page: fallback, source: 'fallback' }
    const payload = (await res.json()) as HostalPagePayload
    if (!payload || typeof payload.title !== 'string') {
      return { page: fallback, source: 'fallback' }
    }
    if (Array.isArray(payload.sections)) {
      payload.sections = payload.sections.map((s) => ({
        ...s,
        ...(s.imageSrc ? { imageSrc: resolveMediaUrl(origin, s.imageSrc) } : {}),
      }))
    }
    if (payload.seo?.image) payload.seo.image = resolveMediaUrl(origin, payload.seo.image)
    return { page: payload, source: 'published' }
  } catch {
    return { page: fallback, source: 'fallback' }
  }
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function escapeText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

export type SeoTagInput = {
  canonical?: string
  description?: string
  image?: string
  noIndex?: boolean
  robots?: string
  siteName?: string
  title?: string
  type?: string
}

/**
 * Build <head> tags (title, description, canonical, robots, Open Graph, Twitter card) for
 * server rendering. Pass a page's `seo`, or merge a copy set's `seo` over your own
 * defaults: `seoHeadTags({ ...mine, ...pickSet(copy.seo) })`. Empty values are left out.
 */
export function seoHeadTags(seo: SeoTagInput): string {
  const tags: string[] = []
  const meta = (attr: 'name' | 'property', key: string, value?: string) => {
    if (value) tags.push(`<meta ${attr}="${key}" content="${escapeAttr(value)}">`)
  }
  if (seo.title) tags.push(`<title>${escapeText(seo.title)}</title>`)
  meta('name', 'description', seo.description)
  if (seo.canonical) tags.push(`<link rel="canonical" href="${escapeAttr(seo.canonical)}">`)
  meta('name', 'robots', seo.robots || (seo.noIndex ? 'noindex' : ''))
  meta('property', 'og:title', seo.title)
  meta('property', 'og:description', seo.description)
  meta('property', 'og:type', seo.type || 'website')
  meta('property', 'og:url', seo.canonical)
  meta('property', 'og:image', seo.image)
  meta('property', 'og:site_name', seo.siteName)
  meta('name', 'twitter:card', seo.image ? 'summary_large_image' : 'summary')
  return tags.join('\n')
}

/** Only the values a copy set actually sets, to spread over your own defaults. */
export function copySeoOverrides(seo: HostalCopySeo | null | undefined): SeoTagInput {
  if (!seo) return {}
  const out: SeoTagInput = {}
  if (seo.title) out.title = seo.title
  if (seo.description) out.description = seo.description
  if (seo.image) out.image = seo.image
  if (seo.noIndex) out.noIndex = true
  return out
}

export function isHostalPreview(search?: string): boolean {
  const q = search ?? (typeof window !== 'undefined' ? window.location.search : '')
  return new URLSearchParams(q).get('hostalPreview') === '1'
}

/**
 * Applies a copy key-value map to DOM elements annotated with:
 *   - `data-copy-key`: sets `textContent`
 *   - `data-copy-href`: sets `href` (only safe `/` or `https://` URLs)
 *   - `data-copy-src`: sets `src` (resolves `/_media/*` against `siteOrigin`)
 */
export function applyCopyToDom(
  copyMap: Record<string, string>,
  siteOrigin: string,
  root: ParentNode = document,
): void {
  for (const el of root.querySelectorAll('[data-copy-key]')) {
    const key = el.getAttribute('data-copy-key')
    if (key && Object.prototype.hasOwnProperty.call(copyMap, key)) {
      el.textContent = String(copyMap[key] ?? '')
    }
  }
  for (const el of root.querySelectorAll('[data-copy-href]')) {
    const key = el.getAttribute('data-copy-href')
    if (key && Object.prototype.hasOwnProperty.call(copyMap, key)) {
      const href = String(copyMap[key] ?? '').trim()
      if (href && (/^\/(?!\/)/.test(href) || /^https:\/\//.test(href))) {
        el.setAttribute('href', href)
      }
    }
  }
  for (const el of root.querySelectorAll('[data-copy-src]')) {
    const key = el.getAttribute('data-copy-src')
    if (key && Object.prototype.hasOwnProperty.call(copyMap, key)) {
      const raw = String(copyMap[key] ?? '').trim()
      const src = resolveMediaUrl(siteOrigin, raw)
      if (src && (/^\/(?!\/)/.test(src) || /^https?:\/\//.test(src))) {
        el.setAttribute('src', src)
      }
    }
  }
}

export type HostalPreviewSelectMessage = {
  type: 'hostal-preview-select'
  kind: 'copy' | 'page'
  slug: string
  key?: string
  field?: string
  sectionIndex?: number
}

/**
 * Notify the parent Hostal Studio window that an outlined element in the preview
 * was clicked so Studio can jump to and focus the corresponding field/section.
 */
export function notifyPreviewSelect(payload: Omit<HostalPreviewSelectMessage, 'type'>): void {
  if (typeof window === 'undefined') return
  const hostWindow = window.opener || window.parent
  if (hostWindow && hostWindow !== window) {
    hostWindow.postMessage({ type: 'hostal-preview-select', ...payload }, '*')
  }
}

export type LivePreviewOptions = {
  /** Allowed CMS origins (default: ['https://app.hostalservice.net']). */
  cmsOrigins?: string[]
  /** Called whenever a CopySet draft updates in Payload Live Preview. */
  onCopy?: (copyMap: Record<string, string>) => void
  /** Called whenever a Page (landing page) draft updates in Payload Live Preview. */
  onPage?: (page: HostalPagePayload) => void
  /** Called when Studio asks to highlight or clear a key in the preview. */
  onHighlight?: (key: string | null, opts: { scroll: boolean }) => void
  /**
   * When set, automatically wires click-to-edit on `[data-copy-key]` and
   * `[data-copy-src]` elements in `?hostalPreview=1` mode for this copy-set slug.
   */
  copySlug?: string
  /** Hostal site origin for resolving `/_media/*` URLs. */
  siteOrigin: string
}

const PREVIEW_STYLE_ID = 'hostal-preview-styles'

function ensureDomPreviewStyles(): void {
  if (typeof document === 'undefined' || document.getElementById(PREVIEW_STYLE_ID)) return
  const style = document.createElement('style')
  style.id = PREVIEW_STYLE_ID
  style.textContent = [
    '[data-copy-key], [data-copy-src] {',
    '  border-radius: 4px;',
    '  cursor: pointer;',
    '  transition: background-color 150ms ease;',
    '}',
    '[data-copy-key]:hover, [data-copy-src]:hover {',
    '  background-color: rgba(254, 240, 138, 0.45);',
    '}',
    '[data-copy-key][data-hostal-active="true"], [data-copy-src][data-hostal-active="true"] {',
    '  background-color: rgba(254, 240, 138, 0.62);',
    '}',
  ].join('\n')
  document.head?.appendChild(style)
}

function findEffectiveBg(el: Element | null): string {
  let cur: Element | null = el
  while (cur) {
    const bg = window.getComputedStyle(cur).backgroundColor
    if (bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') {
      const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/)
      if (!m || m[4] === undefined || parseFloat(m[4]) > 0.15) return bg
    }
    cur = cur.parentElement
  }
  return 'rgb(255, 255, 255)'
}

function measureMaxCopyFontSize(): number {
  let max = 16
  for (const node of document.querySelectorAll('[data-copy-key]')) {
    const baseAttr = node.getAttribute('data-hostal-base-font-size')
    const size = baseAttr ? parseFloat(baseAttr) : parseFloat(window.getComputedStyle(node).fontSize)
    if (Number.isFinite(size) && size > max) max = size
  }
  return max
}

function inspectCopyElement(el: Element) {
  const cs = window.getComputedStyle(el)
  const baseAttr = el.getAttribute('data-hostal-base-font-size')
  const currentFontSize = parseFloat(cs.fontSize) || 16
  const baseFontSize = baseAttr ? parseFloat(baseAttr) || currentFontSize : currentFontSize
  const rect = el.getBoundingClientRect()
  return {
    style: {
      fontFamily: cs.fontFamily,
      fontSize: currentFontSize,
      baseFontSize,
      maxFontSize: measureMaxCopyFontSize(),
      fontWeight: cs.fontWeight,
      fontStyle: cs.fontStyle,
      color: cs.color,
      backgroundColor: findEffectiveBg(el.parentElement || el),
      letterSpacing: cs.letterSpacing,
      lineHeight: cs.lineHeight,
      textDecoration: cs.textDecorationLine || cs.textDecoration,
      textTransform: cs.textTransform,
    },
    rect: {
      top: rect.top,
      bottom: rect.bottom,
      centerY: rect.top + rect.height / 2,
    },
  }
}

function setDomActiveKey(key: string | null, scroll: boolean): Element | null {
  if (typeof document === 'undefined') return null
  let firstMatch: Element | null = null
  for (const el of document.querySelectorAll('[data-copy-key], [data-copy-src]')) {
    const elKey = el.getAttribute('data-copy-key') || el.getAttribute('data-copy-src')
    if (key !== null && elKey === key) {
      el.setAttribute('data-hostal-active', 'true')
      if (!firstMatch) firstMatch = el
    } else {
      el.removeAttribute('data-hostal-active')
    }
  }
  if (scroll && firstMatch && typeof (firstMatch as HTMLElement).scrollIntoView === 'function') {
    ;(firstMatch as HTMLElement).scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
  return firstMatch
}

/**
 * Connects a page opened with `?hostalPreview=1` to Payload's Live Preview postMessage
 * stream, supporting both Site copy (`copy-sets`) and Landing pages (`pages`).
 * Returns a cleanup function that removes the message and click listeners.
 */
export function connectLivePreview(opts: LivePreviewOptions): () => void {
  if (typeof window === 'undefined' || !isHostalPreview()) return () => undefined

  const allowed = new Set(
    (opts.cmsOrigins?.length ? opts.cmsOrigins : ['https://app.hostalservice.net'])
      .filter(Boolean)
      .map(normalizeOrigin),
  )

  const onMessage = (event: MessageEvent) => {
    if (!allowed.has(event.origin)) return
    const msg = event.data as {
      data?: Record<string, unknown>
      key?: unknown
      scroll?: unknown
      type?: string
    } | null
    if (!msg || typeof msg !== 'object') return

    if (msg.type === 'hostal-preview-highlight') {
      const nextKey = typeof msg.key === 'string' ? msg.key : null
      const scroll = Boolean(msg.scroll)
      if (opts.copySlug) {
        setDomActiveKey(nextKey, scroll)
      }
      opts.onHighlight?.(nextKey, { scroll })
      return
    }

    if (msg.type !== 'payload-live-preview' || !msg.data) return

    if (Array.isArray(msg.data.entries) && opts.onCopy) {
      const map: Record<string, string> = {}
      for (const row of msg.data.entries as { key?: string; media?: { filename?: string; url?: string }; value?: string }[]) {
        if (row && typeof row.key === 'string') {
          const mediaUrl = row.media?.filename
            ? `/_media/${encodeURIComponent(row.media.filename)}`
            : row.media?.url
          map[row.key] = resolveMediaUrl(opts.siteOrigin, mediaUrl || row.value || '')
        }
      }
      opts.onCopy(map)
      return
    }

    if (typeof msg.data.title === 'string' && opts.onPage) {
      opts.onPage(msg.data as unknown as HostalPagePayload)
    }
  }

  let onDocClick: ((e: MouseEvent) => void) | null = null
  let onDocMouseOver: ((e: MouseEvent) => void) | null = null
  let onDocMouseOut: ((e: MouseEvent) => void) | null = null
  let lastHoveredKey: string | null = null

  if (opts.copySlug && typeof document !== 'undefined') {
    ensureDomPreviewStyles()
    const slug = opts.copySlug
    const postHover = (key: string | null, el?: Element | null) => {
      if (key === lastHoveredKey) return
      lastHoveredKey = key
      const host = window.opener || window.parent
      if (host && host !== window) {
        const text = el ? (el as HTMLElement).innerText?.trim() || '' : undefined
        const metrics = el ? inspectCopyElement(el) : undefined
        host.postMessage({ type: 'hostal-preview-hover', kind: 'copy', slug, key, text, ...(metrics ?? {}) }, '*')
      }
    }
    onDocClick = (e: MouseEvent) => {
      const target = (e.target as Element | null)?.closest('[data-copy-key], [data-copy-src]')
      if (!target) return
      const key = target.getAttribute('data-copy-key') || target.getAttribute('data-copy-src')
      if (!key) return
      e.preventDefault()
      e.stopPropagation()
      setDomActiveKey(key, false)
      const host = window.opener || window.parent
      if (host && host !== window) {
        const text = (target as HTMLElement).innerText?.trim() || ''
        host.postMessage({ type: 'hostal-preview-select', kind: 'copy', slug, key, text, ...inspectCopyElement(target) }, '*')
      }
    }
    onDocMouseOver = (e: MouseEvent) => {
      const target = (e.target as Element | null)?.closest('[data-copy-key], [data-copy-src]')
      const key = target ? target.getAttribute('data-copy-key') || target.getAttribute('data-copy-src') : null
      postHover(key || null, target)
    }
    onDocMouseOut = (e: MouseEvent) => {
      const next = (e.relatedTarget as Element | null)?.closest?.('[data-copy-key], [data-copy-src]')
      if (!next) postHover(null)
    }
    document.addEventListener('click', onDocClick, true)
    document.addEventListener('mouseover', onDocMouseOver, true)
    document.addEventListener('mouseout', onDocMouseOut, true)
  }

  window.addEventListener('message', onMessage)
  const hostWindow = window.opener || window.parent
  if (hostWindow && hostWindow !== window) {
    hostWindow.postMessage({ type: 'payload-live-preview', ready: true }, '*')
  }
  return () => {
    window.removeEventListener('message', onMessage)
    if (onDocClick && typeof document !== 'undefined') {
      document.removeEventListener('click', onDocClick, true)
    }
    if (onDocMouseOver && typeof document !== 'undefined') {
      document.removeEventListener('mouseover', onDocMouseOver, true)
    }
    if (onDocMouseOut && typeof document !== 'undefined') {
      document.removeEventListener('mouseout', onDocMouseOut, true)
    }
  }
}
