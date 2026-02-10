# heroku-rag-chatbot — Migration Context

## Tech Stack
- **Language**: TypeScript/JavaScript
- **Framework**: Next.js 16.1.1 (App Router)
- **Package Manager**: npm
- **Runtime Version**: Node.js >=20.0.0

## Architecture
MIA (AI Documentation Assistant) is a RAG chatbot that indexes documentation and provides AI-powered search capabilities. The application:
- Crawls and indexes URLs automatically using pgvector embeddings
- Supports multiple knowledge bases (pipelines) for different documentation sets
- Provides an embeddable widget for any website
- Uses Heroku AI services for embeddings (Cohere), reranking (Cohere), and chat (Claude)
- Streams real-time responses with source citations

## Modules & Key Files
- `frontend/package.json` — Next.js app dependencies and scripts
- `package.json` — Root package with build/start scripts
- `Procfile` — Heroku process definition (web: npm run start)
- `app.json` — Heroku app configuration with required addons and env vars
- `frontend/lib/db.ts` — PostgreSQL operations using pgvector for embeddings
- `frontend/lib/ai.ts` — Heroku AI provider integration (chat, embeddings, reranking)
- `frontend/lib/heroku-ai-provider/` — Local Heroku AI SDK package
- `frontend/app/api/` — Next.js API routes for health, knowledge bases, chat, pipelines

## Packages
| Package | Old Version | New Version | Notes |
|---|---|---|---|
| next | 16.1.1 | 16.1.6 | Security fix for DoS vulnerabilities |
| eslint-config-next | 16.1.1 | 16.1.6 | Updated to match Next.js |
| react | 19.2.3 | 19.2.4 | Latest patch version |
| react-dom | 19.2.3 | 19.2.4 | Updated to match React |
| ai | ^6.0.27 | ^6.0.78 | Significant version bump for AI SDK |
| lucide-react | ^0.562.0 | ^0.563.0 | Icon library update |
| geist | ^1.5.1 | ^1.7.0 | Font library update |
| cheerio | ^1.1.2 | ^1.2.0 | HTML parsing library update |
| zod | ^4.3.5 | ^4.3.6 | Schema validation library update |

## Heroku -> DO Mapping
| Heroku Feature | DO Equivalent | Status |
|---|---|---|
| heroku-postgresql:essential-0 | DO Managed PostgreSQL w/ pgvector | Needs setup |
| Heroku AI (Claude) | Gradient AI Claude models | Code needs updating |
| Heroku AI (Cohere Embed) | Gradient AI Embedding models | Code needs updating |
| Heroku AI (Cohere Rerank) | Gradient AI reranking (if available) | May need alternative |
| heroku-ai-provider package | Modified to use Gradient AI | Needs refactoring |
| Heroku buildpack | Dockerfile | Needs creation |

## Environment Variables
### Required
| Variable | Purpose | .env.docker Value | .env.remote Value |
|---|---|---|---|
| PORT | App listen port | 8080 | 8080 |
| NODE_ENV | Environment | development | production |
| DATABASE_URL | PostgreSQL connection | postgresql://localhost:5432/test | Will be set by Phase B |
| INFERENCE_ENDPOINT | Gradient AI base URL | https://inference.do-ai.run | https://inference.do-ai.run |
| MODEL_ACCESS_KEY | Gradient API key | (from ../../.env) | (from ../../.env) |
| AUTH_SECRET | NextAuth encryption | generated-secret | generated-secret |

### Legacy (to be removed/replaced)
| Variable | Purpose | Replacement |
|---|---|---|
| INFERENCE_URL, INFERENCE_KEY | Heroku Claude API | INFERENCE_ENDPOINT, MODEL_ACCESS_KEY |
| EMBEDDING_URL, EMBEDDING_KEY | Heroku Cohere Embed | INFERENCE_ENDPOINT, MODEL_ACCESS_KEY |
| RERANKING_URL, RERANKING_KEY | Heroku Cohere Rerank | INFERENCE_ENDPOINT, MODEL_ACCESS_KEY |
| HEROKU_INFERENCE_*_* | Multi-service keys | Single Gradient API |

## Test Endpoints
| Endpoint | Method | Expected Status | Expected Response | Notes |
|---|---|---|---|---|
| /api/v1/health | GET | 200 | {"status":"healthy"} | May show DB down locally |
| /api/v1/knowledge-bases | GET | 200 | Array of pipelines | Requires DB |
| /api/v1/pipelines | GET | 200 | Array of pipelines | Same as knowledge-bases |
| /api/auth/guest | POST | 200 | Guest session token | Auth endpoint |
| / | GET | 200 | Next.js landing page | Static content |

## Expected Warnings
- Database connection errors in local Docker (expected without PostgreSQL)
- Missing GRADIENT_API_KEY warnings (expected in local testing)
- NextAuth warnings about AUTH_SECRET (expected with placeholder value)
- pgvector extension warnings (expected without proper PostgreSQL setup)

## Local Testing
- **Docker build**: ✅ PASS (with --legacy-peer-deps due to dependency conflicts)
- **Container port**: 8080
- **Test results**: ✅ Container starts successfully, Next.js reports "Ready in 175ms"
- **Routes discovered**: /, /api/v1/health, /api/v1/knowledge-bases, /api/pipelines, /pipelines, /embed/[id]

## Remote Deployment
- **App ID**: (Phase B fills this)
- **App URL**: (Phase B fills this)
- **Region**: syd1

## Env Files
- `.env.docker` — Local Docker testing variables
- `.env.remote` — Deployment variables (pushed to GitHub Secrets)

## Observations
1. **Heroku AI Provider**: The app includes a local `heroku-ai-provider` package that needs to be completely refactored for Gradient AI. This is a major migration point.

2. **Database Schema**: The app expects PostgreSQL with pgvector extension. Key tables:
   - `pipelines` (id, name, description, settings, timestamps)
   - `chunks` (id, pipeline_id, url, title, content, embedding vector, timestamps)

3. **AI Services**: Currently uses three Heroku AI services:
   - Claude for chat completion (claude-4-5-sonnet)
   - Cohere for embeddings (cohere-embed-multilingual)
   - Cohere for reranking (cohere-rerank-3-5)

   These need to be migrated to Gradient AI equivalents.

4. **Multi-service Architecture**: The Heroku version uses separate API keys for each service (TEAL/GRAY/BLUE keys). Gradient AI uses a single API key, simplifying the configuration.

5. **WAF Considerations**: The current embedding code includes sanitization to avoid WAF blocks on Heroku. May not be needed on DO.

6. **Build Process**: The app uses a two-stage build (root npm install runs frontend npm install, then build).

7. **Static Files**: The app serves a Next.js frontend with API routes. No separate static file hosting needed.