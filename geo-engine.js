import crypto from 'node:crypto';

const DEFAULT_PROMPTS = [
  'What are the best solutions for {keyword}?',
  'Compare the leading providers for {keyword} and cite authoritative sources.',
];

const VALID_ENGINES = new Set(['chatgpt', 'perplexity', 'gemini', 'claude']);
const VALID_INTENTS = new Set(['commercial', 'informational', 'transactional', 'navigational']);

const AUTHORITY_WEIGHTS = {
  citationRate: 0.3,
  mentionRate: 0.2,
  prominence: 0.2,
  sentiment: 0.1,
  serpVisibility: 0.1,
  aiOverviewCitation: 0.1,
};

function createDeterministicRng(...parts) {
  const key = parts.map((p) => String(p).toLowerCase()).join('::');
  const hash = crypto.createHash('sha256').update(key).digest();
  let state = hash.readUInt32BE(0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundTo(value, decimals = 2) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function prominenceToScore(rank) {
  if (rank == null) return 0;
  if (rank === 1) return 100;
  if (rank === 2) return 80;
  if (rank === 3) return 65;
  return Math.max(15, 100 - 15 * (rank - 1));
}

function serpRankToScore(rank, maxRank = 20) {
  if (rank == null || rank > maxRank) return 0;
  return roundTo(((maxRank - rank + 1) / maxRank) * 100, 2);
}

function normalizeSentiment(score) {
  return Math.max(0, Math.min(100, (score + 1) * 50));
}

function computeLlmVisibilityScore(mentions) {
  if (!mentions.length) return 0;
  const total = mentions.reduce((acc, m) => {
    if (!m.mentioned) return acc;
    const mentionComp = 100;
    const citationComp = m.citedWithLink ? 100 : 0;
    const prominenceComp = prominenceToScore(m.prominenceRank);
    const sentimentComp = normalizeSentiment(m.sentimentScore);
    return acc + 0.35 * mentionComp + 0.35 * citationComp + 0.2 * prominenceComp + 0.1 * sentimentComp;
  }, 0);
  return roundTo(total / mentions.length, 2);
}

function classifySwot({
  keyword,
  intent,
  brandName,
  language = 'en',
  clientVisibility,
  topCompetitor,
  topCompetitorVisibility,
  clientSerpRank,
  monthlySearchVolume,
  strongVisibility,
  weakVisibility,
}) {
  const isEs = String(language).toLowerCase().startsWith('es');
  const gap = roundTo(clientVisibility - topCompetitorVisibility, 2);
  const rival = topCompetitor || (isEs ? 'la competencia' : 'competitors');
  const selfLabel = brandName || (isEs ? 'tu marca' : 'your brand');
  const hasStrongSerp = clientSerpRank != null && clientSerpRank <= 5;
  const threatMargin = 10;
  const contestedTolerance = 5;

  const intentEs = {
    commercial: 'comercial',
    informational: 'informativa',
    transactional: 'transaccional',
    navigational: 'de navegación',
  }[intent] || 'comercial';

  if (clientVisibility >= strongVisibility && gap >= -contestedTolerance) {
    if (isEs) {
      const leadDesc =
        gap >= 0
          ? `superando a ${rival} por +${gap.toFixed(1)} pts`
          : `manteniendo paridad con ${rival} (${gap.toFixed(1)} pts)`;
      return {
        category: 'strength',
        rationale: `Fuerte visibilidad en IA (${clientVisibility.toFixed(1)}/100), ${leadDesc}.`,
        recommendedAction:
          'Defiende tu cuota de citas actualizando contenido propio, datos estructurados (Schema) y menciones externas de autoridad.',
      };
    }
    const leadDesc =
      gap >= 0
        ? `leads ${rival} by +${gap.toFixed(1)} pts`
        : `maintains parity with ${rival} (${gap.toFixed(1)} pts)`;
    return {
      category: 'strength',
      rationale: `Strong AI visibility (${clientVisibility.toFixed(1)}/100) and ${leadDesc}.`,
      recommendedAction:
        'Defend your citation share by refreshing primary content, structured schema, and authoritative third-party mentions.',
    };
  }

  if (topCompetitorVisibility >= strongVisibility && (gap <= -threatMargin || hasStrongSerp)) {
    if (hasStrongSerp && clientVisibility < strongVisibility) {
      if (isEs) {
        return {
          category: 'threat',
          rationale: `Brecha de Google a IA: ${selfLabel} posiciona #${clientSerpRank} en búsqueda orgánica, pero ${rival} domina las respuestas de IA (${topCompetitorVisibility.toFixed(1)} vs ${clientVisibility.toFixed(1)}).`,
          recommendedAction: `Revisa las páginas citadas de ${rival}; agrega bloques de respuesta claros, tablas comparativas y datos verificables para convertir tu posición en Google en citas de IA.`,
        };
      }
      return {
        category: 'threat',
        rationale: `SERP-to-AI gap: ${selfLabel} ranks #${clientSerpRank} organically, but ${rival} dominates AI answers (${topCompetitorVisibility.toFixed(1)} vs ${clientVisibility.toFixed(1)}).`,
        recommendedAction: `Audit pages cited for ${rival}; add concise answer blocks, comparison tables, and verifiable facts to convert your search rank into AI citations.`,
      };
    }
    if (isEs) {
      return {
        category: 'threat',
        rationale: `${rival} domina la visibilidad en IA (${topCompetitorVisibility.toFixed(1)}/100) con una ventaja de ${Math.abs(gap).toFixed(1)} pts sobre ${selfLabel} (${clientVisibility.toFixed(1)}/100).`,
        recommendedAction: `Crea contenido de posicionamiento frente a ${rival}: publica pruebas de valor, consigue menciones externas de autoridad y responde preguntas de intención ${intentEs}.`,
      };
    }
    return {
      category: 'threat',
      rationale: `${rival} dominates AI visibility (${topCompetitorVisibility.toFixed(1)}/100) with a ${Math.abs(gap).toFixed(1)}-pt lead over ${selfLabel} (${clientVisibility.toFixed(1)}/100).`,
      recommendedAction: `Launch targeted counter-positioning against ${rival}: publish benchmark proof, earn authoritative external mentions, and optimize for ${intent} prompt patterns.`,
    };
  }

  const isUncontested =
    clientVisibility < strongVisibility &&
    topCompetitorVisibility < strongVisibility &&
    (topCompetitorVisibility < weakVisibility || clientVisibility >= topCompetitorVisibility);

  if (isUncontested) {
    if (isEs) {
      const volNote =
        monthlySearchVolume > 0
          ? ` (${monthlySearchVolume.toLocaleString('es-ES')} búsquedas mensuales)`
          : '';
      return {
        category: 'opportunity',
        rationale: `Espacio abierto en IA sin líder claro${volNote}: ${selfLabel} (${clientVisibility.toFixed(1)}) y ${rival} (${topCompetitorVisibility.toFixed(1)}) siguen por debajo del umbral de autoridad.`,
        recommendedAction: `Publica una página pilar definitiva para "${keyword}" con preguntas frecuentes (FAQ Schema), detalles concretos y definiciones claras para capturar liderazgo primero.`,
      };
    }
    const volNote =
      monthlySearchVolume > 0 ? ` (${monthlySearchVolume.toLocaleString('en-US')} monthly searches)` : '';
    return {
      category: 'opportunity',
      rationale: `Uncontested AI whitespace${volNote}: ${selfLabel} (${clientVisibility.toFixed(1)}) and ${rival} (${topCompetitorVisibility.toFixed(1)}) both sit below the authority threshold.`,
      recommendedAction: `Publish definitive, citation-ready pillar content for "${keyword}" with FAQ schema, clear details, and structured answers to capture first-mover AI authority.`,
    };
  }

  if (isEs) {
    return {
      category: 'weakness',
      rationale: `Presencia en IA por debajo del objetivo (${clientVisibility.toFixed(1)}/100), detrás de ${rival} (${topCompetitorVisibility.toFixed(1)}/100, diferencia de ${gap >= 0 ? '+' : ''}${gap.toFixed(1)} pts).`,
      recommendedAction: `Cierra la brecha en "${keyword}" reforzando profundidad de contenido, reseñas externas y comparativas claras de tus servicios.`,
    };
  }

  return {
    category: 'weakness',
    rationale: `Underperforming AI presence (${clientVisibility.toFixed(1)}/100) trailing ${rival} (${topCompetitorVisibility.toFixed(1)}/100, gap ${gap >= 0 ? '+' : ''}${gap.toFixed(1)} pts).`,
    recommendedAction: `Close the content and authority gap on "${keyword}" via deeper service pages, third-party reviews, and structured comparison assets.`,
  };
}

export function runGeoAuditComputation(input) {
  const clientBrand = String(input.clientBrand || '').trim();
  const language = String(input.language || 'en').toLowerCase().startsWith('es') ? 'es' : 'en';
  if (!clientBrand) {
    throw new Error('clientBrand is required.');
  }

  const seenBrands = new Set([clientBrand.toLowerCase()]);
  const competitors = [];
  const compMetaMap = new Map();
  if (Array.isArray(input.competitorProfiles)) {
    for (const entry of input.competitorProfiles) {
      const cleaned = String(entry?.name || '').trim();
      if (!cleaned) continue;
      const rel = entry?.relationship === 'indirect' ? 'indirect' : 'direct';
      const cat = String(entry?.category || '').trim() || 'General';
      compMetaMap.set(cleaned.toLowerCase(), {
        relationship: rel,
        category: cat,
        url: String(entry?.url || '').trim(),
      });
    }
  }
  for (const raw of Array.isArray(input.competitors) ? input.competitors : []) {
    const cleaned = String(typeof raw === 'string' ? raw : raw?.name || '').trim();
    if (cleaned && !seenBrands.has(cleaned.toLowerCase())) {
      seenBrands.add(cleaned.toLowerCase());
      competitors.push(cleaned);
      if (!compMetaMap.has(cleaned.toLowerCase())) {
        const rel = typeof raw === 'object' && raw?.relationship === 'indirect' ? 'indirect' : 'direct';
        const cat = (typeof raw === 'object' && String(raw?.category || '').trim()) || 'General';
        compMetaMap.set(cleaned.toLowerCase(), { relationship: rel, category: cat, url: '' });
      }
    }
  }
  if (!competitors.length) {
    throw new Error('At least one distinct competitor brand is required.');
  }

  const engines = (Array.isArray(input.engines) ? input.engines : ['chatgpt', 'perplexity', 'gemini', 'claude'])
    .map((e) => String(e).trim().toLowerCase())
    .filter((e) => VALID_ENGINES.has(e));
  const uniqueEngines = [...new Set(engines)];
  if (!uniqueEngines.length) {
    throw new Error('At least one valid generative engine is required.');
  }

  const seenKeywords = new Set();
  const keywords = [];
  for (const item of Array.isArray(input.keywords) ? input.keywords : []) {
    const term = String(item?.keyword || '').trim().replace(/\s+/g, ' ');
    if (!term || seenKeywords.has(term.toLowerCase())) continue;
    seenKeywords.add(term.toLowerCase());
    const rawIntent = String(item?.intent || 'commercial').trim().toLowerCase();
    const intent = VALID_INTENTS.has(rawIntent) ? rawIntent : 'commercial';
    const monthlySearchVolume = Math.max(0, Number.parseInt(item?.monthlySearchVolume ?? 0, 10) || 0);
    const topicCluster = String(item?.topicCluster || 'general').trim() || 'general';
    const sourceUrl = typeof item?.sourceUrl === 'string' && item.sourceUrl.trim() ? item.sourceUrl.trim() : null;
    const onSite = typeof item?.onSite === 'boolean' ? item.onSite : true;
    keywords.push({ keyword: term, intent, monthlySearchVolume, topicCluster, sourceUrl, onSite });
  }
  if (!keywords.length) {
    throw new Error('At least one keyword is required.');
  }
  if (keywords.length > 100) {
    throw new Error('Maximum of 100 keywords per audit run.');
  }

  const strongThreshold = Number(input.strongThreshold ?? 60);
  const weakThreshold = Number(input.weakThreshold ?? 35);
  if (!(weakThreshold >= 0 && weakThreshold < strongThreshold && strongThreshold <= 100)) {
    throw new Error('Thresholds must satisfy 0 <= weakThreshold < strongThreshold <= 100.');
  }
  const seed = Number.isFinite(Number(input.seed)) ? Math.trunc(Number(input.seed)) : 42;
  const allBrands = [clientBrand, ...competitors];

  // Collect signals across all keywords
  const mentionsByBrand = new Map(allBrands.map((b) => [b.toLowerCase(), []]));
  const serpsByBrand = new Map(allBrands.map((b) => [b.toLowerCase(), []]));
  const keywordPositions = [];
  const swotSummary = { strength: 0, weakness: 0, opportunity: 0, threat: 0 };

  for (const rec of keywords) {
    // 1. GSC telemetry for client
    const gscRng = createDeterministicRng('gsc', seed, clientBrand, rec.keyword);
    const baseVolume = rec.monthlySearchVolume || Math.floor(300 + gscRng() * 5700);
    const avgPosition = roundTo(1.4 + gscRng() * 22.6, 1);
    const impressions = Math.max(50, Math.floor(baseVolume * (0.35 + gscRng() * 0.8)));
    const expectedCtr = Math.max(0.008, Math.min(0.32, 0.34 / avgPosition ** 0.85));
    const ctr = roundTo(Math.min(1, Math.max(0.002, expectedCtr * (0.75 + gscRng() * 0.5))), 4);
    const clientGscClicks = Math.min(impressions, Math.round(impressions * ctr));

    // 2. SERP & AI Overview snapshot
    const serpKwRng = createDeterministicRng('serp_kw', seed, rec.keyword);
    const hasAiOverview = serpKwRng() < 0.72;
    const serpScored = allBrands
      .map((brand) => {
        const rng = createDeterministicRng('serp_brand', seed, rec.keyword, brand);
        return { score: 0.5 * 0.45 + rng() * 0.55, brand };
      })
      .sort((a, b) => b.score - a.score);

    const usedRanks = new Set();
    const serpByBrandForKw = new Map();
    for (const { score, brand } of serpScored) {
      const rng = createDeterministicRng('serp_rank', seed, rec.keyword, brand);
      let rank = Math.max(1, Math.min(20, Math.round((1 - score) * 18) + 1));
      while (usedRanks.has(rank)) rank += 1;
      usedRanks.add(rank);
      const citedInAiOverview = Boolean(
        hasAiOverview && (rank <= 5 || score > 0.68) && rng() < (rank <= 5 ? 0.65 : 0.25)
      );
      const serpEntry = { keyword: rec.keyword, rank, brand, hasAiOverview, citedInAiOverview };
      serpByBrandForKw.set(brand.toLowerCase(), serpEntry);
      serpsByBrand.get(brand.toLowerCase()).push(serpEntry);
    }

    // 3. LLM Prompt Probes
    const regimes = ['client_lead', 'competitor_lead', 'whitespace', 'contested'];
    const regimeRng = createDeterministicRng('llm_regime', seed, rec.keyword);
    const regime = regimes[Math.floor(regimeRng() * regimes.length)];
    const kwMentionsByBrand = new Map(allBrands.map((b) => [b.toLowerCase(), []]));

    for (const engine of uniqueEngines) {
      for (const template of DEFAULT_PROMPTS) {
        const scored = allBrands.map((brand, idx) => {
          const isClient = idx === 0;
          const rng = createDeterministicRng('llm_probe', seed, rec.keyword, engine, template, brand);
          let baseProb;
          if (regime === 'client_lead') {
            baseProb = isClient ? 0.85 : 0.3;
          } else if (regime === 'competitor_lead') {
            baseProb = isClient ? 0.24 : idx === 1 ? 0.84 : 0.45;
          } else if (regime === 'whitespace') {
            baseProb = isClient ? 0.25 : 0.22;
          } else {
            baseProb = isClient ? 0.62 : 0.6;
          }
          const noisyScore = Math.max(0, Math.min(1, baseProb + (rng() * 0.36 - 0.18)));
          const mentioned = rng() < noisyScore;
          return { score: noisyScore, brand, mentioned };
        });

        const mentionedOrder = [...scored]
          .filter((item) => item.mentioned)
          .sort((a, b) => b.score - a.score);
        const rankMap = new Map(mentionedOrder.map((item, i) => [item.brand, i + 1]));

        for (const { score, brand, mentioned } of scored) {
          const rng = createDeterministicRng('llm_sent', seed, rec.keyword, engine, template, brand);
          let mention;
          if (!mentioned) {
            mention = {
              brand,
              mentioned: false,
              citedWithLink: false,
              prominenceRank: null,
              sentimentScore: 0,
            };
          } else {
            const rank = rankMap.get(brand);
            const citeProb = rank === 1 ? 0.78 : rank === 2 ? 0.55 : 0.35;
            const citedWithLink = rng() < citeProb;
            const rawSentiment = (score - 0.35) * 1.4 + (rng() * 0.4 - 0.2);
            const sentimentScore = roundTo(Math.max(-1, Math.min(1, rawSentiment)), 3);
            mention = {
              brand,
              mentioned: true,
              citedWithLink,
              prominenceRank: rank,
              sentimentScore,
            };
          }
          kwMentionsByBrand.get(brand.toLowerCase()).push(mention);
          mentionsByBrand.get(brand.toLowerCase()).push(mention);
        }
      }
    }

    // 4. Keyword comparative positioning & SWOT
    const clientKey = clientBrand.toLowerCase();
    const clientSerp = serpByBrandForKw.get(clientKey);
    const clientLlmVisibility = computeLlmVisibilityScore(kwMentionsByBrand.get(clientKey));

    const competitorPositions = competitors
      .map((comp) => {
        const compKey = comp.toLowerCase();
        const compMentions = kwMentionsByBrand.get(compKey);
        const compSerp = serpByBrandForKw.get(compKey);
        const meta = compMetaMap.get(compKey) || { relationship: 'direct', category: 'General', url: '' };
        return {
          brand: comp,
          relationship: meta.relationship,
          category: meta.category,
          serpRank: compSerp ? compSerp.rank : null,
          llmVisibilityScore: computeLlmVisibilityScore(compMentions),
          citedCount: compMentions.filter((m) => m.citedWithLink).length,
          probeCount: compMentions.length,
        };
      })
      .sort((a, b) => b.llmVisibilityScore - a.llmVisibilityScore || (a.serpRank ?? 999) - (b.serpRank ?? 999));

    const topComp = competitorPositions[0] || null;
    const topCompVis = topComp ? topComp.llmVisibilityScore : 0;
    const visibilityGap = roundTo(clientLlmVisibility - topCompVis, 2);

    const decision = classifySwot({
      keyword: rec.keyword,
      intent: rec.intent,
      brandName: clientBrand,
      language,
      clientVisibility: clientLlmVisibility,
      topCompetitor: topComp ? topComp.brand : null,
      topCompetitorVisibility: topCompVis,
      clientSerpRank: clientSerp ? clientSerp.rank : null,
      monthlySearchVolume: rec.monthlySearchVolume,
      strongVisibility: strongThreshold,
      weakVisibility: weakThreshold,
    });

    swotSummary[decision.category] += 1;
    keywordPositions.push({
      keyword: rec.keyword,
      intent: rec.intent,
      topicCluster: rec.topicCluster,
      monthlySearchVolume: rec.monthlySearchVolume,
      sourceUrl: rec.sourceUrl,
      onSite: rec.onSite,
      clientSerpRank: clientSerp ? clientSerp.rank : null,
      clientGscClicks,
      clientGscImpressions: impressions,
      clientLlmVisibility,
      topCompetitor: topComp ? topComp.brand : null,
      topCompetitorSerpRank: topComp ? topComp.serpRank : null,
      topCompetitorLlmVisibility: topCompVis,
      visibilityGap,
      competitorPositions,
      swotCategory: decision.category,
      rationale: decision.rationale,
      recommendedAction: decision.recommendedAction,
    });
  }

  // 5. Brand Authority Leaderboard
  const authorityScores = allBrands
    .map((brand) => {
      const key = brand.toLowerCase();
      const isClient = key === clientBrand.toLowerCase();
      const meta = isClient
        ? { relationship: 'self', category: 'Primary Brand' }
        : compMetaMap.get(key) || { relationship: 'direct', category: 'General' };
      const mentions = mentionsByBrand.get(key) || [];
      const serps = serpsByBrand.get(key) || [];
      const totalProbes = mentions.length;
      const mentionedItems = mentions.filter((m) => m.mentioned);
      const mentionRate = totalProbes ? mentionedItems.length / totalProbes : 0;
      const citationRate = totalProbes ? mentions.filter((m) => m.citedWithLink).length / totalProbes : 0;
      const avgProminenceScore = totalProbes
        ? mentions.reduce((acc, m) => acc + prominenceToScore(m.prominenceRank), 0) / totalProbes
        : 0;
      const avgSentimentScore = mentionedItems.length
        ? mentionedItems.reduce((acc, m) => acc + m.sentimentScore, 0) / mentionedItems.length
        : 0;
      const serpVisibilityScore = serps.length
        ? serps.reduce((acc, s) => acc + serpRankToScore(s.rank), 0) / serps.length
        : 0;
      const aioSerps = serps.filter((s) => s.hasAiOverview);
      const aiOverviewCitationRate = aioSerps.length
        ? aioSerps.filter((s) => s.citedInAiOverview).length / aioSerps.length
        : 0;

      const authorityIndex =
        AUTHORITY_WEIGHTS.citationRate * (citationRate * 100) +
        AUTHORITY_WEIGHTS.mentionRate * (mentionRate * 100) +
        AUTHORITY_WEIGHTS.prominence * avgProminenceScore +
        AUTHORITY_WEIGHTS.sentiment * normalizeSentiment(avgSentimentScore) +
        AUTHORITY_WEIGHTS.serpVisibility * serpVisibilityScore +
        AUTHORITY_WEIGHTS.aiOverviewCitation * (aiOverviewCitationRate * 100);

      return {
        brand,
        isClient,
        relationship: meta.relationship,
        category: meta.category,
        authorityIndex: roundTo(authorityIndex, 2),
        citationRate: roundTo(citationRate, 4),
        mentionRate: roundTo(mentionRate, 4),
        avgProminenceScore: roundTo(avgProminenceScore, 2),
        avgSentimentScore: roundTo(avgSentimentScore, 3),
        serpVisibilityScore: roundTo(serpVisibilityScore, 2),
        aiOverviewCitationRate: roundTo(aiOverviewCitationRate, 4),
      };
    })
    .sort((a, b) => b.authorityIndex - a.authorityIndex || b.citationRate - a.citationRate);

  // 6. Synthesized Executive Insights (Localized EN / ES)
  const isEs = language === 'es';
  const keyInsights = [];
  const clientScore = authorityScores.find((s) => s.isClient);
  if (clientScore && authorityScores.length) {
    const rank = authorityScores.indexOf(clientScore) + 1;
    if (rank === 1 && authorityScores.length > 1) {
      const margin = clientScore.authorityIndex - authorityScores[1].authorityIndex;
      keyInsights.push(
        isEs
          ? `${clientScore.brand} lidera la autoridad en IA (#1 con ${clientScore.authorityIndex.toFixed(1)}/100), superando a ${authorityScores[1].brand} por ${margin.toFixed(1)} pts.`
          : `${clientScore.brand} leads brand authority (#1 at ${clientScore.authorityIndex.toFixed(1)}/100), ahead of ${authorityScores[1].brand} by ${margin.toFixed(1)} pts.`
      );
    } else if (rank > 1) {
      const leader = authorityScores[0];
      const deficit = leader.authorityIndex - clientScore.authorityIndex;
      keyInsights.push(
        isEs
          ? `${clientScore.brand} ocupa el puesto #${rank} en autoridad general de IA (${clientScore.authorityIndex.toFixed(1)}/100), detrás del líder ${leader.brand} (${leader.authorityIndex.toFixed(1)}/100) por ${deficit.toFixed(1)} pts.`
          : `${clientScore.brand} ranks #${rank} in overall AI authority (${clientScore.authorityIndex.toFixed(1)}/100), trailing leader ${leader.brand} (${leader.authorityIndex.toFixed(1)}/100) by ${deficit.toFixed(1)} pts.`
      );
    }
  }

  const threats = keywordPositions.filter((kp) => kp.swotCategory === 'threat');
  if (threats.length) {
    const sharpest = threats.reduce((best, cur) =>
      Math.abs(cur.visibilityGap) > Math.abs(best.visibilityGap) ? cur : best
    );
    keyInsights.push(
      isEs
        ? `Se detectaron ${swotSummary.threat} amenaza(s); la brecha más pronunciada está en "${sharpest.keyword}" (${sharpest.visibilityGap.toFixed(1)} pts frente a ${sharpest.topCompetitor}).`
        : `${swotSummary.threat} Threat keyword(s) identified; sharpest gap is "${sharpest.keyword}" (${sharpest.visibilityGap.toFixed(1)} pts vs ${sharpest.topCompetitor}).`
    );
  }

  const opportunities = keywordPositions.filter((kp) => kp.swotCategory === 'opportunity');
  if (opportunities.length) {
    const topOpp = opportunities.reduce((best, cur) =>
      cur.monthlySearchVolume > best.monthlySearchVolume ? cur : best
    );
    keyInsights.push(
      isEs
        ? `${swotSummary.opportunity} oportunidad(es) muestran espacio abierto en IA; el tema de mayor demanda es "${topOpp.keyword}" (${topOpp.monthlySearchVolume.toLocaleString('es-ES')} búsquedas/mes).`
        : `${swotSummary.opportunity} Opportunity keyword(s) show open AI whitespace; highest-volume target is "${topOpp.keyword}" (${topOpp.monthlySearchVolume.toLocaleString('en-US')} monthly searches).`
    );
  }

  keyInsights.push(
    isEs
      ? `Balance FODA en ${keywordPositions.length} keywords: ${swotSummary.strength} Fortalezas, ${swotSummary.weakness} Debilidades, ${swotSummary.opportunity} Oportunidades y ${swotSummary.threat} Amenazas.`
      : `SWOT portfolio balance across ${keywordPositions.length} keywords: ${swotSummary.strength} Strengths, ${swotSummary.weakness} Weaknesses, ${swotSummary.opportunity} Opportunities, ${swotSummary.threat} Threats.`
  );

  const competitorProfiles = competitors.map((comp) => {
    const meta = compMetaMap.get(comp.toLowerCase()) || { relationship: 'direct', category: 'General', url: '' };
    return {
      name: comp,
      url: meta.url || '',
      relationship: meta.relationship,
      category: meta.category,
    };
  });

  const now = new Date().toISOString();
  return {
    schemaVersion: '1.0.0',
    generatedAt: now,
    updatedAt: now,
    clientBrand,
    competitors,
    competitorProfiles,
    enginesProbed: uniqueEngines,
    totalKeywords: keywordPositions.length,
    seed,
    swotSummary,
    authorityScores,
    keywordPositions,
    keyInsights,
  };
}
