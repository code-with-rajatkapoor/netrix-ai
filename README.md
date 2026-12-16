# Netrix AI

**AI-Powered Mathematical Cybersecurity & Attack Path Intelligence Platform**

> "Connecting Networks. Predicting Risks."

## Overview

Netrix AI is a cybersecurity intelligence platform that represents computer networks as mathematical graphs and analyzes their structure to identify risky connections, vulnerable nodes, and potential attack paths. Built with a focus on mathematical rigor, explainable AI, and defensive security.

## Features

### Core Analysis Engine
- **Graph Theory Algorithms**: Degree, Betweenness, Closeness, Eigenvector centrality
- **Attack Path Analysis**: Weighted shortest paths (Dijkstra) between entry points and critical assets
- **Risk Scoring Model**: Weighted formula (Vulnerability 30%, Criticality 25%, Accessibility 20%, Privilege 15%, Impact 10%)
- **Defensive Simulation**: Apply controls (isolation, permission reduction, firewall, hardening) with before/after comparison
- **Network Resilience**: Bridge detection, articulation points, single points of failure

### AI Intelligence
- **Explainable AI**: Natural language explanations referencing actual mathematical metrics
- **Risk Explanations**: Why specific nodes are high-risk with metric breakdowns
- **Attack Path Summaries**: Human-readable path descriptions with defensive recommendations
- **Simulation Comparisons**: Before/after analysis with risk reduction percentages
- **Report Generation**: Professional security assessment reports

### Interactive Visualization
- **Network Explorer**: Interactive React Flow graph with filtering, search, and node details
- **Risk Analytics**: Centrality bar charts, risk vs centrality scatter plots, correlation tables
- **Attack Path Simulator**: Entry/target selection, path visualization, defensive controls
- **Dashboard**: Real-time stats, risk distribution, asset categories, health metrics

## Tech Stack

| Layer | Technology |
|-------|------------|
| **Backend** | FastAPI, Python 3.12, SQLAlchemy 2.0, Alembic |
| **Database** | PostgreSQL (production), SQLite (dev) |
| **Graph Engine** | NetworkX 3.3 |
| **AI/ML** | Google Gemini, Ollama (local), Mock provider |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS |
| **Graph Viz** | React Flow 11 |
| **Charts** | Recharts |
| **Auth** | JWT (HS256), bcrypt, RBAC |
| **Deployment** | Docker, Docker Compose, GitHub Actions |

## Quick Start

### Prerequisites
- Docker & Docker Compose
- Node.js 20+ (for frontend development)
- Python 3.12+ (for backend development)

### Using Docker Compose (Recommended)

```bash
# Clone the repository
git clone https://github.com/code-with-rajatkapoor/netrix-ai.git
cd netrix-ai

# Copy environment file and configure
cp .env.example .env
# Edit .env with your values

# Start all services
docker-compose up -d

# Access the application
# Frontend: http://localhost
# Backend API: http://localhost:8000
# API Docs: http://localhost:8000/docs
```

### Local Development

#### Backend
```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# Set up database
cp .env.example .env
# Edit .env with your DATABASE_URL

# Run migrations
alembic upgrade head

# Start server
python -m app.main
```

#### Frontend
```bash
cd frontend
npm install
npm run dev
```

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login, returns JWT
- `GET /api/auth/me` - Current user info
- `POST /api/auth/create-admin` - Create first admin (idempotent)
- `GET /api/auth/users` - List users (admin)
- `PATCH /api/auth/users/{id}/role` - Update role (admin)
- `PATCH /api/auth/users/{id}/deactivate` - Deactivate user (admin)

### Network Analysis
- `GET /api/dashboard` - Dashboard statistics
- `GET /api/network` - Full network data
- `POST /api/network/load-demo` - Load demo network
- `GET /api/network/{id}/metrics` - Centrality metrics
- `POST /api/analysis/centrality` - Calculate centrality
- `POST /api/analysis/attack-path` - Find attack paths
- `POST /api/analysis/risk` - Calculate node risk score

### Simulation
- `POST /api/simulation/apply-control` - Apply defensive control
- `POST /api/simulation/compare` - Compare before/after

### AI Intelligence
- `POST /api/ai/explain` - AI explanation with context
- `POST /api/reports/generate` - Generate security report

## Project Structure

```
netrix-ai/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── routes.py          # Analysis endpoints
│   │   │   └── auth_routes.py     # Auth endpoints
│   │   ├── core/
│   │   │   ├── config.py          # Settings
│   │   │   ├── database.py        # DB session
│   │   │   ├── auth.py            # JWT, password hashing, RBAC
│   │   │   └── database.py        # DB init
│   │   ├── models/
│   │   │   ├── database.py        # SQLAlchemy models
│   │   │   └── network.py         # Pydantic models
│   │   ├── services/
│   │   │   ├── graph_engine.py    # NetworkX algorithms
│   │   │   └── ai_engine.py       # AI providers
│   │   └── main.py                # FastAPI app
│   ├── alembic/                   # Migrations
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   └── layout/            # Sidebar, Header, Layout
│   │   ├── pages/
│   │   │   ├── OverviewPage.tsx
│   │   │   ├── NetworkExplorerPage.tsx
│   │   │   ├── AttackPathSimulatorPage.tsx
│   │   │   ├── RiskAnalyticsPage.tsx
│   │   │   ├── AIIntelligencePage.tsx
│   │   │   ├── ReportsPage.tsx
│   │   │   └── SettingsPage.tsx
│   │   ├── api/client.ts          # Axios client
│   │   ├── components/GraphView.tsx
│   │   ├── types/index.ts
│   │   ├── utils/helpers.ts
│   │   └── constants.tsx
│   ├── Dockerfile
│   └── nginx.conf
├── docker-compose.yml
├── .github/workflows/ci.yml
└── .env.example
```

## Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string | `sqlite:///./netrix_ai.db` |
| `SECRET_KEY` | JWT signing key (min 32 chars) | **Required** |
| `AI_PROVIDER` | `mock`, `gemini`, `ollama` | `mock` |
| `GEMINI_API_KEY` | Google Gemini API key | - |
| `OLLAMA_BASE_URL` | Ollama server URL | `http://localhost:11434` |
| `OLLAMA_MODEL` | Ollama model name | `llama3.2:3b` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | JWT expiration | `30` |

### AI Providers
- **Mock** (default): Built-in explanations, no API key needed
- **Gemini**: Google's Gemini API, requires `GEMINI_API_KEY`
- **Ollama**: Local LLM, requires Ollama server running

## Demo Network

The platform includes a synthetic enterprise network with 21 nodes and 32 connections featuring intentional security weaknesses:
- Overly connected workstation (WS-Eng-01)
- Insufficiently segmented server (SRV-App-01)
- Unnecessarily exposed database (DB-Prod-01)
- Admin account with excessive permissions (Admin-Root)
- Critical infrastructure with weak protection (SCADA-Main)

## Testing

```bash
# Backend
cd backend
python -m pytest tests/ -v

# Frontend
cd frontend
npm run test
```

## Deployment

### Production Checklist
- [ ] Set strong `SECRET_KEY` (32+ random chars)
- [ ] Configure PostgreSQL with SSL
- [ ] Set `ENVIRONMENT=production`
- [ ] Configure reverse proxy (nginx/traefik) with SSL
- [ ] Set up database backups
- [ ] Configure monitoring (Prometheus/Grafana)
- [ ] Set up log aggregation
- [ ] Configure rate limiting
- [ ] Enable CORS for production domains only

### Docker Production
```bash
docker-compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

## Contributing

1. Fork the repository
2. Create feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open Pull Request

## License

MIT License - see LICENSE file for details.

## Acknowledgments

- NetworkX for graph algorithms
- React Flow for graph visualization
- Recharts for data visualization
- FastAPI for the excellent framework
- Tailwind CSS for styling