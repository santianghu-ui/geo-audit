import dns from 'node:dns/promises';
import net from 'node:net';

const MAX_FETCH_BYTES = 1_500_000;
const FETCH_TIMEOUT_MS = 8_000;
const MAX_CRAWL_PAGES = 4;
const MAX_ASSET_CHARS = 250_000;

const STOPWORDS = new Set([
  'a', 'about', 'above', 'across', 'after', 'again', 'against', 'all', 'almost', 'alone', 'along',
  'already', 'also', 'although', 'always', 'am', 'among', 'an', 'and', 'another', 'any', 'anyone',
  'anything', 'anywhere', 'are', 'around', 'as', 'at', 'back', 'be', 'became', 'because', 'become',
  'becomes', 'been', 'before', 'behind', 'being', 'below', 'between', 'both', 'but', 'by', 'can',
  'cannot', 'click', 'close', 'com', 'company', 'contact', 'continue', 'cookie', 'cookies',
  'copyright', 'could', 'day', 'days', 'did', 'do', 'does', 'doing', 'done', 'down', 'during',
  'each', 'either', 'else', 'email', 'end', 'enough', 'even', 'ever', 'every', 'everyone',
  'everything', 'few', 'find', 'first', 'follow', 'footer', 'for', 'free', 'from', 'full', 'get',
  'getting', 'give', 'go', 'going', 'good', 'got', 'great', 'had', 'has', 'have', 'having', 'he',
  'header', 'hello', 'help', 'her', 'here', 'hers', 'herself', 'high', 'him', 'himself', 'his',
  'home', 'homepage', 'how', 'however', 'http', 'https', 'i', 'if', 'in', 'inc', 'include',
  'includes', 'including', 'info', 'into', 'is', 'it', 'its', 'itself', 'join', 'just', 'keep',
  'know', 'large', 'last', 'later', 'latest', 'learn', 'least', 'left', 'less', 'let', 'like',
  'link', 'links', 'list', 'little', 'llc', 'log', 'login', 'logout', 'long', 'look', 'ltd',
  'made', 'main', 'make', 'makes', 'making', 'many', 'may', 'me', 'menu', 'might', 'more', 'most',
  'move', 'much', 'must', 'my', 'myself', 'name', 'nav', 'navigation', 'need', 'needs', 'never',
  'new', 'news', 'newsletter', 'next', 'no', 'non', 'none', 'nor', 'not', 'nothing', 'now', 'of',
  'off', 'often', 'ok', 'on', 'once', 'one', 'only', 'open', 'or', 'order', 'org', 'other',
  'others', 'our', 'ours', 'ourselves', 'out', 'over', 'own', 'page', 'pages', 'part', 'per',
  'please', 'policy', 'post', 'posts', 'press', 'prev', 'previous', 'privacy', 'put', 'read',
  'ready', 'really', 'register', 'related', 'reserved', 'right', 'rights', 'same', 'save', 'say',
  'search', 'see', 'send', 'set', 'several', 'share', 'she', 'should', 'show', 'sign', 'signin',
  'signup', 'since', 'site', 'sitemap', 'skip', 'small', 'so', 'some', 'someone', 'something',
  'soon', 'start', 'started', 'still', 'subscribe', 'such', 'support', 'take', 'team', 'tell',
  'terms', 'than', 'thank', 'thanks', 'that', 'the', 'their', 'theirs', 'them', 'themselves',
  'then', 'there', 'therefore', 'these', 'they', 'thing', 'things', 'think', 'this', 'those',
  'though', 'through', 'time', 'times', 'to', 'today', 'together', 'too', 'top', 'toward', 'try',
  'turn', 'two', 'under', 'until', 'up', 'upon', 'us', 'use', 'used', 'user', 'users', 'using',
  'very', 'via', 'view', 'visit', 'want', 'was', 'way', 'ways', 'we', 'web', 'website', 'welcome',
  'well', 'were', 'what', 'whatever', 'when', 'where', 'whether', 'which', 'while', 'who', 'whole',
  'whom', 'whose', 'why', 'will', 'with', 'within', 'without', 'work', 'works', 'world', 'would',
  'www', 'year', 'years', 'yes', 'yet', 'you', 'your', 'yours', 'yourself',
]);

const BOILERPLATE_PHRASES = new Set([
  'all rights reserved',
  'privacy policy',
  'terms of service',
  'terms of use',
  'cookie policy',
  'accept cookies',
  'skip to content',
  'skip to main content',
  'learn more',
  'read more',
  'get started',
  'book a demo',
  'request a demo',
  'contact sales',
  'contact us',
  'sign in',
  'sign up',
  'log in',
  'table of contents',
  'back to top',
]);

const HIGH_VALUE_PATH_HINTS = [
  'product',
  'products',
  'feature',
  'features',
  'solution',
  'solutions',
  'platform',
  'pricing',
  'use-case',
  'use-cases',
  'why',
  'about',
  'enterprise',
  'security',
  'docs',
  'integrations',
];

const TRANSACTIONAL_MARKERS = [
  'pricing', 'price', 'cost', 'plan', 'plans', 'buy', 'enterprise', 'soc2', 'soc 2', 'hipaa',
  'gdpr', 'iso', 'compliance', 'compliant', 'managed', 'hosted', 'cloud', 'demo', 'trial',
  'quote', 'deployment', 'dedicated', 'sla',
];

const COMMERCIAL_MARKERS = [
  'best', 'top', 'compare', 'comparison', 'vs', 'versus', 'alternative', 'alternatives',
  'platform', 'software', 'tool', 'tools', 'solution', 'solutions', 'provider', 'vendor',
  'service', 'services', 'engine', 'database', 'api', 'sdk', 'analytics', 'automation',
  'monitoring', 'observability', 'crm', 'erp', 'cms', 'infrastructure', 'suite', 'app',
];

const INFORMATIONAL_MARKERS = [
  'how', 'what', 'why', 'guide', 'guides', 'tutorial', 'architecture', 'benchmark', 'benchmarks',
  'strategy', 'optimization', 'best practices', 'overview', 'explained', 'metrics', 'workflow',
  'framework', 'playbook', 'patterns', 'research', 'report', 'insights',
];

const CLUSTER_RULES = [
  { cluster: 'pricing', markers: ['pricing', 'price', 'cost', 'plan', 'plans', 'roi', 'billing'] },
  {
    cluster: 'security-compliance',
    markers: ['security', 'soc2', 'soc 2', 'hipaa', 'gdpr', 'compliance', 'compliant', 'encryption', 'rbac', 'sso', 'audit'],
  },
  {
    cluster: 'integrations-api',
    markers: ['api', 'sdk', 'webhook', 'integration', 'integrations', 'connector', 'connectors', 'cli', 'plugin'],
  },
  {
    cluster: 'comparisons',
    markers: ['vs', 'versus', 'compare', 'comparison', 'alternative', 'alternatives', 'benchmark', 'migrate'],
  },
  {
    cluster: 'performance-scale',
    markers: ['latency', 'scale', 'scalable', 'real-time', 'realtime', 'speed', 'throughput', 'indexing', 'performance', 'fast'],
  },
  {
    cluster: 'architecture-tech',
    markers: ['architecture', 'pipeline', 'rag', 'vector', 'embedding', 'semantic', 'hybrid', 'search', 'model', 'llm', 'ai', 'agent', 'workflow'],
  },
  {
    cluster: 'analytics-insights',
    markers: ['analytics', 'observability', 'monitoring', 'metrics', 'dashboard', 'reporting', 'insights', 'tracking', 'visibility'],
  },
];

function isPrivateOrReservedIpv4(ip) {
  const parts = ip.split('.').map((p) => Number.parseInt(p, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // Multicast / reserved
  return false;
}

function isPrivateOrReservedIp(ip) {
  if (net.isIPv4(ip)) return isPrivateOrReservedIpv4(ip);
  if (net.isIPv6(ip)) {
    const normalized = ip.toLowerCase();
    if (normalized === '::1' || normalized === '::') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA
    if (normalized.startsWith('fe80:')) return true; // Link-local
    if (normalized.startsWith('::ffff:')) {
      const mapped = normalized.slice(7);
      if (net.isIPv4(mapped)) return isPrivateOrReservedIpv4(mapped);
    }
    return false;
  }
  return true;
}

export async function normalizeAndValidateUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed;
  try {
    parsed = new URL(withScheme);
  } catch {
    throw new Error(`Invalid website URL: "${trimmed}"`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are supported.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Local or internal hostnames cannot be crawled.');
  }
  if (net.isIP(hostname) && isPrivateOrReservedIp(hostname)) {
    throw new Error('Private or reserved IP addresses cannot be crawled.');
  }
  try {
    const addresses = await dns.lookup(hostname, { all: true });
    if (!addresses.length || addresses.some((entry) => isPrivateOrReservedIp(entry.address))) {
      throw new Error('Target hostname resolves to a restricted network address.');
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('restricted')) throw err;
    throw new Error(`Could not resolve hostname "${hostname}".`);
  }
  parsed.hash = '';
  return parsed;
}

async function safeFetchHtml(urlObj) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(urlObj.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'GEOAuditStudioBot/1.0 (+https://github.com/santianghu-ui/geo-audit)',
        Accept: 'text/html,application/xhtml+xml,text/plain;q=0.8',
      },
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} fetching ${urlObj.hostname}`);
    }
    // Validate post-redirect destination hostname as well
    if (response.url) {
      await normalizeAndValidateUrl(response.url);
    }
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (
      contentType &&
      !contentType.includes('text/html') &&
      !contentType.includes('application/xhtml') &&
      !contentType.includes('text/plain') &&
      !contentType.includes('application/xml') &&
      !contentType.includes('text/xml')
    ) {
      throw new Error(`Unsupported content type "${contentType}" at ${urlObj.toString()}`);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      return { url: response.url || urlObj.toString(), html: '' };
    }
    const chunks = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_FETCH_BYTES) {
        chunks.push(value.subarray(0, Math.max(0, value.byteLength - (total - MAX_FETCH_BYTES))));
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
    const buffer = Buffer.concat(chunks);
    return {
      url: response.url || urlObj.toString(),
      html: buffer.toString('utf-8'),
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`Timed out fetching ${urlObj.toString()}`);
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

function decodeHtmlEntities(text) {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, code) => {
      const num = Number.parseInt(code, 10);
      return num >= 32 && num <= 126 ? String.fromCharCode(num) : ' ';
    })
    .replace(/&[a-z]+;/gi, ' ');
}

function stripTags(html) {
  return decodeHtmlEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style|noscript|svg|iframe|template)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMetaContent(html, attrName, attrValue) {
  const re1 = new RegExp(
    `<meta[^>]*\\b${attrName}=["']${attrValue}["'][^>]*\\bcontent=["']([^"']+)["'][^>]*>`,
    'i'
  );
  const re2 = new RegExp(
    `<meta[^>]*\\bcontent=["']([^"']+)["'][^>]*\\b${attrName}=["']${attrValue}["'][^>]*>`,
    'i'
  );
  const match = html.match(re1) || html.match(re2);
  return match ? decodeHtmlEntities(match[1]).trim() : '';
}

function extractTagMatches(html, tagName) {
  const re = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'gi');
  const results = [];
  let match;
  while ((match = re.exec(html)) !== null) {
    const cleaned = stripTags(match[1]);
    if (cleaned) results.push(cleaned);
  }
  return results;
}

function extractJsonLdSignals(html) {
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  const texts = [];
  let brandName = '';
  let match;
  while ((match = re.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1].trim());
      const nodes = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.['@graph'])
          ? parsed['@graph']
          : [parsed];
      for (const node of nodes) {
        if (!node || typeof node !== 'object') continue;
        const typeStr = String(node['@type'] || '').toLowerCase();
        if (!brandName && (typeStr.includes('organization') || typeStr.includes('website') || typeStr.includes('software'))) {
          if (typeof node.name === 'string' && node.name.trim().length <= 60) {
            brandName = node.name.trim();
          }
        }
        for (const field of ['name', 'headline', 'description', 'applicationCategory', 'keywords']) {
          const val = node[field];
          if (typeof val === 'string' && val.trim()) texts.push(val.trim());
          else if (Array.isArray(val)) {
            for (const entry of val) {
              if (typeof entry === 'string' && entry.trim()) texts.push(entry.trim());
            }
          }
        }
        if (Array.isArray(node.featureList)) {
          for (const feat of node.featureList) {
            if (typeof feat === 'string' && feat.trim()) texts.push(feat.trim());
          }
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }
  return { texts, brandName };
}

function extractInternalLinks(html, baseUrl) {
  const re = /<a\b[^>]*\bhref=["']([^"'#]+)["'][^>]*>/gi;
  const scored = new Map();
  let match;
  while ((match = re.exec(html)) !== null) {
    const rawHref = match[1].trim();
    if (!rawHref || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:') || rawHref.startsWith('javascript:')) {
      continue;
    }
    let resolved;
    try {
      resolved = new URL(rawHref, baseUrl);
    } catch {
      continue;
    }
    if (resolved.hostname.toLowerCase() !== baseUrl.hostname.toLowerCase()) continue;
    if (resolved.pathname === '/' || resolved.pathname === baseUrl.pathname) continue;
    if (/\.(png|jpg|jpeg|gif|svg|webp|ico|css|js|pdf|zip|mp4|woff2?)$/i.test(resolved.pathname)) {
      continue;
    }
    resolved.search = '';
    resolved.hash = '';
    const hrefKey = resolved.toString();
    const pathLower = resolved.pathname.toLowerCase();
    const depth = pathLower.split('/').filter(Boolean).length;
    if (depth > 3) continue;

    let priority = depth === 1 ? 3 : 1;
    for (const hint of HIGH_VALUE_PATH_HINTS) {
      if (pathLower.includes(hint)) priority += 5;
    }
    if (!scored.has(hrefKey) || scored.get(hrefKey) < priority) {
      scored.set(hrefKey, priority);
    }
  }
  return [...scored.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_CRAWL_PAGES - 1)
    .map(([u]) => new URL(u));
}

function extractZonesFromHtml(html, sourceLabel) {
  const zones = [];
  const title = extractTagMatches(html, 'title')[0] || '';
  const ogTitle = extractMetaContent(html, 'property', 'og:title');
  const ogSiteName = extractMetaContent(html, 'property', 'og:site_name');
  const metaDesc =
    extractMetaContent(html, 'name', 'description') ||
    extractMetaContent(html, 'property', 'og:description');
  const metaKeywords = extractMetaContent(html, 'name', 'keywords');
  const jsonLd = extractJsonLdSignals(html);

  if (title) zones.push({ text: title, weight: 5.0, source: sourceLabel, zone: 'title' });
  if (ogTitle && ogTitle !== title) {
    zones.push({ text: ogTitle, weight: 4.5, source: sourceLabel, zone: 'og:title' });
  }
  if (metaDesc) zones.push({ text: metaDesc, weight: 4.2, source: sourceLabel, zone: 'meta' });
  if (metaKeywords) {
    for (const kw of metaKeywords.split(',')) {
      if (kw.trim()) zones.push({ text: kw.trim(), weight: 4.5, source: sourceLabel, zone: 'meta-keywords' });
    }
  }
  for (const ldText of jsonLd.texts) {
    zones.push({ text: ldText, weight: 4.0, source: sourceLabel, zone: 'schema' });
  }
  for (const h1 of extractTagMatches(html, 'h1').slice(0, 8)) {
    zones.push({ text: h1, weight: 4.5, source: sourceLabel, zone: 'h1' });
  }
  for (const h2 of extractTagMatches(html, 'h2').slice(0, 20)) {
    zones.push({ text: h2, weight: 3.2, source: sourceLabel, zone: 'h2' });
  }
  for (const h3 of extractTagMatches(html, 'h3').slice(0, 30)) {
    zones.push({ text: h3, weight: 2.2, source: sourceLabel, zone: 'h3' });
  }

  // Body paragraphs & list items
  const cleanedHtml = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|header|footer|nav)[^>]*>[\s\S]*?<\/\1>/gi, ' ');
  const bodyBlocks = [
    ...extractTagMatches(cleanedHtml, 'p'),
    ...extractTagMatches(cleanedHtml, 'li'),
  ].slice(0, 120);

  if (bodyBlocks.length) {
    for (const block of bodyBlocks) {
      if (block.length >= 12) {
        zones.push({ text: block, weight: 1.0, source: sourceLabel, zone: 'body' });
      }
    }
  } else {
    const fallbackBody = stripTags(cleanedHtml).slice(0, 40_000);
    if (fallbackBody) {
      zones.push({ text: fallbackBody, weight: 1.0, source: sourceLabel, zone: 'body' });
    }
  }

  let detectedBrand = ogSiteName || jsonLd.brandName || '';
  if (!detectedBrand && title) {
    const segments = title.split(/\s+[|\-–—:]\s+/).map((s) => s.trim()).filter(Boolean);
    if (segments.length > 1) {
      const candidate = segments[0].length <= segments[segments.length - 1].length
        ? segments[0]
        : segments[segments.length - 1];
      if (candidate.length >= 2 && candidate.length <= 40) detectedBrand = candidate;
    }
  }

  return { zones, title, detectedBrand };
}

function extractZonesFromAsset(name, content) {
  const safeContent = String(content || '').slice(0, MAX_ASSET_CHARS);
  const lowerName = String(name || 'asset').toLowerCase();
  const sourceLabel = `asset:${name || 'pasted-copy'}`;

  if (lowerName.endsWith('.html') || lowerName.endsWith('.htm')) {
    return extractZonesFromHtml(safeContent, sourceLabel).zones;
  }

  if (lowerName.endsWith('.json')) {
    try {
      const parsed = JSON.parse(safeContent);
      const strings = [];
      const walk = (node, depth = 0) => {
        if (depth > 6 || strings.length > 300) return;
        if (typeof node === 'string' && node.trim().length >= 3) {
          strings.push(node.trim());
        } else if (Array.isArray(node)) {
          for (const item of node) walk(item, depth + 1);
        } else if (node && typeof node === 'object') {
          for (const val of Object.values(node)) walk(val, depth + 1);
        }
      };
      walk(parsed);
      return strings.map((text) => ({ text, weight: 2.0, source: sourceLabel, zone: 'json' }));
    } catch {
      // Fall through to plain text parsing
    }
  }

  // Markdown / Plain text / CSV / XML
  const zones = [];
  const lines = safeContent.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const weight = level === 1 ? 4.5 : level === 2 ? 3.2 : 2.4;
      zones.push({ text: headingMatch[2].trim(), weight, source: sourceLabel, zone: `md-h${level}` });
    } else if (/^[-*•]\s+/.test(line)) {
      zones.push({ text: line.replace(/^[-*•]\s+/, '').trim(), weight: 1.8, source: sourceLabel, zone: 'bullet' });
    } else {
      zones.push({ text: line, weight: 1.2, source: sourceLabel, zone: 'text' });
    }
  }
  return zones;
}

function tokenizeSegment(segment) {
  const matches = segment.toLowerCase().match(/[a-z0-9][a-z0-9+#.-]*[a-z0-9+#]|[a-z0-9]{2,}/g);
  if (!matches) return [];
  return matches
    .map((tok) => tok.replace(/^[.-]+|[.-]+$/g, ''))
    .filter((tok) => tok.length >= 2 && tok.length <= 32 && !/^\d+$/.test(tok));
}

function isGoodPhrase(tokens) {
  if (!tokens.length) return false;
  const first = tokens[0];
  const last = tokens[tokens.length - 1];
  if (STOPWORDS.has(first) || STOPWORDS.has(last)) return false;

  const contentWords = tokens.filter((t) => !STOPWORDS.has(t));
  if (tokens.length === 1) {
    // Allow only strong domain terms/acronyms or hyphenated technical terms as 1-grams
    return first.length >= 5 && !STOPWORDS.has(first) && /[a-z]/.test(first);
  }
  if (contentWords.length < 2) return false;

  const phrase = tokens.join(' ');
  if (phrase.length < 6 || phrase.length > 60) return false;
  if (BOILERPLATE_PHRASES.has(phrase)) return false;
  if (/^\d[\d\s.-]*$/.test(phrase)) return false;
  return true;
}

function inferIntent(phrase, brandLower) {
  const lower = phrase.toLowerCase();
  if (brandLower && brandLower.length >= 3 && lower.includes(brandLower)) {
    return 'navigational';
  }
  if (TRANSACTIONAL_MARKERS.some((m) => lower.includes(m))) {
    return 'transactional';
  }
  if (INFORMATIONAL_MARKERS.some((m) => lower.includes(m))) {
    return 'informational';
  }
  if (COMMERCIAL_MARKERS.some((m) => lower.includes(m))) {
    return 'commercial';
  }
  return 'commercial';
}

function inferCluster(phrase) {
  const lower = phrase.toLowerCase();
  for (const rule of CLUSTER_RULES) {
    if (rule.markers.some((m) => lower.includes(m))) {
      return rule.cluster;
    }
  }
  return 'core-product';
}

function estimateMonthlyVolume(relevanceScore, intent, tokenCount) {
  const intentMultiplier =
    intent === 'commercial' ? 1.25 : intent === 'informational' ? 1.1 : intent === 'transactional' ? 0.85 : 0.7;
  const specificityFactor = tokenCount === 2 ? 1.2 : tokenCount === 3 ? 0.95 : 0.7;
  const raw = (400 + relevanceScore * 55) * intentMultiplier * specificityFactor;
  return Math.max(200, Math.round(raw / 100) * 100);
}

export async function extractKeywordsFromSources({
  websiteUrl = '',
  crawlInternalPages = true,
  assets = [],
  pastedText = '',
  clientBrand = '',
  maxKeywords = 20,
}) {
  const clampedMax = Math.max(5, Math.min(50, Number.parseInt(String(maxKeywords), 10) || 20));
  const zones = [];
  const crawledPages = [];
  const crawlWarnings = [];
  let detectedBrand = String(clientBrand || '').trim();

  // 1. Fetch and parse client website (+ optional shallow internal crawl)
  if (String(websiteUrl || '').trim()) {
    const entryUrl = await normalizeAndValidateUrl(websiteUrl);
    if (entryUrl) {
      const rootPage = await safeFetchHtml(entryUrl);
      const rootParsed = extractZonesFromHtml(rootPage.html, `website:${entryUrl.pathname || '/'}`);
      zones.push(...rootParsed.zones);
      crawledPages.push({
        url: rootPage.url,
        title: rootParsed.title || entryUrl.hostname,
      });
      if (!detectedBrand) {
        detectedBrand =
          rootParsed.detectedBrand ||
          entryUrl.hostname.replace(/^www\./, '').split('.')[0];
      }

      if (crawlInternalPages) {
        const internalUrls = extractInternalLinks(rootPage.html, new URL(rootPage.url));
        const subResults = await Promise.allSettled(
          internalUrls.map(async (subUrl) => {
            await normalizeAndValidateUrl(subUrl.toString());
            const page = await safeFetchHtml(subUrl);
            const parsed = extractZonesFromHtml(page.html, `website:${subUrl.pathname}`);
            return { page, parsed };
          })
        );
        for (let i = 0; i < subResults.length; i += 1) {
          const res = subResults[i];
          if (res.status === 'fulfilled') {
            zones.push(...res.value.parsed.zones);
            crawledPages.push({
              url: res.value.page.url,
              title: res.value.parsed.title || internalUrls[i].pathname,
            });
          } else {
            crawlWarnings.push(`Skipped ${internalUrls[i].pathname}: ${res.reason?.message || 'fetch error'}`);
          }
        }
      }
    }
  }

  // 2. Parse uploaded client assets & pasted marketing copy
  const analyzedAssets = [];
  if (Array.isArray(assets)) {
    for (const asset of assets.slice(0, 10)) {
      const name = String(asset?.name || 'asset.txt').slice(0, 120);
      const content = String(asset?.content || '');
      if (!content.trim()) continue;
      const assetZones = extractZonesFromAsset(name, content);
      zones.push(...assetZones);
      analyzedAssets.push(name);
    }
  }

  if (String(pastedText || '').trim()) {
    zones.push(...extractZonesFromAsset('pasted-brief', pastedText));
    analyzedAssets.push('pasted-brief');
  }

  if (!zones.length) {
    throw new Error('Provide a client website URL, upload at least one asset file, or paste brand copy.');
  }

  // 3. Score multi-word candidate phrases across weighted zones
  const candidates = new Map();

  for (const zone of zones) {
    const segments = zone.text
      .split(/[.!?;:\n\r|•—–()[\]{}]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 4);

    for (const segment of segments) {
      const tokens = tokenizeSegment(segment);
      if (!tokens.length) continue;

      const seenInSegment = new Set();
      for (let n = 2; n <= 4; n += 1) {
        if (tokens.length < n) continue;
        for (let i = 0; i <= tokens.length - n; i += 1) {
          const slice = tokens.slice(i, i + n);
          if (!isGoodPhrase(slice)) continue;
          const phrase = slice.join(' ');
          if (seenInSegment.has(phrase)) continue;
          seenInSegment.add(phrase);

          const lengthBonus = n === 2 ? 1.25 : n === 3 ? 1.35 : 1.1;
          const contribution = zone.weight * lengthBonus;
          let entry = candidates.get(phrase);
          if (!entry) {
            entry = {
              phrase,
              tokenCount: n,
              score: 0,
              occurrences: 0,
              sources: new Set(),
              zones: new Set(),
              sampleContext: segment.slice(0, 140),
            };
            candidates.set(phrase, entry);
          }
          entry.score += contribution;
          entry.occurrences += 1;
          entry.sources.add(zone.source);
          entry.zones.add(zone.zone);
          if (zone.weight >= 3 && entry.sampleContext.length < segment.length) {
            entry.sampleContext = segment.slice(0, 140);
          }
        }
      }
    }
  }

  // Fallback to strong single keywords if the input text was very short
  if (candidates.size < 5) {
    for (const zone of zones) {
      const tokens = tokenizeSegment(zone.text);
      for (const tok of tokens) {
        if (!isGoodPhrase([tok])) continue;
        let entry = candidates.get(tok);
        if (!entry) {
          entry = {
            phrase: tok,
            tokenCount: 1,
            score: 0,
            occurrences: 0,
            sources: new Set(),
            zones: new Set(),
            sampleContext: zone.text.slice(0, 140),
          };
          candidates.set(tok, entry);
        }
        entry.score += zone.weight * 0.7;
        entry.occurrences += 1;
        entry.sources.add(zone.source);
        entry.zones.add(zone.zone);
      }
    }
  }

  // Cross-source authority multiplier & commercial relevance boost
  const ranked = [...candidates.values()].map((entry) => {
    const sourceBoost = 1 + Math.min(0.8, (entry.sources.size - 1) * 0.35);
    const hasHighSignalZone =
      entry.zones.has('title') ||
      entry.zones.has('h1') ||
      entry.zones.has('h2') ||
      entry.zones.has('meta') ||
      entry.zones.has('md-h1') ||
      entry.zones.has('schema');
    const zoneBoost = hasHighSignalZone ? 1.25 : 1.0;
    const totalScore = entry.score * sourceBoost * zoneBoost;
    return { ...entry, totalScore };
  });

  ranked.sort((a, b) => b.totalScore - a.totalScore);

  // Deduplicate overlapping sub-phrases (e.g., keep "enterprise vector database" over "vector database" if subsumed)
  const selected = [];
  for (const item of ranked) {
    if (selected.length >= clampedMax) break;
    const isRedundant = selected.some(
      (kept) =>
        (kept.phrase.includes(item.phrase) && kept.totalScore >= item.totalScore * 0.85) ||
        (item.phrase.includes(kept.phrase) && kept.totalScore >= item.totalScore * 1.15)
    );
    if (isRedundant) continue;
    selected.push(item);
  }

  const maxScore = selected[0]?.totalScore || 1;
  const brandLower = detectedBrand.toLowerCase();

  const keywords = selected.map((item) => {
    const relevanceScore = Math.max(
      15,
      Math.min(100, Math.round((item.totalScore / maxScore) * 100))
    );
    const intent = inferIntent(item.phrase, brandLower);
    const topicCluster = inferCluster(item.phrase);
    const monthlySearchVolume = estimateMonthlyVolume(relevanceScore, intent, item.tokenCount);
    return {
      keyword: item.phrase,
      intent,
      monthlySearchVolume,
      topicCluster,
      relevanceScore,
      occurrences: item.occurrences,
      sources: [...item.sources].slice(0, 4),
      sampleContext: item.sampleContext,
    };
  });

  return {
    detectedBrand: detectedBrand || null,
    crawledPages,
    analyzedAssets,
    warnings: crawlWarnings,
    keywords,
  };
}
