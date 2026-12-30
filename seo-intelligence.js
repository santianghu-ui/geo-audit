import { normalizeAndValidateUrl } from './keyword-extractor.js';

const SHORT_TIMEOUT_MS = 5_000;
const USER_AGENT = 'GEOAuditStudioBot/1.2 (+https://github.com/santianghu-ui/geo-audit)';
const BROWSER_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const AI_CRAWLER_AGENTS = ['GPTBot', 'OAI-SearchBot', 'PerplexityBot', 'ClaudeBot', 'Google-Extended'];

async function fetchWithTimeout(url, { timeoutMs = SHORT_TIMEOUT_MS, headers = {}, method = 'GET' } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      method,
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'User-Agent': USER_AGENT, ...headers },
    });
  } finally {
    clearTimeout(timer);
  }
}

function slugifyBrand(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

function slugifyBrandHyphen(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .trim();
}

/**
 * Query Wikidata Open Knowledge Graph for a brand entity and its official website (P856).
 */
export async function lookupWikidataEntity(brandName, language = 'en') {
  const cleaned = String(brandName || '').trim();
  if (!cleaned) {
    return { brand: cleaned, found: false, qid: null, label: null, description: null, officialWebsite: null, wikidataUrl: null };
  }
  const lang = language.toLowerCase().startsWith('es') ? 'es' : 'en';
  const searchUrl = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(cleaned)}&language=${lang}&uselang=${lang}&format=json&limit=4`;

  try {
    const resp = await fetchWithTimeout(searchUrl, { timeoutMs: 4500 });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    const candidates = Array.isArray(data?.search) ? data.search : [];
    const cleanedLower = cleaned.toLowerCase();

    // Prefer exact or near-exact match that looks like a brand/org/product/place
    const best =
      candidates.find((c) => String(c.label || '').toLowerCase() === cleanedLower) ||
      candidates.find((c) => {
        const desc = String(c.description || '').toLowerCase();
        return (
          desc.includes('company') ||
          desc.includes('empresa') ||
          desc.includes('software') ||
          desc.includes('platform') ||
          desc.includes('brand') ||
          desc.includes('marca') ||
          desc.includes('service') ||
          desc.includes('organization')
        );
      }) ||
      candidates[0];

    if (!best?.id) {
      return {
        brand: cleaned,
        found: false,
        qid: null,
        label: null,
        description: null,
        officialWebsite: null,
        wikidataUrl: null,
      };
    }

    let officialWebsite = null;
    try {
      const claimsUrl = `https://www.wikidata.org/w/api.php?action=wbgetclaims&entity=${encodeURIComponent(best.id)}&property=P856&format=json`;
      const claimsResp = await fetchWithTimeout(claimsUrl, { timeoutMs: 3500 });
      if (claimsResp.ok) {
        const claimsData = await claimsResp.json();
        const p856 = claimsData?.claims?.P856;
        if (Array.isArray(p856) && p856[0]?.mainsnak?.datavalue?.value) {
          officialWebsite = String(p856[0].mainsnak.datavalue.value);
        }
      }
    } catch {
      // Optional claim lookup
    }

    return {
      brand: cleaned,
      found: true,
      qid: best.id,
      label: best.label || cleaned,
      description: best.description || null,
      officialWebsite,
      wikidataUrl: `https://www.wikidata.org/wiki/${best.id}`,
    };
  } catch {
    return {
      brand: cleaned,
      found: false,
      qid: null,
      label: null,
      description: null,
      officialWebsite: null,
      wikidataUrl: null,
    };
  }
}

/**
 * Probe candidate official URLs for a competitor and extract title + key internal links.
 */
async function probeLiveSiteSummary(rawUrl) {
  const validated = await normalizeAndValidateUrl(rawUrl);
  if (!validated) return null;
  const resp = await fetchWithTimeout(validated.toString(), {
    timeoutMs: 4500,
    headers: { Accept: 'text/html,application/xhtml+xml;q=0.9' },
  });
  if (!resp.ok) return null;
  const finalUrl = resp.url || validated.toString();
  await normalizeAndValidateUrl(finalUrl);
  const contentType = (resp.headers.get('content-type') || '').toLowerCase();
  if (contentType && !contentType.includes('text/html') && !contentType.includes('xhtml')) {
    return null;
  }

  const reader = resp.body?.getReader();
  let html = '';
  if (reader) {
    const chunks = [];
    let bytes = 0;
    while (bytes < 220_000) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      bytes += value.byteLength;
    }
    await reader.cancel().catch(() => {});
    html = Buffer.concat(chunks).toString('utf-8');
  }

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch
    ? titleMatch[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120)
    : new URL(finalUrl).hostname;

  const descMatch =
    html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]*content=["']([^"']+)["'][^>]*name=["']description["']/i);
  const description = descMatch ? descMatch[1].replace(/\s+/g, ' ').trim().slice(0, 200) : '';

  // Extract up to 4 notable internal links on the same host
  const origin = new URL(finalUrl);
  const linkRe = /<a\b[^>]*\bhref=["']([^"'#]+)["'][^>]*>/gi;
  const keyLinks = [];
  const seen = new Set();
  let m;
  while ((m = linkRe.exec(html)) !== null && keyLinks.length < 4) {
    try {
      const u = new URL(m[1].trim(), origin);
      if (u.hostname.replace(/^www\./, '') !== origin.hostname.replace(/^www\./, '')) continue;
      if (u.pathname === '/' || /\.(png|jpg|jpeg|svg|css|js|pdf|xml)$/i.test(u.pathname)) continue;
      if (/^\/(wp-|feed|login|signin|cart|privacy|terms)/i.test(u.pathname)) continue;
      u.search = '';
      u.hash = '';
      const str = u.toString();
      if (!seen.has(str)) {
        seen.add(str);
        keyLinks.push(str);
      }
    } catch {
      // ignore malformed href
    }
  }

  return {
    url: finalUrl,
    hostname: origin.hostname,
    title,
    description,
    keyLinks,
  };
}

const COMPETITOR_CATEGORY_RULES = [
  {
    regex: /\b(gymboree|little\s+gym|estimulaci[oó]n|early\s+childhood|beb[eé]s?|toddlers?|montessori|after\s*school|talleres?\s+infantil|clases?\s+para\s+niñ|desarrollo\s+infantil|motor\s+skills)\b/i,
    en: 'Early Childhood / Workshops',
    es: 'Estimulación y Talleres',
    indirectHint: true,
  },
  {
    regex: /\b(cumpleaños|fiestas?\s+infantil|birthday|party\s+venue|sal[oó]n\s+de\s+eventos?|celebraciones?)\b/i,
    en: 'Kids Birthday Venues',
    es: 'Fiestas y Cumpleaños',
    indirectHint: false,
  },
  {
    regex: /\b(playground|parque\s+infantil|trampol[ií]n|jump|play\s*space|juego\s+libre|indoor\s+play|diversi[oó]n\s+infantil)\b/i,
    en: 'Indoor Playground',
    es: 'Parque Infantil / Playground',
    indirectHint: false,
  },
  {
    regex: /\b(caf[eé]|cafeter[ií]a|coffee|bakery|restaurante\s+familiar|brunch|family\s+caf[eé])\b/i,
    en: 'Family Café',
    es: 'Café Familiar',
    indirectHint: true,
  },
  {
    regex: /\b(coworking|oficinas?|workspace|desk|meeting\s+room|salas?\s+de\s+reuni[oó]n)\b/i,
    en: 'Coworking & Offices',
    es: 'Coworking y Oficinas',
    indirectHint: false,
  },
  {
    regex: /\b(saas|software|cloud|api|platform|crm|analytics|fintech|payments?)\b/i,
    en: 'Software & SaaS',
    es: 'Software y SaaS',
    indirectHint: false,
  },
  {
    regex: /\b(cl[ií]nica|m[eé]dic|salud|odontolog|wellness|spa|terapia|health)\b/i,
    en: 'Healthcare & Wellness',
    es: 'Salud y Bienestar',
    indirectHint: false,
  },
  {
    regex: /\b(agencia|consultor|marketing|branding|seo|agency|consulting)\b/i,
    en: 'Agency & Consulting',
    es: 'Agencia y Consultoría',
    indirectHint: false,
  },
];

function inferCompetitorMeta({ name, title, description, language = 'en', businessCategories = [] }) {
  const isEs = String(language).toLowerCase().startsWith('es');
  const corpus = `${name || ''} ${title || ''} ${description || ''}`;
  const lowerCorpus = corpus.toLowerCase();

  // Prefer matching one of the client's own service categories if provided
  if (Array.isArray(businessCategories) && businessCategories.length > 0) {
    for (let i = 0; i < businessCategories.length; i += 1) {
      const cat = String(businessCategories[i] || '').trim();
      if (!cat) continue;
      const catWords = cat
        .toLowerCase()
        .split(/[\s/&,-]+/)
        .filter((w) => w.length >= 4);
      if (catWords.some((w) => lowerCorpus.includes(w))) {
        return {
          category: cat,
          relationship: i === 0 ? 'direct' : 'indirect',
        };
      }
    }
  }

  for (const rule of COMPETITOR_CATEGORY_RULES) {
    if (rule.regex.test(corpus)) {
      return {
        category: isEs ? rule.es : rule.en,
        relationship: rule.indirectHint ? 'indirect' : 'direct',
      };
    }
  }

  return {
    category: isEs ? 'Categoría Principal' : 'Core Category',
    relationship: 'direct',
  };
}

/**
 * Discover official website URLs, key links, and suggested relationship/category for competitors.
 */
export async function discoverCompetitorLinks({
  competitors = [],
  geo = 'CO',
  language = 'es',
  businessCategories = [],
}) {
  const cleanedList = (Array.isArray(competitors) ? competitors : [])
    .map((item) => {
      if (typeof item === 'string') return { name: item.trim(), url: '', relationship: '', category: '' };
      return {
        name: String(item?.name || '').trim(),
        url: String(item?.url || '').trim(),
        relationship: item?.relationship === 'indirect' ? 'indirect' : item?.relationship === 'direct' ? 'direct' : '',
        category: String(item?.category || '').trim(),
      };
    })
    .filter((item) => item.name.length > 0)
    .slice(0, 8);

  const results = await Promise.all(
    cleanedList.map(async (comp) => {
      const entity = await lookupWikidataEntity(comp.name, language);
      const candidates = [];

      if (comp.url) candidates.push(comp.url);
      if (entity.officialWebsite) candidates.push(entity.officialWebsite);

      const compact = slugifyBrand(comp.name);
      const hyphen = slugifyBrandHyphen(comp.name);
      const tlds =
        geo.toUpperCase() === 'CO'
          ? ['.com', '.com.co', '.co', '.io', '.ai']
          : ['.com', '.io', '.ai', '.co', '.org'];

      if (compact.length >= 2) {
        for (const tld of tlds) {
          candidates.push(`https://${compact}${tld}`);
        }
        if (hyphen !== compact && hyphen.length >= 3) {
          candidates.push(`https://${hyphen}.com`);
          if (geo.toUpperCase() === 'CO') candidates.push(`https://${hyphen}.com.co`);
        }
      }

      const uniqueCandidates = [...new Set(candidates)].slice(0, 6);
      let resolved = null;

      // Probe candidates in parallel and take the first valid live match (preferring earlier priority)
      const probes = await Promise.allSettled(
        uniqueCandidates.map((cand) => probeLiveSiteSummary(cand))
      );
      for (const probe of probes) {
        if (probe.status === 'fulfilled' && probe.value) {
          resolved = probe.value;
          break;
        }
      }

      const inferred = inferCompetitorMeta({
        name: comp.name,
        title: resolved?.title || entity.label || '',
        description: resolved?.description || entity.description || '',
        language,
        businessCategories,
      });

      return {
        name: comp.name,
        url: resolved?.url || comp.url || entity.officialWebsite || '',
        discovered: Boolean(resolved || entity.officialWebsite),
        verified: Boolean(resolved),
        title: resolved?.title || entity.label || comp.name,
        description: resolved?.description || entity.description || '',
        keyLinks: resolved?.keyLinks || [],
        wikidataQid: entity.qid,
        wikidataUrl: entity.wikidataUrl,
        relationship: comp.relationship || inferred.relationship,
        category: comp.category || inferred.category,
      };
    })
  );

  return { competitors: results };
}

/**
 * Query Google Autocomplete (open Suggest API) for real user search expansions.
 */
export async function fetchGoogleAutocomplete(queryText, { geo = 'CO', language = 'es' } = {}) {
  const q = String(queryText || '').trim();
  if (!q) return [];
  const hl = language.toLowerCase().startsWith('es') ? 'es' : 'en';
  const gl = /^[A-Z]{2}$/i.test(geo) ? geo.toUpperCase() : 'US';
  const url = `https://suggestqueries.google.com/complete/search?client=firefox&hl=${hl}&gl=${gl}&q=${encodeURIComponent(q)}`;
  try {
    const resp = await fetchWithTimeout(url, {
      timeoutMs: 4000,
      headers: { 'User-Agent': BROWSER_UA },
    });
    if (!resp.ok) return [];
    const data = await resp.json();
    if (Array.isArray(data) && Array.isArray(data[1])) {
      return data[1]
        .filter((item) => typeof item === 'string' && item.trim().length >= 3)
        .map((item) => item.trim())
        .slice(0, 8);
    }
    return [];
  } catch {
    return [];
  }
}

/**
 * Fetch live Google Trends regional trending topics RSS and build interactive Explore URLs.
 */
export async function fetchGoogleTrendsIntelligence({
  keywords = [],
  brands = [],
  geo = 'CO',
  language = 'es',
}) {
  const regionCode = /^[A-Z]{2}$/i.test(geo) ? geo.toUpperCase() : 'US';
  const hl = language.toLowerCase().startsWith('es') ? 'es-419' : 'en-US';
  const rssUrl = `https://trends.google.com/trending/rss?geo=${regionCode}`;

  const topKeywords = keywords.slice(0, 5);
  const compareKeywordsUrl = topKeywords.length
    ? `https://trends.google.com/trends/explore?geo=${regionCode}&hl=${hl}&q=${topKeywords.map((k) => encodeURIComponent(k)).join(',')}`
    : `https://trends.google.com/trends/explore?geo=${regionCode}&hl=${hl}`;

  const topBrands = brands.slice(0, 5);
  const compareBrandsUrl = topBrands.length
    ? `https://trends.google.com/trends/explore?geo=${regionCode}&hl=${hl}&q=${topBrands.map((b) => encodeURIComponent(b)).join(',')}`
    : null;

  let regionalTrending = [];
  let rssStatus = 'unavailable';

  try {
    const resp = await fetchWithTimeout(rssUrl, {
      timeoutMs: 4500,
      headers: { 'User-Agent': BROWSER_UA },
    });
    if (resp.ok) {
      const xml = await resp.text();
      const itemRe = /<item>([\s\S]*?)<\/item>/gi;
      let match;
      while ((match = itemRe.exec(xml)) !== null && regionalTrending.length < 10) {
        const block = match[1];
        const title = (block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || '')
          .replace(/<!\[CDATA\[|\]\]>/g, '')
          .trim();
        const traffic = (block.match(/<ht:approx_traffic>([\s\S]*?)<\/ht:approx_traffic>/i)?.[1] || '').trim();
        if (title) {
          regionalTrending.push({ topic: title, approxTraffic: traffic || 'Trending' });
        }
      }
      rssStatus = 'live';
    }
  } catch {
    rssStatus = 'unavailable';
  }

  // Enrich each top keyword with live Google Autocomplete demand breadth (number of active search suggestions)
  const keywordSignals = await Promise.all(
    topKeywords.map(async (kw) => {
      const suggestions = await fetchGoogleAutocomplete(kw, { geo: regionCode, language });
      const demandTier =
        suggestions.length >= 7 ? 'High' : suggestions.length >= 4 ? 'Moderate' : 'Niche';
      return {
        keyword: kw,
        suggestionCount: suggestions.length,
        demandTier,
        relatedQueries: suggestions.filter((s) => s.toLowerCase() !== kw.toLowerCase()).slice(0, 5),
        trendsUrl: `https://trends.google.com/trends/explore?geo=${regionCode}&hl=${hl}&q=${encodeURIComponent(kw)}`,
      };
    })
  );

  return {
    geo: regionCode,
    status: rssStatus,
    compareKeywordsUrl,
    compareBrandsUrl,
    keywordSignals,
    regionalTrending: regionalTrending.slice(0, 6),
  };
}

/**
 * Inspect real live Technical GEO & Open SEO readiness for a domain:
 * - robots.txt AI crawler permissions (GPTBot, PerplexityBot, ClaudeBot, Google-Extended)
 * - /llms.txt presence
 * - sitemap.xml / wp-sitemap.xml presence
 * - JSON-LD structured schema types, H1, meta description, canonical, HTTPS
 */
export async function inspectTechnicalGeoSite(brand, rawUrl) {
  if (!rawUrl || !String(rawUrl).trim()) {
    return {
      brand,
      url: null,
      reachable: false,
      geoReadinessScore: 0,
      https: false,
      hasLlmsTxt: false,
      hasSitemap: false,
      hasMetaDescription: false,
      hasCanonical: false,
      h1Count: 0,
      schemaTypes: [],
      aiBots: Object.fromEntries(AI_CRAWLER_AGENTS.map((a) => [a, 'unknown'])),
    };
  }

  let originUrl;
  try {
    originUrl = await normalizeAndValidateUrl(rawUrl);
  } catch {
    return {
      brand,
      url: rawUrl,
      reachable: false,
      geoReadinessScore: 0,
      https: false,
      hasLlmsTxt: false,
      hasSitemap: false,
      hasMetaDescription: false,
      hasCanonical: false,
      h1Count: 0,
      schemaTypes: [],
      aiBots: Object.fromEntries(AI_CRAWLER_AGENTS.map((a) => [a, 'unknown'])),
    };
  }

  const origin = `${originUrl.protocol}//${originUrl.host}`;

  const [homeRes, robotsRes, llmsRes, sitemapRes] = await Promise.allSettled([
    fetchWithTimeout(originUrl.toString(), { timeoutMs: 5000 }),
    fetchWithTimeout(`${origin}/robots.txt`, { timeoutMs: 3500 }),
    fetchWithTimeout(`${origin}/llms.txt`, { timeoutMs: 3000 }),
    fetchWithTimeout(`${origin}/sitemap.xml`, { timeoutMs: 3000 }),
  ]);

  let reachable = false;
  let hasMetaDescription = false;
  let hasCanonical = false;
  let h1Count = 0;
  const schemaTypes = new Set();

  if (homeRes.status === 'fulfilled' && homeRes.value.ok) {
    reachable = true;
    const html = (await homeRes.value.text()).slice(0, 300_000);
    hasMetaDescription = /<meta[^>]*name=["']description["'][^>]*content=["'][^"']{10,}/i.test(html) ||
      /<meta[^>]*content=["'][^"']{10,}["'][^>]*name=["']description["']/i.test(html);
    hasCanonical = /<link[^>]*rel=["']canonical["'][^>]*>/i.test(html);
    h1Count = (html.match(/<h1\b[^>]*>/gi) || []).length;

    const ldRe = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
    let m;
    while ((m = ldRe.exec(html)) !== null) {
      try {
        const parsed = JSON.parse(m[1].trim());
        const nodes = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.['@graph'])
            ? parsed['@graph']
            : [parsed];
        for (const node of nodes) {
          if (node?.['@type']) {
            const types = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
            for (const t of types) schemaTypes.add(String(t));
          }
        }
      } catch {
        // ignore malformed JSON-LD
      }
    }
  }

  // Parse robots.txt for AI bot rules
  const aiBots = Object.fromEntries(AI_CRAWLER_AGENTS.map((a) => [a, 'allowed']));
  let robotsMentionsSitemap = false;
  if (robotsRes.status === 'fulfilled' && robotsRes.value.ok) {
    const robotsTxt = await robotsRes.value.text();
    robotsMentionsSitemap = /^sitemap:/im.test(robotsTxt);
    const lines = robotsTxt.split(/\r?\n/);
    let activeAgents = [];
    for (const rawLine of lines) {
      const line = rawLine.split('#')[0].trim();
      if (!line) {
        activeAgents = [];
        continue;
      }
      const uaMatch = line.match(/^user-agent:\s*(.+)$/i);
      if (uaMatch) {
        activeAgents.push(uaMatch[1].trim().toLowerCase());
        continue;
      }
      const disallowMatch = line.match(/^disallow:\s*(.*)$/i);
      if (disallowMatch && disallowMatch[1].trim() === '/') {
        for (const bot of AI_CRAWLER_AGENTS) {
          if (activeAgents.includes(bot.toLowerCase()) || activeAgents.includes('*')) {
            aiBots[bot] = 'blocked';
          }
        }
      }
      const allowMatch = line.match(/^allow:\s*(.*)$/i);
      if (allowMatch && allowMatch[1].trim() === '/') {
        for (const bot of AI_CRAWLER_AGENTS) {
          if (activeAgents.includes(bot.toLowerCase())) {
            aiBots[bot] = 'allowed';
          }
        }
      }
    }
  }

  let hasLlmsTxt = false;
  if (llmsRes.status === 'fulfilled' && llmsRes.value.ok) {
    const ct = (llmsRes.value.headers.get('content-type') || '').toLowerCase();
    const txt = (await llmsRes.value.text()).trim();
    hasLlmsTxt = txt.length > 20 && !ct.includes('text/html') && !txt.startsWith('<!doctype');
  }

  const hasSitemap =
    robotsMentionsSitemap ||
    (sitemapRes.status === 'fulfilled' && sitemapRes.value.ok);

  const https = originUrl.protocol === 'https:';
  const allowedBotRatio =
    AI_CRAWLER_AGENTS.filter((b) => aiBots[b] === 'allowed').length / AI_CRAWLER_AGENTS.length;

  let score = 0;
  if (reachable) score += 15;
  if (https) score += 10;
  if (hasMetaDescription) score += 15;
  if (hasCanonical) score += 10;
  if (h1Count >= 1) score += 10;
  if (schemaTypes.size > 0) score += 15;
  if (hasSitemap) score += 10;
  if (hasLlmsTxt) score += 5;
  score += Math.round(allowedBotRatio * 10);

  return {
    brand,
    url: originUrl.toString(),
    reachable,
    geoReadinessScore: Math.min(100, score),
    https,
    hasLlmsTxt,
    hasSitemap,
    hasMetaDescription,
    hasCanonical,
    h1Count,
    schemaTypes: [...schemaTypes].slice(0, 6),
    aiBots,
  };
}

/**
 * Run complete Open-Source SEO & Google Trends intelligence enrichment for the audit report.
 */
export async function runOpenSeoEnrichment({
  clientBrand,
  clientUrl = '',
  competitors = [],
  keywords = [],
  geo = 'CO',
  language = 'es',
}) {
  const normalizedCompetitors = (Array.isArray(competitors) ? competitors : [])
    .map((c) =>
      typeof c === 'string'
        ? { name: c.trim(), url: '' }
        : { name: String(c?.name || '').trim(), url: String(c?.url || '').trim() }
    )
    .filter((c) => c.name);

  const allBrands = [
    { name: clientBrand, url: clientUrl, isClient: true },
    ...normalizedCompetitors.map((c) => ({ name: c.name, url: c.url, isClient: false })),
  ];

  const [trends, wikidataEntities, technicalChecks] = await Promise.all([
    fetchGoogleTrendsIntelligence({
      keywords,
      brands: allBrands.map((b) => b.name),
      geo,
      language,
    }),
    Promise.all(
      allBrands.map(async (b) => ({
        ...(await lookupWikidataEntity(b.name, language)),
        isClient: b.isClient,
      }))
    ),
    Promise.all(
      allBrands.slice(0, 5).map(async (b) => ({
        ...(await inspectTechnicalGeoSite(b.name, b.url)),
        isClient: b.isClient,
      }))
    ),
  ]);

  return {
    generatedAt: new Date().toISOString(),
    sources: [
      'Google Trends',
      'Google Search Suggest (Open Autocomplete)',
      'Wikidata Open Knowledge Graph',
      'Live Technical GEO & AI Crawler Inspector',
    ],
    trends,
    knowledgeGraph: wikidataEntities,
    technicalAudit: technicalChecks,
  };
}
