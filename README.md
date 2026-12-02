# SEC-OPS & Compliance Portal

Enterprise-grade **Security Operations, Vulnerability Management, Document Governance (DMS), and Technical Talent (Mini-ATS) Portal** built as a TypeScript monorepo (`apps/api` NestJS 10 + Prisma & `apps/web` Next.js 14 App Router + Tailwind CSS + shadcn/ui).

---

## 1. System Architecture

```mermaid
flowchart TB
  subgraph Web["apps/web — Next.js 14 App Router (Port 3000)"]
    UI_Dash["Executive Command Center (/dashboard)"]
    UI_Vuln["Vuln Tracker & CVSS 3.1 (/vulns)"]
    UI_DMS["Versioned DMS & ACL Vault (/dms)"]
    UI_ATS["Mini-ATS Kanban & Onboarding (/ats)"]
    UI_App["Approval Engine Inbox (/approvals)"]
    UI_Aud["Audit Trail & JSON Diff (/audit-logs)"]
  end

  subgraph API["apps/api — NestJS 10 REST API (/api, Port 4000)"]
    subgraph Core["Shared Core (@Global)"]
      IAM["Auth, Refresh Rotation, OAuth2 & TOTP 2FA"]
      RBAC["Dynamic RBAC + @CheckResourceAcl (IDOR Guard)"]
      Appr["Polymorphic Multi-Step Approval Engine"]
      Stor["Unified Versioned S3 Storage Service"]
      Aud["Global Audit Interceptor & Auto-Redaction"]
    end

    Mod_ATS["ATS Module (/api/ats)"]
    Mod_Vuln["Vuln Tracker Module (/api/vulns)"]
    Mod_DMS["DMS Module (/api/dms)"]
  end

  subgraph Infra["Docker Compose Infrastructure"]
    PG[("PostgreSQL 16 (5432)")]
    RD[("Redis 7 (6379)")]
    S3[("MinIO S3 (9100 / 9101)")]
  end

  Web -->|Bearer JWT + HttpOnly Refresh Cookie| API
  Mod_ATS -->|OFFER Workflow| Appr
  Mod_ATS -->|Onboard: IAM User + Role + CV/NDA| Mod_DMS
  Mod_Vuln -->|VULN_EXCEPTION Workflow| Appr
  Mod_Vuln -->|Export Report v1.0/v2.0| Mod_DMS
  Mod_DMS -->|DOCUMENT Publish Workflow| Appr
  Core --> PG
  IAM --> RD
  Stor --> S3
```

### Monorepo Workspaces

| Workspace / Path | Stack & Responsibility |
| --- | --- |
| `apps/api` | **NestJS 10**, **Prisma ORM**, Passport JWT + Google/GitHub OAuth2, `otplib` TOTP 2FA, Dynamic RBAC & Resource ACL guards, Polymorphic Event-Driven Approval Engine, MinIO S3 Presigned & Buffer Storage, Global Audit Interceptor, and OpenAPI 3.0 (`/api/docs`). |
| `apps/web` | **Next.js 14 App Router**, React 18, TypeScript, Tailwind CSS, shadcn/ui primitives, silent 1st-party Refresh Token Rotation client (`/api` proxy), TOTP 2FA setup & session revocation UI, Executive Telemetry Charts, Kanban ATS, CVSS 3.1 Calculator, DMS Preview/ACL UI, and JSON Diff Audit Inspector. |
| `docker-compose.yml` | Local production-parity infrastructure for **PostgreSQL 16**, **Redis 7** (AOF persistence), and **MinIO S3**. |
| `openapi.json` | Exported OpenAPI 3.0 contract generated directly from NestJS Swagger decorators. |

---

## 2. Docker Services & Environment Setup

### Infrastructure Ports (`docker-compose.yml`)

| Service | Container | Host Port(s) | Default Credentials / Details |
| --- | --- | --- | --- |
| **PostgreSQL 16** | `secops-postgres` | `5432` | `secops` / `secops_secret` (DB: `secops_portal`) |
| **Redis 7** | `secops-redis` | `6379` | Append-only persistence enabled |
| **MinIO S3** | `secops-minio` | `9100` (S3 API), `9101` (Web Console) | `minioadmin` / `minioadmin123` (Bucket: `secops-files`) |

### Environment Variables

Copy `.env.example` to `.env` (and `apps/api/.env` if running workspace commands standalone):

```bash
cp .env.example .env
```

Key configuration variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql://secops:secops_secret@localhost:5432/secops_portal?schema=public` | Prisma PostgreSQL connection string |
| `REDIS_URL` | `redis://localhost:6379` | Session family revocation cache & healthcheck |
| `MINIO_ENDPOINT` / `MINIO_PORT` | `localhost` / `9100` | S3-compatible object storage endpoint |
| `MINIO_BUCKET` | `secops-files` | Auto-provisioned versioned bucket |
| `JWT_ACCESS_SECRET` | *(dev secret)* | 15-minute access token signing key |
| `JWT_REFRESH_SECRET` | *(dev secret)* | 7-day HttpOnly refresh cookie signing key |
| `GOOGLE_CALENDAR_ACCESS_TOKEN` | *(unset -> clean mock)* | Optional live Google Calendar OAuth token; falls back to `MOCK_SYNCED` when absent |
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000/api` | Upstream NestJS API URL for Next.js proxy & SSR |

### Quick Start

```bash
# 1. Start PostgreSQL, Redis, and MinIO containers
docker compose up -d --wait

# 2. Install dependencies, run Prisma migrations, and seed RBAC/workflows/sample data
npm install
npm run db:generate
npm run db:migrate
npm run db:seed

# 3. Start API (port 4000) and Next.js Web (port 3000) in development mode
npm run dev:api
npm run dev:web
```

---

## 3. Seeded Accounts & Dynamic RBAC Matrix

All seeded accounts share the development password **`Password123!`**:

| Role | Seeded Email | Privileged (2FA Recommended) | Primary Scope |
| --- | --- | --- | --- |
| `ADMIN` | `admin@secops.local` | **Yes** | Full platform governance, final executive sign-offs (`OFFER`, `VULN_EXCEPTION`), IAM & RBAC administration, global audit trail. |
| `SECURITY_LEAD` | `seclead@secops.local` | **Yes** | Pentest project creation & member ACLs, risk exception triage, official `DOCUMENT` publication sign-off, global audit trail (`audit:read`). |
| `HR` | `hr@secops.local` | No | Job requisitions, ATS Kanban pipeline, interviews, scorecards, offers, step-1 `OFFER` approval, candidate onboarding (`ats:onboard`), HR DMS docs. |
| `PENTESTER` | `pentester@secops.local` | No | Assigned pentest projects, CVSS v3.1 vulnerability logging, PoC uploads, risk exception requests, executive report export to DMS (`vuln:export`). |
| `DEVELOPER` | `developer@secops.local` | No | Read/remediate vulnerabilities in ACL-assigned projects (`OPEN -> IN_PROGRESS -> READY_FOR_RETEST`), read shared DMS engineering docs. |

### Permission Matrix (`role_permissions`)

| Module | Permission Codes | `ADMIN` | `SECURITY_LEAD` | `HR` | `PENTESTER` | `DEVELOPER` |
| --- | --- | :---: | :---: | :---: | :---: | :---: |
| **IAM & RBAC** | `iam:read`, `roles:read` | All (`iam/roles/acl:*`) | `iam:read`, `roles:read`, `acl:read`, `acl:manage` | `iam:read`, `roles:read` | — | — |
| **Approvals** | `approvals:read`, `create`, `decide`, `manage` | All | `read`, `create`, `decide` | `read`, `create`, `decide` | `read`, `create` | `read`, `create` |
| **Storage** | `storage:read`, `upload`, `delete` | All | `read`, `upload`, `delete` | `read`, `upload` | `read`, `upload` | `read`, `upload` |
| **Audit Trail** | `audit:read` | Yes | Yes | — | — | — |
| **Mini-ATS** | `ats:read`, `write`, `manage`, `onboard` | All | — | `read`, `write`, `manage`, `onboard` | — | — |
| **Vuln Tracker** | `vuln:read`, `write`, `manage`, `export` | All | `read`, `write`, `manage`, `export` | — | `read`, `write`, `export` | `read`, `write` |
| **DMS** | `dms:read`, `write`, `publish`, `manage` | All | `read`, `write`, `publish`, `manage` | `read`, `write`, `publish` | `read`, `write`, `publish` | `read` |

---

## 4. Shared Core Security & Governance Contracts

1. **JWT + Refresh Token Rotation & Family Reuse Detection (`/api/auth`)**:
   - Short-lived `Bearer` Access Tokens (`15m`) paired with `HttpOnly` `secops_refresh_token` cookies (`7d`).
   - Refresh tokens are SHA-256 hashed in `sessions` under a `familyId`. Replaying a rotated token triggers **automatic token-family revocation** across PostgreSQL and Redis.
   - Users can inspect active device sessions (`User-Agent`, IP, last used) and revoke individual sessions immediately (`DELETE /api/auth/sessions/:id`).
   - Full **TOTP 2FA** (`POST /api/auth/2fa/setup`, `/enable`, `/verify`, `/disable`) with QR generation and 8 single-use backup codes.
2. **Two-Layer Authorization (RBAC + Per-Resource ACL IDOR Protection)**:
   - Layer 1 (`@RequirePermissions('module:action')`): Validates role-mapped permission scopes.
   - Layer 2 (`@CheckResourceAcl({ resourceType, param, minLevel })` & `RbacService.checkResourceAccess`): Enforces row/object-level access (`READ`, `WRITE`, `ADMIN`) in `resource_acls` for `PROJECT`, `DOCUMENT`, and `FOLDER` entities — preventing Horizontal & Vertical IDOR even among users who hold module-level permissions.
3. **Polymorphic Multi-Step Approval Engine (`/api/approvals`)**:
   - Seeded workflows:
     - `DEFAULT_OFFER_WORKFLOW` (`OFFER`): Step 1 `HR` -> Step 2 `ADMIN`
     - `DEFAULT_DOCUMENT_WORKFLOW` (`DOCUMENT`): Step 1 `SECURITY_LEAD`
     - `DEFAULT_VULN_EXCEPTION_WORKFLOW` (`VULN_EXCEPTION`): Step 1 `SECURITY_LEAD` -> Step 2 `ADMIN`
   - Emits domain events (`approval.offer.approved`, `approval.document.approved`, `approval.vuln_exception.approved`, plus `.rejected` counterparts) via `@nestjs/event-emitter` upon terminal step completion.
4. **Unified Versioned Object Storage (`/api/storage`)**:
   - Tracks `files` and immutable `file_versions` (`v1.0`, `v2.0`, SHA-256 checksum, S3 key, uploader) backed by MinIO presigned PUT/GET URLs and server-side buffer streaming.
5. **Global Immutable Audit Trail & Soft Delete (`/api/audit-logs`)**:
   - Every domain model carries `created_at`, `updated_at`, and `deleted_at`.
   - `AuditLogInterceptor` automatically captures `oldValue` (pre-mutation DB snapshot) and `newValue` across `POST / PUT / PATCH / DELETE` calls while scrubbing sensitive keys (`password`, `accessToken`, `refreshToken`, `totpSecret`, `backupCodes` -> `"[REDACTED]"`).

---

## 5. Domain Modules & Cross-Module Triggers

### A. Document Management System (`/api/dms` & `/dms`)
- **Capabilities**: Materialized-path hierarchical folders (`DmsFolder`), multi-version controlled documents (`v1.0`, `v2.0`...), inline Markdown & presigned download preview, and granular per-document ACL sharing (`READ` / `WRITE` / `ADMIN`).
- **Cross-Module Trigger — Official Document Publication**:
  - `POST /api/dms/documents/:id/publish` submits an `ApprovalEntityType.DOCUMENT` request and transitions the document to `PENDING_APPROVAL`.
  - Approving via `POST /api/approvals/requests/:reqId/approve` emits `approval.document.approved`, automatically marking the document and version `PUBLISHED` (`isOfficial: true`).

### B. Vulnerability Tracker (`/api/vulns` & `/vulns`)
- **Capabilities**: Strict `PROJECT` ACL-isolated pentest engagements, interactive **CVSS v3.1 Base Score Calculator** (`AV/AC/PR/UI/S/C/I/A`), automated severity-based SLA deadlines (`CRITICAL: 3d`, `HIGH: 7d`, `MEDIUM: 30d`, `LOW: 90d`), PoC evidence uploads, and full remediation lifecycle (`DRAFT -> OPEN -> IN_PROGRESS -> READY_FOR_RETEST -> CLOSED | RISK_ACCEPTED`).
- **Cross-Module Trigger 1 — Governance-Gated Risk Acceptance**:
  - Attempting `PATCH /api/vulns/:vulnId` with `{ status: 'RISK_ACCEPTED' }` directly is rejected unless an approved `VULN_EXCEPTION` exists.
  - `POST /api/vulns/:vulnId/request-exception` initiates the 2-step `VULN_EXCEPTION` workflow (`SECURITY_LEAD` -> `ADMIN`); final approval automatically transitions the vulnerability to `RISK_ACCEPTED`.
- **Cross-Module Trigger 2 — Executive Report Export to DMS**:
  - `POST /api/vulns/projects/:id/export-report` compiles a Markdown executive & technical assessment report, uploads a versioned file (`v1.0`, `v2.0` on re-export) to MinIO, publishes a `REPORT` `DmsDocument` inside `/security-assessments`, and syncs `DOCUMENT` ACLs to project members.

### C. Mini-ATS & Employee Onboarding (`/api/ats` & `/ats`)
- **Capabilities**: Job requisitions, drag-and-drop Kanban candidate pipeline (`APPLIED -> SCREENING -> INTERVIEW -> OFFER -> HIRED`), **Google Calendar Interview Sync** (live OAuth REST call when configured, deterministic `MOCK_SYNCED` fallback otherwise), and 1–5 structured interviewer scorecards.
- **Cross-Module Trigger 1 — Multi-Step Offer Approval**:
  - `POST /api/ats/candidates/:id/offers` creates a `PENDING_APPROVAL` offer and triggers the 2-step `OFFER` workflow (`HR` -> `ADMIN`).
- **Cross-Module Trigger 2 — Automated Candidate Onboarding (`ATS -> IAM + RBAC + DMS`)**:
  - Once an offer is `APPROVED`, `POST /api/ats/candidates/:id/onboard` executes an atomic transaction that:
    1. Creates an active internal `User` account (`users`) with hashed credentials,
    2. Assigns the target RBAC `Role` (`user_roles`, e.g., `DEVELOPER`),
    3. Marks the candidate `HIRED` and offer `ACCEPTED`,
    4. Archives the candidate's **CV** (`category: CV`) and **Signed Offer / NDA** (`category: NDA`) as `PUBLISHED` `v1.0` documents in `/hr-onboarding` within DMS, granting `READ` ACLs to the newly onboarded employee.

### D. Executive Command Center & Audit JSON Diff Viewer (`/dashboard` & `/audit-logs`)
- **Executive Telemetry (`GET /api/dashboard/summary`)**: Role-aware KPIs, SVG SLA Compliance Donut & Severity Distribution Bar Charts, overdue/upcoming SLA watchlist, horizontal ATS Hiring Funnel, Pending Approvals Quick-Action Queue (approve/reject directly from `/dashboard`), and Live Audit Stream.
- **Audit Mutation Inspector**: Interactive drawer comparing `oldValue` vs `newValue` with field-level diff badges (`+added`, `~modified`, `-removed`, `REDACTED`) and side-by-side JSON inspection.

---

## 6. OpenAPI Documentation & Verification Suites

### Live Swagger UI & OpenAPI JSON
- **Swagger UI**: `http://localhost:4000/api/docs`
- **Raw OpenAPI 3.0 JSON**: `http://localhost:4000/api/docs-json`
- **Export Static Contract**:
  ```bash
  npm run openapi:export
  ```

### Build & Automated Tests

```bash
# Type-check both API and Web workspaces
npx tsc --noEmit -p apps/api/tsconfig.json
npx tsc --noEmit -p apps/web/tsconfig.json

# Build production bundles across monorepo
npm run build

# Run backend unit test suites (Core, DMS, Vuln, ATS)
npm test

# Run full E2E verification against live PostgreSQL + Redis + MinIO
# - test/phase1-core.e2e-spec.ts (Health, OpenAPI, Auth Rotation/Reuse, 2FA, Core RBAC/ACL, Approvals, MinIO Versioning, Audit Redaction)
# - test/phase2-swarm.e2e-spec.ts (Project/Vuln IDOR, DMS Per-File ACL READ vs WRITE, RBAC Guards, Vuln Exception & DMS Report Export, ATS Offer -> Onboarding -> IAM Login + DMS Archive)
npm run test:e2e
```
