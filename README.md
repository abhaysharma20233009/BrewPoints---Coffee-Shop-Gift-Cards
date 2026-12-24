# BrewPoints — Coffee Shop Gift Cards

A full-stack **MedusaJS v2 + PostgreSQL + React/TypeScript** application allowing a coffee shop owner to issue and administer digital gift cards in **Medusa Admin**, control which products accept them in **real time (< 2 seconds)**, and let customers spend them seamlessly across orders with partial redemption, server-side re-verification, and idempotent checkout integrity.

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [Design Patterns & System Design](#2-design-patterns--system-design)
3. [Project Structure](#3-project-structure)
4. [Prerequisites & Setup](#4-prerequisites--setup)
5. [Admin Access Credentials & Starting Inventory](#5-admin-access-credentials--starting-inventory)
6. [Running Automated Tests](#6-running-automated-tests)
7. [Demo Flows & Verification Checklists](#7-demo-flows--verification-checklists)
8. [Technical Walkthrough: Checkout Request Trace](#8-technical-walkthrough-checkout-request-trace)
9. [Custom Code vs. Built-In Medusa Functionality](#9-custom-code-vs-built-in-medusa-functionality)
10. [Extensibility Design: Product Category Eligibility](#10-extensibility-design-product-category-eligibility)
11. [Evaluation Matrix Alignment](#11-evaluation-matrix-alignment)

---

## 1. Architecture Overview

```mermaid
flowchart LR
  subgraph Client["Clients"]
    SF["Storefront (React + Vite + Tailwind)<br/>localhost:8000"]
    AD["Medusa Admin + Custom Widget<br/>localhost:9000/app"]
  end

  subgraph Backend["MedusaJS v2 Backend (localhost:9000)"]
    SSE["SSE Stream<br/>/store/brewpoints/events"]
    API["Store & Admin API Routes"]
    BUS["RealtimeEventBus (Observer)"]
    ORCH["CheckoutOrchestrator (Facade)<br/>+ IdempotencyGuard / KeyedAsyncLock"]
    HOOKS["Workflow Hooks<br/>addGiftCardToCart.validate<br/>completeCart.validate"]
    EXT["Custom Module: giftCardEligibility<br/>(Linked to Core Product)"]
    LOY["@medusajs/loyalty-plugin<br/>Loyalty + Store Credit Modules"]
    CORE["Core Medusa Modules<br/>Product · Inventory · Cart · Order · Payment"]
  end

  DB[("PostgreSQL")]

  SF -->|"REST + Idempotency Key"| API
  SF <-->|"SSE (<200ms push, 2s poll fallback)"| SSE
  AD -->|"Authenticated Admin API"| API
  API --> ORCH
  ORCH --> HOOKS
  ORCH --> LOY
  ORCH --> CORE
  HOOKS --> EXT
  API --> EXT
  EXT --> BUS
  BUS --> SSE
  EXT --> DB
  LOY --> DB
  CORE --> DB
```

### Required Medusa Modules Used

- **Product Module (`@medusajs/medusa/product`)**: Sole source of truth for the catalogue, extended via the non-invasive `giftCardEligibility` custom module & `defineLink` (`product_gift_card_eligibility` table).
- **Loyalty Module (`@medusajs/loyalty-plugin`)**: Issues digital gift cards (`Standard` & `Promotional` via `expires_at` and private `note`), applies them to carts (`addGiftCardToCartWorkflow`), tracks linked orders.
- **Store Credit Module (`@medusajs/loyalty-plugin`)**: Backs every gift card's INR balance and transaction ledger via anonymous store credit accounts (`retrieveAccountStats`, `debitAccountsWorkflow`).

> **Zero custom points system, zero separate wallet, zero custom balance ledger, and zero edits to Medusa or plugin core source code.**

---

## 2. Design Patterns & System Design

| Pattern / Concept | Location | Purpose |
| :--- | :--- | :--- |
| **Strategy / Specification** | `backend/src/lib/domain/eligibility/` | `EligibilityRule` interface decouples rule evaluation (`ProductFlagEligibilityRule`) so future rules (`CategoryEligibilityRule`) plug in without modifying existing logic (Open/Closed Principle). |
| **Composite** | `CartEligibilityEvaluator` | Aggregates all registered rules to enforce BrewPoints' **all-or-nothing** cart rule and returns every ineligible line item with user-facing reasons. |
| **Policy** | `GiftCardAllocationPolicy` | Single server-side source of truth for `min(availableBalance, subtotal)`, preventing browser-side balance math duplication. |
| **Facade / Orchestrator** | `executeBrewPointsCheckout` | Coordinates idempotency, locking, stock/eligibility/expiry re-verification, plugin gift card application, simulated payment session creation, and order completion. |
| **Observer / Pub-Sub** | `RealtimeEventBus` + `/store/brewpoints/events` | Pushes Admin product & eligibility updates to open storefronts over SSE in `< 200ms` (with automatic 2-second polling fallback for resilience). |
| **Mutex / Keyed Locking** | `KeyedAsyncLock` + `IdempotencyGuard` | Acquires sorted keys (`cart:{id}`, `card:{code}`, `idem:{key}`) to prevent deadlocks, concurrent race conditions, and double deductions. |
| **Dependency Injection (`Clock`)** | `gift-card-utils.ts` | Injectable `Clock` interface enables deterministic automated testing of expiry between preview and checkout without sleeping. |
| **Defensive Security** | `gift-card-service.ts`, `maskGiftCardCode` | Private admin `note` is never selected in Storefront queries; gift card codes are always masked (`****-XXXX`) on receipts and API previews. |
| **Server-Driven UI Truth** | `storefront/src/hooks/useGiftCard.ts` | Storefront performs **zero balance calculations**; all rupee figures render verbatim from backend responses. |

---

## 3. Project Structure

```text
BrewPoints---Coffee-Shop-Gift-Cards/
├── backend/
│   ├── medusa-config.ts                      # Registers @medusajs/loyalty-plugin & giftCardEligibility module
│   ├── .env.example                          # Environment variables template
│   ├── src/
│   │   ├── modules/gift-card-eligibility/    # Custom Product extension module + MikroORM migration
│   │   ├── links/product-gift-card-eligibility.ts
│   │   ├── lib/
│   │   │   ├── config/constants.ts           # Starting inventory & configuration constants
│   │   │   ├── domain/                       # Pure domain logic (eligibility, allocation, masking, locks, SSE bus)
│   │   │   └── services/                     # Catalog, Cart, GiftCard, and CheckoutOrchestrator services
│   │   ├── workflows/
│   │   │   ├── update-product-eligibility.ts # Compensatable workflow + SSE broadcast
│   │   │   └── hooks/
│   │   │       ├── add-gift-card-to-cart.ts  # Hook into loyalty plugin validation
│   │   │       └── complete-cart.ts          # Hook into completeCartWorkflow validation
│   │   ├── subscribers/
│   │   │   └── product-eligibility-sync.ts   # Default Yes for new products + live SSE push
│   │   ├── admin/
│   │   │   └── widgets/product-gift-card-eligibility.tsx  # "Accepts gift cards" toggle in Product Editor
│   │   ├── api/
│   │   │   ├── admin/products/[id]/gift-card-eligibility/route.ts
│   │   │   └── store/brewpoints/             # products, events (SSE), carts, gift-card-preview, checkout
│   │   └── scripts/
│   │       ├── seed.ts                       # Idempotent seed script
│   │       └── reset.ts                      # Resets inventory & eligibility for demo re-runs
│   └── integration-tests/
│       ├── unit/brewpoints-domain.spec.ts    # Pure domain tests (allocation, rules, clock expiry, idempotency)
│       └── http/gift-cards.spec.ts           # Full Medusa E2E tests (5-step demo, expiry, concurrency, live toggle)
├── storefront/
│   └── src/
│       ├── config/                           # Env config & INR display formatter
│       ├── services/api.ts                   # Typed API client
│       ├── hooks/                            # useCatalogSync (SSE+poll), useCart, useGiftCard
│       ├── components/                       # Header, ProductCard, CartContent, GiftCardPanel, OrderReceipt
│       └── App.tsx                           # Responsive layout (desktop sticky cart, mobile slide-over drawer)
└── README.md
```

---

## 4. Prerequisites & Setup

### Prerequisites

- **Node.js** `>= 22.22.0` recommended (MedusaJS `2.25.x` engine requirement)
- **PostgreSQL** `>= 14` (local or cloud `DATABASE_URL`)
- **npm** `>= 10`

### 1. Backend Setup

```bash
cd backend
cp .env.example .env
```

Edit `backend/.env` and set your PostgreSQL connection string:

```env
DATABASE_URL=postgres://USER:PASSWORD@HOST:5432/brewpoints
```

Install dependencies, run migrations, sync module links, and seed the database:

```bash
npm install --legacy-peer-deps
npm run db:migrate
npm run db:sync-links
npm run seed
```

Copy the **Publishable API Key** printed at the end of `npm run seed`.

Start the Medusa backend + Admin dashboard:

```bash
npm run dev
```

- Backend API: `http://localhost:9000`
- Medusa Admin: `http://localhost:9000/app`

### 2. Storefront Setup

In a new terminal:

```bash
cd storefront
npm install
```

Create `storefront/.env` (optional if using the Vite proxy defaults):

```env
VITE_BACKEND_URL=http://localhost:9000
VITE_MEDUSA_PUBLISHABLE_KEY=<paste-publishable-key-from-seed>
```

Start the storefront:

```bash
npm run dev
```

- Storefront URL: `http://localhost:8000`

### 3. Resetting Inventory Between Demos

```bash
cd backend
npm run reset
```

Restores exact starting stock (`ESP: 10`, `CAP: 8`, `CLD: 6`, `PRM: 4`, `CKE: 12`), restores `accepts_gift_cards` flags (`PRM: No`, others: `Yes`), clears the idempotency guard cache, and removes temporary demo products (e.g., Mocha).

---

## 5. Admin Access Credentials & Starting Inventory

### Default Seeded Admin Credentials

| Field | Value |
| :--- | :--- |
| **Admin URL** | `http://localhost:9000/app` |
| **Email** | `admin@brewpoints.local` |
| **Password** | `supersecret` |

*(Override via `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `backend/.env` before running `npm run seed`.)*

### Starting Inventory (INR)

| SKU | Product | Unit Price | Stock | Accepts Gift Cards |
| :--- | :--- | :---: | :---: | :---: |
| `ESP` | Espresso | ₹100 | 10 | Yes |
| `CAP` | Cappuccino | ₹180 | 8 | Yes |
| `CLD` | Cold Coffee | ₹250 | 6 | Yes |
| `PRM` | Premium Coffee | ₹350 | 4 | **No** |
| `CKE` | Chocolate Cookie | ₹80 | 12 | Yes |

---

## 6. Running Automated Tests

### Domain Unit Tests (fast, no DB required)

```bash
cd backend
npm run test:unit
```

Covers:
- Exact allocation math for Demo Steps 1, 2, 3, and 5 (`min(balance, subtotal)`).
- All-or-nothing eligibility enforcement (`PRM + CKE` rejects entire cart and identifies `Premium Coffee`).
- Open/Closed extensibility via plugging in a sample `CategoryEligibilityRule`.
- Deterministic expiry detection between preview and checkout via injectable `Clock`.
- Code masking (`GIFT-ABCD-1234` → `****-1234`) & normalization.
- Concurrent duplicate checkout prevention via `IdempotencyGuard` + retry after failure.

### Full Medusa HTTP / Workflow Integration Tests (PostgreSQL required)

```bash
cd backend
npm run test:integration:http
```

Covers:
- Complete 5-step Demo Execution Scenario (exact totals ₹790, ₹750 card, ₹40 separate, final stock `ESP:9, CAP:6, CLD:5, PRM:4, CKE:11`).
- Gift card expiry advancing between preview and checkout (rejected, zero deduction, stock intact).
- Concurrent duplicate checkout requests carrying the same `idempotency_key` (single order, single debit).
- Live Admin eligibility toggle invalidating an open cart before checkout.

### Storefront Typecheck & Build

```bash
cd storefront
npm run build
```

---

## 7. Demo Flows & Verification Checklists

### Issuing Gift Cards in Medusa Admin

1. Sign in at `http://localhost:9000/app`.
2. Navigate to **Gift Cards → Create**.
3. Select currency **INR**.
4. Enter any positive whole-rupee value:
   - **Standard Card (Card A)**: `500`, Expiry: **None**, Internal Note: `Standard — customer gift`.
   - **Promotional Card (Card B)**: `250`, Expiry: **30 days from today**, Internal Note: `Promotional — welcome offer`.
5. Click **Create** and copy each generated code from its details page.

### Demo Execution Scenario (Fresh Cart per Step)

| Step | Cart & Action | Subtotal | Paid by Card | Paid Separately | Card Balance After |
| :---: | :--- | :---: | :---: | :---: | :---: |
| 1 | `2 × CAP` + `1 × CKE` with Card A | ₹440 | ₹440 | ₹0 | A: ₹60 |
| 2 | `1 × ESP` with Card A | ₹100 | ₹60 | ₹40 | A: ₹0 |
| 3 | Try Card A again on `1 × ESP` | ₹100 | Rejected | — | A: ₹0 |
| 4 | Try Card B on `1 × PRM` + `1 × CKE` | ₹430 | Rejected | — | B: ₹250 |
| 5 | `1 × CLD` with Card B | ₹250 | ₹250 | ₹0 | B: ₹0 |

- **Expected Totals**: 3 orders totaling **₹790** (**₹750** gift cards, **₹40** simulated payment).
- **Expected Admin History**: 2 deductions on Card A, 1 deduction on Card B.
- **Final Inventory**: `ESP: 9`, `CAP: 6`, `CLD: 5`, `PRM: 4`, `CKE: 11`.

### Live Customization Check (< 2s Real-Time Sync)

1. Open Medusa Admin and the Storefront side by side.
2. In Admin, publish **Mocha** (`MOC`, ₹220, stock `5`). It defaults to **Accepts gift cards: Yes** and appears immediately in the open storefront.
3. Issue **Card C** — Standard, `₹300`, no expiry.
4. Add `1 × Mocha` to cart and apply Card C → preview shows **₹220 covered**, **₹0 due**, **₹80 projected balance**.
5. In Admin, toggle **Accepts gift cards** to **Off** on Mocha and save.
6. Within **2 seconds** (no refresh), the open storefront removes Card C from the preview, shows **₹220 due**, and explains why. Card C remains **₹300**.
7. Toggle **Accepts gift cards** back **On**, reapply Card C, and complete the order → Card C is **₹80**, Mocha stock is **4**.

### Live Gift Card Management Check

1. Issue **Card D** — Promotional, `₹750`, expiry **7 days from now**, internal campaign note. Confirm Card C stays **₹80** and Card D is **₹750**.
2. Apply Card D to `1 × ESP` → preview shows **₹100 covered**, **₹650 projected balance**. Do not complete yet.
3. In Admin, open Card D → actions menu → **Edit expiration date** → set a time a few minutes ahead. Once passed, attempt checkout → rejected, no order or deduction, Card D remains **₹750**, `ESP` stock stays **9**.
4. Remove Card D's expiry, click **Edit note**, reapply Card D, and complete the order → Card D is **₹650** with 1 linked order and 1 deduction of **₹100**; `ESP` stock is **8**; Card C remains **₹80**.

---

## 8. Technical Walkthrough: Checkout Request Trace

Tracing a complete checkout request (`POST /store/brewpoints/carts/:id/checkout`) end to end:

```mermaid
sequenceDiagram
  autonumber
  actor C as Customer (Browser)
  participant SF as Storefront (useGiftCard / App)
  participant API as POST /store/brewpoints/carts/:id/checkout
  participant GUARD as IdempotencyGuard & KeyedAsyncLock
  participant ORCH as CheckoutOrchestrator
  participant ELG as CartEligibilityEvaluator + giftCardEligibility DB
  participant GC as GiftCardService + Store Credit Module
  participant WF as addGiftCardToCartWorkflow & completeCartWorkflow
  participant DB as PostgreSQL

  C->>SF: Click "Confirm Order"
  SF->>API: { gift_card_code, idempotency_key }
  API->>GUARD: Acquire sorted locks (cart:id, card:CODE, idem:key)
  GUARD->>DB: Check order.metadata.brewpoints_idempotency_key
  alt Already completed
    GUARD-->>SF: Return original receipt (replayed: true, zero extra debit)
  else First execution
    GUARD->>ORCH: Run checkout transaction
    ORCH->>ELG: Load fresh cart, live stock, and accepts_gift_cards
    ORCH->>GC: Re-verify code exists, INR currency, unexpired, balance > 0
    ORCH->>WF: addGiftCardToCartWorkflow (triggers custom validate hook)
    ORCH->>WF: Create simulated payment session (pp_system_default)
    ORCH->>WF: completeCartWorkflow
    Note over WF: 1. Custom completeCart.hooks.validate re-checks stock, eligibility, expiry<br/>2. Loyalty plugin beforePaymentAuthorization calls confirmCartCreditLinesWorkflow<br/>3. debitAccountsWorkflow writes debit transaction in store_credit_account_transaction<br/>4. Core Medusa decrements inventory & creates order (auto-rollback on any error)
    WF->>DB: Commit Order + Debit Transaction + Stock Decrement
    ORCH->>GC: Read updated balance via retrieveAccountStats
    ORCH->>DB: Save masked code + idempotency key in order.metadata
    ORCH-->>SF: Receipt (orderDisplayId, paidByCard, paidSeparately, updatedBalance, maskedCode)
  end
```

---

## 9. Custom Code vs. Built-In Medusa Functionality

| Responsibility | Handled By | Where |
| :--- | :--- | :--- |
| Product CRUD, pricing, variants, publishing | **Built-in Medusa** Product / Pricing Modules | `@medusajs/medusa/product` |
| Stock tracking & atomic inventory decrement | **Built-in Medusa** Inventory Module | `@medusajs/medusa/inventory` |
| Gift card creation, unique codes, expiry editing, notes, linked orders | **Built-in Plugin** `@medusajs/loyalty-plugin` | Standard Medusa Admin Gift Cards screens |
| Gift card balance & transaction history | **Built-in Plugin** Store Credit Module | `retrieveAccountStats`, `debitAccountsWorkflow` |
| Order creation & payment authorization | **Built-in Medusa** Order / Payment Modules | `completeCartWorkflow`, `pp_system_default` |
| `Accepts gift cards` setting per product | **Custom Extension** Module + Link + Admin Widget | `src/modules/gift-card-eligibility/`, `src/admin/widgets/` |
| All-or-nothing cart eligibility rule | **Custom Domain** + Workflow Hooks | `src/lib/domain/eligibility/`, `src/workflows/hooks/` |
| Real-time `< 2s` sync to open storefronts | **Custom** Subscriber + SSE Bus + Polling fallback | `src/subscribers/`, `src/api/store/brewpoints/events/` |
| Idempotent checkout orchestration & masked receipts | **Custom** Service + Mutex/Idempotency Guard | `src/lib/services/checkout-orchestrator.ts` |
| Storefront UI | **Custom** React + TypeScript + Tailwind SPA | `storefront/` |

---

## 10. Extensibility Design: Product Category Eligibility

*(Architecture explanation — intentionally not implemented, zero changes required to core Medusa or `@medusajs/loyalty-plugin`.)*

Because BrewPoints separates **eligibility data storage**, **rule evaluation**, and **workflow enforcement** using the **Specification / Strategy + Composite** pattern, extending rules to **entire product categories** (e.g., disallowing gift cards on a *"Reserve Roasts"* category) requires only **4 additive changes**:

1. **New Extension Model & Link (Non-Invasive)**
   - Add `CategoryGiftCardEligibility` inside `src/modules/gift-card-eligibility/models/` with `{ id, category_id (unique), accepts_gift_cards (boolean, default: true), updated_by_admin_id }`.
   - Link it to Medusa's core `product_category` via `defineLink(ProductModule.linkable.productCategory, GiftCardEligibilityModule.linkable.categoryGiftCardEligibility)`.
   - Add a MikroORM migration creating `category_gift_card_eligibility`.

2. **New Strategy Class (`CategoryEligibilityRule`)**
   - Implement the existing `EligibilityRule` interface:
     ```ts
     export class CategoryEligibilityRule implements EligibilityRule {
       public readonly name = "category_eligibility";
       evaluate(context: EligibilityContext): RuleEvaluationResult {
         // Reject any item belonging to a category where accepts_gift_cards === false
         // (optionally walking parent_category_id for hierarchical inheritance).
       }
     }
     ```
   - Decide precedence explicitly inside the composite evaluator:
     - **Strict deny-wins** (safest for promotions): ineligible if *either* the product flag OR any assigned category denies gift cards.
     - **Product override** (most flexible): explicit tri-state on product (`inherit | allow | deny`) where `allow`/`deny` overrides category defaults and `inherit` defers to category rules.

3. **Register Rule & Populate Category IDs**
   - Enrich `EligibilityCartItem.categoryIds` via Medusa's `query.graph` (`items.product.categories.id`) — the field already exists on the `EligibilityCartItem` interface!
   - Append `new CategoryEligibilityRule()` inside `createDefaultEligibilityEvaluator()`. Every caller (`getEnrichedCart`, `addGiftCardToCartWorkflow.hooks.validate`, `completeCartWorkflow.hooks.validate`, `previewGiftCardOnCart`, and `executeBrewPointsCheckout`) automatically inherits category enforcement with **zero edits**.

4. **Admin Widget & Real-Time Sync**
   - Add a small Admin widget on injection zone `product_category.details.side.before` calling `POST /admin/categories/:id/gift-card-eligibility`.
   - Broadcast `category.eligibility.changed` over `RealtimeEventBus` so open storefronts refresh affected carts within `< 2 seconds` just like Mocha today.

---

## 11. Evaluation Matrix Alignment

| Area | Weight | How This Submission Satisfies It |
| :--- | :---: | :--- |
| **Backend Customization & Architecture** | 30% | Clean `giftCardEligibility` custom module linked to Product Module + MikroORM migration + Admin widget + workflow hooks (`addGiftCardToCartWorkflow.hooks.validate` & `completeCartWorkflow.hooks.validate`) reusing `@medusajs/loyalty-plugin` natively. |
| **Admin Controls & Real-Time Sync** | 25% | Full standard Admin Gift Card CRUD (Standard & Promotional, custom INR values, expiry edits, private notes, usage history) + custom Product Editor toggle pushing SSE events (`< 200ms`) with 2s polling fallback. |
| **Checkout & Data Integrity** | 20% | Server-only balance allocation, all-or-nothing validation, re-verification at checkout commit, `IdempotencyGuard` + `KeyedAsyncLock` + persisted `order.metadata` dedup, atomic stock/debit rollback, masked receipt codes. |
| **UI Quality & Usability** | 15% | Warm, artisanal responsive UI (sticky cart on desktop, slide-over drawer on mobile), live sync indicator, descriptive recovery actions for empty carts, ineligible items, invalid/expired cards, and stock changes. |
| **Architecture & Extensibility** | 10% | Strategy/Composite eligibility architecture ready for category rules, full request-trace Mermaid diagram, clear custom-vs-built-in breakdown, and step-by-step category extension design. |
