# Deployment & Security Operations Guide

## 1. Environment Configuration Checklist
Before deploying to production, configure every required value in `.env` (never commit `.env`):

1. **PostgreSQL (`DATABASE_URL`)** — Managed Postgres (Neon, Supabase, AWS RDS, or Railway) with TLS enabled (`?sslmode=require`).
2. **Auth & Encryption Secrets**:
   - `JWT_ACCESS_SECRET` (64 random hex bytes)
   - `JWT_REFRESH_SECRET` (64 random hex bytes)
   - `DOCUMENT_ENCRYPTION_KEY` (32 random bytes / 64 hex chars for AES-256-GCM)
   - `COOKIE_SECURE=true`
3. **Cloudflare R2 (`STORAGE_DRIVER=r2`)**:
   - `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_ENDPOINT`
   - Keep the bucket **private**. Never enable public bucket access for citizen documents.
4. **AI Provider (OpenAI / Groq / Gemini)**:
   - `AI_PROVIDER`, `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`
5. **Email / SMTP**:
   - `EMAIL_DRIVER=smtp`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`
6. **Payments (Razorpay)**:
   - `PAYMENT_DRIVER=razorpay`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
7. **Redis (Optional for caching/queues)**:
   - `REDIS_URL`, `BULLMQ_ENABLED=true`

## 2. Database Migration & Seed
```bash
npm run db:generate
npm run db:migrate --workspace=@jansathi/api
npm run db:seed
```

## 3. Running with Docker Compose
```bash
docker compose up --build -d
```

## 4. Security & Backup Checklist
- Put Cloudflare WAF & HTTPS TLS termination in front of both web and API services.
- Configure daily automated encrypted PostgreSQL backups and R2 lifecycle/versioning policies.
- Rotate JWT and encryption keys on a defined security schedule.
- Disable demo accounts (`*.jansathi.local`) before going live.
