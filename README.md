# Secret Santa, Sorted

> **One circle. Fair gifts. Private reveals.**  
> Built for **WeMakeDevs Winter Hacks (Bharat Builds Tour)** — a serverless Secret Santa web application on AWS designed for friend groups across different cities, featuring exclusion-aware circle matching, minimal-disruption late dropout recovery, and strict privacy where **not even the organizer can see everyone's assignments**.

---

## Table of Contents

- [1. Problem & Solution](#1-problem--solution)
- [2. Architecture Overview](#2-architecture-overview)
- [3. End-to-End Implementation & Approach](#3-end-to-end-implementation--approach)
  - [Stage 1: Frontend UI & UX (`Client/src/`)](#stage-1-frontend-ui--ux-client-src)
  - [Stage 2: Secret Santa Draw Algorithm](#stage-2-secret-santa-draw-algorithm)
  - [Stage 3: Late Dropout Recovery Algorithm](#stage-3-late-dropout-recovery-algorithm)
  - [Stage 4: DynamoDB Single-Table Design & Data Access](#stage-4-dynamodb-single-table-design--data-access)
  - [Stage 5: Amazon Cognito Authentication](#stage-5-amazon-cognito-authentication)
  - [Stage 6: AWS Lambda API & Privacy Enforcement](#stage-6-aws-lambda-api--privacy-enforcement)
  - [Stage 7: Frontend-to-API Adapter & UI Polish](#stage-7-frontend-to-api-adapter--ui-polish)
  - [Stage 8: AWS Amplify Hosting Deployment](#stage-8-aws-amplify-hosting-deployment)
- [4. DynamoDB Single-Table Schema](#4-dynamodb-single-table-schema)
- [5. REST API Reference](#5-rest-api-reference)
- [6. Privacy & Security Model](#6-privacy--security-model)
- [7. Repository Structure](#7-repository-structure)
- [8. Local Development & Testing](#8-local-development--testing)
- [9. Deployment Guide (AWS SAM + Amplify)](#9-deployment-guide-aws-sam--amplify)
- [10. Trade-offs & Future Improvements](#10-trade-offs--future-improvements)

---

## 1. Problem & Solution

Running a Secret Santa exchange with friends in different cities breaks down on two hard problems:
1. **Exclusions & Impossible Constraints:** Couples, roommates, or siblings shouldn't draw each other—and naive random shuffles either violate exclusions, create tiny 2-person loops, or hang on impossible rule sets.
2. **Late Dropouts Without Leaking the Circle:** If one person drops out after the draw, re-drawing everyone ruins existing gift plans, while manual fixes force the organizer to read the whole mapping.

**Secret Santa, Sorted** solves both with:
- A graph-based single-cycle draw solver with upfront mathematical feasibility checking.
- A versioned 3-tier dropout resolver (**Patch → Swap → Redraw**) that touches as few people as possible.
- Strict backend-enforced privacy using verified **Amazon Cognito JWT `sub` claims** so every participant (including the organizer) can only ever read their own assignment and their assigned recipient's wishlist.

---

## 2. Architecture Overview

```mermaid
flowchart LR
    User["Browser / Mobile User"] -->|HTTPS| Amplify["AWS Amplify Hosting (React 19 + Vite)"]
    User <-->|Sign Up / Verify / Sign In| Cognito["Amazon Cognito User Pool"]
    Amplify -->|"API Requests (Bearer ID Token)"| APIGW["API Gateway HTTP API + Cognito JWT Authorizer"]
    APIGW -->|"Verified JWT sub"| Lambda["AWS Lambda Functions (Node.js 22)"]
    Lambda -->|"Single-Table Queries & Transactions"| DDB[("Amazon DynamoDB (SecretSantaTable + GSI1)")]
```

| Layer | Technology | Purpose |
|---|---|---|
| **Frontend** | React 19, Vite, React Router 7, `@aws-amplify/ui-react` | Mobile-first festive UI, invite-link join flow, wishlist editor, 3D tap-to-reveal card |
| **Auth** | Amazon Cognito User Pool + App Client | Email signup, 6-digit email verification code, password reset, JWT issuance |
| **API** | Amazon API Gateway (HTTP API) | Routing, CORS, and edge JWT signature/issuer/audience verification |
| **Compute** | AWS Lambda (`nodejs22.x`) via AWS SAM | Stateless REST handlers with least-privilege IAM policies |
| **Database** | Amazon DynamoDB (On-Demand) | Single-table storage with `PK`, `SK`, `GSI1`, and atomic `TransactWriteCommand` |
| **Hosting** | AWS Amplify Hosting | Continuous frontend builds and SPA hosting |

---

## 3. End-to-End Implementation & Approach

### Stage 1: Frontend UI & UX (`Client/src/`)
- Built a mobile-first React 19 SPA with routes in [App.jsx](Client/src/App.jsx):
  - `/` ([HomePage.jsx](Client/src/pages/HomePage.jsx)) — overview, how-it-works guide, create/join CTAs, and demo mode entry.
  - `/create` ([CreateEventPage.jsx](Client/src/pages/CreateEventPage.jsx)) — create an exchange with name, organizer display name, budget (₹), and date.
  - `/join` and `/join/:eventId` ([JoinEventPage.jsx](Client/src/pages/JoinEventPage.jsx)) — supports pasting full invite links (`/join/<eventId>?code=<CODE>`) and auto-joining once signed in.
  - `/event/:eventId` ([EventPage.jsx](Client/src/pages/EventPage.jsx)) — copyable invite link, member list with deterministic avatars, organizer-only exclusion picker, draw trigger, and dropout confirmation modal.
  - `/event/:eventId/wishlist` ([WishlistPage.jsx](Client/src/pages/WishlistPage.jsx)) — add, edit, and delete personal gift ideas.
  - `/event/:eventId/reveal` ([RevealPage.jsx](Client/src/pages/RevealPage.jsx)) — interactive 3D tap-to-reveal flip card with confetti animation (respecting `prefers-reduced-motion`).
- Polished UX with toast notifications ([Toast.jsx](Client/src/components/Toast.jsx)), loading skeletons ([Skeleton.jsx](Client/src/components/Skeleton.jsx)), and empty states ([EmptyState.jsx](Client/src/components/EmptyState.jsx)).

### Stage 2: Secret Santa Draw Algorithm
Implemented in [backend/draw.js](backend/draw.js) (standalone ES module) and [server/src/algorithms/secret-santa.js](server/src/algorithms/secret-santa.js) (Lambda CommonJS module):
1. **Graph Construction (`buildAllowedGraph`):** Treats participants as nodes and allowed gifts (`giver -> receiver`) as directed edges, removing self-loops and excluded pairs.
2. **Upfront Feasibility Check (`checkDrawFeasibility`):** Before attempting a draw (and when saving exclusions), checks:
   - At least 3 active participants exist.
   - No participant has 0 allowed outgoing recipients or 0 allowed incoming givers.
   - Exact bipartite perfect matching exists (Kuhn's algorithm). If impossible, immediately returns HTTP `422` with a clear error message instead of hanging.
3. **Cycle Generation (`findSingleCycle`):** For groups under 30 participants, runs randomized backtracking with a step budget (`n * 40` steps, up to 200 attempts in `server/`, prioritizing constrained candidates first) to form **one single Hamiltonian circle** (`A -> B -> C -> ... -> A`).
4. **Fallback (`findBipartiteMatching`):** For large groups (`>= 30`) or exclusion graphs that only admit disjoint cycles, falls back to Kuhn's bipartite matching so valid derangements still succeed cleanly.

### Stage 3: Late Dropout Recovery Algorithm
Implemented in [backend/dropout.js](backend/dropout.js) and [server/src/algorithms/dropout.js](server/src/algorithms/dropout.js):
When participant `X` drops out (`G -> X -> R`), `resolveDropout` applies the smallest possible change:
1. **`PATCH` (1 giver updated):** If `G -> R` is allowed by exclusions and `G !== R`, assign `G -> R`. Nobody else is affected.
2. **`SWAP` (2 givers updated):** If `G -> R` is blocked, search for an existing pair `A -> B` (distinct from `G`, `X`, and `R`) where both `G -> B` and `A -> R` are allowed, then rewire `G -> B` and `A -> R`.
3. **`REDRAW_REQUIRED` (safe fallback):** If fewer than 3 active members remain or no valid patch/swap exists, reset event status to `OPEN` and signal that a fresh draw is required.

### Stage 4: DynamoDB Single-Table Design & Data Access
Implemented in [server/src/repositories/](server/src/repositories/):
- Uses a single DynamoDB table (`PK`, `SK`, and `GSI1`) so all event entities share one partition (`EVENT#<eventId>`).
- **Atomic writes & concurrency protection:**
  - `createEventWithOrganizer` uses `TransactWriteCommand` to atomically create the `EVENT` metadata and organizer `MEMBER` row.
  - `saveDrawAssignments` uses `TransactWriteCommand` with `ConditionExpression: "attribute_exists(PK) AND #status = :open"` to prevent concurrent double-draws and ensure all `DRAW` rows commit together or roll back together.
  - `applyDropoutUpdate` uses optimistic locking (`drawVersion = :expectedVersion`) inside a `TransactWriteCommand` to mark the member inactive, delete their `DRAW` row, update only affected `DRAW` rows, and bump `drawVersion`.

### Stage 5: Amazon Cognito Authentication
Defined in [server/template.yaml](server/template.yaml) and integrated in [auth.js](Client/src/auth.js) and [AuthScreen.jsx](Client/src/auth/AuthScreen.jsx):
- **User Pool & Public App Client:** Configured with `UsernameAttributes: [email]`, `AutoVerifiedAttributes: [email]`, and `GenerateSecret: false` (safe for browser SPAs—zero secrets in frontend code).
- **UI & Flows:** Uses `@aws-amplify/ui-react` `<Authenticator loginMechanisms={['email']} />` with custom Secret Santa branding, email verification (`confirmSignUp` 6-digit code), sign-in, forgot password, and sign-out.
- **Session Handling:** `fetchAuthSession()` supplies the Cognito JWT ID token (`Authorization: Bearer <token>`) and extracts the user's identity from `payload.sub`.

### Stage 6: AWS Lambda API & Privacy Enforcement
Defined in [server/template.yaml](server/template.yaml) with 12 Lambda handlers under [server/src/handlers/](server/src/handlers/):
- **Edge JWT Verification:** API Gateway HTTP API attaches `CognitoJwtAuthorizer` as the default authorizer on every route except `GET /health`.
- **Zod Input Validation:** Every POST/PUT handler parses JSON safely and validates request bodies via Zod schemas ([server/src/validators/](server/src/validators/)).
- **Consistent Error Mapping:** Centralized `AppError` subclasses (`400`, `401`, `403`, `404`, `409`, `422`, `500`) in [server/src/utils/error.js](server/src/utils/error.js) and [response.js](server/src/utils/response.js) prevent internal stack traces or AWS errors from leaking.
- **Least-Privilege IAM:** Read-only handlers receive `DynamoDBReadPolicy`, write handlers receive `DynamoDBCrudPolicy`, and `HealthFunction` receives no DynamoDB permissions.

### Stage 7: Frontend-to-API Adapter & UI Polish
Implemented in [api.js](Client/src/api.js), [api.real.js](Client/src/api.real.js), and [api.fake.js](Client/src/api.fake.js):
- **Adapter Pattern:** Pages import only from `src/api.js`. Setting `VITE_USE_FAKE=true` runs the app locally on `localStorage` mock data without AWS; otherwise, `api.real.js` calls the live API Gateway endpoints.
- **Contract Translation:** `api.real.js` normalizes differences cleanly without cluttering UI components:
  - Translates `eventDate` ↔ `date` and `OPEN`/`DRAWN` ↔ `open`/`drawn`.
  - Stores unordered `[a, b]` UI exclusion pairs as both directed rows (`a -> b` and `b -> a`) on the server.
  - Combines `GET /my-draw` + `GET /assigned-wishlist` into `getMyDraw`, gracefully handling `409` (not drawn yet) and `404` (dropped out).
  - Performs read-modify-write for wishlist item add/edit/delete against `PUT /events/{eventId}/wishlist`.

### Stage 8: AWS Amplify Hosting Deployment
- Frontend builds with Vite (`npm run build` → `dist/`) and reads runtime config exclusively from public `VITE_*` environment variables (`VITE_API_URL`, `VITE_USER_POOL_ID`, `VITE_USER_POOL_CLIENT_ID`).
- **SPA Routing Note:** Configure an Amplify rewrite rule redirecting non-file paths to `/index.html` with status `200` so React Router deep links (`/join/:eventId?code=...`, `/event/:eventId/reveal`) work on refresh.

---

## 4. DynamoDB Single-Table Schema

**Table Name:** `${AWS::StackName}-SecretSantaTable` (`PK` String, `SK` String, `GSI1`: `GSI1PK` / `GSI1SK`)

| Entity | `PK` | `SK` | `GSI1PK` / `GSI1SK` | Key Attributes |
|---|---|---|---|---|
| **EVENT** | `EVENT#<eventId>` | `METADATA` | `INVITE#<inviteCode>` / `EVENT#<eventId>` | `eventId`, `name`, `budget`, `eventDate`, `organizerId`, `status` (`OPEN` \| `DRAWN` \| `CLOSED`), `inviteCode`, `exclusions`, `drawVersion`, `createdAt` |
| **MEMBER** | `EVENT#<eventId>` | `MEMBER#<userId>` | `USER#<userId>` / `EVENT#<eventId>` | `eventId`, `userId`, `name`, `email`, `active`, `joinedAt`, `droppedAt` |
| **WISH** | `EVENT#<eventId>` | `WISH#<userId>` | — | `eventId`, `userId`, `items` (`[{id, title, notes, url}]`), `updatedAt` |
| **DRAW** | `EVENT#<eventId>` | `DRAW#<giverId>` | — | `eventId`, `giverId`, `receiverId`, `version`, `updatedAt` |

---

## 5. REST API Reference

Full contract: [docs/api-contract.md](docs/api-contract.md). All routes except `GET /health` require `Authorization: Bearer <Cognito_JWT_Token>`.

| Method & Path | Auth / Role | Purpose |
|---|---|---|
| `GET /health` | Public | Health check |
| `POST /events` | Authenticated | Create event and add caller as organizer (`OPEN`) |
| `GET /events/{eventId}` | Active member | Get event details (never includes draw assignments) |
| `POST /events/{eventId}/join` | Authenticated | Join an `OPEN` event using `inviteCode` + display `name` |
| `GET /events/{eventId}/members` | Active member | List event participants and active status |
| `PUT /events/{eventId}/exclusions` | Organizer (`OPEN` only) | Replace exclusions and return `drawPossible` feasibility |
| `POST /events/{eventId}/draw` | Organizer | Generate & save draw atomically (idempotent if already `DRAWN`, never returns pairs) |
| `GET /events/{eventId}/my-draw` | Active member (`DRAWN` only) | Reveal **only** the caller's assigned recipient and `version` |
| `GET /events/{eventId}/my-wishlist` | Active member | Read caller's own wishlist |
| `PUT /events/{eventId}/wishlist` | Active member | Save caller's own wishlist items |
| `GET /events/{eventId}/assigned-wishlist` | Active member (`DRAWN` only) | Read **only** the wishlist of the person the caller drew |
| `POST /events/{eventId}/dropout` | Organizer or self (`DRAWN` only) | Mark member inactive, patch/swap circle, and return `{ strategy, drawVersion, affectedCount, redrawRequired }` |

---

## 6. Privacy & Security Model

1. **Zero Trust for Client Identity:** [auth.js](server/src/utils/auth.js) always reads `event.requestContext.authorizer.jwt.claims.sub`. Any `userId`, `giverId`, or `targetUserId` spoofed in request bodies or query strings for unauthorized reads is ignored or rejected.
2. **No Full-Mapping Endpoint:** No API endpoint or DynamoDB query exposed to users ever returns `listAllDraws`.
3. **Organizer Has No Admin Peek:** Being `organizerId` grants permission to manage exclusions, trigger the draw, and process dropouts—never to view other people's `DRAW` rows or wishlists.
4. **Scoped Wishlist Access:** `GET /events/{eventId}/assigned-wishlist` resolves the caller's `DRAW#<sub_id>` row server-side before fetching the recipient's `WISH#<receiverId>` row.
5. **Automated Security Tests:** [server/tests/security/privacy.test.js](server/tests/security/privacy.test.js) explicitly verifies spoofed `userId` rejection, organizer draw blindness, query-parameter tampering immunity, and `401` enforcement.

---

## 7. Repository Structure

```text
Dummy-Project/
├── backend/                     # Standalone ESM draw & dropout algorithms + Node tests
│   ├── draw.js / draw.test.js
│   └── dropout.js / dropout.test.js
├── docs/
│   ├── PROJECT_CONTEXT.md       # Architecture, privacy rules, DynamoDB schema
│   └── api-contract.md          # REST API specification
├── scripts/                     # Playwright UI & auth verification scripts
│   ├── smoke.mjs / verify.mjs / verify-auth.mjs / dom.mjs
├── server/                      # AWS SAM backend (CommonJS, Node.js 22)
│   ├── template.yaml            # SAM template (DynamoDB, Cognito, HTTP API, 12 Lambdas)
│   ├── samconfig.toml           # SAM deployment defaults (ap-south-1)
│   ├── .env.example
│   ├── src/
│   │   ├── algorithms/          # secret-santa.js, dropout.js
│   │   ├── config/              # dynamodb.js, env.js
│   │   ├── handlers/            # health, event, member, draw, wishlist, dropout
│   │   ├── repositories/        # event, draw, wishlist DynamoDB access
│   │   ├── services/            # Business logic & authorization checks
│   │   ├── utils/               # auth.js, error.js, response.js, validate.js
│   │   └── validators/          # Zod input schemas
│   └── tests/
│       ├── unit/                # 7 unit test suites
│       └── security/            # privacy.test.js
├── Client/                    # React 19 + Vite frontend
│   ├── src/auth/AuthScreen.jsx  # Branded Amplify Authenticator UI
│   ├── src/components/          # Layout, Snowflakes, Toast, Skeleton, EmptyState
│   ├── src/data/fakeData.js     # Seed data for demo mode
│   ├── src/pages/               # Home, CreateEvent, JoinEvent, Event, Wishlist, Reveal
│   ├── src/api.js / api.real.js / api.fake.js
│   ├── src/auth.js              # Amplify Auth configuration & token helpers
│   ├── .env.example             # Frontend environment variable template
│   ├── package.json
│   └── vite.config.js
```

---

## 8. Local Development & Testing

### Prerequisites
- **Node.js 22+** and **npm**
- **AWS CLI** & **AWS SAM CLI** (for deploying backend infrastructure)

### Run Tests

```bash
# 1. Standalone algorithm tests (11 tests)
node --test backend/*.test.js

# 2. Backend unit & privacy security tests (47 tests across 8 suites)
cd server
npm install
npm test
```

### Run Frontend Locally

**Option A — Demo Mode (no AWS required):**
```bash
cd frontend
npm install
```
Create `Client/.env.local` with:
```env
VITE_USE_FAKE=true
```
Then start the dev server:
```bash
npm run dev
```

**Option B — Connected to Live AWS Backend:**
Create `Client/.env.local` from [Client/.env.example](Client/.env.example):
```env
VITE_API_URL=https://<api-id>.execute-api.<region>.amazonaws.com
VITE_USER_POOL_ID=<your-user-pool-id>
VITE_USER_POOL_CLIENT_ID=<your-app-client-id>
```
Run these commands from `Client/`: `npm run dev` (or `npm run build` to verify the production bundle).

---

## 9. Deployment Guide (AWS SAM + Amplify)

### 1. Deploy Backend with AWS SAM
```bash
cd server
npm ci --omit=dev
sam build
sam deploy --guided
```
*(Or deploy using [server/samconfig.toml](server/samconfig.toml) in `ap-south-1`, or override `--region` if your AWS account is scoped to another region.)*  
Note the CloudFormation outputs: `ApiBaseUrl`, `CognitoUserPoolId`, `CognitoClientId`, and `DynamoDBTableName`.

### 2. Deploy Frontend on AWS Amplify Hosting
1. Connect this GitHub repository and select the `main` branch in **AWS Amplify**.
2. App root / base directory: **`Client`** (the monorepo app root). Build settings are defined in the repo-root [`amplify.yml`](amplify.yml) — no manual build settings are required:
   - `preBuild`: `nvm use 22`, `npm ci`
   - `build`: `npm run build`
   - artifacts: `dist` (`**/*`), cache: `node_modules/**/*`
   - Node.js **22** is used (Vite 8 requires Node `^20.19` or `>=22.12`; Node 22 satisfies this).
3. Add environment variables in **Amplify Console → Environment variables** (names only — set the values from the `sam deploy` outputs):
   - `VITE_API_URL`
   - `VITE_USER_POOL_ID`
   - `VITE_USER_POOL_CLIENT_ID`
   - Do **not** set `VITE_USE_FAKE` — leave it unset so the app talks to the real API.
4. Add an **Amplify Rewrite/Redirect** rule so React Router paths resolve cleanly on refresh:
   - Source: `</^[^.]+$|\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|woff2|ttf|map|json)$)([^.]+$)/>`
   - Target: `/index.html`
   - Type: `200 (Rewrite)`

---

## 10. Trade-offs & Future Improvements

- **Email Verification vs. Custom Passwordless OTP:** Cognito uses email sign-in with email verification codes and `@aws-amplify/ui-react`, avoiding SES Sandbox delivery blocks while keeping identity anchored to Cognito `sub`. Custom `EMAIL_OTP` / SES notifications ("your draw is ready") can be layered on once SES production access is enabled.
- **Re-draw After `REDRAW_REQUIRED`:** In [draw.repository.js](server/src/repositories/draw.repository.js), `applyDropoutUpdate` deletes the dropped user's `DRAW` row and resets `status = OPEN`, while `saveDrawAssignments` guards new `DRAW` rows with `attribute_not_exists`. Clearing remaining `DRAW` rows on `REDRAW_REQUIRED` is a straightforward next improvement.
- **GSI1 Expansion & Stretch Goals:** `GSI1` keys (`INVITE#<code>` and `USER#<sub >`) are already written on `EVENT` and `MEMBER` records, ready to power a "My Events" dashboard and code-only event joins. Stretch goals from the plan include KMS envelope encryption for `receiverId` and anonymous giver–recipient chat.
