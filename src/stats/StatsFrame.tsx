// R-D2 (mockups/r-d2-plan.md §C1, §C2, §C7): the Stats page's frame and cover, outside the lazy Stats chunk (App.tsx
// imports this file directly), so the Suspense fallback is the same cover the page draws: the deck page's cover (the
// deck's wash), Back on the left, nothing on the right, and one h1. While the chunk and the deck's history load, the
// body is empty and busy for 300 ms, then one ink-2 line (no spinner, no skeleton).
import { useEffect, useState, type ReactNode, type Ref } from 'react';
import { Link, useParams } from 'react-router';
import { useBack } from '../app/Nav';
import { useNow, useSnapshot } from '../app/hooks';
import { BackIcon } from '../components/Icons';
import { deckStyle } from '../components/deckStyle';
import type { DeckColour } from '../lib/db';

/** The cover: the deck's wash, Back (to `back.to`, or back through history past `back.prefix`), and the h1. */
export function StatsCover({ back, headingRef, children }: { back: { to: string; prefix: string }; headingRef?: Ref<HTMLHeadingElement>; children: ReactNode }) {
  const b = useBack(back.to, back.prefix);
  return (
    <div className="deck-cover">
      <header className="form-bar">
        <Link className="btn-text back-link" to={b.to} onClick={b.onClick}>
          <BackIcon />
          Back
        </Link>
        <span />
        <span />
      </header>
      <h1 ref={headingRef} tabIndex={-1}>
        {children}
      </h1>
    </div>
  );
}

/**
 * Words only screen readers hear, in line with the words before them ("Mature" + ", "), so a name reads "Mature, 8
 * cards" (D160(11)). A 0px font takes no room (minimum font sizes leave 0 alone); unlike .sr-only it isn't positioned,
 * and Chrome puts a space before a positioned piece ("Mature , 8 cards").
 */
export function Said({ text }: { text: string }) {
  return <span className="tw:text-[0px]">{text}</span>;
}

/** §C1: the Stats h1 in two lines, the deck's name (wraps, never truncated) and "Stats", read as "AP Bio unit 4: Stats". */
export function StatsHeading({ name }: { name: string }) {
  return (
    <>
      <span className="t-hero tw:block">
        {name}
        <Said text=": " />
      </span>
      <span className="t-title tw:mt-1 tw:block tw:text-ink-2">Stats</span>
    </>
  );
}

/**
 * §C2: the Stats page's frame. Phones: up to 560px, 12px sides (the cover keeps its full-width wash); from 48em a
 * 56rem column with 32px sides. `body` is the tiles (or a state's line).
 */
export function StatsShell({ colour, cover, children }: { colour: DeckColour | undefined; cover: ReactNode; children: ReactNode }) {
  return (
    <main
      className="stats-screen tw:mx-auto tw:w-full tw:max-w-[560px] tw:px-3 tw:pb-8 tw:md:max-w-[calc(56rem+64px)] tw:md:px-8"
      style={colour ? deckStyle(colour) : undefined}
    >
      <div className="tw:mx-2 tw:md:mx-0">{cover}</div>
      <div className="tw:mt-3 tw:md:mt-5">{children}</div>
    </main>
  );
}

/** §C7 Loading: busy and empty for 300 ms, then "Counting this deck's cards…". */
export function StatsBusy() {
  const [late, setLate] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setLate(true), 300);
    return () => window.clearTimeout(id);
  }, []);
  return (
    <div aria-busy="true" className="tw:mx-2 tw:md:mx-0">
      {late && <p className="tw:text-ink-2">{"Counting this deck's cards…"}</p>}
    </div>
  );
}

/** The Suspense fallback while the Stats chunk loads: the cover with the deck's name from the snapshot. */
export function StatsLoading() {
  const { deckId = '' } = useParams();
  const now = useNow();
  const snap = useSnapshot(now);
  const deck = snap?.decks.find((d) => d.id === deckId);
  return (
    <StatsShell colour={deck?.colour} cover={<StatsCover back={{ to: `/deck/${deckId}`, prefix: `/deck/${deckId}/stats` }}>{<StatsHeading name={deck?.name ?? ''} />}</StatsCover>}>
      <StatsBusy />
    </StatsShell>
  );
}
