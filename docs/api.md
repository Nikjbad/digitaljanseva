# JanSathi API Reference (`/api/v1`)

Interactive Swagger UI is served at:
`http://localhost:4000/api/v1/docs` (raw OpenAPI JSON at `/api/v1/openapi.json`).

## Standard Response Envelope
```json
{
  "success": true,
  "message": "Optional message",
  "data": {},
  "meta": { "page": 1, "limit": 12, "total": 42, "totalPages": 4 }
}
```

## Module Route Groups
- `/api/v1/health` — Readiness & integration diagnostics
- `/api/v1/auth` — Register, Login, Refresh Rotation, Logout, OTP Verification, Password Reset, `/me`
- `/api/v1/profile` & `/api/v1/users` — Profile CRUD, DPDP JSON Export, Account Deletion
- `/api/v1/documents` — Document Types, Encrypted Upload, Short-Lived Signed URLs, Download Stream, Confirm, Delete
- `/api/v1/forms` — Categories, States, Paginated Search, Active Schema Details, Admin Versioned CRUD
- `/api/v1/applications` — Create (Auto-fill), Autosave Field Values, Generate Print-Ready PDF, Status Updates
- `/api/v1/payments` — Fee Quote + Coupon, Idempotent Order Create, Razorpay Verification & Webhook
- `/api/v1/ai` — AI Provider Status, RAG Chat Conversations, Document Readiness Check
- `/api/v1/operators` — Dashboard, Branches, Consented Customers, Commissions
- `/api/v1/admin` — Platform Metrics, Users, Operator Approvals, Knowledge Base Indexing, Coupons, Audit Logs, Settings
- `/api/v1/notifications` — In-app Notifications, Preferences, Public Support Ticket Creation
- `/api/v1/analytics` — Citizen Dashboard Overview Metrics
