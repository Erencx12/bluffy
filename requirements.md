# BLUFFY — Product Requirements

## Product purpose
A private shared space for Wrick and Dia to write, sign, track, and mutually resolve agreements, bets, and challenges. It is not a social or public platform.

## Account and access rules
- There are exactly two predefined identities, Wrick and Dia; no public registration and no additional participants.
- Each person establishes a private passcode during first-run setup; passcodes are securely hashed.
- Each session is bound to one signed-in account; the other account requires its own passcode. No frontend role value is trusted for authorization.
- Sessions are HTTP-only, protected against cross-site requests, and expire after seven days.

## Contract lifecycle
- New contracts are pending and are never signed automatically.
- Each user may sign once. A contract becomes live only after both independent signatures exist.
- Only pending contracts can be edited.
- Only live contracts accept an outcome proposal. The other participant must confirm or dispute; the proposer cannot confirm their own proposal.
- A dispute retains the proposal and dispute note/position. Resolution is explicit and requires one participant's proposed final outcome and the other participant's independent agreement.
- Contract changes are recorded in event history; invalid transitions are rejected server-side. Either participant can permanently delete a contract, which also removes its signatures and event history.

## Drafting and creation
- A natural-language drafting workspace uses a server-side AI provider when configured; AI drafts never directly create or mutate records.
- Draft data is validated and editable before saving. Contract body is concise (under 120 words) and does not invent stakes or deadlines.
- A four-field manual form (title, condition, stakes, deadline) and deterministic body generator work without AI credentials.
- Saving creates a pending contract and audit event; it does not sign.

## Screens and visual direction
- Primary destinations: Dashboard, Contracts, and Create Contract. The shared dashboard shows total agreements and confirmed wins/losses by name.
- Contracts support filters for all, live, and fulfilled; details show terms, participants, signatures, actions, and audit history.
- Completed contracts show the winner and loser with short system-written captions.
- Interface is responsive, accessible, monochrome-first, quiet, minimal, and document-like, using a restrained serif contract preview.

## Data and operations
- Prisma-managed relational data, durable shared database, Zod input validation, server-side authorization, transactions for state-changing operations, and isolated tests for database writes.
- Production runtime uses the managed MySQL-compatible database provisioned for this project. The schema and migration are committed. The app must not depend on local browser storage as the source of truth.
- No payments, public registration, third-party signatories, social features, or unnecessary infrastructure.

## Explicit implementation notes
- The current managed project provides MySQL-compatible persistence. The implementation therefore targets MySQL in Prisma; local SQLite is not used by the managed runtime. The README will document the supported local and production database setup.
- The project is prepared in Preview; publication is not authorized by the request and will not be triggered automatically.
