# TripMate AI

Intelligent multi-agent travel planner built with React, TypeScript, Express, Python FastAPI, LangGraph, and PostgreSQL. TripMate AI researches destinations, flights, and hotels, builds day-by-day itineraries, optimizes budgets, visualizes trips on interactive maps, compares destinations, and supports conversational trip editing.

Project URL: https://tripmate-ai-9236.ai.studio/

## Architecture

- **Frontend (`src/`)**: React 19 + TypeScript + Vite + Tailwind CSS v4 with URL-based History routing, Leaflet interactive maps, and Recharts budget breakdowns.
- **Web Server & Smart Proxy (`server.ts`)**: Node.js 22 + Express 4 API serving the React app, cookie- and Firebase-backed authentication, PostgreSQL CRUD via Drizzle ORM, and SSE streaming. Automatically proxies multi-agent requests to the Python FastAPI service when `FASTAPI_URL` and `INTERNAL_SERVICE_TOKEN` are configured and `/health` verifies `service: "tripmate-fastapi"`; otherwise falls back seamlessly to the built-in TypeScript LangGraph workflow (`src/server/agents/`).
- **Python FastAPI Microservice (`backend/`)**: Internal FastAPI + Pydantic v2 service running a 7-node LangGraph `StateGraph` with LangChain Groq (`ChatGroq`) + Gemini fallback (`gemini-2.5-flash`), AviationStack flight lookup, Tavily destination/hotel web research, and PostgreSQL checkpointing (`AsyncPostgresSaver`) with thread ownership verification.
- **Database (`src/db/schema.ts`)**: PostgreSQL storing `users`, `sessions`, `trips`, `trip_messages`, and `workflow_checkpoints`, plus LangGraph checkpoint tables when FastAPI connects.

## Multi-Agent Workflow

1. `destination_research` — Analyzes the travel request, attractions, climate, and local guidance.
2. `flight_research` — Looks up flight schedules (AviationStack when configured, otherwise route estimates).
3. `hotel_research` — Researches stay options (Tavily when configured, otherwise structured recommendations).
4. `itinerary_planning` — Builds a day-by-day schedule with times, locations, and estimated costs.
5. `budget_calculation` — Computes deterministic cost breakdowns across flights, hotels, activities, food, and transit.
6. `travel_optimization` — Optimizes the plan when the estimated total exceeds the target budget.
7. `final_recommendation` — Produces the final structured travel plan and tips.

## Pages & Routes

| Route | Description |
| --- | --- |
| `/` | Trip planner home & natural-language request builder |
| `/dashboard` | Overview dashboard with saved trip metrics and quick actions |
| `/itinerary` | Day-by-day itinerary, flights, hotels, map, and AI chat editor |
| `/budget` | Cost breakdown charts, flight/hotel switching, and savings tips |
| `/compare` | Side-by-side destination comparison |
| `/saved` | Saved trips library (authenticated) |
| `/profile` | User profile, travel preferences, and password management |
| `/login` | Sign in (email/password or Google Sign-In) |
| `/signup` | Create a new account |

## Security & Authentication

- Email/password sessions use `HttpOnly; Secure; SameSite=None; Partitioned` cookies backed by server-side PostgreSQL sessions (`sessions` table) — no auth tokens are stored in `localStorage` or `sessionStorage`.
- CSRF protection via `X-Requested-With: TripMateAI` / matching origin checks.
- Protected FastAPI routes require a shared `X-Internal-Service-Token` header verified with constant-time comparison (`hmac.compare_digest`), and FastAPI is only exposed on the internal Docker network (`expose: "8000"`).
- Checkpoint inspection and workflow resumption enforce strict thread ownership against the authenticated user ID.

## Project Structure

```text
.
├── backend/
│   ├── app/
│   │   ├── assistant.py       # Conversational trip editor
│   │   ├── budget.py          # Deterministic budget calculator
│   │   ├── compare.py         # Destination comparison agent
│   │   ├── config.py          # Pydantic settings & provider configuration
│   │   ├── graph.py           # 7-node LangGraph multi-agent workflow
│   │   ├── integrations.py    # AviationStack & Tavily integrations
│   │   ├── llm.py             # LangChain Groq + Gemini fallback helper
│   │   ├── main.py            # FastAPI routes, SSE streaming, AsyncPostgresSaver
│   │   └── schemas.py         # Pydantic v2 request/response models
│   ├── tests/test_api.py      # FastAPI & validation tests
│   ├── Dockerfile
│   └── requirements.txt
├── src/
│   ├── components/            # React views (Home, Dashboard, Itinerary, Budget, Compare, Saved, Profile, Login, Signup)
│   ├── db/                    # Drizzle ORM schema, connection, and query helpers
│   ├── lib/                   # Firebase client & admin helpers
│   ├── middleware/            # Express auth & cookie session middleware
│   ├── server/agents/         # Built-in TypeScript multi-agent fallback workflow
│   ├── types/                 # Shared TypeScript interfaces
│   └── App.tsx                # URL-based router & layout shell
├── Dockerfile                 # Multi-stage Node 22 production image
├── docker-compose.yml         # PostgreSQL + FastAPI backend + Node web server
├── server.ts                  # Express server, API routes, and FastAPI smart proxy
├── .env.example               # Documented environment variables
└── package.json
```

## API Endpoints

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Server health and FastAPI proxy availability |
| `GET` | `/api/auth/session` | Optional | Restore current session profile and stats |
| `POST` | `/api/auth/register` | Public | Register an email/password account |
| `POST` | `/api/auth/login` | Public | Sign in and issue `HttpOnly` session cookie |
| `POST` | `/api/auth/logout` | Optional | Revoke session and clear cookie |
| `GET` / `PATCH` / `DELETE` | `/api/profile` | Required | Read, update, or delete user profile |
| `POST` | `/api/profile/password` | Required | Change password (email/password accounts) |
| `POST` | `/api/trips/generate-stream` | Optional | Stream multi-agent trip planning progress (SSE) |
| `POST` | `/api/trips/compare` | Optional | Compare two destinations |
| `POST` | `/api/trips/chat` | Optional | Update an active trip plan via chat |
| `GET` | `/api/trips` | Required | List saved trips for the signed-in user |
| `POST` | `/api/trips/save` | Required | Save a trip plan |
| `GET` / `DELETE` | `/api/trips/:threadId` | Required | Load or delete a saved trip |
| `PATCH` | `/api/trips/:threadId/selection` | Required | Switch selected flight, hotel, or budget target |
| `GET` | `/api/trips/:threadId/checkpoints` | Required | Read workflow checkpoint history |
| `POST` | `/api/trips/:threadId/resume` | Required | Resume a workflow from a checkpoint via FastAPI (SSE) |

## Environment Variables

Copy `.env.example` to `.env` and fill in your values (never commit `.env` or secrets):

- **Core**: `PORT`, `NODE_ENV`, `APP_URL`, `FRONTEND_ORIGIN`
- **Database**: `SQL_HOST`, `SQL_PORT`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`, `DATABASE_URL`
- **AI Providers**: `GEMINI_API_KEY`, `GEMINI_MODEL` (`gemini-2.5-flash`), `GROQ_API_KEY`, `GROQ_MODEL` (`openai/gpt-oss-120b`)
- **External Travel APIs (optional)**: `TAVILY_API_KEY`, `AVIATIONSTACK_API_KEY`, `EXTERNAL_API_TIMEOUT_SECONDS`
- **FastAPI Proxy (optional locally; required in Docker Compose)**: `FASTAPI_URL`, `FASTAPI_PORT`, `INTERNAL_SERVICE_TOKEN`, `LANGGRAPH_STRICT_MSGPACK`

## Running with Docker Compose

1. Create `.env` from `.env.example` and set a strong `INTERNAL_SERVICE_TOKEN` plus any API keys (`GEMINI_API_KEY`, `GROQ_API_KEY`, `TAVILY_API_KEY`, `AVIATIONSTACK_API_KEY`).
2. Start PostgreSQL, the internal FastAPI service, and the web server:

```bash
docker compose up --build
```

The `web` service automatically runs `npx drizzle-kit push --config=src/db/drizzle.config.ts --force` once the database and backend health checks pass, then serves TripMate AI at `http://localhost:3000`.

## Running Locally (Without Docker)

### Frontend + Express Server

```bash
npm install
npx drizzle-kit push --config=src/db/drizzle.config.ts --force
npm run dev
```

For a production build and run:

```bash
npm run build
NODE_ENV=production npm start
```

Type-check:

```bash
npm run lint
```

### Python FastAPI Backend (Optional)

```bash
cd backend
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

Run backend tests:

```bash
cd backend
pytest tests/test_api.py
```

When running FastAPI locally, set `FASTAPI_URL=http://127.0.0.1:8000` and matching `INTERNAL_SERVICE_TOKEN` in both `.env` files.
