#!/usr/bin/env node
/**
 * Static blog generator for convertx.biz (English primary at /blog, Vietnamese optional at /vi/blog).
 *
 * Source:  content/blog/<lang>/*.md  (Markdown + YAML frontmatter, see docs/BLOG.md)
 * Output:  dist/blog/**, dist/vi/blog/** (after `vite build`), and it MERGES blog URLs into
 *          dist/sitemap.xml and dist/llms.txt (both copied from public/ by Vite).
 *
 * Usage:
 *   node scripts/build-blog.mjs            build into dist/ (run automatically by `npm run build`)
 *   node scripts/build-blog.mjs --check    validate content only, write nothing
 *
 * Env (all optional, mainly for previews and tests):
 *   BLOG_INCLUDE_DRAFTS=1   also render posts with `draft: true`
 *   BLOG_CONTENT_DIR=path   read posts from another folder (default content/blog)
 *   BLOG_DIST_DIR=path      write into another folder (default dist)
 *   BLOG_INCLUDE_FUTURE=1   also render scheduled posts (date after today, Asia/Saigon)
 *   BLOG_NOW=YYYY-MM-DD     pretend "today" is this date (Asia/Saigon), for testing
 *   BLOG_NOW=<ISO datetime> pretend the current time is this instant (converted to Asia/Saigon)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Marked } from 'marked';
import YAML from 'yaml';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT_DIR = path.resolve(process.env.BLOG_CONTENT_DIR || path.join(ROOT, 'content/blog'));
const DIST = path.resolve(process.env.BLOG_DIST_DIR || path.join(ROOT, 'dist'));
const INCLUDE_DRAFTS = process.env.BLOG_INCLUDE_DRAFTS === '1';
const INCLUDE_FUTURE = process.env.BLOG_INCLUDE_FUTURE === '1';
const TZ = 'Asia/Saigon';

/** Calendar date (YYYY-MM-DD) in Asia/Saigon for an instant. */
function saigonDate(d) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
function resolveToday() {
  const v = (process.env.BLOG_NOW || '').trim();
  if (!v) return saigonDate(new Date());
  if (DATE_RE.test(v) && validDate(v)) return v;
  const d = new Date(v);
  if (!Number.isNaN(d.getTime()) && /T/.test(v)) return saigonDate(d);
  console.error(`[blog] BLOG_NOW must be YYYY-MM-DD or an ISO date-time, got "${v}"`);
  process.exit(1);
}
const CHECK_ONLY = process.argv.includes('--check');

const SITE = 'https://convertx.biz';
const LOGO = `${SITE}/convertx-vs-agency/convertx-logo-lockup-green-rounded.png`;
const ORG_ID = `${SITE}/#organization`;
const CSS = fs.readFileSync(path.join(ROOT, 'scripts/blog/blog.css'), 'utf8');
const GTM = `<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.crossOrigin='anonymous';j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','GTM-PLMJ498');</script>`;

/* ------------------------------------------------------------------ config */

const RESERVED_SLUGS = new Set(['category', 'rss.xml', 'feed', 'index', 'page']);

const CATEGORIES = [
  {
    slug: 'b2b-saas-growth',
    label: { en: 'B2B SaaS Growth', vi: 'Tăng trưởng B2B SaaS' },
    desc: {
      en: 'Go-to-market, demand generation and pipeline for B2B SaaS teams in Vietnam.',
      vi: 'Go-to-market, tạo nhu cầu và pipeline cho đội ngũ B2B SaaS tại Việt Nam.',
    },
  },
  {
    slug: 'b2b-professional-services',
    label: { en: 'B2B Professional Services', vi: 'Dịch vụ chuyên môn B2B' },
    desc: {
      en: 'Lead generation and inbound for consultancies, outsourcing and expert service firms.',
      vi: 'Tạo khách hàng tiềm năng và inbound cho công ty tư vấn, outsourcing và dịch vụ chuyên gia.',
    },
  },
  {
    slug: 'inbound-content',
    label: { en: 'Inbound & Content', vi: 'Inbound & Nội dung' },
    desc: {
      en: 'SEO, content and inbound marketing for B2B companies.',
      vi: 'SEO, nội dung và inbound marketing cho doanh nghiệp B2B.',
    },
  },
  {
    slug: 'ai-automation',
    label: { en: 'AI & Automation (Zalo, CRM)', vi: 'AI & Tự động hóa (Zalo, CRM)' },
    desc: {
      en: 'Lead scoring, Zalo OA, and HubSpot or Zoho CRM automation.',
      vi: 'Chấm điểm lead, Zalo OA và tự động hóa CRM HubSpot, Zoho.',
    },
  },
  {
    slug: 'case-studies',
    label: { en: 'Case Studies', vi: 'Case study' },
    desc: {
      en: 'How B2B companies approached growth, with the context behind each result.',
      vi: 'Cách các doanh nghiệp B2B tiếp cận tăng trưởng, kèm bối cảnh của từng kết quả.',
    },
  },
  {
    slug: 'events-webinars',
    label: { en: 'Events & Webinars', vi: 'Sự kiện & Webinar' },
    desc: {
      en: 'Planning and running B2B webinars, events and partner seminars.',
      vi: 'Lên kế hoạch và tổ chức webinar, sự kiện và hội thảo B2B cùng đối tác.',
    },
  },
];
const CAT_BY_SLUG = new Map(CATEGORIES.map((c) => [c.slug, c]));

const LANGS = {
  en: {
    code: 'en',
    locale: 'en_US',
    base: '/blog',
    home: '/en',
    cta: '/en/pricing',
    dateLocale: 'en-US',
    t: {
      blogName: 'ConvertX Blog',
      home: 'Home',
      blog: 'Blog',
      pricing: 'Pricing',
      vs: 'ConvertX vs Agency',
      vsHref: '/convertx-vs-agency/en',
      all: 'All posts',
      by: 'By',
      published: 'Published',
      updated: 'Updated',
      minRead: 'min read',
      tldr: 'Key takeaways',
      faq: 'Frequently asked questions',
      related: 'More from the blog',
      categories: 'Categories',
      emptyTitle: 'No articles yet',
      emptyBody: 'New articles on B2B growth in Vietnam are on the way. In the meantime, see how ConvertX works with B2B teams.',
      emptyCat: 'No articles in this category yet.',
      browse: 'Browse all posts',
      ctaEyebrow: 'Next step',
      ctaTitle: 'Get your free Funnel Audit',
      ctaBody: 'Fill in the form. ConvertX will get back to you and show where your funnel leaks.',
      ctaBtn: 'Free Funnel Audit',
      indexTitle: 'B2B Growth Blog for Vietnam',
      indexDesc: 'Practical articles on B2B growth in Vietnam: SaaS go-to-market, inbound and content, AI and automation with Zalo and CRM, case studies and events.',
      footTag: 'ConvertX is a Ho Chi Minh City-based B2B growth partner.',
      privacy: 'Privacy Policy',
      terms: 'Terms',
      address: 'District 3, Ho Chi Minh City, Vietnam',
      langNav: 'Language',
      rss: 'RSS feed',
    },
  },
  vi: {
    code: 'vi',
    locale: 'vi_VN',
    base: '/vi/blog',
    home: '/',
    cta: '/giai-phap/saas-viet-nam#contact',
    dateLocale: 'vi-VN',
    t: {
      blogName: 'Blog ConvertX',
      home: 'Trang chủ',
      blog: 'Blog',
      pricing: 'Pricing',
      vs: 'ConvertX vs Agency',
      vsHref: '/convertx-vs-agency',
      all: 'Tất cả bài viết',
      by: 'Tác giả',
      published: 'Đăng ngày',
      updated: 'Cập nhật',
      minRead: 'phút đọc',
      tldr: 'Tóm tắt nhanh',
      faq: 'Câu hỏi thường gặp',
      related: 'Bài viết khác',
      categories: 'Chuyên mục',
      emptyTitle: 'Chưa có bài viết nào',
      emptyBody: 'Các bài viết về tăng trưởng B2B tại Việt Nam sẽ sớm được đăng.',
      emptyCat: 'Chưa có bài viết nào trong chuyên mục này.',
      browse: 'Xem tất cả bài viết',
      ctaEyebrow: 'Bước tiếp theo',
      ctaTitle: 'Nhận Funnel Audit miễn phí',
      ctaBody: 'Điền form. ConvertX sẽ liên hệ lại để cùng xem phễu của bạn đang rò ở đâu.',
      ctaBtn: 'Nhận Funnel Audit',
      indexTitle: 'Blog tăng trưởng B2B tại Việt Nam',
      indexDesc: 'Bài viết thực tế về tăng trưởng B2B tại Việt Nam: go-to-market cho SaaS, inbound và nội dung, AI và tự động hóa với Zalo và CRM, case study và sự kiện.',
      footTag: 'Đối tác tăng trưởng B2B tại TP. Hồ Chí Minh',
      privacy: 'Chính sách bảo mật',
      terms: 'Điều khoản',
      address: 'District 3, Ho Chi Minh City, Vietnam',
      langNav: 'Ngôn ngữ',
      rss: 'RSS',
    },
  },
};

/* ------------------------------------------------------------------ helpers */

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
const stripTags = (html) => html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const plain = (html) => decode(stripTags(html));
const jsonLd = (obj) =>
  `<script type="application/ld+json">\n${JSON.stringify(obj, null, 1).replace(/</g, '\\u003c')}\n</script>`;
const slugifyHeading = (s) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'section';

const urlFor = (p) => `${SITE}${p}`;
const postPath = (lang, slug) => `${LANGS[lang].base}/${slug}`;
const indexPath = (lang) => LANGS[lang].base;
const catPath = (lang, slug) => `${LANGS[lang].base}/category/${slug}`;
const rssPath = (lang) => `${LANGS[lang].base}/rss.xml`;
const catLabel = (slug, lang) => CAT_BY_SLUG.get(slug).label[lang];

const fmtDate = (iso, lang) =>
  new Intl.DateTimeFormat(LANGS[lang].dateLocale, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (s) => DATE_RE.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

/* ------------------------------------------------------------------ load + validate */

function loadPosts() {
  const errors = [];
  const warnings = [];
  const posts = [];
  for (const lang of Object.keys(LANGS)) {
    const dir = path.join(CONTENT_DIR, lang);
    if (!fs.existsSync(dir)) continue;
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort();
    for (const file of files) {
      const rel = `content/blog/${lang}/${file}`;
      const raw = fs.readFileSync(path.join(dir, file), 'utf8').replace(/\r\n/g, '\n');
      const m = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
      if (!m) {
        errors.push(`${rel}: missing YAML frontmatter block (--- ... ---)`);
        continue;
      }
      let fm;
      try {
        fm = YAML.parse(m[1]) || {};
      } catch (e) {
        errors.push(`${rel}: invalid YAML frontmatter: ${e.message}`);
        continue;
      }
      const err = (msg) => errors.push(`${rel}: ${msg}`);
      const str = (k) => (typeof fm[k] === 'string' ? fm[k].trim() : '');

      if (!str('title')) err('`title` is required');
      if (!str('slug')) err('`slug` is required');
      else if (!SLUG_RE.test(str('slug'))) err('`slug` must be lowercase letters, digits and hyphens only');
      else if (RESERVED_SLUGS.has(str('slug'))) err(`\`slug\` "${str('slug')}" is reserved`);
      if (fm.lang !== lang) err(`\`lang\` must be "${lang}" (matches the folder)`);
      const date = fm.date == null ? '' : String(fm.date);
      if (!validDate(date)) err('`date` is required as YYYY-MM-DD');
      const updated = fm.updated == null ? date : String(fm.updated);
      if (!validDate(updated)) err('`updated` must be YYYY-MM-DD');
      else if (validDate(date) && updated < date) err('`updated` cannot be earlier than `date`');
      if (!CAT_BY_SLUG.has(str('category'))) err(`\`category\` must be one of: ${CATEGORIES.map((c) => c.slug).join(', ')}`);
      if (!str('excerpt')) err('`excerpt` is required (used as meta description)');
      else if (str('excerpt').length > 200) warnings.push(`${rel}: excerpt is ${str('excerpt').length} chars; aim for 160 or less`);
      // Default byline is the organisation: author "ConvertX", authorType Organization.
      const author = str('author') || 'ConvertX';
      const authorType = str('authorType') || (author === 'ConvertX' ? 'Organization' : 'Person');
      if (!['Person', 'Organization'].includes(authorType)) err('`authorType` must be Person or Organization');
      const cover = str('cover');
      if (cover && !(cover.startsWith('/') || cover.startsWith('https://'))) err('`cover` must start with / or https://');
      if (cover && !str('coverAlt')) err('`coverAlt` is required when `cover` is set');
      if (str('translation') && !SLUG_RE.test(str('translation'))) err('`translation` must be a slug');
      if (fm.draft != null && typeof fm.draft !== 'boolean') err('`draft` must be true or false');

      let tldr = [];
      if (fm.tldr != null) {
        if (!Array.isArray(fm.tldr) || fm.tldr.some((x) => typeof x !== 'string' || !x.trim())) err('`tldr` must be a list of non-empty strings');
        else tldr = fm.tldr.map((x) => x.trim());
      }
      let faq = [];
      if (fm.faq != null) {
        if (!Array.isArray(fm.faq) || fm.faq.some((x) => !x || typeof x.q !== 'string' || typeof x.a !== 'string' || !x.q.trim() || !x.a.trim()))
          err('`faq` must be a list of { q, a } with non-empty strings');
        else faq = fm.faq.map((x) => ({ q: x.q.trim(), a: x.a.trim() }));
      }

      // body must not contain an H1 (the template renders the title as the only H1)
      const body = m[2].trim();
      const lexer = new Marked();
      if (lexer.lexer(body).some((t) => t.type === 'heading' && t.depth === 1)) err('body contains an H1 (# ...). Start body headings at ## (the title is the only H1)');
      if (!body) err('body is empty');

      const draft = fm.draft === true;
      posts.push({
        lang,
        file: rel,
        title: str('title'),
        slug: str('slug'),
        date,
        updated,
        category: str('category'),
        excerpt: str('excerpt'),
        author,
        authorRole: str('authorRole'),
        authorUrl: str('authorUrl'),
        authorType,
        cover,
        coverAlt: str('coverAlt'),
        translation: str('translation'),
        tldr,
        faq,
        draft,
        body,
      });
    }
  }
  // duplicate slugs per language (drafts included so conflicts surface early)
  const seen = new Map();
  for (const p of posts) {
    const k = `${p.lang}/${p.slug}`;
    if (seen.has(k)) errors.push(`${p.file}: duplicate slug "${p.slug}" (also in ${seen.get(k)})`);
    else seen.set(k, p.file);
  }
  return { posts, errors, warnings };
}

/* ------------------------------------------------------------------ markdown */

/**
 * Links from a published post to a blog post that is not published yet (scheduled, or a draft)
 * are rendered as plain text, so readers never land on a 404. The link comes back automatically
 * on the first build after the target is published. blog:check lists these links as warnings.
 */
function unpublishedBlogTarget(href, ctx) {
  if (!ctx) return null;
  let h = String(href || '').trim();
  if (h.startsWith(SITE)) h = h.slice(SITE.length);
  if (!h.startsWith('/')) return null;
  h = h.split('#')[0].split('?')[0].replace(/\/+$/, '');
  const m = h.match(/^\/(vi\/)?blog\/([^/]+)$/);
  if (!m) return null;
  const lang = m[1] ? 'vi' : 'en';
  const slug = decodeURIComponent(m[2]);
  if (RESERVED_SLUGS.has(slug) || slug === 'rss.xml') return null;
  const key = `${lang}/${slug}`;
  if (ctx.publishedKeys.has(key)) return null;
  const target = ctx.allPosts.find((x) => `${x.lang}/${x.slug}` === key);
  if (!target) return null; // unknown slug: leave as is (reported separately)
  return { target, reason: target.draft ? 'draft' : `scheduled for ${target.date}` };
}
function linkRenderer(ctx) {
  return {
    link({ href, title, tokens }) {
      const hit = unpublishedBlogTarget(href, ctx);
      const text = this.parser.parseInline(tokens);
      if (hit) {
        return text;
      }
      return `<a href="${esc(href)}"${title ? ` title="${esc(title)}"` : ''}>${text}</a>`;
    },
  };
}
function renderMarkdown(md, ctx) {
  const used = new Set();
  const marked = new Marked({
    gfm: true,
    renderer: {
      ...linkRenderer(ctx),
      heading({ tokens, depth, text }) {
        const inner = this.parser.parseInline(tokens);
        let id = slugifyHeading(plain(inner) || text);
        let n = 2;
        const base = id;
        while (used.has(id)) id = `${base}-${n++}`;
        used.add(id);
        return `<h${depth} id="${id}">${inner}</h${depth}>\n`;
      },
    },
  });
  return marked.parse(md);
}
const renderInline = (s, ctx) => new Marked({ gfm: true, renderer: linkRenderer(ctx) }).parseInline(s);

/* ------------------------------------------------------------------ page chrome */

function organizationNode() {
  return {
    '@type': 'Organization',
    '@id': ORG_ID,
    name: 'ConvertX',
    url: `${SITE}/`,
    logo: { '@type': 'ImageObject', url: LOGO },
  };
}

function breadcrumbNode(items) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: it.name,
      item: urlFor(it.path),
    })),
  };
}

function breadcrumbHtml(items) {
  const li = items
    .map((it, i) =>
      i === items.length - 1
        ? `<li><span aria-current="page">${esc(it.name)}</span></li>`
        : `<li><a href="${esc(it.path)}">${esc(it.name)}</a></li>`,
    )
    .join('');
  return `<div class="breadcrumb-bar"><div class="wrap"><nav class="breadcrumb" aria-label="Breadcrumb"><ol>${li}</ol></nav></div></div>`;
}

/** alternates: [{hreflang, path}] */
function headHtml({ lang, title, description, canonicalPath, robots, alternates, ogType, ogImage, extraMeta = '', ld, rss }) {
  const L = LANGS[lang];
  const canonical = urlFor(canonicalPath);
  const alt = alternates.map((a) => `<link rel="alternate" hreflang="${a.hreflang}" href="${esc(urlFor(a.path))}">`).join('\n');
  const otherLocale = alternates.filter((a) => a.hreflang !== lang && a.hreflang !== 'x-default').map((a) => (a.hreflang === 'vi' ? 'vi_VN' : 'en_US'));
  return `<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="${robots}">
<link rel="canonical" href="${esc(canonical)}">
${alt}
${rss ? `<link rel="alternate" type="application/rss+xml" title="${esc(L.t.blogName)}" href="${esc(urlFor(rss))}">` : ''}
<meta property="og:type" content="${ogType}">
<meta property="og:site_name" content="ConvertX">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(ogImage)}">
<meta property="og:locale" content="${L.locale}">
${otherLocale.map((l) => `<meta property="og:locale:alternate" content="${l}">`).join('\n')}
${extraMeta}
<meta name="twitter:card" content="${ogImage === LOGO ? 'summary' : 'summary_large_image'}">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(ogImage)}">
<link rel="icon" type="image/png" href="/favicon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap&subset=vietnamese" rel="stylesheet">
<!-- Google Tag Manager (same container as the rest of the site) -->
${GTM}
<!-- End Google Tag Manager -->
${ld}
<style>
${CSS}
</style>`;
}

function navHtml(lang, { active, langSwitch }) {
  const L = LANGS[lang];
  const t = L.t;
  const items = [
    `<li><a href="${L.base}"${active === 'blog' ? ' aria-current="page"' : ''}>${esc(t.blog)}</a></li>`,
    lang === 'en' ? `<li><a href="/en/pricing">${esc(t.pricing)}</a></li>` : '',
    `<li><a href="${t.vsHref}">${esc(t.vs)}</a></li>`,
  ].join('');
  let sw = '';
  if (langSwitch) {
    const a = (code, href) =>
      `<a href="${esc(href)}" hreflang="${code}" lang="${code}"${code === lang ? ' aria-current="page"' : ''}>${code.toUpperCase()}</a>`;
    const en = langSwitch.en;
    const vi = langSwitch.vi;
    sw = `<nav class="lang" aria-label="${esc(t.langNav)}">${a('vi', vi)}<span aria-hidden="true">|</span>${a('en', en)}</nav>`;
  }
  return `<header class="nav">
  <div class="wrap">
    <a href="${L.home}" aria-label="ConvertX"><img src="/convertx-vs-agency/convertx-logo-lockup-green-rounded.png" alt="ConvertX"></a>
    <ul>${items}</ul>
    <div class="right">
      ${sw}
      <a class="btn btn-primary" href="${L.cta}">${esc(t.ctaBtn)}</a>
    </div>
  </div>
</header>`;
}

function footerHtml(lang) {
  const L = LANGS[lang];
  const t = L.t;
  const otherLang =
    lang === 'en'
      ? `<a href="/giai-phap/saas-viet-nam" hreflang="vi" lang="vi">VI</a>`
      : `<a href="/en/solutions/vietnam-saas-growth" hreflang="en" lang="en">EN</a>`;
  const links =
    lang === 'en'
      ? `<a href="/en">${t.home}</a> · <a href="${L.base}">${t.blog}</a> · <a href="/en/pricing">${t.pricing}</a> · <a href="${t.vsHref}">${t.vs}</a>`
      : `<a href="/">${t.home}</a> · <a href="${L.base}">${t.blog}</a> · <a href="/en/pricing">${t.pricing}</a> · <a href="${t.vsHref}">${t.vs}</a>`;
  return `<footer>
  <div class="wrap">
    <div>
      <a href="${L.home}" aria-label="ConvertX"><img src="/convertx-vs-agency/convertx-logo-lockup-green-rounded.png" alt="ConvertX"></a>
      <p class="tag">${esc(t.footTag)}</p>
      <p class="tag">${links}</p>
    </div>
    <div style="text-align:right">
      <p>${esc(t.address)}</p>
      <p>${otherLang} · <a href="${rssPath(lang)}">${esc(t.rss)}</a> · <a href="/privacy">${esc(t.privacy)}</a> · <a href="/terms">${esc(t.terms)}</a> · © 2026 ConvertX</p>
    </div>
  </div>
</footer>`;
}

function ctaHtml(lang) {
  const t = LANGS[lang].t;
  return `<section class="dark cta" id="contact-cta">
  <div class="wrap">
    <span class="eyebrow">${esc(t.ctaEyebrow)}</span>
    <h2>${esc(t.ctaTitle)}</h2>
    <p class="lead">${esc(t.ctaBody)}</p>
    <a class="btn btn-primary" href="${LANGS[lang].cta}">${esc(t.ctaBtn)}</a>
  </div>
</section>`;
}

function pageDoc({ lang, head, nav, breadcrumb, main }) {
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
${head}
</head>
<body>
<!-- Google Tag Manager (noscript) -->
<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-PLMJ498"
height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>
<!-- End Google Tag Manager (noscript) -->
${nav}
<main id="top">
${breadcrumb}
${main}
</main>
${footerHtml(lang)}
<script defer src="/js/cx-hubspot.js"></script>
</body>
</html>
`;
}

/* ------------------------------------------------------------------ pages */

function postCard(p, lang) {
  const t = LANGS[lang].t;
  const url = postPath(lang, p.slug);
  const thumb = p.cover ? `<img class="thumb" src="${esc(p.cover)}" alt="${esc(p.coverAlt)}" loading="lazy">` : '';
  return `<article class="post-card">
  ${thumb}
  <div class="body">
    <a class="kicker" href="${catPath(lang, p.category)}">${esc(catLabel(p.category, lang))}</a>
    <h3><a href="${url}">${esc(p.title)}</a></h3>
    <p>${esc(p.excerpt)}</p>
    <p class="meta"><time datetime="${p.date}">${esc(fmtDate(p.date, lang))}</time> · ${esc(p.author)}</p>
  </div>
</article>`;
}

function renderListing(lang, ctx, category /* slug|null */) {
  const L = LANGS[lang];
  const t = L.t;
  const list = ctx.byLang[lang].filter((p) => !category || p.category === category);
  const cat = category ? CAT_BY_SLUG.get(category) : null;
  const path_ = category ? catPath(lang, category) : indexPath(lang);
  const name = cat ? cat.label[lang] : t.blogName;
  const desc = cat ? cat.desc[lang] : t.indexDesc;
  const title = cat ? `${cat.label[lang]} | ${t.blogName} | ConvertX` : `${t.indexTitle} | ConvertX`;
  const empty = list.length === 0;

  // hreflang pair only when both languages have content for this listing
  const other = lang === 'en' ? 'vi' : 'en';
  const otherList = ctx.byLang[other].filter((p) => !category || p.category === category);
  const pair = !empty && otherList.length > 0;
  const alternates = [{ hreflang: lang, path: path_ }];
  if (pair) alternates.push({ hreflang: other, path: category ? catPath(other, category) : indexPath(other) });
  alternates.push({ hreflang: 'x-default', path: pair ? (lang === 'en' ? path_ : catPathOrIndex(other, category)) : path_ });

  const crumbs = [
    { name: t.home, path: L.home },
    { name: t.blog, path: indexPath(lang) },
  ];
  if (cat) crumbs.push({ name: cat.label[lang], path: path_ });

  const blogId = `${urlFor(indexPath(lang))}#blog`;
  const graph = [
    organizationNode(),
    {
      '@type': 'CollectionPage',
      '@id': `${urlFor(path_)}#webpage`,
      url: urlFor(path_),
      name,
      description: desc,
      inLanguage: lang,
      isPartOf: { '@type': 'WebSite', '@id': `${SITE}/#website`, name: 'ConvertX', url: `${SITE}/` },
      publisher: { '@id': ORG_ID },
      mainEntity: { '@id': blogId },
    },
    {
      '@type': 'Blog',
      '@id': blogId,
      name: t.blogName,
      url: urlFor(indexPath(lang)),
      inLanguage: lang,
      publisher: { '@id': ORG_ID },
      ...(list.length
        ? {
            blogPost: list.slice(0, 20).map((p) => ({
              '@type': 'BlogPosting',
              headline: p.title,
              url: urlFor(postPath(lang, p.slug)),
              datePublished: p.date,
              dateModified: p.updated,
            })),
          }
        : {}),
    },
    breadcrumbNode(crumbs),
  ];

  const chips = [
    `<li><a href="${indexPath(lang)}"${!category ? ' aria-current="page"' : ''}>${esc(t.all)}</a></li>`,
    ...CATEGORIES.map(
      (c) => `<li><a href="${catPath(lang, c.slug)}"${category === c.slug ? ' aria-current="page"' : ''}>${esc(c.label[lang])}</a></li>`,
    ),
  ].join('');

  const grid = empty
    ? `<div class="empty">
      <h2>${esc(category ? t.emptyCat : t.emptyTitle)}</h2>
      ${category ? '' : `<p>${esc(t.emptyBody)}</p>`}
      ${category ? `<a class="btn btn-primary" href="${indexPath(lang)}">${esc(t.browse)}</a>` : `<a class="btn btn-primary" href="${L.cta}">${esc(t.ctaBtn)}</a>`}
    </div>`
    : `<div class="post-grid">${list.map((p) => postCard(p, lang)).join('\n')}</div>`;

  const main = `<section class="blog-hero">
  <div class="wrap">
    <span class="eyebrow">${esc(cat ? t.blog : 'ConvertX')}</span>
    <h1>${esc(name)}</h1>
    <p class="sub">${esc(desc)}</p>
    <nav aria-label="${esc(t.categories)}"><ul class="chips">${chips}</ul></nav>
  </div>
</section>
<section>
  <div class="wrap">
    ${grid}
  </div>
</section>
${ctaHtml(lang)}`;

  const head = headHtml({
    lang,
    title,
    description: desc,
    canonicalPath: path_,
    robots: empty ? 'noindex, follow' : 'index, follow',
    alternates,
    ogType: 'website',
    ogImage: LOGO,
    ld: jsonLd({ '@context': 'https://schema.org', '@graph': graph }),
    rss: rssPath(lang),
  });
  const langSwitch = pair ? { en: category ? catPath('en', category) : indexPath('en'), vi: category ? catPath('vi', category) : indexPath('vi') } : null;
  return {
    path: path_,
    html: pageDoc({
      lang,
      head,
      nav: navHtml(lang, { active: 'blog', langSwitch }),
      breadcrumb: breadcrumbHtml(crumbs),
      main,
    }),
    indexable: !empty,
    pair,
  };
}
const catPathOrIndex = (lang, category) => (category ? catPath(lang, category) : indexPath(lang));

function renderPost(p, ctx) {
  const lang = p.lang;
  const L = LANGS[lang];
  const t = L.t;
  const url = urlFor(postPath(lang, p.slug));
  const other = lang === 'en' ? 'vi' : 'en';
  const tr = p.translation ? ctx.byLang[other].find((x) => x.slug === p.translation) : null;
  if (p.translation && !tr) ctx.warnings.push(`${p.file}: translation "${p.translation}" not found among published ${other} posts; hreflang pair skipped`);

  const alternates = [{ hreflang: lang, path: postPath(lang, p.slug) }];
  if (tr) alternates.push({ hreflang: other, path: postPath(other, tr.slug) });
  alternates.push({ hreflang: 'x-default', path: tr ? postPath('en', lang === 'en' ? p.slug : tr.slug) : postPath(lang, p.slug) });

  const bodyHtml = renderMarkdown(p.body, ctx);
  const words = plain(bodyHtml).split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.ceil(words / 200));
  const catName = catLabel(p.category, lang);
  const ogImage = p.cover ? (p.cover.startsWith('/') ? urlFor(p.cover) : p.cover) : LOGO;
  const title = `${p.title} | ConvertX`;

  const crumbs = [
    { name: t.home, path: L.home },
    { name: t.blog, path: indexPath(lang) },
    { name: catName, path: catPath(lang, p.category) },
    { name: p.title, path: postPath(lang, p.slug) },
  ];

  const author = { '@type': p.authorType, name: p.author, ...(p.authorUrl ? { url: p.authorUrl } : {}), ...(p.authorRole && p.authorType === 'Person' ? { jobTitle: p.authorRole } : {}) };
  const graph = [
    organizationNode(),
    {
      '@type': 'BlogPosting',
      '@id': `${url}#article`,
      headline: p.title,
      description: p.excerpt,
      image: [ogImage],
      datePublished: p.date,
      dateModified: p.updated,
      author,
      publisher: { '@id': ORG_ID },
      mainEntityOfPage: { '@type': 'WebPage', '@id': url },
      inLanguage: lang,
      articleSection: catName,
      wordCount: words,
      isPartOf: { '@type': 'Blog', '@id': `${urlFor(indexPath(lang))}#blog`, name: t.blogName, url: urlFor(indexPath(lang)) },
    },
    breadcrumbNode(crumbs),
  ];
  if (p.faq.length) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${url}#faq`,
      mainEntity: p.faq.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: plain(renderInline(f.a)) },
      })),
    });
  }

  const tldr = p.tldr.length
    ? `<section class="tldr" aria-labelledby="tldr-h"><h2 id="tldr-h">${esc(t.tldr)}</h2><ul>${p.tldr.map((x) => `<li>${renderInline(x, ctx)}</li>`).join('')}</ul></section>`
    : '';
  const faq = p.faq.length
    ? `<section class="faq-block" aria-labelledby="faq-h"><h2 id="faq-h">${esc(t.faq)}</h2>${p.faq
        .map((f) => `<div class="faq-item"><h3>${esc(f.q)}</h3><p>${renderInline(f.a, ctx)}</p></div>`)
        .join('')}</section>`
    : '';
  const cover = p.cover
    ? `<figure class="cover wrap narrow"><img src="${esc(p.cover)}" alt="${esc(p.coverAlt)}" fetchpriority="high"></figure>`
    : '';
  const authorHtml = p.authorUrl
    ? `<a class="author" rel="author" href="${esc(p.authorUrl)}">${esc(p.author)}</a>`
    : `<span class="author">${esc(p.author)}</span>`;
  const byline = `<p class="byline"><span>${esc(t.by)} ${authorHtml}${p.authorRole ? `, ${esc(p.authorRole)}` : ''}</span><span>${esc(t.published)} <time datetime="${p.date}">${esc(fmtDate(p.date, lang))}</time></span><span>${esc(t.updated)} <time datetime="${p.updated}">${esc(fmtDate(p.updated, lang))}</time></span><span>${minutes} ${esc(t.minRead)}</span></p>`;

  const related = ctx.byLang[lang]
    .filter((x) => x.slug !== p.slug)
    .sort((a, b) => (b.category === p.category) - (a.category === p.category) || b.date.localeCompare(a.date))
    .slice(0, 3);
  const relatedHtml = related.length
    ? `<section class="related"><div class="wrap"><h2>${esc(t.related)}</h2><div class="post-grid">${related.map((x) => postCard(x, lang)).join('\n')}</div></div></section>`
    : '';

  const main = `<article class="post">
  <header class="post-head">
    <div class="wrap narrow">
      <a class="cat-pill" href="${catPath(lang, p.category)}">${esc(catName)}</a>
      <h1>${esc(p.title)}</h1>
      <p class="post-excerpt">${esc(p.excerpt)}</p>
      ${byline}
    </div>
  </header>
  ${cover}
  <div class="wrap narrow post-body">
    ${tldr}
    <div class="prose">
${bodyHtml}
    </div>
    ${faq}
  </div>
</article>
${relatedHtml}
${ctaHtml(lang)}`;

  const head = headHtml({
    lang,
    title,
    description: p.excerpt,
    canonicalPath: postPath(lang, p.slug),
    robots: 'index, follow',
    alternates,
    ogType: 'article',
    ogImage,
    extraMeta: `<meta property="article:published_time" content="${p.date}">
<meta property="article:modified_time" content="${p.updated}">
<meta property="article:section" content="${esc(catName)}">
<meta property="article:author" content="${esc(p.author)}">
<meta name="author" content="${esc(p.author)}">`,
    ld: jsonLd({ '@context': 'https://schema.org', '@graph': graph }),
    rss: rssPath(lang),
  });
  const langSwitch = tr
    ? { en: postPath('en', lang === 'en' ? p.slug : tr.slug), vi: postPath('vi', lang === 'vi' ? p.slug : tr.slug) }
    : null;
  return {
    path: postPath(lang, p.slug),
    html: pageDoc({ lang, head, nav: navHtml(lang, { active: 'blog', langSwitch }), breadcrumb: breadcrumbHtml(crumbs), main }),
    tr,
    words,
  };
}

/* ------------------------------------------------------------------ rss / sitemap / llms */

function renderRss(lang, list, ctx) {
  const L = LANGS[lang];
  const last = list.reduce((m, p) => (p.updated > m ? p.updated : m), '1970-01-01');
  const items = list
    .slice(0, 50)
    .map((p) => {
      const link = urlFor(postPath(lang, p.slug));
      const content = renderMarkdown(p.body, ctx).replace(/]]>/g, ']]&gt;');
      return `    <item>
      <title>${esc(p.title)}</title>
      <link>${link}</link>
      <guid isPermaLink="true">${link}</guid>
      <pubDate>${new Date(`${p.date}T00:00:00Z`).toUTCString()}</pubDate>
      <dc:creator>${esc(p.author)}</dc:creator>
      <category>${esc(catLabel(p.category, lang))}</category>
      <description>${esc(p.excerpt)}</description>
      <content:encoded><![CDATA[${content}]]></content:encoded>
    </item>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:content="http://purl.org/rss/1.0/modules/content/">
  <channel>
    <title>${esc(L.t.blogName)}</title>
    <link>${urlFor(indexPath(lang))}</link>
    <description>${esc(L.t.indexDesc)}</description>
    <language>${lang}</language>
    <lastBuildDate>${new Date(`${last}T00:00:00Z`).toUTCString()}</lastBuildDate>
    <atom:link href="${urlFor(rssPath(lang))}" rel="self" type="application/rss+xml"/>
${items}
  </channel>
</rss>
`;
}

function sitemapEntries(pages) {
  return pages
    .map((pg) => {
      const alts = (pg.alternates || [])
        .map((a) => `    <xhtml:link rel="alternate" hreflang="${a.hreflang}" href="${urlFor(a.path)}"/>`)
        .join('\n');
      return `  <url>
    <loc>${urlFor(pg.path)}</loc>
${alts ? alts + '\n' : ''}${pg.lastmod ? `    <lastmod>${pg.lastmod}</lastmod>\n` : ''}    <changefreq>${pg.changefreq}</changefreq>
    <priority>${pg.priority}</priority>
  </url>`;
    })
    .join('\n');
}

function mergeSitemap(file, pages) {
  if (!fs.existsSync(file)) {
    console.warn(`[blog] ${file} not found; skipping sitemap merge`);
    return;
  }
  let xml = fs.readFileSync(file, 'utf8');
  // idempotent: drop any previously merged blog entries
  xml = xml.replace(/\s*<url>\s*<loc>https:\/\/convertx\.biz\/(?:vi\/)?blog[^<]*<\/loc>[\s\S]*?<\/url>/g, '');
  if (pages.length) xml = xml.replace('</urlset>', `${sitemapEntries(pages)}\n</urlset>`);
  fs.writeFileSync(file, xml);
}

function mergeLlms(file, ctx) {
  let base = fs.existsSync(file)
    ? fs.readFileSync(file, 'utf8')
    : `# ConvertX\n\n> ConvertX is a Ho Chi Minh City-based B2B growth partner.\n`;
  base = base.replace(/\n## Blog[\s\S]*$/, '\n').replace(/\s+$/, '\n');
  let out = base;
  const sections = [];
  if (ctx.byLang.en.length) {
    sections.push(
      `## Blog\n\n- [ConvertX Blog](${urlFor(indexPath('en'))}): ${LANGS.en.t.indexDesc}\n- [RSS feed](${urlFor(rssPath('en'))})\n${ctx.byLang.en
        .map((p) => `- [${p.title}](${urlFor(postPath('en', p.slug))}): ${p.excerpt}`)
        .join('\n')}`,
    );
  }
  if (ctx.byLang.vi.length) {
    sections.push(
      `## Blog (Vietnamese)\n\n- [Blog ConvertX](${urlFor(indexPath('vi'))}): ${LANGS.vi.t.indexDesc}\n${ctx.byLang.vi
        .map((p) => `- [${p.title}](${urlFor(postPath('vi', p.slug))}): ${p.excerpt}`)
        .join('\n')}`,
    );
  }
  if (sections.length) out += `\n${sections.join('\n\n')}\n`;
  fs.writeFileSync(file, out);
}

/* ------------------------------------------------------------------ main */

function write(rel, content) {
  const target = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

function main() {
  const { posts, errors, warnings } = loadPosts();
  if (errors.length) {
    console.error(`[blog] ${errors.length} content error(s):`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  const TODAY = resolveToday();
  const isFuture = (p) => p.date > TODAY;
  const scheduled = posts.filter((p) => !p.draft && isFuture(p)).sort((a, b) => a.date.localeCompare(b.date) || a.slug.localeCompare(b.slug));
  const published = posts.filter((p) => (INCLUDE_DRAFTS || !p.draft) && (INCLUDE_FUTURE || !isFuture(p)));
  const byLang = { en: [], vi: [] };
  for (const p of published) byLang[p.lang].push(p);
  for (const l of Object.keys(byLang)) byLang[l].sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
  const ctx = { byLang, warnings, allPosts: posts, publishedKeys: new Set(published.map((p) => `${p.lang}/${p.slug}`)), today: TODAY };

  const outputs = []; // { path, html, ...}
  const sitemapPages = [];

  for (const lang of Object.keys(LANGS)) {
    // EN always gets its listing pages (tidy empty state); VI only when it has posts
    if (lang === 'vi' && byLang.vi.length === 0) continue;
    const idx = renderListing(lang, ctx, null);
    outputs.push(idx);
    if (idx.indexable) {
      const other = lang === 'en' ? 'vi' : 'en';
      sitemapPages.push({
        path: idx.path,
        lastmod: byLang[lang].reduce((m, p) => (p.updated > m ? p.updated : m), '1970-01-01'),
        changefreq: 'weekly',
        priority: '0.8',
        alternates: idx.pair
          ? [
              { hreflang: lang, path: idx.path },
              { hreflang: other, path: indexPath(other) },
              { hreflang: 'x-default', path: indexPath('en') },
            ]
          : [],
      });
    }
    for (const c of CATEGORIES) {
      const pg = renderListing(lang, ctx, c.slug);
      outputs.push(pg);
      if (pg.indexable) {
        const other = lang === 'en' ? 'vi' : 'en';
        sitemapPages.push({
          path: pg.path,
          lastmod: byLang[lang].filter((p) => p.category === c.slug).reduce((m, p) => (p.updated > m ? p.updated : m), '1970-01-01'),
          changefreq: 'weekly',
          priority: '0.6',
          alternates: pg.pair
            ? [
                { hreflang: lang, path: pg.path },
                { hreflang: other, path: catPath(other, c.slug) },
                { hreflang: 'x-default', path: catPath('en', c.slug) },
              ]
            : [],
        });
      }
    }
  }
  for (const p of published) {
    const r = renderPost(p, ctx);
    outputs.push(r);
    const other = p.lang === 'en' ? 'vi' : 'en';
    sitemapPages.push({
      path: r.path,
      lastmod: p.updated,
      changefreq: 'monthly',
      priority: '0.7',
      alternates: r.tr
        ? [
            { hreflang: p.lang, path: r.path },
            { hreflang: other, path: postPath(other, r.tr.slug) },
            { hreflang: 'x-default', path: postPath('en', p.lang === 'en' ? p.slug : r.tr.slug) },
          ]
        : [],
    });
  }

  // links to unpublished blog posts (checked on every non-draft post, including scheduled ones)
  for (const p of posts.filter((x) => !x.draft)) {
    const texts = [p.body, ...p.faq.map((f) => f.a), ...p.tldr];
    const found = new Set();
    for (const t of texts) {
      for (const m of t.matchAll(/\]\(\s*<?([^\s)>]+)/g)) found.add(m[1]);
      for (const m of t.matchAll(/href=["']([^"']+)["']/g)) found.add(m[1]);
    }
    for (const href of found) {
      const hit = unpublishedBlogTarget(href, ctx);
      if (hit) {
        const src = isFuture(p) && !INCLUDE_FUTURE ? 'scheduled ' : '';
        warnings.push(`${p.file}: ${src}post links to ${hit.target.file} (${hit.reason}); the link is shown as plain text until that post is published`);
      } else {
        let h = href.startsWith(SITE) ? href.slice(SITE.length) : href;
        const m = h.startsWith('/') ? h.split('#')[0].split('?')[0].replace(/\/+$/, '').match(/^\/(vi\/)?blog\/([^/]+)$/) : null;
        if (m && !RESERVED_SLUGS.has(m[2]) && m[2] !== 'rss.xml' && !posts.some((x) => x.lang === (m[1] ? 'vi' : 'en') && x.slug === m[2]))
          warnings.push(`${p.file}: links to ${href}, but no such blog post exists`);
      }
    }
  }

  const drafts = posts.filter((p) => p.draft).length;
  console.log(`[blog] today ${TODAY} (${TZ}${process.env.BLOG_NOW ? ', from BLOG_NOW' : ''})`);
  console.log(
    `[blog] ${published.length} published post(s) (en ${byLang.en.length}, vi ${byLang.vi.length}); ${drafts} draft(s) skipped; ${scheduled.length} scheduled post(s)${INCLUDE_FUTURE ? ' (included: BLOG_INCLUDE_FUTURE=1)' : ` hidden`}`,
  );
  if (scheduled.length) {
    console.log(`[blog] scheduled posts${INCLUDE_FUTURE ? '' : ' (hidden until their date)'}:`);
    for (const p of scheduled) console.log(`  - ${p.date}  ${p.lang}  ${postPath(p.lang, p.slug)}  ${p.title}`);
  }
  for (const w of warnings) console.warn(`[blog] warning: ${w}`);
  if (CHECK_ONLY) {
    console.log('[blog] --check OK (nothing written)');
    return;
  }
  if (!fs.existsSync(DIST)) {
    console.error(`[blog] ${DIST} does not exist. Run \`vite build\` first (npm run build does this in order).`);
    process.exit(1);
  }

  // start from a clean slate so removed/renamed posts do not linger
  fs.rmSync(path.join(DIST, 'blog'), { recursive: true, force: true });
  fs.rmSync(path.join(DIST, 'vi/blog'), { recursive: true, force: true });
  for (const o of outputs) write(`${o.path}/index.html`, o.html);
  write(rssPath('en').slice(1), renderRss('en', byLang.en, ctx));
  if (byLang.vi.length) write(rssPath('vi').slice(1), renderRss('vi', byLang.vi, ctx));
  mergeSitemap(path.join(DIST, 'sitemap.xml'), sitemapPages);
  mergeLlms(path.join(DIST, 'llms.txt'), ctx);
  console.log(`[blog] wrote ${outputs.length} page(s), RSS, sitemap (+${sitemapPages.length} URL(s)), llms.txt -> ${path.relative(ROOT, DIST) || '.'}`);
}

main();
