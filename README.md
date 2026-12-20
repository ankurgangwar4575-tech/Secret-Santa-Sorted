# Secret Santa, Sorted

> **One circle. Fair gifts. Private reveals.**  
> Built for **WeMakeDevs Winter Hacks (Bharat Builds Tour)** — a privacy-first, serverless Secret Santa gift exchange platform on AWS.

---

## Table of Contents

- [Project Objective](#project-objective)
- [Key Features](#key-features)
- [Tech Stack](#tech-stack)
- [Architecture Overview](#architecture-overview)
- [Privacy & Security Model](#privacy--security-model)
- [DynamoDB Single-Table Schema](#dynamodb-single-table-schema)
- [REST API Reference](#rest-api-reference)
- [Project Structure](#project-structure)
- [Local Development & Testing](#local-development--testing)
- [AWS Deployment](#aws-deployment)
- [Contributors](#contributors)

---

## Project Objective

Organizing a Secret Santa gift exchange across friends in different cities usually breaks down on two real-world problems:

1. **Exclusion Constraints:** Couples, roommates, or siblings shouldn't draw each other—and naive random shuffles either violate exclusions, form tiny 2-person loops, or hang on impossible constraint sets.
2. **Late Dropouts Without Leaking Assignments:** When a participant drops out after the draw, re-drawing everyone ruins existing gift plans, while manual fixes force the organizer to see everyone else's secret assignment.

**Objective:** Build a complete, secure, AWS-powered web application where:
- Participants can sign up, create events, join via invite links, manage private wishlists, and reveal their assigned recipient.
- The draw algorithm respects exclusions, detects impossible configurations upfront, and handles late dropouts with minimal disruption (**Patch → Swap → Re-draw**).
- **Privacy is enforced at the database and API layer**—not even the event organizer can view everyone else's assignments or arbitrary wishlists.

---

## Key Features

- **Passwordless-Friendly Email Auth:** Sign up, email verification code, and JWT-based authentication via **Amazon Cognito**.
- **Event Creation & Invite Links:** Organizers create an exchange with a budget (`₹`), event date, and unique invite code/link.
- **Exclusion Management & Feasibility Check:** Organizers define who cannot give to whom; the backend validates active members, blocks self/duplicate exclusions, and checks mathematical feasibility before the draw.
- **Exclusion-Aware Secret Santa Draw:** Graph-based solver (`server/src/algorithms/secret-santa.js`) that prefers a single Hamiltonian cycle for groups under 30 and falls back to exact bipartite matching (Kuhn's algorithm), returning HTTP `422` immediately if constraints are impossible.
- **Private Assignment Reveal:** Each participant views only their own assigned recipient via an interactive 3D tap-to-reveal card.
- **Private Wishlists:** Participants edit their own gift wishlist; only their currently assigned Secret Santa can read it.
- **Late Dropout Recovery:** When participant `X` drops out (`G → X → R`), `server/src/algorithms/dropout.js` applies the smallest safe update (**Patch** `G → R` → **Swap** one valid pair `A → B` → **Re-draw** fallback) inside an optimistic-locked DynamoDB transaction.

---

## Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| **Frontend** | React 19, Vite 8, React Router 7, `@aws-amplify/ui-react`, `aws-amplify` | Mobile-first festive UI, Cognito auth UI, invite-link join flow, wishlist editor, tap-to-reveal card |
| **Authentication** | Amazon Cognito (User Pool & App Client) | Email signup, 6-digit verification code, JWT issuance |
| **API Layer** | Amazon API Gateway (HTTP API) | Routing, CORS, and edge JWT verification (`CognitoJwtAuthorizer`) |
| **Compute** | AWS Lambda (`nodejs22.x`) | Stateless REST handlers with least-privilege IAM policies |
| **Database** | Amazon DynamoDB (On-Demand) | Single-table design (`PK`, `SK`, `GSI1`) with conditional & transactional writes |
| **Infrastructure as Code** | AWS SAM (`server/template.yaml`) | Defines DynamoDB, Cognito, HTTP API, Authorizer, and all 12 Lambdas |
| **Validation & Testing** | Zod v4, Jest 30 | Strict request validation, unit tests, and privacy/security regression tests |
| **Frontend Hosting** | Amazon S3 + CloudFront / AWS Amplify Hosting | HTTPS static SPA hosting on AWS |

---

## Architecture Overview

```mermaid
flowchart LR
    User["Browser / Mobile User"] -->|HTTPS| Hosting["AWS S3 + CloudFront / Amplify Hosting (React + Vite)"]
    User <-->|"Sign Up / Verify / Sign In"| Cognito["Amazon Cognito User Pool"]
    Hosting -->|"API Requests (Bearer JWT)"| APIGW["API Gateway HTTP API + Cognito JWT Authorizer"]
    APIGW -->|"Verified JWT sub"| Lambda["AWS Lambda Functions (Node.js 22)"]
    Lambda -->|"Single-Table Queries & Transactions"| DDB[("Amazon DynamoDB (SecretSantaTable + GSI1)")]
```

---

## Privacy & Security Model

1. **Zero Trust for Client Identity:** [auth.js](server/src/utils/auth.js) extracts identity strictly from `event.requestContext.authorizer.jwt.claims.sub`. Any `userId` sent in request bodies or query parameters is ignored.
2. **No Full-Mapping Endpoint:** No API response ever exposes the complete draw assignment map.
3. **Organizer Blindness:** Being `organizerId` allows managing exclusions, triggering the draw, and processing dropouts—never viewing other participants' `DRAW` records or wishlists.
4. **Scoped Wishlist Access:** `GET /events/{eventId}/assigned-wishlist` resolves the caller's `DRAW#<sub_id>` row server-side before reading the recipient's `WISH#<receiverId>` row.
5. **Atomic & Optimistic Concurrency:** Event creation, draw generation, and dropout updates use DynamoDB `TransactWriteCommand` with `ConditionExpression` guards (`status = OPEN`, `drawVersion = :expectedVersion`) to prevent duplicate joins, double draws, or race conditions.
6. **Automated Security Tests:** [privacy.test.js](server/tests/security/privacy.test.js) verifies spoofed `userId` rejection, organizer draw isolation, query-parameter tampering immunity, and `401` enforcement.

---

## DynamoDB Single-Table Schema

**Table:** `${AWS::StackName}-SecretSantaTable` (`PK` String, `SK` String, `GSI1`: `GSI1PK` / `GSI1SK`)

| Entity | `PK` | `SK` | `GSI1PK` / `GSI1SK` | Key Attributes |
|---|---|---|---|---|
| **EVENT** | `EVENT#<eventId>` | `METADATA` | `INVITE#<inviteCode>` / `EVENT#<eventId>` | `eventId`, `name`, `budget`, `eventDate`, `organizerId`, `status` (`OPEN` \| `DRAWN` \| `CLOSED`), `inviteCode`, `exclusions`, `drawVersion`, `createdAt` |
| **MEMBER** | `EVENT#<eventId>` | `MEMBER#<userId>` | `USER#<userId>` / `EVENT#<eventId>` | `eventId`, `userId`, `name`, `email`, `active`, `joinedAt`, `droppedAt` |
| **WISH** | `EVENT#<eventId>` | `WISH#<userId>` | — | `eventId`, `userId`, `items` (`[{id, title, notes, url}]`), `updatedAt` |
| **DRAW** | `EVENT#<eventId>` | `DRAW#<giverId>` | — | `eventId`, `giverId`, `receiverId`, `version`, `updatedAt` |

---

## REST API Reference

Full specification: [docs/api-contract.md](docs/api-contract.md). All routes except `GET /health` require `Authorization: Bearer <Cognito_JWT_Token>`.

| Method & Path | Auth / Role | Purpose |
|---|---|---|
| `GET /health` | Public | Health check |
| `POST /events` | Authenticated | Create event and add caller as organizer (`OPEN`) |
| `GET /events/{eventId}` | Active member | Get event details (never exposes draw assignments) |
| `POST /events/{eventId}/join` | Authenticated | Join an `OPEN` event using `inviteCode` + `name` |
| `GET /events/{eventId}/members` | Active member | List event participants and active status |
| `PUT /events/{eventId}/exclusions` | Organizer (`OPEN` only) | Update exclusions and return `drawPossible` feasibility |
| `POST /events/{eventId}/draw` | Organizer | Generate & save draw atomically (idempotent if already `DRAWN`) |
| `GET /events/{eventId}/my-draw` | Active member (`DRAWN` only) | Reveal **only** the caller's assigned recipient and `version` |
| `GET /events/{eventId}/my-wishlist` | Active member | Read caller's own wishlist |
| `PUT /events/{eventId}/wishlist` | Active member | Save caller's own wishlist items |
| `GET /events/{eventId}/assigned-wishlist` | Active member (`DRAWN` only) | Read **only** the wishlist of the person the caller drew |
| `POST /events/{eventId}/dropout` | Organizer or self (`DRAWN` only) | Mark member inactive, patch/swap circle, and return `{ strategy, drawVersion, affectedCount, redrawRequired }` |

---

## Project Structure

```text
Secret-Santa-Sorted/
├── docs/
│   ├── PROJECT_CONTEXT.md       # Architecture, privacy rules, DynamoDB schema
│   └── api-contract.md          # REST API contract for frontend/backend alignment
├── server/                      # AWS SAM backend (CommonJS, Node.js 22)
│   ├── template.yaml            # SAM template (DynamoDB, Cognito, HTTP API, 12 Lambdas)
│   ├── samconfig.toml           # SAM deployment configuration
│   ├── .env.example             # Backend environment variables template
│   ├── package.json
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
└── client/                      # React 19 + Vite frontend
    ├── src/                     # Pages, components, auth, API adapter (real + demo mode)
    ├── public/                  # Static assets
    ├── scripts/                 # Playwright verification scripts
    ├── .env.example             # Frontend environment variables template
    ├── package.json
    └── vite.config.js
```

---

## Local Development & Testing

### Prerequisites
- **Node.js 22+** and **npm**
- **AWS CLI** & **AWS SAM CLI** (for deploying backend infrastructure)

### 1. Run Backend Tests (8 suites, 47 tests)
```bash
cd server
npm install
npm test
```

### 2. Run Frontend Locally
```bash
cd client
npm install
```
Create `client/.env.local` using `client/.env.example`:
- **Demo mode (no AWS required):**
  ```env
  VITE_USE_FAKE=true
  ```
- **Connected to live AWS backend:**
  ```env
  VITE_API_URL=https://<api-id>.execute-api.<region>.amazonaws.com
  VITE_USER_POOL_ID=<your-user-pool-id>
  VITE_USER_POOL_CLIENT_ID=<your-app-client-id>
  ```
Start the dev server:
```bash
npm run dev
```

---

## AWS Deployment

### 1. Deploy Backend (AWS SAM)
```bash
cd server
sam build
sam deploy --guided
```
Copy the CloudFormation outputs (`ApiBaseUrl`, `CognitoUserPoolId`, `CognitoClientId`, `AwsRegion`).

### 2. Deploy Frontend (Amazon S3 + CloudFront or AWS Amplify Hosting)
- **Option A — S3 + CloudFront:**
  1. Build the production bundle inside `client/` (`npm run build` → `client/dist/`).
  2. Upload `dist/` to your S3 bucket (`aws s3 sync dist/ s3://<bucket-name> --delete`).
  3. Serve via CloudFront with Origin Access Control (OAC), default root object `index.html`, and custom error responses (`403` and `404` → `/index.html` with `200`) for SPA routing.
- **Option B — AWS Amplify Hosting:**
  1. Connect the GitHub repository (`main` branch), set monorepo app root to `client` and artifact `baseDirectory` to `dist`.
  2. Add `VITE_API_URL`, `VITE_USER_POOL_ID`, and `VITE_USER_POOL_CLIENT_ID` in Amplify Environment Variables.
  3. Add the SPA `200 (Rewrite)` rule to `/index.html`.

---

## Contributors

| Name | GitHub |
|---|---|---|
| **Member 1** | [@Dhairya-v72](https://github.com/github-username-1) |
| **Member 2** | [@ansh_khare89](https://github.com/github-username-2) |
| **Member 3** | [@ankurgangwar4575-tech](https://github.com/github-username-3) |
