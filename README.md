# Netrix AI

Netrix AI is a cybersecurity risk analysis platform. It maps a network, scores each asset, finds likely attack paths, and explains the results in plain language.

## Features

- Network graph explorer with risk-colored nodes and edges.
- Risk scoring with editable weights.
- Attack path explorer and simulator.
- Risk analytics, history and recommendations.
- AI explanations and report generation with Gemini or a built-in fallback.
- CSV and JSON network import with validation and templates.
- Built-in sample networks: small office, cloud startup and retail branch.
- Role-based accounts: admin, analyst and viewer.
- Printable security report export.
- Guided demo tour.

## Architecture

- Backend: FastAPI, SQLAlchemy, SQLite (default) or PostgreSQL (via `DATABASE_URL`), NetworkX, Alembic.
- Frontend: React, TypeScript, Vite, Tailwind CSS, React Flow, Recharts.
- Deployed on Render from the `main` branch.

## Local setup

Backend:

```bash
cd backend
python -m venv .venv
.venv/bin/pip install -r requirements.txt
cp .env.example .env
.venv/bin/alembic upgrade head
.venv/bin/python -m app.main
```

**Database:** Netrix AI defaults to **SQLite** (`./netrix_ai.db`) for local development and demos.  
For production, set the `DATABASE_URL` environment variable to a PostgreSQL connection string (e.g. `postgresql+psycopg://user:pass@host:5432/dbname`). SQLAlchemy will use it automatically — no code changes needed.

Frontend:

```bash
cd frontend
npm install
npm run dev
```

## Gemini API key setup

1. Create a key in Google AI Studio.
2. Sign in to Netrix AI.
3. Open Settings.
4. Choose Gemini as the AI provider.
5. Paste the key and save.
6. Use Test AI connection to confirm it works.

The key is stored on the server and is never returned to the browser. If no key is set, Netrix AI uses the built-in provider and clearly marks the output as non-AI.

## Demo walkthrough

1. Click Open Demo on the landing page.
2. Read the Overview page for the overall risk score.
3. Open Network Explorer and click a high-risk node.
4. Open Attack Path Explorer and review the top path.
5. Open Risk Analytics for trends and recommendations.
6. Open Reports and export a printable report.

## Tests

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
npm run build
```