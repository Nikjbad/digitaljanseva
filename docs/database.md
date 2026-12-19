# JanSathi Database Schema

The normalized PostgreSQL schema uses **UUID primary keys**, strict foreign keys, composite indexes, unique constraints, timestamps (`created_at`, `updated_at`), and soft deletion (`deleted_at`) where appropriate.

Source of truth: [schema.prisma](file:///c:/Users/nik20/OneDrive/Desktop/janSevaKendra/apps/api/prisma/schema.prisma).

## Entity Groups

### 1. Identity, RBAC & Consent
- `users` — Core auth credentials (bcrypt hash), email/phone verification flags, MFA fields, status, language preference, soft delete.
- `user_profiles` — Personal citizen details (name, parents' names, DOB, gender, address, state, district, PIN, education JSON).
- `roles` & `permissions` & `role_permissions` & `user_roles` — Flexible RBAC covering `GUEST`, `USER`, `OPERATOR`, `ADMIN`, `SUPER_ADMIN`.
- `refresh_tokens` — Rotated, hashed refresh tokens with device/IP metadata and revocation timestamp.
- `otp_codes` — Hashed email/phone OTP codes with expiry and attempt limits.
- `user_consents` — DPDP Act purpose-specific consent records with version and timestamp.

### 2. Operator & Branches
- `operators` — Jan Seva Kendra business profile, approval status, commission rate, owner user FK.
- `operator_branches` — Multi-location branch addresses and contact info.
- `customers` — Customers registered by operators with explicit consent tracking and authorized operator scope.

### 3. Document Vault
- `document_types` — Master catalog (Aadhaar, PAN, Voter ID, Marksheets, Income/Caste/Domicile Certificate, Photo, Signature, etc.) with allowed MIME types and max size.
- `documents` — Private storage key, AES-256-GCM IV/auth tag metadata, SHA-256 checksum, verification status (`UPLOADED`, `OCR_EXTRACTED`, `USER_CONFIRMED`, `OFFICIALLY_VERIFIED`), optional expiry, owner user/customer FK.
- `document_access_logs` — Audit trail of every upload, preview, signed URL issue, download, replace, and delete.

### 4. Dynamic Form Engine
- `form_categories` — Government service categories (bilingual EN/HI name, slug, icon, sort order).
- `government_forms` — Core form metadata (state, department, official URL, dates, fees, instructions, verification date, publication status).
- `form_versions` — Immutable snapshots of schema versions so live applications are unaffected by admin edits.
- `form_fields` — Dynamic fields (`TEXT`, `NUMBER`, `DATE`, `SELECT`, `RADIO`, `CHECKBOX`, `ADDRESS`, `FILE`, `PHOTOGRAPH`, `SIGNATURE`, `EDUCATION`) with conditional visibility JSON and profile auto-fill mapping keys.
- `form_required_documents` — Required/optional document types linked to a form version.

### 5. Applications & Workflow
- `applications` — Unique human-readable `application_number`, user, optional operator/customer, form & pinned `form_version`, status (`DRAFT` -> `PREPARED` -> `SUBMITTED_EXTERNALLY` -> `COMPLETED` etc.), payment status, generated PDF storage key, external portal reference, notes.
- `application_field_values` — User-confirmed and autosaved dynamic field values.
- `application_status_history` — Immutable transition audit log with actor and reason.

### 6. Pricing, Payments & Commissions
- `service_prices` — Effective-dated pricing (govt fee, platform fee, operator fee, GST rate, currency).
- `coupons` — Promotional discounts with validity windows and usage limits.
- `payments` — Order record with idempotency key, subtotal, discount, tax, total, status, receipt number.
- `payment_transactions` — Gateway payloads, signatures, webhook verification status.
- `refunds` — Refund lifecycle records linked to payments.
- `operator_commissions` — Earned commissions per completed operator-assisted application.

### 7. AI Assistant & RAG Knowledge Base
- `ai_conversations` & `ai_messages` — Persistent citizen chat threads, language, sources cited, token usage.
- `knowledge_documents` & `knowledge_chunks` — Verified platform/government documents split into searchable chunks with source URL, last verification date, and optional embedding vector JSON (upgradeable to `pgvector`).

### 8. Platform Operations & Security
- `notifications` — In-app, email, and reminder notifications with read timestamps.
- `audit_logs` — Immutable administrative and security event logs (actor, action, resource, IP, metadata).
- `support_tickets` — Help center and contact submissions.
- `system_settings` — Platform-wide configurable settings (non-secret runtime controls, AI quotas, feature flags).
