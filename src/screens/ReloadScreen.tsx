// R-C1 (D142, UI-19C): the reload screen, for a tab left on an older version after a newer one opened the
// database in another window. CrashScreen's frame, no tabs. The heading takes focus (this screen replaces
// whatever was on screen, unlike the first-load screens). It never reloads by itself (D53): one filled
// Reload Nigiri, off after its tap.
import { useEffect, useRef, useState } from 'react';
import { useTitle } from './useTitle';

export function ReloadScreen() {
  useTitle('Nigiri was updated');
  const [reloading, setReloading] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div className="screen page-flow is-form">
      <main className="empty grow" aria-labelledby="reload-title">
        <h1 className="t-hero" id="reload-title" tabIndex={-1} ref={heading}>
          Nigiri was updated
        </h1>
        <p className="body">A newer version opened in another window. Reload this one to keep going. Your cards are saved.</p>
      </main>
      <div className="action-zone">
        <p className="status" role="status" />
        <button
          className="btn btn-primary"
          type="button"
          disabled={reloading}
          onClick={() => {
            setReloading(true);
            location.reload();
          }}
        >
          Reload Nigiri
        </button>
      </div>
    </div>
  );
}
