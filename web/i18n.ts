export type UiLanguage = 'en' | 'es';

export const UI_LANGUAGES: { code: UiLanguage; label: string; shortLabel: string }[] = [
  { code: 'en', label: 'English', shortLabel: 'EN' },
  { code: 'es', label: 'Español', shortLabel: 'ES' },
];

export const TRANSLATIONS = {
  en: {
    brandTitle: 'GEO Audit',
    nav: {
      wizard: 'New Client Audit',
      audits: 'Client Audits',
      workspaces: 'Client Workspaces',
      signIn: 'Sign in with Google',
      signOut: 'Sign out',
      signedIn: 'Signed In',
      languageLabel: 'Interface language',
    },
    banners: {
      embeddedPrompt:
        'Open in a full browser tab to sign in and keep your client audits synced.',
      openInBrowser: 'Open in Browser to Sign In',
      dismiss: 'Dismiss',
    },
    stepper: {
      1: 'Client',
      2: 'Competitors',
      3: 'Discovery',
      4: 'Validate',
      5: 'Report',
    },
    step1: {
      kicker: 'Step 1 of 5',
      title: 'Client profile & sources',
      subtitle:
        'Enter the client’s brand name, primary website, and any assets they shared with you.',
      brandLabel: 'Client brand name',
      brandPlaceholder: 'e.g. Nidho',
      urlLabel: 'Client website URL',
      urlPlaceholder: 'https://nidhoplayground.com',
      marketLabel: 'Client market',
      languageLabel: 'Site language',
      depthLabel: 'Site scan depth',
      depthQuick: 'Quick (up to 5 pages)',
      depthStandard: 'Standard (up to 15 pages)',
      depthDeep: 'Deep (up to 25 pages)',
      extraLinksLabel:
        'Additional client links (optional — Instagram, LinkedIn, press, landing pages)',
      extraLinksPlaceholder: 'https://instagram.com/client, https://linkedin.com/company/client',
      assetsTitle: 'Client assets & documents',
      assetsSubtitle:
        'Attach decks, product sheets, or messaging docs shared by the client (.md, .txt, .html, .csv, .json)',
      uploadFiles: 'Upload files',
      pasteCopy: 'Paste copy',
      hideCopy: 'Hide copy',
      copyPlaceholder: 'Paste client brochure text, brand positioning, or discovery notes…',
      loadSample: 'Load sample client (Nidho Playground)',
      continueBtn: 'Continue to Competitors',
      fileLimitError: (name: string) => `"${name}" exceeds the 500 KB file limit.`,
      langSpanish: 'Spanish',
      langEnglish: 'English',
    },
    step2: {
      kicker: 'Step 2 of 5',
      title: 'Map the client’s competitors',
      subtitle:
        'Add the client’s key competitors so you can extract and verify their websites and service pages automatically.',
      addLabel: 'Add competitors (comma-separated)',
      addPlaceholder: 'e.g. Compensar, Divercity, Mundo Aventura',
      addBtn: 'Add',
      listedCount: (n: number, unverified: boolean) =>
        `${n} competitor${n === 1 ? '' : 's'} added — ${
          unverified
            ? 'extract their official websites from the web.'
            : 'websites verified.'
        }`,
      extractBtn: 'Extract Websites from Web',
      rescanBtn: 'Re-scan Websites',
      verifiedBadge: 'Verified site',
      pendingBadge: 'Pending lookup',
      entityPrefix: 'Entity',
      urlPlaceholder: 'Competitor website URL (auto-filled or edit manually)',
      emptyState: 'Add at least one competitor above to benchmark the client against.',
      directLabel: 'Direct',
      indirectLabel: 'Indirect',
      categoryPlaceholder: 'Category tag (e.g. Early Childhood / Workshops, Indoor Playground)',
      quickCategories: 'Suggested:',
      backBtn: 'Back',
      continueBtn: 'Continue to Discovery Brief',
    },
    step3: {
      kicker: 'Step 3 of 5',
      title: 'Client business brief',
      subtitle: (brand: string) =>
        `Capture key context from your discovery with ${brand || 'the client'} so the audit separates commercial topics from proprietary or off-topic terms.`,
      q1: '1. What core products or services does the client sell?',
      q1Placeholder:
        'e.g. Fiestas infantiles, playground por horas, cafetería familiar, talleres para niños',
      q2: '2. Who is the client’s ideal customer?',
      q2Placeholder: 'e.g. Families with children aged 1 to 8',
      q3: '3. Client’s primary city, region, or market',
      q3Placeholder: 'e.g. Bogotá, Colombia',
      q4: (brand: string) =>
        `4. What differentiates ${brand || 'the client'} from competitors?`,
      q4Placeholder: 'e.g. Safe child-first spaces, private birthday rooms, specialty coffee',
      q5: '5. Client’s priority goal for AI search',
      goals: [
        'Win non-branded AI discovery',
        'Outrank key competitors',
        'Expand into new service topics',
        'Protect brand authority',
      ],
      q6: '6. Primary industry vertical or category',
      q6Placeholder: 'e.g. Family Entertainment & Indoor Playgrounds, Dental Clinic, B2B SaaS',
      q7: '7. Exact questions real buyers ask AI engines (ChatGPT / Perplexity / Google)',
      q7Placeholder:
        'e.g. mejores parques infantiles en Bogotá, dónde celebrar cumpleaños infantiles, talleres de estimulación temprana',
      q7Hint:
        'These real buyer queries anchor Step 4A so the benchmark measures true industry AI demand rather than whatever copy happens to be on the client’s site.',
      enginesLabel: 'AI answer engines to benchmark',
      backBtn: 'Back',
      runAuditBtn: 'Analyze Industry & Website Gap',
    },
    step4: {
      kicker: 'Step 4 of 5 · Two-Part Keyword Validation',
      title: 'Industry AI Demand vs. Client Website Reality',
      subtitle:
        'Start with clean, industry-analyzed AI queries (selected by default) so website copy mistakes never distort the audit. Then inspect the client’s Website Reality Gap and optionally include on-site terms.',
      explainerBanner:
        'Why Industry Keywords lead by default: client websites often contain typos, template copy, or internal jargon. Industry-analyzed AI queries are pre-selected for an unbiased benchmark; website-extracted terms stay optional below.',
      substep4ATitle: '4A · Industry AI Keywords',
      substep4ASub: 'Default included · Clean market demand',
      substep4BTitle: '4B · Website Reality & Gap',
      substep4BSub: 'Optional · Site vs. AI gap analysis',
      part4ABanner:
        'Selected by default for the benchmark — built from your discovery brief, buyer AI prompts, Google Search Suggest, and non-branded competitor topics.',
      part4BBanner:
        'Excluded by default so website typos, placeholder text, or off-topic blog copy never pollute the client audit. Toggle any on-site term below if you explicitly want to measure it.',
      gapCardTitle: 'Website-to-AI Reality Gap',
      gapCardSub:
        'How closely the client’s current live website matches what real buyers ask ChatGPT, Perplexity, Gemini, and Google.',
      alignmentLabel: 'Site-to-AI Alignment',
      industryDemandCol: 'What AI Search Engines Look For (Industry)',
      websiteRealityCol: 'What the Client Website Says Today',
      coveredOnSiteBadge: 'Covered on site',
      missingFromSiteBadge: 'Missing from site · AI Gap',
      matchedPageLabel: 'Matched on',
      alignedTermBadge: 'Aligned with industry',
      siteOnlyBadge: 'Site-only (optional)',
      optionalExcludedBadge: 'Excluded by default',
      includeInAuditBtn: 'Include optional term',
      includedInAuditBtn: 'Included in audit',
      continueTo4BBtn: 'Review Website Reality & Gap (4B)',
      backTo4ABtn: 'Back to Industry Keywords (4A)',
      filterAllIndustry: 'All industry',
      filterCovered: 'Covered on site',
      filterMissing: 'Missing (AI Gaps)',
      selectAllIndustry: 'Select all industry',
      clearAllIndustry: 'Clear industry',
      industrySelectedLabel: 'industry',
      siteOptionalSelectedLabel: 'optional site',
      currentSiteTitle: 'Current Client Site Keywords',
      currentSiteSub: (kws: number, pages: number) => `${kws} terms detected across ${pages} live pages`,
      missingGapsTitle: 'Recommended Industry Gaps (Missing)',
      missingGapsSub: (kws: number) => `${kws} high-intent Google & rival terms not yet on the client’s site`,
      showAllTerms: 'Show all buckets',
      addToAuditBtn: 'Add to Target Audit',
      inAuditBtn: 'In Target Audit',
      sourceLabel: 'Source',
      moveBucketLabel: 'Move to:',
      pagesScanned: 'pages scanned',
      coreServiceStat: 'core service',
      proprietaryStat: 'proprietary flagged',
      offTopicStat: 'off-topic flagged',
      viewPages: 'View scanned pages',
      hidePages: 'Hide pages',
      tabs: {
        core_service: {
          label: 'Core On-Site Terms',
          helper: 'Service phrases found on the client’s live site — excluded by default; opt in if relevant.',
        },
        proprietary: {
          label: 'Proprietary Brand',
          helper:
            'Client-specific brand or product names — excluded by default so branded searches do not inflate category visibility.',
        },
        off_topic: {
          label: 'Off-Topic / Editorial',
          helper:
            'Terms from blog articles, template copy, or non-service text — excluded by default.',
        },
        all: {
          label: 'All Site Terms',
          helper: 'Every term extracted from the client’s live website and uploaded documents.',
        },
      },
      badges: {
        core_service: 'Core service',
        proprietary: 'Proprietary',
        off_topic: 'Off-topic',
        searchSuggest: 'Search Suggest',
        competitorGap: 'Competitor Topic',
      },
      filterPlaceholder: 'Filter terms',
      includeAll: 'Include all',
      excludeAll: 'Exclude all',
      emptyBucket: 'No terms in this view.',
      manualPlaceholder: 'Add a custom industry keyword for this client…',
      addBtn: 'Add',
      importCsv: 'Import CSV',
      approvedLabel: 'keywords approved',
      backBtn: 'Back',
      generateBtn: 'Generate Client Report',
      intents: {
        commercial: 'Commercial',
        transactional: 'Transactional',
        informational: 'Informational',
        navigational: 'Navigational',
      },
    },
    transitions: {
      competitors: {
        title: 'Extracting competitor links',
        subtitle:
          'Locating official domains, verifying live websites, and mapping each rival’s key service pages.',
        milestones: [
          'Querying Open Knowledge Graph for official competitor websites',
          'Verifying live domain reachability and canonical URLs',
          'Extracting key product, pricing, and service page links',
        ],
      },
      highLevelAudit: {
        title: 'Analyzing industry AI demand & website gap',
        subtitle: (brand: string) =>
          `Benchmarking industry AI queries against ${brand || 'the client’s'} live website so you can validate both cleanly.`,
        milestones: [
          'Expanding industry & buyer AI prompts via Google Search Suggest',
          'Crawling the client’s live website, internal links, and sitemap',
          'Measuring Website-to-AI Alignment & missing topic gaps',
          'Separating optional on-site terms, brand names, and editorial noise',
        ],
      },
      finalReport: {
        title: 'Building the client authority report',
        subtitle:
          'Synthesizing AI visibility, Google Trends demand, and live technical SEO readiness for your deliverable.',
        milestones: [
          'Querying Google Trends & live Search Suggest demand',
          'Checking Wikidata Knowledge Graph entity presence',
          'Auditing AI crawler permissions (robots.txt, llms.txt & JSON-LD)',
          'Scoring Brand Authority and compiling SWOT recommendations',
        ],
      },
    },
    report: {
      kicker: 'Step 5 of 5 · Client Comparative Report',
      benchmarkedAgainst: 'Benchmarked against',
      validatedKeywords: 'validated keywords',
      authorityScore: 'Authority Score',
      newAudit: 'New Audit',
      copyReport: 'Copy Report',
      copied: 'Copied',
      markdown: 'Markdown',
      json: 'JSON',
      savePreset: 'Save Workspace',
      saveAudit: 'Save Audit',
      saveNotes: 'Save Notes',
      swot: {
        strength: 'Strengths',
        weakness: 'Weaknesses',
        opportunity: 'Opportunities',
        threat: 'Threats',
      },
      keyTakeaways: 'Executive Takeaways',
      authorityRanking: 'Brand Authority Ranking',
      categoryFilterLabel: 'Category:',
      allCategories: 'All Categories',
      directBadge: 'Direct',
      indirectBadge: 'Indirect',
      generalCategory: 'General',
      onSitePill: 'On site',
      gapPill: 'Gap target',
      industryPanel: {
        title: 'Industry Snapshot & Relevant Client Links',
        subtitle: 'Auto-detected service categories, Website-to-AI alignment, top crawled client URLs, and flagged anomalies.',
        primaryLabel: 'Primary Industry',
        coverageLabel: 'Industry-to-Site Alignment',
        alignmentBadge: (pct: number) => `${pct}% Site-to-AI Alignment`,
        onSiteCount: 'Covered on Site',
        gapCount: 'Missing AI Gaps',
        topPagesTitle: 'Top Live Client URLs Crawled',
        keywordsCount: (n: number) => `${n} kw`,
        anomaliesTitle: 'Flagged Technical / Content URL Anomalies',
        anomalyLorem: 'Placeholder / Lorem Ipsum copy detected',
        anomalyThin: 'Thin content (< 45 words)',
        inspectUrl: 'Inspect URL',
        noAnomalies: 'No placeholder or thin-content pages flagged during the crawl.',
      },
      cols: {
        rank: 'Rank',
        brand: 'Brand',
        typeCategory: 'Type / Category',
        authority: 'Authority',
        citations: 'Citations',
        mentions: 'Mentions',
        sentiment: 'Sentiment',
        searchVis: 'Search Vis.',
      },
      youBadge: 'Client',
      keywordPositioning: 'Keyword Positioning',
      keywordPositioningHint:
        'Select any validated keyword to inspect diagnostic rationale and client recommendations',
      searchKeywords: 'Search keywords',
      showAll: 'Show all',
      aiScore: 'AI Score',
      unranked: 'Unranked',
      rival: 'Rival',
      whyScored: 'Diagnostic rationale',
      recommendedStep: 'Recommended client action',
      competitorComparison: 'Competitor Comparison',
      organicClicks: 'Organic clicks',
      impressions: 'Impressions',
      cited: 'Cited',
      searchRank: 'Search',
      executiveNotes: 'Consultant Notes',
      notesPlaceholder:
        'Record your strategic notes, client deliverables, or next-sprint recommendations…',
    },
    seoPanel: {
      aiSources: {
        title: 'How AI Engines Source This Brand',
        subtitle:
          'ChatGPT, Perplexity, Gemini, and Claude evaluate brands across 4 core signal pillars—use this live attribution breakdown in your client readout.',
        strong: 'Strong',
        needsWork: 'Needs Work',
        actionNeeded: 'Action Needed',
        viewFix: 'Jump to fix',
        pillars: {
          crawl: {
            title: '1. Direct Website Crawl & Extractability',
            desc: 'robots.txt permissions, /llms.txt summary, XML sitemap, and clean HTML structure.',
          },
          schema: {
            title: '2. Structured Data & Entity Graphs',
            desc: 'Schema.org JSON-LD markup and Wikidata (P856) entity recognition.',
          },
          demand: {
            title: '3. Live Search & Demand Indexes',
            desc: 'Google Search Suggest, Google Trends demand breadth, and organic SERP authority.',
          },
          mentions: {
            title: '4. Third-Party Mentions & Category Context',
            desc: 'External directories, reviews, press, and category-consistent AI citations.',
          },
        },
      },
      trendsTitle: 'Google Trends & Search Demand',
      trendsSubtitle: (geo: string) =>
        `Live market demand breadth and related customer searches in ${geo}`,
      compareKeywords: 'Compare Keywords in Trends',
      compareBrands: 'Compare Brands in Trends',
      demandLabel: (tier: 'High' | 'Moderate' | 'Niche') =>
        tier === 'High'
          ? 'High demand'
          : tier === 'Moderate'
            ? 'Moderate demand'
            : 'Niche demand',
      viewTrend: 'View trend',
      trendingToday: (geo: string) => `Trending Today in ${geo} (Google Trends)`,
      techTitle: 'Technical AI Readiness & Open Knowledge Graph',
      techSubtitle:
        'Live inspection of AI crawler access, structured schema, llms.txt, and Wikidata entity presence',
      noEntity: 'No Wikidata entity',
      techReadiness: 'Technical Readiness',
      aiCrawlersAllowed: 'AI crawlers allowed',
      blockingBots: 'Blocking',
      schemaPrefix: 'Schema:',
      noSchema: 'No JSON-LD schema detected',
      sitemapFound: 'Sitemap found',
      noSitemap: 'No sitemap',
      llmsPresent: 'llms.txt present',
      noLlms: 'No llms.txt',
      unreachable: 'Client URL not provided or unreachable for live technical inspection.',
      guide: {
        toggleShow: (n: number) => `Client remediation guide (${n} item${n === 1 ? '' : 's'})`,
        toggleHide: 'Hide remediation guide',
        allGood: 'All core technical AI readiness checks passed for this client.',
        copySnippet: 'Copy snippet',
        copiedSnippet: 'Copied',
        priorityHigh: 'High impact',
        priorityMedium: 'Recommended',
        priorityQuick: 'Quick win',
        items: {
          aiBots: {
            title: 'Allow AI search crawlers in the client’s robots.txt',
            why: 'Blocking AI user agents prevents generative engines from reading and citing the client’s pages.',
            steps: [
              'Have the client’s web or SEO team open the root /robots.txt file (or their CMS SEO settings).',
              'Add explicit Allow rules for GPTBot, OAI-SearchBot, PerplexityBot, ClaudeBot, and Google-Extended.',
              'Re-check the live robots.txt URL to ensure no global Disallow: / rule overrides them.',
            ],
          },
          schema: {
            title: 'Add JSON-LD structured data to the client’s homepage',
            why: 'Structured schema tells AI engines who the client is, what they offer, and which official profiles belong to them.',
            steps: [
              'Hand off the Organization or LocalBusiness JSON-LD block below for the client’s homepage <head>.',
              'Populate their official name, url, logo, description, and sameAs social/directory URLs.',
              'Verify the live markup with Google’s Rich Results Test or Schema.org Validator.',
            ],
          },
          llmsTxt: {
            title: 'Publish an /llms.txt guide at the client’s domain root',
            why: 'llms.txt provides AI assistants with a clean, curated index of the client’s key service, pricing, and FAQ pages.',
            steps: [
              'Customize the starter Markdown file below and have the client publish it at their root domain (/llms.txt).',
              'Summarize their core offering in 2–3 clear sentences and link only to authoritative revenue pages.',
              'Include /llms.txt updates in your quarterly retainer whenever they launch new services or pricing.',
            ],
          },
          wikidata: {
            title: 'Build Open Knowledge Graph entity authority for the client',
            why: 'AI models rely on Knowledge Graphs like Wikidata to disambiguate brands and validate authoritative facts.',
            steps: [
              'Align the client’s exact brand name, description, and URL across Google Business Profile, LinkedIn, Crunchbase, and press bios.',
              'Link all verified profiles inside the client’s homepage JSON-LD sameAs array.',
              'Once third-party press or directory coverage is in place, create or enrich their Wikidata item with an official website (P856) claim.',
            ],
          },
          sitemap: {
            title: 'Publish and clean up the client’s XML sitemap',
            why: 'A clean sitemap helps both traditional search and AI crawlers discover every core service page without indexing junk.',
            steps: [
              'Confirm XML sitemaps are enabled in the client’s CMS (WordPress /wp-sitemap.xml, Yoast/RankMath, Shopify, or Webflow).',
              'Exclude draft, under-construction, or payment confirmation pages from the sitemap.',
              'Add a Sitemap: https://clientdomain.com/sitemap.xml directive inside their robots.txt file.',
            ],
          },
          onPage: {
            title: 'Fix core on-page metadata on the client’s homepage',
            why: 'Clear H1 headings, canonical URLs, and meta descriptions give AI answer engines concise summaries to quote accurately.',
            steps: [
              'Recommend a single descriptive <h1> on the homepage stating the client’s core service and audience.',
              'Deliver a crisp 130–160 character <meta name="description"> summarizing their value proposition.',
              'Ensure a self-referencing <link rel="canonical"> tag is present to prevent URL fragmentation.',
            ],
          },
          unreachable: {
            title: 'Verify HTTPS & crawler access with the client’s team',
            why: 'If automated crawlers cannot load the client’s site over HTTPS, AI engines will struggle to index or cite it.',
            steps: [
              'Confirm the client’s URL in Step 1 is accurate and responds with HTTP 200 over HTTPS.',
              'Check Cloudflare or WAF rules with their IT team so legitimate search and AI bots are not blocked by challenge screens.',
            ],
          },
        },
      },
    },
    savedAudits: {
      title: 'Client Audits',
      subtitle:
        'Reopen past client reports, update your consultant notes, or export deliverables.',
      signInPrompt: 'Sign in to access and store your client audit history.',
      empty: 'No client audits saved yet. Finish a guided audit and select Save Audit.',
      keywords: 'keywords',
      open: 'Open',
      export: 'Export',
    },
    workspaces: {
      title: 'Client Workspaces',
      subtitle:
        'Saved client profiles and validated keyword lists ready for recurring monthly audits.',
      signInPrompt: 'Sign in to save and reuse client workspaces.',
      empty: 'No client workspaces saved yet. Finish an audit and select Save Workspace.',
      validatedKeywords: 'validated keywords',
      aiEngines: 'AI engines',
      loadAndValidate: 'Load & Validate',
    },
    messages: {
      sampleLoaded: 'Loaded Nidho Playground as a sample client.',
      verifiedCompetitors: (v: number, total: number) =>
        `Verified ${v} of ${total} competitor websites.`,
      notesSaved: 'Consultant notes saved.',
      auditSaved: 'Client audit saved to your history.',
      workspaceSaved: (name: string) => `Client workspace "${name}" saved.`,
      auditDeleted: 'Client audit deleted.',
      workspaceDeleted: 'Client workspace deleted.',
      openedAudit: (title: string) => `Opened "${title}".`,
      loadedWorkspace: (name: string) =>
        `Loaded "${name}". Review the client’s keywords or generate an updated report.`,
      importedCsv: (n: number, file: string) => `Imported ${n} keywords from ${file}.`,
      selectKeywordError: 'Select at least one validated keyword to generate the client report.',
    },
  },
  es: {
    brandTitle: 'GEO Audit',
    nav: {
      wizard: 'Nueva Auditoría',
      audits: 'Auditorías',
      workspaces: 'Clientes',
      signIn: 'Iniciar sesión con Google',
      signOut: 'Cerrar sesión',
      signedIn: 'Sesión iniciada',
      languageLabel: 'Idioma de la interfaz',
    },
    banners: {
      embeddedPrompt:
        'Abre en una pestaña completa del navegador para iniciar sesión y sincronizar tus auditorías de clientes.',
      openInBrowser: 'Abrir en el navegador para iniciar sesión',
      dismiss: 'Cerrar',
    },
    stepper: {
      1: 'Cliente',
      2: 'Competencia',
      3: 'Brief',
      4: 'Validar',
      5: 'Reporte',
    },
    step1: {
      kicker: 'Paso 1 de 5',
      title: 'Perfil y fuentes del cliente',
      subtitle:
        'Ingresa el nombre de la marca del cliente, su sitio web principal y los documentos o activos que te compartieron.',
      brandLabel: 'Nombre de la marca del cliente',
      brandPlaceholder: 'ej. Nidho',
      urlLabel: 'Sitio web oficial del cliente',
      urlPlaceholder: 'https://nidhoplayground.com',
      marketLabel: 'Mercado del cliente',
      languageLabel: 'Idioma del sitio',
      depthLabel: 'Profundidad de escaneo',
      depthQuick: 'Rápido (hasta 5 páginas)',
      depthStandard: 'Estándar (hasta 15 páginas)',
      depthDeep: 'Profundo (hasta 25 páginas)',
      extraLinksLabel:
        'Enlaces adicionales del cliente (opcional — Instagram, LinkedIn, prensa, landing pages)',
      extraLinksPlaceholder: 'https://instagram.com/cliente, https://linkedin.com/company/cliente',
      assetsTitle: 'Activos y documentos del cliente',
      assetsSubtitle:
        'Adjunta presentaciones, fichas de servicio o textos que te compartió el cliente (.md, .txt, .html, .csv, .json)',
      uploadFiles: 'Subir archivos',
      pasteCopy: 'Pegar texto',
      hideCopy: 'Ocultar texto',
      copyPlaceholder:
        'Pega textos del brochure del cliente, propuesta de valor o notas de levantamiento…',
      loadSample: 'Cargar cliente de ejemplo (Nidho Playground)',
      continueBtn: 'Continuar a Competencia',
      fileLimitError: (name: string) => `"${name}" supera el límite de 500 KB por archivo.`,
      langSpanish: 'Español',
      langEnglish: 'Inglés',
    },
    step2: {
      kicker: 'Paso 2 de 5',
      title: 'Mapea la competencia del cliente',
      subtitle:
        'Agrega los principales competidores del cliente para extraer y verificar sus sitios web y páginas de servicio automáticamente.',
      addLabel: 'Agregar competidores (separados por comas)',
      addPlaceholder: 'ej. Compensar, Divercity, Mundo Aventura',
      addBtn: 'Agregar',
      listedCount: (n: number, unverified: boolean) =>
        `${n} competidor${n === 1 ? '' : 'es'} agregado${n === 1 ? '' : 's'} — ${
          unverified
            ? 'extrae sus sitios oficiales automáticamente.'
            : 'sitios web verificados.'
        }`,
      extractBtn: 'Extraer sitios web',
      rescanBtn: 'Volver a escanear',
      verifiedBadge: 'Sitio verificado',
      pendingBadge: 'Por verificar',
      entityPrefix: 'Entidad',
      urlPlaceholder: 'URL del competidor (se autocompleta o puedes editarla)',
      emptyState: 'Agrega al menos un competidor arriba para comparar al cliente.',
      directLabel: 'Directo',
      indirectLabel: 'Indirecto',
      categoryPlaceholder: 'Categoría (ej. Estimulación y Talleres, Parque Infantil)',
      quickCategories: 'Sugeridas:',
      backBtn: 'Atrás',
      continueBtn: 'Continuar al Brief del Negocio',
    },
    step3: {
      kicker: 'Paso 3 de 5',
      title: 'Brief del negocio del cliente',
      subtitle: (brand: string) =>
        `Registra el contexto clave de tu cliente (${brand || 'este negocio'}) para separar temas comerciales de términos propios o fuera de tema.`,
      q1: '1. ¿Qué productos o servicios principales vende el cliente?',
      q1Placeholder:
        'ej. Fiestas infantiles, playground por horas, cafetería familiar, talleres para niños',
      q2: '2. ¿Quién es el cliente ideal del negocio?',
      q2Placeholder: 'ej. Familias con niños de 1 a 8 años',
      q3: '3. Ciudad, región o mercado principal del cliente',
      q3Placeholder: 'ej. Bogotá, Colombia',
      q4: (brand: string) => `4. ¿Qué diferencia a ${brand || 'el cliente'} de su competencia?`,
      q4Placeholder:
        'ej. Espacios seguros diseñados para crianza respetuosa, salones privados, café de especialidad',
      q5: '5. Objetivo prioritario del cliente en búsqueda con IA',
      goals: [
        'Ganar descubrimiento no-marca en IA',
        'Superar a competidores clave',
        'Expandir a nuevos servicios',
        'Proteger autoridad de marca',
      ],
      q6: '6. Industria o categoría principal del negocio',
      q6Placeholder: 'ej. Entretenimiento Familiar y Parques Infantiles, Clínica Dental, SaaS B2B',
      q7: '7. Preguntas exactas que sus clientes le hacen a la IA (ChatGPT / Perplexity / Google)',
      q7Placeholder:
        'ej. mejores parques infantiles en Bogotá, dónde celebrar cumpleaños infantiles, talleres de estimulación temprana',
      q7Hint:
        'Estas consultas reales anclan el Paso 4A para medir demanda real de la industria en IA y no solo los textos actuales del sitio web del cliente.',
      enginesLabel: 'Motores de IA a evaluar',
      backBtn: 'Atrás',
      runAuditBtn: 'Analizar Industria y Brecha Web',
    },
    step4: {
      kicker: 'Paso 4 de 5 · Validación de Palabras Clave en 2 Partes',
      title: 'Demanda de Industria en IA vs. Realidad del Sitio Web',
      subtitle:
        'Comienza con consultas limpias analizadas para la industria (seleccionadas por defecto) para que errores del sitio nunca distorsionen la auditoría. Luego revisa la Brecha de Realidad Web y decide si deseas sumar términos del sitio.',
      explainerBanner:
        'Por qué las keywords de industria van primero: los sitios web suelen tener errores, textos plantilla o jerga interna. Las consultas de industria vienen preseleccionadas para un benchmark limpio; los términos del sitio quedan como opcionales.',
      substep4ATitle: '4A · Keywords de Industria en IA',
      substep4ASub: 'Incluidas por defecto · Demanda real',
      substep4BTitle: '4B · Realidad del Sitio y Brecha',
      substep4BSub: 'Opcional · Sitio web vs. motores de IA',
      part4ABanner:
        'Seleccionadas por defecto para la auditoría — generadas con el brief del negocio, preguntas reales a IA, Google Search Suggest y temas no-marca de competidores.',
      part4BBanner:
        'Excluidas por defecto para evitar que textos con errores, plantillas o artículos de blog contaminen la auditoría. Activa cualquier término del sitio abajo solo si deseas medirlo explícitamente.',
      gapCardTitle: 'Brecha de Realidad: Sitio Web vs. IA',
      gapCardSub:
        'Qué tan cerca está hoy el sitio web del cliente de responder lo que sus compradores reales preguntan en ChatGPT, Perplexity, Gemini y Google.',
      alignmentLabel: 'Alineación Sitio vs. IA',
      industryDemandCol: 'Qué buscan los motores de IA (Industria)',
      websiteRealityCol: 'Qué dice hoy el sitio web del cliente',
      coveredOnSiteBadge: 'Cubierta en el sitio',
      missingFromSiteBadge: 'Ausente en el sitio · Brecha IA',
      matchedPageLabel: 'Detectada en',
      alignedTermBadge: 'Alineada con la industria',
      siteOnlyBadge: 'Solo del sitio (opcional)',
      optionalExcludedBadge: 'Excluida por defecto',
      includeInAuditBtn: 'Incluir término opcional',
      includedInAuditBtn: 'Incluida en auditoría',
      continueTo4BBtn: 'Ver Realidad del Sitio y Brecha (4B)',
      backTo4ABtn: 'Volver a Keywords de Industria (4A)',
      filterAllIndustry: 'Todas (industria)',
      filterCovered: 'Cubiertas en el sitio',
      filterMissing: 'Ausentes (Brechas IA)',
      selectAllIndustry: 'Seleccionar todas (industria)',
      clearAllIndustry: 'Limpiar industria',
      industrySelectedLabel: 'industria',
      siteOptionalSelectedLabel: 'opcionales del sitio',
      currentSiteTitle: 'Keywords Actuales en el Sitio del Cliente',
      currentSiteSub: (kws: number, pages: number) => `${kws} términos detectados en ${pages} páginas activas`,
      missingGapsTitle: 'Keywords Recomendadas (Brechas Faltantes)',
      missingGapsSub: (kws: number) => `${kws} consultas clave de Google y rivales aún ausentes en el sitio`,
      showAllTerms: 'Ver todos los grupos',
      addToAuditBtn: 'Sumar a la auditoría',
      inAuditBtn: 'Incluida en auditoría',
      sourceLabel: 'Fuente',
      moveBucketLabel: 'Mover a:',
      pagesScanned: 'páginas escaneadas',
      coreServiceStat: 'servicio principal',
      proprietaryStat: 'propios marcados',
      offTopicStat: 'fuera de tema',
      viewPages: 'Ver páginas escaneadas',
      hidePages: 'Ocultar páginas',
      tabs: {
        core_service: {
          label: 'Servicios en el Sitio',
          helper: 'Frases de servicio encontradas en el sitio del cliente — excluidas por defecto; actívalas si aportan valor.',
        },
        proprietary: {
          label: 'Marca / Propios',
          helper:
            'Nombres propios de la marca o productos del cliente — excluidos por defecto para que no inflen el puntaje de categoría.',
        },
        off_topic: {
          label: 'Fuera de Tema / Editorial',
          helper:
            'Frases de artículos de blog, texto plantilla o contenido ajeno al servicio — excluidas por defecto.',
        },
        all: {
          label: 'Todos los del Sitio',
          helper: 'Todos los términos extraídos del sitio web del cliente y documentos adjuntos.',
        },
      },
      badges: {
        core_service: 'Servicio clave',
        proprietary: 'Propio',
        off_topic: 'Fuera de tema',
        searchSuggest: 'Búsqueda sugerida',
        competitorGap: 'Tema de rival',
      },
      filterPlaceholder: 'Filtrar términos',
      includeAll: 'Incluir todas',
      excludeAll: 'Excluir todas',
      emptyBucket: 'No hay términos en esta vista.',
      manualPlaceholder: 'Agrega una palabra clave de industria personalizada…',
      addBtn: 'Agregar',
      importCsv: 'Importar CSV',
      approvedLabel: 'palabras clave aprobadas',
      backBtn: 'Atrás',
      generateBtn: 'Generar Reporte del Cliente',
      intents: {
        commercial: 'Comercial',
        transactional: 'Transaccional',
        informational: 'Informacional',
        navigational: 'Navegacional',
      },
    },
    transitions: {
      competitors: {
        title: 'Extrayendo enlaces de competidores',
        subtitle:
          'Localizando dominios oficiales, verificando sitios activos y mapeando las páginas clave de cada competidor.',
        milestones: [
          'Consultando el Grafo de Conocimiento Abierto por sitios oficiales',
          'Verificando disponibilidad en vivo y URLs canónicas',
          'Extrayendo enlaces clave de productos, precios y servicios',
        ],
      },
      highLevelAudit: {
        title: 'Analizando demanda de industria en IA y brecha web',
        subtitle: (brand: string) =>
          `Contrastando consultas clave de la industria contra el sitio web activo de ${brand || 'el cliente'} para tu validación.`,
        milestones: [
          'Ampliando consultas de industria y preguntas a IA con Google Search Suggest',
          'Recorriendo el sitio web, enlaces internos y sitemap del cliente',
          'Calculando la Alineación Sitio vs. IA y las brechas temáticas faltantes',
          'Separando términos opcionales del sitio, marca propia y ruido editorial',
        ],
      },
      finalReport: {
        title: 'Construyendo el reporte de autoridad del cliente',
        subtitle:
          'Sintetizando visibilidad en IA, demanda de Google Trends y preparación técnica SEO en vivo para tu entregable.',
        milestones: [
          'Consultando Google Trends y demanda de búsqueda regional',
          'Verificando presencia de entidades en Wikidata',
          'Auditando permisos para rastreadores de IA (robots.txt, llms.txt y JSON-LD)',
          'Calculando Autoridad de Marca y matriz DOFA con recomendaciones',
        ],
      },
    },
    report: {
      kicker: 'Paso 5 de 5 · Reporte Comparativo del Cliente',
      benchmarkedAgainst: 'Comparado frente a',
      validatedKeywords: 'palabras clave validadas',
      authorityScore: 'Índice de Autoridad',
      newAudit: 'Nueva Auditoría',
      copyReport: 'Copiar Reporte',
      copied: 'Copiado',
      markdown: 'Markdown',
      json: 'JSON',
      savePreset: 'Guardar Cliente',
      saveAudit: 'Guardar Auditoría',
      saveNotes: 'Guardar Notas',
      swot: {
        strength: 'Fortalezas',
        weakness: 'Debilidades',
        opportunity: 'Oportunidades',
        threat: 'Amenazas',
      },
      keyTakeaways: 'Conclusiones Ejecutivas',
      authorityRanking: 'Ranking de Autoridad de Marca',
      categoryFilterLabel: 'Categoría:',
      allCategories: 'Todas las categorías',
      directBadge: 'Directo',
      indirectBadge: 'Indirecto',
      generalCategory: 'General',
      onSitePill: 'En el sitio',
      gapPill: 'Brecha objetivo',
      industryPanel: {
        title: 'Panorama de Industria y Enlaces Relevantes del Cliente',
        subtitle: 'Categorías detectadas, alineación Sitio vs. IA, principales URLs rastreadas y anomalías de página.',
        primaryLabel: 'Industria principal',
        coverageLabel: 'Alineación Industria vs. Sitio',
        alignmentBadge: (pct: number) => `${pct}% Alineación Sitio vs. IA`,
        onSiteCount: 'Cubiertas en el sitio',
        gapCount: 'Brechas IA ausentes',
        topPagesTitle: 'Principales URLs activas rastreadas',
        keywordsCount: (n: number) => `${n} kw`,
        anomaliesTitle: 'Anomalías técnicas / de contenido detectadas',
        anomalyLorem: 'Texto plantilla / Lorem Ipsum detectado',
        anomalyThin: 'Contenido muy corto (< 45 palabras)',
        inspectUrl: 'Revisar URL',
        noAnomalies: 'No se detectaron páginas con texto plantilla ni contenido vacío en el escaneo.',
      },
      cols: {
        rank: 'Pos.',
        brand: 'Marca',
        typeCategory: 'Tipo / Categoría',
        authority: 'Autoridad',
        citations: 'Citas',
        mentions: 'Menciones',
        sentiment: 'Sentimiento',
        searchVis: 'Vis. Orgánica',
      },
      youBadge: 'Cliente',
      keywordPositioning: 'Posicionamiento de Palabras Clave',
      keywordPositioningHint:
        'Haz clic en cualquier palabra clave para ver el diagnóstico y la recomendación para el cliente',
      searchKeywords: 'Buscar palabras clave',
      showAll: 'Ver todas',
      aiScore: 'Puntaje IA',
      unranked: 'Sin pos.',
      rival: 'Rival',
      whyScored: 'Diagnóstico',
      recommendedStep: 'Acción recomendada para el cliente',
      competitorComparison: 'Comparativa de Competidores',
      organicClicks: 'Clics orgánicos',
      impressions: 'Impresiones',
      cited: 'Citado',
      searchRank: 'Búsqueda',
      executiveNotes: 'Notas de Consultoría',
      notesPlaceholder:
        'Registra tus notas de consultoría, entregables o recomendaciones del próximo sprint para el cliente…',
    },
    seoPanel: {
      aiSources: {
        title: 'De dónde se alimentan los motores de IA',
        subtitle:
          'ChatGPT, Perplexity, Gemini y Claude evalúan a la marca en 4 pilares de señal—usa este desglose en vivo en tu presentación al cliente.',
        strong: 'Sólido',
        needsWork: 'Por mejorar',
        actionNeeded: 'Requiere acción',
        viewFix: 'Ir a la solución',
        pillars: {
          crawl: {
            title: '1. Rastreo Directo y Extractabilidad Web',
            desc: 'Permisos en robots.txt, resumen /llms.txt, sitemap XML y estructura HTML limpia.',
          },
          schema: {
            title: '2. Datos Estructurados y Grafos de Entidad',
            desc: 'Marcado Schema.org JSON-LD y reconocimiento de entidad en Wikidata (P856).',
          },
          demand: {
            title: '3. Índices de Búsqueda y Demanda Real',
            desc: 'Google Search Suggest, amplitud de demanda en Google Trends y autoridad orgánica SERP.',
          },
          mentions: {
            title: '4. Menciones Externas y Contexto de Categoría',
            desc: 'Directorios externos, reseñas, prensa y citas consistentes en la categoría del cliente.',
          },
        },
      },
      trendsTitle: 'Google Trends y Demanda de Búsqueda',
      trendsSubtitle: (geo: string) =>
        `Amplitud de demanda en vivo y búsquedas reales de usuarios en ${geo}`,
      compareKeywords: 'Comparar Palabras en Trends',
      compareBrands: 'Comparar Marcas en Trends',
      demandLabel: (tier: 'High' | 'Moderate' | 'Niche') =>
        tier === 'High'
          ? 'Demanda alta'
          : tier === 'Moderate'
            ? 'Demanda media'
            : 'Demanda de nicho',
      viewTrend: 'Ver tendencia',
      trendingToday: (geo: string) => `Tendencias de hoy en ${geo} (Google Trends)`,
      techTitle: 'Preparación Técnica para IA y Grafo de Conocimiento',
      techSubtitle:
        'Inspección en vivo de rastreadores de IA, datos estructurados, llms.txt y entidad en Wikidata',
      noEntity: 'Sin entidad en Wikidata',
      techReadiness: 'Preparación Técnica',
      aiCrawlersAllowed: 'Rastreadores de IA permitidos',
      blockingBots: 'Bloqueando',
      schemaPrefix: 'Schema:',
      noSchema: 'Sin datos estructurados JSON-LD',
      sitemapFound: 'Sitemap detectado',
      noSitemap: 'Sin sitemap',
      llmsPresent: 'llms.txt presente',
      noLlms: 'Sin llms.txt',
      unreachable: 'URL del cliente no proporcionada o inaccesible para inspección técnica en vivo.',
      guide: {
        toggleShow: (n: number) =>
          `Guía de remediación para el cliente (${n} punto${n === 1 ? '' : 's'})`,
        toggleHide: 'Ocultar guía de remediación',
        allGood: 'El sitio del cliente cumple con todas las verificaciones técnicas clave para IA.',
        copySnippet: 'Copiar plantilla',
        copiedSnippet: 'Copiado',
        priorityHigh: 'Alto impacto',
        priorityMedium: 'Recomendado',
        priorityQuick: 'Mejora rápida',
        items: {
          aiBots: {
            title: 'Permitir rastreadores de IA en el robots.txt del cliente',
            why: 'Bloquear bots de IA impide que los motores generativos lean y citen las páginas del cliente.',
            steps: [
              'Pide al equipo web o SEO del cliente abrir el archivo /robots.txt en la raíz (o los ajustes de su plugin SEO).',
              'Agrega reglas Allow explícitas para GPTBot, OAI-SearchBot, PerplexityBot, ClaudeBot y Google-Extended.',
              'Verifica el robots.txt en vivo para asegurar que ninguna regla Disallow: / global los bloquee.',
            ],
          },
          schema: {
            title: 'Agregar datos estructurados JSON-LD en el inicio del cliente',
            why: 'El marcado estructurado le indica a la IA quién es el cliente, qué ofrece y cuáles son sus perfiles oficiales.',
            steps: [
              'Entrega el bloque JSON-LD de Organization o LocalBusiness abajo para que lo inserten en el <head> de la página de inicio.',
              'Completa el nombre oficial, url, logo, descripción y los enlaces sameAs oficiales del cliente.',
              'Valida la implementación con el Validador de Schema.org o la Prueba de Resultados Enriquecidos de Google.',
            ],
          },
          llmsTxt: {
            title: 'Publicar un archivo /llms.txt en la raíz del dominio del cliente',
            why: 'llms.txt ofrece a los asistentes de IA un índice limpio y curado de las páginas clave de servicios, precios y FAQ del cliente.',
            steps: [
              'Ajusta la plantilla Markdown de abajo y entrégala al equipo del cliente para publicarla en la raíz (/llms.txt).',
              'Resume la oferta principal en 2 o 3 frases claras y enlaza únicamente sus páginas comerciales prioritarias.',
              'Incluye la actualización de /llms.txt en tu seguimiento trimestral cada vez que lancen servicios o tarifas.',
            ],
          },
          wikidata: {
            title: 'Construir autoridad de entidad en el Grafo de Conocimiento para el cliente',
            why: 'Los modelos de IA se apoyan en grafos como Wikidata para reconocer la marca del cliente y validar datos oficiales.',
            steps: [
              'Unifica el nombre exacto, descripción y URL oficial del cliente en Google Business Profile, LinkedIn, redes y directorios.',
              'Declara todos esos perfiles verificados dentro del campo sameAs de su JSON-LD principal.',
              'Cuando cuenten con referencias públicas verificables (prensa o directorios), crea o enriquece su ficha en Wikidata con el sitio oficial (P856).',
            ],
          },
          sitemap: {
            title: 'Publicar y depurar el sitemap XML del cliente',
            why: 'Un sitemap limpio permite que buscadores y rastreadores de IA descubran cada página de servicio sin indexar basura.',
            steps: [
              'Confirma que el sitemap XML esté activo en el CMS del cliente (WordPress /wp-sitemap.xml, Yoast/RankMath, Shopify o Webflow).',
              'Excluye páginas en construcción, borradores o pantallas de confirmación de pago.',
              'Agrega la línea Sitemap: https://dominiodelcliente.com/sitemap.xml dentro de su robots.txt.',
            ],
          },
          onPage: {
            title: 'Corregir metadatos base en el inicio del cliente (H1, meta y canonical)',
            why: 'Un H1 claro, URL canónica y meta descripción le dan a los motores de IA resúmenes precisos para citar al cliente.',
            steps: [
              'Recomienda un único <h1> descriptivo en el inicio indicando el servicio principal y el público objetivo del cliente.',
              'Entrega una <meta name="description"> de 130 a 160 caracteres con su propuesta de valor.',
              'Verifica que exista una etiqueta <link rel="canonical"> apuntando a la URL principal para evitar duplicados.',
            ],
          },
          unreachable: {
            title: 'Verificar HTTPS y acceso para rastreadores con el equipo del cliente',
            why: 'Si los rastreadores automáticos no pueden cargar el sitio por HTTPS, los motores de IA tampoco podrán indexarlo ni citarlo.',
            steps: [
              'Confirma que la URL ingresada en el Paso 1 sea la oficial y responda con HTTP 200 por HTTPS.',
              'Revisa con el equipo técnico del cliente si Cloudflare o su firewall están bloqueando bots legítimos con pantallas de verificación.',
            ],
          },
        },
      },
    },
    savedAudits: {
      title: 'Auditorías de Clientes',
      subtitle:
        'Reabre reportes anteriores de clientes, actualiza tus notas de consultoría o exporta entregables.',
      signInPrompt: 'Inicia sesión para consultar y guardar tu historial de auditorías de clientes.',
      empty:
        'Aún no tienes auditorías guardadas. Completa una auditoría guiada y selecciona Guardar Auditoría.',
      keywords: 'palabras clave',
      open: 'Abrir',
      export: 'Exportar',
    },
    workspaces: {
      title: 'Espacios de Clientes',
      subtitle:
        'Perfiles de clientes y listas de palabras clave validadas listos para auditorías mensuales recurrentes.',
      signInPrompt: 'Inicia sesión para guardar y reutilizar espacios de clientes.',
      empty:
        'Aún no tienes espacios de clientes guardados. Completa una auditoría y selecciona Guardar Cliente.',
      validatedKeywords: 'palabras clave validadas',
      aiEngines: 'motores de IA',
      loadAndValidate: 'Cargar y Validar',
    },
    messages: {
      sampleLoaded: 'Se cargó Nidho Playground como cliente de ejemplo.',
      verifiedCompetitors: (v: number, total: number) =>
        `Se verificaron ${v} de ${total} sitios web de competidores.`,
      notesSaved: 'Notas de consultoría guardadas.',
      auditSaved: 'Auditoría del cliente guardada en tu historial.',
      workspaceSaved: (name: string) => `Espacio del cliente "${name}" guardado.`,
      auditDeleted: 'Auditoría eliminada.',
      workspaceDeleted: 'Espacio del cliente eliminado.',
      openedAudit: (title: string) => `Abriendo "${title}".`,
      loadedWorkspace: (name: string) =>
        `Se cargó "${name}". Revisa las palabras clave del cliente o genera un reporte actualizado.`,
      importedCsv: (n: number, file: string) => `Se importaron ${n} palabras clave desde ${file}.`,
      selectKeywordError:
        'Selecciona al menos una palabra clave validada para generar el reporte del cliente.',
    },
  },
} as const;

export type TranslationDict = (typeof TRANSLATIONS)['en'] | (typeof TRANSLATIONS)['es'];
