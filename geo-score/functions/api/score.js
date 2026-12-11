/**
 * POST /api/score  { url: "example.com/page" }
 * -> { score, items:[{name,passed,detail}], recommendations:[], meta:{status,ms,finalUrl} }
 *
 * 部署：Cloudflare Pages Function。必须和 index.html 一起 deploy，
 * 只传静态目录会把本文件删掉（直传是整包替换），接口就会变成 405。
 */

const UA = 'Mozilla/5.0 (compatible; GeoScoreBot/1.0; +https://en.gxccz.com/geo-score/)';
const FETCH_TIMEOUT = 12000;
const MAX_HTML = 1200000;

/* ---------- 14 项检查的权重，合计 100 ---------- */
const W = {
  load: 8, fast: 5, title: 10, desc: 10, canonical: 10, og: 6, jsonld: 10,
  h1: 6, h2: 2, faq: 8, words: 8, robots: 10, llms: 3, sitemap: 4,
};

const REC = {
  load: 'Check that the URL loads a real page and returns HTTP 200 before anything else.',
  fast: 'Speed up the page to respond in under 2 seconds.',
  title: 'Write a clear title tag of 30–60 characters that states what the page is about.',
  desc: 'Add a meta description of 120–160 characters summarising the page.',
  canonical: 'Add a canonical link tag so assistants know which URL is the original.',
  og: 'Add Open Graph tags (og:title, og:description) so assistants and social cards read the page correctly.',
  jsonld: 'Add JSON-LD structured data (Article, FAQPage or Product schema) so AI can parse the page.',
  h1: 'Use exactly one H1 heading that names the topic of the page.',
  h2: 'Break the content into sections with at least two H2 subheadings.',
  faq: 'Add a visible FAQ section of 3–5 questions, ideally with FAQPage markup.',
  words: 'Expand the page to at least 300 words of substantive, quotable text.',
  robots: 'Add a robots.txt that explicitly allows GPTBot, ClaudeBot and PerplexityBot.',
  llms: 'Add an /llms.txt with a short plain-text summary of the site for AI crawlers.',
  sitemap: 'Add a sitemap.xml so crawlers can discover every page.',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': '*',
      'cache-control': 'no-store',
    },
  });
}

function isPrivateHost(host) {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.local') || h === '0.0.0.0' || h === '::1') return true;
  if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  if (!/\D/.test(h.replace(/[.:]/g, '')) && h.indexOf('.') === -1) return true;
  return false;
}

/**
 * 用户可能输入：shtezheng.com / www.shtezheng.com / //shtezheng.com /
 * http://x.com / https://x.com/p?q=1
 * 返回按优先级尝试的完整 URL 列表。
 */
function candidates(raw) {
  let u = String(raw || '').trim().replace(/\s+/g, '');
  if (!u) return [];
  if (u.startsWith('//')) u = 'https:' + u;
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(u);
  if (hasScheme && !/^https?:\/\//i.test(u)) return [];

  const out = [];
  try {
    const p = new URL(hasScheme ? u : 'https://' + u);
    if (!p.hostname || p.hostname.indexOf('.') === -1) return [];
    if (isPrivateHost(p.hostname)) return [];
    out.push(p.href);
    // 没写协议：https 不通时退回 http（老站常见，http 会自动跳 https）
    if (!hasScheme) out.push(new URL('http://' + u).href);
  } catch (e) {
    return [];
  }
  return out;
}

async function get(url, init = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), FETCH_TIMEOUT);
  try {
    return await fetch(url, {
      redirect: 'follow',
      ...init,
      headers: { 'user-agent': UA, ...(init.headers || {}) },
      signal: ctl.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

function text(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function one(re, s, i = 1) {
  const m = re.exec(s);
  return m ? (m[i] || '').trim() : '';
}

function countRe(re, s) {
  const m = s.match(re);
  return m ? m.length : 0;
}

/* robots.txt：找出对 AI 爬虫整站封禁的规则 */
function aiBlocked(robots) {
  const bots = ['gptbot', 'claudebot', 'anthropic-ai', 'perplexitybot', 'google-extended', 'ccbot'];
  const groups = robots.split(/\r?\n\r?\n|(?=(?:^|\n)user-agent)/i);
  const blocked = [];
  for (const g of groups) {
    const lines = g.split(/\r?\n/).map((l) => l.replace(/#.*$/, '').trim()).filter(Boolean);
    const agents = [];
    let disallowAll = false;
    for (const line of lines) {
      const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line);
      if (!m) continue;
      const k = m[1].toLowerCase();
      const v = m[2].trim();
      if (k === 'user-agent') agents.push(v.toLowerCase());
      else if (k === 'disallow' && v === '/') disallowAll = true;
      else if (k === 'allow' && v === '/') disallowAll = false;
    }
    if (!disallowAll) continue;
    for (const a of agents) {
      if (bots.includes(a)) blocked.push(a);
      if (a === '*') bots.forEach((b) => blocked.push(b));
    }
  }
  return [...new Set(blocked)];
}

export async function onRequest(context) {
  const { request } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'POST, OPTIONS',
        'access-control-allow-headers': 'content-type',
      },
    });
  }
  if (request.method !== 'POST') {
    return json({ error: 'Use POST with a JSON body: { "url": "example.com" }' }, 405);
  }

  let payload = null;
  try {
    payload = await request.json();
  } catch (e) {
    return json({ error: 'Send a JSON body: { "url": "example.com" }' }, 400);
  }
  if (!payload || !payload.url) return json({ error: 'Please provide a URL to check.' }, 400);

  const urls = candidates(payload.url);
  if (!urls.length) {
    return json({ error: 'That URL does not look valid. Try something like example.com or https://example.com/page' }, 400);
  }

  /* ---------- 抓页面：https 失败再退 http ---------- */
  let resp = null;
  let finalUrl = urls[0];
  let lastErr = null;
  let ms = 0;

  for (const u of urls) {
    const t0 = Date.now();
    try {
      const r = await get(u);
      ms = Date.now() - t0;
      resp = r;
      finalUrl = r.url || u;
      break;
    } catch (e) {
      lastErr = e;
    }
  }
  if (!resp) {
    return json({ error: 'Could not reach that URL (' + (lastErr && lastErr.name === 'AbortError' ? 'timed out' : 'connection failed') + '). Check the address and try again.' }, 502);
  }

  let html = '';
  const ct = resp.headers.get('content-type') || '';
  if (ct.includes('text/html') || ct.includes('text/plain') || ct === '') {
    html = (await resp.text()).slice(0, MAX_HTML);
  }

  const origin = (() => {
    try { return new URL(finalUrl).origin; } catch (e) { return null; }
  })();

  /* ---------- 附属文件并行抓 ---------- */
  const [robotsTxt, llmsTxt, sitemapXml] = await Promise.all([
    origin ? get(origin + '/robots.txt').then((r) => (r.ok ? r.text() : null)).catch(() => null) : null,
    origin ? get(origin + '/llms.txt').then((r) => (r.ok ? r.text() : null)).catch(() => null) : null,
    origin ? get(origin + '/sitemap.xml').then((r) => (r.ok ? r.text() : null)).catch(() => null) : null,
  ]);

  const items = [];
  const push = (key, passed, detail) => items.push({ key, name: NAMES[key], passed, detail });

  /* 01 页面可访问 */
  const ok200 = resp.status === 200 && html.length > 0;
  push('load', ok200,
    ok200 ? 'HTTP 200 — page loaded fine.' : 'HTTP ' + resp.status + ' — the page did not return 200 OK.');

  /* 02 响应速度 */
  const fast = ms < 2000;
  push('fast', fast,
    fast ? 'Responded in ' + ms + ' ms.' : 'Responded in ' + ms + ' ms — aim for under 2 seconds.');

  /* 03 title */
  const title = one(/<title[^>]*>([\s\S]*?)<\/title>/i, html).replace(/\s+/g, ' ');
  if (!title) {
    push('title', false, 'No <title> tag found.');
  } else if (title.length < 30) {
    push('title', false, 'Title is only ' + title.length + ' characters — aim for 30–60.');
  } else if (title.length > 60) {
    push('title', false, 'Title is ' + title.length + ' characters — aim for 30–60.');
  } else {
    push('title', true, 'Title is ' + title.length + ' characters: “' + title + '”.');
  }

  /* 04 meta description */
  const descTag = /<meta[^>]+name=["']description["'][^>]*>/i.exec(html);
  const desc = descTag ? one(/content=["']([\s\S]*?)["']/i, descTag[0]) : '';
  if (!desc) {
    push('desc', false, 'No meta description found.');
  } else if (desc.length < 120) {
    push('desc', false, 'Meta description is only ' + desc.length + ' characters — aim for 120–160.');
  } else if (desc.length > 160) {
    push('desc', false, 'Meta description is ' + desc.length + ' characters — aim for 120–160.');
  } else {
    push('desc', true, 'Meta description is ' + desc.length + ' characters.');
  }

  /* 05 canonical */
  const canonTag = /<link[^>]+rel=["']canonical["'][^>]*>/i.exec(html);
  const canon = canonTag ? one(/href=["']([^"']+)["']/i, canonTag[0]) : '';
  push('canonical', !!canon, canon ? 'Canonical set to ' + canon + '.' : 'No canonical link tag found.');

  /* 06 Open Graph */
  const ogT = /<meta[^>]+property=["']og:title["'][^>]*>/i.test(html);
  const ogD = /<meta[^>]+property=["']og:description["'][^>]*>/i.test(html);
  push('og', ogT && ogD,
    ogT && ogD ? 'og:title and og:description both present.' : 'No Open Graph tags found.');

  /* 07 JSON-LD */
  const ldBlocks = html.match(/<script[^>]+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi) || [];
  push('jsonld', ldBlocks.length > 0,
    ldBlocks.length
      ? (ldBlocks.length > 1 ? ldBlocks.length + ' JSON-LD structured data blocks found.' : '1 JSON-LD structured data block found.')
      : 'No JSON-LD structured data found — add schema (e.g. Article, FAQPage, Product).');

  /* 08 H1 */
  const h1n = countRe(/<h1[\s>]/gi, html);
  if (h1n === 1) push('h1', true, 'Exactly one H1 heading.');
  else if (h1n === 0) push('h1', false, 'No H1 heading found — add one clear main heading.');
  else push('h1', false, h1n + ' H1 headings found — use exactly one.');

  /* 09 H2 */
  const h2n = countRe(/<h2[\s>]/gi, html);
  push('h2', h2n >= 2,
    h2n >= 2 ? h2n + ' H2 subheadings structure the page.' : 'No H2 subheadings — break the content into sections.');

  /* 10 FAQ */
  const hasFaqSchema = ldBlocks.some((b) => /"@type"\s*:\s*"FAQPage"/i.test(b));
  const body = text(html);
  const qMarks = countRe(/[?？]/g, body);
  const faqHeading = /(^|\n)\s*(FAQ|Frequently asked questions|Questions (?:and|&) answers|常见问题|问答)\s*($|\n)/i.test(
    (html.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi) || []).join('\n').replace(/<[^>]+>/g, '\n')
  );
  if (hasFaqSchema) {
    push('faq', true, 'FAQPage structured data found.');
  } else if (faqHeading && qMarks >= 2) {
    push('faq', true, 'Visible FAQ section with ' + qMarks + ' questions found.');
  } else {
    push('faq', false, 'No FAQ or Q&A content detected — add a short FAQ section to win citations.');
  }

  /* 11 正文字数 */
  const words = body.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  const enough = words >= 300;
  push('words', enough,
    enough
      ? 'About ' + words.toLocaleString('en-US') + ' words of body text — plenty to cite.'
      : 'Only about ' + words + ' words of body text — aim for 300+ so AI has substance to cite.');

  /* 12 robots.txt */
  if (robotsTxt === null) {
    push('robots', false, 'No robots.txt found — add one that explicitly allows AI crawlers.');
  } else {
    const blocked = aiBlocked(robotsTxt);
    push('robots', blocked.length === 0,
      blocked.length === 0
        ? 'No AI crawler (GPTBot, ClaudeBot, PerplexityBot, Google-Extended, CCBot) is blocked.'
        : 'Blocked in robots.txt: ' + blocked.join(', ') + '.');
  }

  /* 13 llms.txt */
  const hasLlms = !!llmsTxt && llmsTxt.trim().length > 20;
  push('llms', hasLlms,
    hasLlms ? 'llms.txt found — AI-friendly summary available.' : 'No llms.txt found — add one with a short summary of the site for AI crawlers.');

  /* 14 sitemap.xml */
  const sitemapOk = !!sitemapXml && /<(urlset|sitemapindex)[\s>]/i.test(sitemapXml);
  push('sitemap', sitemapOk,
    sitemapOk ? 'sitemap.xml found and looks valid.' : 'No valid sitemap.xml found — add one so crawlers discover all pages.');

  /* ---------- 计分 + 推荐 ---------- */
  let score = 0;
  for (const it of items) if (it.passed) score += W[it.key];

  const recommendations = items
    .filter((it) => !it.passed)
    .sort((a, b) => W[b.key] - W[a.key])
    .slice(0, 3)
    .map((it) => REC[it.key]);

  return json({
    score: Math.max(0, Math.min(100, score)),
    items: items.map(({ name, passed, detail }) => ({ name, passed, detail })),
    recommendations: recommendations.length ? recommendations : [
      'Nothing critical failing. Work on depth, freshness and more specific answers next.',
    ],
    meta: { status: resp.status, ms, finalUrl },
  });
}

const NAMES = {
  load: 'Page loads successfully (HTTP 200)',
  fast: 'Fast response (under 2 seconds)',
  title: 'Title tag present, 30–60 characters',
  desc: 'Meta description present, 120–160 chars',
  canonical: 'Canonical URL set',
  og: 'Open Graph tags (og:title + og:description)',
  jsonld: 'Structured data (JSON-LD)',
  h1: 'Exactly one H1 heading',
  h2: 'Clear H2 subheading structure (2+)',
  faq: 'FAQ / Q&A content present',
  words: 'Substantive body text (300+ words)',
  robots: 'robots.txt allows AI crawlers',
  llms: 'llms.txt present (AI-friendly summary)',
  sitemap: 'sitemap.xml present',
};
