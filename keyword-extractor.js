import dns from 'node:dns/promises';
import net from 'node:net';

const MAX_FETCH_BYTES = 1_500_000;
const FETCH_TIMEOUT_MS = 7_000;
const SITEMAP_TIMEOUT_MS = 3_000;
const TOTAL_CRAWL_BUDGET_MS = 22_000;
const DEFAULT_MAX_PAGES = 15;
const HARD_MAX_PAGES = 25;
const CONCURRENCY_BATCH = 4;
const MAX_ASSET_CHARS = 250_000;

const ENGLISH_STOPWORDS = [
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
];

const SPANISH_STOPWORDS = [
  'a', 'acá', 'aceptar', 'ahora', 'al', 'algo', 'alguien', 'alguna', 'algunas', 'alguno', 'algunos',
  'allá', 'allí', 'ante', 'antes', 'aquí', 'así', 'aun', 'aún', 'aunque', 'aviso', 'bajo', 'bien',
  'buscar', 'cada', 'casi', 'cerrar', 'clic', 'como', 'cómo', 'con', 'condiciones', 'conoce',
  'conocenos', 'conócenos', 'contactanos', 'contáctanos', 'contacto', 'contenido', 'contra', 'cual',
  'cuál', 'cuales', 'cuáles', 'cuando', 'cuándo', 'cuenta', 'de', 'del', 'derechos', 'desde',
  'después', 'día', 'días', 'donde', 'dónde', 'dos', 'el', 'él', 'ella', 'ellas', 'ellos', 'en',
  'encuentra', 'entre', 'enviar', 'era', 'eran', 'eres', 'es', 'esa', 'esas', 'ese', 'eso', 'esos',
  'esta', 'está', 'están', 'estar', 'estas', 'este', 'esto', 'estos', 'facebook', 'forma', 'formas',
  'fue', 'fueron', 'fui', 'gracias', 'gran', 'ha', 'hace', 'hacemos', 'hacen', 'hacer', 'hacia',
  'han', 'hasta', 'hay', 'he', 'hemos', 'hola', 'hoy', 'información', 'ingresar', 'iniciar',
  'inicio', 'instagram', 'ir', 'la', 'las', 'le', 'leer', 'legal', 'les', 'lo', 'los', 'luego',
  'lugar', 'manera', 'mas', 'más', 'me', 'mejor', 'menú', 'mi', 'mientras', 'mis', 'mismo', 'mucho',
  'muchos', 'muy', 'nada', 'ni', 'no', 'nos', 'nosotros', 'nuestra', 'nuestras', 'nuestro',
  'nuestros', 'nueva', 'nuevas', 'nuevo', 'nuevos', 'o', 'otra', 'otras', 'otro', 'otros', 'página',
  'páginas', 'para', 'parte', 'pero', 'poco', 'podemos', 'poder', 'política', 'políticas', 'por',
  'porque', 'privacidad', 'pronto', 'puede', 'pueden', 'puedes', 'que', 'qué', 'quien', 'quién',
  'quienes', 'quieres', 'reservados', 'saber', 'saltar', 'se', 'sea', 'sean', 'según', 'ser',
  'sesión', 'si', 'sí', 'siempre', 'sin', 'sino', 'sitio', 'sobre', 'solo', 'sólo', 'somos', 'son',
  'soy', 'su', 'sus', 'también', 'tan', 'tanto', 'te', 'tenemos', 'tener', 'términos', 'ti',
  'tiempo', 'tiene', 'tienen', 'tienes', 'tiktok', 'toda', 'todas', 'todo', 'todos', 'tu', 'tú',
  'tus', 'un', 'una', 'unas', 'uno', 'unos', 'usted', 'ustedes', 'va', 'vamos', 'van', 'ver', 'vez',
  'visita', 'visítanos', 'whatsapp', 'y', 'ya', 'yo',
];

const STOPWORDS = new Set([...ENGLISH_STOPWORDS, ...SPANISH_STOPWORDS]);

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
  'saltar al contenido',
  'todos los derechos reservados',
  'política de privacidad',
  'politica de privacidad',
  'términos y condiciones',
  'terminos y condiciones',
  'política de cookies',
  'aviso legal',
  'iniciar sesión',
  'mi cuenta',
  'más información',
  'mas informacion',
  'ver más',
  'leer más',
  'opciones y alternativas',
  'escríbenos por whatsapp',
  'síguenos en redes',
]);

const HIGH_VALUE_PATH_HINTS = [
  'product', 'products', 'feature', 'features', 'solution', 'solutions', 'platform',
  'pricing', 'use-case', 'use-cases', 'why', 'about', 'enterprise', 'security', 'docs',
  'integrations', 'services', 'service', 'events', 'menu', 'packages', 'plans',
  'producto', 'productos', 'servicio', 'servicios', 'plan', 'planes', 'precio', 'precios',
  'fiesta', 'fiestas', 'evento', 'eventos', 'cumpleanos', 'cumpleaños', 'rooms', 'salones',
  'cafe', 'cafeteria', 'menu', 'sobre-nosotros', 'nosotros', 'quienes-somos', 'paquetes',
  'talleres', 'actividades', 'experiencias', 'reservas', 'membresias',
];

const EXCLUDED_PATH_PATTERNS = [
  /^\/wp-json(\/|$)/i,
  /^\/wp-admin(\/|$)/i,
  /^\/wp-content(\/|$)/i,
  /^\/wp-includes(\/|$)/i,
  /^\/wp-login\.php/i,
  /^\/xmlrpc\.php/i,
  /\/feed(\/|$)/i,
  /^\/comments(\/|$)/i,
  /^\/(mi-cuenta|my-account|account|login|signin|signup|register|logout|cart|carrito|checkout)(\/|$)/i,
  /^\/(privacy|privacidad|politica-de-privacidad|terms|terminos|terminos-y-condiciones|cookies|legal|aviso-legal)(\/|$)/i,
  /^\/(tag|author|category\/uncategorized|page\/\d+)(\/|$)/i,
  /^\/(hola-mundo|hello-world|sample-page|pagina-en-construccion|under-construction|coming-soon|pago-exitoso|transaccion-fallida|payment-success|payment-failed|thank-you|gracias)(\/|$)/i,
];

const LOREM_IPSUM_WORDS = new Set([
  'lorem', 'ipsum', 'dolor', 'amet', 'consectetur', 'consectetuer', 'adipiscing', 'elit',
  'sed', 'diam', 'nonummy', 'nibh', 'euismod', 'tincidunt', 'laoreet', 'dolore', 'magna',
  'aliquam', 'erat', 'volutpat', 'wisi', 'enim', 'minim', 'veniam', 'quis', 'nostrud',
  'exerci', 'tation', 'ullamcorper', 'suscipit', 'lobortis', 'nisl', 'hendrerit', 'vulputate',
  'velit', 'molestie', 'consequat', 'feugiat', 'nulla', 'facilisis', 'vestibulum', 'maecenas',
  'curabitur', 'pellentesque', 'phasellus', 'suspendisse', 'eiusmod', 'tempor', 'incididunt',
  'ut', 'aliquip', 'commodo', 'duis', 'autem', 'iriure', 'esse', 'reprehenderit', 'voluptate',
  'cillum', 'fugiat', 'pariatur', 'excepteur', 'sint', 'occaecat', 'cupidatat', 'proident',
  'culpa', 'officia', 'deserunt', 'mollit', 'anim', 'laborum', 'blandit', 'praesent',
  'luptatum', 'zzril', 'delenit', 'augue', 'feugait', 'facilisi', 'labore', 'exercitation',
  'ea', 'at', 'vero', 'eos', 'accusam', 'justo', 'duo', 'dolores', 'rebum', 'stet', 'clita',
  'kasd', 'gubergren', 'takimata', 'sanctus',
]);

const BINARY_EXT_RE =
  /\.(png|jpe?g|gif|svg|webp|ico|avif|css|js|mjs|map|pdf|zip|rar|tar|gz|mp4|mov|webm|mp3|wav|woff2?|ttf|eot|xml|json|rss)$/i;

const TRANSACTIONAL_MARKERS = [
  'pricing', 'price', 'cost', 'plan', 'plans', 'buy', 'enterprise', 'soc2', 'soc 2', 'hipaa',
  'gdpr', 'iso', 'compliance', 'compliant', 'managed', 'hosted', 'cloud', 'demo', 'trial',
  'quote', 'deployment', 'dedicated', 'sla',
  'precio', 'precios', 'planes', 'tarifa', 'tarifas', 'paquete', 'paquetes', 'cotizar',
  'cotización', 'reserva', 'reservas', 'reservar', 'membresía', 'membresías', 'entrada',
  'entradas', 'por horas', 'pase', 'pases', 'comprar', 'contratar',
];

const COMMERCIAL_MARKERS = [
  'best', 'top', 'compare', 'comparison', 'vs', 'versus', 'alternative', 'alternatives',
  'platform', 'software', 'tool', 'tools', 'solution', 'solutions', 'provider', 'vendor',
  'service', 'services', 'engine', 'database', 'api', 'sdk', 'analytics', 'automation',
  'monitoring', 'observability', 'crm', 'erp', 'cms', 'infrastructure', 'suite', 'app',
  'servicios', 'servicio', 'fiesta', 'fiestas', 'cumpleaños', 'evento', 'eventos', 'celebrar',
  'celebración', 'playground', 'parque', 'espacio', 'espacios', 'salón', 'salones', 'rooms',
  'café', 'cafetería', 'taller', 'talleres', 'clases', 'niños', 'infantil', 'infantiles',
  'familia', 'familiar', 'experiencias', 'juegos', 'zona', 'zonas',
];

const INFORMATIONAL_MARKERS = [
  'how', 'what', 'why', 'guide', 'guides', 'tutorial', 'architecture', 'benchmark', 'benchmarks',
  'strategy', 'optimization', 'best practices', 'overview', 'explained', 'metrics', 'workflow',
  'framework', 'playbook', 'patterns', 'research', 'report', 'insights',
  'guía', 'beneficios', 'normas', 'reglas', 'preguntas', 'horarios', 'ubicación', 'actividades',
  'estimulación', 'desarrollo', 'aprendizaje', 'consejos', 'qué es', 'cómo funciona',
];

const CLUSTER_RULES = [
  {
    cluster: 'pricing',
    markers: ['pricing', 'price', 'cost', 'plan', 'plans', 'roi', 'billing', 'precio', 'precios', 'planes', 'tarifa', 'tarifas', 'paquete', 'paquetes', 'membresía'],
  },
  {
    cluster: 'events-celebrations',
    markers: ['fiesta', 'fiestas', 'cumpleaños', 'evento', 'eventos', 'celebrar', 'celebración', 'rooms', 'salón', 'salones', 'birthday', 'party', 'parties'],
  },
  {
    cluster: 'food-cafe',
    markers: ['café', 'cafetería', 'nidhocafé', 'menú', 'menu', 'comida', 'bebidas', 'restaurante', 'coffee', 'snack', 'snacks', 'brunch'],
  },
  {
    cluster: 'security-compliance',
    markers: ['security', 'soc2', 'soc 2', 'hipaa', 'gdpr', 'compliance', 'compliant', 'encryption', 'rbac', 'sso', 'audit', 'seguridad', 'normas', 'consentimiento'],
  },
  {
    cluster: 'integrations-api',
    markers: ['api', 'sdk', 'webhook', 'integration', 'integrations', 'connector', 'connectors', 'cli', 'plugin'],
  },
  {
    cluster: 'comparisons',
    markers: ['vs', 'versus', 'compare', 'comparison', 'alternative', 'alternatives', 'benchmark', 'migrate', 'comparar'],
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
  {
    cluster: 'services-programs',
    markers: ['playground', 'servicios', 'servicio', 'niños', 'infantil', 'infantiles', 'juegos', 'juego', 'talleres', 'taller', 'actividades', 'estimulación', 'familia', 'familiar', 'horas'],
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
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateOrReservedIp(ip) {
  if (net.isIPv4(ip)) return isPrivateOrReservedIpv4(ip);
  if (net.isIPv6(ip)) {
    const normalized = ip.toLowerCase();
    if (normalized === '::1' || normalized === '::') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
    if (normalized.startsWith('fe80:')) return true;
    if (normalized.startsWith('::ffff:')) {
      const mapped = normalized.slice(7);
      if (net.isIPv4(mapped)) return isPrivateOrReservedIpv4(mapped);
    }
    return false;
  }
  return true;
}

const validatedHostCache = new Map();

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

  if (!validatedHostCache.has(hostname)) {
    try {
      const addresses = await dns.lookup(hostname, { all: true });
      if (!addresses.length || addresses.some((entry) => isPrivateOrReservedIp(entry.address))) {
        throw new Error('Target hostname resolves to a restricted network address.');
      }
      validatedHostCache.set(hostname, true);
    } catch (err) {
      if (err instanceof Error && err.message.includes('restricted')) throw err;
      throw new Error(`Could not resolve hostname "${hostname}".`);
    }
  }
  parsed.hash = '';
  return parsed;
}

function canonicalUrlKey(urlObj) {
  const host = urlObj.hostname.toLowerCase().replace(/^www\./, '');
  const cleanPath = urlObj.pathname.replace(/\/+$/, '') || '/';
  return `${host}${cleanPath.toLowerCase()}`;
}

function sameSiteHost(hostA, hostB) {
  return hostA.toLowerCase().replace(/^www\./, '') === hostB.toLowerCase().replace(/^www\./, '');
}

export function isCrawlableInternalPath(pathname) {
  if (!pathname) return false;
  if (BINARY_EXT_RE.test(pathname)) return false;
  for (const pattern of EXCLUDED_PATH_PATTERNS) {
    if (pattern.test(pathname)) return false;
  }
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length > 4) return false;
  return true;
}

function scoreInternalPath(pathname) {
  const pathLower = pathname.toLowerCase();
  const depth = pathLower.split('/').filter(Boolean).length;
  let priority = depth <= 1 ? 6 : depth === 2 ? 3 : 1;
  for (const hint of HIGH_VALUE_PATH_HINTS) {
    if (pathLower.includes(hint)) priority += 5;
  }
  return priority;
}

async function safeFetchText(urlObj, { timeoutMs = FETCH_TIMEOUT_MS, allowXml = false } = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(urlObj.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'GEOAuditStudioBot/1.1 (+https://github.com/santianghu-ui/geo-audit)',
        Accept: allowXml
          ? 'application/xml,text/xml,text/plain,*/*;q=0.5'
          : 'text/html,application/xhtml+xml,text/plain;q=0.8',
      },
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} fetching ${urlObj.pathname || '/'}`);
    }
    if (response.url) {
      await normalizeAndValidateUrl(response.url);
    }
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    const isAllowedType =
      !contentType ||
      contentType.includes('text/html') ||
      contentType.includes('application/xhtml') ||
      contentType.includes('text/plain') ||
      (allowXml && (contentType.includes('xml') || contentType.includes('text/')));
    if (!isAllowedType) {
      throw new Error(`Unsupported content type "${contentType}"`);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      return { url: response.url || urlObj.toString(), body: '' };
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
    return {
      url: response.url || urlObj.toString(),
      body: Buffer.concat(chunks).toString('utf-8'),
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`Timed out fetching ${urlObj.pathname || '/'}`);
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

async function discoverSitemapUrls(originUrl) {
  const candidates = [
    new URL('/sitemap.xml', originUrl),
    new URL('/wp-sitemap.xml', originUrl),
  ];
  const discovered = [];
  const locRe = /<loc>\s*([^<\s]+)\s*<\/loc>/gi;

  for (const sitemapUrl of candidates) {
    try {
      const { body } = await safeFetchText(sitemapUrl, {
        timeoutMs: SITEMAP_TIMEOUT_MS,
        allowXml: true,
      });
      if (!body || !body.includes('<loc>')) continue;

      const locs = [];
      let match;
      while ((match = locRe.exec(body)) !== null && locs.length < 60) {
        locs.push(match[1].trim());
      }

      // If sitemap index, follow up to 2 child sitemaps (preferring page sitemaps)
      const isIndex = body.includes('<sitemapindex');
      if (isIndex) {
        const childSitemaps = locs
          .filter((u) => u.endsWith('.xml'))
          .sort((a, b) => (a.includes('page') ? -1 : b.includes('page') ? 1 : 0))
          .slice(0, 2);
        for (const child of childSitemaps) {
          try {
            const childUrl = await normalizeAndValidateUrl(child);
            if (!childUrl || !sameSiteHost(childUrl.hostname, originUrl.hostname)) continue;
            const childResp = await safeFetchText(childUrl, {
              timeoutMs: SITEMAP_TIMEOUT_MS,
              allowXml: true,
            });
            let cm;
            const childLocRe = /<loc>\s*([^<\s]+)\s*<\/loc>/gi;
            while ((cm = childLocRe.exec(childResp.body)) !== null && discovered.length < 60) {
              discovered.push(cm[1].trim());
            }
          } catch {
            // Ignore unreachable child sitemap
          }
        }
      } else {
        discovered.push(...locs);
      }

      if (discovered.length > 0) break;
    } catch {
      // Sitemap optional — ignore timeouts or 404s
    }
  }

  const validUrls = [];
  for (const raw of discovered) {
    try {
      const u = new URL(raw);
      u.search = '';
      u.hash = '';
      if (sameSiteHost(u.hostname, originUrl.hostname) && isCrawlableInternalPath(u.pathname)) {
        validUrls.push(u);
      }
    } catch {
      // Skip malformed loc
    }
  }
  return validUrls;
}

function decodeHtmlEntities(text) {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = Number.parseInt(hex, 16);
      return code >= 32 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number.parseInt(dec, 10);
      return code >= 32 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
    })
    .replace(/&[a-z]+;/gi, ' ');
}

function collapseSpacedLetters(text) {
  // Collapse decorative letter spacing like "c o l o r e s" -> "colores"
  return text.replace(/\b(?:[\p{L}]\s){3,}[\p{L}]\b/gu, (match) => match.replace(/\s+/g, ''));
}

function stripTags(html) {
  return collapseSpacedLetters(
    decodeHtmlEntities(
      html
        .replace(/<!--[\s\S]*?-->/g, ' ')
        .replace(/<(script|style|noscript|svg|iframe|template)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
    )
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
        if (
          !brandName &&
          (typeStr.includes('organization') ||
            typeStr.includes('website') ||
            typeStr.includes('localbusiness') ||
            typeStr.includes('software'))
        ) {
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

function extractInternalLinks(html, pageUrl) {
  const re = /<a\b[^>]*\bhref=["']([^"'#]+)["'][^>]*>/gi;
  const found = [];
  let match;
  while ((match = re.exec(html)) !== null) {
    const rawHref = decodeHtmlEntities(match[1].trim());
    if (
      !rawHref ||
      rawHref.startsWith('mailto:') ||
      rawHref.startsWith('tel:') ||
      rawHref.startsWith('javascript:')
    ) {
      continue;
    }
    let resolved;
    try {
      resolved = new URL(rawHref, pageUrl);
    } catch {
      continue;
    }
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') continue;
    if (!sameSiteHost(resolved.hostname, pageUrl.hostname)) continue;
    resolved.search = '';
    resolved.hash = '';
    if (!isCrawlableInternalPath(resolved.pathname)) continue;
    found.push(resolved);
  }
  return found;
}

function cleanPageTitle(rawTitle, brandHint) {
  let cleaned = rawTitle.trim();
  if (!cleaned) return '';
  if (brandHint && brandHint.length >= 2) {
    const escaped = brandHint.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Strip trailing repeated brand suffix like "Planes y precios - Nidho" or "Nidho rooms Nidho"
    cleaned = cleaned
      .replace(new RegExp(`\\s*[|\\-–—:]\\s*${escaped}$`, 'i'), '')
      .replace(new RegExp(`\\s+${escaped}$`, 'i'), '')
      .trim();
  }
  return cleaned || rawTitle.trim();
}

function extractZonesFromHtml(html, sourceLabel, brandHint = '') {
  const zones = [];
  const rawTitle = extractTagMatches(html, 'title')[0] || '';
  const ogTitle = extractMetaContent(html, 'property', 'og:title');
  const ogSiteName = extractMetaContent(html, 'property', 'og:site_name');
  const metaDesc =
    extractMetaContent(html, 'name', 'description') ||
    extractMetaContent(html, 'property', 'og:description');
  const metaKeywords = extractMetaContent(html, 'name', 'keywords');
  const jsonLd = extractJsonLdSignals(html);

  const detectedBrand = ogSiteName || jsonLd.brandName || brandHint || '';
  const title = cleanPageTitle(rawTitle, detectedBrand);

  if (title) zones.push({ text: title, weight: 4.5, source: sourceLabel, zone: 'title' });
  const cleanedOgTitle = cleanPageTitle(ogTitle, detectedBrand);
  if (cleanedOgTitle && cleanedOgTitle !== title) {
    zones.push({ text: cleanedOgTitle, weight: 4.0, source: sourceLabel, zone: 'og:title' });
  }
  if (metaDesc) zones.push({ text: metaDesc, weight: 4.2, source: sourceLabel, zone: 'meta' });
  if (metaKeywords) {
    for (const kw of metaKeywords.split(',')) {
      if (kw.trim()) {
        zones.push({ text: kw.trim(), weight: 4.5, source: sourceLabel, zone: 'meta-keywords' });
      }
    }
  }
  for (const ldText of jsonLd.texts) {
    zones.push({ text: ldText, weight: 3.5, source: sourceLabel, zone: 'schema' });
  }

  // Strip global chrome (<header>, <footer>, <nav>) before extracting headings & body copy
  const contentHtml = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|iframe|template|header|footer|nav)[^>]*>[\s\S]*?<\/\1>/gi, ' ');

  for (const h1 of extractTagMatches(contentHtml, 'h1').slice(0, 8)) {
    zones.push({ text: h1, weight: 4.5, source: sourceLabel, zone: 'h1' });
  }
  for (const h2 of extractTagMatches(contentHtml, 'h2').slice(0, 24)) {
    zones.push({ text: h2, weight: 3.2, source: sourceLabel, zone: 'h2' });
  }
  for (const h3 of extractTagMatches(contentHtml, 'h3').slice(0, 32)) {
    zones.push({ text: h3, weight: 2.2, source: sourceLabel, zone: 'h3' });
  }

  const bodyBlocks = [
    ...extractTagMatches(contentHtml, 'p'),
    ...extractTagMatches(contentHtml, 'li'),
  ].slice(0, 140);

  if (bodyBlocks.length) {
    for (const block of bodyBlocks) {
      if (block.length >= 12) {
        zones.push({ text: block, weight: 1.0, source: sourceLabel, zone: 'body' });
      }
    }
  } else {
    const fallbackBody = stripTags(contentHtml).slice(0, 40_000);
    if (fallbackBody) {
      zones.push({ text: fallbackBody, weight: 1.0, source: sourceLabel, zone: 'body' });
    }
  }

  let finalBrand = detectedBrand;
  if (!finalBrand && rawTitle) {
    const segments = rawTitle.split(/\s+[|\-–—:]\s+/).map((s) => s.trim()).filter(Boolean);
    if (segments.length > 1) {
      const candidate =
        segments[0].length <= segments[segments.length - 1].length
          ? segments[0]
          : segments[segments.length - 1];
      if (candidate.length >= 2 && candidate.length <= 40) finalBrand = candidate;
    } else if (rawTitle.length >= 2 && rawTitle.length <= 32) {
      finalBrand = rawTitle.trim();
    }
  }

  return { zones, title: rawTitle || title, detectedBrand: finalBrand };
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

  const zones = [];
  const lines = safeContent.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const weight = level === 1 ? 4.5 : level === 2 ? 3.2 : 2.4;
      zones.push({
        text: headingMatch[2].trim(),
        weight,
        source: sourceLabel,
        zone: `md-h${level}`,
      });
    } else if (/^[-*•]\s+/.test(line)) {
      zones.push({
        text: line.replace(/^[-*•]\s+/, '').trim(),
        weight: 1.8,
        source: sourceLabel,
        zone: 'bullet',
      });
    } else {
      zones.push({ text: line, weight: 1.2, source: sourceLabel, zone: 'text' });
    }
  }
  return zones;
}

export function tokenizeSegment(segment) {
  const matches = segment
    .toLowerCase()
    .match(/[\p{L}\p{N}][\p{L}\p{N}+#.-]*[\p{L}\p{N}+#]|[\p{L}\p{N}]{2,}/gu);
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

  // Reject consecutive duplicate words like "nidho nidho"
  for (let i = 1; i < tokens.length; i += 1) {
    if (tokens[i] === tokens[i - 1]) return false;
  }
  // Reject bookended duplicate token like "nidho rooms nidho"
  if (tokens.length >= 3 && first === last) return false;

  // Reject placeholder Lorem Ipsum copy
  if (tokens.some((t) => LOREM_IPSUM_WORDS.has(t))) return false;

  const contentWords = tokens.filter((t) => !STOPWORDS.has(t));
  if (tokens.length === 1) {
    return first.length >= 5 && !STOPWORDS.has(first) && /\p{L}/u.test(first);
  }
  if (contentWords.length < 2) return false;

  const phrase = tokens.join(' ');
  if (phrase.length < 6 || phrase.length > 64) return false;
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
    intent === 'commercial'
      ? 1.25
      : intent === 'informational'
        ? 1.1
        : intent === 'transactional'
          ? 0.85
          : 0.7;
  const specificityFactor = tokenCount === 2 ? 1.2 : tokenCount === 3 ? 0.95 : 0.7;
  const raw = (400 + relevanceScore * 55) * intentMultiplier * specificityFactor;
  return Math.max(200, Math.round(raw / 100) * 100);
}

export async function extractKeywordsFromSources({
  websiteUrl = '',
  crawlInternalPages = true,
  maxPages = DEFAULT_MAX_PAGES,
  assets = [],
  pastedText = '',
  clientBrand = '',
  maxKeywords = 20,
}) {
  const clampedMaxKeywords = Math.max(5, Math.min(50, Number.parseInt(String(maxKeywords), 10) || 20));
  const clampedMaxPages = crawlInternalPages
    ? Math.max(1, Math.min(HARD_MAX_PAGES, Number.parseInt(String(maxPages), 10) || DEFAULT_MAX_PAGES))
    : 1;

  const zones = [];
  const crawledPages = [];
  const crawlWarnings = [];
  let discoveredLinksCount = 0;
  let sitemapUrlsCount = 0;
  let detectedBrand = String(clientBrand || '').trim();

  // 1. Full-Site BFS + Sitemap Crawl
  if (String(websiteUrl || '').trim()) {
    const startTime = Date.now();
    const entryUrl = await normalizeAndValidateUrl(websiteUrl);
    if (entryUrl) {
      const visited = new Set();
      const queued = new Map(); // canonicalKey -> { url: URL, priority: number, depth: number }

      const enqueue = (urlObj, depth, bonusPriority = 0) => {
        const key = canonicalUrlKey(urlObj);
        if (visited.has(key)) return;
        const priority = scoreInternalPath(urlObj.pathname) + bonusPriority - depth;
        const existing = queued.get(key);
        if (!existing) {
          queued.set(key, { url: urlObj, priority, depth });
          discoveredLinksCount += 1;
        } else if (priority > existing.priority) {
          existing.priority = priority;
        }
      };

      const analyzePageHealth = (htmlBody) => {
        const plain = String(htmlBody || '')
          .replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<style[\s\S]*?<\/style>/gi, ' ')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        const toks = tokenizeSegment(plain);
        const loremHits = toks.filter((tok) => LOREM_IPSUM_WORDS.has(tok)).length;
        const wordCount = toks.length;
        let anomaly = null;
        if (loremHits >= 3) {
          anomaly = 'placeholder_lorem';
        } else if (wordCount < 45) {
          anomaly = 'thin_content';
        }
        return { wordCount, loremHits, anomaly };
      };

      // Fetch root entry page first + discover sitemap in parallel
      const [rootResult, sitemapUrls] = await Promise.all([
        safeFetchText(entryUrl),
        clampedMaxPages > 1 ? discoverSitemapUrls(entryUrl) : Promise.resolve([]),
      ]);

      const resolvedRootUrl = new URL(rootResult.url);
      visited.add(canonicalUrlKey(entryUrl));
      visited.add(canonicalUrlKey(resolvedRootUrl));

      const rootParsed = extractZonesFromHtml(
        rootResult.body,
        `website:${resolvedRootUrl.pathname || '/'}`,
        detectedBrand
      );
      const rootHealth = analyzePageHealth(rootResult.body);
      zones.push(...rootParsed.zones.map((z) => ({ ...z, sourceUrl: rootResult.url })));
      crawledPages.push({
        url: rootResult.url,
        title: rootParsed.title || resolvedRootUrl.hostname,
        wordCount: rootHealth.wordCount,
        keywordCount: 0,
        anomaly: rootHealth.anomaly,
      });

      if (!detectedBrand) {
        detectedBrand =
          rootParsed.detectedBrand ||
          resolvedRootUrl.hostname.replace(/^www\./, '').split('.')[0];
      }

      if (clampedMaxPages > 1) {
        for (const link of extractInternalLinks(rootResult.body, resolvedRootUrl)) {
          enqueue(link, 1, 2);
        }
        sitemapUrlsCount = sitemapUrls.length;
        for (const sUrl of sitemapUrls) {
          enqueue(sUrl, 1, 1);
        }

        // BFS loop in concurrent batches up to clampedMaxPages and wall-clock budget
        while (
          crawledPages.length < clampedMaxPages &&
          queued.size > 0 &&
          Date.now() - startTime < TOTAL_CRAWL_BUDGET_MS
        ) {
          const remaining = clampedMaxPages - crawledPages.length;
          const batchSize = Math.min(CONCURRENCY_BATCH, remaining, queued.size);
          const nextBatch = [...queued.entries()]
            .sort((a, b) => a[1].depth - b[1].depth || b[1].priority - a[1].priority)
            .slice(0, batchSize);

          for (const [key] of nextBatch) {
            queued.delete(key);
            visited.add(key);
          }

          const batchResults = await Promise.allSettled(
            nextBatch.map(async ([, item]) => {
              await normalizeAndValidateUrl(item.url.toString());
              const page = await safeFetchText(item.url);
              const finalUrl = new URL(page.url);
              visited.add(canonicalUrlKey(finalUrl));
              const parsed = extractZonesFromHtml(
                page.body,
                `website:${finalUrl.pathname || '/'}`,
                detectedBrand
              );
              const health = analyzePageHealth(page.body);
              const links = extractInternalLinks(page.body, finalUrl);
              return { page, finalUrl, parsed, health, links, depth: item.depth };
            })
          );

          for (let i = 0; i < batchResults.length; i += 1) {
            const res = batchResults[i];
            const targetItem = nextBatch[i][1];
            if (res.status === 'fulfilled') {
              const { page, parsed, health, links, depth } = res.value;
              zones.push(...parsed.zones.map((z) => ({ ...z, sourceUrl: page.url })));
              crawledPages.push({
                url: page.url,
                title: parsed.title || targetItem.url.pathname,
                wordCount: health.wordCount,
                keywordCount: 0,
                anomaly: health.anomaly,
              });
              if (depth < 3) {
                for (const nextLink of links) {
                  enqueue(nextLink, depth + 1, 0);
                }
              }
            } else {
              crawlWarnings.push(
                `Skipped ${targetItem.url.pathname}: ${res.reason?.message || 'fetch error'}`
              );
            }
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
      zones.push(...extractZonesFromAsset(name, content));
      analyzedAssets.push(name);
    }
  }

  if (String(pastedText || '').trim()) {
    zones.push(...extractZonesFromAsset('pasted-brief', pastedText));
    analyzedAssets.push('pasted-brief');
  }

  if (!zones.length) {
    throw new Error(
      'Provide a client website URL, upload at least one asset file, or paste brand copy.'
    );
  }

  // 3. Score multi-word Unicode candidate phrases across weighted zones
  const candidates = new Map();

  for (const zone of zones) {
    const segments = zone.text
      .split(/[.!?;:\n\r|•—–¡¿()[\]{}]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 4);

    for (const segment of segments) {
      const tokens = tokenizeSegment(segment);
      if (!tokens.length) continue;

      const loremHits = tokens.filter((tok) => LOREM_IPSUM_WORDS.has(tok)).length;
      if (loremHits >= 2) continue;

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
              sourceUrls: new Set(),
              bestSourceUrl: zone.sourceUrl || null,
              bestSourceWeight: zone.sourceUrl ? zone.weight : 0,
              zones: new Set(),
              sampleContext: segment.slice(0, 140),
            };
            candidates.set(phrase, entry);
          }
          entry.score += contribution;
          entry.occurrences += 1;
          entry.sources.add(zone.source);
          if (zone.sourceUrl) {
            entry.sourceUrls.add(zone.sourceUrl);
            if (!entry.bestSourceUrl || zone.weight > entry.bestSourceWeight) {
              entry.bestSourceUrl = zone.sourceUrl;
              entry.bestSourceWeight = zone.weight;
            }
          }
          entry.zones.add(zone.zone);
          if (zone.weight >= 3 && entry.sampleContext.length < segment.length) {
            entry.sampleContext = segment.slice(0, 140);
          }
        }
      }
    }
  }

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
            sourceUrls: new Set(),
            bestSourceUrl: zone.sourceUrl || null,
            bestSourceWeight: zone.sourceUrl ? zone.weight : 0,
            zones: new Set(),
            sampleContext: zone.text.slice(0, 140),
          };
          candidates.set(tok, entry);
        }
        entry.score += zone.weight * 0.7;
        entry.occurrences += 1;
        entry.sources.add(zone.source);
        if (zone.sourceUrl) {
          entry.sourceUrls.add(zone.sourceUrl);
          if (!entry.bestSourceUrl) entry.bestSourceUrl = zone.sourceUrl;
        }
        entry.zones.add(zone.zone);
      }
    }
  }

  const ranked = [...candidates.values()].map((entry) => {
    const sourceBoost = 1 + Math.min(0.9, (entry.sources.size - 1) * 0.3);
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

  const selected = [];
  for (const item of ranked) {
    if (selected.length >= clampedMaxKeywords) break;
    const isRedundant = selected.some(
      (kept) =>
        (kept.phrase.includes(item.phrase) && kept.totalScore >= item.totalScore * 0.85) ||
        (item.phrase.includes(kept.phrase) && kept.totalScore >= item.totalScore * 1.15)
    );
    if (isRedundant) continue;
    selected.push(item);
  }

  // Count how many selected keywords appeared on each crawled URL
  const kwCountByUrl = new Map();
  for (const item of selected) {
    for (const u of item.sourceUrls || []) {
      kwCountByUrl.set(u, (kwCountByUrl.get(u) || 0) + 1);
    }
  }
  for (const page of crawledPages) {
    page.keywordCount = kwCountByUrl.get(page.url) || 0;
  }

  const flaggedAnomalies = crawledPages
    .filter((p) => Boolean(p.anomaly))
    .map((p) => ({
      url: p.url,
      title: p.title,
      anomalyType: p.anomaly,
      wordCount: p.wordCount,
    }))
    .slice(0, 8);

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
      sourceUrl: item.bestSourceUrl || null,
      onSite: true,
      sampleContext: item.sampleContext,
    };
  });

  return {
    detectedBrand: detectedBrand || null,
    crawledPages,
    flaggedAnomalies,
    discoveredLinksCount,
    sitemapUrlsCount,
    analyzedAssets,
    warnings: crawlWarnings,
    keywords,
  };
}
