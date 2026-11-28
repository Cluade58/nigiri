// R-D2 (D159(1); mockups/r-d2-plan.md §C4): the card-list row, shared by the deck page and the Stats page's card lists
// (plain CSS: .card-list in app.css and hero.css). The question first (bold, two lines at most, a blank as […]), then
// the answer (one line), then the tags on their own line; the chevron says it opens the edit sheet (D61(6)).
import type { ReactNode } from 'react';
import { Chevron } from '../components/Icons';
import { GapText, plainMarks } from '../lib/marks';
import { Tags } from './EditSheet';

export function CardRow({
  prompt,
  answer,
  tags,
  lead,
  onOpen,
}: {
  prompt: string;
  answer: string;
  tags: readonly string[];
  /** Before the tags (the Stats lists' stage pill in a mixed list). */
  lead?: ReactNode;
  onOpen: (button: HTMLButtonElement) => void;
}) {
  return (
    <li>
      <button type="button" onClick={(e) => onOpen(e.currentTarget)}>
        <span className="fb">
          <span className="f">
            <GapText text={plainMarks(prompt)} />
          </span>{' '}
          <span className="b">{plainMarks(answer)}</span> <Tags words={tags} lead={lead} />
        </span>
        {/* D61(6): rows that open something carry a chevron (rule 3). */}
        <Chevron />
      </button>
    </li>
  );
}
