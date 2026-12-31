# Hostal kit

What you need to connect a website to [The Hostal Service](https://hostalservice.net): an agent skill and a small client.

This repository is generated from Curie and Co's private Hostal repository by a sync script. Don't edit it here; changes are overwritten on the next sync. Each sync's commit message names the source commit.

## The skill (Claude Code)

In any Claude Code session:

```
/plugin marketplace add Curie-and-Co/hostal-kit
/plugin install hostal@hostal
```

Then ask, for example: "Use the hostal-site-integration skill to connect this site to Hostal as a CMS site." To get new versions, run `/plugin marketplace update hostal`, or turn on auto-update for `hostal` under **Marketplaces** in `/plugin`.

If Claude Code can't clone the repository on a machine without a GitHub SSH key, set `CLAUDE_CODE_PLUGIN_PREFER_HTTPS=1` and try again.

The plugin also connects Claude Code to Hostal's MCP server, so your agent reads the current setup guides instead of a copy. It needs no account and can't see any site.

### Other agents

Any agent that supports MCP can read the same guides from `https://app.hostalservice.net/api/mcp` (HTTP, no token), with the tools `list_docs`, `search_docs` and `read_docs`. `check_copy_manifest` finds mistakes in a copy manifest.

The skill is a plain `SKILL.md` at `plugins/hostal/skills/hostal-site-integration/SKILL.md`. Agents that read skills folders (Codex, Cursor, Gemini CLI and others) can use a copy of that folder, for example in `.agents/skills/` or `.claude/skills/` of the site's repository.

## The client

`client/hostal-client.ts` is one TypeScript file with no dependencies. It fetches published copy, pages, posts and shared collections, shows the items of a collection that editors chose for a page, fills repeating items from your own data and from the ones editors add, renders SEO tags, and handles Live Preview. Copy it into your site (for example `src/hostal/client.ts`) and keep the header line that says which version it is:

```
curl -fsSL https://raw.githubusercontent.com/Curie-and-Co/hostal-kit/main/client/hostal-client.ts -o src/hostal/client.ts
```

To pin a version, replace `main` with a commit from this repository's history.

## What isn't here

Creating a site in Hostal, setting its delivery mode and Preview URL, and loading a copy manifest are done by a Hostal admin at Curie and Co. For a site that is already set up, they can allow your agent to load field changes itself, as drafts. The skill tells your agent what to hand over.
