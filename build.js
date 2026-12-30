#!/usr/bin/env node
/* =====================================================================
   build.js  —  turns the text files in content/essays/ into web pages.

   Netlify runs this automatically every time you save a change on
   GitHub. You never run it yourself and you never need to edit it,
   except the SETTINGS just below if something about the site changes.

   What it creates on every build:
     /essays/                 the list of all essays
     /essays/<name>/          one page per essay (name = the file name)
     /essays/essays.css       the styling for those pages
     /sitemap.xml             the list of pages for Google
   ===================================================================== */

const fs = require('fs');
const path = require('path');

/* ---------------------------------------------------------------------
   SETTINGS
   --------------------------------------------------------------------- */
const SITE_URL   = 'https://ralphjabbour.com';  // no slash at the end. Must match the PRIMARY domain in Netlify.
const SITE_NAME  = 'Ralph Jabbour';
const AUTHOR     = 'Ralph Jabbour';
const GA_ID      = 'G-CY48BBMGSY';
const SHARE_IMAGE = '';                         // optional picture for link previews, e.g. '/book-cover.jpg'

const LIST_HEADLINE    = 'Writing on delayed decisions, installed systems, and responsibility.';
const LIST_DESCRIPTION = 'Essays by Ralph Jabbour on delayed decisions, installed systems, and responsibility.';

const ROOT        = __dirname;
const CONTENT_DIR = path.join(ROOT, 'content', 'essays');
const OUT_DIR     = path.join(ROOT, 'essays');

/* ---------------------------------------------------------------------
   HELPERS
   --------------------------------------------------------------------- */
const esc = (s) => String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function fail(message) {
    console.error('\n==================== BUILD STOPPED ====================');
    console.error(message);
    console.error('The live site was NOT changed. Fix the problem above and save again.');
    console.error('========================================================\n');
    process.exit(1);
}

const fmtFull  = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const fmtMonth = (d) => d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });

/* ---------------------------------------------------------------------
   READ THE ESSAY FILES
   --------------------------------------------------------------------- */
const ALLOWED_KEYS = ['title', 'subtitle', 'date', 'chapter'];

function loadEssays() {
    if (!fs.existsSync(CONTENT_DIR)) return [];

    const files = fs.readdirSync(CONTENT_DIR)
        .filter((f) => f.toLowerCase().endsWith('.txt') && !f.startsWith('_') && !f.startsWith('.'))
        .sort();

    const essays = files.map((file) => {
        const slug = file.slice(0, -4);
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
            fail(`The file name "${file}" is not allowed.\n` +
                 `Use only lowercase letters, numbers and hyphens, then .txt\n` +
                 `Example: the-cost-of-knowing.txt`);
        }

        let raw = fs.readFileSync(path.join(CONTENT_DIR, file), 'utf8')
            .replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();

        const gap = raw.match(/\n[ \t]*\n/);
        if (!gap) {
            fail(`${file}: I can't find the empty line that separates the top lines (title, date...) from the essay text.`);
        }
        const head = raw.slice(0, gap.index);
        const body = raw.slice(gap.index + gap[0].length).trim();
        if (!body) fail(`${file}: the essay text is empty.`);

        const meta = {};
        head.split('\n').forEach((line) => {
            if (!line.trim()) return;
            const m = line.match(/^([A-Za-z]+)\s*:\s*(.*)$/);
            if (!m) fail(`${file}: this top line is not in the form "name: value":\n   ${line}`);
            const key = m[1].toLowerCase();
            if (!ALLOWED_KEYS.includes(key)) {
                fail(`${file}: I don't know the top line "${m[1]}:".\nAllowed: ${ALLOWED_KEYS.join(', ')}`);
            }
            if (key in meta) fail(`${file}: "${key}:" appears twice.`);
            meta[key] = m[2].trim();
        });

        if (!meta.title) fail(`${file}: missing the "title:" line.`);
        if (!meta.date)  fail(`${file}: missing the "date:" line (format 2026-12-31).`);

        const date = new Date(meta.date + 'T00:00:00Z');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.date) || isNaN(date) || date.toISOString().slice(0, 10) !== meta.date) {
            fail(`${file}: the date "${meta.date}" is not valid. Use the format 2026-12-31.`);
        }

        const words = body.split(/\s+/).filter(Boolean).length;
        return {
            slug, file, body, words, date,
            iso: meta.date,
            title: meta.title,
            subtitle: meta.subtitle || '',
            chapter: meta.chapter || ''
        };
    });

    // Newest first. Same date: alphabetical by file name.
    essays.sort((a, b) => (b.date - a.date) || a.slug.localeCompare(b.slug));
    return essays;
}

function renderBody(body) {
    return body.split(/\n\s*\n/).map((block) => {
        const text = block.split('\n').map((l) => l.trim()).join('\n').trim();
        if (!text) return '';
        if (text.startsWith('## ')) return `<h3>${esc(text.slice(3).trim())}</h3>`;
        return `<p>${esc(text).replace(/\n/g, '<br>\n')}</p>`;
    }).filter(Boolean).join('\n');
}

function describe(e) {
    if (e.subtitle) return e.subtitle;
    const first = e.body.split(/\n\s*\n/)[0].replace(/\s+/g, ' ').trim();
    return first.length > 155 ? first.slice(0, 152).replace(/\s+\S*$/, '') + '...' : first;
}

/* ---------------------------------------------------------------------
   PAGE PIECES
   --------------------------------------------------------------------- */
function head({ title, ogTitle, description, url, type, published, jsonld }) {
    const image = SHARE_IMAGE ? SITE_URL + SHARE_IMAGE : '';
    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(description)}">
    <link rel="canonical" href="${url}">

    <meta property="og:site_name" content="${esc(SITE_NAME)}">
    <meta property="og:title" content="${esc(ogTitle)}">
    <meta property="og:description" content="${esc(description)}">
    <meta property="og:type" content="${type}">
    <meta property="og:url" content="${url}">${published ? `
    <meta property="article:published_time" content="${published}">
    <meta property="article:author" content="${esc(AUTHOR)}">` : ''}${image ? `
    <meta property="og:image" content="${image}">` : ''}
    <meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">
    <meta name="twitter:title" content="${esc(ogTitle)}">
    <meta name="twitter:description" content="${esc(description)}">${image ? `
    <meta name="twitter:image" content="${image}">` : ''}
${jsonld ? `    <script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>\n` : ''}
    <!-- Google tag (gtag.js) -->
    <script async src="https://www.googletagmanager.com/gtag/js?id=${GA_ID}"></script>
    <script>
        window.dataLayer = window.dataLayer || [];
        function gtag(){dataLayer.push(arguments);}
        gtag('js', new Date());
        gtag('config', '${GA_ID}');
    </script>

    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;0,600;1,300;1,400&family=Inter:wght@300;400;500;600&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="/essays/essays.css">
</head>
<body>
`;
}

const NAV = `
    <nav id="main-nav">
        <a href="/" class="nav-name">Ralph Jabbour</a>
        <ul class="nav-links">
            <li class="nav-home"><a href="/">Home</a></li>
            <li><a href="/#about">About</a></li>
            <li><a href="/#work">Work With Me</a></li>
            <li><a href="/#speaking">Speaking</a></li>
            <li><a href="/#book">Book</a></li>
            <li><a href="/essays/" class="active" aria-current="page">Essays</a></li>
            <li><a href="/#contact">Contact</a></li>
        </ul>
    </nav>
`;

const FOOT = `
    <footer>
        <div class="footer-inner">
            <p class="footer-copy">&copy; ${new Date().getFullYear()} Ralph Jabbour &middot; The Rebellion Project</p>
            <div class="footer-links">
                <a href="/">Home</a>
                <a href="https://www.instagram.com/iamralphja" target="_blank" rel="noopener">Instagram</a>
                <a href="https://www.linkedin.com/in/ralph-jabbour" target="_blank" rel="noopener">LinkedIn</a>
                <a href="/#contact">Contact</a>
            </div>
        </div>
    </footer>
    <script>
        var nav = document.getElementById('main-nav');
        window.addEventListener('scroll', function () {
            nav.classList.toggle('scrolled', window.scrollY > 40);
        }, { passive: true });
    </script>
</body>
</html>
`;

function listPage(essays) {
    const rows = essays.map((e) => `
                <li>
                    <a class="essay-row" href="/essays/${e.slug}/">
                        <span class="row-date">${fmtMonth(e.date)}</span>
                        <span>${e.chapter ? `<span class="row-tag">${esc(e.chapter)}</span>` : ''}<span class="row-title">${esc(e.title)}</span>${e.subtitle ? `<span class="row-sub">${esc(e.subtitle)}</span>` : ''}</span>
                        <span class="row-arrow">&rarr;</span>
                    </a>
                </li>`).join('');

    return head({
        title: `Essays | ${SITE_NAME}`,
        ogTitle: `Essays | ${SITE_NAME}`,
        description: LIST_DESCRIPTION,
        url: `${SITE_URL}/essays/`,
        type: 'website'
    }) + NAV + `
    <main class="page enter">
        <div class="wrap wrap--list">
            <span class="section-eyebrow">Essays</span>
            <span class="burn-rule"></span>
            <h1 class="list-headline">${esc(LIST_HEADLINE)}</h1>
            ${essays.length ? `<ol class="essay-list">${rows}
            </ol>` : '<p class="empty">The first essays are on their way.</p>'}
        </div>
    </main>
` + FOOT;
}

function essayPage(e, older, newer) {
    const url = `${SITE_URL}/essays/${e.slug}/`;
    const description = describe(e);
    const mins = Math.max(1, Math.round(e.words / 200));

    const jsonld = {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: e.title,
        description,
        datePublished: e.iso,
        author: { '@type': 'Person', name: AUTHOR, url: SITE_URL + '/' },
        mainEntityOfPage: { '@type': 'WebPage', '@id': url },
        ...(SHARE_IMAGE ? { image: SITE_URL + SHARE_IMAGE } : {})
    };

    const pn = [];
    if (older) pn.push(`<a class="pn pn--prev" href="/essays/${older.slug}/"><span class="pn-label">&larr; Older essay</span><span class="pn-title">${esc(older.title)}</span></a>`);
    if (newer) pn.push(`<a class="pn pn--next" href="/essays/${newer.slug}/"><span class="pn-label">Newer essay &rarr;</span><span class="pn-title">${esc(newer.title)}</span></a>`);

    return head({
        title: `${e.title} | ${SITE_NAME}`,
        ogTitle: e.title,
        description,
        url,
        type: 'article',
        published: e.iso,
        jsonld
    }) + NAV + `
    <main class="page enter">
        <div class="wrap wrap--read">
            <article>
                <a href="/essays/" class="back-link back-link--top">&larr; All essays</a>
                <span class="section-eyebrow">${esc(e.chapter || 'Essay')}</span>
                <h1 class="read-title">${esc(e.title)}</h1>
                ${e.subtitle ? `<p class="read-sub">${esc(e.subtitle)}</p>` : ''}
                <p class="read-meta">${fmtFull(e.date)} &nbsp;&middot;&nbsp; ${mins} min read</p>
                <div class="read-body">
${renderBody(e.body)}
                </div>
                <div class="read-end">
                    ${pn.length ? `<div class="pn-grid">${pn.join('')}</div>` : ''}
                    <a href="/essays/" class="back-link">&larr; All essays</a>
                </div>
            </article>
        </div>
    </main>
` + FOOT;
}

function sitemap(essays) {
    const urls = [`  <url><loc>${SITE_URL}/</loc></url>`, `  <url><loc>${SITE_URL}/essays/</loc></url>`]
        .concat(essays.map((e) => `  <url><loc>${SITE_URL}/essays/${e.slug}/</loc><lastmod>${e.iso}</lastmod></url>`));
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

/* ---------------------------------------------------------------------
   STYLES  (same look as the homepage)
   --------------------------------------------------------------------- */
const CSS = `/* Generated by build.js. Do not edit this file, edit build.js instead. */
:root {
    --bg: #0B0B0B; --surface: #131313; --border: #1E1E1E; --border-mid: #2A2A2A;
    --text-primary: #EDEAE3; --text-read: #B9B6AE; --text-secondary: #5C5C5C; --text-mid: #888880;
    --accent: #A07840; --accent-light: #C09558;
    --font-display: 'Cormorant Garamond', Georgia, serif;
    --font-body: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
    --max-w: 1160px;
}
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
html { scroll-behavior: smooth; }
body {
    background: var(--bg); color: var(--text-primary);
    font-family: var(--font-body); font-weight: 300; font-size: 16px; line-height: 1.75;
    -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; overflow-x: hidden;
}
a { color: inherit; text-decoration: none; }

nav {
    position: fixed; top: 0; left: 0; right: 0; z-index: 100;
    padding: 1.4rem 2.5rem; display: flex; justify-content: space-between; align-items: center;
    background: rgba(11, 11, 11, 0); transition: background 0.3s ease;
}
nav.scrolled { background: rgba(11, 11, 11, 0.96); }
.nav-name { font-weight: 500; font-size: 0.8rem; letter-spacing: 0.18em; text-transform: uppercase; color: var(--text-primary); opacity: 0.9; }
.nav-links { display: flex; gap: 2.25rem; list-style: none; }
.nav-links a { font-size: 0.72rem; font-weight: 400; letter-spacing: 0.1em; text-transform: uppercase; color: var(--text-secondary); transition: color 0.2s; }
.nav-links a:hover, .nav-links a.active { color: var(--text-primary); }
.nav-home { display: none; }

.page { padding: 9rem 2.5rem 7rem; min-height: 100vh; }
.page.enter { animation: fadeUp 0.6s ease both; }
.wrap { margin: 0 auto; }
.wrap--list { max-width: 880px; }
.wrap--read { max-width: 680px; }

.section-eyebrow { display: block; font-size: 0.65rem; font-weight: 500; letter-spacing: 0.32em; text-transform: uppercase; color: var(--accent); margin-bottom: 1rem; }
.burn-rule { display: block; width: 48px; height: 1px; background: var(--accent); margin-bottom: 3rem; }

.list-headline { font-family: var(--font-display); font-weight: 400; font-size: clamp(1.8rem, 3.5vw, 2.75rem); line-height: 1.2; letter-spacing: -0.01em; max-width: 680px; margin-bottom: 4rem; }
.empty { color: var(--text-mid); }
.essay-list { list-style: none; border-top: 1px solid var(--border); }
.essay-row { display: grid; grid-template-columns: 120px 1fr 24px; gap: 2rem; align-items: baseline; padding: 1.9rem 0; border-bottom: 1px solid var(--border); }
.row-date { font-size: 0.66rem; letter-spacing: 0.18em; text-transform: uppercase; color: var(--text-secondary); }
.row-tag { display: block; font-size: 0.6rem; letter-spacing: 0.22em; text-transform: uppercase; color: var(--accent); margin-bottom: 0.5rem; }
.row-title { display: block; font-family: var(--font-display); font-weight: 400; font-size: 1.65rem; line-height: 1.2; color: var(--text-primary); transition: color 0.2s; }
.row-sub { display: block; margin-top: 0.5rem; font-size: 0.9rem; line-height: 1.65; color: var(--text-mid); }
.row-arrow { color: var(--accent); opacity: 0; transform: translateX(-6px); transition: opacity 0.2s, transform 0.2s; }
.essay-row:hover .row-title, .essay-row:focus-visible .row-title { color: var(--accent-light); }
.essay-row:hover .row-arrow, .essay-row:focus-visible .row-arrow { opacity: 1; transform: none; }

.back-link { display: inline-block; font-size: 0.68rem; letter-spacing: 0.16em; text-transform: uppercase; color: var(--text-secondary); transition: color 0.2s; }
.back-link:hover { color: var(--text-primary); }
.back-link--top { margin-bottom: 3.5rem; }
.read-title { font-family: var(--font-display); font-weight: 400; font-size: clamp(2.1rem, 5vw, 3.5rem); line-height: 1.1; letter-spacing: -0.01em; margin-bottom: 1.1rem; }
.read-sub { font-family: var(--font-display); font-style: italic; font-weight: 400; font-size: clamp(1.15rem, 2.2vw, 1.4rem); line-height: 1.4; color: var(--text-mid); margin-bottom: 1.75rem; }
.read-meta { font-size: 0.66rem; letter-spacing: 0.18em; text-transform: uppercase; color: var(--text-secondary); padding-bottom: 2.5rem; border-bottom: 1px solid var(--border); margin-bottom: 3rem; }
.read-body p { font-size: 1.05rem; line-height: 1.95; color: var(--text-read); margin-bottom: 1.6rem; }
.read-body h3 { font-family: var(--font-display); font-weight: 400; font-size: 1.6rem; line-height: 1.25; color: var(--text-primary); margin: 3rem 0 1.1rem; }
.read-title, .read-sub, .read-body p, .read-body h3, .row-title, .row-sub, .pn-title { overflow-wrap: anywhere; }
.read-end { margin-top: 4.5rem; padding-top: 2.25rem; border-top: 1px solid var(--border); }
.pn-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 2rem; margin-bottom: 3rem; }
.pn { display: block; }
.pn--prev { grid-column: 1; }
.pn--next { grid-column: 2; text-align: right; }
.pn-label { display: block; font-size: 0.6rem; letter-spacing: 0.22em; text-transform: uppercase; color: var(--accent); margin-bottom: 0.4rem; }
.pn-title { display: block; font-family: var(--font-display); font-size: 1.25rem; line-height: 1.3; color: var(--text-primary); transition: color 0.2s; }
.pn:hover .pn-title { color: var(--accent-light); }

footer { border-top: 1px solid var(--border); padding: 2.75rem 2.5rem; }
.footer-inner { max-width: var(--max-w); margin: 0 auto; display: flex; justify-content: space-between; align-items: flex-start; gap: 2rem; }
.footer-copy { font-size: 0.72rem; color: var(--text-secondary); }
.footer-links { display: flex; gap: 1.75rem; flex-shrink: 0; }
.footer-links a { font-size: 0.68rem; letter-spacing: 0.1em; text-transform: uppercase; color: var(--text-secondary); transition: color 0.2s; }
.footer-links a:hover { color: var(--text-primary); }

@keyframes fadeUp { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }

@media (max-width: 900px) {
    .footer-inner { flex-direction: column; }
    .footer-links { flex-wrap: wrap; gap: 1rem; }
}
@media (max-width: 640px) {
    nav { padding: 1rem 1.5rem; }
    .nav-links li { display: none; }
    .nav-links li.nav-home { display: list-item; }
    .page { padding: 7rem 1.5rem 5rem; }
    .essay-row { grid-template-columns: 1fr; gap: 0.6rem; padding: 1.6rem 0; }
    .row-arrow { display: none; }
    .row-title { font-size: 1.45rem; }
    .pn-grid { grid-template-columns: 1fr; }
    .pn--prev, .pn--next { grid-column: 1; text-align: left; }
    footer { padding: 2.5rem 1.5rem; }
}
@media (prefers-reduced-motion: reduce) {
    html { scroll-behavior: auto; }
    .page.enter { animation: none; }
    .row-arrow { transition: none; }
}
`;

/* ---------------------------------------------------------------------
   BUILD
   --------------------------------------------------------------------- */
const essays = loadEssays();

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

fs.writeFileSync(path.join(OUT_DIR, 'essays.css'), CSS);
fs.writeFileSync(path.join(OUT_DIR, 'index.html'), listPage(essays));

essays.forEach((e, i) => {
    const dir = path.join(OUT_DIR, e.slug);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), essayPage(e, essays[i + 1], essays[i - 1]));
});

fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), sitemap(essays));

console.log(`Essay build finished: ${essays.length} essay page${essays.length === 1 ? '' : 's'} created.`);
