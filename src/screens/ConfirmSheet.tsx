// The sheet's confirm (R-B: Paste a list's Start over and Close; R-C1: the edit sheet's "Delete the reverse
// card?"): a modal <dialog> with role alertdialog, the outlined error-colour button (D125), then Cancel, which
// takes focus. Escape and a tap outside the dialog are Cancel.
import { useId, useLayoutEffect, useRef, type MouseEvent } from 'react';

export function ConfirmSheet({
  title,
  body,
  action,
  onConfirm,
  onCancel,
  className = '',
  busy = false,
}: {
  title: string;
  /** One paragraph, or several. */
  body: string | readonly string[];
  action: string;
  onConfirm: () => void;
  onCancel: () => void;
  className?: string;
  /** While the confirmed save runs, both buttons are off. */
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const uid = useId();
  const titleId = `${uid}-title`;
  const bodyId = `${uid}-body`;
  useLayoutEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    cancelRef.current?.focus();
    return () => {
      if (d?.open) d.close();
    };
  }, []);
  function onClick(e: MouseEvent<HTMLDialogElement>) {
    if (e.target !== e.currentTarget || busy) return;
    const r = e.currentTarget.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) onCancel();
  }
  const paragraphs = typeof body === 'string' ? [body] : body;
  return (
    <dialog
      ref={ref}
      className={`sheet confirm ${className}`.trim()}
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel();
      }}
      onClick={onClick}
    >
      <h2 className="t-title" id={titleId}>
        {title}
      </h2>
      <div id={bodyId} className="confirm-body">
        {paragraphs.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </div>
      <div className="confirm-actions">
        <button className="btn btn-secondary is-danger" type="button" onClick={onConfirm} disabled={busy}>
          {action}
        </button>
        <button className="btn-text" type="button" ref={cancelRef} onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </dialog>
  );
}
