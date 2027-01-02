# Netrix AI

**Defensive network-risk analysis for learning and demonstration.** Netrix models synthetic or authorized network data as a graph, calculates risk indicators, explores theoretical paths, and compares defensive controls. It does not scan or exploit real systems.

[Source code](https://github.com/code-with-rajatkapoor/netrix-ai) · [CI workflow](https://github.com/code-with-rajatkapoor/netrix-ai/actions/workflows/ci.yml)

## What it does

- Visualize network topologies and asset risk with an interactive graph
- Calculate configurable risk scores and graph centrality metrics
- Explore weighted shortest paths and alternative theoretical routes
- Simulate defensive changes and compare before/after risk
- Import and export JSON/CSV networks and generate reports
- Explain calculations with a mock provider by default; Gemini and local Ollama are optional

**Safety note:** data and attack paths are models for defensive education, not evidence of a real vulnerability or attack.

## Stack

- **Frontend:** React, TypeScript, Vite, React Flow, Recharts
- **Backend:** FastAPI, SQLAlchemy, NetworkX, Alembic
- **Data:** SQLite by default; PostgreSQL supported
- **Checks:** pytest and Ruff for backend; typecheck, ESLint, Vitest, and production build for frontend

## Run locally

Requirements: Python 3.12+, Node.js 20+, and PostgreSQL for the CI-style backend setup. Local development defaults to SQLite.

### Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
python -m pip install -r requirements.txt
cp .env.example .env
alembic upgrade head
python -m app.main
```

API docs are available at <http://localhost:8000/docs>.

### Frontend

```bash
cd frontend
npm ci --legacy-peer-deps
npm run dev
```

Open <http://localhost:5173>. The frontend proxies API requests to the backend.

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

## Dark Mode / Theming

Netrix AI supports light, dark, and system-preference themes. The user's choice is persisted to `localStorage` and synced to the backend via `PUT /api/settings/theme`.

### Theme preferences
| Value | Description |
|-------|-------------|
| `light` | Always use light theme |
| `dark` | Always use dark theme |
| `system` | Follow `prefers-color-scheme` media query |

### Backend API
- `GET /api/settings/theme` — Returns the current user's theme preference (`{ theme_preference: "light" \| "dark" \| "system" }`). Requires authentication.
- `PUT /api/settings/theme` — Updates the theme preference. Body: `{ "theme_preference": "light" \| "dark" \| "system" }`. Requires authentication.

### Frontend usage
- `ThemeProvider` (React Context) wraps the app and manages theme state.
- `useTheme()` hook exposes `theme`, `resolvedTheme`, `setTheme()`, `toggleTheme()`, `isDark`, and `isReady`.
- `ThemeToggle` button in the header cycles through light → dark → system.
- Design tokens use CSS variables (`--color-bg-primary`, `--color-bg-secondary`, `--color-text-primary`, etc.) defined in `src/index.css`.
- The `dark` class is toggled on `<html>` for smooth CSS transitions.

### Database migration
Alembic migration `d5e8f2a3b1c4` adds `theme_preference` (VARCHAR(20), default `'system'`) to the `users` table.

---

## Testing

### Backend
```bash
cd backend
pytest tests/ -q
ruff check app/ tests/
```

### Frontend
```bash
cd frontend
npm run typecheck
npm run lint
npm test
npm run build
```

GitHub Actions runs backend migrations, tests, and lint; frontend typecheck, lint, tests, and build; then builds Docker images on pushes to `main`. Deployment is configured separately in `render.yaml`—the CI workflow does not deploy.

## Security and limitations

- Use only synthetic or authorized network data.
- The default AI provider is mock; AI explanations summarize calculated results and do not establish vulnerabilities.
- Attack paths are theoretical graph routes, not validated exploit paths.
- Production deployments must provide a strong `SECRET_KEY` and correctly configure database and CORS settings.

## License

MIT. See [LICENSE](LICENSE).
