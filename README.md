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

## Run checks

Backend:

```bash
cd backend
pytest tests/ -q
ruff check app/ tests/
```

Frontend:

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
