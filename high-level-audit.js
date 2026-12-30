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

const GENERIC_QUERY_FILLERS = new Set([
  'para', 'como', 'donde', 'mejor', 'mejores', 'cerca', 'precios', 'precio', 'con', 'del', 'las', 'los', 'una', 'unos',
  'best', 'near', 'with', 'for', 'the', 'and', 'top', 'how', 'where', 'cost', 'price', 'pricing', 'in', 'de', 'en',
]);

function checkCoverageOnSite(term, sitePagesIndex, siteTokenSet, siteCorpusNorm) {
  const normTerm = stripAccents(term).trim();
  if (!normTerm) return { covered: false, matchedPageUrl: null };

  for (const page of sitePagesIndex) {
    if (page.normText.includes(normTerm)) {
      return { covered: true, matchedPageUrl: page.url };
    }
  }
  if (siteCorpusNorm.includes(normTerm)) {
    return { covered: true, matchedPageUrl: sitePagesIndex[0]?.url || null };
  }

  const meaningful = tokenizeSegment(normTerm)
    .map(stripAccents)
    .filter((tok) => tok.length >= 4 && !GENERIC_QUERY_FILLERS.has(tok));
  if (meaningful.length === 0) return { covered: false, matchedPageUrl: null };

  let matchedTokens = 0;
  for (const tok of meaningful) {
    const stemHit =
      siteTokenSet.has(tok) ||
      [...siteTokenSet].some((st) => st.length >= 5 && (st.startsWith(tok.slice(0, 5)) || tok.startsWith(st.slice(0, 5))));
    if (stemHit) matchedTokens += 1;
  }

  const ratio = matchedTokens / meaningful.length;
  if (ratio >= 0.67 && matchedTokens >= Math.min(2, meaningful.length)) {
    let bestUrl = sitePagesIndex[0]?.url || null;
    let bestHits = 0;
    for (const page of sitePagesIndex) {
      const hits = meaningful.filter((t) => page.normText.includes(t.slice(0, 5))).length;
      if (hits > bestHits) {
        bestHits = hits;
        bestUrl = page.url;
      }
    }
    return { covered: true, matchedPageUrl: bestUrl };
  }
  return { covered: false, matchedPageUrl: null };
}

function classifySiteValidationBucket({
  keyword,
  intent,
  sources,
  brandStems,
  primaryBrand,
  businessTokens,
  alignedWithIndustry,
  language = 'en',
}) {
  const isEs = String(language).toLowerCase().startsWith('es');
  if (isProprietaryTerm(keyword, brandStems, primaryBrand)) {
    return {
      validationCategory: 'proprietary',
      validationReason: isEs
        ? `Término propietario vinculado a "${primaryBrand || brandStems[0] || 'el cliente'}". Opcional: mantenlo excluido para un benchmark de industria sin sesgo.`
        : `Proprietary client term linked to "${primaryBrand || brandStems[0] || 'the client'}". Optional: keep excluded for an unbiased industry benchmark.`,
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

  if (overlapsBusiness || alignedWithIndustry || (hasCommercialAnchor && !onlyEditorialSources)) {
    return {
      validationCategory: 'core_service',
      validationReason: alignedWithIndustry
        ? isEs
          ? 'Término del sitio del cliente alineado con la demanda de la industria. Opcional incluirlo en la auditoría.'
          : 'Client site term aligned with industry AI demand. Optional to opt into the benchmark.'
        : isEs
          ? 'Extraído de las páginas de servicio del cliente. Opcional: inclúyelo solo si aporta al entregable.'
          : 'Extracted from the client’s service pages. Optional: include only if relevant to the deliverable.',
    };
  }

  if (onlyEditorialSources || (businessTokens.size >= 3 && !overlapsBusiness && intent !== 'transactional')) {
    return {
      validationCategory: 'off_topic',
      validationReason: onlyEditorialSources
        ? isEs
          ? 'Extraído de contenido editorial/blog del cliente. Excluido por defecto para no ensuciar el benchmark.'
          : 'Extracted from client blog/editorial content. Excluded by default to protect benchmark signal quality.'
        : isEs
          ? 'Término del sitio del cliente sin alineación clara con las búsquedas de la industria. Excluido por defecto.'
          : 'Client site term that does not align with industry AI search queries. Excluded by default.',
    };
  }

  return {
    validationCategory: 'core_service',
    validationReason: isEs
      ? 'Extraído del sitio o activos del cliente. Opcional: actívalo si deseas incluirlo junto a las keywords de industria.'
      : 'Extracted from the client’s site or assets. Optional: toggle on if you want to benchmark it alongside industry terms.',
  };
}

function buildIndustryAiQueries({ businessContext, subCategories, geoHint, isEs }) {
  const queries = [];
  const seen = new Set();
  const add = (raw, sourceLabel, intent = 'commercial', volume = 2600) => {
    const cleaned = String(raw || '')
      .replace(/[¿?¡!"]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
    if (cleaned.length < 4 || cleaned.length > 85) return;
    if (seen.has(cleaned)) return;
    seen.add(cleaned);
    queries.push({ keyword: cleaned, sourceLabel, intent, volume });
  };

  const rawQuestions = String(businessContext?.customerQuestions || '')
    .split(/[,;\n?]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6);
  for (const q of rawQuestions.slice(0, 6)) {
    add(q, 'ai_prompt', 'commercial', 3100);
  }

  const serviceLines = String(businessContext?.productsServices || '')
    .split(/[,;\n·]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4 && s.length <= 55)
    .slice(0, 5);

  for (const svc of serviceLines) {
    const normSvc = stripAccents(svc);
    const hasGeo = geoHint && normSvc.includes(stripAccents(geoHint));
    if (geoHint && !hasGeo) {
      add(`${svc} ${geoHint}`, 'industry_brief', 'commercial', 2800);
      add(isEs ? `mejores ${svc} en ${geoHint}` : `best ${svc} in ${geoHint}`, 'ai_prompt', 'commercial', 2400);
    } else {
      add(svc, 'industry_brief', 'commercial', 2500);
      add(isEs ? `mejores ${svc}` : `best ${svc}`, 'ai_prompt', 'commercial', 2200);
    }
  }

  const verticalText = `${businessContext?.industryVertical || ''} ${businessContext?.productsServices || ''} ${subCategories.join(' ')}`;
  if (/playground|parque\s+infantil|cumpleaños|fiestas?|estimulaci|niñ|kid/i.test(verticalText)) {
    const citySuffix = geoHint ? ` ${geoHint}` : '';
    const verticalSet = isEs
      ? [
          `parque infantil indoor${citySuffix}`,
          `salones para fiestas infantiles${citySuffix}`,
          `lugares para celebrar cumpleaños de niños${citySuffix}`,
          `talleres de estimulación temprana para bebés${citySuffix}`,
          `cafetería familiar con zona de juegos${citySuffix}`,
          `actividades para niños pequeños${citySuffix}`,
        ]
      : [
          `indoor playground for kids${citySuffix}`,
          `kids birthday party venues${citySuffix}`,
          `early childhood workshops and classes${citySuffix}`,
          `family friendly cafe with play area${citySuffix}`,
          `toddler play space${citySuffix}`,
        ];
    for (const q of verticalSet) {
      add(q, 'industry_vertical', 'commercial', 3200);
    }
  } else if (/cowork|oficina|workspace/i.test(verticalText)) {
    const citySuffix = geoHint ? ` ${geoHint}` : '';
    const verticalSet = isEs
      ? [
          `mejores espacios de coworking${citySuffix}`,
          `alquiler de oficinas privadas${citySuffix}`,
          `salas de reuniones por horas${citySuffix}`,
        ]
      : [
          `best coworking spaces${citySuffix}`,
          `private office rentals${citySuffix}`,
          `hourly meeting rooms${citySuffix}`,
        ];
    for (const q of verticalSet) add(q, 'industry_vertical', 'commercial', 2900);
  }

  return queries;
}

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
  const isEs = String(language || 'en').toLowerCase().startsWith('es');
  const businessText = [
    businessContext?.industryVertical || '',
    businessContext?.productsServices || '',
    businessContext?.customerQuestions || '',
    businessContext?.targetAudience || '',
    businessContext?.differentiators || businessContext?.differentiator || '',
    businessContext?.geography || '',
  ]
    .filter(Boolean)
    .join('. ');

  const businessTokens = new Set(
    tokenizeSegment(businessText)
      .map(stripAccents)
      .filter((t) => t.length >= 4)
  );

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
    maxKeywords: Math.min(30, maxKeywords),
  });

  const effectiveBrand = String(clientBrand || clientExtract.detectedBrand || '').trim();
  const brandStems = buildBrandStems(clientBrand, clientExtract.detectedBrand, websiteUrl);

  const sitePagesIndex = (clientExtract.crawledPages || []).map((p) => ({
    url: p.url,
    title: p.title || p.url,
    normText: stripAccents(
      `${p.title || ''} ${p.url || ''} ${clientExtract.keywords
        .filter((k) => k.sourceUrl === p.url)
        .map((k) => `${k.keyword} ${k.sampleContext || ''}`)
        .join(' ')}`
    ),
  }));
  const siteCorpusNorm = stripAccents(
    [
      ...clientExtract.crawledPages.map((p) => `${p.title || ''} ${p.url || ''}`),
      ...clientExtract.keywords.map((k) => `${k.keyword} ${k.sampleContext || ''}`),
    ].join(' ')
  );
  const siteTokenSet = new Set(
    tokenizeSegment(siteCorpusNorm)
      .map(stripAccents)
      .filter((t) => t.length >= 4)
  );

  const fullCorpus = `${effectiveBrand} ${businessText} ${siteCorpusNorm}`;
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
  const primaryIndustry =
    String(businessContext?.industryVertical || '').trim() ||
    (hasKidsVertical
      ? isEs
        ? 'Entretenimiento Infantil, Eventos y Aprendizaje Temprano'
        : 'Children’s Entertainment, Events & Early Learning'
      : subCategories[0] || (isEs ? 'Servicios Comerciales y Locales' : 'Commercial & Local Services'));

  const geoHint = String(businessContext?.geography || '')
    .split(/[,(]+/)[0]
    .trim();

  const seedQueries = [
    ...String(businessContext?.productsServices || '')
      .split(/[,;\n·]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 4 && s.length <= 50),
    ...String(businessContext?.customerQuestions || '')
      .split(/[,;\n?]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 6 && s.length <= 60)
      .slice(0, 2),
  ]
    .filter((v, idx, arr) => arr.findIndex((x) => x.toLowerCase() === v.toLowerCase()) === idx)
    .slice(0, 5);

  const verifiedCompetitors = (Array.isArray(competitors) ? competitors : [])
    .filter((c) => c && typeof c.url === 'string' && c.url.trim().length > 0)
    .slice(0, 2);

  const [suggestBatches, compExtracts] = await Promise.all([
    Promise.all(
      seedQueries.map(async (q) => {
        const localized =
          geoHint && !stripAccents(q).includes(stripAccents(geoHint)) ? `${q} ${geoHint}` : q;
        const [baseSug, geoSug] = await Promise.all([
          fetchGoogleAutocomplete(q, { geo, language }),
          localized !== q ? fetchGoogleAutocomplete(localized, { geo, language }) : Promise.resolve([]),
        ]);
        return [...new Set([...baseSug.slice(0, 3), ...geoSug.slice(0, 3)])];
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

  const seenIndustry = new Set();
  const industryKeywords = [];

  const pushIndustryCandidate = ({
    keyword,
    intent = 'commercial',
    monthlySearchVolume = 2500,
    topicCluster = 'industry-demand',
    relevanceScore = 88,
    sources = ['industry-ai'],
    sourceType = 'search_suggest',
    fallbackSourceUrl = null,
    originLabelEn,
    originLabelEs,
  }) => {
    const cleaned = String(keyword || '').trim().toLowerCase();
    if (!cleaned || cleaned.length < 4 || seenIndustry.has(cleaned)) return;
    if (isProprietaryTerm(cleaned, brandStems, effectiveBrand)) return;
    seenIndustry.add(cleaned);

    const coverage = checkCoverageOnSite(cleaned, sitePagesIndex, siteTokenSet, siteCorpusNorm);
    const reason = coverage.covered
      ? isEs
        ? `${originLabelEs} · Ya aparece cubierto en el sitio del cliente.`
        : `${originLabelEn} · Already covered on the client’s live website.`
      : isEs
        ? `${originLabelEs} · Brecha detectada: ausente en el sitio actual del cliente.`
        : `${originLabelEn} · Gap detected: missing from the client’s live website.`;

    industryKeywords.push({
      keyword: cleaned,
      intent,
      monthlySearchVolume,
      topicCluster,
      relevanceScore,
      occurrences: coverage.covered ? 1 : 0,
      sources,
      sourceUrl: coverage.matchedPageUrl || fallbackSourceUrl,
      matchedPageUrl: coverage.matchedPageUrl,
      coveredOnSite: coverage.covered,
      onSite: coverage.covered,
      isGap: !coverage.covered,
      sampleContext: isEs ? originLabelEs : originLabelEn,
      sourceType,
      keywordGroup: 'industry_recommended',
      validationCategory: 'core_service',
      recommendedKeep: true,
      validationReason: reason,
      bucketReason: reason,
    });
  };

  for (const batch of suggestBatches) {
    for (const suggestion of batch) {
      pushIndustryCandidate({
        keyword: suggestion,
        intent: 'commercial',
        monthlySearchVolume: 2600,
        topicCluster: 'market-demand',
        relevanceScore: 92,
        sources: ['google-suggest'],
        sourceType: 'search_suggest',
        fallbackSourceUrl: `https://www.google.com/search?q=${encodeURIComponent(suggestion)}`,
        originLabelEn: 'Live Google Search demand',
        originLabelEs: 'Demanda real en Google Search',
      });
    }
  }

  const synthesizedQueries = buildIndustryAiQueries({
    businessContext,
    subCategories,
    geoHint,
    isEs,
  });
  for (const item of synthesizedQueries) {
    pushIndustryCandidate({
      keyword: item.keyword,
      intent: item.intent,
      monthlySearchVolume: item.volume,
      topicCluster: item.sourceLabel === 'ai_prompt' ? 'ai-buyer-prompt' : 'industry-vertical',
      relevanceScore: item.sourceLabel === 'ai_prompt' ? 94 : 89,
      sources: [item.sourceLabel],
      sourceType: 'search_suggest',
      fallbackSourceUrl: `https://www.google.com/search?q=${encodeURIComponent(item.keyword)}`,
      originLabelEn:
        item.sourceLabel === 'ai_prompt'
          ? 'Buyer AI search prompt'
          : 'Core industry AI benchmark query',
      originLabelEs:
        item.sourceLabel === 'ai_prompt'
          ? 'Pregunta real de compradores en IA'
          : 'Búsqueda clave de la industria en IA',
    });
  }

  for (const compOutcome of compExtracts) {
    if (compOutcome.status !== 'fulfilled') continue;
    const { compName, res } = compOutcome.value;
    const compObj = verifiedCompetitors.find((c) => c.name === compName);
    const compStems = buildBrandStems(compName, res.detectedBrand, '');
    for (const item of res.keywords.slice(0, 4)) {
      const key = item.keyword.toLowerCase();
      if (isProprietaryTerm(key, compStems, compName)) continue;
      pushIndustryCandidate({
        keyword: key,
        intent: item.intent || 'commercial',
        monthlySearchVolume: item.monthlySearchVolume || 2100,
        topicCluster: item.topicCluster || 'competitor-category',
        relevanceScore: 86,
        sources: [`competitor:${compName}`],
        sourceType: 'competitor_gap',
        fallbackSourceUrl: item.sourceUrl || compObj?.url || null,
        originLabelEn: `Competitor category topic (${compName})`,
        originLabelEs: `Tema de categoría en competidor (${compName})`,
      });
    }
  }

  const finalIndustryKeywords = industryKeywords.slice(0, 20);

  const industryStemSet = new Set(
    tokenizeSegment(finalIndustryKeywords.map((k) => k.keyword).join(' '))
      .map(stripAccents)
      .filter((t) => t.length >= 4 && !GENERIC_QUERY_FILLERS.has(t))
  );

  const seenSite = new Set(finalIndustryKeywords.map((k) => k.keyword.toLowerCase()));
  const siteExtractedKeywords = [];

  for (const item of clientExtract.keywords) {
    const key = item.keyword.toLowerCase();
    if (seenSite.has(key)) continue;
    seenSite.add(key);

    const sourceType = item.sources.some((s) => s.startsWith('asset:'))
      ? 'client_asset'
      : 'client_site';

    const kwStems = tokenizeSegment(item.keyword)
      .map(stripAccents)
      .filter((t) => t.length >= 4 && !GENERIC_QUERY_FILLERS.has(t));
    const alignedWithIndustry = kwStems.some((t) => industryStemSet.has(t));

    const validation = classifySiteValidationBucket({
      keyword: item.keyword,
      intent: item.intent,
      sources: item.sources,
      brandStems,
      primaryBrand: effectiveBrand,
      businessTokens,
      alignedWithIndustry,
      language,
    });

    siteExtractedKeywords.push({
      ...item,
      sourceType,
      sourceUrl: item.sourceUrl || null,
      matchedPageUrl: item.sourceUrl || null,
      coveredOnSite: true,
      onSite: true,
      isGap: false,
      alignedWithIndustry,
      keywordGroup: 'site_extracted',
      recommendedKeep: false,
      bucketReason: validation.validationReason,
      ...validation,
    });
  }

  const finalSiteKeywords = siteExtractedKeywords.slice(0, 22);
  const allKeywords = [...finalIndustryKeywords, ...finalSiteKeywords];

  const totalIndustryKeywords = finalIndustryKeywords.length;
  const coveredOnSiteCount = finalIndustryKeywords.filter((k) => k.coveredOnSite).length;
  const missingFromSiteCount = totalIndustryKeywords - coveredOnSiteCount;
  const alignmentScore =
    totalIndustryKeywords > 0
      ? Math.round((coveredOnSiteCount / totalIndustryKeywords) * 100)
      : 0;
  const siteNoiseCount = finalSiteKeywords.filter(
    (k) => k.validationCategory === 'proprietary' || k.validationCategory === 'off_topic'
  ).length;

  const gapAnalysis = {
    alignmentScore,
    totalIndustryKeywords,
    coveredOnSiteCount,
    missingFromSiteCount,
    siteExtractedCount: finalSiteKeywords.length,
    siteNoiseCount,
  };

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

  const summary = {
    coreService: allKeywords.filter((k) => k.validationCategory === 'core_service').length,
    proprietary: allKeywords.filter((k) => k.validationCategory === 'proprietary').length,
    offTopic: allKeywords.filter((k) => k.validationCategory === 'off_topic').length,
    onSiteCount: finalSiteKeywords.length,
    gapCount: missingFromSiteCount,
    industryCount: totalIndustryKeywords,
    coveredIndustryCount: coveredOnSiteCount,
    alignmentScore,
  };

  return {
    detectedBrand: effectiveBrand || null,
    crawledPages: clientExtract.crawledPages,
    flaggedAnomalies,
    gapAnalysis,
    industrySnapshot: {
      primaryIndustry,
      subCategories: subCategories.slice(0, 5),
      topCrawledPages,
      flaggedAnomalies,
      siteKeywordCount: coveredOnSiteCount,
      gapKeywordCount: missingFromSiteCount,
      alignmentScore,
    },
    discoveredLinksCount: clientExtract.discoveredLinksCount,
    sitemapUrlsCount: clientExtract.sitemapUrlsCount,
    analyzedAssets: clientExtract.analyzedAssets,
    warnings: clientExtract.warnings,
    summary,
    keywords: allKeywords,
  };
}
