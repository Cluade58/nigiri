# Project brief

**Nigiri**: a flashcards study app (decks, cards, FSRS reviews, Test mode on a deck, a streak and a calendar of days studied since D66; no assignment tracker), the user's first AI-assisted app, hosted on Cloudflare since 2026-11-09 (the permanent address is the user's open choice, D184). **Since 2026-11-26 (the v3 brief, approved by the user, D123):** a public, phone-first PWA for high-school students in several countries, local-first, replacing the "user and a few friends, no launch" scope. Publishing waits for the user's go-ahead. **Goal: it works, it's easy to use, and students keep using it.**

**The product is the card and how it gets made.** The whole product is input: making cards has to be so cheap that people keep doing it. Every card is written, or approved one by one, by the person learning it; today there are two ways in: writing your own, or pasting your own term-definition list and ticking each row to keep (D127, built in R-B). The card-creation flow is in [product-spec.md §1](product-spec.md), and the user has the final say on it. Build everything outward from it, and keep every other section shorter than the card section.

**Planned, not built:** AI drafts the student approves card by card, behind eligibility checks (Cloudflare Workers AI / Gemma candidate: model, licence, eligibility, privacy and cost, pending). **Deferred:** accounts and sync, Anki import, maths and Mandarin ([v2-input-flows.md](v2-input-flows.md)), a numerical readiness score, global leagues. **Undecided:** images and OCR. Cards are plain English text today; each domain stays its own input path and review screen, sharing only the scheduler and the deck.

**Build order:** [product-spec.md §7](product-spec.md). Features on the version 1.1 list (§8) wait until after the two-week test.

**Read:** [product-brief.md](product-brief.md) for what's decided and undecided, [product-spec.md](product-spec.md) for the rules, and [publishing.md](publishing.md) for hosting, installing and updates.

**Working rules for agents:**
- **Scope:** before adding any feature, name who will use it in the first month. If nobody will, don't add it.
- **Choices:** when a question goes to the user, present at most two options, with the trade-off in one line each, and let the user choose. Never label your own suggestion "(proposed)" or ask for approval of it.
- **Gaps:** if the user hasn't decided something, chief-officer decides it and records why. Every other agent writes "undecided" and stops instead of filling the gap with a default. The card flow (spec §1) stays the user's.
- **Order:** the card flow comes first. It was written on 2026-11-07 (spec §1).
- **FSRS:** use ts-fsrs 6.0.0 (pinned). Never design an alternative scheduler.
- **Out of scope:** desktop layouts beyond Today's bento grid, the onboarding's full-screen story at every size (D166, replacing D122's two-column layout) and a centred column for the other screens (the user's choice, 2026-11-08: "Bento Today + desktop", D49), legal or privacy compliance, accessibility audits, migration strategies. Privacy information and validated migrations become release checks once a public release or a schema change is planned (v3).
