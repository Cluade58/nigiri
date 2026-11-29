// Dev-only fixtures for screenshots and manual checks. Never in the build: startup.ts imports this
// only under import.meta.env.DEV, and Vite drops that branch from production.
// Open the dev server with ?seed=NAME before the hash, for example
//   http://localhost:5173/nigiri/?seed=due#/
//   http://localhost:5173/nigiri/?seed=test-edit#/deck/hist/test
// Every seed wipes the database first, then writes real records through the real scheduler, with
// review times in the past, so counts and due times are genuine. The ?seed part is then removed.
// Decks have fixed ids (bio, hist, gatsby, chem, spanish, long, d1..d12) so screens open by address.
// ?theme=midnight (or snow, mist, cream) picks the theme the same way, for screenshots.
//
// Round 1 seeds (B4), with the address that shows each state:
//   ?seed=stages#/deck/bio      the deck bar: AP Bio with 4 mature, 5 young, 3 new (R-D1's stages); Decks tab has bars
//   ?seed=allnew#/deck/chem     a deck whose cards are all new (the bar is all New)
//   ?seed=first2#/              first run with 1 deck and 2 cards: Getting started, You at level 1
//   ?seed=history#/             8 weeks of history: You tile with XP, rank and the 4-week calendar
//   ?seed=levelup#/review       5 cards due, and XP just under a level: Done shows XP and "Up to level N"
//   ?seed=zero-xp#/review       3 cards already reviewed today, due again: Done says "No new XP"
//   ?seed=format#/review        one due card with bold and a bulleted answer
//   ?seed=short#/review         one due card with a short answer (22px)
// Pass 2 seeds (R4):
//   ?seed=session3#/review      6 due across 3 decks, 4 due tomorrow: Done's "This session" and "Next: 4 cards tomorrow."
//   ?seed=sunday-streak#/review reviews yesterday, 3 due now: Done says "2 days in a row." with both days in the strip
//   ?seed=practice#/deck/bio    a 12-card deck, nothing due: "Practice all 12 cards" on the deck page
// Rank badges (B5, D79 to D81):
//   ?seed=rankup#/review        5 cards due, XP 1 to 60 under Tamago (900): Done shows the rank-up
//   ?seed=rankup-add#/deck/bio/add  225 XP (15 new cards): saving one card reaches Cucumber Roll on Add card
//   ?seed=ladder#/progress      XP partway through Salmon: the Ranks tile with 5 reached, 5 ahead
//   #/dev/badges                (no seed) every badge at 32, 56 and 120px, and locked
// v3 revision 1 (B6, Part A):
//   ?seed=deckdelete#/deck/a/edit   deck A "AP Bio unit 4": 3 cards (2 due), 4 reviews over 2 days, a test
//                               in 3 days, and an Add card draft for A in localStorage 'nigiri:draft'; deck B
//                               "US History unit 2": 2 cards (1 due), 2 reviews. Edit deck, rename, delete.
//   ?seed=predate#/decks        as deckdelete, but with no 'nigiri-onboarded' flag (decks from before
//                               onboarding): startup sets it, so deleting both decks still lands on Today.
//   ?seed=editreview#/review    3 cards due in one deck: Show answer, then Edit in the header.
//   ?seed=longname#/deck/long80 a deck with an 80-character name and 2 cards due (A-1's wrap checks on
//                               the deck page, Edit deck, Decks, Today, the sidebar and the review band).
// R-A review controls (B8, mockups/r-a-plan.md §8, §9). Every seed also clears the session record
// ('nigiri:session'), and the Continue seeds write one:
//   ?seed=ra#/review            Biology 4 new cards + Chemistry 2 new (RA-1 to RA-5): Undo, the keys,
//                               Skip, Set aside, Flag, Continue. #/deck/bio/review for Biology alone.
//   ?seed=ra-flagged#/review    as ra, but Biology's first card is flagged (R5: the menu says Remove flag).
//   ?seed=ra-test#/deck/bio     Biology: 10 new cards and a test in 5 days, so today's share is 2; setting
//                               5 aside makes it 1 and the fit line names them (RA-3). #/deck/bio/test too.
//   ?seed=ra-marks#/deck/bio    Biology: 12 cards, 3 due, one set aside, one flagged, one both (P1, P2's
//                               "12 cards, 3 due, 2 set aside"); US History: a test in 3 days, 35 cards
//                               with 2 new ones set aside ("30 of 33 studied, 2 set aside", #/deck/hist,
//                               the fit note on #/deck/hist/test and on Today's Tests tile).
//   ?seed=ra-continue#/         Biology 20 new cards and a Biology session that began up to 10 minutes ago
//                               with 8 of them rated Good, plus Chemistry 2: "Continue Biology", "12 cards left",
//                               "8 reviewed so far. About 4 minutes." (T1; R-H §5.2's words).
//   ?seed=ra-continue-all#/     the same session started from Today (all decks): "Continue review" (T2).
//   ?seed=ra-continue-long#/    as ra-continue, the deck named "AP Biology unit 4: cellular respiration"
//                               (T1 at 320: only the name truncates).
//   Rank-up Done with Undo (D2): ?seed=rankup&goal=100#/review, then rate all 5 cards.
//   Waiting with Undo (R13): ?seed=one#/review, Show answer, then Again.
//   A failed save in the menu (R12): ?seed=ra&fail=writes#/review, ⋯, Set card aside.
// R-B faster authoring (B9, mockups/r-b-plan.md §7, §8). Every seed also clears Paste a list's draft
// ('nigiri:paste'); the paste seeds write one:
//   ?seed=rb#/deck/bio/add       Biology 12 cards, among them "What is osmosis?" and "**Osmosis**", plus
//                               Chemistry 3 (one is "Osmosis"): A1, RB-1, RB-2, RB-4; #/add and #/paste for
//                               the chips (P10), #/deck/bio for the edit sheet's note (A7, "**Osmosis**").
//   ?seed=rb-long#/deck/bio/add  as rb with Biology named "AP Biology unit 4: cellular respiration" and an Add
//                               card draft "osmosis" (A4 at 320).
//   ?seed=rb-draft#/deck/bio/add an Add card draft with bold and a list ("What does **mitosis** make?" /
//                               "- **Prophase**: …\n- Metaphase: …"): A2 (Save card), A3, A6 (Preview).
//   ?seed=rb-dup#/deck/bio/add   a draft whose front is "osmosis": the duplicate line shows at once (A4).
//   ?seed=rb-tip#/deck/bio/add   a draft front asking two questions: the tip (A5; add &theme=cream).
//   ?seed=rb-emptyback#/deck/bio/add  a draft with a front only: Preview says "The back is empty." (A6).
//   ?seed=rb-paste#/deck/bio/paste   a checked 40-line list: "40 lines: 34 ready, 4 need a fix, 2 duplicates." (P2)
//   ?seed=rb-paste-ticked#/deck/bio/paste  the same with 3 ready rows ticked (P3; P5 with &fail=writes; P6)
//   ?seed=rb-paste-two#/deck/bio/paste     2 rows, both ticked: Add 2 cards adds them all (P6, all added)
//   ?seed=rb-paste-140#/deck/bio/paste     140 lines in the box: Check the list gives 100 rows and the box (P7)
// R-C1 notes and Reverse cards (B10, mockups/r-c1-plan.md §8, §9):
//   ?seed=rc1#/deck/bio         Biology: 9 written cards = 14 cards (5 with Both directions). Due now: only the
//                               forward card of "Osmosis" (its reverse card rests), so #/review → Done says
//                               "Next: 1 card tomorrow." (D1). "Krebs cycle" has a reverse card with 6 reviews
//                               (E2's confirm), "Cristae"'s reverse card is set aside ("1 set aside", P1), one
//                               basic card is flagged. #/deck/bio/add for A1, #/add for A2.
//   ?seed=rc1-rev#/review       Biology: a reverse card due (its forward card was studied yesterday) and two basic
//                               cards (R1; #/deck/bio/practice for R3). Add &theme=mist for R1's Mist.
//   ?seed=rc1-long#/review      "AP Biology unit 4: cellular respiration": a reverse card whose back (its question)
//                               is a 3-item list (R1 at 320, R2).
//   ?seed=rc1-paste#/deck/bio/paste  a checked list with 3 rows ticked and Both directions on: "Add 6 cards" (L1)
//   ?seed=rc1-old#/             the reload screen, "Nigiri was updated" (U1)
//   ?seed=rc1-testday#/deck/bio      R-C1 pass 2 (D143(4)): Biology with 3 Both directions cards and 2 basic, all
//                               new (8 cards), the test today. Since R-C3 (D153) the reverse cards take the share's
//                               unused slots: "8 not studied yet, all due today." #/deck/bio/test for the test screen.
//   ?seed=rc1-daybefore#/deck/bio    the same with the test tomorrow (also "…all due today"
// R-C2 typed answers (B11, mockups/r-c2-plan.md §7). Every typed card is new and due now, in writing order:
//   ?seed=rc2#/review           Spanish: "yes" → "sí" and "Spain's capital" → "Madrid" (both Type the answer), then
//                               "Thank you" → "Gracias" (Show answer). Type "si" (R3, Check the accents), "madrid"
//                               (R4, capitals), nothing (R7). #/deck/spanish for the tags (P1), #/deck/spanish/add
//                               for Add card (A1: tick Type the answer).
//   ?seed=rc2-long#/review      Spanish: one typed card with a long question whose answer is "sí" (R2 at 390×470).
//   ?seed=rc2-math#/review      Algebra 1: "Factor 2x + 2" → "2(x+1)", Also accept ["2(x + 1)"] (R5: type
//                               "2(x + 1)", Matches via the entry; R6: "2x+2", Compare your answer).
//   ?seed=rc2-list#/review      Biology: a typed card whose back is a 3-line list (R8: a textarea, no status).
//   ?seed=rc2-rev#/review       Spanish: "la manzana" / "the apple" with Both directions and Type the answer,
//                               Also accept for Front ["manzana"]; the forward card studied yesterday, the reverse
//                               card due (R9: it asks "the apple" and expects "la manzana" or "manzana").
//   ?seed=rc2-draft#/deck/spanish/add  an Add card draft with both boxes ticked and both Also accept fields (A2).
//   ?seed=rc2-draft12#/deck/alg/add    a draft whose Also accept for Back has 12 lines: Save card shows the
//                               error "Up to 10 lines. This has 12." (A4).
// R-D1 card status labels (B12, mockups/r-d1-plan.md §8). Review in #/deck/bio/review, most overdue first:
//   ?seed=stages5#/deck/bio/review  AP Bio, 13 cards: 3 Mature (one a reverse card), 3 Young, 2 Learning (one typed,
//                               missed), 1 Relearning (missed), 3 New, and 1 Young set aside. Due in this order:
//                               the Relearning card, Again 40 days ago, so Missed needs the full history (S1, S2,
//                               S7); the Mature reverse card (S3, add &theme=mist); the typed Learning card, Again 2
//                               days ago (S4: "More actions", "Skip for this session" twice); the other Learning card;
//                               then the New cards, a long question first (S5, S6). Chemistry (blue): 2 Mature, 1
//                               Young, 1 Learning, 1 Relearning, 2 New, nothing due (S9's blue deck). #/deck/bio for
//                               the cover (S9), #/decks (S10), #/ (Today, S10).
//   ?seed=stages5-new#/deck/bio  AP Bio, 12 cards, all New: an empty capsule and "12 new" (S9).
//   ?seed=stages5-big#/deck/bio  AP Bio, 60 cards: 40 Mature, 12 Young, 4 Learning, 1 Relearning, 3 New (the
//                               Relearning part keeps its 6px, S9).
//   ?seed=stats20k#/deck/big     Spanish verbs: 400 cards with 50 reviews each (20,000), over the last 350 days, for
//                               the stats reader's budget: window.__nigiriBench('big') (src/dev/bench.ts, dev only)
//                               times readDeckHistory + deckStats; tools/stats-bench.mjs runs it with and without
//                               a 4× CPU throttle.
// R-D2 per-deck Stats (B14b, mockups/r-d2-plan.md §D). #/deck/bio/stats (add ?days=30 or 90 after the hash's path, and
// /missed, /due, /set-aside, /mature … for the lists); stages5, stages5-new and stages5-big work there too:
//   ?seed=stats90#/deck/bio/stats  AP Bio unit 4: siblings (Osmosis with Both directions, its reverse card missed;
//                               a 3-blank Cloze card with c1 and c2 due, so c2 rests behind c1, and c3 new), 13 Basic
//                               cards in every stage, about 90 days of answers each studied at its due time (some
//                               today), two cards set aside (one never answered, one with answers).
//   ?seed=stats-empty#/deck/bio/stats  AP Bio unit 4 with no cards ("No cards yet"), and Chemistry with two.
//   ?seed=stats-aside#/deck/bio/stats  AP Bio unit 4: all 8 cards set aside, with their history.
//   ?seed=stats-noreviews#/deck/bio/stats  AP Bio unit 4: 10 new cards and 2 set aside, nothing ever answered.
//   ?seed=stats-floor#/deck/bio/stats?days=30  AP Bio unit 4: one busy day 9 days ago (1 Again, then 42 Good), so
//                               Again's segment that day is drawn at its 5px floor (R19); a few answers on other days.
// R-C3 Cloze cards (B13, mockups/r-c3-plan.md §11.10). Biology (green) unless named; every card new and due now
// unless named, so #/review starts with the first card listed:
//   ?seed=rc3#/review           Biology: "The {{c1::mitochondria}} turns {{c2::glucose}} and oxygen into {{c3::ATP}}."
//                               with Extra (its c1 first: the gap, other blanks as words; Show answer for the words
//                               and Extra; add &theme=mist / cream / midnight), then a blank in a list item, a long
//                               sentence with 2 blanks, a 1-blank card, a Basic card and a Reverse card. #/deck/bio
//                               for the rows ("3 blanks", […]); ⋯ → Edit card after Show answer for the review-mode
//                               line; #/deck/bio/add for Add card (Make blank in the bar).
//   ?seed=rc3-list#/review      the same deck, the list-item card first (320: --viewport narrow).
//   ?seed=rc3-long#/review      the same deck, the long sentence first (320).
//   ?seed=rc3-reviewed#/deck/bio  Biology: the 3-blank card's c3 ("ATP") has 6 reviews and c2 ("glucose") is set aside
//                               ("The card that asks for “glucose”…"); a 3-blank "Krebs" card with all 3 set aside
//                               ("Bring 3 cards back"). Open the first row and remove {{c3::ATP}}: the removal confirm.
//   ?seed=rc3-test#/deck/bio    Biology: one 5-blank card, new, the test in 2 days: "Review 3 cards", "5 not studied
//                               yet: 3 today, all by tomorrow" (the share rule, D153).
//   ?seed=rc3-early#/deck/bio   Biology, blanks only: 3 cards of 3, 2 and 4 blanks (9 cards), new, the test in 5 days:
//                               "Review 2 cards" and "Study 7 cards early"; ?early=1 brings every blank in.
//   ?seed=rc3-draft1#/deck/bio/add  an Add card draft with one blank and Extra ("Save card", Extra (optional), the line
//                               in the boxes' place; desktop keeps their height).
//   ?seed=rc3-draft2#/deck/bio/add  a draft with two blanks ("Save 2 cards"); Preview shows 2 cards.
//   ?seed=rc3-draft3#/deck/bio/add  a draft with three blanks and Extra: Preview shows "3 cards, one for each blank."
//   ?seed=rc3-draft0#/deck/bio/add  a Basic draft ("Mitochondria make ATP"): Make blank with nothing selected shows
//                               the key's line.
//   ?seed=rc3-bad#/deck/bio/add a draft with an unclosed blank: Save card shows "Not saved: a blank isn't closed…".
// R-H every screen leads to the next step (B-H1, mockups/r-h-plan.md §5):
//   ?seed=rh-add#/deck/bio/add  Biology with no cards: save three cards and "Review 3 cards" shows beside "Saved." (§5.1)
//   ?seed=rh-add-long#/deck/bio/add  the same deck with an 80-character name (the saved line wraps at 360px, 390×470)
//   ?seed=rh-continue-wait#/    a Biology session that began 10 minutes ago: 2 cards rated Good, 1 rated Again 30 s ago
//                               (back in 30 s) and 1 new card left, plus Chemistry's 2 new cards: "Continue Biology",
//                               "2 cards left", "3 reviewed so far. Under a minute, with a short wait." (§5.2)
//   ?seed=rh-continue-waitonly#/  the same session with no card due, only the one back in 30 s: "1 card left"
//   ?seed=rh-lists#/deck/bio/stats/young?days=7  AP Bio unit 4, every list's next step (§5.3): Young 9 (2 due now; a
//                               10th set aside): "Practice 7 cards" and "2 of these are due now, so practice leaves them
//                               out."; Mature 3, none due (/mature: "Practice 3 cards"); Learning 2 (one due, one back
//                               in 30 s); Relearning 2 (due); New 3; Missed last time (/missed): the 4 Learning and
//                               Relearning cards, "3 of these are due now." and "These come back in Review."
//                               /young/practice for the round ("Practice, 7 left" / "Young cards").
//   ?seed=rh-missed2#/deck/bio/stats/missed?days=7  Biology's 2 cards answered Again 5 and 4 minutes ago, both due
//                               (R-H pass 2, D196(4)): "These come back in Review." and "Both are due now."
//   ?seed=rh-missed1#/deck/bio/stats/missed?days=7  the same with one card: "It comes back in Review." / "It's due now."
//   Progress (§5.4): ?seed=history#/progress ("Where your cards are now" with 4 decks), ?seed=stages5#/progress.
//   ?seed=v1#/                  a real version 1 database (3 decks, 30 cards, 120 reviews, a test, a goal),
//                               written with plain IndexedDB before the app opens it, so the open runs the real
//                               upgrade. The version 1 records are kept in sessionStorage 'nigiri:v1-fixture'
//                               (JSON, dates as {"$d": …}) to compare with what the upgrade wrote.
import { Rating } from 'ts-fsrs';
import { markUpdated } from '../app/updated';
import { blankNumbers, slotOf } from '../lib/cloze';
import type { Card, Deck, DeckColour, NigiriDb, Note, Review, Test } from '../lib/db';
import { DEFAULT_SETTINGS } from '../lib/db';
import { DRAFT_KEY, type Draft } from '../lib/draft';
import { newId } from '../lib/ids';
import { PASTE_KEY, type PasteDraft } from '../lib/pasteDraft';
import { parseList } from '../lib/pasteList';
import { createScheduler, newCardFields, reviewCard, type Grade, type Scheduler } from '../lib/scheduler';
import { SESSION_KEY, type SessionRecord } from '../lib/session';
import { isTheme, saveTheme } from '../lib/theme';
import { RANK_STARTS, levelOf, xpOf, xpToReach } from '../lib/xp';
import { addDaysToKey, localDayKey, startOfLocalDay, startOfLocalDayOffset } from '../lib/time';
import { V1_STORE_SPECS, buildV1Fixture, toWire, writeRawV1 } from './v1fixture';

const H = 3_600_000;
const D = 24 * H;

const BIO: [string, string][] = [
  ['What does the electron transport chain do?', "It passes electrons along the inner membrane of the mitochondria and pumps H+ out. That build-up powers ATP synthase, which makes most of the cell's ATP."],
  ['Osmosis', 'Water moving across a membrane toward the side with more dissolved stuff'],
  ['Where does glycolysis happen?', 'In the cytoplasm'],
  ['ATP synthase', 'The enzyme that makes ATP as H+ flows back through it'],
  ['Krebs cycle output per glucose', '2 ATP, 6 NADH, 2 FADH2, 4 CO2'],
  ['Mitochondrial matrix', 'The space inside the inner membrane, where the Krebs cycle runs'],
  ['Fermentation', 'Makes ATP without oxygen by recycling NAD+'],
  ['Chemiosmosis', 'Using an H+ gradient across a membrane to make ATP'],
  ['NADH', 'Carries electrons to the electron transport chain'],
  ['Final electron acceptor', 'Oxygen, which becomes water'],
  ['Substrate-level phosphorylation', 'Making ATP directly from a reaction, as in glycolysis'],
  ['Cristae', 'The folds of the inner membrane'],
];
const HIST: [string, string][] = [
  ['Missouri Compromise', 'Missouri joined as a slave state and Maine as a free one, 1820'],
  ['Monroe Doctrine', 'Europe stays out of the Americas, 1823'],
  ['Erie Canal', 'Linked the Great Lakes to New York City, 1825'],
  ['Indian Removal Act', '1830 law forcing tribes west of the Mississippi'],
  ['Nullification Crisis', 'South Carolina tried to cancel a federal tariff, 1832'],
  ['Trail of Tears', 'Forced removal of the Cherokee, 1838'],
  ['Seneca Falls', "First women's rights convention, 1848"],
  ['Manifest Destiny', 'The belief that the US should spread across the continent'],
  ['Corrupt Bargain', 'The 1824 deal that made John Quincy Adams president'],
  ['Spoils system', 'Giving government jobs to supporters'],
  ['Tariff of Abominations', 'The 1828 tariff the South hated'],
  ['Second Great Awakening', 'A wave of religious revival in the early 1800s'],
  ['Lowell mills', 'Textile factories that hired young women'],
  ['Cotton gin', "Whitney's machine that made cotton farming pay, 1793"],
  ['Market Revolution', 'The shift to buying and selling goods over long distances'],
  ['Whig Party', 'Formed against Andrew Jackson in the 1830s'],
  ['Bank War', "Jackson's fight to close the Second Bank of the United States"],
  ['Specie Circular', 'Land had to be bought with gold or silver, 1836'],
  ['Panic of 1837', 'A depression after the bank war and land speculation'],
  ['Texas annexation', 'Texas joined the US in 1845'],
  ['Mexican-American War', '1846 to 1848, ending with the Mexican Cession'],
  ['Wilmot Proviso', 'A failed plan to ban slavery in land won from Mexico'],
  ['Compromise of 1850', 'California free, a stronger Fugitive Slave Act'],
  ['Fugitive Slave Act', 'Made northerners help return people who escaped slavery'],
  ['Kansas-Nebraska Act', 'Let settlers vote on slavery, 1854'],
  ['Bleeding Kansas', 'Violence over whether Kansas would allow slavery'],
  ['Dred Scott decision', 'The 1857 ruling that enslaved people were not citizens'],
  ['Lincoln-Douglas debates', 'Illinois Senate debates over slavery, 1858'],
  ['John Brown', 'Led the raid on Harpers Ferry, 1859'],
  ['Free Soil Party', 'Opposed slavery spreading west'],
  ['Know-Nothings', 'A party against immigrants in the 1850s'],
  ['Gadsden Purchase', 'Land bought from Mexico for a southern railroad, 1853'],
  ['Oregon Trail', 'The overland route settlers took to the Pacific Northwest'],
  ['Gold Rush', 'The 1849 rush of settlers to California'],
  ['Underground Railroad', 'Routes and safe houses for people escaping slavery'],
];
const GATSBY: [string, string][] = [
  ['Supercilious', 'Behaving as if you are better than others'],
  ['Languid', 'Slow and relaxed, without energy'],
  ['Ostentatious', 'Showy, meant to impress'],
  ['Meretricious', 'Attractive on the surface but of little value'],
  ['Florid', 'Too elaborate; also red-faced'],
  ['Laconic', 'Using very few words'],
  ['Vacuous', 'Showing no thought or intelligence'],
  ['Elusive', 'Hard to catch or pin down'],
];

const CHEM: [string, string][] = [
  ['Mole', 'The amount of a substance with 6.02 × 10²³ particles'],
  ['Avogadro number', '6.02 × 10²³ particles in one mole'],
];

/** R-B: Biology's 12 cards with the same-question material ("What is osmosis?", "**Osmosis**"). */
const RB_BIO: [string, string][] = [
  ['What is osmosis?', 'Water moving across a membrane toward the side with more dissolved stuff'],
  ['**Osmosis**', 'Water moving across a membrane'],
  ...BIO.slice(2, 12),
];

/**
 * R-B: a 40-line list that checks as "40 lines: 34 ready, 4 need a fix, 2 duplicates." The fixes: no dash,
 * several dashes, several tabs, an empty back. The duplicates: "Osmosis" (Biology has "**Osmosis**") and a
 * second "Mitosis" with different capitals ("Twice in this list").
 */
const RB_PASTE = [
  'mitosis - cell division into two identical cells',
  'Golgi apparatus - packages proteins - ships them out',
  'Osmosis - water moving across a membrane',
  'Photosynthesis',
  '- diffusion - particles spreading from high to low concentration',
  'Lysosome\tbreaks down waste\tin animal cells',
  'Ribosome\t',
  '• cytoplasm - the jelly that fills the cell',
  'Mitosis - the cell splits in two',
  'meiosis - cell division that makes four sex cells',
  'active transport - moving particles against the gradient, using ATP',
  'nucleus\tholds the cell\'s DNA',
  'chloroplast – where photosynthesis happens',
  'vacuole — stores water and food',
  'cell wall - a stiff layer outside a plant cell\'s membrane',
  'enzyme - a protein that speeds up a reaction',
  'substrate - what an enzyme acts on',
  'active site - where the substrate fits',
  'denature - when heat changes an enzyme\'s shape for good',
  'catalyst - speeds up a reaction without being used up',
  'trait - a feature passed on in genes',
  'allele - one version of a gene',
  'genotype - the alleles an organism has',
  'phenotype - the traits you can see',
  'dominant - an allele that shows when there is one copy',
  'recessive - an allele that shows only with two copies',
  'homozygous - two of the same allele',
  'heterozygous - two different alleles',
  'chromosome - a long strand of DNA',
  'gene - a section of DNA that codes for a protein',
  'DNA - the molecule that carries the genetic code',
  'mutation - a change in the DNA',
  'natural selection - better-suited organisms survive and reproduce',
  'adaptation - a trait that helps an organism survive',
  'habitat - where an organism lives',
  'ecosystem - living things and their surroundings',
  'producer - makes its own food, usually by photosynthesis',
  'consumer - eats other organisms',
  'decomposer - breaks down dead matter',
  'well-known term - a hyphen inside a word never splits',
].join('\n');

/** R-B: the rb decks. Biology: 9 studied (none due), 3 new; Chemistry 3, one of them "Osmosis". */
function rbDecks(w: Writer, bioName = 'Biology') {
  const bio = w.deck('bio', bioName, 'green', 20 * D);
  RB_BIO.forEach((c, i) => {
    if (i < 9) w.card(bio, c, 19 * D - i * 1000, good(1 * D));
    else w.card(bio, c, 19 * D - i * 1000);
  });
  const chem = w.deck('chem', 'Chemistry', 'yellow', 10 * D);
  [...CHEM, ['Osmosis', 'Solvent moving through a semipermeable membrane'] as [string, string]].forEach((c, i) => w.card(chem, c, 9 * D - i * 1000));
  return { bio, chem };
}

type Plan = { grade: Grade; ago: number }[];

class Writer {
  decks: Deck[] = [];
  notes: Note[] = [];
  cards: Card[] = [];
  reviews: Review[] = [];
  tests: Test[] = [];
  minutesPerDay = DEFAULT_SETTINGS.minutesPerDay;
  constructor(
    private s: Scheduler,
    readonly now: number,
  ) {}

  deck(id: string, name: string, colour: DeckColour, createdAgo: number): Deck {
    const deck = { id, name, colour, createdAt: new Date(this.now - createdAgo) };
    this.decks.push(deck);
    return deck;
  }

  /** A test `days` calendar days from today (0 = today). */
  test(deck: Deck, days: number) {
    this.tests.push({ deckId: deck.id, date: addDaysToKey(localDayKey(new Date(this.now)), days) });
  }

  /**
   * A written card (a Basic note and its forward card, R-C1) made `createdAgo` ms ago, rated as planned (each
   * `ago` is ms before now). `origin: 'paste'` marks the note as pasted.
   */
  card(deck: Deck, [front, back]: [string, string], createdAgo: number, plan: Plan = [], origin?: 'paste'): Card {
    const id = newId();
    const createdAt = new Date(this.now - createdAgo);
    this.notes.push({ id, deckId: deck.id, kind: 'basic', front, back, createdAt, ...(origin ? { origin } : {}) });
    return this.rated({ ...newCardFields(this.s, id, createdAt), id, deckId: deck.id, noteId: id, slot: 'fwd', createdAt }, plan);
  }

  /**
   * R-C1: the reverse card of `fwd`'s note (the note becomes Both directions), made `createdAgo` ms ago (a
   * reverse card saved with its forward card is made 1 ms after it), rated as planned.
   */
  reverse(fwd: Card, createdAgo: number, plan: Plan = []): Card {
    const note = this.notes.find((n) => n.id === fwd.noteId)!;
    note.kind = 'reverse';
    const id = newId();
    const createdAt = new Date(this.now - createdAgo);
    return this.rated({ ...newCardFields(this.s, id, createdAt), id, deckId: fwd.deckId, noteId: note.id, slot: 'rev', createdAt }, plan);
  }

  /**
   * R-C3: a Cloze note (its front's blanks) and one card per blank in number order, made `createdAgo` ms ago (each
   * 1 ms after the one before, as saveCards makes them), each rated as `plans` says by its number.
   */
  cloze(deck: Deck, front: string, extra: string, createdAgo: number, plans: Record<number, Plan> = {}): Card[] {
    const id = newId();
    const numbers = blankNumbers(front);
    const base = this.now - createdAgo;
    const made = numbers.map((num, i) => {
      const cardId = i === 0 ? id : newId();
      const createdAt = new Date(base - (numbers.length - 1 - i));
      return this.rated({ ...newCardFields(this.s, cardId, createdAt), id: cardId, deckId: deck.id, noteId: id, slot: slotOf(num), createdAt }, plans[num] ?? []);
    });
    this.notes.push({ id, deckId: deck.id, kind: 'cloze', front, back: extra, createdAt: made[0].createdAt });
    return made;
  }

  /** R-C2: the card's note answers by typing (Type the answer), with its Also accept lists if given. */
  typed(card: Card, accept: { back?: string[]; front?: string[] } = {}): Card {
    const note = this.notes.find((n) => n.id === card.noteId)!;
    note.answerMode = 'type';
    if (accept.back) note.acceptBack = accept.back;
    if (accept.front) note.acceptFront = accept.front;
    return card;
  }

  private rated(start: Card, plan: Plan): Card {
    let card = start;
    for (const { grade, ago } of plan) {
      const { card: sched, revlog } = reviewCard(this.s, card, grade, new Date(this.now - ago));
      this.reviews.push({ ...revlog, id: newId(), cardId: card.id, deckId: card.deckId });
      card = { ...card, ...sched };
    }
    this.cards.push(card);
    return card;
  }

  /**
   * A Mature card (R-D1; was D74's Solid): Good `ago` ms ago, then Good again at the moment it came due, which
   * gives a gap of about 26 days (scheduledDays ≥ 21), so with `ago` 30 days it's due just after now.
   */
  cardMature(deck: Deck, text: [string, string], ago: number): Card {
    const first = this.card(deck, text, ago + D, [{ grade: Rating.Good, ago }]);
    const at = first.dueAt;
    const { card: sched, revlog } = reviewCard(this.s, first, Rating.Good, at);
    this.reviews.push({ ...revlog, id: newId(), cardId: first.id, deckId: deck.id });
    const mature = { ...first, ...sched };
    this.cards[this.cards.indexOf(first)] = mature;
    return mature;
  }

  xp() {
    return xpOf(this.cards, this.reviews, this.notes).total;
  }

  /** R-A: rates a card already written, `ago` ms before now, as a review would. */
  rate(card: Card, grade: Grade, ago: number): Card {
    const i = this.cards.findIndex((c) => c.id === card.id);
    const cur = this.cards[i];
    const { card: sched, revlog } = reviewCard(this.s, cur, grade, new Date(this.now - ago));
    this.reviews.push({ ...revlog, id: newId(), cardId: cur.id, deckId: cur.deckId });
    const next = { ...cur, ...sched };
    this.cards[i] = next;
    return next;
  }

  /** R-D1: rates a card already written `grade` at the moment it came due (as cardMature's second Good). */
  rateAtDue(card: Card, grade: Grade): Card {
    const i = this.cards.findIndex((c) => c.id === card.id);
    const cur = this.cards[i];
    const { card: sched, revlog } = reviewCard(this.s, cur, grade, cur.dueAt);
    this.reviews.push({ ...revlog, id: newId(), cardId: cur.id, deckId: cur.deckId });
    const next = { ...cur, ...sched };
    this.cards[i] = next;
    return next;
  }

  /** R-A: sets a card's marks (set aside, flagged), as the saves would. */
  mark(card: Card, marks: Pick<Card, 'suspendedAt' | 'flaggedAt' | 'suspendedSpans'>): Card {
    const i = this.cards.findIndex((c) => c.id === card.id);
    const next = { ...this.cards[i], ...marks };
    this.cards[i] = next;
    return next;
  }

  /** A card rated Good once, timed so it comes due exactly `dueIn` ms from now. */
  cardDueIn(deck: Deck, text: [string, string], createdAgo: number, dueIn: number): Card {
    // Good on a new card always waits the same time (the first review has no history), so measure it.
    // (ts-fsrs refuses the epoch itself as a date, so the probe runs a month back.)
    const t0 = new Date(this.now - 30 * D);
    const probe = newCardFields(this.s, 'probe', t0);
    const wait = reviewCard(this.s, probe, Rating.Good, t0).card.dueAt.getTime() - t0.getTime();
    return this.card(deck, text, createdAgo, [{ grade: Rating.Good, ago: wait - dueIn }]);
  }

  async write(db: NigiriDb) {
    await db.transaction('rw', [db.decks, db.notes, db.cards, db.reviews, db.tests, db.settings], async () => {
      await Promise.all([db.decks.clear(), db.notes.clear(), db.cards.clear(), db.reviews.clear(), db.tests.clear(), db.settings.clear()]);
      await db.settings.add({ ...DEFAULT_SETTINGS, minutesPerDay: this.minutesPerDay });
      await db.decks.bulkAdd(this.decks);
      await db.notes.bulkAdd(this.notes);
      await db.cards.bulkAdd(this.cards);
      await db.reviews.bulkAdd(this.reviews);
      await db.tests.bulkAdd(this.tests);
    });
  }
}

const good = (ago: number): Plan => [{ grade: Rating.Good, ago }];
const easy = (ago: number): Plan => [{ grade: Rating.Easy, ago }];

/** Three decks, 18 cards due: "Review 18 cards", "About 6 minutes." (mockups/home.html). */
function threeDecks(w: Writer, mode: 'due' | 'clear') {
  const bio = w.deck('bio', 'AP Bio unit 4', 'green', 20 * D);
  const hist = w.deck('hist', 'US History unit 2', 'purple', 14 * D);
  const gatsby = w.deck('gatsby', 'Gatsby vocab', 'orange', 3 * D);
  // Good on a new card waits about 4.78 days, so a Good 5 days ago is due now; a Good 1 day ago isn't.
  const dueAgo = mode === 'clear' ? 1 * D : 5 * D;
  BIO.forEach((c, i) => {
    if (i < 6) w.card(bio, c, 19 * D, good(dueAgo));
    else if (i < 10 || mode === 'clear') w.card(bio, c, 19 * D, good(1 * D));
    else w.card(bio, c, 19 * D - i * 1000); // new
  });
  HIST.slice(0, 10).forEach((c, i) => {
    if (i < 4) w.card(hist, c, 13 * D, good(dueAgo));
    else if (i < 8) w.card(hist, c, 13 * D, good(mode === 'clear' ? 1 * D : 2 * D));
    else if (mode === 'clear') w.card(hist, c, 13 * D, good(1 * D));
    else w.card(hist, c, 13 * D - i * 1000);
  });
  GATSBY.forEach((c, i) => {
    if (i < 4 && mode !== 'clear') w.card(gatsby, c, 3 * D - i * 1000);
    else w.card(gatsby, c, 3 * D - i * 1000, good(1 * D));
  });
  return { bio, hist, gatsby };
}

/** US History with all 35 cards: `studied` of them reviewed (6 of those due now), the rest new. */
function histDeck(w: Writer, studied: number) {
  const hist = w.deck('hist', 'US History unit 2', 'purple', 14 * D);
  HIST.forEach((c, i) => {
    if (i >= studied) w.card(hist, c, 13 * D - i * 1000);
    else w.card(hist, c, 13 * D - i * 1000, good(i < 6 ? 5 * D : 1 * D));
  });
  return hist;
}

/** AP Bio with 12 cards: `studied` reviewed (none due), the rest new. */
function bioDeck(w: Writer, studied: number) {
  const bio = w.deck('bio', 'AP Bio unit 4', 'green', 20 * D);
  BIO.forEach((c, i) => {
    if (i >= studied) w.card(bio, c, 19 * D - i * 1000);
    else w.card(bio, c, 19 * D - i * 1000, good(1 * D));
  });
  return bio;
}

function gatsbyDeck(w: Writer) {
  const gatsby = w.deck('gatsby', 'Gatsby vocab', 'orange', 3 * D);
  GATSBY.forEach((c, i) => w.card(gatsby, c, 3 * D - i * 1000, i < 4 ? good(5 * D) : good(1 * D)));
  return gatsby;
}

const LONG_NAME = 'Advanced Placement United States History unit 2 review set A';
/** v3 A-1: exactly 80 characters. */
const LONG_80 = 'AP Biology unit 4 review: cellular respiration, photosynthesis, the Krebs cycle.';
const DECK_NAMES: [string, DeckColour][] = [
  ['Chem unit 1', 'yellow'],
  ['Chem unit 2', 'yellow'],
  ['Spanish verbs', 'blue'],
  ['Spanish food words', 'blue'],
  ['Geometry proofs', 'pink'],
  ['Physics formulas', 'green'],
  ['Gatsby vocab', 'orange'],
  ['World capitals', 'purple'],
  ['AP Bio unit 4', 'green'],
  ['US History unit 2', 'purple'],
  ['French irregulars', 'pink'],
  ['Music theory terms', 'orange'],
];

/**
 * R-C1 (plan §9): Biology with 9 written cards, 14 cards. Both directions on 5 of them. Due now: only the
 * forward card of "Osmosis" (both its cards new; the reverse card rests behind it). Everything else comes due
 * from 2 days on. "Krebs cycle" has a reverse card with 6 reviews; "Cristae"'s reverse card is set aside;
 * "NADH" (basic) is flagged.
 */
function rc1Biology(w: Writer, bio: Deck) {
  const day = (n: number) => n * D;
  // Osmosis: both new, made today: the forward card is due now, its reverse card rests.
  const osmosis = w.card(bio, BIO[1], 2 * H);
  w.reverse(osmosis, 2 * H - 1);
  // Krebs cycle: forward card reviewed 3 times, reverse card 6 times, never on the same day; both due later.
  const krebs = w.card(bio, BIO[4], day(35), [
    { grade: Rating.Good, ago: day(34) },
    { grade: Rating.Good, ago: day(27) },
    { grade: Rating.Good, ago: day(13) },
  ]);
  w.reverse(krebs, day(35) - 1, [
    { grade: Rating.Good, ago: day(33) },
    { grade: Rating.Hard, ago: day(29) },
    { grade: Rating.Good, ago: day(24) },
    { grade: Rating.Good, ago: day(18) },
    { grade: Rating.Good, ago: day(9) },
    { grade: Rating.Easy, ago: day(3) },
  ]);
  // Cristae: the reverse card set aside two days ago ("1 set aside").
  const cristae = w.card(bio, BIO[11], day(12), good(day(1)));
  const cristaeRev = w.reverse(cristae, day(12) - 1, good(day(4)));
  w.mark(cristaeRev, { suspendedAt: new Date(w.now - day(2)), flaggedAt: null, suspendedSpans: [] });
  // Two more with Both directions, studied, due later.
  for (const [i, text] of [BIO[2], BIO[3]].entries()) {
    const f = w.card(bio, text, day(10) - i * 1000, good(day(1)));
    w.reverse(f, day(10) - i * 1000 - 1, good(day(2)));
  }
  // Four basic cards, studied, due later; NADH flagged yesterday.
  [BIO[6], BIO[7], BIO[8], BIO[9]].forEach((c, i) => {
    const card = w.card(bio, c, day(8) - i * 1000, good(day(1)));
    if (c === BIO[8]) w.mark(card, { suspendedAt: null, flaggedAt: new Date(w.now - day(1)), suspendedSpans: [] });
  });
}

/** R-C3 §11.10's Cloze fronts. */
const RC3_THREE = 'The {{c1::mitochondria}} turns {{c2::glucose}} and oxygen into {{c3::ATP}}.';
const RC3_EXTRA = 'Cellular respiration, AP Bio unit 4';
const RC3_LIST = 'The three stages of cellular respiration:\n- {{c1::Glycolysis}}, in the cytoplasm\n- The Krebs cycle, in the matrix\n- The electron transport chain';
const RC3_LONG =
  'During oxidative phosphorylation, the electron transport chain in the inner mitochondrial membrane pumps hydrogen ions into the intermembrane space, and as they flow back through {{c1::ATP synthase}} the cell makes most of its ATP, with {{c2::oxygen}} as the final electron acceptor.';
const RC3_ONE = 'Plants make sugar by {{c1::photosynthesis}}.';

/**
 * R-C3: Biology with the six §11.10 cards, all new. `first` is written first (so it's first in the review): the
 * 3-blank card, the list item or the long sentence.
 */
function rc3Biology(w: Writer, bio: Deck, first: 'three' | 'list' | 'long') {
  const order: ('three' | 'list' | 'long')[] = [first, ...(['three', 'list', 'long'] as const).filter((x) => x !== first)];
  order.forEach((which, i) => {
    const ago = 3 * H - i * 1000;
    if (which === 'three') w.cloze(bio, RC3_THREE, RC3_EXTRA, ago);
    else if (which === 'list') w.cloze(bio, RC3_LIST, '', ago);
    else w.cloze(bio, RC3_LONG, 'Oxidative phosphorylation', ago);
  });
  w.cloze(bio, RC3_ONE, '', 3 * H - 4000);
  w.card(bio, BIO[1], 3 * H - 5000);
  const rev = w.card(bio, BIO[3], 3 * H - 6000);
  w.reverse(rev, 3 * H - 6000 - 1);
}

/**
 * Dev only (?seed=v1, called by startup.ts before the database opens): deletes 'nigiri' and writes a real
 * version 1 database with plain IndexedDB, then drops ?seed from the address. Everything else on this device
 * (onboarded flag, drafts, session) is cleared like the other seeds.
 */
export async function seedV1(): Promise<void> {
  const s = await createScheduler();
  const wire = toWire(buildV1Fixture(s, Date.now()));
  await writeRawV1({ name: 'nigiri', wire, stores: { ...V1_STORE_SPECS } });
  try {
    sessionStorage.setItem('nigiri:v1-fixture', JSON.stringify(wire));
    localStorage.setItem('nigiri-onboarded', '1');
    localStorage.removeItem(DRAFT_KEY);
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(PASTE_KEY);
  } catch {
    // storage blocked: the fixture is still written
  }
  const url = new URL(location.href);
  url.searchParams.delete('seed');
  history.replaceState(null, '', url.pathname + url.search + url.hash);
}

/** Dev only: ?theme=midnight (or snow, mist, cream) picks a theme for screenshots, as Settings would. */
export function themeFromUrl(): void {
  const url = new URL(location.href);
  const theme = url.searchParams.get('theme');
  if (!theme) return;
  if (isTheme(theme)) saveTheme(theme);
  url.searchParams.delete('theme');
  history.replaceState(null, '', url.pathname + url.search + url.hash);
}

/**
 * Dev only: ?goal=100 (or 50, 200, 300, none) and ?subjects=Biology,German set the daily goal and the
 * onboarding subjects, after any seed, for screenshots of Today's ring, Settings and New deck.
 */
export async function goalFromUrl(db: NigiriDb): Promise<void> {
  const url = new URL(location.href);
  const goal = url.searchParams.get('goal');
  const subjects = url.searchParams.get('subjects');
  if (goal === null && subjects === null) return;
  const patch: { dailyGoalXp?: 50 | 100 | 200 | 300 | null; subjects?: string[] } = {};
  if (goal !== null) patch.dailyGoalXp = goal === 'none' ? null : (Number(goal) as 50 | 100 | 200 | 300);
  if (subjects !== null) patch.subjects = subjects.split(',').map((x) => x.trim()).filter(Boolean);
  await db.settings.update('settings', patch);
  url.searchParams.delete('goal');
  url.searchParams.delete('subjects');
  history.replaceState(null, '', url.pathname + url.search + url.hash);
}

export async function seedFromUrl(db: NigiriDb, s: Scheduler): Promise<void> {
  const url = new URL(location.href);
  const name = url.searchParams.get('seed');
  if (!name) return;
  const now = Date.now();
  const w = new Writer(s, now);
  /** A seed's Add card draft, written after the usual draft clear below. */
  let draft: (Omit<Draft, 'id'> & { id?: string }) | null = null;
  /** R-B: a seed's Paste a list draft. */
  let paste: PasteDraft | null = null;
  /** R-A: a seed's session in progress, written after the usual session clear below. */
  let session: SessionRecord | null = null;
  let onboarded = true;
  /** R-C1: rc1-old shows the reload screen once the seed is written. */
  let showReload = false;
  switch (name) {
    case 'rc3':
    case 'rc3-list':
    case 'rc3-long': {
      const bio = w.deck('bio', 'Biology', 'green', 20 * D);
      rc3Biology(w, bio, name === 'rc3-list' ? 'list' : name === 'rc3-long' ? 'long' : 'three');
      break;
    }
    case 'rc3-reviewed': {
      const bio = w.deck('bio', 'Biology', 'green', 60 * D);
      // c1 and c2 studied once; c3 ("ATP") six times, on days its siblings weren't; c2 set aside two days ago.
      const [, c2] = w.cloze(bio, RC3_THREE, RC3_EXTRA, 50 * D, {
        1: good(48 * D),
        2: good(47 * D),
        3: [
          { grade: Rating.Good, ago: 46 * D },
          { grade: Rating.Good, ago: 40 * D },
          { grade: Rating.Hard, ago: 33 * D },
          { grade: Rating.Good, ago: 25 * D },
          { grade: Rating.Good, ago: 14 * D },
          { grade: Rating.Easy, ago: 3 * D },
        ],
      });
      w.mark(c2, { suspendedAt: new Date(w.now - 2 * D), flaggedAt: null, suspendedSpans: [] });
      // A second Cloze card with all three set aside: "Bring 3 cards back".
      const krebs = w.cloze(bio, 'The {{c1::Krebs cycle}} runs in the {{c2::matrix}} and gives off {{c3::CO2}}.', '', 30 * D);
      for (const c of krebs) w.mark(c, { suspendedAt: new Date(w.now - D), flaggedAt: null, suspendedSpans: [] });
      w.card(bio, BIO[1], 20 * D, good(1 * D));
      break;
    }
    case 'rc3-test': {
      const bio = w.deck('bio', 'Biology', 'green', 20 * D);
      w.cloze(bio, 'Cellular respiration: {{c1::glycolysis}} makes {{c2::pyruvate}}, the {{c3::Krebs cycle}} makes {{c4::NADH}}, and the chain makes {{c5::ATP}}.', '', 2 * H);
      w.test(bio, 2);
      break;
    }
    case 'rc3-early': {
      const bio = w.deck('bio', 'Biology', 'green', 20 * D);
      w.cloze(bio, RC3_THREE, RC3_EXTRA, 3 * H);
      w.cloze(bio, 'The {{c1::Krebs cycle}} runs in the {{c2::matrix}}.', '', 3 * H - 1000);
      w.cloze(bio, '{{c1::Glycolysis}} splits {{c2::glucose}} into two {{c3::pyruvate}} and makes {{c4::2 ATP}}.', '', 3 * H - 2000);
      w.test(bio, 5);
      break;
    }
    case 'rc3-draft0':
    case 'rc3-draft1':
    case 'rc3-draft2':
    case 'rc3-draft3':
    case 'rc3-bad': {
      const bio = w.deck('bio', 'Biology', 'green', 20 * D);
      BIO.slice(2, 5).forEach((c, i) => w.card(bio, c, 2 * D - i * 1000, good(1 * D)));
      const fronts = {
        'rc3-draft0': ['Mitochondria make ATP', ''],
        'rc3-draft1': ['{{c1::Mitochondria}} make ATP', 'From cell biology'],
        'rc3-draft2': ['{{c1::Mitochondria}} make {{c2::ATP}}', ''],
        'rc3-draft3': [RC3_THREE, RC3_EXTRA],
        'rc3-bad': ['{{c1::Mitochondria make ATP', ''],
      } as const;
      const [front, back] = fronts[name];
      draft = { id: newId(), deckId: 'bio', front, back };
      break;
    }
    case 'rc2':
    case 'rc2-long': {
      const es = w.deck('spanish', 'Spanish', 'blue', 10 * D);
      if (name === 'rc2-long') {
        w.typed(w.card(es, ["Your host asks if you'd like more paella, and you would. What one word do you answer with, accent included?", 'sí'], 2 * H));
      } else {
        w.typed(w.card(es, ['yes', 'sí'], 2 * H));
        w.typed(w.card(es, ["Spain's capital", 'Madrid'], 2 * H - 1000));
        w.card(es, ['Thank you', 'Gracias'], 2 * H - 2000);
      }
      break;
    }
    case 'rc2-math': {
      const alg = w.deck('alg', 'Algebra 1', 'pink', 10 * D);
      w.typed(w.card(alg, ['Factor 2x + 2', '2(x+1)'], 2 * H), { back: ['2(x + 1)'] });
      w.typed(w.card(alg, ['Solve 3x = 12', 'x = 4'], 2 * H - 1000), { back: ['4'] });
      break;
    }
    case 'rc2-list': {
      const bio = w.deck('bio', 'Biology', 'green', 10 * D);
      w.typed(w.card(bio, ['Name the three stages of cellular respiration, in order', '- Glycolysis\n- Krebs cycle\n- Electron transport chain'], 2 * H));
      break;
    }
    case 'rc2-rev': {
      const es = w.deck('spanish', 'Spanish', 'blue', 10 * D);
      // The forward card was studied yesterday (Good, not due for days); its reverse card is new and due today.
      const fwd = w.card(es, ['la manzana', 'the apple'], 3 * D, good(1 * D));
      w.reverse(fwd, 3 * D - 1);
      w.typed(fwd, { front: ['manzana'] });
      break;
    }
    case 'rc2-draft': {
      w.deck('spanish', 'Spanish', 'blue', 10 * D);
      draft = { id: newId(), deckId: 'spanish', front: 'yes', back: 'sí', both: true, type: true, acceptBack: ['si'], acceptFront: ['yeah'] };
      break;
    }
    case 'rc2-draft12': {
      w.deck('alg', 'Algebra 1', 'pink', 10 * D);
      const lines = ['2(x + 1)', '2 (x+1)', '(x+1)2', '(x + 1)2', '2(1+x)', '2(1 + x)', '(1+x)2', '(1 + x)2', '2*(x+1)', '2·(x+1)', '2 * (x + 1)', '2·(x + 1)'];
      draft = { id: newId(), deckId: 'alg', front: 'Factor 2x + 2', back: '2(x+1)', type: true, acceptBack: lines };
      break;
    }
    case 'rc1': {
      const bio = w.deck('bio', 'Biology', 'green', 40 * D);
      rc1Biology(w, bio);
      break;
    }
    case 'rc1-rev':
    case 'rc1-long': {
      const long = name === 'rc1-long';
      const bio = w.deck('bio', long ? 'AP Biology unit 4: cellular respiration' : 'Biology', 'green', 20 * D);
      // The forward card was studied yesterday (Good, not due for days); its reverse card is new, so it's due
      // today and nothing of its note was reviewed today: it shows, with "Reverse card" in the band.
      const text: [string, string] = long
        ? ['What does glycolysis make from one glucose?', '- 2 pyruvate\n- 2 ATP (net)\n- 2 NADH']
        : ['Osmosis', 'Water moving across a membrane toward the side with more dissolved stuff'];
      const fwd = w.card(bio, text, 3 * D, good(1 * D));
      w.reverse(fwd, 3 * D - 1);
      // Two basic cards, studied and not due, so the reverse card is the one card due (and Practice has 4).
      BIO.slice(2, 4).forEach((c, i) => w.card(bio, c, 2 * D - i * 1000, good(1 * D)));
      break;
    }
    case 'rc1-paste': {
      rbDecks(w);
      const { rows } = parseList(RB_PASTE);
      for (const i of [0, 9, 10]) rows[i] = { ...rows[i], ticked: true };
      paste = { v: 1, deckId: 'bio', step: 'rows', rows, more: null, both: true };
      break;
    }
    case 'rc1-old': {
      rbDecks(w);
      showReload = true;
      break;
    }
    case 'rc1-testday':
    case 'rc1-daybefore': {
      const bio = w.deck('bio', 'Biology', 'green', 20 * D);
      // Three Both directions cards, all new, made yesterday (each reverse card 1 ms after its forward card).
      [BIO[1], BIO[3], BIO[11]].forEach((text, i) => w.reverse(w.card(bio, text, D - i * 1000), D - i * 1000 - 1));
      // Two basic cards, new; four studied, not due.
      [BIO[6], BIO[7]].forEach((text, i) => w.card(bio, text, D - 5000 - i * 1000));
      [BIO[2], BIO[4], BIO[8], BIO[9]].forEach((text, i) => w.card(bio, text, 10 * D - i * 1000, good(1 * D)));
      w.test(bio, name === 'rc1-testday' ? 0 : 1);
      break;
    }
    case 'rb':
    case 'rb-draft':
    case 'rb-dup':
    case 'rb-tip':
    case 'rb-emptyback': {
      rbDecks(w);
      if (name === 'rb-draft') draft = { id: newId(), deckId: 'bio', front: 'What does **mitosis** make?', back: '- **Prophase**: the chromosomes condense\n- Metaphase: they line up in the middle' };
      if (name === 'rb-dup') draft = { id: newId(), deckId: 'bio', front: 'osmosis', back: '' };
      if (name === 'rb-tip') draft = { id: newId(), deckId: 'bio', front: 'What is osmosis? Why does it matter for cells?', back: '' };
      if (name === 'rb-emptyback') draft = { id: newId(), deckId: 'bio', front: 'What does **mitosis** make?', back: '' };
      break;
    }
    case 'rb-long': {
      rbDecks(w, 'AP Biology unit 4: cellular respiration');
      draft = { id: newId(), deckId: 'bio', front: 'osmosis', back: '' };
      break;
    }
    case 'rb-paste':
    case 'rb-paste-ticked': {
      rbDecks(w);
      const { rows } = parseList(RB_PASTE);
      // P3: three ready rows ticked (mitosis, meiosis, active transport).
      if (name === 'rb-paste-ticked') for (const i of [0, 9, 10]) rows[i] = { ...rows[i], ticked: true };
      paste = { v: 1, deckId: 'bio', step: 'rows', rows, more: null };
      break;
    }
    case 'rb-paste-two': {
      rbDecks(w);
      const { rows } = parseList('mitosis - cell division into two identical cells\nmeiosis - cell division that makes four sex cells');
      paste = { v: 1, deckId: 'bio', step: 'rows', rows: rows.map((r) => ({ ...r, ticked: true })), more: null };
      break;
    }
    case 'rb-paste-140': {
      rbDecks(w);
      const text = Array.from({ length: 140 }, (_, i) => `term ${i + 1} - meaning ${i + 1}`).join('\n');
      paste = { v: 1, deckId: 'bio', step: 'text', text };
      break;
    }
    case 'ra':
    case 'ra-flagged': {
      // RA-1 to RA-5: Biology 4 new cards, Chemistry 2 new, nothing else.
      const bio = w.deck('bio', 'Biology', 'green', 3 * D);
      const chem = w.deck('chem', 'Chemistry', 'yellow', 2 * D);
      const first = w.card(bio, BIO[1], 2 * D);
      BIO.slice(2, 5).forEach((c, i) => w.card(bio, c, 2 * D - (i + 1) * 1000));
      CHEM.forEach((c, i) => w.card(chem, c, 1 * D - i * 1000));
      if (name === 'ra-flagged') w.mark(first, { suspendedAt: null, flaggedAt: new Date(now - 1 * H), suspendedSpans: [] });
      break;
    }
    case 'ra-test': {
      // RA-3: 10 new cards, the test in 5 days: today's share is ⌈10 ÷ 5⌉ = 2.
      const bio = w.deck('bio', 'Biology', 'green', 3 * D);
      BIO.slice(1, 11).forEach((c, i) => w.card(bio, c, 2 * D - i * 1000));
      w.test(bio, 5);
      break;
    }
    case 'ra-marks': {
      // P1, P2, F1. Biology: 5 due (Good 5 days ago) and 7 not (Good a day ago); one due card set aside two
      // days ago, one flagged yesterday, one due card set aside and flagged 3 hours ago, so 3 due, 2 set aside.
      const bio = w.deck('bio', 'Biology', 'green', 20 * D);
      const made = BIO.map((c, i) => w.card(bio, c, 19 * D - i * 1000, good(i < 5 ? 5 * D : 1 * D)));
      w.mark(made[1], { suspendedAt: new Date(now - 2 * D), flaggedAt: null, suspendedSpans: [] });
      w.mark(made[7], { suspendedAt: null, flaggedAt: new Date(now - 1 * D), suspendedSpans: [] });
      w.mark(made[3], { suspendedAt: new Date(now - 3 * H), flaggedAt: new Date(now - 3 * H), suspendedSpans: [] });
      // US History: the test in 3 days, 30 of 35 studied; 2 of the 5 new ones set aside.
      const hist = histDeck(w, 30);
      w.test(hist, 3);
      const fresh = w.cards.filter((c) => c.deckId === hist.id && c.reps === 0).slice(0, 2);
      fresh.forEach((c) => w.mark(c, { suspendedAt: new Date(now - 1 * D), flaggedAt: null, suspendedSpans: [] }));
      gatsbyDeck(w);
      break;
    }
    case 'ra-continue':
    case 'ra-continue-all':
    case 'ra-continue-long': {
      // T1, T2: a session that began up to 10 minutes ago today, 8 cards rated Good in it, 12 left.
      const deckName = name === 'ra-continue-long' ? 'AP Biology unit 4: cellular respiration' : 'Biology';
      const bio = w.deck('bio', deckName, 'green', 3 * D);
      const chem = w.deck('chem', 'Chemistry', 'yellow', 2 * D);
      const terms: [string, string][] = [...BIO, ...Array.from({ length: 8 }, (_, i): [string, string] => [`Term ${i + 1}`, `Meaning ${i + 1}`])];
      const made = terms.map((c, i) => w.card(bio, c, 2 * D - i * 1000));
      CHEM.forEach((c, i) => w.card(chem, c, 1 * D - i * 1000));
      const xpBefore = xpOf(w.cards, w.reviews, w.notes);
      const sinceMidnight = now - startOfLocalDay(new Date(now)).getTime();
      const span = Math.max(9_000, Math.min(10 * 60_000, sinceMidnight - 1000));
      made.slice(0, 8).forEach((c, i) => w.rate(c, Rating.Good, span - ((i + 1) * span) / 10));
      session = {
        v: 1,
        scope: name === 'ra-continue-all' ? 'all' : bio.id,
        early: false,
        startedAt: now - span,
        dayKey: localDayKey(new Date(now)),
        current: null,
        skipped: [],
        startXp: xpBefore,
        startGoal: null,
        hadToday: false,
        startUnstudied: [],
      };
      break;
    }
    case 'rh-add':
    case 'rh-add-long': {
      // R-H §5.1: an empty deck for Add card's route to review.
      w.deck('bio', name === 'rh-add' ? 'Biology' : LONG_80, 'green', 1 * D);
      break;
    }
    case 'rh-continue-wait':
    case 'rh-continue-waitonly': {
      // R-H §5.2: a Biology session that began up to 10 minutes ago (never before midnight). A and B rated Good, C rated
      // Again 30 s ago (back in 30 s); rh-continue-wait has a fourth card, new and due, and Chemistry's 2 new cards.
      const bio = w.deck('bio', 'Biology', 'green', 3 * D);
      const made = BIO.slice(0, name === 'rh-continue-wait' ? 4 : 3).map((c, i) => w.card(bio, c, 2 * D - i * 1000));
      if (name === 'rh-continue-wait') {
        const chem = w.deck('chem', 'Chemistry', 'yellow', 2 * D);
        CHEM.forEach((c, i) => w.card(chem, c, 1 * D - i * 1000));
      }
      const xpBefore = xpOf(w.cards, w.reviews, w.notes);
      const sinceMidnight = now - startOfLocalDay(new Date(now)).getTime();
      const span = Math.max(45_000, Math.min(10 * 60_000, sinceMidnight - 1000));
      w.rate(made[0], Rating.Good, Math.round(span * 0.8));
      w.rate(made[1], Rating.Good, Math.round(span * 0.6));
      w.rate(made[2], Rating.Again, 30_000);
      session = {
        v: 1,
        scope: bio.id,
        early: false,
        startedAt: now - span,
        dayKey: localDayKey(new Date(now)),
        current: null,
        skipped: [],
        startXp: xpBefore,
        startGoal: null,
        hadToday: false,
        startUnstudied: [],
      };
      break;
    }
    case 'rh-lists': {
      // R-H §5.3: AP Bio unit 4 with every list's next step (see the top of this file).
      const bio = w.deck('bio', 'AP Bio unit 4', 'green', 60 * D);
      const more: [string, string][] = [
        ['Pyruvate', 'What glycolysis splits glucose into'],
        ['Aerobic respiration', 'Making ATP with oxygen'],
        ['Thylakoid', 'A membrane sac in the chloroplast'],
        ['Rubisco', 'The enzyme that fixes CO2'],
        ['Calvin cycle', 'Builds sugar from CO2 in the stroma'],
        ['Stroma', 'The fluid around the thylakoids'],
        ['Photosystem II', 'Splits water and starts the light reactions'],
        ['Chlorophyll', 'The pigment that absorbs red and blue light'],
      ];
      // Young: a first Good waits about 4.8 days, so 5 days ago is due now and 1 day ago isn't.
      BIO.slice(0, 9).forEach((c, i) => w.card(bio, c, 30 * D - i * 1000, good(i < 2 ? 5 * D : 1 * D)));
      const aside = w.card(bio, BIO[9], 30 * D - 9000, good(1 * D));
      w.mark(aside, { suspendedAt: new Date(now - D), flaggedAt: null, suspendedSpans: [] });
      more.slice(0, 3).forEach((c, i) => w.cardMature(bio, c, 30 * D - i * H));
      w.card(bio, BIO[10], 10 * D, [{ grade: Rating.Again, ago: 5 * 60_000 }]);
      w.card(bio, BIO[11], 10 * D, [{ grade: Rating.Again, ago: 30_000 }]);
      w.card(bio, more[3], 40 * D, [
        { grade: Rating.Good, ago: 20 * D },
        { grade: Rating.Again, ago: 4 * 60_000 },
      ]);
      w.card(bio, more[4], 40 * D, [
        { grade: Rating.Good, ago: 25 * D },
        { grade: Rating.Again, ago: 3 * 60_000 },
      ]);
      more.slice(5).forEach((c, i) => w.card(bio, c, 2 * D - i * 1000));
      break;
    }
    case 'rh-missed2':
    case 'rh-missed1': {
      // R-H pass 2 (D196(4)): a Missed last time list of two cards (or one), each due again a minute after its Again.
      const bio = w.deck('bio', 'Biology', 'green', 10 * D);
      w.card(bio, BIO[0], 5 * D, [{ grade: Rating.Again, ago: 5 * 60_000 }]);
      if (name === 'rh-missed2') w.card(bio, BIO[1], 5 * D, [{ grade: Rating.Again, ago: 4 * 60_000 }]);
      break;
    }
    case 'deckdelete':
    case 'predate': {
      // v3 A-2: deck A with 3 cards, 4 reviews on 2 days (5 days ago and yesterday) and a test; deck B with
      // 2 cards and 2 reviews. Two of A's cards and one of B's are due now.
      const a = w.deck('a', 'AP Bio unit 4', 'green', 20 * D);
      const b = w.deck('b', 'US History unit 2', 'purple', 14 * D);
      w.card(a, BIO[1], 19 * D, good(5 * D));
      w.card(a, BIO[2], 19 * D, good(5 * D));
      w.card(a, BIO[3], 19 * D, [
        { grade: Rating.Again, ago: 1 * D },
        { grade: Rating.Good, ago: 1 * D - 2 * 60_000 },
      ]);
      w.test(a, 3);
      w.card(b, HIST[0], 13 * D, good(5 * D));
      w.card(b, HIST[1], 13 * D, good(1 * D));
      draft = { deckId: 'a', front: 'Glycolysis', back: '' };
      onboarded = name === 'deckdelete';
      break;
    }
    case 'longname': {
      const deck = w.deck('long80', LONG_80, 'purple', 5 * D);
      BIO.slice(1, 3).forEach((c) => w.card(deck, c, 4 * D, good(5 * D)));
      gatsbyDeck(w);
      break;
    }
    case 'editreview': {
      // v3 A-5: three cards due now in one deck, for Edit in the review header.
      const bio = w.deck('bio', 'AP Bio unit 4', 'green', 20 * D);
      BIO.slice(1, 4).forEach((c) => w.card(bio, c, 19 * D, good(5 * D)));
      break;
    }
    case 'empty':
      break;
    case 'nocards':
      w.deck('chem', 'Chem unit 3', 'yellow', 2 * H);
      break;
    case 'due':
    case 'clear':
      threeDecks(w, name);
      break;
    case 'clear-later':
    case 'clear-tomorrow': {
      // Nothing due; the next card comes due later today (in an hour, or before 23:30), or tomorrow at 10:00.
      const { hist } = threeDecks(w, 'clear');
      const endOfToday = startOfLocalDayOffset(new Date(now), 1).getTime() - 30 * 60_000;
      const dueIn = name === 'clear-later' ? Math.max(5 * 60_000, Math.min(H, endOfToday - now)) : startOfLocalDayOffset(new Date(now), 1).getTime() + 10 * H - now;
      w.cardDueIn(hist, HIST[12], 13 * D, dueIn);
      break;
    }
    case 'back': {
      // Welcome back: the last review 6 days ago, 47 cards due (47 × 20 s, about 16 minutes).
      const bio = w.deck('bio', 'AP Bio unit 4', 'green', 30 * D);
      const hist = w.deck('hist', 'US History unit 2', 'purple', 30 * D);
      const gatsby = w.deck('gatsby', 'Gatsby vocab', 'orange', 30 * D);
      BIO.forEach((c) => w.card(bio, c, 29 * D, good(8 * D)));
      HIST.forEach((c) => w.card(hist, c, 29 * D, good(8 * D)));
      GATSBY.forEach((c) => w.card(gatsby, c, 29 * D, easy(6 * D)));
      break;
    }
    case 'one': {
      // One new card, for the review, Again and waiting states.
      const deck = w.deck('bio', 'AP Bio unit 4', 'green', 2 * D);
      w.card(deck, BIO[0], 1 * D);
      break;
    }
    case 'long': {
      // A 60-character name in Tests and Decks, and a long card.
      const deck = w.deck('long', LONG_NAME, 'blue', 2 * D);
      w.card(deck, ['Explain how the Missouri Compromise, the Nullification Crisis and the Indian Removal Act each tested the balance of power between the states and the federal government in the years before 1840.', 'Each one pitted a state or a region against federal power: Missouri over slavery in new states, South Carolina over a tariff, Georgia over Cherokee land. Supercalifragilisticexpialidociouslylongwordwithoutspaces.'], 1 * D);
      HIST.slice(10, 20).forEach((c, i) => w.card(deck, c, 1 * D - i * 1000));
      w.test(deck, 9);
      threeDecks(w, 'due');
      break;
    }
    case 'test1': {
      // One test: US History in 3 days, 30 of 35 studied.
      bioDeck(w, 12);
      const hist = histDeck(w, 30);
      gatsbyDeck(w);
      w.test(hist, 3);
      break;
    }
    case 'tests3': {
      // Three tests, one today, needing more than 120 minutes a day in all (4 + 134 + 4 = 142).
      const bio = bioDeck(w, 6);
      const hist = histDeck(w, 30);
      const spanish = w.deck('spanish', 'Spanish verbs', 'blue', 5 * D);
      for (let i = 0; i < 400; i++) w.card(spanish, [`Verb ${i + 1}`, `Meaning ${i + 1}`], 4 * D - i * 1000);
      gatsbyDeck(w);
      w.test(bio, 0);
      w.test(spanish, 1);
      w.test(hist, 3);
      w.minutesPerDay = 60;
      break;
    }
    case 'decks12':
    case 'tests3-decks12': {
      const made = DECK_NAMES.map(([deckName, colour], i) => {
        const deck = w.deck(`d${i + 1}`, deckName, colour, (30 - i) * D);
        for (let j = 0; j < 3 + (i % 4); j++) w.card(deck, [`${deckName} card ${j + 1}`, 'Answer'], (29 - i) * D, j < i % 3 ? good(5 * D) : good(1 * D));
        return deck;
      });
      // R-E: the 12 decks with three tests (today, tomorrow, in 3 days), for Today's longest study column.
      if (name === 'tests3-decks12') {
        w.test(made[8], 0);
        w.test(made[2], 1);
        w.test(made[9], 3);
      }
      break;
    }
    case 'history': {
      // About 8 weeks of real reviews for the streak, the calendar and the bars (D67): a 12-day streak
      // through yesterday (nothing yet today), a best of 20 days before a gap, and scattered older days,
      // light to heavy (1 to 35 cards a day). Plus the 18 due cards of ?seed=due.
      threeDecks(w, 'due');
      const spanish = w.deck('spanish', 'Spanish verbs', 'blue', 60 * D);
      const verbs: [string, string][] = Array.from({ length: 60 }, (_, i) => [`Verb ${i + 1}`, `Meaning ${i + 1}`]);
      const plans: Plan[] = verbs.map(() => []);
      const studyDays = [53, 50, 47, 46, 45, 40, 37, 36, ...Array.from({ length: 20 }, (_, i) => 33 - i), ...Array.from({ length: 12 }, (_, i) => 12 - i)];
      const sizes = [3, 8, 14, 35, 6, 22, 1, 12, 30, 9, 4, 18];
      let next = 0;
      studyDays.forEach((daysAgo, n) => {
        const dayStart = startOfLocalDayOffset(new Date(now), -daysAgo).getTime() + 16 * H;
        const k = sizes[n % sizes.length];
        for (let j = 0; j < k; j++) {
          const i = next++ % verbs.length;
          plans[i].push({ grade: (n + j) % 7 === 0 ? Rating.Again : Rating.Good, ago: now - (dayStart + j * 60_000) });
        }
      });
      verbs.forEach((v, i) => w.card(spanish, v, 60 * D - i * 1000, plans[i]));
      break;
    }
    case 'long-card': {
      // One due card with a long question and a 600-character answer, for the card that scrolls inside.
      const deck = w.deck('long', LONG_NAME, 'pink', 2 * D);
      const answer =
        "Each one pitted a state or a region against federal power. In 1820 the Missouri Compromise let Missouri in as a slave state and Maine as a free one, and drew a line across the Louisiana Purchase. In 1832 South Carolina declared the federal tariff void inside its borders; Jackson answered with the Force Bill and Clay brokered a lower tariff. In 1830 the Indian Removal Act, and Georgia's claims over Cherokee land, ended in the Trail of Tears, even after the Supreme Court sided with the Cherokee in Worcester v. Georgia. Together they show the balance tipping back and forth, decades before secession.";
      w.card(deck, ['Explain how the Missouri Compromise, the Nullification Crisis and the Indian Removal Act each tested the balance of power between the states and the federal government in the years before 1840.', answer.slice(0, 600)], 1 * D);
      HIST.slice(0, 4).forEach((c, i) => w.card(deck, c, 1 * D - (i + 1) * 1000));
      break;
    }
    case 'test-add':
      threeDecks(w, 'due');
      break;
    case 'test-some':
    case 'test-edit':
    case 'test-nofit': {
      // US History: test in 3 days, 30 of 35 studied. AP Bio: test in 2 days, which adds to the fit.
      const bio = bioDeck(w, 8);
      const hist = histDeck(w, 30);
      gatsbyDeck(w);
      w.test(hist, 3);
      if (name !== 'test-some') w.test(bio, 2);
      if (name === 'test-nofit') w.minutesPerDay = 5; // needs 6 a day in all, so it doesn't fit
      break;
    }
    case 'test-all': {
      bioDeck(w, 12);
      const hist = histDeck(w, 35);
      w.test(hist, 3);
      break;
    }
    case 'test-today': {
      bioDeck(w, 12);
      const hist = histDeck(w, 30);
      w.test(hist, 0);
      break;
    }
    case 'test-far': {
      bioDeck(w, 12);
      const hist = histDeck(w, 30);
      w.test(hist, 13);
      break;
    }
    case 'test-over': {
      // 400 cards and the test tomorrow: about 134 minutes a day, more than the 120 you can set.
      const spanish = w.deck('spanish', 'Spanish verbs', 'blue', 5 * D);
      for (let i = 0; i < 400; i++) w.card(spanish, [`Verb ${i + 1}`, `Meaning ${i + 1}`], 4 * D - i * 1000);
      w.test(spanish, 1);
      w.minutesPerDay = 120;
      break;
    }
    case 'stages': {
      // AP Bio: 4 mature, 5 young (Good a day ago), 3 new; US History and Gatsby as in ?seed=test1.
      const bio = w.deck('bio', 'AP Bio unit 4', 'green', 40 * D);
      BIO.forEach((c, i) => {
        if (i < 4) w.cardMature(bio, c, 30 * D);
        else if (i < 9) w.card(bio, c, 19 * D, good(1 * D));
        else w.card(bio, c, 19 * D - i * 1000);
      });
      histDeck(w, 30);
      gatsbyDeck(w);
      break;
    }
    case 'stages5': {
      // R-D1 §8: see the header. Cards are written oldest first; the review order comes from each card's dueAt.
      const bio = w.deck('bio', 'AP Bio unit 4', 'green', 120 * D);
      // Relearning, missed: Mature (Good, then Good at its due time), then Again 40 days ago.
      const relearn = w.cardMature(bio, BIO[2], 110 * D);
      w.rate(relearn, Rating.Again, 40 * D);
      // Mature reverse card: "Osmosis" with Both directions. The forward card is Mature and not due (Good 65 days ago,
      // then Good twice, each at its due time); the reverse card, added a day later, is Mature and overdue (Good 60
      // days ago, then Good at its due time, due about 29 days ago).
      const osmosisFwd = w.card(bio, BIO[1], 70 * D, good(65 * D));
      w.rateAtDue(w.rateAtDue(osmosisFwd, Rating.Good), Rating.Good);
      const osmosisRev = w.reverse(osmosisFwd, 69 * D, [{ grade: Rating.Good, ago: 60 * D }]);
      w.rateAtDue(osmosisRev, Rating.Good);
      // A third Mature card, not due.
      w.cardMature(bio, BIO[3], 20 * D);
      // Typed Learning, missed: New, then Again 2 days ago.
      w.typed(w.card(bio, ['Where is ATP synthase found?', 'The inner mitochondrial membrane'], 10 * D, [{ grade: Rating.Again, ago: 2 * D }]), { back: ['inner membrane'] });
      // Learning, not missed: New, then Hard a day ago.
      w.card(bio, BIO[6], 10 * D, [{ grade: Rating.Hard, ago: 1 * D }]);
      // Young ×3 (Good a day ago, not due), and a fourth Young card set aside.
      w.card(bio, BIO[4], 9 * D, good(1 * D));
      w.card(bio, BIO[5], 9 * D, good(1 * D));
      w.card(bio, BIO[7], 9 * D, good(1 * D));
      const aside = w.card(bio, BIO[8], 9 * D, good(1 * D));
      w.mark(aside, { suspendedAt: new Date(now - 3 * D) });
      // New ×3, in writing order: a long question first.
      w.card(bio, ['In cellular respiration, the electron transport chain pumps hydrogen ions across the inner mitochondrial membrane. What does the gradient it builds power, and what does that make?', 'ATP synthase, which makes ATP'], 5 * D);
      w.card(bio, BIO[9], 5 * D - 1000);
      w.card(bio, BIO[11], 5 * D - 2000);
      // Chemistry (blue), nothing due: 2 Mature, 1 Young, 1 Learning, 1 Relearning, 2 New.
      const chem = w.deck('chem', 'Chemistry', 'blue', 100 * D);
      w.cardMature(chem, CHEM[0], 20 * D);
      w.cardMature(chem, CHEM[1], 20 * D);
      w.card(chem, ['Molar mass', 'The mass of one mole, in grams'], 9 * D, good(1 * D));
      // Learning and Relearning cards come back a minute after their Again: rated a few seconds ago, not yet due.
      w.card(chem, ['Limiting reagent', 'The reactant that runs out first'], 9 * D, [{ grade: Rating.Again, ago: 5000 }]);
      w.rate(w.cardMature(chem, ['Percent yield', 'Actual yield over theoretical yield, times 100'], 20 * D), Rating.Again, 5000);
      w.card(chem, ['Empirical formula', 'The simplest whole-number ratio of atoms'], 5 * D);
      w.card(chem, ['Avogadro constant', '6.02 × 10²³ per mole'], 5 * D - 1000);
      break;
    }
    case 'stages5-new': {
      const bio = w.deck('bio', 'AP Bio unit 4', 'green', 2 * D);
      BIO.forEach((c, i) => w.card(bio, c, 1 * D - i * 1000));
      break;
    }
    case 'stages5-big': {
      // 60 cards: 40 Mature, 12 Young, 4 Learning (Hard a day ago), 1 Relearning (missed), 3 New.
      const bio = w.deck('bio', 'AP Bio unit 4', 'green', 120 * D);
      for (let i = 0; i < 60; i++) {
        const text: [string, string] = i < BIO.length ? BIO[i] : [`Term ${i + 1}`, `Meaning ${i + 1}`];
        if (i < 40) w.cardMature(bio, text, 20 * D + i * 1000);
        else if (i < 52) w.card(bio, text, 9 * D - i * 1000, good(1 * D));
        else if (i < 56) w.card(bio, text, 9 * D - i * 1000, [{ grade: Rating.Hard, ago: 1 * D }]);
        else if (i < 57) w.rate(w.cardMature(bio, text, 60 * D), Rating.Again, 3 * D);
        else w.card(bio, text, 5 * D - i * 1000);
      }
      break;
    }
    case 'stats20k': {
      // The stats reader's budget (PLAN-19D): 400 cards × 50 reviews = 20,000, one a week per card over 350 days,
      // rated by a fixed sequence (10% Again, 15% Hard, 65% Good, 10% Easy) through the real scheduler.
      const big = w.deck('big', 'Spanish verbs', 'blue', 400 * D);
      let seed = 20261127;
      const next = () => {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        return seed / 2147483648;
      };
      for (let i = 0; i < 400; i++) {
        const plan: Plan = [];
        for (let k = 0; k < 50; k++) {
          const x = next();
          const grade = x < 0.1 ? Rating.Again : x < 0.25 ? Rating.Hard : x < 0.9 ? Rating.Good : Rating.Easy;
          plan.push({ grade, ago: 350 * D - k * 7 * D - i * 60_000 });
        }
        w.card(big, [`Verb ${i + 1}`, `Meaning ${i + 1}`], 360 * D - i * 1000, plan);
      }
      break;
    }
    case 'stats90': {
      // R-D2 §D: about 90 days of answers, each answer at the moment its card came due (a real schedule).
      const bio = w.deck('bio', 'AP Bio unit 4', 'green', 120 * D);
      const walk = (card: Card, firstAgo: number, grades: Grade[]) => {
        let c = w.rate(card, grades[0], firstAgo);
        for (const g of grades.slice(1)) {
          if (c.dueAt.getTime() > now) break;
          c = w.rateAtDue(c, g);
        }
        return c;
      };
      const G = Rating.Good;
      const A = Rating.Again;
      const Hd = Rating.Hard;
      const E = Rating.Easy;
      // Siblings: Osmosis both ways; the reverse card's latest answer is Again (Missed last time).
      const osm = w.card(bio, BIO[1], 95 * D);
      walk(osm, 89 * D, [G, G, E, G, G]);
      const osmRev = w.reverse(osm, 95 * D - 1);
      walk(osmRev, 86 * D, [G, Hd, G, G]);
      w.rate(osmRev, A, 6 * D);
      // A 3-blank Cloze card: c1 and c2 answered once long ago (both due now, so c2 rests behind c1), c3 new.
      const [c1, c2] = w.cloze(bio, RC3_THREE, RC3_EXTRA, 70 * D);
      w.rate(c1, G, 41 * D);
      w.rate(c2, Hd, 38 * D);
      // Basic cards in every stage, written oldest first.
      const mature = [BIO[0], BIO[2], BIO[3], BIO[4]];
      mature.forEach((t, i) => walk(w.card(bio, t, 100 * D - i * 1000), (88 - i * 3) * D, [G, G, i % 2 ? E : G, G, G, G]));
      [BIO[5], BIO[6], BIO[7]].forEach((t, i) => walk(w.card(bio, t, 40 * D - i * 1000), (21 - i * 4) * D, [i === 1 ? Hd : G, G, G]));
      // Learning: new cards missed in the last days (one today, a few hours ago).
      w.card(bio, BIO[8], 10 * D, [{ grade: A, ago: 2 * D }]);
      w.card(bio, BIO[9], 10 * D - 1000, [{ grade: Hd, ago: 3 * H }]);
      // Relearning: studied for weeks, then Again 4 days ago.
      const rel = walk(w.card(bio, BIO[10], 90 * D), 84 * D, [G, G, G, G]);
      w.rate(rel, A, 4 * D);
      // Answered this morning: Good, then Easy on another card.
      w.rate(walk(w.card(bio, BIO[11], 60 * D), 58 * D, [G, G]), Rating.Good, 2 * H);
      // New, never answered.
      w.card(bio, ['Photosystem II', 'Splits water and passes electrons to the electron transport chain'], 3 * D);
      w.card(bio, ['Calvin cycle', 'Fixes CO2 into sugar using ATP and NADPH'], 3 * D - 1000);
      // Set aside: one never answered, one with answers (they stay in every answer count, R8).
      const asideNew = w.card(bio, ['Rubisco', 'The enzyme that fixes CO2 in the Calvin cycle'], 30 * D);
      w.mark(asideNew, { suspendedAt: new Date(now - 20 * D) });
      const asideOld = walk(w.card(bio, ['Thylakoid', 'A membrane sac in the chloroplast'], 80 * D), 75 * D, [G, A, G, G, G]);
      w.mark(asideOld, { suspendedAt: new Date(now - 5 * D) });
      // Chemistry (blue): a second deck, so the sidebar and Decks have more than one.
      const chem = w.deck('chem', 'Chemistry', 'blue', 100 * D);
      CHEM.forEach((t, i) => walk(w.card(chem, t, 50 * D - i * 1000), 45 * D, [G, G, G]));
      break;
    }
    case 'stats-empty': {
      w.deck('bio', 'AP Bio unit 4', 'green', 2 * D);
      const chem = w.deck('chem', 'Chemistry', 'blue', 10 * D);
      CHEM.forEach((t, i) => w.card(chem, t, 9 * D - i * 1000, good(2 * D)));
      break;
    }
    case 'stats-aside': {
      const bio = w.deck('bio', 'AP Bio unit 4', 'green', 120 * D);
      BIO.slice(0, 8).forEach((t, i) => {
        const card = w.card(bio, t, 100 * D - i * 1000, [
          { grade: Rating.Good, ago: (60 - i) * D },
          { grade: i % 3 ? Rating.Good : Rating.Again, ago: (20 - i) * D },
          { grade: Rating.Good, ago: (6 - (i % 5)) * D },
        ]);
        w.mark(card, { suspendedAt: new Date(now - (2 + i) * H) });
      });
      break;
    }
    case 'stats-floor': {
      // R19 (D160): 1 Again and 42 Good on one day; at 30 days (top 50) Again is 3.2px tall, so it shows at 5px.
      const bio = w.deck('bio', 'AP Bio unit 4', 'green', 60 * D);
      const M = 60_000;
      w.card(bio, BIO[0], 20 * D, [{ grade: Rating.Again, ago: 9 * D + 30 * M }]);
      for (let i = 0; i < 6; i++) {
        const plan = Array.from({ length: 7 }, (_, k) => ({ grade: Rating.Good, ago: 9 * D - (i * 7 + k) * 2 * M }));
        w.card(bio, BIO[1 + i], 20 * D - (i + 1) * 1000, plan);
      }
      w.card(bio, BIO[7], 30 * D, [{ grade: Rating.Easy, ago: 22 * D }]);
      w.card(bio, BIO[8], 30 * D - 1000, [{ grade: Rating.Hard, ago: 15 * D }]);
      w.card(bio, BIO[9], 30 * D - 2000, [{ grade: Rating.Good, ago: 2 * D }]);
      break;
    }
    case 'stats-noreviews': {
      const bio = w.deck('bio', 'AP Bio unit 4', 'green', 5 * D);
      BIO.forEach((t, i) => {
        const card = w.card(bio, t, 4 * D - i * 1000);
        if (i >= 10) w.mark(card, { suspendedAt: new Date(now - 1 * D) });
      });
      break;
    }
    case 'allnew': {
      const chem = w.deck('chem', 'Chem unit 3', 'yellow', 2 * D);
      ['Mole', 'Avogadro number', 'Molar mass', 'Limiting reagent', 'Percent yield', 'Empirical formula'].forEach((f, i) =>
        w.card(chem, [f, 'Answer'], 1 * D - i * 1000),
      );
      break;
    }
    case 'first2': {
      const bio = w.deck('bio', 'AP Bio unit 4', 'green', 2 * H);
      w.card(bio, BIO[2], 1 * H);
      w.card(bio, BIO[1], 1 * H - 1000);
      break;
    }
    case 'levelup': {
      // 5 cards due now (Good 5 days ago) and XP that this session's 5 × 10 + 20 takes over a level:
      // filler cards (Good 1 day ago, 25 XP each) bring it to between 1 and 60 XP under the next level.
      const bio = w.deck('bio', 'AP Bio unit 4', 'green', 40 * D);
      BIO.forEach((c, i) => {
        if (i < 4) w.cardMature(bio, c, 30 * D);
        else if (i < 9) w.card(bio, c, 19 * D, good(5 * D));
        else w.card(bio, c, 19 * D, good(1 * D));
      });
      const spanish = w.deck('spanish', 'Spanish verbs', 'blue', 10 * D);
      for (let i = 0; i < 400; i++) {
        const xp = w.xp();
        const left = xpToReach(levelOf(xp).level + 1) - xp;
        if (left >= 1 && left <= 60) break;
        w.card(spanish, [`Verb ${i + 1}`, `Meaning ${i + 1}`], 9 * D - i * 1000, good(1 * D + i * 1000));
      }
      break;
    }
    case 'rankup': {
      // As ?seed=levelup, but the fillers stop 1 to 60 XP under the next rank's start (Tamago at 900 from
      // here), so this session's 5 × 10 + 20 crosses it and Done shows the rank-up.
      const bio = w.deck('bio', 'AP Bio unit 4', 'green', 40 * D);
      BIO.forEach((c, i) => {
        if (i < 4) w.cardMature(bio, c, 30 * D);
        else if (i < 9) w.card(bio, c, 19 * D, good(5 * D));
        else w.card(bio, c, 19 * D, good(1 * D));
      });
      const spanish = w.deck('spanish', 'Spanish verbs', 'blue', 10 * D);
      for (let i = 0; i < 400; i++) {
        const xp = w.xp();
        const nextStart = RANK_STARTS.map(xpToReach).find((t) => t > xp) ?? Infinity;
        if (nextStart - xp >= 1 && nextStart - xp <= 60) break;
        w.card(spanish, [`Verb ${i + 1}`, `Meaning ${i + 1}`], 9 * D - i * 1000, good(1 * D + i * 1000));
      }
      break;
    }
    case 'rankup-add': {
      // 15 new cards, 225 XP (15 each): one more card on Add card makes 240, Cucumber Roll's start.
      const bio = w.deck('bio', 'AP Bio unit 4', 'green', 2 * D);
      for (let i = 0; i < 15; i++) w.card(bio, i < BIO.length ? BIO[i] : [`Term ${i + 1}`, `Meaning ${i + 1}`], 1 * D - i * 1000);
      break;
    }
    case 'ladder': {
      // The ?seed=due decks plus Spanish fillers (25 XP each) until XP is partway through Salmon (3,300
      // to 5,699): about 3,700.
      threeDecks(w, 'due');
      const spanish = w.deck('spanish', 'Spanish verbs', 'blue', 30 * D);
      for (let i = 0; i < 400 && w.xp() < 3700; i++) w.card(spanish, [`Verb ${i + 1}`, `Meaning ${i + 1}`], 29 * D - i * 1000, good(2 * D + i * 1000));
      break;
    }
    case 'zero-xp': {
      // Three cards rated Again earlier today (so they're due again): reviewing them adds no XP.
      const bio = w.deck('bio', 'AP Bio unit 4', 'green', 2 * D);
      const sinceMidnight = now - startOfLocalDayOffset(new Date(now), 0).getTime();
      const ago = Math.max(3 * 60_000, Math.min(20 * 60_000, sinceMidnight - 60_000));
      BIO.slice(0, 3).forEach((c, i) => w.card(bio, c, 1 * D, [{ grade: Rating.Again, ago: ago - i * 1000 }]));
      break;
    }
    case 'format': {
      const bio = w.deck('bio', 'AP Bio unit 4', 'green', 2 * D);
      w.card(bio, ['What does the **Krebs cycle** make per glucose?', 'In the **mitochondrial matrix**, it makes:\n- 2 ATP\n- 6 NADH\n- 2 FADH2\n- 4 CO2, which you breathe out'], 1 * D);
      break;
    }
    case 'short': {
      const bio = w.deck('bio', 'AP Bio unit 4', 'green', 2 * D);
      w.card(bio, BIO[2], 1 * D);
      break;
    }
    case 'session3': {
      // Pass 2 R3: 6 cards due now across three decks (AP Bio 3, US History 2, Gatsby 1), and 4 more
      // that come due tomorrow at 10:00. After the session, Done lists the three decks and says
      // "Next: 4 cards tomorrow." (each Good here waits days, so tomorrow's 4 come first).
      const bio = w.deck('bio', 'AP Bio unit 4', 'green', 20 * D);
      const hist = w.deck('hist', 'US History unit 2', 'purple', 14 * D);
      const gatsby = w.deck('gatsby', 'Gatsby vocab', 'orange', 3 * D);
      const tomorrow10 = startOfLocalDayOffset(new Date(now), 1).getTime() + 10 * H - now;
      BIO.slice(0, 3).forEach((c) => w.card(bio, c, 19 * D, good(5 * D)));
      HIST.slice(0, 2).forEach((c) => w.card(hist, c, 13 * D, good(5 * D)));
      w.card(gatsby, GATSBY[0], 3 * D, good(5 * D));
      BIO.slice(3, 5).forEach((c) => w.cardDueIn(bio, c, 19 * D, tomorrow10));
      w.cardDueIn(hist, HIST[2], 13 * D, tomorrow10);
      w.cardDueIn(gatsby, GATSBY[1], 3 * D, tomorrow10);
      break;
    }
    case 'sunday-streak': {
      // Pass 2 R2: reviews yesterday (Sunday when today is Monday) and 3 cards due now. After the session
      // Done says "2 days in a row." and its strip shows yesterday and today, today last.
      const bio = w.deck('bio', 'AP Bio unit 4', 'green', 20 * D);
      const yesterday16 = now - (startOfLocalDayOffset(new Date(now), -1).getTime() + 16 * H);
      BIO.slice(0, 3).forEach((c) => w.card(bio, c, 19 * D, good(5 * D)));
      BIO.slice(3, 7).forEach((c, i) => w.card(bio, c, 19 * D, good(yesterday16 - i * 60_000)));
      break;
    }
    case 'practice': {
      // D77: a practice-ready deck. AP Bio with 12 cards (4 mature, 5 young, 3 new, one with bold and
      // a list) and nothing due, so the deck page shows "Practice all 12 cards" under the test row.
      const bio = w.deck('bio', 'AP Bio unit 4', 'green', 40 * D);
      BIO.forEach((c, i) => {
        const text: [string, string] = i === 0 ? ['What does the **Krebs cycle** make per glucose?', 'In the **mitochondrial matrix**:\n- 2 ATP\n- 6 NADH\n- 2 FADH2'] : c;
        if (i < 4) w.cardMature(bio, text, 30 * D);
        else if (i < 9) w.card(bio, text, 19 * D, good(1 * D));
        else w.card(bio, text, 19 * D - i * 1000);
      });
      gatsbyDeck(w);
      break;
    }
    case 'milestone': {
      // AP Bio: 11 of 12 studied (none due), 1 new, the test in 2 days, so the last card is due today.
      const bio = bioDeck(w, 11);
      w.test(bio, 2);
      break;
    }
    default:
      return;
  }
  await w.write(db);
  if (showReload) markUpdated();
  try {
    // A seeded app is past onboarding; ?onboarding=1 still shows it. (?seed=predate: no flag, as on a
    // device whose decks were made before onboarding existed.)
    if (onboarded) localStorage.setItem('nigiri-onboarded', '1');
    else localStorage.removeItem('nigiri-onboarded');
    localStorage.removeItem(DRAFT_KEY);
    if (draft) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    localStorage.removeItem(SESSION_KEY);
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    localStorage.removeItem(PASTE_KEY);
    if (paste) localStorage.setItem(PASTE_KEY, JSON.stringify(paste));
  } catch {
    // no draft to clear
  }
  url.searchParams.delete('seed');
  history.replaceState(null, '', url.pathname + url.search + url.hash);
}
