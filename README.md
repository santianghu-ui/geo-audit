# `geo-audit` — Generative Engine Optimization (GEO) Audit Studio & CLI

A modular **Generative Engine Optimization (GEO)** brand authority and competitive SWOT audit suite with two interfaces sharing the same scoring methodology:

1. **GEO Audit Studio (Hosted Web App)** — Interactive React + TypeScript + Express web app deployed on Google Cloud Run with Google Sign-In and Firestore persistence for reusable workspaces, saved audit history, analyst notes, CSV keyword imports, and one-click Markdown/JSON export.
2. **`geo-audit` Python CLI (`src/geo_audit/`)** — Strictly typed Python 3.12+ modular prototype with abstract ingestion interfaces (`KeywordDataSource`, `SearchPerformanceIngestor`, `SerpIngestor`, `LLMProbeIngestor`), deterministic mocks, authority & SWOT processing engine, and JSON/Markdown report generators.

## Repository Structure

```text
geo-audit/
├── index.html                        # Web app entry HTML
├── package.json                      # Web app & Express server manifest
├── server.js                         # Express API + static SPA server (PORT=8080)
├── geo-engine.js                     # GEO authority & SWOT computation engine
├── web/                              # React + TypeScript + Tailwind frontend
│   ├── App.tsx
│   ├── firebase.ts
│   ├── exporters.ts
│   ├── types.ts
│   └── main.tsx
├── firestore.rules                   # Audited owner-isolated Firestore security rules
├── firebase-blueprint.json           # Firestore entity & collection schema
├── pyproject.toml                    # Python CLI package & strict mypy/ruff/pytest config
├── examples/
│   └── sample_keywords.csv
├── src/geo_audit/                    # Modular Python CLI (ingestion / processing / analysis)
└── tests/                            # Python pytest suite
```

## Web App Local Development

```bash
npm install
npm run build
npm start
```

## Python CLI Usage

```bash
# Markdown report to stdout
PYTHONPATH=src python3 -m geo_audit audit \
  --client "VectraDB" \
  --competitors "Pinecone,Weaviate,Qdrant" \
  --keywords-file examples/sample_keywords.csv \
  --format markdown

# JSON report written to disk
PYTHONPATH=src python3 -m geo_audit audit \
  --client "VectraDB" \
  --competitors "Pinecone,Weaviate,Qdrant" \
  --keywords-file examples/sample_keywords.csv \
  --format json \
  --output reports/vectradb_audit.json
```

## Quality Checks

```bash
# Python CLI
pytest
mypy --strict src tests
ruff check src tests

# Web App & Security Rules
npm run typecheck
npm run build
npm run lint:rules
```
