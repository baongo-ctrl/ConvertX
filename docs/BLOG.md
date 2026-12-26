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
author: ConvertX
authorType: Organization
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
| `author` | no | Visible byline and structured data. Defaults to `ConvertX`. Posts are bylined ConvertX unless a named author is agreed. |
| `authorRole` | no | Shown after the name. |
| `authorUrl` | no | Links the author name (profile page). |
| `authorType` | no | `Person` or `Organization`. Defaults to `Organization` when the author is `ConvertX` (or omitted), otherwise `Person`. |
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
BLOG_INCLUDE_FUTURE=1 npm run build     # include scheduled posts to preview them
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

## Scheduled publishing

Posts can be merged ahead of time and go live on their `date`. Current plan: 5 posts a week, Monday to Friday, from 2026-12-28 to 2027-02-12 (the posts scheduled for 2026-12-18, 2026-12-22 and 2026-12-25 are already live).

### How it works

- A post that is not a draft and whose frontmatter `date` is **later than today** is *scheduled*. It is committed like any other post, but the build leaves it out.
- A scheduled post is hidden everywhere: the `/blog` and `/vi/blog` lists, category pages (an empty category keeps its empty state and `noindex`), the post URL itself (no page is generated, so it returns 404), `sitemap.xml`, `rss.xml`, `llms.txt`, the `Blog`/`ItemList` JSON-LD, and the "More from the blog" cards on other posts.
- Because every production build re-evaluates "today", a scheduled post appears on the first build made on or after its date. The daily rebuild below makes that happen without anyone doing anything.
- `draft: true` still wins: a draft is never published, whatever its date.

### Timezone rule

"Today" is the calendar date in **Asia/Saigon (UTC+7)**, not UTC and not the build server's zone. A post dated `2026-12-18` is still hidden at 23:59 on 2026-12-17 Saigon time and is published from 00:00 on 2026-12-18 Saigon time (17:00 UTC on the 17th). Dates are compared as `YYYY-MM-DD` strings.

### Links to posts that are not published yet

If a published post links in its text to a scheduled post (or a draft), the build shows that link as **plain text**, so readers never hit a 404. On the first build after the target post is published, the link turns back into a normal link automatically. `npm run blog:check` warns about every such link, including links inside scheduled posts, and also warns about links to blog slugs that do not exist at all.

### Preview and testing

```bash
npm run blog:check                              # lists scheduled posts with their dates
BLOG_NOW=2026-12-18 npm run blog:check          # pretend today is 2026-12-18 (Asia/Saigon)
BLOG_NOW=2026-12-18 npm run build && npm run preview   # build as it will look on that date
BLOG_INCLUDE_FUTURE=1 npm run build && npm run preview # preview every scheduled post now
```

- `BLOG_NOW=YYYY-MM-DD` sets "today". `BLOG_NOW` can also be an ISO date-time (for example `2026-12-17T17:00:00Z`), which is converted to the Asia/Saigon date. An invalid value stops the build.
- `BLOG_INCLUDE_FUTURE=1` renders all scheduled posts regardless of date.
- These are for local preview only. **Never set `BLOG_NOW` or `BLOG_INCLUDE_FUTURE` in Vercel**: they would publish scheduled posts early or hide posts.

`npm run blog:check` prints, for example:

```
[blog] today 2026-12-14 (Asia/Saigon)
[blog] 2 published post(s) (en 2, vi 0); 2 draft(s) skipped; 5 scheduled post(s) hidden
[blog] scheduled posts (hidden until their date):
  - 2026-12-18  en  /blog/...  ...
```

### Daily rebuild (Vercel Cron)

- `vercel.json` has a cron: `{"path": "/api/blog-rebuild", "schedule": "0 23 * * *"}`. Vercel cron schedules are in **UTC**, so 23:00 UTC = **06:00 Asia/Saigon** the next day. On the Hobby plan a cron runs once a day, at some point within the scheduled hour (06:00 to 06:59 Saigon time).
- Vercel calls `GET /api/blog-rebuild` (`api/blog-rebuild.js`) with `Authorization: Bearer <CRON_SECRET>`. The function rejects any other caller (401), then POSTs the deploy hook in `VERCEL_DEPLOY_HOOK_URL`, which starts a new production build of `main`. Neither secret is logged or returned.
- Responses: 200 rebuild triggered; 401 missing or wrong secret; 405 not GET; 503 `CRON_SECRET` or `VERCEL_DEPLOY_HOOK_URL` not set; 502 the deploy hook failed.

**One-time setup (not done by this PR; nothing in Vercel or GitHub settings has been changed):**

1. Vercel project `convert-x` (baongo-ctrl account) > Settings > Git > Deploy Hooks: create a hook named e.g. `blog-daily-rebuild` for branch `main`. Copy the URL. *Who: someone with access to the Vercel project (Bao, or a member of the baongo-ctrl account).*
2. Same project > Settings > Environment Variables, for **Production**: add `VERCEL_DEPLOY_HOOK_URL` = that URL, and `CRON_SECRET` = a long random string (e.g. `openssl rand -hex 32`). *Who: same as step 1.*
3. Merge this PR and the deployment that follows registers the cron. *Who: Bao approves the merge.*
4. Check: Vercel > project > Settings > Cron Jobs lists `/api/blog-rebuild` with the schedule. After 06:00–07:00 Saigon time the next day, check Vercel > Logs filtered to `/api/blog-rebuild` (expect `[blog-rebuild] rebuild triggered`), and Deployments, which should show a new Production deployment with source "Deploy Hook" around 06:00–07:00 Saigon time.
5. Optional manual test: `curl -H "Authorization: Bearer $CRON_SECRET" https://convertx.biz/api/blog-rebuild` triggers one rebuild (it creates a production deployment, so do it only with Bao's OK).

### Publish a post immediately

- Set its `date` to today (Saigon time) or earlier, and make sure it is not `draft: true`. Merge to `main`; the merge itself triggers a production deploy, so the post is live as soon as that deploy finishes.
- If a post is already on `main` with a future date and must go live now, change its `date` to today and merge, or redeploy after changing the date. Changing only the date in a commit that is merged triggers the deploy.
- A scheduled post that should stay hidden longer: move its `date` forward. To pull a live post: set `draft: true` or remove the file.

## Writing for AI search (AIO)

- **Answer first.** The opening paragraph states the answer to the title. AI assistants quote it.
- **TL;DR (`tldr`)**: 3 to 5 bullets. Each bullet is one complete sentence that makes sense without the article (include the subject, not "it" or "this"). Put the main answer first, then the key conditions or steps.
- **FAQ (`faq`)**: 3 to 6 questions phrased the way a buyer would type or ask them. Start each answer with a direct one-sentence answer, then one or two sentences of context. Do not repeat the article, and do not ask questions the post does not answer.
- **Headings**: use `##` and `###` in order, with descriptive text (a question or a clear topic), never "Introduction".
- **Facts**: state only what ConvertX can support. No invented client names, results, quotes or numbers. Name the source and date for any statistic, and link approved case studies.
- **Freshness**: keep `updated` honest. The visible dates and the structured data both use it.
- **Author**: the default byline is `ConvertX` (`author: ConvertX`, `authorType: Organization`). Keep it unless a named author is agreed; if you use a named person, add `authorRole`.
- **Links**: link to related ConvertX pages (solutions, pricing, case studies) with descriptive anchor text.

## Not included yet

- Pagination (all posts are listed on one page).
- Per-author pages and tag pages.
