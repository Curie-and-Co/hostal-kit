---
name: hostal-site-integration
description: Reconfigure or build a website to integrate with The Hostal Service (Hostal CMS + Cloudflare edge). Use when onboarding an existing site (React, Next.js, Astro, Vite, static HTML, Cloudflare Workers) to Hostal as a CMS site, wiring Site copy (`copy-sets`), making colors, choices and repeating items (from the site's own data or added by editors) editable, adding CMS-managed landing pages (`/_data/<slug>.json`), showing posts (a blog or news) that editors write in Hostal, sharing one list (people, FAQs, events, locations) between pages with collections, letting editors choose which of its items a page shows, enabling Live Preview (`?hostalPreview=1`), configuring deploy hooks, hybrid `fallbackOrigin`, or site-scoped MCP access.
---

# Hostal Site Integration Skill

Use this skill when setting up or reconfiguring a website to use **The Hostal Service** (`app.hostalservice.net` / `<subdomain>.hostalservice.dev`).

**Get the current rules first.** Hostal's MCP server serves this skill as the guide `site-setup`, always at the version Hostal runs. If you have its tools, call `read_docs` with `{"doc": "site-setup"}` and follow that text where it differs from this file. The server needs no account for this (section 7). Don't copy these rules into the client's repository: a guide file there goes stale. Keep only facts about that site in its README.

The public copy of this skill and the client file is the `Curie-and-Co/hostal-kit` repository (https://github.com/Curie-and-Co/hostal-kit). Without the MCP server, fetch the newest copy from there: `curl -fsSL https://raw.githubusercontent.com/Curie-and-Co/hostal-kit/main/plugins/hostal/skills/hostal-site-integration/SKILL.md`. (Hostal admins: the source it is copied from is `.agents/skills/hostal-site-integration/SKILL.md` in the private Hostal repository.)

## 0. Who Does What

Connecting a site has two halves. You (the agent in the client site's repository) do the code half. A Hostal platform admin (Curie and Co) does the Hostal half, because only platform admins can create sites, set the site type and Preview URL, and load a copy manifest (or allow agents to, per site: `propose_copy_manifest` in section 7). Never try to do the admin half yourself, and never ask for Hostal admin credentials.

| Step | Who | Where |
| --- | --- | --- |
| Audit the site, decide what editors may change | You (confirm the list with the person) | Client repo |
| Write `copy-manifest.json` and wire the code (fetch, defaults, Live Preview, CSP) | You | Client repo, one PR |
| Create the site in Hostal, set its type to **CMS** and add **Their site's URL** | Hostal admin | `app.hostalservice.net/admin` → New customer or New site |
| Load the manifest (`copy-sync`) the first time | Hostal admin | **Load site copy** on the site in Hostal's `/admin`. New fields are added by themselves after that |
| Invite editors, optional deploy hooks and MCP token | Hostal admin / site owner | `/admin` and Studio |
| Check Live Preview and a real publish end to end | You and the person | Preview URL + Hostal |

Your PR description must end with the **Hostal admin hand-off** block from section 9 so the admin has everything in one place.

## Workflow at a Glance

1. **Recon** the client repo (section 1a). Do not change anything yet.
2. **Pick a mode** (section 1). Most existing apps want A (Site copy) only.
3. **Propose the editable list** to the person: per page, which headings, paragraphs, buttons, links, images and repeating cards (classes, events, products). Keep layout, auth, prices and anything computed in code unless they ask.
4. **Write the manifest** and move each default string into one place the code reads from (section 3).
5. **Wire fetch + fallback + Live Preview + CSP** using `@hostal/client` (section 3, step 3).
6. **Test** with Hostal unreachable, then with the local Hostal loop or the real site (section 8).
7. **Open one PR** with the hand-off block (section 9).

## 1. Choose the Right Integration Mode

Pick the mode that matches how the site is hosted:

| Mode | Hostal `delivery` | When to use | What the client site does |
| --- | --- | --- | --- |
| **A. CMS site: Site copy (`copy-sets`)** | `content` | Existing custom app (e.g. React/Vite/Next/Cloudflare Worker) where layout & interactivity stay in code and editors only edit approved text, links, and images. | Defines `copy-manifest.json`, fetches `/_data/copy/<slug>.json`, falls back to built-in defaults, wires `?hostalPreview=1`. |
| **B. CMS site: Landing pages (`pages`)** | `content` | Existing custom app that also wants editors to assemble campaign/landing pages out of Hostal's visual blocks (`sections[]`). | Fetches `/_data/<slug>.json` (or `/_data/index.json` for `home`), renders `sections[]` with app-native components, wires `?hostalPreview=1`. |
| **C. Static site + Deploy hooks** | `content` | Static Astro/Next/Vite site hosted on Cloudflare Pages, Vercel, Netlify, or GitHub Pages that reads Hostal JSON at **build time**. | Fetches `/_data/copy/<slug>.json` and `/_data/<slug>.json` during build; registers a deploy hook URL in Hostal Sites so publishes trigger rebuilds. |
| **D. Hybrid (`fallbackOrigin`)** | `pages` | Marketing pages hosted on Hostal's Cloudflare edge, while unmatched/dynamic routes (e.g. `/shop/*`, `/api/*`) reverse-proxy to an external app. | Platform admin sets `fallbackOrigin` (pure `https://` origin, no path) on the Site. |

A single CMS site commonly combines **A + B** (locked `copy-sets` for core app pages + `pages` for new campaign landing pages). Any CMS site can also have **posts**, such as a blog or news, that editors write in Hostal (section 4a), and **collections**: lists such as people or events that several pages share (section 4b).

### 1a. Recon the client repository first

Answer these before writing code, and put the answers in your PR description:
- **Framework and rendering:** SPA (Vite/CRA), SSR (Next.js, Remix, Astro server), static build (Astro/Next export), or plain HTML. This decides where the fetch runs (section 3, step 3).
- **Hosting and headers:** where responses get their headers (Cloudflare Worker, `_headers` file, `next.config` headers, Vercel/Netlify config, nginx). This is where `frame-ancestors` goes. Look for an existing CSP and any `X-Frame-Options`.
- **Repeating blocks:** which parts of the page repeat one card per item, and where the items come from (an API, a data file). Each one can be a `list` entry (section 3), so editors change the cards' design while the data stays yours.
- **Lists several pages share:** people, FAQs, events, locations or testimonials that show in more than one place. Make each a collection (section 4b).
- **Where copy lives today:** inline JSX strings, a content/data folder, i18n files, a headless CMS, WordPress. Reuse an existing content file as the defaults source when there is one.
- **Staging / preview address:** an `https://` origin Live Preview can open (becomes the site's **Preview URL**). Branch preview URLs change per branch, so prefer a stable staging address.
- **Repo rules:** read `CLAUDE.md` / `AGENTS.md` / `CONTRIBUTING.md`. Some repos forbid touching worker, headers, or package files without the owner's OK. If the CSP lives in a protected file, make the change in a separate clearly-marked commit and call it out in the PR rather than skipping it.
- **Tests that pin content:** snapshot tests or repo-scan tests may break when strings move. Update fixtures only when the repo allows it; never delete a test to make it pass.

---

## 2. Edge Data & Media Contracts

Every published asset is served from the site's Hostal origin (`https://<subdomain>.hostalservice.dev`, custom domain, or `http://<subdomain>.localhost:8080` locally):

| Resource | Edge URL | Shape |
| --- | --- | --- |
| **Site copy set** | `/_data/copy/<slug>.json` | `{ "kind": "copy", "path": "/copy/<slug>", "slug": "<slug>", "title": "...", "copy": { "<key>": "<value>" } }` |
| **Home page** (`slug: "home"`) | `/_data/index.json` | `PageData` (`title`, `description`, `sections[]`, `blocks[]`, `posts[]`, `theme`, `chrome`) |
| **Other page** | `/_data/<slug>.json` | `PageData` |
| **List of posts** (CMS sites) | `/_data/lists/posts.json` | `{ "kind": "posts", "posts": [{ "slug", "title", "date", "excerpt", "image", "imageAlt" }] }`, newest first, at most 200. Not there until the first post is published |
| **Post** | `/_data/posts/<slug>.json` | `PageData` (`kind: "post"`, `date`, `blocks[]`), and on CMS sites `slug`, `excerpt`, `image` and `imageAlt` |
| **Shared collection** (CMS sites) | `/_data/lists/<name>.json` | `{ "kind": "collection", "name": "<name>", "path": "/lists/<name>", "items": [{ "id", "slug", "fields": { "<field>": "<value>" } }] }`, in the order to show them. An empty value is `""`, or `[]` for `tags`, whose value is a list of texts. There as soon as the collection and the manifest's own `items` for it are loaded, even with no items |
| **Uploaded media** | `/_media/<encoded-filename>` | Binary asset; image copy entries return `/_media/<filename>` when uploaded media is set |

**Critical resilience rule:** Always keep built-in defaults in the client app and catch fetch errors silently. If Hostal has not published a document yet or is unreachable, the site must render its built-in defaults without crashing or showing a blank screen.

---

## 3. Reconfiguring a Site for Site Copy (`copy-sets`)

### Step 1: Audit editable copy & create `copy-manifest.json`
Identify every headline, paragraph, CTA label, link URL, and image that non-technical editors should be able to change without touching layout or code. Keep dynamic/computed UI chrome, auth flows, and component structure in code.

Create `copy-manifest.json` in the client repo root (or `src/hostal/copy-manifest.json`):

```json
{
  "pages": [
    {
      "slug": "home",
      "title": "Home page",
      "previewPath": "/",
      "entries": [
        {
          "key": "hero.title",
          "label": "Hero heading",
          "kind": "text",
          "section": "Hero",
          "maxLength": 60,
          "default": "Evidence-informed metabolic health",
          "help": "Main headline at the top of the home page."
        },
        {
          "key": "hero.subtitle",
          "label": "Hero subtitle",
          "kind": "paragraph",
          "default": "Practical education for coaches, clinicians, and everyday learners."
        },
        {
          "key": "hero.ctaHref",
          "label": "Hero button link",
          "kind": "url",
          "default": "/classes"
        },
        {
          "key": "hero.image",
          "label": "Hero photo",
          "kind": "image",
          "default": "/images/hero.jpg"
        },
        {
          "key": "banner.show",
          "label": "Show the banner",
          "kind": "toggle",
          "section": "Banner",
          "default": "false"
        },
        {
          "key": "banner.color",
          "label": "Banner color",
          "kind": "color",
          "section": "Banner",
          "swatches": ["#0B5CAD", "#157347"],
          "default": "#0B5CAD"
        },
        {
          "key": "banner.icon",
          "label": "Banner icon",
          "kind": "choice",
          "section": "Banner",
          "options": [
            { "value": "none", "label": "No icon" },
            { "value": "star", "label": "Star" }
          ],
          "default": "none"
        }
      ]
    }
  ]
}
```

**Manifest validation rules (enforced by Hostal):**
- `slug`: lowercase letters, digits, single hyphens (`/^[a-z0-9]+(?:-[a-z0-9]+)*$/`), unique per manifest.
- `previewPath`: optional relative path starting with `/` (e.g. `/`, `/classes`), no protocol or `//`.
- `key`: `/^[a-z0-9]+(?:[._-][a-z0-9]+)*$/i`, max 100 chars, unique per page.
- `kind`: one of `"text"` (single line, no `\r`/`\n`, max 300 chars), `"paragraph"` (max 5000 chars), `"richtext"` (bold, italic, links and lists, max 5000 characters of words, see below), `"url"` (relative `/...` or `https://...`, max 2000 chars), `"image"` (relative `/...` or `https://...`, max 2000 chars), `"color"` (`#RRGGBB`), `"choice"` (one of its `options`), `"toggle"` (`"true"` or `"false"`), `"date"` (`YYYY-MM-DD`, see below), `"number"` (`12` or `12.5`, see below), `"file"` (a PDF's address, see below), `"list"` (repeating items, see below), `"items"` (editors choose items of a shared collection, section 4b). `"rows"` works only inside a `list`. An `image` value can end in `#alt=` and a description of the photo. The three written kinds can hold a date that keeps itself current.
- `section`: optional heading the line sits under in Studio, max 80 chars. Without it, lines group by the part of the key before the first dot.
- `maxLength`: optional, `text`, `paragraph` and `richtext` only, up to the kind's own limit.
- `options`: required for `choice`: 2 to 50 of `{ "value", "label" }`.
- `swatches`: optional for `color`: up to 24 `#RRGGBB` colors.
- `time`: optional for `date`: `true` lets editors add a time.
- `min`, `max`, `decimals`: optional for `number`.
- `default`: required string that passes validation for its `kind` (optional for `list`, left out for `items`).
- A setting Hostal doesn't know is an error, so a typo such as `maxlength` can't pass unnoticed.

**Check the manifest before you hand it over.** No account is needed and nothing is stored. Use the MCP tool `check_copy_manifest`, or the address below. The answer is `{"ok":true,...}` with what Hostal read, or `{"ok":false,"problems":[...]}` with every mistake:

```sh
curl -sS -X POST https://app.hostalservice.net/api/copy-manifest/check \
  -H 'content-type: application/json' --data-binary @copy-manifest.json
```

#### Editors change content, not design

Hostal is a content editor for a site someone designed. Editors can't change sizes, fonts, spacing or layout, and nothing they type can. Give them a design value only where it is part of the content (an event's color, a badge), and then as narrowly as fits:

- `color` for a free choice with a real color picker. `swatches` puts the brand's colors next to it. The value is `#RRGGBB`. Check that the text on it stays readable, or work out the text color in code.
- `choice` for a fixed set the code knows (an icon, a tone, a layout variant). The component maps each `value` to its own classes. Prefer this over `color` when only brand colors are right.
- `toggle` to show or hide something. The value is the text `"true"` or `"false"`: compare with `=== 'true'`.
- `maxLength` on `text`, `paragraph` and `richtext` for the space the design has. Editors see a counter and can't save past it.

A blank value always means "the site's built-in one", never an empty space. To let editors take something away, add a `toggle`.

#### Formatted text (`kind: "richtext"`)

For body text that needs bold or italic words, links in a sentence, or bulleted and numbered lists. Editors get those buttons and nothing else: no headings, sizes, colors or images. How it looks is your CSS. Use `text` or `paragraph` where the design has no lists or links.

```json
{
  "key": "about.story",
  "label": "Our story",
  "kind": "richtext",
  "maxLength": 1200,
  "default": "<p>We started in <strong>2014</strong>. <a href=\"/classes\">See our classes</a>.</p>"
}
```

The value is HTML in one strict form: `<p>`, `<ul>`, `<ol>` and `<li>` hold the words, with `<strong>`, `<em>`, `<br>` and `<a href="…">` inside them. No other tags or attributes, no lists inside lists, and `&`, `<` and `>` in the words are written `&amp;`, `&lt;` and `&gt;`. A link is a path (`/classes`), `https://`, `mailto:` or `tel:`. `maxLength` counts the words, not the tags. When a field that was `text` or `paragraph` becomes `richtext`, the words editors wrote are kept and put in paragraphs.

Draw it with the client, never by putting the raw value in the page:

```tsx
import { parseRichText, richTextHtml, type HostalRichRun } from './hostal-client'

// With your own components:
const Runs = ({ runs }: { runs: HostalRichRun[] }) =>
  runs.map((run, i) => {
    let words: React.ReactNode = run.text.split('\n').flatMap((line, n) => (n ? [<br key={n} />, line] : [line]))
    if (run.italic) words = <em>{words}</em>
    if (run.bold) words = <strong>{words}</strong>
    return run.href ? <a href={run.href} key={i}>{words}</a> : <React.Fragment key={i}>{words}</React.Fragment>
  })

export const RichText = ({ value }: { value: string }) =>
  parseRichText(value).map((block, i) => {
    if (block.type === 'paragraph') return <p key={i}><Runs runs={block.runs} /></p>
    const List = block.type === 'bullets' ? 'ul' : 'ol'
    return <List key={i}>{block.items.map((runs, n) => <li key={n}><Runs runs={runs} /></li>)}</List>
  })

// Or as a string (Astro set:html, server templates). It rebuilds the HTML from the allowed tags only:
const html = richTextHtml(copy['about.story'])
```

Put it in a `<div>`, not a `<p>`: it brings its own paragraphs. In plain HTML, add `data-copy-rich` next to `data-copy-key` on that `<div>`.

#### Photos (`kind: "image"`)

An `image` value is an address, and can carry a description of what the photo shows, for people who can't see it. The description is part of the value, after `#alt=`, so the whole value still works as a `src`:

```json
{ "key": "hero.photo", "label": "Hero photo", "kind": "image", "default": "/images/clinic.jpg#alt=The%20front%20door%20of%20the%20clinic" }
```

- Split it with `imageParts(value)`: `const { src, alt } = imageParts(resolveMediaUrl(siteOrigin, copy['hero.photo']))`. In plain HTML, `data-copy-src` sets `alt` as well.
- Give each photo's current `alt` text in the default, written with `encodeURIComponent`. Editors see it under the photo as **Photo description**, and write a new one, or press the **Write with AI** button in the box, when they swap the photo. AI can only open a photo built into the site when the site's Preview URL is set and the photo loads there without signing in. Leave it out for a photo that is only decoration.
- Studio makes a large photo smaller before it is stored: 2400 pixels on its longest side at most. The site can serve it as it is. Editors choose photos of any shape, so give the element a fixed shape and `object-fit: cover`.

#### Dates that keep themselves current

Editors can place a date in any `text`, `paragraph` or `richtext` that follows the site by itself, such as "Last updated August 2026" on a legal page. In Studio they press **+ Date**, choose which date and pick its **Tags**, such as **Month Day, Year**. Each part then has its own menu (for example **Month**: full name, short name, number or two digits), and one **Capitalization** menu covers the whole date. The field shows the parts as plain green tags, because the real day is only known when someone publishes. For a different capitalization in one part, they add two dates side by side. You can put one in a `default`:

```json
{ "key": "terms.updated", "label": "Last updated", "kind": "text", "default": "Last updated {{last_page_update:month-year}}" }
```

| Written | Is the day |
| --- | --- |
| `{{last_page_update:…}}` | this page's copy was last published |
| `{{last_site_update:…}}` | any copy, page or post on the site was last published |

The part after the colon is how it looks: `month-year` (August 2026), `long` (August 12, 2026), `short` (Aug 12, 2026), `weekday` (Wednesday, August 12, 2026), `numbers` (8/12/2026), `day-first` (12 August 2026) or `year` (2026). It can't be left out.

For any other form, write a pattern instead of a name, such as `{{last_page_update:MMM D, YY}}` (Aug 12, 26):

| Part | Codes |
| --- | --- |
| Weekday | `dddd` (Wednesday), `ddd` (Wed) |
| Day | `D` (5), `DD` (05), `Do` (5th) |
| Month | `MMMM` (August), `MMM` (Aug), `M` (8), `MM` (08) |
| Year | `YYYY` (2026), `YY` (26) |

Up to four parts, with spaces, commas, periods, slashes or hyphens between them. End either kind with `:upper` or `:lower` to change the capitals of the whole date: `{{last_page_update:month-year:upper}}` becomes "AUGUST 2026".

Hostal writes the date out when it publishes, and in the preview, so **the site needs no code for this**: it only ever gets "Last updated August 2026". The built-in text in the site's own code must therefore hold a real date, not the `{{…}}`. Dates are in English, by the day in US Central time. `maxLength` counts the words the date becomes. They don't work in post fields.

#### Dates and numbers (`kind: "date"` and `kind: "number"`)

Use `date` for an event's day or a deadline, so editors pick it from a calendar and the page can sort by it or hide what is over. Use `number` for a count or an amount. Both also work as list fields.

```json
{
  "key": "gala.date",
  "label": "Gala date",
  "kind": "date",
  "time": true,
  "default": "2027-03-14T18:30"
}
```

```json
{
  "key": "gala.seats",
  "label": "Seats left",
  "kind": "number",
  "min": 0,
  "max": 500,
  "decimals": 0,
  "default": "120"
}
```

- A `date` value is `2027-03-14`. With `"time": true` editors can add a time, so handle both `2027-03-14` and `2027-03-14T18:30`. It has no time zone: it is the day and time at the place itself.
- Show it with the client's `formatDate(value, options, locale)`, where `options` are those of `Intl.DateTimeFormat`: `formatDate(copy['gala.date'], { weekday: 'long', month: 'long', day: 'numeric' }, 'en-US')`. Don't use `new Date(value).toLocaleDateString()`: it can show the day before. A value that isn't a date comes back unchanged.
- Dates sort as plain text: `cards.sort((a, b) => a.fields.date.localeCompare(b.fields.date))`.
- A `number` value is text such as `"12"` or `"12.5"`, with no commas or currency signs. Show it with `Number(value).toLocaleString('en-US')`. `min`, `max` and `decimals` (0 to 6; 0 means whole numbers) are optional.
- In plain HTML, add `data-copy-date="long"` (or `full`, `medium`, `short`) next to `data-copy-key`. On a `<time>` element it also sets `datetime`.
- When a field that held words becomes a `date` or `number`, words that don't fit are dropped and the default is used. In a list only that part of each item is dropped, so write down the old dates before you load the manifest. Items already in Hostal are not replaced by a new `default`; "Undo all changes" on the list puts the new one in, and loses what editors changed.

#### Files (`kind: "file"`)

A PDF editors can replace themselves: a menu, a flyer, a form. They upload it in Studio or pick one from the site's media library.

```json
{
  "key": "gala.flyer",
  "label": "Gala flyer",
  "kind": "file",
  "default": "/files/gala-flyer.pdf"
}
```

The value is an address, like a `url`. An uploaded file is `/_media/<filename>`: `fetchCopy` and `resolveList` turn it into a full address, and in the preview use `resolveMediaUrl(siteOrigin, value)`. Put it on a link: `<a href={resolveMediaUrl(siteOrigin, copy['gala.flyer'])}>`. In plain HTML use `data-copy-href="gala.flyer"`. Only PDFs can be uploaded; for anything else use `url` with a link to where the file lives. Hide the link when a list item's file is empty.

#### Repeating items (`kind: "list"`)

Use a `list` entry when the page repeats one card for each item: classes, events, products, team members, testimonials, FAQs. The items can come from data the site already loads, from editors, or both. The site's own items are never stored in Hostal: new ones appear by themselves. Editors change the wording all cards share, and can reorder, hide or reword single cards.

```json
{
  "key": "classes.cards",
  "label": "Class cards",
  "kind": "list",
  "list": {
    "itemLabel": "class",
    "data": [
      { "name": "name", "label": "Class name" },
      { "name": "price", "label": "Price" },
      { "name": "image", "label": "Photo" }
    ],
    "fields": [
      { "name": "title", "label": "Title", "kind": "text", "template": "{name}" },
      { "name": "image", "label": "Photo", "kind": "image", "template": "{image}" }
    ]
  }
}
```

- `data`: the facts editors can place in the text, as `{name}`. Every `{…}` in a template must be listed here.
- `fields`: the parts of the card editors can change. `kind` is any kind above except `list` and `items`, or `rows` (a short list inside the card, below), with the same settings (`maxLength`, `options`, `swatches`, `time`, `min`, `max`, `decimals`); `template` is what the part says with no edits. `titleField` (default: the first field) names a card in Studio.
- `canAdd: true` lets editors add items of their own, fill in every field, and remove them again. `maxItems` is how many the design has room for. Leave `canAdd` out when each card needs data only the site has, such as a buy link.
- `canArrange: false` makes the list wording-only: no reordering or hiding.
- `default` can be left out. Facts that must stay right (price, stock, access, the buy link) belong in `data`, not `fields`, and the component keeps reading them from the item itself.

In the component, keep one config object for the manifest and the code:

```ts
import { listItemKey, resolveList, sendPreviewList } from './hostal-client'

const items = classes.map((c) => ({ id: c.slug, data: { name: c.name, price: c.price, image: c.image } }))
const cards = resolveList(siteOrigin, CLASS_CARDS, copy['classes.cards'], items) // [{ id, fields }]
// Match each card back to its class by id. An empty field means "hide this part".
// Whenever `items` change: tells Studio which cards exist (does nothing outside its preview).
sendPreviewList('home', 'classes.cards', items)
// On each card, in the preview: data-copy-key={listItemKey('classes.cards', id)}
```

Studio shows an item's fields inside its card. When an item has an `image` field, or more than four fields, clicking it opens a wider form next to the preview instead.

With `canAdd`, some cards come back with `added: true` and an id that starts with `own-`: the site has no record for those, so draw them from `fields` alone. For a list that lives only in Hostal, such as testimonials, use `"data": []`, pass the built-in ones as `items` (or `[]`), and still call `sendPreviewList`:

```json
{
  "key": "home.testimonials",
  "label": "Testimonials",
  "kind": "list",
  "list": {
    "itemLabel": "testimonial",
    "canAdd": true,
    "maxItems": 6,
    "data": [],
    "fields": [
      { "name": "name", "label": "Name", "kind": "text", "maxLength": 40, "template": "" },
      { "name": "quote", "label": "Quote", "kind": "paragraph", "maxLength": 280, "template": "" },
      { "name": "color", "label": "Card color", "kind": "color", "template": "#E6EFFA" }
    ]
  }
}
```

Studio's **Edit with AI** works from the same information. It knows the site's own cards only from `sendPreviewList`, so without that call it can change the shared wording and the added cards, but not one of the site's own. It finds a field by its `label` and `help`, so write those the way an editor would say them ("Hero photo", not "img_1").

Give built-in items their own words through `data` (`"template": "{quote}"` with a `quote` fact), so each one keeps its text.

To start such a list with items editors can change or remove, put them in the entry's `default`, as JSON text in the form below: `"default": "{\"added\":[{\"id\":\"own-gala\",\"fields\":{\"name\":\"Winter gala\"}}]}"`. "Undo all changes" in Studio goes back to that default. With `"data": []`, Studio shows only the items themselves, not the shared wording.

`id` must be stable (a slug or database id, never the position). `resolveList` never throws: with nothing published, or edits it can't read, it returns the site's own cards. The two calls that talk to Studio, `sendPreviewList` and `connectLivePreview`, take the same `cmsOrigins`.

#### A short list inside an item (`kind: "rows"`)

Use a `rows` field when each card has a few lines of its own: bullet points, what a price includes, the links in a footer column. Editors add, remove and reorder the lines inside the card. It works only as a field of a `list`.

```json
{
  "key": "home.services",
  "label": "Services",
  "kind": "list",
  "list": {
    "itemLabel": "service",
    "canAdd": true,
    "data": [{ "name": "name", "label": "Name" }, { "name": "points", "label": "Bullet points" }],
    "fields": [
      { "name": "title", "label": "Title", "kind": "text", "template": "{name}" },
      {
        "name": "points",
        "label": "Bullet points",
        "kind": "rows",
        "template": "{points}",
        "rows": {
          "itemLabel": "point",
          "maxItems": 6,
          "fields": [{ "name": "label", "label": "Point", "kind": "text", "maxLength": 80 }]
        }
      }
    ]
  }
}
```

- `rows.fields`: 1 or more parts of a line, with the same settings as anywhere else. `kind` is `text`, `paragraph`, `url`, `color`, `choice`, `toggle`, `date` or `number`: no photos, files, formatted text or further lists.
- `rows.itemLabel` is what one line is called in Studio. `rows.maxItems` is how many the design has room for, 50 at most.
- The value is JSON text: `[{"label":"First"},{"label":"Second"}]`. Read it with `listRows(card.fields.points)`, which gives `[{ label }]` and never throws. `[]` means the editor took every line away.
- `template` is `""`, that JSON, or one fact alone, such as `"{points}"`. Then pass the site's own lines as that fact: `data: { points: JSON.stringify(service.points.map((label) => ({ label }))) }`.
- `titleField` can't be a `rows` field.

#### What gets published for a `list`

The entry's published value is JSON text (empty until an editor changes something). `resolveList` reads it for you; you only need the shape to read it without the client, or to change it over MCP:

```json
{
  "template": { "title": "Class: {name}", "image": "" },
  "order": ["fat-loss", "strength"],
  "hidden": ["retired-class"],
  "items": { "strength": { "title": "Strength for beginners" } },
  "added": [{ "id": "own-3f9a1c", "fields": { "title": "Pop-up class" } }]
}
```

- `template`: the shared wording, by field. A field left out keeps the manifest's template; an empty text hides that part on every card.
- `order` and `hidden`: item ids. Items not listed follow in the site's own order.
- `items`: what single cards say instead, by item id. An empty text here means "same as the other cards".
- `added`: items editors made, only with `canAdd`. The id is `own-` and 4 to 40 lowercase letters and digits. The words are used as typed: `{name}` is not filled in. One with nothing filled in is left out.

Plain HTML sites using `hostal-copy.js` can't use `list` entries: that script only fills single keys. Use the TypeScript client.

### Step 2: Sync the manifest into Hostal (Hostal admins only)
This needs the Hostal database, so a Hostal platform admin runs it, not the client-repo agent. They open the site in `https://app.hostalservice.net/admin` and paste the manifest URL (or the manifest JSON) under **Load site copy**. Your job is to make the manifest reachable at a stable `https://` URL and put that URL in the hand-off block (section 9). A raw GitHub URL of a private repo will not work (it needs a token), so for private repos put the JSON itself in the hand-off, or serve the file from the staging site, for example by putting it in the public/static folder so it is at `https://staging.example.com/copy-manifest.json`. Locally, from the vedi repo, `copy-sync` (creates new sets published with defaults; drafts structural changes on existing sets while preserving every value editors already wrote):

```sh
HOSTAL_COPY_SITE=<subdomain-or-publicId> \
HOSTAL_COPY_MANIFEST=<path-or-https-url-to-copy-manifest.json> \
pnpm --filter @hostal/cms copy-sync
```

Inline JSON is also supported via `HOSTAL_COPY_MANIFEST_JSON`.

**New fields are added by themselves.** When the admin loads the manifest from its `https://` address, Hostal keeps the address and reads it again every 5 minutes:

- **New** pages, keys, parts of a `list` (its `fields`, `data` and `rows` fields), post fields, collections and collection fields are added without anyone doing anything. They start with your `default`. A page with no unpublished edits is published again with them; otherwise they join its draft. A new collection brings its `items`, 10 at each check, and its file is published once they are all in, so keep showing your built-in items until then. Studio tells each editor what was added, using your `label`, `kind`, `section` and `help`, so write those for someone who has never seen the code.
- **Removed or changed** fields (label, kind, settings) are never applied by themselves, because they can hide or reset words editors wrote. They are listed on the site's page in `/admin` until the admin presses **Load site copy**. A renamed `key` counts as one new field and one removed field, so don't rename keys.
- A manifest that can't be read, or has a mistake, changes nothing.

So serve the file at an address that stays the same and changes with each deploy, such as `public/copy-manifest.json`. Use the live site's address, or a staging site's if editors should see fields before the live site has them. Pasting the JSON instead works once, but new fields then have to be loaded by hand.

### Step 3: Wire fetching, defaults, and Live Preview in the client app

**Environment configuration:**
- `HOSTAL_SITE_ORIGIN` (e.g. `VITE_HOSTAL_SITE_ORIGIN` / `NEXT_PUBLIC_HOSTAL_SITE_ORIGIN`): `https://<subdomain>.hostalservice.dev` (or `http://<subdomain>.localhost:8080` locally). The subdomain is known only once the site exists in Hostal: it is the site's **Content address**, and Hostal suggests one with a random ending, such as `metfix-k3vq`. So read it from this setting and don't guess it in code.
- `HOSTAL_CMS_ORIGIN`: `https://app.hostalservice.net` (add your local Studio, `http://localhost:8787`, in local dev).

**Use the `@hostal/client` SDK (recommended):**
`@hostal/client` is one zero-dependency TypeScript file, published in the public Hostal kit. It is not on npm, so vendor it: copy it into the client repo (for example `src/hostal/client.ts`) and add a first-line comment with the date you copied it. Do not add a package dependency for it.

```sh
mkdir -p src/hostal
curl -fsSL https://raw.githubusercontent.com/Curie-and-Co/hostal-kit/main/client/hostal-client.ts > src/hostal/client.ts
```

It gives you `fetchCopy(siteOrigin, slug, defaults)` (never throws; returns `{ copy, source: 'published' | 'fallback' }` and resolves `/_media/` paths), `fetchPage`, `fetchPosts` / `fetchPost` / `postHtml` (posts, section 4a), `fetchCollection` / `collectionItemKey` / `pickItems` (shared collections, section 4b), `resolveMediaUrl`, `parseRichText` / `richTextHtml` (formatted text), `formatDate` (dates), `imageParts` (a photo's address and description), `resolveList` / `listItemKey` / `sendPreviewList` / `listRows` (repeating items), `seoHeadTags` / `copySeoOverrides` (SEO tags, section 7), `isHostalPreview()` (also stays true on the next pages of the same preview), `applyCopyToDom` (plain HTML with `data-copy-key` / `data-copy-href` / `data-copy-src`, plus `data-copy-rich` for formatted text and `data-copy-date` for dates), and `connectLivePreview({ siteOrigin, cmsOrigins, copySlug, defaults, onCopy, onPage, onPost, onCollection, onHighlight })` (pass the same `defaults` as to `fetchCopy`, so a field left blank shows the built-in text in the preview too), which does the handshake, origin check and click-to-edit for you and returns a cleanup function. (`notifyPreviewSelect` sends a click to Studio by hand, for custom widgets that `copySlug` can't reach.) For plain HTML sites, `examples/custom-site/public/hostal-copy.js` is a drop-in script.

If you cannot download it, implement the same behavior from the rules below.

**Runtime behavior to implement (or check the SDK does):**
1. **Fetch published copy:** `GET ${siteOrigin}/_data/copy/${encodeURIComponent(slug)}.json` with `Accept: application/json`. Merge `payload.copy` over the page's built-in defaults (only overriding non-empty strings: a blank value keeps the built-in one).
2. **Resolve edge media paths:** If an `image` value starts with `/_media/`, prefix it with `${siteOrigin}` so `<img src>` loads from Hostal's edge.
3. **Validate URLs before rendering:** For `url` entries, only apply values starting with `/` (not `//`) or `https://`. Never allow `javascript:` URLs. Never inject copy via `dangerouslySetInnerHTML`; for `richtext`, draw `parseRichText` with your own elements, or use the string `richTextHtml` returns.
4. **Live Preview (`?hostalPreview=1`):**
   - Check `new URLSearchParams(window.location.search).get('hostalPreview') === '1'`.
   - Listen for `window.addEventListener('message', onMessage)`.
   - **Always verify `event.origin`** against an explicit allowlist (`https://app.hostalservice.net`, plus your local Studio's address, such as `http://localhost:8787`, in dev only).
   - Handle `msg.type === 'payload-live-preview'` where `Array.isArray(msg.data?.entries)`: map each row's `key` to `row.media?.filename ? `${siteOrigin}/_media/${encodeURIComponent(row.media.filename)}` : (row.media?.url || row.value || '')`, and use the built-in text when that is blank.
   - Send readiness handshake on mount: `(window.opener || window.parent)?.postMessage({ type: 'payload-live-preview', ready: true, path: window.location.pathname }, '*')`. Send it on every page (in a single-page app, after each route change).
   - **Links in the preview:** keep `hostalPreview=1` on links to your own pages while in the preview, or remember it in `sessionStorage`. Otherwise click-to-edit stops on the next page. `path` in the ready message tells Studio which page is shown: it opens that page's fields, or offers the way back when the page has none. The client does both.
   - Optional click-to-edit UX: mark elements with `data-copy-key="<key>"` / `data-copy-src="<key>"`; on click in preview mode, post `{ type: 'hostal-preview-select', kind: 'copy', slug, key }` to the parent and handle `{ type: 'hostal-preview-highlight', key, scroll }` to highlight/scroll to the active field.

**For SSR / Static frameworks (Next.js / Astro):**
- Fetch `/_data/copy/<slug>.json` on the server (or at build time) with a short timeout + fallback to defaults so initial HTML has the live copy for SEO and zero layout flash.
- Keep the `?hostalPreview=1` `postMessage` listener in a small client component/script so Live Preview still updates on every keystroke.

---

## 4. Reconfiguring a Site for CMS Landing Pages (`/_data/<slug>.json`)

When a CMS site also wants editors to create or edit block-based landing pages in Hostal:

1. **Fetch page JSON:**
   - `slug === 'home'` → `${siteOrigin}/_data/index.json`
   - Any other slug → `${siteOrigin}/_data/${encodeURIComponent(slug)}.json`
2. **Map `page.sections[]` to native app components:**
   - Read `const kind = section.kind || section.blockType`.
   - Published JSON normalizes fields into `SectionView` (`heading`, `subheading`, `body`, `imageSrc`, `imageAlt`, `primaryLabel`, `primaryHref`, `secondaryLabel`, `secondaryHref`, `cards[]`, `bullets[]`, `posts[]`).
   - **Live Preview draft note:** Draft messages from `payload-live-preview` send raw Payload block fields (e.g. `headline` / `subheadline` on `hero`, `intro` on `cardGrid`, `ctaLabel` / `ctaHref` on `statement`). Normalize both shapes in the renderer:
     ```ts
     const kind = s.kind || s.blockType || 'statement'
     const heading = s.heading || s.headline || ''
     const sub = s.subheading || s.subheadline || s.intro || ''
     const ctaLabel = s.primaryLabel || s.ctaLabel || ''
     const ctaHref = s.primaryHref || s.ctaHref || ''
     ```
   - Supported Hostal block slugs: `hero`, `statement`, `splitMedia`, `cardGrid`, `accordion`, `metrics`, `logos`, `richTextSection`, `postFeed`, `whopPricing`, `memberResources`, `newsletter`, `inquiryForm`, `ctaBanner`.
   - Always include a safe fallback renderer for unrecognized block kinds and wrap sections in an Error Boundary.
3. **Wire Live Preview:** Listen for `msg.type === 'payload-live-preview'` where `typeof msg.data?.title === 'string'` and replace the page state with `msg.data`. A draft whose `kind` is `post` is a post, not a page (section 4a).

---

## 4a. Posts: a Blog or News Editors Write

Editors write posts in Studio under **Posts**: a title, formatted text (headings, bold, italic, links, lists, quotes and pictures), a cover photo and a short summary, with drafts, version history, review, scheduling and publishing. Your app draws the list and each post in its own design. Use this for news, a blog or updates, where each entry needs its own page. For a few cards on one page, a `list` entry is simpler.

It takes two routes in the app, such as `/blog` and `/blog/<slug>`, and one setting in Hostal: the **Posts address** (`/blog`). Until that is set, Studio hides Posts for the site.

```ts
import { connectLivePreview, fetchPost, fetchPosts, isHostalPreview, postHtml } from './hostal-client'

// /blog
const { posts, source } = await fetchPosts(siteOrigin) // [{ slug, title, date, excerpt, image, imageAlt, fields }]

// /blog/<slug>
const { post, source } = await fetchPost(siteOrigin, slug) // the same, plus blocks and seo
const html = post ? postHtml(post.blocks) : ''

// /blog/<slug>, in the browser, in the preview only
if (isHostalPreview()) {
  const stop = connectLivePreview({ siteOrigin, cmsOrigins, onPost: (draft) => show(draft) })
}
```

- **`source`** is `published`, `missing` or `unreachable`; neither function throws. For a post, answer 404 for `missing` and 503 for `unreachable`, so a short outage doesn't take posts out of search engines. For the list, `missing` means there are no posts yet. A static build must stop on `unreachable`, or it goes live without posts.
- **The text:** `postHtml(blocks)` returns safe HTML without classes: `<h1>` to `<h6>`, `<p>`, `<ul>`, `<ol>`, `<li>`, `<blockquote>`, `<img>`, `<strong>`, `<em>`, `<br>` and `<a>`. It is the only post value to put in the page as HTML. Style those tags inside your own container. To use your own components, draw `post.blocks` instead: each has a `kind` (`heading`, `paragraph`, `list`, `quote` or `image`).
- **The date** is a moment in UTC, not a plain day, so `formatDate` doesn't fit it. Name the site's time zone, or the server and the browser can show different days: `new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'America/Los_Angeles' }).format(new Date(post.date))`. In the preview it is empty for a post that was never published, so check for that first.
- **The cover photo** can be empty: leave its space out then. `image` is a full address.
- **SEO:** pass `post.seo` to `seoHeadTags` with your own address for the post: `seoHeadTags({ ...post.seo, canonical: post.seo.canonical || myOrigin + '/blog/' + post.slug })`.
- **Live Preview** opens `<Preview URL><Posts address>/<slug>?hostalPreview=1`. If the site is in a folder of its domain (`https://example.github.io/shop/`), the Posts address includes that folder: `/shop/blog`. A new post isn't published yet, so in the preview that route must draw an empty post page and wait for `onPost`, not answer 404. A static site needs a route that can draw any slug in the preview.
- **Static sites** need a deploy hook, so publishing a post rebuilds the list and makes the post's page. Add posts to your sitemap and feed yourself.
- The plain HTML script (`hostal-copy.js`) doesn't draw posts. Use the TypeScript client.

**Your own post fields.** When posts need more than a title, text, photo and summary, such as categories, a series or a video link, list those fields in the manifest under `posts`. Studio shows them below the post's text, and each post comes with their values in `post.fields`. A site that takes only posts from Hostal can leave `pages` out.

```json
{
  "pages": [],
  "posts": {
    "fields": [
      { "name": "categories", "label": "Categories", "kind": "tags", "suggestions": ["Recipes", "Sleep"] },
      { "name": "series", "label": "Series", "kind": "tags", "maxItems": 1, "section": "Series" },
      { "name": "part", "label": "Part number", "kind": "number", "min": 1, "decimals": 0, "section": "Series" },
      { "name": "videoUrl", "label": "YouTube link", "kind": "url", "help": "Paste the whole address." }
    ]
  }
}
```

- **Each field** has a `name` (letters, digits and `_`, starting with a letter), a `label` and a `kind`, and can have `help` and a `section` heading. Up to 40 fields.
- **`kind`** is `tags`, or one of these Site copy kinds with the same settings: `text`, `paragraph`, `richtext`, `url`, `color`, `choice`, `toggle`, `date`, `number`. There is no `image` or `file` field: use the cover photo, or pictures in the text.
- **`tags`** holds a list of short texts. Editors pick from `suggestions` and from what other posts use, or type a new one. `maxItems` (1 to 20) limits how many; 1 suits a series or a main category. Use `choice` when only values your code knows will work, such as a color name.
- **In code**, use `postTags(post, 'categories')` for a `tags` field (a list) and `postText(post, 'videoUrl')` for any other kind (text, `''` when empty). They also work for a post that was published before you added the field. `toggle`, `date` and `number` values are text, as in Site copy. `richtext` goes through `richTextHtml`.
- **`fetchPosts` leaves out `richtext` fields**, because a list can hold 200 posts. `fetchPost` has every field.
- **Loading them:** a Hostal admin loads the manifest with **Load site copy**, and fields you add later are picked up by themselves (section 3, step 2). Post fields have no draft: editors see them at once, and agents can't load them. Values of a field you remove stay in Hostal, unused.

**Posts the site already has.** Put them in one JSON file, and the Hostal admin loads it under **Load posts the site already has** on the site's page in `/admin`, after the manifest. They are published right away. A post whose `slug` is already there is skipped.

```json
{
  "posts": [
    {
      "slug": "spring-update",
      "title": "Spring update",
      "date": "2026-03-14T18:30:00Z",
      "excerpt": "A short summary.",
      "body": "<p>First paragraph, with <strong>bold</strong> words.</p><ul><li>A list</li></ul>",
      "image": "/images/spring.jpg",
      "imageAlt": "Tulips by the front door",
      "fields": { "categories": ["Sleep"], "videoUrl": "https://youtu.be/abc" }
    }
  ]
}
```

- `slug` and `title` are required. Without a `date`, the post gets the moment it is loaded, and lists are ordered by date.
- `body` is plain text with an empty line between paragraphs, or HTML with only `<p>`, `<ul>`, `<ol>`, `<li>`, `<strong>`, `<em>`, `<br>` and `<a href="…">`. Headings and pictures inside the text are not loaded: add them in Studio.
- `image` is the cover photo: an `https://` address, or a path on the site, which is read from the site's Preview URL. It must be a JPEG, PNG, WebP, AVIF or GIF of up to 15 MB that anyone can open. Hostal keeps its own copy, so the old address can go away later. `imageAlt` says what the photo shows; without it, the post's title is used.
- Serve the file from the site if that is easy, or put it in the hand-off. Loading reads it in the browser, so an address must allow other sites to read it (CORS); otherwise paste the file.

---

## 4b. Shared collections: one list, many pages

A **collection** is a list your whole site shares: people, FAQs, events, locations, testimonials. Editors keep it in one place in Studio, under its own name in the menu, and every page that shows it changes with it. Each item has its own drafts, version history, review, scheduling and publishing. Your code decides how they look and which ones each page shows, or lets editors choose those.

| Use | When |
| --- | --- |
| A collection | The same items show on more than one page, each needs its own photo, date or longer text, or the list grows over time |
| A `list` entry (section 3) | A few cards that belong to one page, or cards whose facts come from your own data |
| Posts (section 4a) | Dated articles with a full formatted text, each with its own page |

List collections in the manifest under `collections`. A site that takes only collections from Hostal can leave `pages` out.

```json
{
  "pages": [],
  "collections": [
    {
      "name": "people",
      "label": "People",
      "itemLabel": "person",
      "help": "Shown on About and on every class page.",
      "titleField": "name",
      "previewPath": "/about",
      "fields": [
        { "name": "name", "label": "Name", "kind": "text", "maxLength": 60 },
        { "name": "role", "label": "Role", "kind": "text" },
        { "name": "photo", "label": "Photo", "kind": "image" },
        { "name": "teams", "label": "Teams", "kind": "tags", "suggestions": ["Coaches", "Office"] },
        { "name": "bio", "label": "About", "kind": "richtext" }
      ],
      "items": [
        { "slug": "jane-doe", "fields": { "name": "Jane Doe", "role": "Head coach", "photo": "/images/jane.jpg", "teams": ["Coaches"] } }
      ]
    },
    {
      "name": "events",
      "label": "Events",
      "itemLabel": "event",
      "itemPath": "/events/{slug}",
      "sort": { "field": "day", "direction": "asc" },
      "fields": [
        { "name": "title", "label": "Title", "kind": "text" },
        { "name": "day", "label": "Day", "kind": "date" }
      ]
    }
  ]
}
```

- **`name`** (lowercase letters, digits and dashes) and **`label`** are required. `name` is the published address, so never change it: a new name is a new, empty collection. `posts` is taken. Up to 30 collections.
- **`fields`** work like post fields (up to 40; `name`, `label`, `kind`, `help`, `section` and the kind's own settings), with three more kinds: `image`, `file` and `rows` (a short list inside an item, with the settings it has inside a `list`).
- **`titleField`** is the `text` field that names an item in Studio. Every item must have it to be published. Without it, the first `text` field is used.
- **`itemLabel`** is what one item is called: Studio's button then says **Add person**.
- **Order:** editors move items up and down by hand. With `sort` (a `text`, `date` or `number` field, `asc` or `desc`), the list sorts itself and items without a value come last.
- **`maxItems`** limits how many there can be, up to 500.
- **`columns`** names up to 3 fields to show next to each item's name in Studio's table: `text`, `date`, `number`, `choice`, `tags` or `toggle` fields, not the `titleField`. Without it, Studio picks two, with a date first. The first `image` field always shows as a small photo. Editors can narrow the table by status and by the first three `tags` and `choice` fields.
- **`section`** on fields matters once an item has many: each section is a part of the form that editors can close.
- **Preview:** `previewPath` is a page that shows the collection. `itemPath` is for items with their own page, and must contain `{slug}`. Studio then also shows editors the item's **Web address**. With both, editors switch the preview between **List page** and **Item page**, and unsaved changes show on either, so handle `onCollection` on both pages. A new item is saved as a draft while the editor types, and its page can be chosen from then on. Until it is first published, its address follows its title. Without either, the preview opens the home page.
- **`items`** (up to 200) are the ones the site already has. They are loaded and published once, when the collection is new. After that Hostal has the only copy, and loading the manifest again never brings back or changes an item. Keep the same items in your code as the fallback.

```ts
import { collectionItemKey, connectLivePreview, fetchCollection, imageParts, isHostalPreview, postTags, postText } from './hostal-client'

// On any page
const { items, source } = await fetchCollection(siteOrigin, 'people') // [{ id, slug, fields, seo? }]
const people = source === 'published' ? items : builtInPeople
const coaches = people.filter((person) => postTags(person, 'teams').includes('Coaches'))
const { src, alt } = imageParts(postText(person, 'photo'))
// On each person's card: data-hostal-item={collectionItemKey('people', person)}

// In the browser, in the preview only
if (isHostalPreview()) {
  const stop = connectLivePreview({
    siteOrigin,
    cmsOrigins,
    onCollection: ({ name, items }) => { if (name === 'people') show(items) },
  })
}
```

- **`source`** is `published`, `missing` or `unreachable`; the function never throws. Show the built-in items only for the last two. `published` with no items means editors took them all down, so hide the section or say there is nothing yet. A static build must stop on `unreachable`.
- **Reading values:** `postTags(item, name)` for a `tags` field, `postText(item, name)` for every other kind (`''` when empty, also for a field added later). Then, by kind: `imageParts` for `image`, `richTextHtml` for `richtext`, `listRows` for `rows`, `formatDate` for `date`. Values are not checked for you beyond that: only use a `url` or `file` that starts with `/` or `https://`.
- **An item with its own page:** find it by `slug` in the list. Answer 404 when it isn't there and `source` is `published`, and 503 for `unreachable`. A new item isn't published yet, so in the preview draw an empty page and wait for `onCollection`.
- **Search tags for an item's own page:** with an `itemPath`, and **Manage SEO in Hostal** turned on in Studio under **Search & sharing**, Studio shows **Search & sharing** on each item, and AI and agents can fill it in. The item then has `seo` (`title`, `description`, `image`, `noIndex`) with only what was set, and no `seo` when nothing was. Keep your own tags for the rest: `seoHeadTags({ title: postText(event, 'title'), canonical: myOrigin + '/events/' + event.slug, ...copySeoOverrides(event.seo) })`.
- **The preview** sends the whole collection as it would look, with the draft being edited in its place.
- **Click to edit:** put `data-hostal-item={collectionItemKey('people', person)}` on the element that shows an item, such as its card, on every page that shows one. In the preview, clicking it opens that item's form in Studio, and Studio outlines the item being edited and scrolls to it. It needs `connectLivePreview` on the page (any options, `copySlug` or not) and does nothing for visitors. Links inside the element don't work in the preview, so mark cards, not the whole page of one item. Your built-in items have no Hostal id and stay as they are.
- **Which items a page shows:** let editors choose with an `items` entry (below), or filter in code, by a `tags`, `choice` or `toggle` field such as "Show on the home page". Hide past events by comparing the day in code; Hostal doesn't remove them.
- **Loading changes:** a Hostal admin loads the manifest with **Load site copy**, and collections or fields added later are picked up by themselves (section 3, step 2). Changes to a collection's fields have no draft: editors see them at once, and agents can't load them. Values of a field you remove stay in Hostal, unused, and come back with the field. A collection you take out of `collections` is hidden in Studio, but its file stays published. If you leave out `collections` altogether, nothing changes.
- **Static sites** need a deploy hook. The plain HTML script (`hostal-copy.js`) doesn't draw collections: use the TypeScript client.

### Letting editors choose which items a page shows (`kind: "items"`)

Add an `items` entry to a page's `entries` where editors should pick, such as four people on the home page. They choose items from the collection and put them in order. Your code still decides where the choice is offered, how many fit and how the items look.

```json
{
  "pages": [
    {
      "slug": "home",
      "title": "Home page",
      "previewPath": "/",
      "entries": [
        {
          "key": "team.people",
          "label": "People on the home page",
          "kind": "items",
          "section": "Team",
          "items": { "collection": "people", "maxItems": 4 }
        }
      ]
    }
  ],
  "collections": [
    {
      "name": "people",
      "label": "People",
      "itemLabel": "person",
      "fields": [
        { "name": "name", "label": "Name", "kind": "text" },
        { "name": "photo", "label": "Photo", "kind": "image" }
      ]
    }
  ]
}
```

- **`items.collection`** is the `name` of a collection in the same manifest. **`items.maxItems`** is how many the design has room for (1 to 500; without it, any number).
- **No `default`:** until an editor chooses, the value is blank and your code decides. The editor can go back to that with **Let the site decide again**.
- It works only as an entry of a page, not inside a `list`, a post or another collection.
- The value is JSON text, the chosen ids in order: `["12","7"]`. `pickItems(items, value, otherwise)` reads it and never throws. `otherwise` is what your code shows when nothing is chosen, or when none of the chosen items is published. Without it, that is the whole collection.
- An item that is a draft, or was deleted, is left out until it is published, so draw one card fewer. Don't fill the gap yourself.

```tsx
import { collectionItemKey, connectLivePreview, fetchCollection, fetchCopy, pickItems, postTags, postText } from './hostal-client'

const { copy } = await fetchCopy(siteOrigin, 'home', { 'team.people': '' })
const { items, source } = await fetchCollection(siteOrigin, 'people')
const people = source === 'published' ? items : builtInPeople
// What this page shows on its own, as before: here, the coaches.
const usual = people.filter((person) => postTags(person, 'teams').includes('Coaches')).slice(0, 4)
const shown = pickItems(people, copy['team.people'], usual)

<section data-copy-items="team.people">
  {shown.map((person) => (
    <article data-hostal-item={collectionItemKey('people', person)} key={person.id}>{postText(person, 'name')}</article>
  ))}
</section>
```

- **`data-copy-items="<key>"`** goes on the element around the items, with `copySlug` set in `connectLivePreview`. In the preview, clicking that element, but not a card in it, opens the choice in Studio. Leave some room around the cards, or put a heading inside.
- **The preview** sends a new choice through `onCopy`, like any copy. Keep the whole collection in the page while it is previewed (a static site fetches it in the browser there), and run `pickItems` again with the new value.
- **When the site's fields change,** what editors chose stays, unless the entry then names another collection, which clears it. With a lower `maxItems`, the first ones stay.

---

## 5. Security & Headers Required on the Client App

1. **Allow Hostal to frame preview routes:**
   Add CSP `frame-ancestors` on staging/preview responses (or responses served with `?hostalPreview=1`):
   ```http
   Content-Security-Policy: frame-ancestors 'self' https://app.hostalservice.net
   ```
   (Include `http://localhost:8787` only in local development.) Avoid `X-Frame-Options: DENY` / `SAMEORIGIN` on previewable routes.
2. **Strict `postMessage` origin check:** Never accept `payload-live-preview` messages without verifying `ALLOWED_CMS_ORIGINS.has(event.origin)`.
3. **Safe rendering:** Render CMS text as text nodes (never `innerHTML` / `dangerouslySetInnerHTML`, except for the strings `richTextHtml` and `postHtml` return) and reject non-`/` / non-`https://` URLs.

---

## 6. Deploy Hooks (for Static Sites / Cache Invalidation)

If the client site builds statically (Cloudflare Pages, Vercel, Netlify, GitHub Actions) or caches Hostal JSON:
- Configure a **Deploy Hook** on the Site in Hostal Ops Console (`/admin` → Sites → Deploy hooks).
- Hostal sends `POST <hook-url>` with `Content-Type: application/json` after any publish that writes or removes files:
  ```json
  {
    "event": "publish",
    "siteId": 1,
    "publicId": "...",
    "subdomain": "...",
    "runId": 42,
    "publishedAt": "2026-12-15T00:00:00.000Z",
    "written": ["_data/copy/home.json"],
    "removed": []
  }
  ```
- If a signing secret is configured, verify `X-Hostal-Signature` (`sha256=HMAC_SHA256(secret, "${timestamp}.${rawBody}")`) using `X-Hostal-Timestamp`.

---

## 7. MCP Server (Setup Guides and Site Content)

Hostal's MCP server gives agents the setup guides without an account, and one site's content with that site's token.

**Without a token** (safe to commit as `.mcp.json` in the client's repository; the `hostal` plugin already includes it):

```json
{ "mcpServers": { "hostal": { "type": "http", "url": "https://app.hostalservice.net/api/mcp" } } }
```

- `list_docs`: the guides and their sections.
- `search_docs`: finds sections by a few words (`query`).
- `read_docs`: one guide (`doc`), or one `section` of it.
- `check_copy_manifest`: lists every mistake in a `manifest`. With a site token it also says what loading it would change on that site. It never changes anything.

**With a site token**, agents can also read the site and propose draft edits. Never commit a token:
- **Endpoint:** `POST https://app.hostalservice.net/api/mcp` (JSON-RPC 2.0)
- **Auth:** `Authorization: Bearer hst_<token>` (generated per site in Studio → Integrations → MCP & Agent Access)
- **Scopes:** `draft_only` (default — human approval required to publish) or `can_publish`.
- **Before changing a site's fields:** `get_copy_manifest` returns the fields the site has in Hostal now, as a manifest. Its `default`s are the current values, so don't copy them over the defaults in the repository. Edit the repository's `copy-manifest.json`, then run `check_copy_manifest` to see which fields would be added or removed. If the admin loaded the manifest from its address, new fields appear by themselves within a few minutes of your deploy. Removed or changed fields go to the Hostal admin, or load them yourself where that is allowed (next point).
- **Changing a site's fields:** `propose_copy_manifest` loads a manifest as drafts, new pages included. It works only on sites where a Hostal admin has turned on **Let AI agents change this site's fields**; `check_copy_manifest` answers `canPropose: true` there. Send every page. On a page you send, a field you leave out is removed, so confirm removals with the person first. Pages you leave out stay as they are, and words editors wrote in fields that stay are kept. Merge and deploy the code that reads a new field before anyone publishes the draft. A `can_publish` token can publish it with `publish_document`; ask the person first.
- **Content tools:** `list_pages`, `get_copy_set`, `propose_copy_set_draft`, `get_page`, `propose_page_draft`, `list_posts`, `propose_post_draft`, `list_collections`, `list_collection_items`, `propose_collection_item_draft`, `check_publish_impact`, `publish_document`, plus SEO: `get_seo`, `update_seo`, `update_site_seo`, and the media library: `list_media`, `view_photo`, `update_media`. In a copy set, a `color` is `#RRGGBB`, a `choice` one of its options' values, a `toggle` `true` or `false`, an `image` is an address that can end in `#alt=` and an encoded description, and a `list` entry's value is the JSON from section 3: read it with `get_copy_set`, change only what was asked, and send the whole value back. An `items` entry's value is a JSON list of ids from `list_collection_items`, such as `["12","7"]`, up to `config.maxItems`; blank lets the site's code decide. `propose_post_draft` sets a post's title, excerpt and your own post fields (`fields`), not its text. `propose_collection_item_draft` adds an item to a shared collection or changes one; publish it with collection `collection-entries`. **Every change says what it is based on:** reading a page, post, copy set or collection item gives its `updatedAt`, and so does saving one. Send the newest one you have with `propose_copy_set_draft`, `propose_page_draft`, `update_seo` and `publish_document`, and with `propose_post_draft` and `propose_collection_item_draft` when you give an `id`. If someone changed the same field since, nothing is saved and the answer says who did: read it again and redo your change. Publishing is refused after any change since. While a person has it open in Studio, every change to it is refused with their name: tell the person who asked, and try again later. SEO settings are **off by default for Content-only sites** (the site's own code usually owns its tags): until the owner turns on *Search & sharing → Manage SEO in Hostal*, `get_seo` reports `enabled: false`, the SEO write tools refuse, and copy sets publish an empty `seo`. **Media:** `list_media` lists the library's photos and PDFs with their folders and descriptions (`needsDescription: true` for only the photos nobody has described, `folder` for one folder, 100 files to a page). `view_photo` returns the picture itself; look at it before you write about it. `update_media` saves descriptions and folders for up to 50 files at a time and makes folders that don't exist yet. It saves right away, not as a draft, so ask before replacing a description somebody wrote. Moving a file never changes its address. A photo already placed in Site copy keeps the description it has there: change that one with `propose_copy_set_draft`. A post picks up the new one when it is published again.


**SEO on a site with its own app.** Copy sets publish an `seo` object (`title`, `description`, `image`, `noIndex`) in `/_data/copy/<slug>.json` with only what an editor or agent set; empty values mean "keep the app's own tag". Items of a collection with an `itemPath` can carry the same object (`item.seo`). With `@hostal/client`: `const { copy, seo } = await fetchCopy(...)`, then `seoHeadTags({ ...yourDefaults, ...copySeoOverrides(seo) })` in the server-rendered `<head>`. Full pages publish a complete `seo` object (smart defaults filled in) that `seoHeadTags(page.seo)` renders as is.

---

## 8. Integration Verification Checklist

Before considering a site integration complete, verify:
- [ ] `copy-manifest.json` passes the manifest check (section 3) with zero problems.
- [ ] Every key in `copy-manifest.json` is wired to a visible element in the client app, with matching built-in default text.
- [ ] Disabling/blocking the Hostal origin still renders the full site cleanly using built-in defaults.
- [ ] Opening `<previewUrl><previewPath>?hostalPreview=1` inside an iframe from `app.hostalservice.net` (or your local Studio) is not blocked by CSP / `X-Frame-Options`.
- [ ] Typing in Hostal Live Preview updates text, links, and uploaded images (`/_media/...`) immediately without a reload.
- [ ] Publishing in Hostal updates `/_data/copy/<slug>.json` (or `/_data/<slug>.json`) and the live site reflects the published values outside preview mode.
- [ ] Each `list` entry: Studio shows every card, changing the shared wording changes them all, reordering and hiding one card works (unless `canArrange` is false), adding and removing one works (with `canAdd`), and prices and buy links still come from the site's own data.
- [ ] Each `color`, `choice` and `toggle` changes what it says it does, and text stays readable on any color an editor can pick.
- [ ] Each photo's `alt` text comes from Hostal, and a photo of another shape still looks right.
- [ ] Each `maxLength` is the longest text that still looks right on a phone.
- [ ] With posts: the list, a post with a picture, a post without a cover photo and an unknown slug (404) all look right, a new post shows in Studio's preview while it is written, and publishing, unpublishing and deleting one change the live site.
- [ ] With collections: every page that shows one follows a change to an item, the preview updates while an item is edited, clicking an item in a page's preview opens it in Studio, a new item's own page works in the preview, an empty collection looks right, and with Hostal blocked the built-in items show.
- [ ] Each `items` entry: choosing items in Studio changes the preview, their order is kept, **Let the site decide again** brings back what the code shows, and clicking around the cards opens the choice.
- [ ] No CMS value is passed to `dangerouslySetInnerHTML` except what `richTextHtml` or `postHtml` returned, and link URLs are restricted to `/` or `https://`.

**Testing before Hostal has the site (Hostal admins, or anyone with access to the Hostal repo):** run Studio from the Hostal repo on `http://localhost:8787` (its `README.md`, "Getting started"), set the site's Preview URL to the client app's local address, and allow `http://localhost:8787` as a CMS origin and in `frame-ancestors`, in local development only. If you cannot run it, at least prove the fallback path (Hostal unreachable renders every default) and say in the PR that Live Preview is untested.

---

## 9. Hand-off: What the PR Must Contain

Open one PR in the client repo. Besides the repo's own PR rules, include:

1. **What editors can change:** a short table per page (page, key, label, kind; for `list` entries, also the card parts and where the items come from) or a link to `copy-manifest.json`.
2. **What stays in code** and why (auth, prices, computed text).
3. **Recon answers** from section 1a.
4. **Test results:** fallback with Hostal blocked, Live Preview (or "not tested, needs Hostal site"), framing headers checked.
5. **Hostal admin hand-off** block, filled in:

```md
### Hostal admin hand-off
- Site name: <name>   Content address: use the one Hostal suggests (or, only if the code already names one: <subdomain>)
- Site type: CMS
- Their site's URL (Preview URL): <https://staging.example.com>
- Posts address: <the path of the app's posts page, such as /blog, or "no posts"> (Hostal admin: under Posts on the site's page in /admin)
- Posts to load: <address of the posts file, the file itself, or "none"> (Hostal admin: under Posts, Load posts the site already has, after the copy manifest)
- Collections: <each name, the pages that show it and how many items it brings, or "none"> (loaded with the copy manifest)
- Copy manifest URL for copy-sync: <https:// address that always serves the latest copy-manifest.json, best from the site itself; Hostal keeps reading it for new fields>
- New customer: use New customer in /admin (creates the workspace, this site and the owner's login). Existing customer: use New site in /admin
- Then: Hostal admin opens the site in /admin and pastes the URL above under Load site copy
- Client env vars to set after the site exists: HOSTAL_SITE_ORIGIN=https://<the site's content address>.hostalservice.dev, HOSTAL_CMS_ORIGIN=https://app.hostalservice.net
- Editors to invite: <names/emails the person gave you, each with a role: editor (writes and publishes) or contributor (writes drafts that an editor publishes); or "ask the owner"> (the site's owner invites them in Studio, under Editors, and sees what it costs first)
- Optional: deploy hook URL <url or none>; MCP access <yes/no, scope draft_only>
```

When the manifest changes later, new fields are added by themselves (section 3, step 2). For removed or changed ones the admin presses **Load site copy** again, or you use `propose_copy_manifest` where the site allows it (section 7). Either way every value editors already wrote is kept, and changed fields are saved as a draft for someone to publish. Fields of posts and collections have no draft, and only the admin can load changes to those.
