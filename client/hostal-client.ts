// @hostal/client from Curie-and-Co/hostal-kit (source commit 7f78a15). Keep this line when you copy the file.
/**
 * @hostal/client — Zero-dependency SDK for Use Case 1 external client sites (e.g. metfix.org).
 *
 * Works in:
 *   - Build-time / SSR (Astro, Next.js, Cloudflare Workers, Node): `fetchCopy`, `fetchPage`, `fetchPosts`, `fetchPost`, `fetchCollection`, `resolveMediaUrl`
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
 * An `image` value's address and what the photo shows, as the editor described it. The words sit
 * after `#alt=` in the value, which browsers ignore, so the whole value also works as a `src`.
 */
export function imageParts(value: null | string | undefined): { alt: string; src: string } {
  const { alt, src } = readImage(value ?? '')
  return { alt, src }
}

function readImage(value: string): { alt: string; chosen: string; src: string } {
  const at = value.search(/#(?:alt|chosen)=/)
  if (at < 0) return { alt: '', chosen: '', src: value.trim() }
  const words = new URLSearchParams(value.slice(at + 1).replaceAll('+', '%2B'))
  return { alt: words.get('alt') ?? '', chosen: words.get('chosen') ?? '', src: value.slice(0, at).trim() }
}

/** The rows of a `rows` part of a list item, such as the bullet points on a card. Never throws. */
export function listRows(value: null | string | undefined): Record<string, string>[] {
  try {
    const raw: unknown = value ? JSON.parse(value) : []
    return (Array.isArray(raw) ? raw : [])
      .filter(isRecord)
      .map((row) => Object.fromEntries(Object.entries(row).filter((part): part is [string, string] => typeof part[1] === 'string')))
  } catch {
    return []
  }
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

/** Words of a post that look the same from start to end. `href` is '' without a link; a line break is "\n". */
export type HostalPostRun = { bold: boolean; href: string; italic: boolean; text: string }

/** One piece of a post's text, in reading order. Only the parts its `kind` needs are filled in. */
export type HostalPostBlock = {
  alt: string
  /** A list's lines. `depth` 1 is the outer list, 2 a list inside it. */
  items: { depth: number; runs: HostalPostRun[] }[]
  kind: 'heading' | 'image' | 'list' | 'paragraph' | 'quote'
  /** A heading's level, 1 to 6. Editors choose 2, 3 or 4. */
  level: number
  /** A numbered list. */
  ordered: boolean
  runs: HostalPostRun[]
  src: string
}

/** A post as a list of posts shows it. */
export type HostalPostSummary = {
  /** When it was published: ISO time in UTC, such as "2027-03-14T18:30:00.000Z". */
  date: string
  excerpt: string
  /**
   * The fields your manifest gives posts (`posts.fields`), by name: a list of texts for `tags`, text for
   * every other kind. A field a post was published without is missing, so read it with `postText` or `postTags`.
   * A list of posts leaves out `richtext` fields.
   */
  fields: Record<string, string | string[]>
  /** The cover photo's full address, or ''. */
  image: string
  imageAlt: string
  slug: string
  title: string
}

export type HostalPost = HostalPostSummary & {
  blocks: HostalPostBlock[]
  /** `canonical` is '' unless an editor set it: fill in your own address for the post. */
  seo?: HostalPageSeo
}

/** `missing`: Hostal answered, and there is nothing published. `unreachable`: it could not be asked. */
export type HostalPostSource = 'missing' | 'published' | 'unreachable'

const str = (value: unknown): string => (typeof value === 'string' ? value : '')

function readSummary(origin: string, raw: Partial<HostalPostSummary>): HostalPostSummary {
  return {
    slug: str(raw.slug),
    title: str(raw.title),
    date: str(raw.date),
    excerpt: str(raw.excerpt),
    fields: isRecord(raw.fields) ? raw.fields : {},
    image: resolveMediaUrl(origin, str(raw.image)),
    imageAlt: str(raw.imageAlt),
  }
}

function readPost(origin: string, raw: Partial<HostalPost>): HostalPost {
  return {
    ...readSummary(origin, raw),
    blocks: (Array.isArray(raw.blocks) ? raw.blocks : []).map((block) => ({ ...block, src: resolveMediaUrl(origin, str(block.src)) })),
    ...(raw.seo ? { seo: { ...raw.seo, image: resolveMediaUrl(origin, str(raw.seo.image)) } } : {}),
  }
}

async function fetchData<T>(url: string, opts: FetchOptions): Promise<{ data: null | T; source: HostalPostSource }> {
  try {
    const res = await (opts.fetchImpl ?? fetch)(url, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 5_000),
    })
    if (res.status === 404) return { data: null, source: 'missing' }
    if (!res.ok) return { data: null, source: 'unreachable' }
    return { data: (await res.json()) as T, source: 'published' }
  } catch {
    return { data: null, source: 'unreachable' }
  }
}

/**
 * The site's published posts, newest first (at most 200), without their text. Never throws.
 * A static build should stop when `source` is 'unreachable', or it would go live with no posts.
 */
export async function fetchPosts(
  siteOrigin: string,
  opts: FetchOptions = {},
): Promise<{ posts: HostalPostSummary[]; source: HostalPostSource }> {
  const origin = normalizeOrigin(siteOrigin)
  const { data, source } = await fetchData<{ posts?: unknown }>(`${origin}/_data/lists/posts.json`, opts)
  if (!data) return { posts: [], source }
  if (!Array.isArray(data.posts)) return { posts: [], source: 'unreachable' }
  return { posts: (data.posts as Partial<HostalPostSummary>[]).map((post) => readSummary(origin, post)), source }
}

/** One published post with its text. Never throws. Answer 404 for 'missing' and 503 for 'unreachable'. */
export async function fetchPost(
  siteOrigin: string,
  slug: string,
  opts: FetchOptions = {},
): Promise<{ post: HostalPost | null; source: HostalPostSource }> {
  // Anything else can't be a post, and must not reach another file on Hostal.
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return { post: null, source: 'missing' }
  const origin = normalizeOrigin(siteOrigin)
  const { data, source } = await fetchData<Partial<HostalPost>>(`${origin}/_data/posts/${slug}.json`, opts)
  if (!data) return { post: null, source }
  if (typeof data.title !== 'string') return { post: null, source: 'unreachable' }
  return { post: readPost(origin, { ...data, slug }), source }
}

/** One item of a shared collection: a person, a question, an event. */
export type HostalCollectionItem = {
  /**
   * The values by field name: a list of texts for `tags`, text for every other kind. Read them with
   * `postText` and `postTags`, then `imageParts`, `richTextHtml`, `listRows` or `formatDate` by kind.
   */
  fields: Record<string, string | string[]>
  /** Never changes, whatever editors do to the item. */
  id: string
  /**
   * What an editor or agent set for the item's own page, where the collection has an `itemPath` and
   * the site has SEO settings on. Missing when nothing is set. Spread `copySeoOverrides(item.seo)` over your own tags.
   */
  seo?: HostalCopySeo
  /** For an item's own address, such as /events/<slug>. */
  slug: string
}

export type HostalCollection = { items: HostalCollectionItem[]; name: string }

function readSeo(origin: string, raw: Record<string, unknown>): HostalCopySeo {
  const image = str(raw.image)
  return { title: str(raw.title), description: str(raw.description), image: image && resolveMediaUrl(origin, image), noIndex: raw.noIndex === true }
}

function readItems(origin: string, raw: unknown): HostalCollectionItem[] {
  return (Array.isArray(raw) ? raw : []).filter(isRecord).map((item) => ({
    id: str(item.id),
    slug: str(item.slug),
    ...(isRecord(item.seo) ? { seo: readSeo(origin, item.seo) } : {}),
    fields: Object.fromEntries(
      Object.entries(isRecord(item.fields) ? item.fields : {}).flatMap(([name, value]): [string, string | string[]][] =>
        typeof value === 'string'
          ? [[name, value.startsWith('/_media/') ? resolveMediaUrl(origin, value) : value]]
          : Array.isArray(value)
            ? [[name, value.filter((tag): tag is string => typeof tag === 'string')]]
            : [],
      ),
    ),
  }))
}

/**
 * The published items of a shared collection (`collections` in your manifest), in the order the
 * site should show them. Any page can use it. Never throws. `published` with no items means editors
 * took them all down; show your built-in list only for `missing` and `unreachable`.
 */
export async function fetchCollection(
  siteOrigin: string,
  name: string,
  opts: FetchOptions = {},
): Promise<{ items: HostalCollectionItem[]; source: HostalPostSource }> {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) return { items: [], source: 'missing' }
  const origin = normalizeOrigin(siteOrigin)
  const { data, source } = await fetchData<{ items?: unknown }>(`${origin}/_data/lists/${name}.json`, opts)
  if (!data) return { items: [], source }
  if (!Array.isArray(data.items)) return { items: [], source: 'unreachable' }
  return { items: readItems(origin, data.items), source }
}

/**
 * The items an editor chose for one place on the site, in their order: `value` is the text of an
 * `items` entry of your copy, and `items` the whole collection. With nothing chosen, or when none of
 * the chosen ones is published, you get `otherwise`: what your own code shows there. Without it, all
 * of `items`. Never throws.
 */
export function pickItems(
  items: HostalCollectionItem[],
  value: null | string | undefined,
  otherwise: HostalCollectionItem[] = items,
): HostalCollectionItem[] {
  let ids: unknown = []
  try {
    ids = value ? JSON.parse(value) : []
  } catch {
    // An unreadable choice counts as none.
  }
  const byId = new Map(items.map((item) => [item.id, item]))
  const picked = (Array.isArray(ids) ? [...new Set(ids)] : []).flatMap((id: unknown) => byId.get(String(id)) ?? [])
  return picked.length ? picked : otherwise
}

/**
 * The `data-hostal-item` of the element that shows an item, such as its card. In Studio's preview,
 * clicking that element then opens the item, and Studio scrolls to it while the item is edited.
 */
export function collectionItemKey(name: string, item: Pick<HostalCollectionItem, 'id'>): string {
  return `${name}/${item.id}`
}

/** A post's own field as text, or '' when the post has none. Works on an item of a collection too. For a `tags` field, its first tag. */
export function postText(post: Pick<HostalPostSummary, 'fields'>, name: string): string {
  const value = Object.prototype.hasOwnProperty.call(post.fields, name) ? post.fields[name] : ''
  return str(Array.isArray(value) ? value[0] : value)
}

/** The words of a post's `tags` field, or an empty list. */
export function postTags(post: Pick<HostalPostSummary, 'fields'>, name: string): string[] {
  const value = Object.prototype.hasOwnProperty.call(post.fields, name) ? post.fields[name] : []
  return Array.isArray(value) ? value.filter((tag) => typeof tag === 'string') : []
}

const POST_LINK = /^(?:\/(?![/\\])|[#?]|https?:\/\/[^\s/]|mailto:[^\s@]+@|tel:\+?\d)\S*$/i
const POST_IMAGE = /^(?:\/(?![/\\])|https?:\/\/[^\s/])\S*$/i

function postRunsHtml(runs: HostalPostRun[]): string {
  return richRunsHtml(
    runs.map((run) => ({
      text: run.text,
      ...(run.bold ? { bold: true as const } : {}),
      ...(run.italic ? { italic: true as const } : {}),
      ...(POST_LINK.test(run.href) ? { href: run.href } : {}),
    })),
  )
}

function postListHtml(block: HostalPostBlock): string {
  const tag = block.ordered ? 'ol' : 'ul'
  let html = ''
  let depth = 0
  for (const item of block.items) {
    // A line can go in by one level at most: there is no line in between to hold a deeper list.
    const wanted = Math.min(Math.max(1, item.depth), depth + 1)
    if (wanted > depth) html += `<${tag}>`
    else {
      for (; depth > wanted; depth -= 1) html += `</li></${tag}>`
      html += '</li>'
    }
    depth = wanted
    html += `<li>${postRunsHtml(item.runs)}`
  }
  return html + `</li></${tag}>`.repeat(depth)
}

/**
 * A post's text as HTML that is safe to put in the page: only headings, `<p>`, `<ul>`, `<ol>`,
 * `<li>`, `<blockquote>`, `<img>`, `<strong>`, `<em>`, `<br>` and `<a href>`, without classes, so your
 * own CSS decides how it looks. To use your own components instead, draw `post.blocks`.
 */
export function postHtml(blocks: HostalPostBlock[]): string {
  return blocks
    .map((block) => {
      switch (block.kind) {
        case 'heading': {
          const level = Math.min(Math.max(Math.trunc(block.level) || 2, 1), 6)
          return `<h${level}>${postRunsHtml(block.runs)}</h${level}>`
        }
        case 'image':
          return POST_IMAGE.test(block.src) ? `<img src="${escapeAttr(block.src)}" alt="${escapeAttr(block.alt)}" loading="lazy">` : ''
        case 'list':
          return postListHtml(block)
        case 'quote':
          return `<blockquote><p>${postRunsHtml(block.runs)}</p></blockquote>`
        default:
          return `<p>${postRunsHtml(block.runs)}</p>`
      }
    })
    .join('')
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

/** One part of a row in a `rows` field. */
export type HostalRowField = Omit<HostalListField, 'kind' | 'rows' | 'template'> & {
  kind?: 'choice' | 'color' | 'date' | 'number' | 'paragraph' | 'text' | 'toggle' | 'url'
}

/** One part of a repeating card that editors can change (a manifest list entry's `fields`). */
export type HostalListField = {
  help?: string
  kind?: 'choice' | 'color' | 'date' | 'file' | 'image' | 'number' | 'paragraph' | 'richtext' | 'rows' | 'text' | 'toggle' | 'url'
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
  /** What one row of a `rows` part holds. */
  rows?: { fields: HostalRowField[]; itemLabel?: string; maxItems?: number }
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
        // Rows are JSON: a fact stands for all of them, never for words inside one.
        field.kind === 'rows' && !/^\s*\{[a-z][a-z0-9_]*\}\s*$/i.test(text) ? text : text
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
        if (addedFields && !written && (field.kind === 'rows' ? /^\s*\{\w+\}\s*$/ : /\{[a-z][a-z0-9_]*\}/i).test(candidate)) break
        const filled = written ? candidate.trim() : fill(candidate)
        // What an editor wrote must suit the field; the site's own data is trusted.
        if ((written || candidate !== field.template) && filled && !suitsField(field, filled)) continue
        text = link ? resolveMediaUrl(siteOrigin, filled) : field.kind === 'richtext' ? richTextHtml(filled) : field.kind === 'rows' ? cleanRows(field, filled) : filled
        break
      }
      fields[field.name] = text
    }
    // One an editor added but hasn't filled in yet.
    if (addedFields && !Object.values(addedFields).some((text) => typeof text === 'string' && text.trim())) return []
    return [{ id, fields, ...(addedFields ? { added: true as const } : {}) }]
  })
}

/** Rows with only the parts the config knows, and only words that suit them. */
function cleanRows(field: HostalListField, value: string): string {
  const parts = new Map((field.rows?.fields ?? []).map((part) => [part.name, part]))
  const rows = listRows(value)
    .map((row) =>
      Object.fromEntries(
        Object.entries(row).filter(([name, text]) => {
          const part = parts.get(name)
          return part && (text === '' || suitsField(part, text))
        }),
      ),
    )
    .filter((row) => Object.values(row).some((text) => text.trim()))
  return rows.length ? JSON.stringify(rows) : ''
}

function suitsField(field: Pick<HostalListField, 'kind' | 'options'>, text: string): boolean {
  if (field.kind === 'rows') return text.trimStart().startsWith('[')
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

const PREVIEW_PARAM = 'hostalPreview'

/** Studio around this page, or the window that opened it. Null for a visitor's own tab. */
const previewHost = (): Window | null => {
  const host = window.opener || window.parent
  return host && host !== window ? (host as Window) : null
}

/**
 * True in Studio's preview, which opens pages with `?hostalPreview=1`. Without an argument it also
 * stays true on the next pages of the same preview, when the site's own links leave that out.
 */
export function isHostalPreview(search?: string): boolean {
  if (search === undefined && typeof window === 'undefined') return false
  const asked = new URLSearchParams(search ?? window.location.search).get(PREVIEW_PARAM) === '1'
  if (search !== undefined || !previewHost()) return asked
  try {
    if (asked) window.sessionStorage.setItem(PREVIEW_PARAM, '1')
    return asked || window.sessionStorage.getItem(PREVIEW_PARAM) === '1'
  } catch {
    return asked // the browser keeps nothing for framed pages
  }
}

/** Links to the site's other pages keep the preview on. */
function keepPreviewOn(e: MouseEvent): void {
  const link = (e.target as Element | null)?.closest<HTMLAnchorElement>('a[href]')
  if (!link || e.defaultPrevented || link.target === '_blank' || link.hasAttribute('download')) return
  const url = new URL(link.href, window.location.href)
  if (url.origin !== window.location.origin || url.searchParams.has(PREVIEW_PARAM)) return
  url.searchParams.set(PREVIEW_PARAM, '1')
  link.href = url.toString()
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
      const { alt, src } = imageParts(resolveMediaUrl(siteOrigin, raw))
      if (src && (/^\/(?!\/)/.test(src) || /^https?:\/\//.test(src))) {
        el.setAttribute('src', src)
        if (alt) el.setAttribute('alt', alt)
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

/** Sent when an item of a shared collection is clicked in the preview. */
export type HostalPreviewItemMessage = { type: 'hostal-preview-select'; kind: 'collection'; name: string; id: string }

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
  /** Called whenever a post's draft changes, on the page that shows one post. */
  onPost?: (post: HostalPost) => void
  /** Called whenever an item of a shared collection changes, with the whole collection as it would look. */
  onCollection?: (collection: HostalCollection) => void
  /** Called when Studio asks to highlight or clear a key in the preview. */
  onHighlight?: (key: string | null, opts: { scroll: boolean }) => void
  /**
   * When set, automatically wires click-to-edit on `[data-copy-key]`, `[data-copy-src]` and
   * `[data-copy-items]` (the element around the items of an `items` entry) elements in `?hostalPreview=1` mode for this copy-set slug.
   */
  copySlug?: string
  /** Hostal site origin for resolving `/_media/*` URLs. */
  siteOrigin: string
}

const PREVIEW_STYLE_ID = 'hostal-preview-styles'
const ITEM_STYLE_ID = 'hostal-preview-item-styles'

function addPreviewStyles(id: string, rules: string[]): void {
  if (typeof document === 'undefined' || document.getElementById(id)) return
  const style = document.createElement('style')
  style.id = id
  style.textContent = rules.join('\n')
  document.head?.appendChild(style)
}

const COPY_ELEMENTS = '[data-copy-key], [data-copy-src], [data-copy-items]'
const copyKeyOf = (el: Element | null | undefined) =>
  el?.getAttribute('data-copy-key') || el?.getAttribute('data-copy-src') || el?.getAttribute('data-copy-items') || null
/** An item Hostal has. Your built-in ones have no Hostal id, so clicking those does what it does on your site. */
const ITEM_KEY = /^([a-z0-9]+(?:-[a-z0-9]+)*)\/([1-9]\d*)$/
/** The last click an item answered: a page can connect to the preview more than once. */
let answeredClick: Event | null = null

/**
 * Click-to-edit for items of shared collections, marked with `data-hostal-item`. `highlight` outlines
 * one and scrolls to it once; `redrawn` does that again after the page drew its items anew.
 */
function connectItems(hasCopy: boolean) {
  addPreviewStyles(ITEM_STYLE_ID, [
    '[data-hostal-item] { cursor: pointer; }',
    '[data-hostal-item]:hover { outline: 2px solid rgba(202, 138, 4, 0.7); outline-offset: 3px; }',
    '[data-hostal-item][data-hostal-active="true"] { outline: 2px solid rgb(202, 138, 4); outline-offset: 3px; }',
  ])
  let active: null | string = null
  let scrollTo = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const mark = () => {
    for (const el of document.querySelectorAll('[data-hostal-item]')) {
      if (active === null || el.getAttribute('data-hostal-item') !== active) {
        el.removeAttribute('data-hostal-active')
        continue
      }
      el.setAttribute('data-hostal-active', 'true')
      // Not scrollIntoView, which can also move Studio around the preview.
      if (scrollTo) {
        const { height, top } = el.getBoundingClientRect()
        window.scrollBy({ behavior: 'smooth', top: top - Math.max(0, (window.innerHeight - height) / 2) })
      }
      scrollTo = false
    }
  }
  const onClick = (e: MouseEvent) => {
    const el = (e.target as Element | null)?.closest('[data-hostal-item]')
    const [, name, id] = ITEM_KEY.exec(el?.getAttribute('data-hostal-item') ?? '') ?? []
    if (!el || !name || !id || answeredClick === e) return
    // Site copy inside the item is the closer match.
    const copy = hasCopy ? (e.target as Element).closest(COPY_ELEMENTS) : null
    if (copy && el.contains(copy)) return
    answeredClick = e
    e.preventDefault()
    e.stopPropagation()
    const host = window.opener || window.parent
    if (host && host !== window) host.postMessage({ type: 'hostal-preview-select', kind: 'collection', name, id } satisfies HostalPreviewItemMessage, '*')
  }
  document.addEventListener('click', onClick, true)
  return {
    highlight(key: null | string) {
      scrollTo = key !== null && key !== active
      active = key
      mark()
    },
    redrawn() {
      clearTimeout(timer)
      timer = setTimeout(mark, 50)
    },
    stop() {
      clearTimeout(timer)
      document.removeEventListener('click', onClick, true)
    },
  }
}

function ensureDomPreviewStyles(): void {
  addPreviewStyles(PREVIEW_STYLE_ID, [
    `${COPY_ELEMENTS} {`,
    '  border-radius: 4px;',
    '  cursor: pointer;',
    '  transition: background-color 150ms ease;',
    '}',
    '[data-copy-key]:hover, [data-copy-src]:hover, [data-copy-items]:hover {',
    '  background-color: rgba(254, 240, 138, 0.45);',
    '}',
    '[data-copy-key][data-hostal-active="true"], [data-copy-src][data-hostal-active="true"], [data-copy-items][data-hostal-active="true"] {',
    '  background-color: rgba(254, 240, 138, 0.62);',
    '}',
  ])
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
  for (const el of document.querySelectorAll(COPY_ELEMENTS)) {
    const elKey = copyKeyOf(el)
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
 * stream, supporting Site copy (`copy-sets`), Landing pages (`pages`), posts and shared collections.
 * Returns a cleanup function that removes the message and click listeners.
 */
export function connectLivePreview(opts: LivePreviewOptions): () => void {
  if (typeof window === 'undefined' || !isHostalPreview()) return () => undefined

  const allowed = new Set(
    (opts.cmsOrigins?.length ? opts.cmsOrigins : ['https://app.hostalservice.net'])
      .filter(Boolean)
      .map(normalizeOrigin),
  )
  const items = typeof document === 'undefined' ? null : connectItems(Boolean(opts.copySlug))

  const onMessage = (event: MessageEvent) => {
    if (!allowed.has(event.origin)) return
    const msg = event.data as {
      data?: Record<string, unknown>
      item?: unknown
      key?: unknown
      scroll?: unknown
      type?: string
    } | null
    if (!msg || typeof msg !== 'object') return

    if (msg.type === 'hostal-preview-highlight' && typeof msg.item === 'string') {
      items?.highlight(msg.item)
      return
    }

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
      for (const row of msg.data.entries as { key?: string; kind?: string; media?: { filename?: string; url?: string }; value?: string }[]) {
        if (row && typeof row.key === 'string') {
          const mediaUrl = row.media?.filename
            ? `/_media/${encodeURIComponent(row.media.filename)}`
            : row.media?.url
          // A list holds the descriptions of its own photos, so only an image's value is taken apart.
          if (row.kind !== 'image' && !mediaUrl) {
            const own = row.value ?? ''
            map[row.key] = resolveMediaUrl(opts.siteOrigin, own.trim() ? own : (opts.defaults?.[row.key] ?? ''))
            continue
          }
          const image = readImage(row.value ?? '')
          const words = mediaUrl ? image.chosen : image.alt
          const src = mediaUrl || image.src
          // Without a photo there is nothing to describe: the site's own one shows.
          const value = src && words ? `${src}#alt=${encodeURIComponent(words)}` : src
          map[row.key] = resolveMediaUrl(opts.siteOrigin, value.trim() ? value : (opts.defaults?.[row.key] ?? ''))
        }
      }
      opts.onCopy(map)
      return
    }

    if (msg.data.kind === 'post') {
      opts.onPost?.(readPost(normalizeOrigin(opts.siteOrigin), msg.data as Partial<HostalPost>))
      return
    }

    if (msg.data.kind === 'collection') {
      opts.onCollection?.({ name: str(msg.data.name), items: readItems(normalizeOrigin(opts.siteOrigin), msg.data.items) })
      items?.redrawn()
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
      const target = (e.target as Element | null)?.closest(COPY_ELEMENTS)
      if (!target) return
      const item = (e.target as Element).closest('[data-hostal-item]')
      // An item of a shared collection inside this copy is the closer match (connectItems).
      if (item && item !== target && target.contains(item) && ITEM_KEY.test(item.getAttribute('data-hostal-item') ?? '')) return
      const key = copyKeyOf(target)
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
      const target = (e.target as Element | null)?.closest(COPY_ELEMENTS)
      postHover(copyKeyOf(target), target)
    }
    onDocMouseOut = (e: MouseEvent) => {
      const next = (e.relatedTarget as Element | null)?.closest?.(COPY_ELEMENTS)
      if (!next) postHover(null)
    }
    document.addEventListener('click', onDocClick, true)
    document.addEventListener('mouseover', onDocMouseOver, true)
    document.addEventListener('mouseout', onDocMouseOut, true)
  }

  // After the listeners above: a click they answer goes nowhere.
  if (typeof document !== 'undefined') document.addEventListener('click', keepPreviewOn, true)
  window.addEventListener('message', onMessage)
  // The path tells Studio when somebody followed a link to another page.
  previewHost()?.postMessage({ type: 'payload-live-preview', ready: true, path: window.location.pathname }, '*')
  return () => {
    window.removeEventListener('message', onMessage)
    items?.stop()
    if (typeof document !== 'undefined') document.removeEventListener('click', keepPreviewOn, true)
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
