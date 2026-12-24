# BLUFFY — Architecture & Design

## Architecture
- Next.js App Router with TypeScript for the responsive web interface and same-origin route handlers.
- Prisma ORM with a MySQL-compatible relational schema matching the managed shared database. Migrations are committed and run as an explicit preparation step rather than on every app boot.
- Better Auth owns app-kept credentials and session cookies. The only users are Wrick and Dia; account setup writes those predefined users only, public sign-up is disabled, and role authorization is read from the database-backed session.
- Server-side services implement contract transitions in database transactions and append audit events in the same transaction. Authenticated participants can permanently delete a contract; its dependent signatures and event history are deleted with it. API routes validate inputs with Zod; the browser is a presentation layer only.
- Drafting calls a server-held AI service (the project platform's OpenAI-compatible endpoint by default, or optional OpenAI/Anthropic configuration) and validates all model output. A deterministic manual form and template are always available.
- Tests cover pure lifecycle/rules and API/service behavior. Any DB-backed tests use the platform's isolated test database, never the shared Preview database.

## Design direction

### Considered styles
- Quiet archival stationery — <0.08 probability.
- Monochrome editorial workspace — <0.07 probability.
- Restrained legal-paper ledger — <0.06 probability.

**Chosen: Quiet archival stationery**, aligned with the supplied monochrome palette, contract-document typography, compact navigation, and focus on two collaborators.

### Design movement
A contemporary private ledger informed by archival stationery and understated editorial publishing, not a law-office portal or a generic SaaS dashboard.

### Core principles
1. Put the agreement and its current state ahead of analytics.
2. Make authorship and independent consent visible at every lifecycle step.
3. Use quiet structure—typography, hairlines, whitespace—instead of decorative effects.
4. Keep every action legible, reversible only where the lifecycle permits, and keyboard accessible.

### Color philosophy
Warm near-white canvas (`#FAFAF8`) and paper-white surfaces carry the archive metaphor. Near-black text and hairline warm-gray borders carry the neutral record. Muted green and terracotta identify final outcomes, while ochre marks waiting states. Color is used sparingly as information, never as ornament.

### Layout paradigm
A compact masthead anchors a paper-like workspace. The shared dashboard summarizes total agreements and each participant's wins and losses. The contracts view uses a narrow index rail beside a larger document pane on desktop, collapsing into a single-column index/detail flow on mobile. Creation is a two-part writing desk: conversation at left, editable agreement preview at right.

### Signature elements
- Tiny monospaced contract IDs and timestamps as catalog metadata.
- A restrained serif agreement preview with two ruled signature lines.
- Participant names stay consistent across signatures, results, and the scoreboard.

### Interaction philosophy and animation
Fast, calm, and explicit. Use 150–220 ms ease-out transitions and subtle press/hover feedback. Respect `prefers-reduced-motion`; never use motion to imply an action has completed before the server confirms it. Signature/state changes follow committed API responses. Avoid autoplay and parallax.

### Typography system
System UI/Inter-style sans-serif for interface labels and controls, Georgia/serif for agreement text, and a system monospace stack for dates and IDs. Use a compact scale close to 12 / 14 / 16 / 20 / 28 / 40 px, with generous document line height.

### Brand essence and voice
**Positioning:** A private, shared record for two people who want clear agreements and clear follow-through. Personality: measured, candid, considered.

**Voice:** short, neutral, and human. Example lines: “An agreement takes two signatures.” “The record stays; the decision can change.”

### Wordmark and mark
Use the transparent, handwritten BLUFFY wordmark asset, recolored subtly for the paper background.

### Status colors
Live uses green, pending uses yellow, fulfilled uses pink, and not fulfilled uses red. Winner and loser names use green and red respectively.

## Project structure
- `app/`: pages, styles, API route handlers, route manifest, health endpoint.
- `components/`: app shell, auth screens, contract index/detail, creation workspace.
- `lib/`: Prisma client, Better Auth, validation schemas, security/rate-limit helpers, lifecycle services, AI drafting.
- `prisma/`: schema and SQL migration.
- `tests/`: lifecycle and validation tests.
- `requirements.md`: product rules; `architecture.md`: implementation/design record.
