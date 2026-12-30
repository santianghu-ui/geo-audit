import { extractKeywordsFromSources, tokenizeSegment } from './keyword-extractor.js';
import { fetchGoogleAutocomplete } from './seo-intelligence.js';

function stripAccents(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function buildBrandStems(clientBrand, detectedBrand, websiteUrl) {
  const stems = new Set();
  const addTokens = (raw) => {
    const clean = stripAccents(raw);
    if (!clean) return;
    const compact = clean.replace(/[^a-z0-9]/g, '');
    if (compact.length >= 3) stems.add(compact);
    for (const part of clean.split(/[^a-z0-9]+/)) {
      if (part.length >= 3 && !['the', 'inc', 'llc', 'com', 'app', 'studio', 'labs', 'group', 'official', 'www'].includes(part)) {
        stems.add(part);
      }
    }
  };

  addTokens(clientBrand);
  addTokens(detectedBrand);

  if (websiteUrl) {
    try {
      const host = new URL(/^https?:\/\//i.test(websiteUrl) ? websiteUrl : `https://${websiteUrl}`)
        .hostname.replace(/^www\./, '');
      const base = host.split('.')[0];
      if (base && base.length >= 3) stems.add(stripAccents(base));
    } catch {
      // ignore invalid URL
    }
  }
  return [...stems];
}

function isProprietaryTerm(keyword, brandStems, primaryBrand) {
  const normKw = stripAccents(keyword);
  const compactKw = normKw.replace(/[^a-z0-9]/g, '');
  const primaryNorm = stripAccents(primaryBrand).replace(/[^a-z0-9]/g, '');

  if (primaryNorm.length >= 3 && (normKw.includes(primaryNorm) || compactKw.includes(primaryNorm))) {
    return true;
  }

  for (const stem of brandStems) {
    if (stem.length < 4) continue;
    // Match full stem token or compound brand prefix like "nidhocafe" containing "nidho"
    if (normKw.includes(stem)) {
      return true;
    }
  }
  return false;
}

const EDITORIAL_PATH_HINTS = ['/blog', '/noticias', '/news', '/articulos', '/article', '/post', '/revista'];

const SERVICE_INTENT_ANCHORS = new Set([
  'pricing', 'price', 'cost', 'plan', 'plans', 'platform', 'software', 'service', 'services',
  'solution', 'solutions', 'tool', 'tools', 'database', 'api', 'sdk', 'enterprise', 'managed',
  'precio', 'precios', 'planes', 'tarifa', 'tarifas', 'servicios', 'servicio', 'fiesta', 'fiestas',
  'cumpleanos', 'evento', 'eventos', 'playground', 'parque', 'espacio', 'salones', 'rooms',
  'cafe', 'cafeteria', 'taller', 'talleres', 'clases', 'horas', 'paquete', 'paquetes',
  'reserva', 'reservas', 'membresia', 'alquiler', 'cotizacion', 'productos', 'producto',
]);

function classifyValidationBucket({
  keyword,
  intent,
  sources,
  sourceType,
  brandStems,
  primaryBrand,
  businessTokens,
  language = 'en',
}) {
  const isEs = String(language).toLowerCase().startsWith('es');
  if (isProprietaryTerm(keyword, brandStems, primaryBrand)) {
    return {
      validationCategory: 'proprietary',
      recommendedKeep: false,
      validationReason: isEs
        ? `Término propietario vinculado a "${primaryBrand || brandStems[0] || 'el cliente'}". Exclúyelo para un benchmark de categoría sin sesgo de marca, o actívalo para reportar visibilidad de marca.`
        : `Proprietary client term linked to "${primaryBrand || brandStems[0] || 'the client'}". Exclude for a pure non-branded category benchmark, or keep to report branded visibility.`,
    };
  }

  // Search Suggest expansions and competitor gaps derived from core services are core by default
  if (sourceType === 'search_suggest' || sourceType === 'competitor_gap') {
    return {
      validationCategory: 'core_service',
      recommendedKeep: true,
      validationReason:
        sourceType === 'search_suggest'
          ? isEs
            ? 'Consulta real de Google Search que refleja cómo buscan los compradores los servicios principales del cliente.'
            : 'Live Google Search query reflecting how prospective buyers search for the client’s core services.'
          : isEs
            ? 'Tema de categoría de alta señal detectado en el sitio web de un competidor.'
            : 'High-signal category topic discovered on a competitor website.',
    };
  }

  const kwTokens = tokenizeSegment(keyword).map(stripAccents);
  const overlapsBusiness = kwTokens.some(
    (t) =>
      t.length >= 4 &&
      (businessTokens.has(t) ||
        [...businessTokens].some((bt) => bt.length >= 5 && (bt.startsWith(t) || t.startsWith(bt))))
  );
  const hasCommercialAnchor = kwTokens.some((t) => SERVICE_INTENT_ANCHORS.has(t));
  const onlyEditorialSources =
    sources.length > 0 &&
    sources.every(
      (s) =>
        s.startsWith('website:') &&
        (EDITORIAL_PATH_HINTS.some((hint) => s.toLowerCase().includes(hint)) ||
          (s.split('-').length >= 4 && !s.includes('precio') && !s.includes('servicio') && !s.includes('product')))
    );

  if (overlapsBusiness || (hasCommercialAnchor && !onlyEditorialSources)) {
    return {
      validationCategory: 'core_service',
      recommendedKeep: true,
      validationReason: overlapsBusiness
        ? isEs
          ? 'Se alinea directamente con los productos, servicios o público objetivo documentados del cliente.'
          : 'Directly aligns with the client’s stated products, services, or target audience.'
        : isEs
          ? 'Fuerte intención comercial/de servicio extraída de las páginas principales del cliente.'
          : 'Strong commercial/service intent extracted from the client’s core product pages.',
    };
  }

  if (onlyEditorialSources || (businessTokens.size >= 3 && !overlapsBusiness && intent !== 'transactional')) {
    return {
      validationCategory: 'off_topic',
      recommendedKeep: false,
      validationReason: onlyEditorialSources
        ? isEs
          ? 'Extraído de contenido de blog/editorial en lugar de páginas de servicio. Confírmalo frente al alcance del cliente o exclúyelo.'
          : 'Extracted from blog/editorial content rather than service pages. Confirm against the client’s scope or exclude.'
        : isEs
          ? 'No coincide claramente con los servicios principales del brief de descubrimiento. Confirma si es relevante o exclúyelo.'
          : 'Does not clearly match the client’s core services or products from the discovery brief. Confirm if relevant or exclude.',
    };
  }

  return {
    validationCategory: 'core_service',
    recommendedKeep: true,
    validationReason: isEs
      ? 'Tema relevante extraído del sitio web principal y activos del cliente.'
      : 'Relevant topic extracted from the client’s primary site and brand assets.',
  };
}

/**
 * Run Step 4 High-Level Keyword Audit:
 * 1. Full-site BFS + sitemap crawl on client website & brand assets
 * 2. Optional light scan on verified competitor URLs for competitive gap keywords
 * 3. Live Google Autocomplete expansion from business services in target market
 * 4. Automatic tagging into core_service, proprietary, and off_topic for consultant validation
 */
export async function runHighLevelKeywordAudit({
  clientBrand = '',
  websiteUrl = '',
  crawlInternalPages = true,
  maxPages = 15,
  assets = [],
  pastedText = '',
  competitors = [],
  businessContext = {},
  geo = 'CO',
  language = 'es',
  maxKeywords = 24,
}) {
  const businessText = [
    businessContext?.productsServices || '',
    businessContext?.targetAudience || '',
    businessContext?.differentiators || '',
    businessContext?.geography || '',
  ]
    .filter(Boolean)
    .join('. ');

  const businessTokens = new Set(
    tokenizeSegment(businessText)
      .map(stripAccents)
      .filter((t) => t.length >= 4)
  );

  // 1. Primary client crawl & asset extraction (include business brief lightly if no website/assets)
  const hasPrimarySources = Boolean(
    String(websiteUrl || '').trim() ||
      (Array.isArray(assets) && assets.length > 0) ||
      String(pastedText || '').trim()
  );

  const clientExtract = await extractKeywordsFromSources({
    websiteUrl,
    crawlInternalPages,
    maxPages,
    assets,
    pastedText: hasPrimarySources ? pastedText : businessText,
    clientBrand,
    maxKeywords: Math.min(35, maxKeywords),
  });

  const effectiveBrand = String(clientBrand || clientExtract.detectedBrand || '').trim();
  const brandStems = buildBrandStems(clientBrand, clientExtract.detectedBrand, websiteUrl);

  // 2. Parallel: Google Autocomplete expansion on business services + light competitor gap scan
  const seedQueries = String(businessContext?.productsServices || '')
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4)
    .slice(0, 3);

  const geoHint = String(businessContext?.geography || '').split(',')[0].trim();

  const verifiedCompetitors = (Array.isArray(competitors) ? competitors : [])
    .filter((c) => c && typeof c.url === 'string' && c.url.trim().length > 0)
    .slice(0, 2);

  const [suggestBatches, compExtracts] = await Promise.all([
    Promise.all(
      seedQueries.map(async (q) => {
        const localized = geoHint && !q.toLowerCase().includes(geoHint.toLowerCase()) ? `${q} ${geoHint}` : q;
        const [baseSug, geoSug] = await Promise.all([
          fetchGoogleAutocomplete(q, { geo, language }),
          localized !== q ? fetchGoogleAutocomplete(localized, { geo, language }) : Promise.resolve([]),
        ]);
        return [...new Set([...baseSug.slice(0, 3), ...geoSug.slice(0, 2)])];
      })
    ),
    Promise.allSettled(
      verifiedCompetitors.map((comp) =>
        extractKeywordsFromSources({
          websiteUrl: comp.url,
          crawlInternalPages: true,
          maxPages: 3,
          clientBrand: comp.name,
          maxKeywords: 8,
        }).then((res) => ({ compName: comp.name, res }))
      )
    ),
  ]);

  // 3. Merge & classify all candidates cleanly
  const seen = new Set();
  const auditedKeywords = [];

  for (const item of clientExtract.keywords) {
    const key = item.keyword.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const sourceType = item.sources.some((s) => s.startsWith('asset:'))
      ? 'client_asset'
      : 'client_site';

    const validation = classifyValidationBucket({
      keyword: item.keyword,
      intent: item.intent,
      sources: item.sources,
      sourceType,
      brandStems,
      primaryBrand: effectiveBrand,
      businessTokens,
      language,
    });

    auditedKeywords.push({
      ...item,
      sourceType,
      sourceUrl: item.sourceUrl || null,
      onSite: true,
      isGap: false,
      bucketReason: validation.validationReason,
      ...validation,
    });
  }

  const isEs = String(language || 'en').toLowerCase().startsWith('es');
  const siteCorpusText = [
    ...clientExtract.crawledPages.map((p) => `${p.title || ''} ${p.url || ''}`),
    ...clientExtract.keywords.map((k) => `${k.keyword} ${k.sampleContext || ''}`),
  ]
    .join(' ')
    .toLowerCase();

  // Add real Google Search Suggest expansions for core services
  for (const batch of suggestBatches) {
    for (const suggestion of batch) {
      const cleaned = suggestion.trim().toLowerCase();
      if (!cleaned || seen.has(cleaned)) continue;
      if (isProprietaryTerm(cleaned, brandStems, effectiveBrand)) continue;
      seen.add(cleaned);
      const alreadyOnSite = siteCorpusText.includes(cleaned);
      const reason = alreadyOnSite
        ? isEs
          ? 'Consulta real de Google que ya se refleja parcialmente en el sitio web del cliente.'
          : 'Live Google Search query already partially reflected on the client’s website.'
        : isEs
          ? 'Consulta comercial real en Google ausente en el sitio actual del cliente (brecha recomendada).'
          : 'High-intent Google Search query not yet found on the client’s live site (recommended gap).';
      auditedKeywords.push({
        keyword: cleaned,
        intent: 'commercial',
        monthlySearchVolume: 2400,
        topicCluster: 'market-demand',
        relevanceScore: 86,
        occurrences: 1,
        sources: ['google-suggest'],
        sourceUrl: `https://www.google.com/search?q=${encodeURIComponent(cleaned)}`,
        onSite: alreadyOnSite,
        isGap: !alreadyOnSite,
        sampleContext: isEs ? 'Sugerencia real de Google' : 'Live Google Search Suggest query',
        sourceType: 'search_suggest',
        validationCategory: 'core_service',
        recommendedKeep: true,
        validationReason: reason,
        bucketReason: reason,
      });
    }
  }

  // Add non-branded competitor gap keywords
  for (const compOutcome of compExtracts) {
    if (compOutcome.status !== 'fulfilled') continue;
    const { compName, res } = compOutcome.value;
    const compObj = verifiedCompetitors.find((c) => c.name === compName);
    const compStems = buildBrandStems(compName, res.detectedBrand, '');
    for (const item of res.keywords.slice(0, 4)) {
      const key = item.keyword.toLowerCase();
      if (seen.has(key)) continue;
      if (isProprietaryTerm(key, compStems, compName)) continue;
      if (isProprietaryTerm(key, brandStems, effectiveBrand)) continue;
      seen.add(key);
      const alreadyOnSite = siteCorpusText.includes(key);
      const reason = alreadyOnSite
        ? isEs
          ? `Tema de categoría compartido con ${compName} y presente en el sitio del cliente.`
          : `Shared category topic also surfaced on competitor ${compName}'s site.`
        : isEs
          ? `Brecha de categoría detectada en ${compName} que aún no cubre el sitio del cliente.`
          : `Category gap found on competitor ${compName}'s website missing from the client’s site.`;
      auditedKeywords.push({
        ...item,
        sources: [`competitor:${compName}`],
        sourceUrl: item.sourceUrl || compObj?.url || null,
        onSite: alreadyOnSite,
        isGap: !alreadyOnSite,
        sourceType: 'competitor_gap',
        validationCategory: 'core_service',
        recommendedKeep: true,
        validationReason: reason,
        bucketReason: reason,
      });
    }
  }

  // Detect primary industry & sub-categories for the Industry Snapshot panel
  const fullCorpus = `${effectiveBrand} ${businessText} ${siteCorpusText}`;
  const subCategories = [];
  const subCategoryRules = [
    { re: /\b(playground|parque\s+infantil|juego\s+libre|indoor\s+play|niñ[oa]s?)\b/i, en: 'Indoor Playground', es: 'Parque Infantil / Playground' },
    { re: /\b(cumpleaños|fiestas?|celebraciones?|birthday|party\s+rooms?)\b/i, en: 'Kids Birthday Venues', es: 'Fiestas y Cumpleaños' },
    { re: /\b(estimulaci[oó]n|beb[eé]s?|after\s*school|talleres?|workshops?|clases?\s+para\s+niñ|vacacional)/i, en: 'Early Childhood / Workshops', es: 'Estimulación y Talleres' },
    { re: /\b(caf[eé]|cafeter[ií]a|coffee|bakery|snacks?|brunch|restaurante)\b/i, en: 'Family Café', es: 'Café Familiar' },
    { re: /\b(coworking|oficinas?\s+privadas?|salas?\s+de\s+reuni[oó]n|workspace)\b/i, en: 'Coworking & Offices', es: 'Coworking y Oficinas' },
    { re: /\b(saas|software|cloud|api|plataforma|crm|automatizaci[oó]n)\b/i, en: 'Software & SaaS', es: 'Software y SaaS' },
    { re: /\b(cl[ií]nica|m[eé]dic|salud|odontolog|terapia|bienestar|wellness)\b/i, en: 'Healthcare & Wellness', es: 'Salud y Bienestar' },
    { re: /\b(tienda|ecommerce|env[ií]os?|cat[aá]logo|comprar)\b/i, en: 'E-commerce & Retail', es: 'Comercio Electrónico' },
    { re: /\b(agencia|consultor[ií]a|marketing|branding|estrategia)\b/i, en: 'Consulting & Agency', es: 'Consultoría y Agencia' },
  ];
  for (const r of subCategoryRules) {
    if (r.re.test(fullCorpus)) {
      subCategories.push(isEs ? r.es : r.en);
    }
  }
  const hasKidsVertical = subCategories.some((c) =>
    /playground|parque|cumpleaños|birthday|estimulaci|early childhood/i.test(c)
  );
  const primaryIndustry = hasKidsVertical
    ? isEs
      ? 'Entretenimiento Infantil, Eventos y Aprendizaje Temprano'
      : 'Children’s Entertainment, Events & Early Learning'
    : subCategories[0] || (isEs ? 'Servicios Comerciales y Locales' : 'Commercial & Local Services');

  const topCrawledPages = [...(clientExtract.crawledPages || [])]
    .sort((a, b) => (b.keywordCount || 0) - (a.keywordCount || 0) || (b.wordCount || 0) - (a.wordCount || 0))
    .slice(0, 8)
    .map((p) => ({
      url: p.url,
      title: String(p.title || p.url).slice(0, 120),
      keywordCount: Number(p.keywordCount || 0),
      wordCount: Number(p.wordCount || 0),
    }));

  const flaggedAnomalies = (clientExtract.flaggedAnomalies || []).slice(0, 8);
  const finalKeywords = auditedKeywords.slice(0, 40);
  const siteKeywordCount = finalKeywords.filter((k) => k.onSite).length;
  const gapKeywordCount = finalKeywords.filter((k) => k.isGap).length;

  const summary = {
    coreService: finalKeywords.filter((k) => k.validationCategory === 'core_service').length,
    proprietary: finalKeywords.filter((k) => k.validationCategory === 'proprietary').length,
    offTopic: finalKeywords.filter((k) => k.validationCategory === 'off_topic').length,
    onSiteCount: siteKeywordCount,
    gapCount: gapKeywordCount,
  };

  return {
    detectedBrand: effectiveBrand || null,
    crawledPages: clientExtract.crawledPages,
    flaggedAnomalies,
    industrySnapshot: {
      primaryIndustry,
      subCategories: subCategories.slice(0, 5),
      topCrawledPages,
      flaggedAnomalies,
      siteKeywordCount,
      gapKeywordCount,
    },
    discoveredLinksCount: clientExtract.discoveredLinksCount,
    sitemapUrlsCount: clientExtract.sitemapUrlsCount,
    analyzedAssets: clientExtract.analyzedAssets,
    warnings: clientExtract.warnings,
    summary,
    keywords: finalKeywords,
  };
}
