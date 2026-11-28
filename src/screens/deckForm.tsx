// The parts New deck and Edit deck share (v3 A1): the six colour swatches and the deck-list preview.
import type { RefObject } from 'react';
import { CheckColour } from '../components/Icons';
import { deckStyle } from '../components/deckStyle';
import { DECK_COLOURS, type DeckColour } from '../lib/db';

export const COLOUR_NAMES: Record<DeckColour, string> = {
  green: 'Green',
  blue: 'Blue',
  pink: 'Pink',
  orange: 'Orange',
  yellow: 'Yellow',
  purple: 'Purple',
};

/** The six colours as radios, with "Pick a colour" under them when `error` is set. */
export function ColourField({
  colour,
  onPick,
  error = false,
  firstRef,
}: {
  colour: DeckColour | null;
  onPick: (c: DeckColour) => void;
  error?: boolean;
  firstRef?: RefObject<HTMLInputElement | null>;
}) {
  return (
    <fieldset className="field" aria-describedby={error ? 'colour-error' : undefined}>
      <legend>Colour</legend>
      <div className="colours" aria-invalid={error || undefined}>
        {DECK_COLOURS.map((c, i) => (
          <label className="colour" key={c} style={deckStyle(c)}>
            <input
              ref={i === 0 ? firstRef : undefined}
              type="radio"
              name="colour"
              value={c}
              aria-label={COLOUR_NAMES[c]}
              checked={colour === c}
              onChange={() => onPick(c)}
            />
            <span className="fill" />
            <CheckColour />
          </label>
        ))}
      </div>
      {error && (
        <p className="field-error" id="colour-error">
          Pick a colour
        </p>
      )}
    </fieldset>
  );
}

/**
 * Pass 2 C2: how the deck will look in the deck list, live as you type and pick. A picture only: the
 * name and colour fields already say it all. No animation.
 */
export function DeckPreview({ name, colour, sub }: { name: string; colour: DeckColour | null; sub: string }) {
  return (
    <div className="deck-preview" aria-hidden="true">
      <p className="preview-label">In your deck list</p>
      <div className="tile preview-tile" style={colour ? deckStyle(colour) : undefined}>
        <span className={colour ? 'swatch' : 'swatch is-unset'} />
        <span className="preview-text">
          <span className={name.trim() ? 'name' : 'name is-placeholder'}>{name.trim() || 'Your deck'}</span>
          <span className="sub">{sub}</span>
        </span>
      </div>
    </div>
  );
}
