# Netrix AI

**Connecting Networks. Predicting Risks.**

Netrix AI is a defensive cybersecurity intelligence platform that maps a computer network as a mathematical graph, scores each asset's risk, finds likely attack paths, and explains results in plain language. It is built for hackathon demonstration and educational use — all data is synthetic/authorised, no real scanning or exploitation is performed.

---

## What It Does

| Capability | Description |
|------------|-------------|
| **Network Graph Explorer** | Interactive React Flow topology with risk-colored nodes, directional edges, search, filters, minimap, and centrality metrics. |
| **Risk Scoring** | Mathematical formula: `0.30×Vulnerability + 0.25×Criticality + 0.20×Accessibility + 0.15×Privilege + 0.10×Impact`. Weights are configurable and normalized to sum to 1.0. |
| **Attack Path Analysis** | Genuine Dijkstra weighted shortest path (`nx.dijkstra_path`) from entry to target, plus alternative paths via Yen's algorithm (`nx.shortest_simple_paths`). Results are theoretical connectivity — not confirmed exploits. |
| **Defensive Simulation** | Apply controls (isolate node, reduce permissions, restrict connection, add firewall, strengthen config) and see before/after risk comparison. |
| **Risk Analytics** | Centrality bar charts (degree, betweenness, closeness, eigenvector), resilience analysis (bridges, articulation points, SPOFs), historical risk trends. |
| **AI Explanations** | Pluggable providers: **Mock** (default, clearly labelled, no API key), **Gemini** (Interactions API, `gemini-3.5-flash-lite`), **Ollama** (local, dev only). AI explains mathematical results — never fabricates vulnerabilities. |
| **Import / Export** | JSON and CSV network import with validation, template download, and printable security report export. |
| **Authentication & RBAC** | JWT (HS256) + bcrypt, three roles (Admin / Analyst / Viewer), rate limiting on login (5/min), AI explain (30/min), reports (10/min). |

---

## Architecture

```
Frontend (React 18 + TypeScript + Vite, :5173)
        │ HTTPS / API calls
        ▼
Backend (FastAPI + Python 3.12, :8000)
        │ SQLAlchemy 2.0 + Alembic
        ▼
Database: SQLite (default, ./netrix_ai.db) or PostgreSQL (via DATABASE_URL)
        │ NetworkX 3.3
        ▼
Graph Engine: Dijkstra, centrality, risk scoring, resilience, simulation
```

**Tech stack**
- Backend: FastAPI, SQLAlchemy 2.0, NetworkX 3.3, Alembic, JWT (HS256), bcrypt
- Frontend: React 18, TypeScript, Vite, Tailwind CSS, React Flow 11, Recharts, Lucide React
- AI: Mock provider (default), Google Gemini (Interactions API), Ollama (local)
- Deployment: Docker, Docker Compose, GitHub Actions CI/CD, Render

---

## Repository Structure

```
netrix-ai/
├── backend/                 # FastAPI application
│   ├── app/
│   │   ├── api/             # Route handlers (auth, network, analysis, simulation, AI, reports, settings)
│   │   ├── core/            # Config, auth, database, security
│   │   ├── models/          # Pydantic schemas + SQLAlchemy ORM models
│   │   ├── services/        # Graph engine, AI engine, import service, network store, settings store, sample networks
│   │   └── main.py          # App factory, lifespan, CORS, rate-limit middleware
│   ├── alembic/             # Database migrations
│   ├── tests/               # 48 backend tests (pytest)
│   ├── requirements.txt     # Pinned Python dependencies
│   ├── Dockerfile
│   └── alembic.ini
├── frontend/                # React + TypeScript SPA
│   ├── src/
│   │   ├── api/             # Axios client with JWT interceptor
│   │   ├── components/      # GraphView, Sidebar, Header, Layout, ImportNetworkModal, etc.
│   │   ├── hooks/           # useTheme, useRiskHistory, useResponsiveGraph
│   │   ├── pages/           # Overview, NetworkExplorer, AttackPathExplorer, AttackPathSimulator, RiskAnalytics, AIIntelligence, Reports, Settings, Login, Landing
│   │   ├── types/           # TypeScript interfaces
│   │   ├── utils/helpers.ts # Risk formatting, category labels
│   │   └── App.tsx          # Routing + auth state
│   ├── tests/               # 8 frontend tests (Vitest)
│   ├── vitest.config.ts
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
├── scripts/
│   ├── generate_pdf.py      # PDF documentation generator
│   └── generate_simple_pdf.py
├── render.yaml              # Render deployment config
├── docker-compose.yml       # Local Docker deployment
├── .github/workflows/ci.yml # GitHub Actions CI/CD
├── .gitignore
└── README.md
```

---

## Quick Start (Local)

### Prerequisites
- Python 3.12+
- Node.js 20+

### Backend
```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Linux/macOS
# or: .venv\Scripts\activate     # Windows
pip install -r requirements.txt
cp .env.example .env             # Edit .env if needed (SECRET_KEY for production)
alembic upgrade head
python -m app.main
```
Backend runs on `http://localhost:8000`. API docs at `http://localhost:8000/docs`.

### Frontend
```bash
cd frontend
npm install                      # or npm ci --legacy-peer-deps
npm run dev
```
Frontend runs on `http://localhost:5173` and proxies `/api` to `http://localhost:8000`.

### Demo Login
- Click **Open Demo** on the landing page, or use:
  - Admin: `admin@netrix.ai` (password set at first bootstrap)
  - Viewer: `test@netrix.ai`
  - Demo endpoint: `POST /api/auth/demo` returns a token

---

## Configuration

### Environment Variables (Backend)

| Variable | Default | Description |
|----------|---------|-------------|
| `ENVIRONMENT` | `development` | `production` enforces strong SECRET_KEY |
| `SECRET_KEY` | auto-generated (dev) | Required ≥32 chars in production; never commit |
| `DATABASE_URL` | `sqlite:///./netrix_ai.db` | PostgreSQL connection string for production |
| `AI_PROVIDER` | `mock` | `mock`, `gemini`, or `ollama` |
| `GEMINI_API_KEY` | (empty) | Google AI Studio key — stored server-side only |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Gemini model via Interactions API |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Local Ollama (dev only) |
| `CORS_ORIGIN_REGEX` | — | Production frontend domain regex |

**Important:** `SECRET_KEY` is auto-generated per restart in development. In production (`ENVIRONMENT=production`), a strong random key (≥32 characters) must be set or the app refuses to start. Generate one with:
```bash
python -c "import secrets; print(secrets.token_urlsafe(32))"
```

### Frontend Environment
- `VITE_API_BASE_URL` — API base URL (defaults to `/api`, set to Render backend URL in production)

---

## Testing

### Backend
```bash
cd backend
source .venv/bin/activate
pytest tests/ -q          # 48 tests
ruff check app/ tests/    # Lint
```

### Frontend
```bash
cd frontend
npm run typecheck         # tsc --noEmit
npm run lint              # eslint
npm test                  # vitest run (8 tests)
npm run build             # Production build
```

### CI
GitHub Actions (`.github/workflows/ci.yml`) runs on every push:
1. **backend-test** — Python 3.12, PostgreSQL service, pytest, ruff
2. **frontend-test** — Node 20, typecheck, lint, build
3. **docker-build** — Backend + frontend Docker images
4. **deploy** — Placeholder

---

## API Endpoints (Selected)

### Authentication (`/api/auth`)
- `POST /register` — Register new user
- `POST /login` — Login, returns JWT (rate-limited: 5/min)
- `GET /me` — Current user (protected)
- `POST /create-admin` — Bootstrap admin (only if zero users exist)
- `POST /demo` — Demo login (public, returns analyst token)

### Network & Analysis (`/api`)
- `GET /health` — Health check (public)
- `GET /dashboard` — Risk stats, health score, distribution
- `GET /network` — Full graph data (auth required)
- `POST /network/load-demo` — Load synthetic demo network (21 nodes, 32 edges)
- `POST /analysis/attack-path` — Dijkstra shortest path + alternatives
- `POST /analysis/centrality` — Degree, betweenness, closeness, eigenvector
- `POST /analysis/risk` — Node risk score calculation
- `POST /simulation/apply-control` — Apply defensive control
- `POST /simulation/compare` — Before/after comparison
- `POST /ai/explain` — AI explanation (rate-limited: 30/min)
- `POST /reports/generate` — Security report (rate-limited: 10/min)
- `POST /network/import` / `/network/import-csv` — JSON/CSV import

---

## Mathematical Claims (Verified)

- **Dijkstra**: `nx.dijkstra_path` / `nx.dijkstra_path_length` for primary path. Alternative paths via Yen's algorithm (`nx.shortest_simple_paths`), documented in code and tests.
- **Risk formula**: `0.30V + 0.25C + 0.20A + 0.15P + 0.10I`, weights sum to 1.0, tested in `test_edge_weights_affect_path_selection`.
- **Centrality**: Degree (unweighted), betweenness & closeness (weight as distance), eigenvector (weight as strength, informational only — not used in risk scoring).
- **Edge weights**: Lower = more concerning for lateral movement; clamped to `[0.1, 10.0]`.

---

## AI Transparency

- **Default provider**: Mock — clearly labelled `provider: "mock"` in API responses and `AI: mock` badge in UI. No API key required.
- **Gemini**: Uses Interactions API (`google-genai==3.12.0`, model `gemini-3.5-flash-lite`). Requires `GEMINI_API_KEY` in Settings. Errors are sanitized (API key redacted).
- **Ollama**: Local only (development), `llama3.2:3b`.
- **Safety**: AI explains mathematical results only. Never fabricates vulnerabilities. Never claims attacks occurred. Clearly distinguishes observed data from simulation assumptions.

---

## Security

- JWT HS256 with 30-minute expiry (configurable)
- bcrypt password hashing
- RBAC: Admin / Analyst / Viewer
- Rate limiting: login 5/min, AI explain 30/min, reports 10/min (per-IP, sliding window, HTTP 429 + Retry-After)
- CORS restricted to configured origins
- SECRET_KEY: production requires ≥32-char non-weak key
- No secrets or API keys committed (`.env` is gitignored; `.env.example` has placeholders only)
- API key never returned to browser

---

## Deployment

### Render (Live)
- Frontend: `https://netrix-ai-frontend.onrender.com` (static site)
- Backend: `https://netrix-ai-backend.onrender.com` (Docker)
- `SECRET_KEY` auto-generated on Render (`generateValue: true`)
- `ENVIRONMENT=production`, `DEBUG=false`, `AI_PROVIDER=mock`
- `DATABASE_URL` from Render PostgreSQL (free tier)
- `CORS_ORIGIN_REGEX` set to frontend Render domain

### Docker Compose (Local)
```bash
docker-compose up --build
```
Services: `postgres`, `backend` (:8000), `frontend` (:80 via nginx)

---

## Demo Walkthrough (3 minutes)

1. **Dashboard** — Load demo network: 21 assets, 32 connections, 6 high-risk, ~58% health
2. **Network Explorer** — Zoom/pan graph, click `Admin-Root`, view centrality metrics
3. **Attack Path Simulator** — Entry: `WS-Finance-01`, Target: `Admin-Root`; view top 3 paths by cost
4. **Risk Analytics** — Centrality bar charts, risk vs centrality scatter
5. **Defensive Simulation** — Apply "Reduce Permissions" on `Admin-Root`; see risk reduction %
6. **AI Intelligence** — Ask "Why is Admin-Root high risk?"; view math-backed explanation
7. **Reports** — Generate and download printable security report

---

## Limitations (Honest)

- Demo network is synthetic (21 nodes, 32 edges) — real networks require CSV/JSON import
- Rate limiter is in-memory (single-instance); Redis needed for multi-instance production
- Frontend has no end-to-end browser tests (unit tests cover helpers + OverviewPage)
- Attack paths show theoretical connectivity, not validated exploitability
- Ollama provider is development-only

---

## License

MIT License. Free for commercial use.

---

*Built for hackathon demonstration. GitHub: github.com/code-with-rajatkapoor/netrix-ai*