<div align="center">

# 🎅 Secret Santa, Sorted

### *One circle. Fair gifts. Private reveals.*

A privacy-first, serverless Secret Santa gift exchange platform built on **AWS** for **WeMakeDevs Winter Hacks (Bharat Builds Tour)**.

[![AWS Serverless](https://img.shields.io/badge/AWS-Lambda%20%7C%20API%20Gateway%20%7C%20DynamoDB%20%7C%20Cognito-FF9900?style=for-the-badge&logo=amazonaws&logoColor=white)](https://aws.amazon.com/)
[![Node.js](https://img.shields.io/badge/Node.js-22.x-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![Tests](https://img.shields.io/badge/Jest-47%20Tests%20Passing-C21325?style=for-the-badge&logo=jest&logoColor=white)](#local-development--testing)

[Objective](#-project-objective) • [Features](#-key-features) • [Tech Stack](#-tech-stack) • [Architecture](#-architecture-overview) • [Privacy](#-privacy--security-model) • [API](#-rest-api-reference) • [Deploy](#-aws-deployment) • [Contributors](#-contributors)

</div>

---

## 🎯 Project Objective

Organizing a Secret Santa gift exchange across friends in different cities usually breaks down on two hard problems:

1. **Exclusion Constraints** — Couples, roommates, or siblings shouldn't draw each other, and naive random shuffles either violate exclusions, create tiny 2-person loops, or hang on impossible rule sets.
2. **Late Dropouts Without Leaking Assignments** — When someone drops out after the draw, re-drawing everyone ruins existing gift plans, while manual fixes force the organizer to see everyone else's secret assignment.

> [!IMPORTANT]
> **Core Goal:** Build a complete, production-deployed AWS application where exclusions are respected, late dropouts are repaired with minimal disruption (**Patch → Swap → Re-draw**), and **not even the organizer can view other participants' assignments or wishlists**.

---

## ✨ Key Features

| Feature | What It Does |
|---|---|
| 🔐 **Cognito Auth** | Email signup, 6-digit verification code, and JWT-based authentication via **Amazon Cognito** |
| 🎄 **Events & Invite Links** | Organizers create exchanges with a budget (`₹`), event date, and shareable invite code |
| 🚫 **Exclusions & Feasibility** | Validates active members, blocks self/duplicate exclusions, and verifies mathematical feasibility upfront |
| 🎲 **Graph-Based Draw Solver** | Prefers a single Hamiltonian circle (`< 30` people) with Kuhn's bipartite matching fallback; returns `422` if impossible |
| 🎁 **3D Private Reveal** | Each participant reveals **only** their own recipient on an interactive tap-to-reveal card |
| 📝 **Private Wishlists** | Participants edit their own gift ideas; **only** their assigned Secret Santa can read them |
| 🔄 **Late Dropout Recovery** | Handles `G → X → R` dropouts atomically via **Patch** (`G → R`), **Swap** (`A → B`), or **Re-draw** fallback |

---

## 🛠️ Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| **Frontend** | React 19, Vite 8, React Router 7, `@aws-amplify/ui-react`, `aws-amplify` | Mobile-first festive UI, Cognito auth UI, invite-link join flow, wishlist editor, tap-to-reveal card |
| **Authentication** | Amazon Cognito (User Pool & App Client) | Email signup, verification code, JWT token issuance |
| **API Gateway** | Amazon API Gateway (HTTP API) | REST routing, CORS, and edge JWT verification (`CognitoJwtAuthorizer`) |
| **Compute** | AWS Lambda (`nodejs22.x`) | Stateless REST handlers with least-privilege IAM policies |
| **Database** | Amazon DynamoDB (On-Demand) | Single-table storage (`PK`, `SK`, `GSI1`) with conditional & transactional writes |
| **IaC** | AWS SAM (`server/template.yaml`) | Declarative provisioning of DynamoDB, Cognito, HTTP API, Authorizer, and 12 Lambdas |
| **Validation & Testing** | Zod v4, Jest 30 | Strict schema validation, unit tests, and privacy/security regression tests |
| **Frontend Hosting** | Amazon S3 + CloudFront / AWS Amplify Hosting | HTTPS static SPA hosting on AWS |

---

## 🏗️ Architecture Overview

```mermaid
flowchart LR
    User["👤 Browser / Mobile User"] -->|HTTPS| Hosting["☁️ AWS S3 + CloudFront / Amplify\n(React 19 + Vite)"]
    User <-->|"Sign Up / Verify / Sign In"| Cognito["🔐 Amazon Cognito\nUser Pool"]
    Hosting -->|"Bearer JWT"| APIGW["🌐 API Gateway HTTP API\n+ JWT Authorizer"]
    APIGW -->|"Verified JWT sub"| Lambda["⚡ AWS Lambda\n(Node.js 22)"]
    Lambda -->|"Queries & Transactions"| DDB[("🗄️ Amazon DynamoDB\nSecretSantaTable + GSI1")]
```

---

## 🔒 Privacy & Security Model

- **Zero Trust for Client Identity:** [auth.js](server/src/utils/auth.js) extracts identity strictly from `event.requestContext.authorizer.jwt.claims.sub`. Any `userId` passed in request bodies or query strings is ignored.
- **No Full-Mapping Endpoint:** No API response or user-facing query ever returns the complete draw assignment map.
- **Organizer Blindness:** Being `organizerId` grants permission to manage exclusions, run the draw, and handle dropouts—never to peek at anyone else's `DRAW` row or wishlist.
- **Scoped Wishlist Access:** `GET /events/{eventId}/assigned-wishlist` resolves the caller's `DRAW#<sub_id>` row server-side before fetching the recipient's `WISH#<receiverId>` row.
- **Atomic & Optimistic Concurrency:** Event creation, draw generation, and dropout updates use DynamoDB `TransactWriteCommand` with `ConditionExpression` guards (`status = OPEN`, `drawVersion = :expectedVersion`) to block duplicate joins, double draws, and race conditions.
- **Automated Security Tests:** [privacy.test.js](server/tests/security/privacy.test.js) explicitly tests spoofed `userId` rejection, organizer draw isolation, query-parameter tampering immunity, and `401` enforcement.

---

## 🗄️ DynamoDB Single-Table Schema

**Table:** `${AWS::StackName}-SecretSantaTable` (`PK` String, `SK` String, `GSI1`: `GSI1PK` / `GSI1SK`)

| Entity | `PK` | `SK` | `GSI1PK` / `GSI1SK` | Key Attributes |
|---|---|---|---|---|
| **EVENT** | `EVENT#<eventId>` | `METADATA` | `INVITE#<inviteCode>` / `EVENT#<eventId>` | `eventId`, `name`, `budget`, `eventDate`, `organizerId`, `status`, `inviteCode`, `exclusions`, `drawVersion`, `createdAt` |
| **MEMBER** | `EVENT#<eventId>` | `MEMBER#<userId>` | `USER#<userId>` / `EVENT#<eventId>` | `eventId`, `userId`, `name`, `email`, `active`, `joinedAt`, `droppedAt` |
| **WISH** | `EVENT#<eventId>` | `WISH#<userId>` | — | `eventId`, `userId`, `items` (`[{id, title, notes, url}]`), `updatedAt` |
| **DRAW** | `EVENT#<eventId>` | `DRAW#<giverId>` | — | `eventId`, `giverId`, `receiverId`, `version`, `updatedAt` |

---

## 📡 REST API Reference

> Full specification in [docs/api-contract.md](docs/api-contract.md). All routes except `GET /health` require `Authorization: Bearer <Cognito_JWT_Token>`.

| Method & Endpoint | Access | Purpose |
|---|---|---|
| `GET /health` | Public | Health check |
| `POST /events` | Authenticated | Create event and add caller as organizer (`OPEN`) |
| `GET /events/{eventId}` | Active member | Get event details *(never includes draw assignments)* |
| `POST /events/{eventId}/join` | Authenticated | Join an `OPEN` event using `inviteCode` + display `name` |
| `GET /events/{eventId}/members` | Active member | List event participants and active status |
| `PUT /events/{eventId}/exclusions` | Organizer (`OPEN`) | Update exclusions and return `drawPossible` feasibility |
| `POST /events/{eventId}/draw` | Organizer | Generate & save draw atomically *(idempotent if already `DRAWN`)* |
| `GET /events/{eventId}/my-draw` | Active member (`DRAWN`) | Reveal **only** the caller's assigned recipient and `version` |
| `GET /events/{eventId}/my-wishlist` | Active member | Read caller's own wishlist |
| `PUT /events/{eventId}/wishlist` | Active member | Save caller's own wishlist items |
| `GET /events/{eventId}/assigned-wishlist` | Active member (`DRAWN`) | Read **only** the wishlist of the person the caller drew |
| `POST /events/{eventId}/dropout` | Organizer or self (`DRAWN`) | Mark member inactive, patch/swap circle, and return `{ strategy, drawVersion, affectedCount, redrawRequired }` |

---

## 📁 Project Structure

<details>
<summary><strong>Click to expand folder layout</strong></summary>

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

</details>

---

## 🧪 Local Development & Testing

### Prerequisites
- **Node.js 22+** and **npm**
- **AWS CLI** & **AWS SAM CLI** (for backend deployment)

### 1. Run Backend Tests (`8` suites, `47` tests)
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

- **Demo Mode (no AWS needed):**
  ```env
  VITE_USE_FAKE=true
  ```
- **Connected to Live AWS Backend:**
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

## 🚀 AWS Deployment

### 1. Deploy Backend (AWS SAM)
```bash
cd server
sam build
sam deploy --guided
```
Save the CloudFormation outputs: `ApiBaseUrl`, `CognitoUserPoolId`, `CognitoClientId`, and `AwsRegion`.

### 2. Deploy Frontend (Amazon S3 + CloudFront or AWS Amplify Hosting)
- **Option A — S3 + CloudFront:**
  1. Build inside `client/`: `npm run build` (outputs `client/dist/`).
  2. Sync to S3: `aws s3 sync dist/ s3://<bucket-name> --delete`.
  3. Serve via CloudFront with Origin Access Control (OAC), default root object `index.html`, and custom error responses (`403` and `404` → `/index.html` with `200`) for SPA routing.
- **Option B — AWS Amplify Hosting:**
  1. Connect the GitHub repo (`main` branch), set monorepo app root to `client` and artifact `baseDirectory` to `dist`.
  2. Add `VITE_API_URL`, `VITE_USER_POOL_ID`, and `VITE_USER_POOL_CLIENT_ID` in Amplify Environment Variables.
  3. Add the SPA `200 (Rewrite)` rule to `/index.html`.

---

## 👥 Contributors

- **Member 1** — [@Dhairya-v72](https://github.com/Dhairya-v72)
- **Member 2** — [@ansh-khare89](https://github.com/ansh-khare89)
- **Member 3** — [@ankurgangwar4575-tech](https://github.com/ankurgangwar4575-tech)
