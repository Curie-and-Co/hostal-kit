// @hostal/client from Curie-and-Co/hostal-kit (source commit 83cb7a0). Keep this line when you copy the file.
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
      // A field an editor emptied shows the site's built-in text again, never a hole in the page.
      if (typeof v === 'string' && v.trim() !== '') merged[k] = resolveMediaUrl(origin, v)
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

/** Words of a formatted field that look the same from start to end. A line break is "\n" in `text`. */
export type HostalRichRun = { bold?: true; href?: string; italic?: true; text: string }

/** One paragraph or list of a formatted field. */
export type HostalRichBlock =
  | { items: HostalRichRun[][]; type: 'bullets' | 'numbers' }
  | { runs: HostalRichRun[]; type: 'paragraph' }

const RICH_LINK = /^(?:\/(?![/\\])|https:\/\/[^\s/]|mailto:[^\s@]+@|tel:\+?\d)\S*$/i
const RICH_TAG = /<(\/?)(p|ul|ol|li|strong|em|a|br)( href="([^"<>]*)")?>|([^<>]+)/y
const RICH_ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" }

/** null when a bare "&" (or an entity Hostal doesn't write) is in the text. */
function decodeRich(text: string): null | string {
  if (/&(?!(?:amp|lt|gt|quot|#39);)/.test(text)) return null
  return text.replace(/&(?:amp|lt|gt|quot|#39);/g, (entity) => RICH_ENTITIES[entity]!)
}

/** The blocks of a formatted value, or null when it isn't in the form Hostal publishes. */
function readRichText(value: string): null | HostalRichBlock[] {
  const blocks: HostalRichBlock[] = []
  let block: null | HostalRichBlock = null
  let runs: null | HostalRichRun[] = null
  const open: string[] = []
  let href: string | undefined
  const add = (text: string) => {
    const run: HostalRichRun = { text }
    if (open.includes('strong')) run.bold = true
    if (open.includes('em')) run.italic = true
    if (href !== undefined) run.href = href
    runs!.push(run)
  }
  RICH_TAG.lastIndex = 0
  while (RICH_TAG.lastIndex < value.length) {
    const match = RICH_TAG.exec(value)
    if (!match) return null
    const [, slash, tag, attribute, address, text] = match
    if (text !== undefined) {
      if (runs) {
        const plain = decodeRich(text)
        if (plain === null) return null
        // As in any HTML, a new line in the source is a space; <br> breaks the line.
        add(plain.replace(/\s*[\r\n]\s*/g, ' '))
      } else if (text.trim()) return null
      continue
    }
    const closing = slash === '/'
    if (attribute !== undefined && (tag !== 'a' || closing)) return null
    if (tag === 'p' || tag === 'ul' || tag === 'ol') {
      if (closing) {
        const expected = tag === 'p' ? 'paragraph' : tag === 'ul' ? 'bullets' : 'numbers'
        if (block?.type !== expected || open.length || (tag !== 'p' && runs)) return null
        blocks.push(block)
        block = null
        runs = null
      } else {
        if (block) return null
        if (tag === 'p') block = { type: 'paragraph', runs: (runs = []) }
        else block = { type: tag === 'ul' ? 'bullets' : 'numbers', items: [] }
      }
    } else if (tag === 'li') {
      if (!block || block.type === 'paragraph' || open.length || closing !== Boolean(runs)) return null
      if (closing) runs = null
      else block.items.push((runs = []))
    } else if (!runs) return null
    else if (tag === 'br') {
      if (closing) return null
      add('\n')
    } else if (closing) {
      if (open.pop() !== tag) return null
      if (tag === 'a') href = undefined
    } else {
      if (open.includes(tag!)) return null
      if (tag === 'a') {
        const link = decodeRich(address ?? '')
        if (link === null || !RICH_LINK.test(link)) return null
        href = link
      }
      open.push(tag!)
    }
  }
  return block ? null : blocks
}

function richRunsHtml(runs: HostalRichRun[]): string {
  let html = ''
  for (let i = 0; i < runs.length; ) {
    const { href } = runs[i]!
    let inner = ''
    for (; i < runs.length && runs[i]!.href === href; i += 1) {
      const run = runs[i]!
      let text = escapeText(run.text).replace(/\n/g, '<br>')
      if (run.italic) text = `<em>${text}</em>`
      if (run.bold) text = `<strong>${text}</strong>`
      inner += text
    }
    html += href === undefined ? inner : `<a href="${escapeAttr(href)}">${inner}</a>`
  }
  return html
}

/**
 * The paragraphs and lists of a `richtext` value, for drawing them with your own components.
 * Never throws: a value that isn't formatted text comes back as plain paragraphs.
 */
export function parseRichText(value: null | string | undefined): HostalRichBlock[] {
  const text = value ?? ''
  return (
    readRichText(text) ??
    text
      .split(/\n\s*\n/)
      .filter((part) => part.trim())
      .map((part) => ({ type: 'paragraph', runs: [{ text: part.trim() }] }))
  )
}

/**
 * A `richtext` value as HTML that is safe to put in the page: only `<p>`, `<ul>`, `<ol>`,
 * `<li>`, `<strong>`, `<em>`, `<br>` and `<a href>`, whatever the value holds. '' when it has no words.
 */
export function richTextHtml(value: null | string | undefined): string {
  const blocks = parseRichText(value)
  const lines = blocks.flatMap((block) => (block.type === 'paragraph' ? [block.runs] : block.items))
  if (!lines.some((runs) => runs.some((run) => run.text.trim()))) return ''
  return blocks
    .map((block) => {
      if (block.type === 'paragraph') return `<p>${richRunsHtml(block.runs)}</p>`
      const tag = block.type === 'bullets' ? 'ul' : 'ol'
      return `<${tag}>${block.items.map((runs) => `<li>${richRunsHtml(runs)}</li>`).join('')}</${tag}>`
    })
    .join('')
}

/** The moment a `date` value names, read as UTC so that its day never shifts, or null. */
function readDate(value: string): null | { at: Date; time: boolean } {
  const match = /^(\d{4}-\d{2}-(\d{2}))(T\d{2}:\d{2})?$/.exec(value)
  if (!match) return null
  const at = new Date(`${match[1]}${match[3] ?? 'T00:00'}:00Z`)
  // 2027-02-30 would roll over into March.
  return Number.isNaN(at.getTime()) || at.getUTCDate() !== Number(match[2]) ? null : { at, time: Boolean(match[3]) }
}

/**
 * A `date` value (`2027-03-14`, or `2027-03-14T18:30` with a time) in words, for example
 * `formatDate(copy['event.date'], { weekday: 'long', month: 'long', day: 'numeric' }, 'en-US')`.
 * Without options: the long date, with the time when it has one. The day and time are the ones the
 * editor picked, in every time zone. A value that isn't a date comes back as it is.
 */
export function formatDate(value: null | string | undefined, options?: Intl.DateTimeFormatOptions, locale?: string): string {
  const text = value?.trim() ?? ''
  const date = readDate(text)
  if (!date) return text
  const wanted: Intl.DateTimeFormatOptions = options ? { ...options } : { dateStyle: 'long', timeStyle: 'short' }
  if (!date.time) for (const part of ['timeStyle', 'hour', 'minute', 'second', 'dayPeriod'] as const) delete wanted[part]
  return new Intl.DateTimeFormat(locale, { ...wanted, timeZone: 'UTC' }).format(date.at)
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

/** One part of a repeating card that editors can change (a manifest list entry's `fields`). */
export type HostalListField = {
  help?: string
  kind?: 'choice' | 'color' | 'date' | 'file' | 'image' | 'number' | 'paragraph' | 'richtext' | 'text' | 'toggle' | 'url'
  label: string
  /** Most digits a number can have after its point. */
  decimals?: number
  /** The largest and smallest number the design works with. */
  max?: number
  /** Longest text the design has room for (text, paragraph and richtext). */
  maxLength?: number
  min?: number
  name: string
  /** What a choice offers. */
  options?: { label: string; value: string }[]
  /** Brand colors offered next to the color picker. */
  swatches?: string[]
  /** What the part says on every card; `{name}` inserts a fact from the item's data. */
  template: string
  /** Lets editors add a time to a date. */
  time?: boolean
}

/** A manifest list entry's `list`: use the same object for the manifest and `resolveList`. */
export type HostalListConfig = {
  /** Editors can add items of their own (default: no). */
  canAdd?: boolean
  /** false: editors change wording only, not the order or which items show. */
  canArrange?: boolean
  /** Facts from the site's own data that editors can place in the text. */
  data: { label: string; name: string }[]
  fields: HostalListField[]
  /** What one card is called in Studio, like "class". */
  itemLabel?: string
  /** The most items editors can bring the list to by adding. */
  maxItems?: number
  /** The field that names a card in Studio (default: the first field). */
  titleField?: string
}

/** One item of the site's own data. `id` must stay the same when the item's details change. */
export type HostalListItem = { data: Record<string, string>; id: string }

export type HostalResolvedListItem = {
  /** true for an item an editor added in Hostal: the site's own data has no record of it. */
  added?: true
  fields: Record<string, string>
  id: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

/**
 * The cards of a `list` entry: the site's own items with the order and wording editors
 * chose, plus the items they added when the config has `canAdd`. `value` is the entry's
 * published (or draft) text. Hidden items are left out, items Hostal has never seen come
 * last in the site's order, and with no value (or an unreadable one) every card shows the
 * config's templates. Never throws.
 */
export function resolveList(
  siteOrigin: string,
  config: HostalListConfig,
  value: null | string | undefined,
  items: HostalListItem[],
): HostalResolvedListItem[] {
  let edits: Record<string, unknown> = {}
  try {
    const raw: unknown = value ? JSON.parse(value) : null
    if (isRecord(raw)) edits = raw
  } catch {
    // Unreadable edits count as none.
  }
  const ids = (list: unknown) => (Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string') : [])
  const template = isRecord(edits.template) ? edits.template : {}
  const single = isRecord(edits.items) ? edits.items : {}
  const arranged = config.canArrange !== false
  const hidden = new Set(arranged ? ids(edits.hidden) : [])
  const byId = new Map(items.map((item) => [item.id, item]))
  const added = new Map<string, Record<string, unknown>>()
  for (const item of config.canAdd && Array.isArray(edits.added) ? edits.added : []) {
    if (isRecord(item) && typeof item.id === 'string' && isRecord(item.fields) && !byId.has(item.id)) added.set(item.id, item.fields)
  }
  const order = [...new Set([...(arranged ? ids(edits.order) : []), ...byId.keys(), ...added.keys()])]

  return order.flatMap((id) => {
    const item = byId.get(id)
    const addedFields = item ? undefined : added.get(id)
    if ((!item && !addedFields) || hidden.has(id)) return []
    const own = addedFields ?? (Object.prototype.hasOwnProperty.call(single, id) ? single[id] : null)
    const fields: Record<string, string> = {}
    for (const field of config.fields) {
      const fill = (text: string) =>
        text
          .replace(/\{([a-z][a-z0-9_]*)\}/gi, (_all, name: string) => {
            const fact = item && Object.prototype.hasOwnProperty.call(item.data, name) ? String(item.data[name] ?? '') : ''
            return field.kind === 'richtext' ? escapeText(fact) : fact
          })
          .trim()
      const link = field.kind === 'url' || field.kind === 'image' || field.kind === 'file'
      const shared = template[field.name]
      const candidates = [isRecord(own) ? own[field.name] : undefined, shared, field.template]
      let text = ''
      for (const candidate of candidates) {
        if (typeof candidate !== 'string') continue
        // Only the shared design can hide a part; an empty wording on one card means "same as the rest".
        if (candidate.trim() === '' && candidate !== shared) continue
        // An added item says exactly what was typed, and has no site data for shared wording to use.
        const written = addedFields && candidate === addedFields[field.name]
        if (addedFields && !written && /\{[a-z][a-z0-9_]*\}/i.test(candidate)) break
        const filled = written ? candidate.trim() : fill(candidate)
        // What an editor wrote must suit the field; the site's own data is trusted.
        if ((written || candidate !== field.template) && filled && !suitsField(field, filled)) continue
        text = link ? resolveMediaUrl(siteOrigin, filled) : field.kind === 'richtext' ? richTextHtml(filled) : filled
        break
      }
      fields[field.name] = text
    }
    // One an editor added but hasn't filled in yet.
    if (addedFields && !Object.values(addedFields).some((text) => typeof text === 'string' && text.trim())) return []
    return [{ id, fields, ...(addedFields ? { added: true as const } : {}) }]
  })
}

function suitsField(field: HostalListField, text: string): boolean {
  if (field.kind === 'url' || field.kind === 'image' || field.kind === 'file') return /^(?:\/(?![/\\])|https:\/\/[^\s/])\S*$/.test(text)
  if (field.kind === 'richtext') return readRichText(text) !== null
  if (field.kind === 'color') return /^#[0-9a-f]{6}$/i.test(text)
  if (field.kind === 'date') return readDate(text) !== null
  if (field.kind === 'number') return /^-?\d+(?:\.\d+)?$/.test(text)
  if (field.kind === 'toggle') return text === 'true' || text === 'false'
  if (field.kind === 'choice') return !field.options || field.options.some((option) => option.value === text)
  return true
}

/** The `data-copy-key` for one card, so clicking it in Studio's preview opens that card. */
export function listItemKey(key: string, itemId: string): string {
  return `${key}#${itemId}`
}

/**
 * In Studio's preview, tells the editor which items a list has, so it can show and reorder
 * them. Call it whenever the items change. Does nothing outside the preview.
 */
export function sendPreviewList(
  slug: string,
  key: string,
  items: HostalListItem[],
  opts: { cmsOrigins?: string[] } = {},
): void {
  if (typeof window === 'undefined' || !isHostalPreview()) return
  const host = window.opener || window.parent
  if (!host || host === window) return
  const origins = opts.cmsOrigins?.length ? opts.cmsOrigins : ['https://app.hostalservice.net']
  for (const origin of origins) {
    host.postMessage({ type: 'hostal-preview-list', slug, key, items }, normalizeOrigin(origin))
  }
}

export function isHostalPreview(search?: string): boolean {
  const q = search ?? (typeof window !== 'undefined' ? window.location.search : '')
  return new URLSearchParams(q).get('hostalPreview') === '1'
}

/** What elements said before any copy was applied, for a field an editor leaves blank. */
const builtInText = new WeakMap<Element, string>()

/**
 * Applies a copy key-value map to DOM elements annotated with:
 *   - `data-copy-key`: sets `textContent` (a blank value shows the built-in text again)
 *     With `data-copy-rich` on the same element, a `richtext` value: paragraphs, lists, bold, italic and links
 *     With `data-copy-date` on the same element, a `date` value in words: "full", "long" (also when empty), "medium" or "short"
 *   - `data-copy-href`: sets `href` (only safe `/` or `https://` URLs; resolves `/_media/*`, for a `file`)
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
      const rich = el.hasAttribute('data-copy-rich')
      if (!builtInText.has(el)) builtInText.set(el, (rich ? el.innerHTML : el.textContent) ?? '')
      const text = String(copyMap[key] ?? '')
      if (rich) {
        // richTextHtml only ever gives the few tags above, with everything else escaped.
        el.innerHTML = richTextHtml(text) || builtInText.get(el)!
        continue
      }
      const style = el.getAttribute('data-copy-date')
      if (style !== null && readDate(text.trim())) {
        const dateStyle = style === 'full' || style === 'medium' || style === 'short' ? style : 'long'
        el.textContent = formatDate(text, { dateStyle, timeStyle: 'short' }, document.documentElement.lang || undefined)
        if (el.tagName === 'TIME') el.setAttribute('datetime', text.trim())
        continue
      }
      el.textContent = text.trim() ? text : builtInText.get(el)!
    }
  }
  for (const el of root.querySelectorAll('[data-copy-href]')) {
    const key = el.getAttribute('data-copy-href')
    if (key && Object.prototype.hasOwnProperty.call(copyMap, key)) {
      const href = resolveMediaUrl(siteOrigin, String(copyMap[key] ?? ''))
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
  /** The site's built-in copy, as given to `fetchCopy`: shown in the preview for a field left blank. */
  defaults?: Record<string, string>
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
    // A list's own key lights up all of its cards (`key#item`).
    if (key !== null && (elKey === key || elKey?.startsWith(`${key}#`))) {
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
          const value = mediaUrl || row.value || ''
          map[row.key] = resolveMediaUrl(opts.siteOrigin, value.trim() ? value : (opts.defaults?.[row.key] ?? ''))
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
