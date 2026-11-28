// Edit deck (v3 A1, A2; D119): rename and recolour a deck, or delete it. A task screen like New deck:
// no tab bar, a centred column on wide screens, Save changes sticky on phones. Delete deck sits after
// a rule at the end, in the error colour as words (D39e), never in the sticky bar (like Remove test, D36).
// Save changes writes the name and colour only (saveDeckSettings); the new name and colour on the deck
// page are the confirmation, so there's no extra line (like the theme picker, D39b).
import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { useApp } from '../app/context';
import { useBack } from '../app/Nav';
import { BackIcon } from '../components/Icons';
import { OUT_OF_SPACE, cards as cardsText, notSaved } from '../lib/copy';
import type { Deck, DeckColour } from '../lib/db';
import { isQuotaError } from '../lib/errors';
import { readDeckDeleteFacts, saveDeckSettings, type DeckDeleteFacts } from '../lib/saves';
import { DeleteDeckDialog } from './DeleteDeckDialog';
import { ColourField, DeckPreview } from './deckForm';
import { useArrivalFocus } from './useArrivalFocus';
import { useTitle } from './useTitle';

/** Builder's wording (reported): the dialog's facts couldn't be read, so it didn't open. */
const NOT_OPENED = 'Not opened. Tap Delete deck again.';

export function EditDeck() {
  useTitle('Edit deck');
  const { deckId = '' } = useParams();
  const { db } = useApp();
  // While the delete runs, a live read that finds the deck gone mustn't send you away first.
  const [leaving, setLeaving] = useState(false);
  const data = useLiveQuery(async () => {
    const [deck, count] = await db.transaction('r', db.decks, db.cards, () =>
      Promise.all([db.decks.get(deckId), db.cards.where('deckId').equals(deckId).count()]),
    );
    return { deck: deck ?? null, count };
  }, [db, deckId]);

  if (data === undefined) return <div className="booting" aria-busy="true" />;
  // Deleted elsewhere (another tab): nothing to edit.
  if (!data.deck) return leaving ? <div className="booting" aria-busy="true" /> : <Navigate to="/decks" replace />;
  return <EditDeckForm key={data.deck.id} deck={data.deck} count={data.count} onLeaving={setLeaving} />;
}

function EditDeckForm({ deck, count, onLeaving }: { deck: Deck; count: number; onLeaving: (on: boolean) => void }) {
  const { db } = useApp();
  const navigate = useNavigate();
  const [name, setName] = useState(deck.name);
  const [colour, setColour] = useState<DeckColour>(deck.colour);
  const [nameError, setNameError] = useState(false);
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);
  /** Set in the same tick as the tap, so a second Save changes before the next render saves once (CR-1 M4). */
  const savingRef = useRef(false);
  const [facts, setFacts] = useState<DeckDeleteFacts | null>(null);
  const [removeStatus, setRemoveStatus] = useState('');
  const opening = useRef(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const back = useBack(`/deck/${deck.id}`, `/deck/${deck.id}/edit`);
  useArrivalFocus(heading);

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (savingRef.current) return;
    setStatus('');
    if (!name.trim()) {
      // D60 (2): nothing saves without a name.
      setNameError(true);
      nameRef.current?.focus();
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      const result = await saveDeckSettings(db, deck.id, { name, colour });
      // Back to the deck page, whose heading takes focus on arrival. A deck deleted in another tab: Decks.
      navigate(result === 'saved' ? `/deck/${deck.id}` : '/decks', { replace: true });
    } catch (err) {
      setStatus(isQuotaError(err) ? OUT_OF_SPACE : notSaved('Save changes'));
      savingRef.current = false;
      setSaving(false);
    }
  }

  function onNameKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    e.preventDefault();
    void submit();
  }

  // The counts are read when the dialog opens (v3 A2), never from what this screen showed earlier.
  async function openDelete() {
    if (opening.current || savingRef.current || facts) return;
    opening.current = true;
    setRemoveStatus('');
    try {
      const read = await readDeckDeleteFacts(db, deck.id);
      if (!read) {
        navigate('/decks', { replace: true });
        return;
      }
      setFacts(read);
    } catch {
      setRemoveStatus(NOT_OPENED);
    } finally {
      opening.current = false;
    }
  }

  function closeDelete() {
    setFacts(null);
    requestAnimationFrame(() => deleteRef.current?.focus());
  }

  return (
    <div className="screen page-flow is-form edit-deck">
      <header className="form-bar">
        <Link className="btn-text back-link" to={back.to} onClick={back.onClick}>
          <BackIcon />
          Back
        </Link>
        <h1 ref={heading} tabIndex={-1}>
          Edit deck
        </h1>
        <span />
      </header>

      <form className="form grow" id="edit-deck-form" noValidate onSubmit={(e) => void submit(e)}>
        <div className="field">
          <label htmlFor="deck-name">Deck name</label>
          <input
            ref={nameRef}
            className="input"
            id="deck-name"
            type="text"
            autoComplete="off"
            enterKeyHint="done"
            value={name}
            aria-invalid={nameError || undefined}
            aria-describedby={nameError ? 'name-error' : undefined}
            onKeyDown={onNameKey}
            onChange={(e) => {
              setName(e.target.value);
              if (e.target.value.trim()) setNameError(false);
            }}
          />
          {nameError && (
            <p className="field-error" id="name-error">
              Write a name for the deck.
            </p>
          )}
        </div>

        <ColourField colour={colour} onPick={setColour} />

        <DeckPreview name={name} colour={colour} sub={count === 0 ? 'No cards yet' : cardsText(count)} />
      </form>

      <div className="action-zone">
        <p className={status ? 'status is-error' : 'status'} role="status">
          {status}
        </p>
        <button className="btn btn-primary" type="submit" form="edit-deck-form" disabled={saving}>
          Save changes
        </button>
      </div>

      <div className="remove-zone">
        <p className={removeStatus ? 'status is-error' : 'status'} role="status">
          {removeStatus}
        </p>
        <button className="btn-text is-danger" type="button" ref={deleteRef} onClick={() => void openDelete()} disabled={saving}>
          Delete deck
        </button>
      </div>

      {facts && (
        <DeleteDeckDialog
          deckId={deck.id}
          facts={facts}
          onCancel={closeDelete}
          onDeleting={onLeaving}
          onDeleted={() => navigate('/decks', { replace: true, state: { deleted: facts.name } })}
        />
      )}
    </div>
  );
}
