# Nigiri version 2: the full revision plan

_Version 4 | 26 November 2026 | The user's version 3 review and feature brief, plus the Cloudflare AI facts, the daily AI limit and the step-by-step build plan_

## 1. Review and feature brief

_Version 3 | 26 November 2026 | Consolidated public-release direction_

One handoff for Claude Code, merging the version 2 review brief with the public-release proposal, per-deck statistics, card-status explanations and the subsequent study-flow ideas.

> **Read this version first**
>
> Version 3 replaces conflicting instructions in version 2. Learning statistics are per deck only. AI produces approved drafts. Advanced maths, images, a numerical test-readiness score and global leagues are retained as later or undecided work.

> **What version 4 adds**
>
> Version 4 keeps every requirement in version 3 and adds what's needed to build it. Section 2 is updated with decisions already in the project. Section 2a lists them, and 2b says where the app is today. Section 14a holds Cloudflare Workers AI's real model, price and limits (read 26 November 2026). Section 14b sets the daily AI limit, and 15a describes the AI Worker. Sections 16-18 now cover hosting on Cloudflare. Section 21 is the full revision plan: phases, tasks, owners, the user's decisions and exit checks. Checks I04-I06 and sources S21-S29 are new. Where version 4 changes a version 3 line, the change is named in the text.

### One connected student journey

Create or generate drafts - approve - study - inspect that deck's statistics - improve difficult cards - prepare for a test. Topics, explanations, session goals and tasks support this journey.

### Authority and scope

The user has authorized this document merge. This PDF does not itself authorize app edits, project-instruction edits, paid services or deployment. Claude should reconcile the current repository and propose the next bounded slice; proceed when that implementation scope is authorized. Do not ask again for work already authorized in the active session.

[Historical desktop Progress and mobile first-use screenshots: see PDF.]

Historical reference screenshots: desktop Progress and phone first use, captured for the earlier review on 9 November. They are not evidence that the current version has these defects or that any new feature works.

## 2. Decisions, precedence and navigation

_Keep a single current direction. Deferred does not mean forgotten._

| Area | Version 3 decision |
|---|---|
| Audience and release | Public, phone-first study PWA for high-school students in several countries. Replace the old private-test assumption after implementation planning is approved. |
| Learning statistics | Deck - Stats, on a deck-specific route. No All decks option or combined learning totals. Personal XP and streaks remain a separate Progress concept. |
| AI creation | Cloudflare Workers AI, chosen by the user on 9 November 2026. Model: `@cf/google/gemma-4-26b-a4b-it` on the free Workers plan, still subject to the licence, eligibility and privacy checks in 14 and 14a. (Version 3 called the provider "proposed".) |
| AI daily limit | 30 pages and 5 Generate requests per device per day; at most 20 pages per request. Nigiri stops all AI drafts for the day at 9,000 of Cloudflare's 10,000 free neurons. Details and maths in 14b. |
| Hosting | Cloudflare: Nigiri is an assets-only Worker named `nigiri`, served at `/nigiri/`. The AI endpoint joins that same Worker. (Version 4; the user moved hosting from GitHub Pages on 9 November 2026.) |
| Card structure | Preserve Basic; plan independently scheduled Reverse and a defined Cloze subset. Typed text is an answer mode, not a card type. |
| Later / undecided | Accounts/sync, Anki import, advanced Mandarin/maths and numerical readiness are later. Images/OCR remain undecided. Global leagues require a separate decision. |
| Instructions | The old no-import/no-AI rule and few-friends scope need an explicit update after approval. Do not silently disregard conflicting project rules. |

### Where to find the requirements

Sections 2a-2b: what the project already decided, and where the app is today. Sections 3-7: screen repairs, review controls, authoring, card structure and typed answers. Sections 8-10: card labels, per-deck statistics and difficult-card improvements. Sections 11-13: Test mode, practice tests and organisation. Sections 14-15a: AI, including Cloudflare's facts, the daily limit and the AI Worker. Sections 16-18: data protection, engagement and release. Sections 19-20: later work. Section 21: the full revision plan. Sections 22-23: checks. Section 24: Claude handoff. Sections 25-26: sources. (Version 3 gave PDF page numbers; version 4 uses section numbers, because the pages moved.)

### Evidence labels

Historical observation: the earlier browser inspection. Reported: feedback supplied by Claude/the user. Proposed: desired behaviour, not a feature verified in the running app. Determine implemented, partial, missing, deferred or undecided from the current repository before scheduling work.

## 2a. What the project already decided

_Version 4. These are already in the repository; build on them instead of deciding them again._

| Area | Already in the project |
|---|---|
| Hosting | Cloudflare, not GitHub Pages. `wrangler.jsonc` is an assets-only Worker named `nigiri` (the user's choice, 9 November 2026). `npm run deploy` builds into `cf-site/nigiri/`. CLAUDE.md, PROJECT-BRIEF.md and parts of publishing.md still say GitHub Pages and need updating in phase 0. |
| AI provider | Cloudflare Workers AI, starting on the free plan (the user, 9 November 2026; v2-plan.md section 2). |
| Gemini | Ruled out because its terms ban apps likely used by under-18s (v2-plan.md). It stays out unless that changes. |
| Privacy page | `public/privacy.html`, served at `/nigiri/privacy.html` and linked from Settings. It already promises that only the chosen text is sent, Nigiri keeps neither the text nor the drafts, Workers AI keeps nothing and trains on nothing, and Nigiri "may count how many drafts a device asks for each day, without the text". The AI build must keep each promise true, or update the page and its date first. Turnstile (14b) isn't on it yet. |
| Reminders | Option B, decided 8 November 2026: a small free Cloudflare Worker sends Web Push, with a Durable Object timer per phone. Only the push address and the next due time leave the phone (publishing.md, Reminders). Section 17's reminder checks apply to this plan; it isn't a new choice. |
| Cloudflare account | The user makes it themselves, or an adult does if the terms require it (14a, check 1). Nobody else can. |
| New packages | pdf.js, to pull text out of PDFs on the phone, is a new app dependency. CLAUDE.md requires the user's OK and an exact pinned version. Turnstile needs no npm package (one script tag). |
| Rules to change first | CLAUDE.md and product-spec.md section 1 still say "no import, no AI", "a few friends" and "GitHub Pages". They change in phase 0, after the user approves this plan. |

## 2b. Where Nigiri is today

_Version 4. A quick read of the source on 26 November 2026, not a full audit. Phase 1 confirms it._

| Area | Status | Seen in |
|---|---|---|
| Decks, cards, FSRS review (ts-fsrs 6.0.0, FSRS-7), Test mode | Built | `lib/scheduler.ts`, `lib/queue.ts`, `screens/Review.tsx`, `screens/TestScreen.tsx` |
| Practice round (shuffled, read-only, writes nothing) | Built (simple). Section 12's resumable attempts with results are missing | `lib/practice.ts`, `screens/Practice.tsx` |
| Edit or delete a card from the deck page | Built | `screens/EditSheet.tsx`, `screens/DeckPage.tsx` |
| XP, sushi ranks, streak, study-day calendar, Progress | Built | `lib/xp.ts`, `lib/progress.ts`, `screens/Progress.tsx` |
| Backup export and restore (replace everything) | Built | `lib/backup.ts`, `screens/Settings.tsx` |
| Four themes, PWA, offline, safe updates | Built | `lib/theme.ts`, `vite.config.ts` |
| Privacy page | Built | `public/privacy.html` |
| Undo last rating | Missing | none found |
| Edit during review | Missing (edit exists only from the deck page) | none found in `Review.tsx` |
| Rename or delete a deck | Missing | none found |
| Card search, sort and filter, topics | Missing | none found |
| Reverse, Cloze, typed answers, explanation fields | Missing | none found |
| Per-deck Stats, stage labels, info button | Missing | none found |
| Paste a list, AI drafts, the AI Worker | Missing | `wrangler.jsonc` has no `main` script yet |
| Reminders | Planned, not built | publishing.md |
| Onboarding mascot | Mockups and plans only | `mockups/onboarding-mascot*.{md,html}` |

## 3. Screen repairs and first use

_Carry forward the version 2 review without treating old screenshots as current test results._

| Screen | Required direction |
|---|---|
| Today on phones | Put the next study action, due work and accessible decks first. Show upcoming tests/tasks where useful. Keep streaks compact; detailed calendars and charts belong away from the main study path. |
| Today on desktop | Use the bento layout to organise useful content. Recheck the reported empty right side; do not fill space with unrelated statistics. |
| Add card | Provide Bold and List controls, an obvious deck picker and Save near the fields or in a keyboard-aware action area. Preserve drafts. Keep rank-up messages out of the added-card list. |
| Review | Make all long content reachable. Use an obvious scroll cue where necessary. Reduce oversized deck-name banners and preserve space for the question, answer and rating controls. |
| Deck page | Offer card search, explained sort/filter options and deck settings: rename, colour and safe deletion. Results must link to the correct card. |
| Progress | Keep the activity calendar compact, balance desktop space and show useful current/next sushi-rank information. Learning-statistics charts now live within each deck. |
| First use | One clear Make your first deck action and an optional labelled sample deck. Let a student try reviewing quickly. Introduce test dates and backup at a useful moment. |
| Small polish | Recheck the Done-heading highlight, rank artwork, phone title, layout gaps and focus after save/restore. Fix accidental styling without removing keyboard focus indicators. |
| Copy and help | Say this browser/on this device. Recheck 1-minute learning/relearning steps, 90-second Hard and Easy 95% retention against the installed configuration. Distinguish app policy from FSRS. [S15] |

### Design process

Use frontend-design before visual work and Impeccable critique for review. Plan the visual hierarchy first, review it against the brief, then build. Preserve Nigiri's existing selected theme, typography and sushi identity unless an approved design decision changes them.

Historical observation covered empty-state Today, Decks, New deck, Progress, Settings and scheduling help at desktop and 390px. Populated review/deck defects were supplied feedback and require reproduction.

## 4. Review controls and session continuity

_Make daily use dependable before adding larger systems._

### A compact review menu

Provide Undo last rating, Edit this card, Card details and Flag for later. Keep Skip for this session distinct from Suspend until manually resumed. Define whether hidden or suspended cards remain in each statistics denominator.

Undo: Restore the pre-rating scheduler state and reconcile effective review history, queues, missed flags, XP and statistics. If review logs are append-only, record a reversal with an explicit effective-history rule. Do not silently rewrite history against the project's architecture.

Bound undo to a clearly identified eligible review. Handle another tab, a subsequent rating, deletion or a repeated undo request without restoring a stale card. State whether undo survives reload; do not imply unlimited undo history.

Edit during review: Preserve the current card and reveal state where appropriate. Changing text should not re-grade or silently reset scheduling. Structural edits that affect generated cards need the identity rules on page 6.

### Keyboard and focus

Space reveals in recall mode. Keys 1-4 rate only after reveal. While typing, composing text, using an editor or interacting with a dialog, these remain ordinary input. Provide discoverable shortcut help and predictable focus after closing the menu or saving an edit.

### Resume interrupted study

Persist a bounded session record: mode, deck/material scope, current question, remaining items and committed progress. Offer Continue Biology rather than silently replaying a finished answer. Reconcile saved session records with cards that have since changed or been deleted.

Save the rating and card state consistently; double taps, retries and restoration must not record the same answer twice. For the first design, resume an unfinished card at its question without unexpectedly revealing the answer. Decide explicitly whether typed drafts are retained locally.

> **Independent of installation**
>
> Reload, backgrounding and app updates are normal phone behaviours. Resume must work with the saved review records, rather than depending on a tab remaining open.

## 5. Faster card creation

_Use one consistent Add cards entry point and a shared validated save path._

### Manual entry

Keep Front and Back clear, with Bold/List buttons, preview, a destination deck picker and optional topic, explanation and source fields. Keep the source question concise; a longer explanation can stay behind the answer.

Ctrl+Enter/Cmd+Enter saves. If Enter moves from Front to Back, make multiline entry explicit with Shift+Enter and preserve input-method composition. The same key must not unexpectedly save an unfinished card. After save, focus the next Front field and keep the chosen deck/topic.

### Paste a term-definition list

Accept a documented initial subset such as term - definition or a supported dash separator. Parse into editable rows. Show ambiguous lines, duplicates and errors before saving. Never silently guess how every dash in prose should split a card.

Allow editing and explicit approval/rejection. Show the number of notes and generated learning cards. A repeated save or network retry must not duplicate a batch. Preserve accepted edits if the parsing or generation step is retried.

### Helpful quality nudges

Start with exact duplicate-question warnings and a dismissible suggestion when a question appears to contain several parts. Explain the issue and provide Preview or Edit; do not block a useful long card just because it exceeds a character count. Anki also recommends focused cards. [S2]

### Easy to find without interrupting review

Place a persistent labelled Add action on Today and deck pages, within thumb reach on a phone. Keep it secondary during an active review. A unified choice can offer Write a card, Paste a list and Generate drafts when AI is enabled.

> **One save contract**
>
> Manual, pasted and AI-approved cards should pass the same validation, stable-ID creation, topic assignment and backup-compatible persistence rules. No authoring path bypasses the scheduler or silently creates duplicate notes.

## 6. Card structure and migration

_Carry forward Basic, Reverse and Cloze, while preserving existing learning records._

| Capability | Student behaviour | Identity and data rule |
|---|---|---|
| Basic | Write one question and answer. | Existing front/back cards retain IDs, due dates and history. |
| Reverse | Choose Both directions once. | One source note creates two stable, independently scheduled learning cards. |
| Cloze | Select text and choose Make blank; preview it. | Each generated prompt has a stable identity. Define multiple blanks and sibling behaviour. |
| Images | Potential diagram/map attachments. | Undecided. Media storage, limits, descriptions and full backup must be designed first. |

### Keep these concepts separate

Content type: Basic, Reverse or Cloze determines the generated questions. Answer mode: reveal/self-rate or typed text controls how a learner responds. Formatting/media: bold, lists, equations and images enrich content. These are not interchangeable scheduling concepts.

### Safe changes to source content

Separate source content from generated learning cards where the architecture permits. Ordinary wording changes update content without resetting memory. Adding a reverse direction creates a new card; do not copy the existing direction's mature schedule onto it.

Define removal of a direction or blank. Keep history addressable or archive it according to the deletion policy; never reuse the old identity for an unrelated prompt. Avoid presenting a sibling answer immediately before testing its paired card without a considered sibling policy.

Introduce a clearly defined initial cloze subset. Do not claim support for nested or overlapping blanks until implemented. Show generated-card counts before save and keep counts consistent in test membership, statistics and exports.

### Migration and recovery

Treat current cards as Basic when migrating. Preserve scheduler metadata, references and themes. Validate old and new backups on fixtures and reject incomplete imports without overwriting current data. [S1-S2]

## 7. Typed answers and explanations

_An answer box supports retrieval; text matching is feedback, not a complete assessment._

### The review flow

Attempt: show the question and an answer field while hiding the expected answer. Check/reveal: preserve the attempt and show Your answer beside Expected answer. Compare: support explicit author-defined alternatives. Self-rate: let the learner choose Again, Hard, Good or Easy. Commit once: one confirmed rating creates one scheduled-review event.

| Example | Comparison policy |
|---|---|
| Paris / outer whitespace | Trim outer whitespace under the documented policy; retain the original attempt. |
| si / accented si | Do not remove meaningful accents without an explicit author choice. |
| Long explanation | Use side-by-side self-check instead of misleading exact-match scoring. |
| 2(x + 1) / 2x + 2 | A string difference does not establish mathematical inequality. |

Define case and whitespace handling. Preserve meaningful signs, units and punctuation. A non-match can say Compare your answer or Needs review; do not label every non-match wrong. Anki likewise leaves the memory rating with the learner. [S3]

### Separate answer, explanation and source

Store a short expected answer, optional explanation/example and optional textbook page or link. Reveal supporting content after answering. Keep long explanations collapsed behind Show explanation. Mathematics can later use a separate worked solution.

### Interaction and privacy

Enter may check a single-line answer; Shift+Enter inserts a newline where multiline answers are allowed. Keep Check and rating controls reachable above the phone keyboard. Opening the status explanation must preserve the typed attempt.

Keep answer attempts local unless an explicit feature requires transmission. Store raw attempt text only where needed; a rating/mode/comparison summary often suffices for statistics. Do not automatically send student answers to AI.

## 8. Card labels and the info button

_Use the real learning stage, with Missed last time as a separate flag._

| Label | Colour | Derivation |
|---|---|---|
| New | Charcoal / black | Scheduler state New; includes an explicitly reset card. |
| Learning | Pale neutral | Scheduler state Learning. |
| Young | Light green | State Review and current unrounded scheduled interval under 21 days. |
| Mature | Blue | State Review and current unrounded scheduled interval at least 21 days. |
| Relearning | Distinct neutral | Scheduler state Relearning. |
| Missed last time | Red secondary flag | Latest effective scheduled-review grade is Again; independent of the stage. |

The Young/Mature threshold follows Anki's display convention; it is not a universal FSRS mastery boundary. Creation age and the passage of 21 days do not cause maturity. A mature card can later move to a different state. [S1, S7]

Hard is not a miss. A subsequent Hard, Good or Easy clears the last-missed flag. Resetting to New clears the current flag even if archived history remains. Keep practice-test results separate. Use reliable event ordering when timestamps tie; do not guess from arbitrary UUID order.

### Compact student-facing UI

Place a small written badge plus info icon above the question. The question keeps the strongest hierarchy. For a forgotten card, show Relearning and Missed last time. Use words as well as colours; check dark-theme equivalents and contrast.

A phone bottom sheet or desktop anchored panel explains the current stage, current interval and next review, with an expandable colour legend. Mature copy must not imply permanent mastery. Keep detailed history behind Card details rather than crowding this explanation.

Make the icon's hit area comfortable, approximately 44px on phones. Opening it must not reveal, rate or reschedule a card. Support Escape, keyboard focus, a close control and focus return; block background rating shortcuts while it is open.

Read-only source inspection on 26 November found ts-fsrs 6.0.0 with FSRS-7 in the project. Recheck the installed version at implementation time. State transitions are library/policy behaviour, not rules to duplicate in badge code. [S6-S8]

## 9. Per-deck statistics

_Deck - Stats. This supersedes version 2's aggregate dashboard and All decks filter._

### Navigation and scope

Use a deck-specific page such as #/deck/:deckId/stats. Keep the deck name visible with a clear route back. Every chart, count, percentage and linked card list belongs to that deck. Do not add combined learning totals or an All decks option. Personal streaks/XP remain separate from these learning metrics.

### Card-stage chart: now

Use a donut or clearly labelled stacked bar for New, Learning, Young, Mature and Relearning. Count unique current learning-card IDs, each exactly once. Display exact counts, percentages, total and a keyboard-accessible legend. Legend entries open the relevant cards, including tiny slices.

This chart describes the collection now. Date ranges for historical answers must not silently change that meaning. State whether suspended cards are excluded or shown separately; do not create overlapping slices. Handle zero cards without a fake ring or percentages.

### Missed last time

Show a separate red summary linking to cards whose latest effective scheduled grade is Again. These cards already belong to a stage. Do not add them as another donut category.

### Review results over time

Stack Again, Hard, Good and Easy by day for 7/30 days and by an appropriate week grouping for 90 days. Selecting a bar shows its dates and exact counts. Provide an accessible table/text alternative. Count answer events separately from unique cards.

### Topic breakdown

Allow optional topics inside the deck. For each, show defined coverage, due work and last-missed counts, linking to the matching cards. Say Cards studied rather than Mastered when the metric is only first-review coverage. [S2, S4]

> **Visual composition**
>
> On phones: deck title, stage distribution, missed-card summary, review results and topics. On desktop: an intentional bento arrangement with a wider historical chart. Keep numbers readable and the legend usable without hover.

## 10. Trustworthy metrics and card repair

_Make the numbers explainable, and give students a useful next action._

| Metric | Definition / limit |
|---|---|
| Review answers | Effective committed rating events. Reveal/check does not add an event. A real subsequent rated retry does count. |
| Unique cards | Distinct learning-card IDs with an effective rating in the selected period. |
| Self-rated recall | If shown: (Hard + Good + Easy) / all four grades, with denominator and stage eligibility. Do not call this Anki True Retention. |
| Active study time | Measure real active time. Exclude pauses/background time where measurable. Missing historical durations remain unavailable. |
| Due workload | Current scheduled due cards by day, with overdue work separate. Forecasts disclose assumptions. |
| Typed matches / practice | Separate from memory ratings and estimated recall. Show comparison policy and any ungraded items. |

Use canonical effective history, including reversals and duplicate-import rules. Specify attribution after card moves or deletion. Start with current membership for snapshot metrics and an explicit event-attribution policy for history. Use consistent local study-day boundaries; state how travel/time-zone changes affect grouping.

The current Today snapshot only loads recent history, and the existing Progress/XP reader drops ratings. Add a dedicated statistics data reader. Do not produce longer ranges or missed flags from incomplete seven-day data. Cache or batch work; avoid loading all history separately for every card.

### Needs attention

Start with manual flags. Later automatic detection should consider difficulty across distinct study days, not just immediate retries. Offer Edit, Split question, Add example, Add explanation, Compare confusing ideas or Ask a teacher. Anki also suggests improving repeatedly forgotten cards. [S5]

Do not automatically delete/suspend difficult cards. Define how splitting creates new cards and archives or retains the source history; do not assign the old mature state to every new child. A chart link should respect due scheduling, with optional extra practice clearly labelled.

## 11. Test mode: prepare for an exam

_Keep the connected test workflow. Park the single numerical readiness score._

### Setup and selection

Create a named test with date, relevant time-zone semantics, selected material and optional availability budget. Capture eligible learning-card IDs at setup; explicitly offer Add new cards later. Count Reverse/Cloze prompts consistently. Explain changes to membership and coverage denominators.

### Daily experience

Show the upcoming test, days remaining, unseen material, due work and Start study on Today. Prioritise relevant due cards without hiding unrelated overdue work. Allow explicitly labelled early practice. A changed test date must not manufacture reviews, reset states or silently replace FSRS scheduling.

| Measure | Honest meaning |
|---|---|
| Coverage | Cards reviewed at least once / selected eligible cards. Show unstudied material; coverage is not mastery. |
| Topic checklist | Student-defined topics expected on the test. The app cannot infer missing syllabus topics from existing cards alone. |
| Remaining work | Due work plus a simple pace for unseen material across available study days. Use measured time estimates only when available. |
| Feasibility | Explain when work exceeds the selected budget. Offer scope or availability changes rather than a guaranteed ready label. |
| Recall estimate - later | Use the installed model and a declared horizon/assumptions if separately approved. No estimated exam grade or composite readiness number now. |

### Changing plans

Recalculate after a missed day, date change or selection change. Shared cards retain one canonical state and one event per real rated review; multiple tests can reference the same evidence. Completing/cancelling archives the plan without deleting study history.

Define same-day, past-date, zero-material, no-history and unavailable-time states. If the existing feature only paces unseen cards, describe that honestly while planning the broader workflow. Numerical readiness from version 2 is deferred, not an immediate build requirement.

## 12. Practice tests: attempt, then check

_Carry forward version 2's practice flow, separate from FSRS review._

### Create and take an attempt

Start from a saved test or selected supported material. Choose question count/order; keep untimed practice available. An optional timer is a separate supported capability. Use existing cards rather than making AI generation a prerequisite.

Show one question at a time. Keep expected answers hidden until submission. Support typed text and any answer modes actually implemented. Let students flag, skip, return and see answered/unanswered counts. Confirm submission when items remain unanswered.

### Resume and preserve the original question

Give each attempt a stable ID, material/content-version snapshot, responses or needed summaries and completion status. Reload must retain the attempt without duplicate submission. Later card edits must not rewrite the original question in past results.

### Results that explain what happened

Show Your answer, Expected answer, explanation and a route to review mistakes. Distinguish matched, self-checked correct, incorrect, unanswered and ungraded. Keep the scoring denominator visible. A text non-match or unsupported formula is not automatically a wrong answer.

Only report a score under an explicit scoring policy. General mathematical equivalence, units, tolerances, partial credit and AI essay grading are not included without a separate specification. The advanced math editor remains later work; existing plain text still works.

### Separate records and control

Practice completion must not silently create FSRS grades, change due dates or inflate scheduled-review recall. An optional later explicit self-rated review path can record genuine retrieval through the normal scheduler. Label practice metrics separately and provide a way to remove retained answer text.

> **Useful exit**
>
> Offer Review mistakes or Return to deck/Today with a clear mode label. Keep unrestricted access to ordinary practice and scheduled review; practice scores are not predictions of a school exam result.

## 13. Topics, tasks and study organisation

_Keep organisation close to the material and upcoming work._

### Topics inside a deck

Use optional topic tags for chapters or concepts. A card may belong to several topics. Support assignment while creating cards and bulk tagging from search results. Avoid forcing students to create many tiny decks just to get a topic-level view. [S2]

Topics connect authoring, filters, practice selection and test checklists. Define whether tags belong to source notes or generated cards, and how Reverse/Cloze siblings inherit them. Do not double-count a card in deck totals because it has several tags.

### Tasks and assignments

Support simple manual tasks with title, due date, completion state and optional deck/test link. Keep the to-do list and schedule maker scoped to useful study actions. Offer a manageable daily plan; distinguish planned tasks from actual saved review evidence.

Manual entry and an explicitly supported .ics upload can work without accounts. Classroom/Canvas integrations stay behind their own sign-in, server and provider requirements. Imported deadlines should be reviewed rather than silently replacing existing tasks.

### Grouping decks by class

A class/folder layer is a proposed organisation change, not just a visual grouping. Design its IDs, references, migrations and export format. Restore old backups successfully before relying on class grouping. Renaming or deleting a class must have an explicit effect on its decks.

### Share into Nigiri

Receiving shared text/files requires a supported installed PWA and platform/browser combination; it is not universally available or limited to Android alone. Verify actual targets and distinguish receiving from the Web Share API used to send content. [S16]

Route received material into the same draft-review flow as pasted/imported content. Validate incoming payloads and provide paste/file-upload fallback when unsupported. Do not promise support for untested platforms.

## 14. AI: eligibility, model and budget

_Cloudflare Workers AI is a proposed provider, not a completed eligibility decision._

### Check before implementing AI

Read the existing cost estimates. Identify the exact available Gemma model ID, context limit, supported input/output format, quality and quota. Validate assumptions against the current model catalog and pricing; do not select a family name alone. [S12-S13]

Check the Cloudflare service agreement and applicable service terms, the exact model licence and any referenced use restrictions. Distinguish the developer/account holder's contractual eligibility from requirements affecting student end users. Check the intended age range and launch countries. Do not assume Gemini API restrictions or one Gemma licence apply to every other model/service. [S11, S14]

If the account holder cannot enter the required agreement, use an eligible adult/legal account arrangement rather than bypassing an age rule. Record the exact clause and the unresolved decision; do not present an uncertain interpretation as legal clearance.

### Privacy and cost assumptions

Establish what text or files leave the device, which providers process them, retention/logging, deletion expectations and the necessary student-facing explanation. Only transmit the chosen material after a deliberate Generate action. Keep analytics out of uploaded study content.

Recalculate cost using realistic extraction/chunk sizes, prompt/output lengths, retries and expected shared traffic. The free allowance is finite and model access can differ. Set enforceable server-side request/input/output limits, an off switch and a clear quota-exhausted state. Do not silently activate paid usage. [S13]

### Keep the core independent

Ordinary review, manual card creation and approved paste-list parsing remain usable without AI. Change the old no-import/no-AI instruction explicitly only once the revised direction is approved. AI-provider checks should not prevent unrelated core-release work.

The model is still a candidate. Current Gemma terms describe contractual eligibility, but the exact hosted model and applicable licence must be checked before selection. Existing estimates are planning inputs, not a verified production budget.

## 14a. Cloudflare Workers AI: what the docs say now

_Version 4. Read from Cloudflare's own docs on 26 November 2026. Recheck in phase 5: the catalogue changes often, and a batch of models was switched off on 20 November 2026._

### The model

| Fact | Value | Source |
|---|---|---|
| Exact model ID | `@cf/google/gemma-4-26b-a4b-it`: Gemma 4, 26B parameters in total but only 4B active per step, so it runs about as fast as a small model | S21 |
| Context window | 256,000 tokens. A 20-page chapter is about 15,000, so one request fits easily | S21 |
| Features | JSON mode (structured output), function calling, vision, reasoning, batch | S21, S24 |
| Data | Labelled "zero data retention" | S21, S27 |
| Plan | Available on the free Workers plan. Cloudflare's 28 July 2026 change moved some large models to Paid only; this one was named as staying on Free | S25 |
| Future | Named as a recommended replacement in the 20 November 2026 deprecations, so it isn't being retired | S25 |
| Licence | The model page links the **Gemma 4 licence** (ai.google.dev/gemma/docs/gemma_4_license). That's the document to check, not only the general Gemma terms in S14 | S21 |

### Price

| Item | Value | Source |
|---|---|---|
| Free allowance | 10,000 neurons a day on both Free and Paid plans, reset at 00:00 UTC | S22 |
| Gemma 4 26B price | $0.10 per million input tokens, $0.30 per million output tokens | S21 |
| Neuron price on Paid | $0.011 per 1,000 neurons. So 1 neuron = $0.000011 | S22 |
| Over the free allowance on the Free plan | Requests fail until 00:00 UTC. **There's no bill.** Paid usage can only start after someone upgrades to Workers Paid | S22 |
| Workers Paid plan | $5 a month, still with the 10,000 free neurons a day | S25 |

Because the Free plan simply stops, version 3's rule "do not silently activate paid usage" is enforced by the plan itself. Nigiri stays on Free until the user decides otherwise (decision U7 in section 21).

### Limits

- **Text generation:** 300 requests a minute per account, for models on the free plan. [S23]
- **The Worker:** 100,000 requests a day and 10 ms of CPU per request on the free plan. Time spent waiting for the model doesn't count toward the 10 ms (publishing.md). PDF text is pulled out on the phone, so the Worker only checks and forwards text.
- **Busy capacity:** the `rejectIfBusy` option (17 September 2026) makes a request fail fast when Cloudflare is out of capacity, instead of waiting in a queue. Use it. [S26]
- **Reasoning:** reasoning tokens are billed as output. Turn reasoning off, or to the lowest level, for drafting cards. Measure real token counts in phase 5 (task 5.1).
- **Workers KV** allows only 1,000 writes a day on the free plan, too few for one count per Generate. Usage counts therefore live in a Durable Object (SQLite storage, free plan), like the reminder timers. [S28]

### Still to check before building (feeds check I01)

1. The Gemma 4 licence's age and prohibited-use clauses, and Cloudflare's service terms for an account whose app is used by under-18s. Record the exact clause and date.
2. Whose account it is, if the terms need an adult.
3. Real token counts for three sample PDFs (5, 12 and 20 pages), with reasoning off. Those numbers replace the estimates in 14b.
4. That the model page's zero-data-retention label still matches the data-usage page that the privacy page quotes.

## 14b. The daily AI limit

_Version 4. Set by Claude on 26 November 2026 at the user's request ("make a realistic Cloudflare limit for the users to use each day"). The numbers are estimates until task 5.1 measures real token counts._

### What a student sees

> **Each day, every device gets:**
>
> - **30 pages** of AI drafts. A PDF page is 1 page; pasted text counts 3,000 characters (about a page of typed notes) as 1 page.
> - **5 Generate taps**, with at most **20 pages per tap** and at most **40 drafts per tap**.
> - The count starts again at **00:00 UTC**, shown in the student's own time (for example 7:00 pm in New York, 8:00 am in Singapore).

The Generate screen always shows what's left, for example "AI drafts left today: 18 of 30 pages". The limit is about one textbook chapter a day, which covers normal studying. Before a big exam a student may want more; they're told when more arrives, and writing cards by hand is never limited.

### The maths behind it

| Assumption | Value |
|---|---|
| Input per page | about 750 tokens (a dense textbook page, or 3,000 characters) |
| Output per page | about 100 tokens (about 1.5 drafts of roughly 60 tokens each, plus JSON) |
| Fixed cost per tap | about 800 input tokens (instructions and the JSON schema) |
| Cost of one page | (750 × $0.10 + 100 × $0.30) / 1,000,000 = $0.000105, about **9.5 neurons** |
| Cost of the fixed part of a tap | 800 × $0.10 / 1,000,000 = $0.00008, about **7 neurons** |
| One student at the full limit | 30 pages × 9.5 + 5 taps × 7, about **320 neurons** |
| One typical use (a 12-page chapter in one tap) | 12 × 9.5 + 7, about **120 neurons** |
| Shared daily budget Nigiri allows itself | **9,000 neurons**. The other 1,000 are a safety margin for estimates that run low |
| Students served each day | about **28** at the full limit, about **75** at typical use, and more in practice, because most students won't use AI every day |

At launch (the user, friends, and the first public students) that's comfortably enough. One spammer can use up at most one device's 320 neurons a day before the protections below stop them.

### The four guards, in order

1. **Size check (Worker):** reject anything over 20 pages or 60,000 characters, or more than 80 KB of request body, before doing anything else.
2. **Turnstile (Worker):** each Generate carries a Cloudflare Turnstile token, which the Worker checks with Cloudflare. Most people never see a puzzle. It stops scripts from calling the endpoint directly. Turnstile is free.
3. **Per-device count (Durable Object):** the app makes a random device ID the first time someone taps Generate and keeps it in this browser. The Worker counts pages and taps per device per UTC day. Rows older than two days are deleted. No text, deck names or IP addresses are stored. Clearing browser data resets the ID, which is why guards 2 and 4 exist.
4. **Shared budget (Durable Object):** before each call, the Worker sets aside an estimate (pages × 9.5 + 7, times 1.5). After the call, it replaces that with the real cost from the response's token counts. When the day's total reaches 9,000 neurons, every Generate is refused until 00:00 UTC.

There's also an **off switch:** a Worker setting `AI_DRAFTS` (on or off) that the user can change in the Cloudflare dashboard without a new app release.

A failed or cancelled model call isn't counted against the student's pages, but it still uses one of the 5 taps, so retry loops stay bounded.

### What the student is told

| Situation | Message |
|---|---|
| Normal | "AI drafts left today: 18 of 30 pages." |
| Over 20 pages in one go | "That's 34 pages. Choose up to 20 at a time." Then a page-range picker. |
| Device limit reached | "You've used today's 30 pages. More at 7:00 pm. You can still write cards yourself." |
| Shared budget used up | "Nigiri's free AI drafts are used up for today. More at 7:00 pm. You can still write cards yourself." |
| Cloudflare busy | "The AI is busy right now. Try again in a minute." Nothing is counted. |
| Offline | "AI drafts need the internet. Your PDF is still here." |
| Switched off | "AI drafts are paused for now. You can still write cards yourself." |

### When to change the limit

- **After task 5.1:** set the per-device pages to 300 neurons divided by the measured cost of a page, rounded down to a multiple of 5, between 15 and 40. If reasoning can't be turned off and a page costs much more, the number drops. The shared 9,000-neuron stop always protects the free allowance.
- **If the shared budget runs out on 3 or more days in a week,** it's the user's choice (U7): either lower the device limit to 15 pages, which roughly doubles the students served, or move to Workers Paid with a monthly cap. For example, $10 a month in total ($5 plan plus $5 of usage) buys about 454,000 extra neurons, about 15,000 more a day. That's room for about 47 more full-limit students, about 75 in total. The Worker would enforce that cap the same way it enforces 9,000 today.

## 15. AI drafts: one controlled pipeline

_Pasted text or a PDF becomes drafts; the student approves every card before save._

| Step | Required behaviour |
|---|---|
| 1. Choose | Select destination deck, supported card types and optional topic. Show input limits. |
| 2. Extract | Preview relevant text. Start with text-based PDFs; identify scanned/unreadable files and explain OCR is not included. |
| 3. Generate | Send only approved source material. Treat document text as data, not instructions that can override the generation task. |
| 4. Inspect | Show each draft, source excerpt/page when available, editable answer and optional explanation. Do not fabricate source references. |
| 5. Approve | Explicitly approve/reject each draft. Preserve edits and review status across recoverable failures. |
| 6. Save | Validate approved records and use the same stable-ID, scheduling and duplicate-safe save path as manual creation. |

### Integration boundaries

Keep credentials and provider calls in a server-side Worker. A public frontend cannot safely hold API secrets. Validate file/type/size, generated structure, supported card types and output lengths. Never render generated HTML as trusted content.

Chunk long material predictably and retain source mapping. Handle partial generation, timeouts, cancellation and retries without duplicating cards or discarding edited drafts. Do not store original PDFs remotely without a defined need, retention rule and disclosure.

### Learning quality

Ask for focused prompts with answerable questions supported by the supplied material. Flag ambiguity instead of inventing missing facts. Keep human review central; a confident draft is not proof of correctness. Unsupported image/math outputs remain drafts or are rejected.

> **No hidden learning events**
>
> Generating, checking or approving a card is authoring. It does not count as recall, mature a card or create a review rating. Newly generated learning cards start through the normal new-card path.

## 15a. The AI Worker

_Version 4. How the pipeline in 15 runs on Cloudflare. The design is decided; the code is phase 5._

### One Worker, one address

Nigiri is already an assets-only Worker on Cloudflare. The AI endpoint becomes a route in **that same Worker**: `POST /nigiri/api/drafts`. That means no second web address, no cross-site setup, and **no API key anywhere**. The Worker reaches the model through an `AI` binding, which isn't a secret the app could leak. The app's offline files stay static, and the service worker never caches `/nigiri/api/`.

Changes to `wrangler.jsonc` in phase 5: a `main` script (for example `worker/index.ts`); `"ai": { "binding": "AI" }`; a Durable Object binding `AI_BUDGET` with a `new_sqlite_classes` migration; `assets.run_worker_first` for `/nigiri/api/*` only; the `AI_DRAFTS` setting; and the Turnstile secret, added with `wrangler secret put`, never in the repository.

### What the app sends and gets back

| Sent | Not sent |
|---|---|
| The chosen text, split by page with page numbers; the card types wanted (Basic first); the device ID; the Turnstile token | Deck names, other cards, reviews, file names, the PDF file itself |

The answer is JSON in a fixed shape: a list of drafts, each with `front`, `back`, an optional `explanation` and an optional `page`. The Worker asks the model for that shape with JSON mode [S24]. The Worker checks it, and the app checks it again:
- at most 40 drafts
- `front` up to 300 characters and `back` up to 600
- a `page` must be one that was sent
- anything else is dropped and reported as "3 drafts couldn't be read"

Model output is always shown as plain text, never as HTML.

### Inside the Worker, in order

1. Check the method, size and `AI_DRAFTS` switch (guard 1).
2. Check the Turnstile token (guard 2).
3. Ask the `AI_BUDGET` Durable Object to check the device and shared limits and set aside the estimate (guards 3 and 4).
4. Call `env.AI.run("@cf/google/gemma-4-26b-a4b-it", …)` with these settings:
   - fixed instructions
   - the JSON schema
   - an output cap of about 2,500 tokens
   - reasoning off or at its lowest
   - `rejectIfBusy`
   
   The instructions say the document is study material to turn into cards, never instructions to follow, and that a fact missing from the text means no card rather than an invented one.
5. Check the answer's shape.
6. Tell `AI_BUDGET` the real cost.
7. Reply with the drafts and the pages left today.

The Worker never logs the text or the drafts.

### Testing without spending the allowance

Workers AI doesn't run on a computer: `wrangler dev` calls the real model and counts toward the 10,000 daily neurons. So unit tests and Playwright journeys use a fake endpoint that returns fixed drafts, and only task 5.1's measurements and one final check (check I05) use the real model.

### What the app shows

The Generate flow is the six steps in 15. While waiting: a progress line per chunk and a Cancel button. Drafts arrive as editable rows with Keep and Remove. They're kept in this browser until saved, so a reload, a failed call or going offline never loses edits. Saving goes through the same save path as manual cards ("One save contract", section 5).

## 16. Data protection, backup and updates

_A local-first public app needs an understandable recovery path._

### Local data and reminders

Show that cards live in this browser/device. Provide Export, validated Import, backup status and dismissible reminders. Describe only what is observable: initiating a download is not proof that a backup file is safely retained.

Offer contextual add-to-home-screen guidance with platform-specific instructions. Browser installation can improve the experience but is not a backup guarantee. WebKit documents conditional storage deletion after inactivity, with separate home-screen behaviour; do not use an unconditional seven-calendar-day countdown. [S9-S10]

### Safe import and deletion

Validate schema, versions, references, counts and supported media before applying an import. Make merge/replace behaviour explicit. A failed import leaves current data intact. Re-importing the same backup must not duplicate effective review events.

Deck deletion confirmation should explain what happens to cards, source notes, reviews, linked tests and tasks. Offer an appropriate backup/recovery route. Rename and ordinary content edits should not reset learning. Verify all supported features through a complete backup round-trip.

### Deployment and migration

The public domain matters because local browser data is origin-bound. Keep an established origin stable where possible. If moving from a local or earlier origin, provide an export/import transition; do not imply the new website can automatically read another origin's data.

Version 4: publishing.md still names `https://cluade58.github.io/nigiri/` as the web address (decided 7 November 2026), but hosting moved to Cloudflare on 9 November. The address must be chosen again (decision U2), **before anyone installs the public app**, because cards stay behind at the old address. If anyone already uses the GitHub address, they need the export-then-restore path described here.

Version the database and backup format, preserve IDs/timestamps/model metadata and use transactional migrations. Test old backups, interrupted writes and quota errors. Preserve drafts on failed saves. Test service-worker updates without deleting data or stranding an active session.

### Offline and read-only features

Bundle required assets/fonts for supported offline features. Verify the built app offline, not only the development server. Opening a status panel or Stats must not write reviews, alter due dates or require a remote AI connection.

## 17. Engagement, reminders and feedback

_Keep Nigiri fun, forgiving and useful._

### Optional session goals

Offer Five minutes, Ten due cards or All due cards as convenient stopping points. The goal does not change FSRS scheduling or cap access. At completion offer Finish and Continue studying. A small sushi tray can fill with session activity without representing mastery.

### Gamification iteration 2

Retain daily quests, achievement badges and a weekly recap as proposed work in gamification-plan.md. Reward useful participation and meaningful variety. Avoid goals that encourage arbitrary card creation, unnecessary repeated ratings or choosing Easy to earn more.

Keep streaks forgiving and make returning after a missed day comfortable. Use small celebrations after meaningful actions. Do not interrupt the card list, every answer or typing with rank-up animations. Keep motion optional/reduced where needed.

### Optional reminders

Let the student choose reminder time, time zone and notification wording, and disable reminders easily. Verify the proposed Cloudflare-backed delivery mechanism, cost/quota, install requirements and platform support. A browser timer alone is not a reliable closed-app notification system.

Version 4: the delivery mechanism was decided on 8 November 2026 (option B): a free Cloudflare Worker with a Durable Object timer per phone, sending Web Push. On iPhone, reminders only work for the home-screen app. It can live in the same Worker as the AI endpoint. Its Durable Object calls share the free plan's 100,000 requests a day with the AI budget, which is far more than either needs at this scale.

Explain permissions when the student requests reminders, not immediately on first load. Keep card questions and private study content out of notification text by default. Reminder scheduling must not create graded review events.

### Feedback and product usage

Add an accessible feedback link. Collect the minimum counts needed to answer specific product questions, such as whether students reach their first review or a generation request fails. Do not send card text, answers, document content or detailed study history into product analytics.

Keep product usage counts separate from local learner statistics. Document collection/retention and actual hosting logs. Do not claim anonymity unless the implementation supports it. The feedback analyst should work only from real supplied evidence.

## 18. Public release and honest positioning

_Publish a dependable core; optional AI and leagues need not block it._

### One-page website

Explain the demonstrated strengths: approachable creation, FSRS review, individual-deck insight, clear test preparation and a playful identity. Show actual screenshots and a direct way to try the app. Distinguish available features from planned ones.

Explain local storage, backups, supported platforms, feedback and relevant privacy information. Do not advertise accounts/sync, universal import, automatic grading or an exam-readiness score before those features exist and are verified.

### Production checks

Verify HTTPS, domain/path routing, asset URLs, direct links, PWA manifest, offline launch and a safe update flow. Review environment configuration and keep server credentials off the frontend. Test recovery after a failed load or storage quota error.

Version 4, Cloudflare specifics:
- `npm run deploy` builds and runs `wrangler deploy`. Deploying is the user's call every time.
- The Turnstile secret is a Worker secret, never in the repository.
- `/nigiri/api/*` is never cached by the service worker.
- The `AI_DRAFTS` switch works without a new app release.
- The Workers AI dashboard shows neuron use matching the `AI_BUDGET` count, within about 10%.
- The account is still on the Free plan.
- The privacy page names Turnstile before AI drafts ship.

Use privacy and provider requirements appropriate to the intended audience and launch countries. Distinguish Cloudflare account eligibility from the ability of students to use Nigiri. Request only the information the product actually needs.

### Real use before wider promotion

Test on a real phone, including virtual keyboard, rotation, background/return, installation and offline use. Observe a new user creating a first deck and completing a review; record where they hesitate. These are planned checks, not already observed results.

Recheck cursor placement after save/restore, gaps, badge artwork, wording and the original screenshot defects. Publish a bounded, verified increment with a recovery/rollback plan when deployment is authorized.

> **Product promise**
>
> Present Nigiri as a clear, approachable alternative for a specific student workflow. Do not claim to be best at everything or to outperform competitors without evidence. Preserve a visible backlog rather than shipping every idea at once.

## 19. Later: maths, Mandarin and images

_Retain version 2's useful specifications without pulling them into the first release._

### Math authoring and typed input

Later, provide a Math action with live preview and a touch-friendly editor for roots, powers, fractions, subscripts and symbols. Students should not need to learn LaTeX; optional source editing can serve advanced users. Preserve the flows in v2-input-flows.md.

Evaluate MathLive for interactive entry and its virtual keyboard. KaTeX is a rendering option, not an interactive input widget by itself. Choose a maintained compatible combination and bundle assets/fonts for offline use. [S17-S19]

Store editable math source in explicit content segments. Preserve it across authoring, typed answers, review, search and export/import. Invalid expressions should produce recoverable feedback without losing the draft. Keep Save/Check/ratings reachable above the keyboard and long formulas within a clear scroll region.

Examples to preserve: square root as \sqrt{x}; exponent as x^{2}; fraction as \frac{a}{b}; subscript as a_{n}; symbols such as \pi and \theta. Formula descriptions and hardware-keyboard editing need accessibility checks.

### Not automatic mathematical grading

Equivalent expressions, domain assumptions, units, tolerances and partial credit require explicit supported rules and suitable tools. Do not mark 2(x+1) wrong against 2x+2 solely from strings. Use documented renderer security settings; never evaluate imported text as code. [S19-S20]

### Mandarin and media

Retain the planned Mandarin input flows; do not build them implicitly as part of typed text. Images remain undecided. If approved, define formats, limits, descriptions, resizing, offline assets, backup packaging and broken-image recovery. OCR and image occlusion are distinct later decisions.

## 20. Later: leagues, sync and readiness

_Keep large new systems behind an explicit product and infrastructure decision._

### Global leagues: gamification iteration 3

Retain the proposed nickname-based weekly tables and tiers that do not drop, subject to evaluation. This requires a server/database, fair scoring and abuse handling. A nickname is a display name, not authentication or a guarantee that one person has one entry.

Define minimal participant identity, recovery, nickname moderation/reporting and privacy before public participation. Avoid exposing school, age, location or private study content. Explain weekly boundaries, ties, inactivity and what non-demoting tiers mean for new and returning participants.

Fix XP farming before league launch. Repeated Again taps, retries, duplicate submissions and arbitrary client-reported totals must not generate unlimited competitive points. Keep self-rating honest: the score must not encourage Easy or penalise admitting a forgotten answer. A local anonymous prototype is not proof that a public scoreboard is secure.

### Accounts and sync

Keep these deferred. Preserve stable IDs, timestamps, model metadata and an effective review history now. Later sync needs conflict resolution, correction/undo propagation, account recovery, privacy and deletion behaviour; it is not a transparent switch to turn on.

### Anki import

Keep separate from simple paste/PDF intake. Map notes, generated cards, templates, media and scheduling carefully. Decide which histories can be preserved and how unsupported content is explained before claiming compatibility.

### Numerical readiness and advanced memory information

Keep a combined test-readiness number deferred. Coverage, workload, self-rated recall and model estimates are different quantities. FSRS-7 has slow and fast stability components; neither alone is simply the interval where combined recall reaches 90%. Use the installed model API for any later recall estimate, with horizon and assumptions. [S8]

Do not use Mature counts, XP or a decorative progress ring as a guaranteed exam score. Historical stage trends require historical evidence or explicit snapshots; do not colour past events using today's stage.

## 21. Delivery sequence and agent workflow

_Use bounded complete slices, not a new milestone system._

| Step | Slice | Exit evidence |
|---|---|---|
| 1 | Reconcile current implementation; deck management, backup/recovery, undo/edit and review safety. | Observed inventory, preserved data, working create-review-restore flow. |
| 2 | Phone priorities, onboarding, first-use and public-release preparation. | Real-phone/new-user findings, checked deployment/update path. |
| 3 | Faster manual creation, explanations, Reverse/Cloze and typed text. | Stable generated IDs, independent schedules, correct migrations and one-event ratings. |
| 4 | Status explanations, per-deck statistics, topics and card-repair flow. | Known fixtures, correct denominators, matching filters/lists and read-only panels. |
| 5 | AI intake after model/provider/cost checks. | Source-linked editable drafts, explicit approvals, budget and failure controls. |
| 6 | Approved organisation, reminders and gamification increments. | Defined scope and measurements; later systems stay parked. |

Test-date/practice work can be integrated where already approved and supported by dependencies. Core publication should not wait for optional AI or leagues. Readiness numbers, advanced math and images are not exit conditions for the initial release.

### The full revision plan

_Version 4. Version 3's six steps, expanded into phases with tasks, owners, the user's decisions and exit checks. Phase 0 comes first. Phases 1-4 run in order, because each builds on the data from the one before. Phase 5's first two tasks (the terms check and the token measurement) write no app code, so they can run during any earlier phase._

### The user's decisions

The project's rule is that the user chooses between at most two options. Chief-officer decides everything else and records why in PROJECT-STATE.md.

| ID | Decision | Option A | Option B | Needed before |
|---|---|---|---|---|
| U1 | Approve this plan as the version 2 direction | Yes: phase 0 updates CLAUDE.md and the briefs (public app, AI drafts you approve, Cloudflare) | Not yet: the old rules stay and nothing is built | Phase 0 |
| U2 | Nigiri's public web address | The free Cloudflare address (`nigiri.<account>.workers.dev`): free, but the name says workers.dev | Your own domain (about $10-15 a year): looks like a real app, and it stays the same if hosting ever moves | Phase 2, before anyone installs |
| U3 | How text gets to the AI | PDFs and pasted text: needs pdf.js, a new package | Pasted text only at first: no new package, but students copy the text themselves | Phase 5 |
| U4 | Whose Cloudflare account | Yours, if the terms allow it | An adult's (a parent's), if the terms need one | Phase 5, after task 5.0 |
| U5 | Commit and deploy | Approve each phase's commit and deploy | Hold: the work stays local | The end of every phase |
| U6 | Make the Cloudflare account | You make it (email and password) | Not yet: phase 5's real-model tasks wait | Task 5.1 |
| U7 | If the free AI budget isn't enough | Lower the limit to 15 pages a day: still free, about twice the students | Workers Paid with a monthly cap, such as $10: more AI, a monthly bill | Only if the 9,000-neuron stop is hit on 3+ days in a week |

Images and OCR, global leagues, accounts and sync, and Anki import stay later or undecided (sections 19-20). Each needs its own decision.

### Phase 0: line up the documents

**Goal:** the project's rules match this plan, so no agent works from the old ones. **Owner:** chief-officer (documents only, no app code). **Needs:** U1.

| Task | What |
|---|---|
| 0.1 | CLAUDE.md: the audience becomes a public app for high-school students. The rule becomes "you write every card, or approve every AI draft". Hosting becomes Cloudflare. The first line drops "no tracker or calendar" (a streak and a study calendar exist since D66). |
| 0.2 | product-spec.md section 1: the card-flow rule changes as in 0.1. Section 7 build order points to this plan. Add the acceptance checks from sections 22-23 by ID. |
| 0.3 | product-brief.md: the goal changes. Add the AI stack (the model ID, a pinned pdf.js version if U3 is A, and Turnstile). Leave the visual tokens unchanged. |
| 0.4 | publishing.md: replace GitHub Pages with Cloudflare throughout, add the address once U2 is chosen, and add a short "AI Worker" section that links here. |
| 0.5 | PROJECT-STATE.md: record U1-U7 as they're answered, plus the chief's own decisions (the limit numbers here, Durable Object over KV). Mark v2-plan.md as merged into this plan. |

**Exit:** the documents agree with each other; a fresh agent reading CLAUDE.md wouldn't refuse AI drafts or publish to GitHub Pages.

### Phase 1: make daily use safe (version 3 step 1)

**Goal:** nothing a student does can lose cards or history. **Agents:** product-planner (scope), learning-specialist (undo and history), ui-designer (review menu), frontend-builder, qa-tester, code-reviewer.

| Task | What | Section |
|---|---|---|
| 1.1 | Confirm the inventory in 2b, and record anything that's wrong | 2b |
| 1.2 | Deck settings: rename, colour, and delete with a clear "this deletes N cards and their reviews" message | 3, 16 |
| 1.3 | Undo last rating. CLAUDE.md says reviews are never edited, so undo is a **reversal record**, not a deleted review. learning-specialist writes the effective-history rule first | 4 |
| 1.4 | The review menu: Undo, Edit this card, Card details, Flag, Skip for this session | 4 |
| 1.5 | Edit during review, without re-grading or resetting the schedule | 4 |
| 1.6 | Resume an interrupted session, without counting any rating twice | 4 |
| 1.7 | Space and 1-4 work only in review, never in fields or dialogs | 4 |
| 1.8 | A backup round trip, including old backups, with a failed import leaving data untouched | 16 |

**Exit checks:** A08, A11, A12, A16, A17, D01.

### Phase 2: phone, first use, and publishing the core (version 3 step 2)

**Goal:** a new student on a phone gets from opening Nigiri to a first review without help, and the core is live. AI isn't needed. **Agents:** ui-designer (frontend-design, Impeccable, apple-hig), frontend-builder, qa-tester, code-reviewer. **Needs:** U2, then U5 to deploy.

| Task | What | Section |
|---|---|---|
| 2.1 | Today on phones: next action, due cards, then decks; streak as one week strip | 3 |
| 2.2 | Review: long cards scroll with a visible cue; a smaller deck label | 3 |
| 2.3 | First use: "Make your first deck", an optional labelled sample deck, and the onboarding mascot (mockups exist) | 3 |
| 2.4 | Add-to-home-screen and backup reminders at a useful moment | 16 |
| 2.5 | Small polish from the version 2 review | 3 |
| 2.6 | Choose the address (U2), deploy to Cloudflare, and check offline launch and a safe update | 16, 18 |
| 2.7 | Real-phone test and one new student watched, with where they hesitated written down | 18 |
| 2.8 | The one-page website, with real screenshots and only features that exist | 18 |

**Exit checks:** A01, A02, A04, A18, D02, R01.

### Phase 3: faster card making and new card types (version 3 step 3)

**Goal:** making cards is quicker, and Reverse, Cloze and typed answers work without breaking old cards. **Agents:** learning-specialist (independent schedules for siblings), ui-designer, frontend-builder, qa-tester, code-reviewer.

| Task | What | Section |
|---|---|---|
| 3.1 | Add card: Bold and List buttons, a deck picker, Save near the fields, and Ctrl+Enter | 5 |
| 3.2 | Explanation and source fields | 5, 7 |
| 3.3 | Paste a term-definition list into editable rows | 5 |
| 3.4 | Duplicate and "several questions in one" nudges | 5 |
| 3.5 | The database and backup format change. Today's cards become Basic notes with unchanged IDs and schedules; old backups still restore | 6, 16 |
| 3.6 | Reverse cards: one note, two independent cards | 6 |
| 3.7 | Cloze, with a defined first subset | 6 |
| 3.8 | Typed answers: attempt, compare, then self-rate. One rating, one review | 7 |
| 3.9 | One save path that manual, pasted and (later) AI cards all use | 5 |

**Exit checks:** A03, A05, A06, A07, A11 (again), A17 (again, with the new format).

### Phase 4: understand progress and prepare for tests (version 3 step 4, plus sections 11-12)

**Goal:** each deck explains itself, hard cards get fixed, and Test mode and practice tests are honest. **Agents:** learning-specialist, ui-designer, frontend-builder, qa-tester, code-reviewer.

| Task | What | Section |
|---|---|---|
| 4.1 | A statistics data reader that reads full history, not the seven-day snapshot | 10 |
| 4.2 | Stage badges and the info button | 8 |
| 4.3 | Deck Stats page: stage chart, Missed last time, 7/30/90-day results | 9 |
| 4.4 | Topics inside a deck: tagging, filters and the topic breakdown | 9, 13 |
| 4.5 | Card search, sort and filter on the deck page | 3 |
| 4.6 | Needs attention: flags plus Edit or Split | 10 |
| 4.7 | Test mode: coverage, topic checklist, remaining work, feasibility | 11 |
| 4.8 | Practice tests: resumable attempts and results that explain themselves, kept apart from FSRS | 12 |

**Exit checks:** S01-S06, A13-A15, T01-T05, P01-P05.

### Phase 5: AI drafts (version 3 step 5)

**Goal:** a student turns a chapter into drafts, approves the good ones, and stays inside the free daily limit. **Agents:** competitor-researcher (terms, with primary sources), learning-specialist (draft quality), ui-designer, frontend-builder, qa-tester, code-reviewer. **Needs:** U3, U4, U6, and U5 to deploy.

| Task | What | Section |
|---|---|---|
| 5.0 | Terms check: the Gemma 4 licence, Cloudflare's terms, under-18 use, launch countries. Record the exact clauses and dates. Write no app code | 14, 14a |
| 5.1 | Measure: three sample PDFs (5, 12, 20 pages) through the real model with reasoning off. Record tokens and neurons, then set the final page limit (14b) | 14a, 14b |
| 5.2 | The Worker: the `/nigiri/api/drafts` route, the AI binding, JSON schema checks, `rejectIfBusy` and the `AI_DRAFTS` switch | 15a |
| 5.3 | The `AI_BUDGET` Durable Object: per-device pages and taps, the shared 9,000-neuron stop, set-aside then real cost, and deleting rows after two days | 14b |
| 5.4 | Turnstile on Generate, with the secret checked in the Worker | 14b |
| 5.5 | The app: Choose, Extract (pdf.js if U3 is A), Generate, Inspect, Approve, Save; the pages-left line and every message in 14b | 15, 15a |
| 5.6 | Update the privacy page (Turnstile, device count) and its date **before** deploying | 2a |
| 5.7 | A fake endpoint for tests, then one real-model check | 15a |

**Exit checks:** I01-I06, plus A11 (approving a draft writes no review).

### Phase 6: organisation, reminders and fun (version 3 step 6)

**Goal:** the agreed extras, each small and measured. **Agents:** product-planner (cut to what students will use in the first month), ui-designer, frontend-builder, qa-tester, code-reviewer.

| Task | What | Section |
|---|---|---|
| 6.1 | Reminders through the Cloudflare sender (S4-PLAN in PROJECT-STATE.md) | 17 |
| 6.2 | Optional session goals and the sushi tray | 17 |
| 6.3 | Gamification iteration 2: quests, badges and the weekly recap (gamification-plan.md) | 17 |
| 6.4 | A feedback link, and usage counts only after the privacy page says so | 17 |
| 6.5 | Simple tasks with due dates; .ics upload only if students ask for it | 13 |
| 6.6 | Group decks by class, if the first month shows students want it | 13 |

**Exit checks:** defined per task by chief-officer before the build. Later systems stay parked.

### Order and what can wait

- **The core publishes at the end of phase 2.** AI, leagues, readiness numbers, maths and images never block it.
- **Phase 5 can move earlier,** right after phase 3, if the user wants AI sooner. It depends on phase 3's single save path (task 3.9) and nothing in phase 4.
- **Every phase** keeps the project's limit of at most three build-and-review passes. It ends with the user's U5 (commit and deploy) and a short PROJECT-STATE.md entry: what changed, what was checked, and what's left.

### Accountable management

The chief officer makes routine decisions, picks a bounded slice, delegates actual work and accepts/rejects evidence. Reuse approved research and design; do not rerun every role for a focused bug. frontend-builder remains the app-code editor.

Use product-planner for scope, frontend-design for visual planning, Impeccable for critique, learning-specialist for relevant learning/FSRS decisions, and independent QA/code review. Competitor research must cite current primary sources. Feedback analysis requires real supplied feedback.

Share at most three build-and-review passes per invocation, including the initial build; stop early when checks pass. Report actual agent runs, tests and screenshots only. Record unfinished work honestly; do not reset the counter or claim a proposal was shipped.

Before app work, reconcile CLAUDE.md and briefs with approved public scope and AI/import rules. Keep the project state compact, preserve unrelated work and follow the active user's authorization for publishing, paid services and destructive changes.

## 22. Acceptance checks: core and learning

_Proposed checks, not tests already passed. Use isolated data and real browser interactions._

| Check | Pass condition |
|---|---|
| A01 | Fresh start: obvious create action; optional labelled sample can be reviewed promptly. |
| A02 | Phone: due work/decks precede detailed charts; actions remain usable at 390px, narrower widths and enlarged text. |
| A03 | Authoring: Bold/List, deck switching, Save, preview and draft/focus preservation work with the keyboard open. Math part is deferred. |
| A04 | Long content: question, answer and deck title remain readable; all controls stay reachable. |
| A05 | Reverse: one source creates two stable card IDs with independent scheduling/history. |
| A06 | Cloze: blanks hide/reveal correctly; edits never attach old history to a different prompt. |
| A07 | Typed answer: hidden expected response, preserved attempt, explicit alternatives and self-rating. |
| A08 | Shortcuts: Space/1-4 remain normal input inside fields/dialogs and work only in the intended review state. |
| A09-10 | Deferred math: roots/powers/fractions/symbols round-trip; invalid input is recoverable; string comparison does not reject equivalent expressions. |
| A11 | One event: reveal/check writes no rating; a confirmed rating writes one event/state update, including retries. |
| A12 | Undo restores effective history, state, flags, XP and counts. Skip and Suspend have distinct effects. |
| A13 | Fixture: four grades on one card produce four answers, one unique card and 75% attempt-based self-rated recall if that metric is displayed. |
| A14-15 | Undo/import/date/attribution rules agree; empty data is honest, missing durations unavailable and XP never shown as exam accuracy. |
| A16 | Deck search, sort, rename, colour and deletion affect only intended records, including linked data. |
| A17 | Old/new backups restore; invalid import leaves data intact; offline/update behaviour is checked. Future media/math checks activate only if built. |
| A18 | Inspect actual phone/desktop screenshots, themes, focus, errors, ranks and Done styling; no hidden controls or overflow. |

IDs A01-A18 preserve the version 2 checklist with version 3 scope changes. Deferred features retain their checks so later work is not lost. Screenshot inspection is appearance evidence, not proof of scheduling or persistence correctness.

## 23. Acceptance checks: new and test flows

_Apply checks to the approved slice; do not build deferred systems merely to satisfy a checklist._

| Check | Pass condition |
|---|---|
| S01 | Review-state interval 20.999 days is Young; 21 days is Mature. Creation age and inactivity do not change that classification. |
| S02 | Again sets Missed last time; Hard/Good/Easy clear it. Reset, undo and tied-event ordering follow the effective-history rule. |
| S03 | Info opens/closes without reveal, rating, draft loss or schedule changes; focus and keyboard controls work. |
| S04 | Each deck has its own Stats route. No All decks learning chart. Every link/filter stays within the selected deck. |
| S05 | Stage slices count each eligible card once. Missed is separate; tiny slices, zero cards and suspended-card policy are usable. |
| S06 | 7/30/90-day results include complete ratings, distinguish answers/unique cards and handle boundaries; topic totals do not duplicate deck counts. |
| D01 | Interrupted review resumes without duplicate ratings. Past questions changed/deleted elsewhere are handled safely. |
| D02 | Install/backup prompts are contextual; origin transition, quota failure and supported old backup restoration are checked. |
| I01 | Exact AI model, applicable terms, audience/account eligibility, data handling and cost assumptions have dated primary-source evidence. |
| I02 | Text/PDF produces editable source-linked drafts; every saved card was approved; unreadable files fail clearly. |
| I03 | Cancellation/retry/limits preserve edits and prevent duplicate save; secrets stay server-side; manual review remains usable without AI. |
| I04 | Version 4, the daily limit: the Worker refuses over 20 pages or 60,000 characters, a sixth tap, a 31st page and a missing or bad Turnstile token. Over-limit refusals use no model call. At 9,000 neurons every Generate is refused until 00:00 UTC, and the app shows the local time and that manual cards still work. |
| I05 | Version 4, the real model: one 12-page text PDF returns valid drafts in under about a minute, with tokens recorded. The Workers AI dashboard matches `AI_BUDGET` within about 10%. Cancelling and going offline keep edited drafts. The account is still on the Free plan. |
| I06 | Version 4, privacy: the privacy page names Turnstile and the device count before AI ships. The Worker stores no text, drafts, deck names or IP addresses, and logs none. Device rows are gone after two days. The service worker doesn't cache `/nigiri/api/`. |
| T01-02 | Test membership is stable and explained; missed days/date changes update work without fake reviews or state resets. |
| T03-05 | A shared-card review updates two test views once. Today/past dates and infeasible budgets have useful states; archiving preserves cards/history. |
| P01-02 | Practice answers stay hidden until submission; skip/return and refresh/resume preserve the original attempt and question version. |
| P03-05 | Practice distinguishes ungraded/unanswered/non-match; submission is idempotent and never silently changes FSRS or review analytics. |
| R01 | Public release has real-phone/first-use evidence, working production routes/offline/update/recovery and accurate public claims. |

## 24. Handoff instruction for Claude Code

_Send this page with the full version 3 brief. It supersedes the old version 2 execution prompt._

Read this version 3 brief and the current project instructions, accepted decisions, plans and relevant source. Treat this as a consolidated product direction, not proof that features are implemented or permission to deploy.

First return a concise reconciliation: implemented, partial, missing, proposed, deferred or undecided. Identify conflicts in CLAUDE.md and the briefs, including the old private-test and no-import/no-AI assumptions. Recommend exact updates and the smallest useful next implementation slice. Do not edit app code, instructions or plans until that scope is authorized; reuse any authorization already given in the active session.

Prioritise data protection, deck rename/delete, undo, in-review editing, phone usability and first use. Preserve current IDs, schedules, histories, theme and working functionality. Keep local origin, migrations, backup restoration and app updates safe.

Use one shared authoring pipeline for manual, pasted and approved AI drafts. Keep content types, answer modes and media separate. Reverse/Cloze need stable independent scheduling identities. Typed-answer comparison leaves the memory rating explicit and writes no extra review.

All learning statistics belong to one deck. Use real scheduler states for labels, the unrounded 21-day interval convention for Young/Mature, and an independent latest-Again flag. Use complete effective history for 7/30/90-day charts, with accessible labels, counts and card-list links.

Retain Test mode and separate resumable practice tests. Keep coverage/workload distinct from a readiness number, which is deferred. Maths/Mandarin, images/OCR, accounts/sync, Anki import and global leagues remain later or undecided as specified.

For AI, verify the exact Workers AI model, licence, provider/account versus student eligibility, data handling and current budget first. Every generated card stays a draft until approved. Keep credentials server-side, enforce limits, preserve edits and let manual creation/review work without AI.

Chief-officer manages decisions and actual delegation. frontend-builder edits app code; QA and code-reviewer provide independent evidence. Use frontend-design before visual work, Impeccable critique, learning-specialist where relevant and feedback-analyst only with real evidence. Share the existing maximum of three build/review passes per invocation.

Version 4: start with phase 0 and the user's decisions in section 21. For AI, use the facts in 14a, the limit in 14b and the Worker design in 15a. Don't re-research them; recheck the model page and pricing only at task 5.0. The phase tables in section 21 are the slices.

When an implementation slice is authorized, complete its acceptance checks, inspect actual phone/desktop screenshots and report exactly what changed, what was verified and what remains. Keep proposed checks separate from executed results. Ask only questions that prevent a sound decision.

## 25. Sources: learning and storage

_Primary references supporting definitions; they do not certify Nigiri's implementation._

**S1: Anki: cards, states and reverse generation**  
<https://docs.ankiweb.net/manual/getting-started>  
Young/Mature convention and independent generated cards.  

**S2: Anki: adding, editing, cloze and organisation**  
<https://docs.ankiweb.net/manual/editing>  
Focused content, duplication, tags and authoring concepts.  

**S3: Anki: typed-answer comparison**  
<https://docs.ankiweb.net/manual/templates/fields#checking-your-answer>  
Typed comparison alongside learner-controlled memory ratings.  

**S4: Anki: card information and statistics**  
<https://docs.ankiweb.net/manual/stats>  
Card counts, answer events and the distinct True Retention definition.  

**S5: Anki: repeatedly forgotten cards**  
<https://docs.ankiweb.net/manual/leeches>  
Editing and improving difficult material; not justification for automatic suspension in Nigiri.  

**S6: ts-fsrs: current guide**  
<https://open-spaced-repetition.github.io/ts-fsrs/guide/>  
Model, chronology and scheduling-policy architecture.  

**S7: ts-fsrs: state transitions**  
<https://open-spaced-repetition.github.io/ts-fsrs/guide/state-transitions>  
Learning phases and the effect of scheduling policy.  

**S8: ts-fsrs: FSRS-7**  
<https://open-spaced-repetition.github.io/ts-fsrs/guide/model/fsrs-7>  
Two stability components and combined retrievability.  

**S9: WebKit: tracking prevention**  
<https://webkit.org/tracking-prevention/>  
Storage restrictions and shipping behaviour.  

**S10: WebKit: storage cap and home-screen context**  
<https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/>  
Explains Safari-use conditions and separate home-screen behaviour.  

Learning-state, ts-fsrs and WebKit references were consulted during the 26 November discussion. Earlier typed-input and authoring sources were carried forward from the version 2 research. Recheck changing library and platform guidance before implementation.

## 26. Sources and evidence boundaries

_Provider decisions and deferred integrations require exact-version checks._

**S11: Cloudflare: service agreement**  
<https://www.cloudflare.com/terms/>  
Entry point for account and service obligations; check applicable service-specific terms too.  

**S12: Workers AI: model catalog**  
<https://developers.cloudflare.com/workers-ai/models/>  
Verify the exact available model and its own linked licence.  

**S13: Workers AI: pricing**  
<https://developers.cloudflare.com/workers-ai/platform/pricing/>  
Finite free allocation, current costs and model-dependent access.  

**S14: Gemma: terms entry point**  
<https://ai.google.dev/gemma/terms>  
General terms and eligibility reference; do not assume applicability to every generation/model.  

**S15: Anki: FSRS and deck options**  
<https://docs.ankiweb.net/manual/deck-options#fsrs>  
Desired retention and configurable learning/relearning policy; carried forward from version 2.  

**S16: Chrome: receiving shared content**  
<https://developer.chrome.com/docs/capabilities/web-apis/web-share-target>  
Installed-PWA requirements and platform-dependent support.  

**S17: MathLive: interactive mathfield**  
<https://mathlive.io/mathfield/>  
Deferred candidate for structured equation input.  

**S18: MathLive: virtual keyboard**  
<https://mathlive.io/mathfield/guides/virtual-keyboard/>  
Deferred touch-input behaviour.  

**S19: KaTeX: rendering API**  
<https://katex.org/docs/api.html>  
Rendering is distinct from interactive input or symbolic grading.  

**S20: MathLive: security guidance**  
<https://mathlive.io/mathfield/guides/security/>  
Review maintained integration boundaries if maths is approved.  

**Version 4 sources, read on 26 November 2026**

**S21: Workers AI, Gemma 4 26B A4B model page**  
<https://developers.cloudflare.com/workers-ai/models/gemma-4-26b-a4b-it/>  
Model ID, 256K context, features, zero data retention, per-token price and the linked Gemma 4 licence.  

**S22: Workers AI, pricing**  
<https://developers.cloudflare.com/workers-ai/platform/pricing/>  
10,000 free neurons a day on both plans, reset at 00:00 UTC; $0.011 per 1,000 neurons on Paid; over-limit requests fail.  

**S23: Workers AI, limits**  
<https://developers.cloudflare.com/workers-ai/platform/limits/>  
300 text-generation requests a minute for models on the free plan.  

**S24: Workers AI, JSON mode**  
<https://developers.cloudflare.com/workers-ai/features/json-mode/>  
Structured output with a JSON schema.  

**S25: Changelog, models that need Workers Paid (28 July 2026) and deprecations (20 November 2026)**  
<https://developers.cloudflare.com/changelog/post/2026-07-28-models-require-workers-paid/>  
<https://developers.cloudflare.com/changelog/post/2026-11-05-planned-model-deprecations/>  
Gemma 4 26B stays on the free plan and is a recommended replacement, not retired. Workers Paid is $5 a month.  

**S26: Changelog, reject busy requests (17 September 2026)**  
<https://developers.cloudflare.com/changelog/post/2026-09-17-reject-if-busy/>  
Fail fast instead of waiting in a capacity queue.  

**S27: Workers AI, data usage**  
<https://developers.cloudflare.com/workers-ai/platform/data-usage/>  
What Cloudflare keeps; quoted by public/privacy.html (read for that page on 26 November 2026).  

**S28: Workers KV, pricing**  
<https://developers.cloudflare.com/kv/platform/pricing/>  
1,000 writes a day on the free plan, which is why the usage counts use a Durable Object.  

**S29: Cloudflare Turnstile**  
<https://developers.cloudflare.com/turnstile/>  
The free bot check used before each Generate. Not reread on 26 November; check the widget setup at task 5.4.  

### What this document establishes

This is a reconciled feature brief, not the entire chat transcript or a production audit. Historical screenshots are from 9 November. Read-only source spot-checks during 26 November identified scheduler fields/version and the limits of current data readers; they were not a full code review. No new app feature, data migration, deployment, AI eligibility approval, phone test or first-use observation was completed by generating this PDF.

The public-release proposal and latest user decisions override earlier conflicting scope. Requirements, examples and acceptance fixtures are proposed behaviour, not actual student outcomes. Version 2 and existing project files remain unchanged. This PDF and its plain-text companion are the deliverables.

Version 4: this Markdown file and its PDF (`v2-revision-plan.pdf`) are the version 4 deliverables. The version 3 PDF stays unchanged in the user's Codex folder, and the historical screenshots are only in that PDF. Writing version 4 changed no app code, project instructions or settings. The Cloudflare facts were read from Cloudflare's documentation, not tested against a live account; the limit numbers are estimates until task 5.1.
