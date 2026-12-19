# JanSathi System Architecture

## 1. Overview

JanSathi is architected as a **modular monolith** in a TypeScript monorepo (`npm workspaces`), designed for reliability, strict security around citizen personal documents, and straightforward horizontal scaling into independent services as load grows.

```mermaid
flowchart TD
    Citizen["Citizen / Operator / Admin (Browser & Mobile)"] --> CDN["Cloudflare CDN & WAF"]
    CDN --> Web["apps/web (React + Vite + Tailwind + TanStack Query)"]
    CDN --> LB["Load Balancer / Reverse Proxy"]
    LB --> API["apps/api (Node.js + Express + TypeScript)"]

    subgraph Modules["Modular Monolith (apps/api/src/modules)"]
        Auth["Auth & RBAC"]
        Users["Users & Profiles"]
        Docs["Smart Documents"]
        Forms["Dynamic Form Engine"]
        Apps["Applications & PDF"]
        Pay["Pricing & Payments"]
        Op["Operator & Branches"]
        Admin["Admin & Audit"]
        AI["JanSathi AI & RAG"]
        Notif["Notifications"]
        Analytics["Analytics & Reports"]
    end

    API --> Modules
    Modules --> PG["PostgreSQL (Prisma ORM)"]
    Modules --> Redis["Redis (Cache / Rate Limits / BullMQ)"]
    Modules --> R2["Cloudflare R2 (Private Encrypted Storage)"]
    Modules --> AIProv["External AI Provider (OpenAI / Groq / Gemini)"]
    Modules --> PayGW["Payment Gateway (Razorpay / Sandbox)"]
    Modules --> Mail["SMTP / Email / SMS / WhatsApp Providers"]
    Redis --> Workers["Async Workers (PDF / AI / OCR / Notifications)"]
```

## 2. Core Principles

1. **Zero Trust & Server-Side Authorization**: Every protected endpoint verifies JWT access token, active user status, and granular RBAC permissions server-side.
2. **Versioned Form Schemas**: `government_forms` links to immutable `form_versions` so existing applications never break when admins update a template.
3. **Clear Distinction Between Prepared & Submitted**: JanSathi explicitly separates `PREPARED` (PDF ready on JanSathi) from `SUBMITTED_EXTERNALLY` (applicant submitted on the official government portal). It never pretends to submit forms without an officially authorized integration.
4. **Provider Abstraction Layers**:
   - **AI**: OpenAI-compatible interface (`AI_PROVIDER`, `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`).
   - **Storage**: Cloudflare R2 (S3-compatible) with AES-256-GCM encrypted private local disk dev adapter.
   - **Payments**: Gateway interface supporting verified webhooks and idempotency keys (`razorpay` or clearly marked `sandbox`).
   - **Email / SMS / WhatsApp**: Approved provider interfaces with clearly labeled development console fallback.
5. **DPDP Act Readiness**: Purpose-specific consent records, field minimization, AES-256-GCM encryption at rest for documents, signed short-lived download URLs, data export, and account deletion.

## 3. Monorepo Layout

- `apps/web` — React 18, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, React Hook Form, Zod, Lucide React
- `apps/api` — Express, TypeScript, Prisma ORM, PostgreSQL, Zod, PDF-Lib, Helmet, CORS, Swagger/OpenAPI
- `packages/types` — Shared TypeScript domain interfaces and enums
- `packages/validation` — Shared Zod schemas for frontend & backend consistency
- `packages/shared` — Shared constants, Indian states, currency/date formatters, i18n helpers (EN/HI)
- `infrastructure/` — Dockerfiles, nginx config, cloud deployment guidance
- `docs/` — Architecture, database schema, API reference, deployment guide
- `tests/load/` — k6 load testing scripts

## 4. Scalability Path

- **Stateless API**: JWT access tokens + database/Redis-backed refresh token rotation allow scaling API containers horizontally behind a load balancer.
- **Caching**: Public form catalogs, categories, and state metadata can be cached in Redis; private user documents and PII are never cached in shared caches.
- **Background Queues**: BullMQ (when `BULLMQ_ENABLED=true` and `REDIS_URL` is set) processes PDF generation, OCR extraction, embedding indexing, and reminder emails asynchronously. When disabled in local development, an in-process async runner executes safely with structured logs.
- **Read Replicas & Connection Pooling**: Configure PgBouncer and `DATABASE_READ_REPLICA_URL` as read traffic scales.
