// The Music pill (D179, r-g-plan §5): a sticker pill with a note, sound waves when the music is on and a slash when
// it's off; aria-pressed is "music on". It shows (150 ms fade) only once the music is decoded, or from the start
// with a stored "off" so it can be turned back on. Under 32em wide it is icon-only; its name stays "Music".
//
// Always in the top-right corner (D180): its slot is kept from the first frame while this visit may have music
// (`reserve`), so Skip intro and Skip beside it never move when it shows. A pill that mounts already shown (the
// questions' own, on the press frame of the hand-off) doesn't fade in: it stays at full opacity in the same box.
import { useState } from 'react';
import type { MusicView } from './music';

function MusicIcon({ on }: { on: boolean }) {
  return (
    <svg className="ob-music-ico" viewBox="0 0 24 20" aria-hidden="true" focusable="false">
      <path className="ob-mus-line" d="M7.5 15.2V4.4l7.5-1.9v10.7" />
      <ellipse cx="5.2" cy="15.3" rx="2.7" ry="2.2" />
      <ellipse cx="12.7" cy="13.3" rx="2.7" ry="2.2" />
      {on ? <path className="ob-mus-line" d="M18.4 6.6a4.6 4.6 0 0 1 0 6.2M20.9 4.3a8 8 0 0 1 0 10.8" /> : <path className="ob-mus-line" d="M2.5 2.5l18.5 15" />}
    </svg>
  );
}

export function MusicPill({ music, onToggle, reserve }: { music: MusicView; onToggle: () => void; reserve: boolean }) {
  // Fades in only when it appears after this pill was mounted (the music decoded meanwhile).
  const [fadeIn] = useState(() => !music.shown);
  if (!music.shown) {
    // The same pill, hidden and out of the tab order and the accessibility tree: it only holds the corner.
    return reserve ? (
      <span className="ob-pill ob-music is-slot" aria-hidden="true">
        <MusicIcon on={false} />
        <span className="ob-music-txt">Music</span>
      </span>
    ) : null;
  }
  return (
    <button className={fadeIn ? 'ob-pill ob-music ob-fade' : 'ob-pill ob-music'} type="button" aria-pressed={music.pressed} data-music-btn="" onClick={onToggle}>
      <MusicIcon on={music.pressed} />
      <span className="ob-music-txt">Music</span>
    </button>
  );
}
