export type UiLanguage = 'en' | 'es';

export const UI_LANGUAGES: { code: UiLanguage; label: string; shortLabel: string }[] = [
  { code: 'en', label: 'English', shortLabel: 'EN' },
  { code: 'es', label: 'Español', shortLabel: 'ES' },
];

export const TRANSLATIONS = {
  en: {
    brandTitle: 'GEO Audit',
    nav: {
      wizard: 'Guided Audit',
      audits: 'Saved Audits',
      workspaces: 'Workspaces',
      signIn: 'Sign in with Google',
      signOut: 'Sign out',
      signedIn: 'Signed In',
      languageLabel: 'Interface language',
    },
    banners: {
      embeddedPrompt: 'Open in a full browser tab to sign in and keep your audits synced.',
      openInBrowser: 'Open in Browser to Sign In',
      dismiss: 'Dismiss',
    },
    stepper: {
      1: 'Client',
      2: 'Competitors',
      3: 'Business',
      4: 'Validate',
      5: 'Report',
    },
    step1: {
      kicker: 'Step 1 of 5',
      title: 'Tell us about the client',
      subtitle:
        'Start with the brand name, primary website, and any brand assets you want analyzed.',
      brandLabel: 'Client brand name',
      brandPlaceholder: 'e.g. Nidho',
      urlLabel: 'Official website URL',
      urlPlaceholder: 'https://nidhoplayground.com',
      marketLabel: 'Target market',
      languageLabel: 'Content language',
      depthLabel: 'Site scan depth',
      depthQuick: 'Quick (up to 5 pages)',
      depthStandard: 'Standard (up to 15 pages)',
      depthDeep: 'Deep (up to 25 pages)',
      extraLinksLabel:
        'Additional client links (optional — Instagram, LinkedIn, press, landing pages)',
      extraLinksPlaceholder: 'https://instagram.com/brand, https://linkedin.com/company/brand',
      assetsTitle: 'Brand assets & documents',
      assetsSubtitle:
        'Optional pitch decks, product sheets, or messaging copy (.md, .txt, .html, .csv, .json)',
      uploadFiles: 'Upload files',
      pasteCopy: 'Paste copy',
      hideCopy: 'Hide copy',
      copyPlaceholder: 'Paste brochure text, brand positioning, or service descriptions…',
      loadSample: 'Load sample client (Nidho Playground)',
      continueBtn: 'Continue to Competitors',
      fileLimitError: (name: string) => `"${name}" exceeds the 500 KB file limit.`,
      langSpanish: 'Spanish',
      langEnglish: 'English',
    },
    step2: {
      kicker: 'Step 2 of 5',
      title: 'Map your competitors',
      subtitle:
        'Add competitor names and let us extract and verify their websites and key pages from the web.',
      addLabel: 'Add competitors (comma-separated)',
      addPlaceholder: 'e.g. Compensar, Divercity, Mundo Aventura',
      addBtn: 'Add',
      listedCount: (n: number, unverified: boolean) =>
        `${n} competitor${n === 1 ? '' : 's'} listed — ${
          unverified
            ? 'extract their official links automatically.'
            : 'websites verified.'
        }`,
      extractBtn: 'Extract Websites from Web',
      rescanBtn: 'Re-scan Websites',
      verifiedBadge: 'Verified site',
      pendingBadge: 'Pending lookup',
      entityPrefix: 'Entity',
      urlPlaceholder: 'Official website URL (auto-filled or enter manually)',
      emptyState: 'Add at least one competitor above to compare brand authority.',
      backBtn: 'Back',
      continueBtn: 'Continue to Business Context',
    },
    step3: {
      kicker: 'Step 3 of 5',
      title: 'Understand the business',
      subtitle: (brand: string) =>
        `A few quick questions about ${brand || 'your client'} so we can separate core commercial topics from off-topic or proprietary terms.`,
      q1: '1. What core products or services do customers actually buy?',
      q1Placeholder:
        'e.g. Fiestas infantiles, playground por horas, cafetería familiar, talleres para niños',
      q2: '2. Who is the ideal customer?',
      q2Placeholder: 'e.g. Families with children aged 1 to 8',
      q3: '3. Primary city, region, or market',
      q3Placeholder: 'e.g. Bogotá, Colombia',
      q4: (brand: string) => `4. What differentiates ${brand || 'the brand'} from competitors?`,
      q4Placeholder: 'e.g. Safe child-first spaces, private birthday rooms, specialty coffee',
      q5: '5. Priority goal for AI search',
      goals: [
        'Win non-branded AI discovery',
        'Outrank key competitors',
        'Expand into new service topics',
        'Protect brand authority',
      ],
      enginesLabel: 'AI answer engines to benchmark',
      backBtn: 'Back',
      runAuditBtn: 'Run High-Level Keyword Audit',
    },
    step4: {
      kicker: 'Step 4 of 5',
      title: 'Validate extracted keywords',
      subtitle:
        'We flagged proprietary brand terms and off-topic editorial phrases separately. Confirm which terms should enter your final competitive audit.',
      pagesScanned: 'pages scanned',
      coreServiceStat: 'core service',
      proprietaryStat: 'proprietary flagged',
      offTopicStat: 'off-topic flagged',
      viewPages: 'View scanned pages',
      hidePages: 'Hide pages',
      tabs: {
        core_service: {
          label: 'Core Service & Product',
          helper: 'Aligned with what your client sells and how customers search.',
        },
        proprietary: {
          label: 'Proprietary Terms',
          helper:
            'Client-specific brand or product names — exclude for a non-branded category audit, or keep for branded monitoring.',
        },
        off_topic: {
          label: 'Off-Topic / Editorial',
          helper:
            'Terms from blog articles or non-service copy — review and confirm if any belong in your audit.',
        },
        all: {
          label: 'All',
          helper: 'View every discovered keyword across all validation groups.',
        },
      },
      badges: {
        core_service: 'Core service',
        proprietary: 'Proprietary',
        off_topic: 'Off-topic',
        searchSuggest: 'Search Suggest',
        competitorGap: 'Competitor Gap',
      },
      filterPlaceholder: 'Filter terms',
      includeAll: 'Include all',
      excludeAll: 'Exclude all',
      emptyBucket: 'No terms in this category.',
      manualPlaceholder: 'Add a custom keyword to validate…',
      addBtn: 'Add',
      importCsv: 'Import CSV',
      approvedLabel: 'keywords approved',
      backBtn: 'Back',
      generateBtn: 'Generate Full Report',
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
          'Locating official domains, verifying live websites, and mapping key service pages.',
        milestones: [
          'Querying Open Knowledge Graph for official competitor websites',
          'Verifying live domain reachability and canonical URLs',
          'Extracting key product, pricing, and service page links',
        ],
      },
      highLevelAudit: {
        title: 'Running high-level keyword audit',
        subtitle: (brand: string) =>
          `Scanning ${brand || 'client'} pages, competitor topics, and live search demand before validation.`,
        milestones: [
          'Crawling client website, internal links, and sitemap',
          'Analyzing uploaded brand assets and business profile',
          'Expanding core services via Google Search Suggest',
          'Flagging proprietary brand terms & off-topic editorial copy',
        ],
      },
      finalReport: {
        title: 'Building your comparative authority report',
        subtitle:
          'Synthesizing AI visibility, Google Trends demand, and live open-source SEO readiness.',
        milestones: [
          'Querying Google Trends & live Search Suggest demand',
          'Checking Wikidata Knowledge Graph entity presence',
          'Auditing AI crawler permissions (robots.txt, llms.txt & JSON-LD)',
          'Scoring Brand Authority and building SWOT action plan',
        ],
      },
    },
    report: {
      kicker: 'Step 5 of 5 · Comparative Authority Report',
      benchmarkedAgainst: 'Benchmarked against',
      validatedKeywords: 'validated keywords',
      authorityScore: 'Authority Score',
      newAudit: 'New Audit',
      copyReport: 'Copy Report',
      copied: 'Copied',
      markdown: 'Markdown',
      json: 'JSON',
      savePreset: 'Save Preset',
      saveAudit: 'Save Audit',
      saveNotes: 'Save Notes',
      swot: {
        strength: 'Strengths',
        weakness: 'Weaknesses',
        opportunity: 'Opportunities',
        threat: 'Threats',
      },
      keyTakeaways: 'Key Takeaways',
      authorityRanking: 'Brand Authority Ranking',
      cols: {
        rank: 'Rank',
        brand: 'Brand',
        authority: 'Authority',
        citations: 'Citations',
        mentions: 'Mentions',
        sentiment: 'Sentiment',
        searchVis: 'Search Vis.',
      },
      youBadge: 'You',
      keywordPositioning: 'Keyword Positioning',
      keywordPositioningHint:
        'Select any validated keyword to inspect rationale and recommended actions',
      searchKeywords: 'Search keywords',
      showAll: 'Show all',
      aiScore: 'AI Score',
      unranked: 'Unranked',
      rival: 'Rival',
      whyScored: 'Why it scored here',
      recommendedStep: 'Recommended next step',
      competitorComparison: 'Competitor Comparison',
      organicClicks: 'Organic clicks',
      impressions: 'Impressions',
      cited: 'Cited',
      searchRank: 'Search',
      executiveNotes: 'Executive Notes',
      notesPlaceholder: 'Capture strategic notes, priorities, or follow-ups for this client…',
    },
    seoPanel: {
      trendsTitle: 'Google Trends & Search Demand',
      trendsSubtitle: (geo: string) =>
        `Live market demand breadth and related searches for region ${geo}`,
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
      unreachable: 'Website URL not provided or unreachable for live technical inspection.',
      guide: {
        toggleShow: (n: number) => `How to fix ${n} missing item${n === 1 ? '' : 's'}`,
        toggleHide: 'Hide remediation guide',
        allGood: 'All core technical AI readiness checks passed for your site.',
        copySnippet: 'Copy snippet',
        copiedSnippet: 'Copied',
        priorityHigh: 'High impact',
        priorityMedium: 'Recommended',
        priorityQuick: 'Quick win',
        items: {
          aiBots: {
            title: 'Allow AI search crawlers in robots.txt',
            why: 'Blocking AI user agents prevents generative engines from reading and citing your pages.',
            steps: [
              'Open your site’s root /robots.txt file (or SEO plugin settings in WordPress/Webflow/Shopify).',
              'Add explicit Allow rules for GPTBot, OAI-SearchBot, PerplexityBot, ClaudeBot, and Google-Extended.',
              'Re-test your live robots.txt URL to confirm no global Disallow: / rule overrides them.',
            ],
          },
          schema: {
            title: 'Add JSON-LD structured data to your homepage',
            why: 'Structured schema tells AI engines exactly who you are, what you offer, and how to connect your brand across the web.',
            steps: [
              'Paste an Organization or LocalBusiness JSON-LD block into the <head> of your homepage.',
              'Include your official name, url, logo, description, and sameAs links (LinkedIn, Instagram, Google Business Profile).',
              'Validate the markup with Google’s Rich Results Test or Schema.org Validator.',
            ],
          },
          llmsTxt: {
            title: 'Publish an /llms.txt guide at your domain root',
            why: 'llms.txt gives AI assistants a clean, curated index of your key product, pricing, and FAQ pages.',
            steps: [
              'Create a plain Markdown file named llms.txt and upload it to your website root (e.g. https://yourdomain.com/llms.txt).',
              'Summarize your core services in 2–3 sentences and list links to your most authoritative pages.',
              'Keep it updated whenever you launch new services, pricing plans, or pillar guides.',
            ],
          },
          wikidata: {
            title: 'Establish Open Knowledge Graph & entity authority',
            why: 'AI models rely on Knowledge Graphs like Wikidata to disambiguate brands and verify authoritative facts.',
            steps: [
              'Unify your brand name, description, and official URL across Google Business Profile, LinkedIn, Crunchbase, and press bios.',
              'Reference all official profiles inside your homepage JSON-LD sameAs array.',
              'Once you have verifiable third-party coverage, create or enrich your Wikidata item with an official website (P856) statement.',
            ],
          },
          sitemap: {
            title: 'Publish and declare an XML sitemap',
            why: 'An up-to-date sitemap helps both search engines and AI crawlers discover every core service page reliably.',
            steps: [
              'Enable automatic XML sitemaps in your CMS (WordPress /wp-sitemap.xml, Yoast/RankMath, Shopify, or Webflow).',
              'Remove draft, placeholder, or thank-you pages from the sitemap.',
              'Add a Sitemap: https://yourdomain.com/sitemap.xml line to your robots.txt file.',
            ],
          },
          onPage: {
            title: 'Complete core on-page metadata (meta description, H1 & canonical)',
            why: 'Clear titles, H1 headings, canonical URLs, and meta descriptions give AI answer engines concise summaries to quote.',
            steps: [
              'Ensure the homepage has exactly one descriptive <h1> stating your core service and audience.',
              'Write a clear 130–160 character <meta name="description"> summarizing your offering.',
              'Include a self-referencing <link rel="canonical"> tag to prevent duplicate URL fragmentation.',
            ],
          },
          unreachable: {
            title: 'Make your website reachable for automated checks',
            why: 'If automated crawlers cannot load your site over HTTPS, AI search engines may fail to index your pages.',
            steps: [
              'Confirm your website URL is entered correctly in Step 1 and responds over HTTPS (status 200).',
              'Check Cloudflare or firewall rules so legitimate search/AI bots are not blocked with challenge pages.',
            ],
          },
        },
      },
    },
    savedAudits: {
      title: 'Saved Audits',
      subtitle: 'Reopen past brand authority reports, review notes, or export findings.',
      signInPrompt: 'Sign in to view and save your audit history.',
      empty: 'No saved audits yet. Complete the guided audit and select Save Audit.',
      keywords: 'keywords',
      open: 'Open',
      export: 'Export',
    },
    workspaces: {
      title: 'Workspaces',
      subtitle: 'Saved client profiles and validated keyword lists ready to re-audit anytime.',
      signInPrompt: 'Sign in to save and reuse brand workspaces.',
      empty: 'No workspaces saved yet. Complete a guided audit and select Save Preset.',
      validatedKeywords: 'validated keywords',
      aiEngines: 'AI engines',
      loadAndValidate: 'Load & Validate',
    },
    messages: {
      sampleLoaded: 'Loaded Nidho Playground sample profile.',
      verifiedCompetitors: (v: number, total: number) =>
        `Verified ${v} of ${total} competitor websites.`,
      notesSaved: 'Notes saved.',
      auditSaved: 'Audit saved to your history.',
      workspaceSaved: (name: string) => `Workspace "${name}" saved.`,
      auditDeleted: 'Audit deleted.',
      workspaceDeleted: 'Workspace deleted.',
      openedAudit: (title: string) => `Opened "${title}".`,
      loadedWorkspace: (name: string) =>
        `Loaded workspace "${name}". Review keywords or generate report.`,
      importedCsv: (n: number, file: string) => `Imported ${n} keywords from ${file}.`,
      selectKeywordError: 'Select at least one validated keyword to generate the report.',
    },
  },
  es: {
    brandTitle: 'GEO Audit',
    nav: {
      wizard: 'Auditoría Guiada',
      audits: 'Auditorías',
      workspaces: 'Espacios',
      signIn: 'Iniciar sesión con Google',
      signOut: 'Cerrar sesión',
      signedIn: 'Sesión iniciada',
      languageLabel: 'Idioma de la interfaz',
    },
    banners: {
      embeddedPrompt:
        'Abre en una pestaña completa del navegador para iniciar sesión y sincronizar tus auditorías.',
      openInBrowser: 'Abrir en el navegador para iniciar sesión',
      dismiss: 'Cerrar',
    },
    stepper: {
      1: 'Cliente',
      2: 'Competidores',
      3: 'Negocio',
      4: 'Validar',
      5: 'Reporte',
    },
    step1: {
      kicker: 'Paso 1 de 5',
      title: 'Cuéntanos sobre el cliente',
      subtitle:
        'Comienza con el nombre de la marca, el sitio web principal y los documentos o activos que quieras analizar.',
      brandLabel: 'Nombre de la marca',
      brandPlaceholder: 'ej. Nidho',
      urlLabel: 'Sitio web oficial',
      urlPlaceholder: 'https://nidhoplayground.com',
      marketLabel: 'Mercado objetivo',
      languageLabel: 'Idioma del contenido',
      depthLabel: 'Profundidad de escaneo',
      depthQuick: 'Rápido (hasta 5 páginas)',
      depthStandard: 'Estándar (hasta 15 páginas)',
      depthDeep: 'Profundo (hasta 25 páginas)',
      extraLinksLabel:
        'Enlaces adicionales del cliente (opcional — Instagram, LinkedIn, prensa, landing pages)',
      extraLinksPlaceholder: 'https://instagram.com/marca, https://linkedin.com/company/marca',
      assetsTitle: 'Activos y documentos de marca',
      assetsSubtitle:
        'Presentaciones, fichas de servicio o textos comerciales (.md, .txt, .html, .csv, .json)',
      uploadFiles: 'Subir archivos',
      pasteCopy: 'Pegar texto',
      hideCopy: 'Ocultar texto',
      copyPlaceholder: 'Pega textos del brochure, propuesta de valor o descripción de servicios…',
      loadSample: 'Cargar cliente de ejemplo (Nidho Playground)',
      continueBtn: 'Continuar a Competidores',
      fileLimitError: (name: string) => `"${name}" supera el límite de 500 KB por archivo.`,
      langSpanish: 'Español',
      langEnglish: 'Inglés',
    },
    step2: {
      kicker: 'Paso 2 de 5',
      title: 'Mapea a tus competidores',
      subtitle:
        'Agrega los nombres de tus competidores y extraeremos y verificaremos sus sitios web y páginas clave automáticamente.',
      addLabel: 'Agregar competidores (separados por comas)',
      addPlaceholder: 'ej. Compensar, Divercity, Mundo Aventura',
      addBtn: 'Agregar',
      listedCount: (n: number, unverified: boolean) =>
        `${n} competidor${n === 1 ? '' : 'es'} listado${n === 1 ? '' : 's'} — ${
          unverified
            ? 'extrae sus enlaces oficiales automáticamente.'
            : 'sitios web verificados.'
        }`,
      extractBtn: 'Extraer sitios web',
      rescanBtn: 'Volver a escanear',
      verifiedBadge: 'Sitio verificado',
      pendingBadge: 'Por verificar',
      entityPrefix: 'Entidad',
      urlPlaceholder: 'URL oficial (se autocompleta o puedes escribirla manualmente)',
      emptyState: 'Agrega al menos un competidor arriba para comparar autoridad de marca.',
      backBtn: 'Atrás',
      continueBtn: 'Continuar al Negocio',
    },
    step3: {
      kicker: 'Paso 3 de 5',
      title: 'Conozcamos el negocio',
      subtitle: (brand: string) =>
        `Unas preguntas breves sobre ${brand || 'tu cliente'} para separar temas comerciales clave de términos propios o fuera de tema.`,
      q1: '1. ¿Qué productos o servicios principales compran los clientes?',
      q1Placeholder:
        'ej. Fiestas infantiles, playground por horas, cafetería familiar, talleres para niños',
      q2: '2. ¿Quién es el cliente ideal?',
      q2Placeholder: 'ej. Familias con niños de 1 a 8 años',
      q3: '3. Ciudad, región o mercado principal',
      q3Placeholder: 'ej. Bogotá, Colombia',
      q4: (brand: string) => `4. ¿Qué diferencia a ${brand || 'la marca'} de la competencia?`,
      q4Placeholder:
        'ej. Espacios seguros diseñados para crianza respetuosa, salones privados, café de especialidad',
      q5: '5. Objetivo prioritario en búsqueda con IA',
      goals: [
        'Ganar descubrimiento no-marca en IA',
        'Superar a competidores clave',
        'Expandir a nuevos servicios',
        'Proteger autoridad de marca',
      ],
      enginesLabel: 'Motores de IA a evaluar',
      backBtn: 'Atrás',
      runAuditBtn: 'Ejecutar Auditoría Preliminar',
    },
    step4: {
      kicker: 'Paso 4 de 5',
      title: 'Valida las palabras clave extraídas',
      subtitle:
        'Separamos automáticamente los términos propios de la marca y las frases editoriales fuera de tema. Confirma cuáles entran al análisis final.',
      pagesScanned: 'páginas escaneadas',
      coreServiceStat: 'servicio principal',
      proprietaryStat: 'propios marcados',
      offTopicStat: 'fuera de tema',
      viewPages: 'Ver páginas escaneadas',
      hidePages: 'Ocultar páginas',
      tabs: {
        core_service: {
          label: 'Servicio y Producto',
          helper: 'Alineadas con lo que vende tu cliente y cómo buscan sus usuarios.',
        },
        proprietary: {
          label: 'Términos Propios',
          helper:
            'Nombres propios de la marca o salones/productos — exclúyelos para una auditoría de categoría sin marca o inclúyelos para monitorear tu marca.',
        },
        off_topic: {
          label: 'Fuera de Tema / Editorial',
          helper:
            'Frases de artículos de blog o contenido ajeno al servicio — revísalas y confirma si alguna aplica.',
        },
        all: {
          label: 'Todas',
          helper: 'Ver todas las palabras clave descubiertas en todos los grupos.',
        },
      },
      badges: {
        core_service: 'Servicio clave',
        proprietary: 'Propio',
        off_topic: 'Fuera de tema',
        searchSuggest: 'Búsqueda sugerida',
        competitorGap: 'Brecha rival',
      },
      filterPlaceholder: 'Filtrar términos',
      includeAll: 'Incluir todas',
      excludeAll: 'Excluir todas',
      emptyBucket: 'No hay términos en esta categoría.',
      manualPlaceholder: 'Agrega una palabra clave personalizada…',
      addBtn: 'Agregar',
      importCsv: 'Importar CSV',
      approvedLabel: 'palabras clave aprobadas',
      backBtn: 'Atrás',
      generateBtn: 'Generar Reporte Completo',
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
          'Localizando dominios oficiales, verificando sitios activos y mapeando sus páginas de servicio.',
        milestones: [
          'Consultando el Grafo de Conocimiento Abierto por sitios oficiales',
          'Verificando disponibilidad en vivo y URLs canónicas',
          'Extrayendo enlaces clave de productos, precios y servicios',
        ],
      },
      highLevelAudit: {
        title: 'Ejecutando auditoría preliminar de palabras clave',
        subtitle: (brand: string) =>
          `Escaneando páginas de ${brand || 'el cliente'}, temas de competidores y demanda real antes de tu validación.`,
        milestones: [
          'Recorriendo el sitio web, enlaces internos y sitemap del cliente',
          'Analizando documentos de marca y perfil del negocio',
          'Ampliando servicios clave con sugerencias en vivo de Google',
          'Detectando términos propios de la marca y frases fuera de tema',
        ],
      },
      finalReport: {
        title: 'Construyendo tu reporte comparativo de autoridad',
        subtitle:
          'Sintetizando visibilidad en IA, demanda de Google Trends y preparación técnica SEO en vivo.',
        milestones: [
          'Consultando Google Trends y demanda de búsqueda regional',
          'Verificando presencia de entidades en Wikidata',
          'Auditando permisos para rastreadores de IA (robots.txt, llms.txt y JSON-LD)',
          'Calculando Autoridad de Marca y matriz DOFA con recomendaciones',
        ],
      },
    },
    report: {
      kicker: 'Paso 5 de 5 · Reporte Comparativo de Autoridad',
      benchmarkedAgainst: 'Comparado frente a',
      validatedKeywords: 'palabras clave validadas',
      authorityScore: 'Índice de Autoridad',
      newAudit: 'Nueva Auditoría',
      copyReport: 'Copiar Reporte',
      copied: 'Copiado',
      markdown: 'Markdown',
      json: 'JSON',
      savePreset: 'Guardar Espacio',
      saveAudit: 'Guardar Auditoría',
      saveNotes: 'Guardar Notas',
      swot: {
        strength: 'Fortalezas',
        weakness: 'Debilidades',
        opportunity: 'Oportunidades',
        threat: 'Amenazas',
      },
      keyTakeaways: 'Conclusiones Clave',
      authorityRanking: 'Ranking de Autoridad de Marca',
      cols: {
        rank: 'Pos.',
        brand: 'Marca',
        authority: 'Autoridad',
        citations: 'Citas',
        mentions: 'Menciones',
        sentiment: 'Sentimiento',
        searchVis: 'Vis. Orgánica',
      },
      youBadge: 'Tú',
      keywordPositioning: 'Posicionamiento de Palabras Clave',
      keywordPositioningHint:
        'Haz clic en cualquier palabra clave para ver el diagnóstico y las acciones recomendadas',
      searchKeywords: 'Buscar palabras clave',
      showAll: 'Ver todas',
      aiScore: 'Puntaje IA',
      unranked: 'Sin pos.',
      rival: 'Rival',
      whyScored: 'Por qué obtuvo esta clasificación',
      recommendedStep: 'Siguiente acción recomendada',
      competitorComparison: 'Comparativa de Competidores',
      organicClicks: 'Clics orgánicos',
      impressions: 'Impresiones',
      cited: 'Citado',
      searchRank: 'Búsqueda',
      executiveNotes: 'Notas Ejecutivas',
      notesPlaceholder: 'Anota prioridades, ideas de contenido o próximos pasos para este cliente…',
    },
    seoPanel: {
      trendsTitle: 'Google Trends y Demanda de Búsqueda',
      trendsSubtitle: (geo: string) =>
        `Amplitud de demanda en vivo y búsquedas relacionadas para la región ${geo}`,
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
      unreachable: 'URL no proporcionada o inaccesible para inspección técnica en vivo.',
      guide: {
        toggleShow: (n: number) =>
          `Cómo corregir ${n} elemento${n === 1 ? '' : 's'} faltante${n === 1 ? '' : 's'}`,
        toggleHide: 'Ocultar guía de corrección',
        allGood: 'Tu sitio cumple con todas las verificaciones técnicas clave para IA.',
        copySnippet: 'Copiar plantilla',
        copiedSnippet: 'Copiado',
        priorityHigh: 'Alto impacto',
        priorityMedium: 'Recomendado',
        priorityQuick: 'Mejora rápida',
        items: {
          aiBots: {
            title: 'Permitir rastreadores de IA en robots.txt',
            why: 'Bloquear bots de IA impide que los motores generativos lean y citen tus páginas.',
            steps: [
              'Abre el archivo /robots.txt en la raíz de tu sitio (o en los ajustes de tu plugin SEO en WordPress/Webflow/Shopify).',
              'Agrega reglas Allow explícitas para GPTBot, OAI-SearchBot, PerplexityBot, ClaudeBot y Google-Extended.',
              'Verifica tu robots.txt en vivo para confirmar que ninguna regla Disallow: / global los bloquee.',
            ],
          },
          schema: {
            title: 'Agregar datos estructurados JSON-LD en la página de inicio',
            why: 'El marcado estructurado le indica con precisión a la IA quién eres, qué ofreces y cuáles son tus perfiles oficiales.',
            steps: [
              'Agrega un bloque JSON-LD de tipo Organization o LocalBusiness dentro del <head> de tu página principal.',
              'Incluye tu nombre oficial, url, descripción y enlaces sameAs (LinkedIn, Instagram, Perfil de Empresa en Google).',
              'Valida el código usando el Validador de Schema.org o la Prueba de Resultados Enriquecidos de Google.',
            ],
          },
          llmsTxt: {
            title: 'Publicar un archivo /llms.txt en la raíz del dominio',
            why: 'llms.txt ofrece a los asistentes de IA un índice limpio y curado de tus páginas clave de servicios, precios y preguntas frecuentes.',
            steps: [
              'Crea un archivo Markdown simple llamado llms.txt y súbelo a la raíz de tu sitio (ej. https://tudominio.com/llms.txt).',
              'Resume tus servicios principales en 2 o 3 frases y enlaza tus páginas más importantes.',
              'Actualízalo cada vez que lances nuevos planes, servicios o guías principales.',
            ],
          },
          wikidata: {
            title: 'Construir autoridad de entidad en el Grafo de Conocimiento',
            why: 'Los modelos de IA se apoyan en grafos como Wikidata para reconocer tu marca y verificar hechos oficiales.',
            steps: [
              'Unifica exactamente el nombre, la descripción y la URL oficial en Google Business Profile, LinkedIn, redes y directorios.',
              'Declara todos tus perfiles oficiales dentro del campo sameAs de tu JSON-LD principal.',
              'Con referencias públicas verificables (prensa o directorios), crea o enlaza una entrada en Wikidata con la propiedad de sitio oficial (P856).',
            ],
          },
          sitemap: {
            title: 'Publicar y declarar un sitemap XML',
            why: 'Un sitemap actualizado permite que buscadores y rastreadores de IA descubran todas tus páginas de servicio sin omitir secciones.',
            steps: [
              'Activa el sitemap XML automático en tu CMS (WordPress /wp-sitemap.xml, Yoast/RankMath, Shopify o Webflow).',
              'Excluye páginas en construcción, borradores o páginas de confirmación de pago.',
              'Añade la línea Sitemap: https://tudominio.com/sitemap.xml dentro de tu archivo robots.txt.',
            ],
          },
          onPage: {
            title: 'Completar metadatos base (meta descripción, H1 y canonical)',
            why: 'Un encabezado H1 claro, meta descripción y URL canónica ayudan a los motores de IA a resumir y citar tu sitio correctamente.',
            steps: [
              'Asegúrate de tener un único <h1> claro en el inicio describiendo tu servicio principal y público.',
              'Redacta una <meta name="description"> de 130 a 160 caracteres con tu propuesta de valor.',
              'Incluye la etiqueta <link rel="canonical"> apuntando a la URL principal para evitar contenido duplicado.',
            ],
          },
          unreachable: {
            title: 'Habilitar el acceso público HTTPS para rastreadores',
            why: 'Si los rastreadores automáticos no pueden cargar tu sitio por HTTPS, los motores de IA tampoco podrán indexarlo.',
            steps: [
              'Verifica que la URL oficial ingresada en el Paso 1 sea correcta y responda con HTTPS (código 200).',
              'Revisa Cloudflare o tu firewall para no bloquear bots legítimos con pantallas de desafío.',
            ],
          },
        },
      },
    },
    savedAudits: {
      title: 'Auditorías Guardadas',
      subtitle: 'Reabre reportes anteriores de autoridad de marca, revisa notas o exporta resultados.',
      signInPrompt: 'Inicia sesión para ver y guardar tu historial de auditorías.',
      empty: 'Aún no tienes auditorías guardadas. Completa el flujo guiado y selecciona Guardar Auditoría.',
      keywords: 'palabras clave',
      open: 'Abrir',
      export: 'Exportar',
    },
    workspaces: {
      title: 'Espacios de Trabajo',
      subtitle: 'Perfiles de clientes y listas de palabras clave validadas listos para re-auditar.',
      signInPrompt: 'Inicia sesión para guardar y reutilizar espacios de clientes.',
      empty: 'Aún no tienes espacios guardados. Completa una auditoría y selecciona Guardar Espacio.',
      validatedKeywords: 'palabras clave validadas',
      aiEngines: 'motores de IA',
      loadAndValidate: 'Cargar y Validar',
    },
    messages: {
      sampleLoaded: 'Se cargó el perfil de ejemplo de Nidho Playground.',
      verifiedCompetitors: (v: number, total: number) =>
        `Se verificaron ${v} de ${total} sitios web de competidores.`,
      notesSaved: 'Notas guardadas.',
      auditSaved: 'Auditoría guardada en tu historial.',
      workspaceSaved: (name: string) => `Espacio "${name}" guardado.`,
      auditDeleted: 'Auditoría eliminada.',
      workspaceDeleted: 'Espacio eliminado.',
      openedAudit: (title: string) => `Abriendo "${title}".`,
      loadedWorkspace: (name: string) =>
        `Espacio "${name}" cargado. Revisa las palabras clave o genera el reporte.`,
      importedCsv: (n: number, file: string) => `Se importaron ${n} palabras clave desde ${file}.`,
      selectKeywordError: 'Selecciona al menos una palabra clave validada para generar el reporte.',
    },
  },
} as const;

export type TranslationDict = (typeof TRANSLATIONS)['en'] | (typeof TRANSLATIONS)['es'];
