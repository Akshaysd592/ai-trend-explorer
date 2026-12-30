# 🚀 AI Trend Explorer — Microservices Dashboard

Enterprise Java Full Stack AI Trend Aggregator & Analyzer.

## 🖼️ UI Preview

<p align="center">
  <b>1. Product Home Page (Guest View)</b><br/><br/>
  <kbd><img src="frontend/public/Homepage.png" alt="AI Trend Explorer product home page" width="100%"></kbd>
</p>

<br/>

<p align="center">
  <b>2. Airy Spotlight Dashboard &amp; Filter Rail</b><br/><br/>
  <kbd><img src="frontend/public/Home%20Product%20Details.png" alt="AI Trend Explorer Airy Spotlight dashboard" width="100%"></kbd>
</p>

<br/>

<p align="center">
  <b>3. Trend Cards Grid</b><br/><br/>
  <kbd><img src="frontend/public/product%20cards.png" alt="AI Trend Explorer trend cards grid" width="85%"></kbd>
</p>

<br/>

<p align="center">
  <b>4. Trend Details &amp; On-Demand AI Analysis</b><br/><br/>
  <kbd><img src="frontend/public/details%20product.png" alt="AI trend detail and analysis" width="85%"></kbd>
</p>

<br/>

<p align="center">
  <b>5. AI Trend Assistant (Streaming RAG + Multi-Turn Chat)</b><br/><br/>
  <kbd><img src="frontend/public/ai%20assistant.png" alt="AI Trend Assistant streaming chat" width="55%"></kbd>
</p>



---

## 📑 Table of Contents


- [UI Preview](#-ui-preview)
- [Overview](#-overview)
- [System Architecture](#-system-architecture)
- [Event-Driven Ingestion & AI Pipeline](#-event-driven-ingestion--ai-pipeline)
- [RAG Indexing & Trend Lifecycle](#-rag-indexing--trend-lifecycle)
- [Hexagonal Architecture (Ports & Adapters)](#-hexagonal-architecture-ports--adapters)
- [Microservices Catalog & Port Matrix](#-microservices-catalog--port-matrix)
- [REST API Reference](#-rest-api-reference)
- [Key Features](#-key-features)
- [Quickstart Guide](#-quickstart-guide)
- [Environment Configuration Matrix](#-environment-configuration-matrix)
- [Testing & Quality Assurance](#-testing--quality-assurance)
- [CI/CD Pipeline](#-cicd-pipeline)
- [Author & Maintainer](#-author--maintainer)
- [License](#-license)

---

## 🌟 Overview

**AI Trend Explorer** discovers AI models and developer tools across **GitHub** and **Hugging Face**, scores their growth, and provides analytics and grounded answers over the collected data. Trend analysis is requested on demand; Kafka-driven indexing keeps the PostgreSQL/pgvector search index synchronized without triggering AI enrichment.

### Key Capabilities:
- **Durable Event-Driven Pipeline**: Transactional outbox events drive ingestion notifications, on-demand analysis, and search indexing through Apache Kafka.
- **Grounded Trend Intelligence**: FastAPI analytics and retrieval-augmented chat use the trend database and pgvector embeddings.
- **Trend Lifecycle**: Successful source snapshots mark missing trends as archived after three consecutive misses; historical rows are retained.
- **Hexagonal Architecture**: Strict domain boundary separation with incoming and outgoing ports.
- **Smart AI Summaries**: Automated categorizations and architectural insights via Google Gemini AI (`gemini-3.5-flash-lite`).
- **Resilient Multi-Layer Caching**: Redis 7 caching with automated fallback to PostgreSQL on cache anomalies.
- **Modern Full-Stack UI**: Next.js 15 App Router, React 19, TypeScript, Tailwind CSS, TanStack Query, and Redux Toolkit.
- **Enterprise Security**: Stateless JWT authentication (HMAC-SHA512), role-based access control, and Spring Cloud Gateway routing.
- **1-Command Containerization**: Production multi-stage Dockerfiles orchestrated via Docker Compose.

---

## 🏗️ System Architecture

```mermaid
flowchart TB
    subgraph ClientTier["Client Tier"]
        FE["Next.js 15 Dashboard (:3000)<br/>React 19 / TypeScript / Tailwind / TanStack Query"]
    end

    subgraph GatewayTier["Gateway & Security Tier"]
        GW["API Gateway (:8080)<br/>Spring Cloud Gateway / CORS / Dynamic Routing"]
    end

    subgraph ServiceTier["Core Microservices Tier"]
        AUTH["Auth Service (:8082)<br/>Spring Security 6 / JWT (HMAC-SHA512)"]
        TREND["Trend Service (:8081)<br/>Hexagonal Architecture / Ingestion Engine / Velocity Scorer"]
        ANALYSIS["AI Analysis Service (:8083)<br/>On-demand Gemini analysis"]
        INTEL["AI Intelligence Service (:8084)<br/>FastAPI analytics / RAG"]
        INDEXER["AI Indexer Worker<br/>Kafka consumer / embeddings"]
    end

    subgraph EventStreaming["Event Streaming Tier (Kafka)"]
        KAFKA["Apache Kafka (:9092)<br/>Ingested / analysis-requested / indexing-requested"]
    end

    subgraph DataTier["Data & Cache Persistence Tier"]
        AUTH_DB[("auth_db (:5434)<br/>PostgreSQL 16 / Liquibase")]
        TREND_DB[("trend_db (:5433)<br/>PostgreSQL 16 / Liquibase")]
        VECTORS[("ai_document_chunks<br/>pgvector embeddings")]
        REDIS[("Redis 7 (:6379)<br/>TTL: 5m / CacheErrorHandler")]
    end

    FE -->|REST Requests| GW
    GW -->|/api/v1/auth/**| AUTH
    GW -->|/api/v1/trends/**| TREND
    GW -->|/api/v1/analysis/**| ANALYSIS
    GW -->|/api/v1/intelligence/**| INTEL

    AUTH --> AUTH_DB
    TREND --> TREND_DB
    TREND <--> REDIS

    INTEL --> TREND_DB
    INDEXER --> TREND_DB
    TREND_DB --> VECTORS
    TREND -->|Transactional outbox| KAFKA
    KAFKA -->|ai.trends.analysis.requested only| ANALYSIS
    KAFKA -->|ai.trends.ingested / ai.trends.indexing.requested| INDEXER
    ANALYSIS -->|Google Gemini API| GEMINI[("Google Gemini 3.5 Flash Lite")]
    ANALYSIS -->|Save AI metadata| TREND
    INTEL -->|SQL + cosine similarity| VECTORS
```

---

## 🔄 Event-Driven Ingestion & AI Pipeline

```mermaid
sequenceDiagram
    autonumber
    actor User as User / Scheduler
    participant GW as API Gateway (:8080)
    participant TS as Trend Service (:8081)
    participant DB as trend_db (PostgreSQL)
    participant Redis as Redis Cache (:6379)
    participant Kafka as Apache Kafka (:9092)
    participant AI as AI Analysis Service (:8083)
    participant IX as Indexer Worker
    participant INT as AI Intelligence Service (:8084)
    participant Gemini as Gemini 3.5 Flash Lite

    User->>GW: POST /api/v1/trends/ingest (Bearer Token)
    GW->>TS: Forward Ingestion Request
    TS->>TS: Ingest from GitHub & Hugging Face
    TS->>TS: Compute Velocity Score
    TS->>DB: Save trends + outbox events in one transaction
    TS->>Redis: Evict "trends" Cache
    TS->>Kafka: Outbox relay publishes 'ai.trends.ingested'
    TS-->>User: 200 OK (Ingestion Summary)

    Kafka->>IX: Consume 'ai.trends.ingested'
    IX->>DB: Read latest trend row
    IX->>IX: Chunk text and create embeddings
    IX->>DB: Upsert changed chunks in pgvector

    User->>GW: POST /api/v1/analysis/trend/{id}
    GW->>AI: Request on-demand analysis
    AI->>Gemini: Generate category and summary
    AI->>TS: PATCH AI metadata
    TS->>DB: Save metadata + indexing outbox event
    TS->>Kafka: Publish 'ai.trends.indexing.requested'
    Kafka->>IX: Consume indexing request
    IX->>DB: Re-index changed chunks only

    User->>GW: POST /api/v1/intelligence/chat
    GW->>INT: Ask question
    INT->>DB: SQL analytics + pgvector retrieval (CURRENT by default)
    INT-->>User: Answer grounded in trend records
```

---

## 🧠 RAG Indexing & Trend Lifecycle

- The Python indexer is a separate worker in `ai-intelligence-service`; it consumes `ai.trends.ingested` and `ai.trends.indexing.requested`. These events are indexing signals, not instructions to run AI analysis.
- The worker loads the latest trend row from PostgreSQL, builds searchable text from its description and available AI metadata, chunks it, and stores content-hash-deduplicated embeddings in `ai_document_chunks` using pgvector. A later on-demand analysis update emits another indexing event; unchanged chunks are skipped.
- Trend changes and Kafka events are written together to `kafka_outbox_events`. The relay retries publish failures; delivery is at least once, so consumers must tolerate duplicate events. The indexer retries failures and sends exhausted messages to the topic's `.DLT` topic.
- Ingestion records are retained. A trend becomes `ARCHIVED` after it is absent from three successful, complete snapshots for its source; failed snapshots do not count. Reappearing trends become `CURRENT` again. Current-only results are the default, with an “Include past trends” option in the dashboard and `include_archived` API parameters.
- AI enrichment remains on demand through `POST /api/v1/analysis/trend/{id}`. Ingestion and indexing do not automatically call the LLM.

---

## 🔷 Hexagonal Architecture (Ports & Adapters)

Each backend service strictly adheres to **Hexagonal Architecture (Ports & Adapters)** principles to ensure zero business logic coupling with external frameworks:

```text
com.aitrend.trend/
├── domain/                     # Pure Business Logic & Domain Models (No framework annotations)
│   ├── model/                  # Trend, SourceType, IngestionResult
│   └── exception/              # TrendNotFoundException, DomainValidationException
├── application/                # Application Use Cases & Ports
│   ├── port/in/                # Inbound Ports (TrendUseCase, IngestTrendsUseCase, Commands/Queries)
│   ├── port/out/               # Outbound Ports (TrendRepositoryPort, IngestionSourcePort, EventPublisherPort)
│   └── service/                # Application Services orchestrating Use Cases
├── adapter/                    # Ports Implementations (Adapters)
│   ├── in/
│   │   ├── web/                # REST Controllers (OpenAPI Generated Specs)
│   │   └── kafka/              # Kafka Consumers (TrendEnrichedEventListener)
│   └── out/
│       ├── persistence/        # Spring Data JPA, Hibernate, PostgreSQL Entities
│       ├── ingestion/          # GitHub / Hugging Face WebClient Ingestion Adapters
│       ├── ai/                 # Gemini AI Adapter & RestClient
│       └── kafka/              # Kafka Producers (EventPublisherAdapter)
└── infrastructure/             # Cross-Cutting Infrastructure
    ├── config/                 # Redis, Kafka, Security, OpenAPI Bean Configurations
    └── exception/              # GlobalExceptionHandler, ProblemDetail RFC 7807
```

---

## 📊 Microservices Catalog & Port Matrix

| Service / Container | Internal Port | Host Port | Protocol | Health Endpoint | Description |
|---|---|---|---|---|---|
| **`frontend`** | `3000` | `3000` | HTTP | `GET /` | Next.js 15 Standalone Web Application |
| **`api-gateway`** | `8080` | `8080` | HTTP | `/actuator/health` | Spring Cloud Gateway (CORS, Routing, Rate Limiting) |
| **`trend-service`** | `8081` | `8081` | HTTP | `/actuator/health` | Hexagonal Trend Ingestion, Scoring, and Repository |
| **`auth-service`** | `8082` | `8082` | HTTP | `/actuator/health` | Spring Security 6, JWT Authentication & User Management |
| **`ai-analysis-service`** | `8083` | `8083` | HTTP | `/actuator/health` | On-demand Gemini analysis consumer |
| **`ai-intelligence-service`** | `8084` | `8084` | HTTP | `GET /health` | FastAPI SQL analytics, chat, and pgvector retrieval |
| **`ai-indexer-worker`** | — | — | Kafka | Kafka consumer | Builds and refreshes trend embeddings from outbox events |
| **`kafka`** | `9092` | `9092` | TCP | Native Broker | Apache Kafka 3.7 Event Streaming Broker |
| **`redis`** | `6379` | `6379` | RESP | `redis-cli ping` | Redis 7 Distributed Cache with CacheErrorHandler |
| **`trend-postgres`** | `5432` | `5433` | PostgreSQL | `pg_isready` | PostgreSQL 16 Database for `trend_db` |
| **`auth-postgres`** | `5432` | `5434` | PostgreSQL | `pg_isready` | PostgreSQL 16 Database for `auth_db` |

---

## 📡 REST API Reference

### 1. Authentication Service (`/api/v1/auth`)

| Method | Endpoint | Auth | Request Body | Description |
|---|---|---|---|---|
| `POST` | `/api/v1/auth/register` | None | `{ "email", "password", "firstName", "lastName" }` | Register a new user account |
| `POST` | `/api/v1/auth/login` | None | `{ "email", "password" }` | Authenticate and obtain JWT access & refresh tokens |
| `GET` | `/api/v1/auth/me` | Bearer | — | Get authenticated user profile |

### 2. Trend Explorer Service (`/api/v1/trends`)

| Method | Endpoint | Auth | Query Parameters | Description |
|---|---|---|---|---|
| `GET` | `/api/v1/trends` | None | `source`, `language`, `q`, `page`, `size`, `sortBy`, `sortDir`, `includeArchived` | List paginated trends (current trends by default) |
| `GET` | `/api/v1/trends/{id}` | None | — | Retrieve single trend by ID |
| `POST` | `/api/v1/trends/ingest` | Bearer | — | Trigger ingestion from GitHub & Hugging Face |
| `PATCH`| `/api/v1/trends/{id}/ai-metadata` | Bearer | `{ "aiCategory", "aiSummary" }` | Update AI metadata for a trend |

### 3. AI Analysis Service (`/api/v1/analysis`)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/v1/analysis/trend/{id}` | None | Trigger on-demand Gemini AI analysis for a specific trend |

### 4. AI Intelligence Service (`/api/v1/intelligence`)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/v1/intelligence/chat` | Bearer | Multi-turn RAG + SQL chat; accepts `include_archived`, `session_id` |
| `POST` | `/api/v1/intelligence/chat/stream` | Bearer | Real-time SSE token streaming (`metadata`, `token`, `done`) |
| `GET` | `/api/v1/intelligence/chat/{session_id}/history` | Bearer | Retrieve recent conversation turns for a session |
| `POST` | `/api/v1/intelligence/index` | Admin | Trigger overlapping chunk & README indexing (`ROLE_ADMIN`) |
| `GET` | `/api/v1/intelligence/analytics/top-repos` | Bearer | Top GitHub projects (TTL cached); accepts `language`, `include_archived` |
| `GET` | `/api/v1/intelligence/analytics/trending-models` | Bearer | Top Hugging Face models (TTL cached); accepts `include_archived` |

---

## 🎯 Key Features

### 1. Next.js 15 Standalone Dashboard
- **Reactive UI**: Filter trends by source (`GITHUB`, `HUGGING_FACE`), programming language, keyword, and sorting (stars, velocity score, date).
- **Dedicated Details View (`/trends/[id]`)**: Full deep-dive page with velocity rank indicators, architectural analysis, topic clouds, and live AI re-analysis triggers.
- **State Management**: Redux Toolkit for UI preferences (view modes, active filters) combined with TanStack Query for server state caching.

### 2. Resilient Redis 7 Multi-Layer Caching
- Configured with `GenericJackson2JsonRedisSerializer` and `JavaTimeModule` for JSON serialization of domain records.
- **`CacheErrorHandler` Fallback**: If Redis becomes temporarily unreachable or suffers deserialization errors, requests automatically fall back to PostgreSQL without failing user calls.

### 3. On-Demand Analysis and RAG Search
- Gemini analysis runs only when a user requests analysis for a specific trend.
- FastAPI combines structured SQL analytics with optional pgvector semantic retrieval and grounds responses in stored trend records.
- Kafka-triggered indexing follows initial ingestion and later AI metadata updates; it does not trigger enrichment.

---

## 🚀 Quickstart Guide

### Prerequisites
- [Docker & Docker Compose](https://docs.docker.com/get-docker/) (Docker Engine 24+ recommended)
- [Git](https://git-scm.com/)

### 1. Clone the Repository
```bash
git clone https://github.com/Akshaysd592/ai-trend-explorer.git
cd ai-trend-explorer
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and provide your **Google Gemini API Key**:
```bash
cp .env.example .env
```
Edit `.env`:
```env
GEMINI_API_KEY=your_actual_gemini_api_key_here
JWT_SECRET=404E635266556A586E3272357538782F413F4428472B4B6250645367566B5970337336763979244226452948404D6351655468576D5A7134743777217A25432A
```

### 3. Start the Entire Distributed Stack
Run Docker Compose in detached mode:
```bash
docker compose up -d --build
```

### 4. Verify System Status
```bash
docker compose ps
```
All configured application containers should report healthy (the indexer worker is a background consumer and does not expose an HTTP health endpoint).

### 5. Access the Platform
- **Local Frontend Web UI**: [http://localhost:3000](http://localhost:3000)
- **Local API Gateway**: [http://localhost:8080](http://localhost:8080)
- **Trend Service OpenAPI Docs**: [http://localhost:8080/v3/api-docs/trends](http://localhost:8080/v3/api-docs/trends)

---

## ⚙️ Environment Configuration Matrix

| Variable Name | Default Value | Target Service | Description |
|---|---|---|---|
| `GEMINI_API_KEY` | — *(Required)* | `trend-service`, `ai-analysis-service` | Google Gemini API Key for LLM classification |
| `GEMINI_MODEL` | `models/gemini-3.5-flash-lite` | `trend-service`, `ai-analysis-service` | Selected Gemini model |
| `JWT_SECRET` | *(HMAC-SHA512 256-bit Key)* | `auth-service`, `trend-service` | Shared signing key for JWT token verification |
| `KAFKA_BOOTSTRAP_SERVERS` | `kafka:9092` | All Services | Kafka broker connection string |
| `KAFKA_TOPICS` | `ai.trends.ingested,ai.trends.indexing.requested` | `ai-indexer-worker` | Topics that trigger indexing |
| `DATABASE_URL` | — | `ai-intelligence-service`, `ai-indexer-worker` | Shared trend database connection |
| `EMBEDDING_PROVIDER` | `ollama` | `ai-indexer-worker` | Embedding provider |
| `EMBEDDING_MODEL` | `nomic-embed-text` | `ai-indexer-worker` | Embedding model |
| `REDIS_HOST` | `redis` | `trend-service` | Redis container host |
| `REDIS_PORT` | `6379` | `trend-service` | Redis connection port |
| `TREND_POSTGRES_DB` | `trend_db` | `trend-postgres`, `trend-service` | Trend database name |
| `AUTH_POSTGRES_DB` | `auth_db` | `auth-postgres`, `auth-service` | Auth database name |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8080` | `frontend` | Gateway URL accessed by the browser |

---

## 🧪 Testing & Quality Assurance

### Run Backend Unit & Integration Tests
```bash
# Test all microservices
./gradlew test

# Or run tests for a specific service
./gradlew :trend-service:test
./gradlew :auth-service:test
./gradlew :ai-analysis-service:test
./gradlew :api-gateway:test
```

### Run Frontend Linting & Build Checks
```bash
cd frontend
npm ci
npm run lint
npm run build

# Test the Python intelligence service
cd ../ai-intelligence-service
python -m pip install -r requirements.txt
python -m pytest
```

---

## 🔁 CI/CD Pipelines (Separated & Path-Filtered)

The project uses modular, path-filtered **GitHub Actions** CI workflows to ensure fast, isolated feedback loops without wasting runner minutes:

| Workflow | Path Triggers | Description |
|---|---|---|
| ☕ **[`backend-ci.yml`](.github/workflows/backend-ci.yml)** | `api-gateway/**`, `auth-service/**`, `trend-service/**`, `ai-analysis-service/**` | Parallel matrix build, dependency caching, and unit testing across all 4 Java 21 Spring Boot services. |
| ⚡ **[`frontend-ci.yml`](.github/workflows/frontend-ci.yml)** | `frontend/**` | Node.js 20 build pipeline executing `npm run lint` and standalone Next.js 15 compilation. |
| 🐳 **[`docker-ci.yml`](.github/workflows/docker-ci.yml)** | `**/Dockerfile`, `docker-compose.yml` | Multi-stage Docker image build validation across all 5 application services. |

```mermaid
flowchart LR
    subgraph Triggers["Path-Filtered Triggers"]
        B_CHG["Backend Changes"] --> B_CI["backend-ci.yml<br/>Java 21 / Gradle Matrix"]
        F_CHG["Frontend Changes"] --> F_CI["frontend-ci.yml<br/>Node 20 / Lint / Build"]
        D_CHG["Docker Changes"] --> D_CI["docker-ci.yml<br/>Buildx Image Matrix"]
    end
```

---

## 👨‍💻 Author & Maintainer

**Akshay**
- GitHub: [@Akshaysd592](https://github.com/Akshaysd592)
- Repository: [ai-trend-explorer](https://github.com/Akshaysd592/ai-trend-explorer)

---

## 📄 License

This project is licensed under the **MIT License** — Copyright © 2026 **Akshay** ([@Akshaysd592](https://github.com/Akshaysd592)).

See the full [LICENSE](LICENSE) file for terms of use and distribution permissions.
