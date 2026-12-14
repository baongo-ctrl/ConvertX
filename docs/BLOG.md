# ConvertX blog (static HTML)

The blog lives at `https://convertx.biz/blog`. It is English first and written for search engines and AI assistants (AIO). Vietnamese posts are optional and live at `/vi/blog/<slug>`.

Posts are Markdown files. `npm run build` turns them into plain, server-rendered HTML pages (no client JavaScript needed to read them). Nothing generated is committed: only the Markdown files are.

## URLs

| What | English (primary) | Vietnamese (optional) |
| --- | --- | --- |
| Index | `/blog` | `/vi/blog` (only exists when at least one VI post is published) |
| Post | `/blog/<slug>` | `/vi/blog/<slug>` |
| Category | `/blog/category/<category-slug>` | `/vi/blog/category/<category-slug>` |
| RSS | `/blog/rss.xml` | `/vi/blog/rss.xml` |

There is no `/en/blog`.

## Folders

- `content/blog/en/` English posts, one `.md` file per post.
- `content/blog/vi/` Vietnamese posts (optional).
- `public/blog-images/` images. Reference them as `/blog-images/<file>` (see the README in that folder).
- `scripts/build-blog.mjs` the generator. `scripts/blog/blog.css` the blog styles.

## Post format

One Markdown file per post. The file starts with frontmatter between `---` lines, then the article body.

```markdown
---
title: "Your post title"
slug: your-post-title
lang: en
date: 2026-12-14
updated: 2026-12-14
category: inbound-content
excerpt: "One or two sentences (about 150 characters). Used on cards, meta description and RSS."
author: Jane Doe
authorRole: Head of Growth
authorUrl: https://www.linkedin.com/in/example
authorType: Person
cover: /blog-images/your-post-title.jpg
coverAlt: "Describe the image"
translation: slug-of-the-vi-version
tldr:
  - "First takeaway as a full sentence."
  - "Second takeaway."
faq:
  - q: "A real question a buyer would ask?"
    a: "A direct answer. **Bold** and [links](/en/pricing) are allowed."
draft: false
---

Opening paragraph that answers the title.

## First section
...
```

### Frontmatter fields

| Field | Required | Notes |
| --- | --- | --- |
| `title` | yes | Becomes the only `<h1>`. Do not add a `#` heading in the body. |
| `slug` | yes | Lowercase letters, numbers and hyphens. Unique per language. Reserved: `category`, `rss.xml`, `feed`, `index`, `page`. |
| `lang` | yes | `en` or `vi`. Must match the folder. |
| `date` | yes | Published date, `YYYY-MM-DD`. |
| `updated` | no | Last meaningful update, `YYYY-MM-DD`. Defaults to `date`. Update it when you change facts. |
| `category` | yes | One of the category slugs below. |
| `excerpt` | yes | Summary for cards, meta description, social and RSS. |
| `author` | yes | Visible byline and structured data. Use a real person or `ConvertX Team`. |
| `authorRole` | no | Shown after the name. |
| `authorUrl` | no | Links the author name (profile page). |
| `authorType` | no | `Person` (default) or `Organization`. |
| `cover`, `coverAlt` | no | Image path (starts with `/` or `https://`). `coverAlt` is required when `cover` is set. |
| `translation` | no | Slug of the same post in the other language. Adds hreflang pairs and the language switch. Set it on both files. |
| `tldr` | recommended | List of bullets, rendered as "Key takeaways" near the top. |
| `faq` | recommended | List of `q` / `a` pairs, rendered near the bottom and emitted as `FAQPage` JSON-LD. |
| `draft` | no | `true` keeps the post out of the build, sitemap, RSS and llms.txt. |

### Categories

| Slug | English label |
| --- | --- |
| `b2b-saas-growth` | B2B SaaS Growth |
| `b2b-professional-services` | B2B Professional Services |
| `inbound-content` | Inbound & Content |
| `ai-automation` | AI & Automation (Zalo, CRM) |
| `case-studies` | Case Studies |
| `events-webinars` | Events & Webinars |

Vietnamese labels are defined in `scripts/build-blog.mjs`. Category pages exist for all six categories in each rendered language; a category with no posts shows an empty state and is marked `noindex` and left out of the sitemap.

## Samples

`content/blog/en/sample-post-format.md` and `content/blog/vi/bai-viet-mau.md` are clearly marked drafts (`draft: true`). They show the format and are never published. Copy one to start a new post, change the slug, and replace every sample line.

## What the build generates

`npm run build` runs `vite build`, then `node scripts/build-blog.mjs`, then copies the SPA fallback. The blog step writes into `dist/`:

- Index, post and category pages (semantic HTML, canonical URLs, Open Graph and Twitter tags, hreflang when a translation exists).
- JSON-LD: `BlogPosting` (author, dates, publisher, image, `mainEntityOfPage`), `FAQPage` when `faq` is present, `Organization`, `BreadcrumbList`, and `CollectionPage` + `Blog` on index pages.
- `/blog/rss.xml` (and `/vi/blog/rss.xml` when VI posts exist).
- Blog URLs merged into `sitemap.xml` (existing URLs are kept) and a `## Blog` section appended to `/llms.txt`.

The static base for `llms.txt` and `robots.txt` is in `public/`. `robots.txt` explicitly allows GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, PerplexityBot and Google-Extended.

Routing is in `vercel.json` (rewrites for `/blog`, `/blog/:slug`, `/blog/category/:category` and the `/vi/blog` equivalents), placed before the SPA fallback.

## Preview locally

```bash
npm install
npm run blog:check                      # validate all posts, no output written
npm run build                           # full build (drafts excluded)
BLOG_INCLUDE_DRAFTS=1 npm run build     # include drafts to preview them
npm run preview                         # serve dist/
```

`npm run blog:check` fails with the file name and the problem if frontmatter is invalid. Never deploy a build made with `BLOG_INCLUDE_DRAFTS=1`.

## Publish workflow

1. Add the Markdown file to `content/blog/en/` (and optionally `content/blog/vi/`), plus any images in `public/blog-images/`.
2. Run `npm run blog:check` and preview locally.
3. Open a pull request.
4. Bao reviews and approves the PR.
5. Merge. Vercel deploys automatically, and the post, category page, RSS, sitemap and llms.txt update in the same build.

To unpublish, set `draft: true` or remove the file. To correct a post, edit it and bump `updated`.

## Writing for AI search (AIO)

- **Answer first.** The opening paragraph states the answer to the title. AI assistants quote it.
- **TL;DR (`tldr`)**: 3 to 5 bullets. Each bullet is one complete sentence that makes sense without the article (include the subject, not "it" or "this"). Put the main answer first, then the key conditions or steps.
- **FAQ (`faq`)**: 3 to 6 questions phrased the way a buyer would type or ask them. Start each answer with a direct one-sentence answer, then one or two sentences of context. Do not repeat the article, and do not ask questions the post does not answer.
- **Headings**: use `##` and `###` in order, with descriptive text (a question or a clear topic), never "Introduction".
- **Facts**: state only what ConvertX can support. No invented client names, results, quotes or numbers. Name the source and date for any statistic, and link approved case studies.
- **Freshness**: keep `updated` honest. The visible dates and the structured data both use it.
- **Author**: use a real byline with `authorRole`. Anonymous posts are less trusted by readers and AI systems.
- **Links**: link to related ConvertX pages (solutions, pricing, case studies) with descriptive anchor text.

## Not included yet

- Pagination (all posts are listed on one page).
- Per-author pages and tag pages.
- A Blog link in the nav or footer of the existing static pages (it would change approved pages; add it in a separate PR when approved).
