// Nigi, the tuna-nigiri mascot (D87), and its sticker bits: drawn once as SVG symbols, used with <use>.
// Fixed sticker colours (#2B2530 line, white die-cut), the same in every theme, never the accent (D94).
// Copied from mockups/nigi-onboarding.html, the same drawings the intro clips were made from.
import type { CSSProperties } from 'react';

const DEFS = `
<path id="ng-z" d="M48 12h5l-5 5h5M55.5 4.5h3l-3 3h3"/>
<g id="ng-a-rice"><path d="M16 38C16 34.5 19 33 23 33H41C45 33 48 34.5 48 38V48C48 52 45 54 41 54H23C19 54 16 52 16 48Z"/></g>
<g id="ng-a-fish"><path d="M10 35C12 29.5 21 27 32 27.5C43 28 51 30 54 34C55.5 36.5 53.5 38.5 50.5 38C42 36 22 35.8 14 38.2C11.5 39 9.5 37.6 10 35Z"/></g>
<g id="ng-a-feet"><ellipse cx="26" cy="55" rx="3.5" ry="2"/><ellipse cx="38" cy="55" rx="3.5" ry="2"/></g>
<symbol id="ng-a-wave" viewBox="0 0 64 64">
<ellipse cx="32" cy="58.5" rx="14" ry="2.2" fill="#2B2530" opacity=".14"/>
<g fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><use href="#ng-a-feet"/><use href="#ng-a-rice"/><use href="#ng-a-fish"/></g>
<g fill="none" stroke-linecap="round">
<path d="M48 42Q54 38 55 31" stroke="#fff" stroke-width="8.5"/><path d="M48 42Q54 38 55 31" stroke="#2B2530" stroke-width="5.2"/><path d="M48 42Q54 38 55 31" stroke="#FFFBF2" stroke-width="2.4"/>
<path d="M16 44Q11 46 11 50" stroke="#fff" stroke-width="8.5"/><path d="M16 44Q11 46 11 50" stroke="#2B2530" stroke-width="5.2"/><path d="M16 44Q11 46 11 50" stroke="#FFFBF2" stroke-width="2.4"/>
</g>
<g fill="#FFFBF2" stroke="#2B2530" stroke-width="1.5"><use href="#ng-a-feet"/><use href="#ng-a-rice"/></g>
<path d="M23 49q1.5-1 3 0M38 50q1.5-1 3 0M34 39q1.5-1 3 0" fill="none" stroke="#B9AE9C" stroke-width="1" stroke-linecap="round"/>
<g fill="#D9434F" stroke="#2B2530" stroke-width="1.5" stroke-linejoin="round"><use href="#ng-a-fish"/></g>
<path d="M20 35L23 30.5M42 34.5L44.5 30.5" stroke="#F28A92" stroke-width="2.2" stroke-linecap="round"/>
<ellipse cx="27" cy="43" rx="1.8" ry="2.2" fill="#2B2530"/><circle cx="27.6" cy="42.2" r=".7" fill="#fff"/>
<ellipse cx="37" cy="43" rx="1.8" ry="2.2" fill="#2B2530"/><circle cx="37.6" cy="42.2" r=".7" fill="#fff"/>
<path d="M30 46.5q2 2 4 0" fill="none" stroke="#2B2530" stroke-width="1.4" stroke-linecap="round"/>
<ellipse cx="23.5" cy="46" rx="2.2" ry="1.2" fill="#FF9BB0" opacity=".8"/><ellipse cx="40.5" cy="46" rx="2.2" ry="1.2" fill="#FF9BB0" opacity=".8"/>
</symbol>
<symbol id="ng-a-calm" viewBox="0 0 64 64">
<ellipse cx="32" cy="58.5" rx="14" ry="2.2" fill="#2B2530" opacity=".14"/>
<g fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><use href="#ng-a-feet"/><use href="#ng-a-rice"/><use href="#ng-a-fish"/></g>
<g fill="none" stroke-linecap="round">
<path d="M16 44Q11 46 11 50M48 44Q53 46 53 50" stroke="#fff" stroke-width="8.5"/><path d="M16 44Q11 46 11 50M48 44Q53 46 53 50" stroke="#2B2530" stroke-width="5.2"/><path d="M16 44Q11 46 11 50M48 44Q53 46 53 50" stroke="#FFFBF2" stroke-width="2.4"/>
</g>
<g fill="#FFFBF2" stroke="#2B2530" stroke-width="1.5"><use href="#ng-a-feet"/><use href="#ng-a-rice"/></g>
<path d="M23 49q1.5-1 3 0M38 50q1.5-1 3 0" fill="none" stroke="#B9AE9C" stroke-width="1" stroke-linecap="round"/>
<g fill="#D9434F" stroke="#2B2530" stroke-width="1.5" stroke-linejoin="round"><use href="#ng-a-fish"/></g>
<path d="M20 35L23 30.5M42 34.5L44.5 30.5" stroke="#F28A92" stroke-width="2.2" stroke-linecap="round"/>
<ellipse cx="27" cy="43" rx="1.8" ry="2.2" fill="#2B2530"/><circle cx="27.6" cy="42.2" r=".7" fill="#fff"/>
<ellipse cx="37" cy="43" rx="1.8" ry="2.2" fill="#2B2530"/><circle cx="37.6" cy="42.2" r=".7" fill="#fff"/>
<path d="M30.5 46.5q1.5 1.4 3 0" fill="none" stroke="#2B2530" stroke-width="1.4" stroke-linecap="round"/>
<ellipse cx="23.5" cy="46" rx="2.2" ry="1.2" fill="#FF9BB0" opacity=".8"/><ellipse cx="40.5" cy="46" rx="2.2" ry="1.2" fill="#FF9BB0" opacity=".8"/>
</symbol>
<symbol id="ng-a-cheer" viewBox="0 0 64 64">
<ellipse cx="32" cy="58.5" rx="14" ry="2.2" fill="#2B2530" opacity=".14"/>
<g fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round"><use href="#ng-a-feet"/><use href="#ng-a-rice"/><use href="#ng-a-fish"/></g>
<g fill="none" stroke-linecap="round">
<path d="M16 42Q10 37 10 30M48 42Q54 37 54 30" stroke="#fff" stroke-width="8.5"/>
<path d="M16 42Q10 37 10 30M48 42Q54 37 54 30" stroke="#2B2530" stroke-width="5.2"/>
<path d="M16 42Q10 37 10 30M48 42Q54 37 54 30" stroke="#FFFBF2" stroke-width="2.4"/>
</g>
<g fill="#FFFBF2" stroke="#2B2530" stroke-width="1.5"><use href="#ng-a-feet"/><use href="#ng-a-rice"/></g>
<path d="M23 49q1.5-1 3 0M38 50q1.5-1 3 0M34 39q1.5-1 3 0" fill="none" stroke="#B9AE9C" stroke-width="1" stroke-linecap="round"/>
<g fill="#D9434F" stroke="#2B2530" stroke-width="1.5" stroke-linejoin="round"><use href="#ng-a-fish"/></g>
<path d="M20 35L23 30.5M42 34.5L44.5 30.5" stroke="#F28A92" stroke-width="2.2" stroke-linecap="round"/>
<path d="M25 44l2-2.2 2 2.2M35 44l2-2.2 2 2.2" fill="none" stroke="#2B2530" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M30 46q2 3.4 4 0Z" fill="#2B2530" stroke="#2B2530" stroke-width="1" stroke-linejoin="round"/>
<ellipse cx="23.5" cy="46.5" rx="2.2" ry="1.2" fill="#FF9BB0" opacity=".8"/><ellipse cx="40.5" cy="46.5" rx="2.2" ry="1.2" fill="#FF9BB0" opacity=".8"/>
<path d="M7.5 16.8Q7.5 21 11.7 21Q7.5 21 7.5 25.2Q7.5 21 3.3 21Q7.5 21 7.5 16.8Z M57 16.0Q57 19.5 60.5 19.5Q57 19.5 57 23.0Q57 19.5 53.5 19.5Q57 19.5 57 16.0Z" fill="#FFD45C" stroke="#2B2530" stroke-width="1" stroke-linejoin="round"/>
</symbol>
<symbol id="ng-a-cheer-plain" viewBox="0 0 64 64">
<ellipse cx="32" cy="58.5" rx="14" ry="2.2" fill="#2B2530" opacity=".14"/>
<g fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round"><use href="#ng-a-feet"/><use href="#ng-a-rice"/><use href="#ng-a-fish"/></g>
<g fill="none" stroke-linecap="round">
<path d="M16 42Q10 37 10 30M48 42Q54 37 54 30" stroke="#fff" stroke-width="8.5"/>
<path d="M16 42Q10 37 10 30M48 42Q54 37 54 30" stroke="#2B2530" stroke-width="5.2"/>
<path d="M16 42Q10 37 10 30M48 42Q54 37 54 30" stroke="#FFFBF2" stroke-width="2.4"/>
</g>
<g fill="#FFFBF2" stroke="#2B2530" stroke-width="1.5"><use href="#ng-a-feet"/><use href="#ng-a-rice"/></g>
<g fill="#D9434F" stroke="#2B2530" stroke-width="1.5" stroke-linejoin="round"><use href="#ng-a-fish"/></g>
<path d="M20 35L23 30.5M42 34.5L44.5 30.5" stroke="#F28A92" stroke-width="2.2" stroke-linecap="round"/>
<path d="M25 44l2-2.2 2 2.2M35 44l2-2.2 2 2.2" fill="none" stroke="#2B2530" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M30 46q2 3.4 4 0Z" fill="#2B2530" stroke="#2B2530" stroke-width="1" stroke-linejoin="round"/>
<ellipse cx="23.5" cy="46.5" rx="2.2" ry="1.2" fill="#FF9BB0" opacity=".8"/><ellipse cx="40.5" cy="46.5" rx="2.2" ry="1.2" fill="#FF9BB0" opacity=".8"/>
</symbol>
<symbol id="ng-a-sad" viewBox="0 0 64 64">
<ellipse cx="32" cy="58.5" rx="13" ry="2" fill="#2B2530" opacity=".14"/>
<g fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><use href="#ng-a-feet"/><use href="#ng-a-rice" transform="translate(0 1.5)"/><use href="#ng-a-fish" transform="translate(0 4) rotate(5 32 34)"/></g>
<g fill="none" stroke-linecap="round">
<path d="M16.5 46Q14 50 15 54M47.5 46Q50 50 49 54" stroke="#fff" stroke-width="8.5"/><path d="M16.5 46Q14 50 15 54M47.5 46Q50 50 49 54" stroke="#2B2530" stroke-width="5.2"/><path d="M16.5 46Q14 50 15 54M47.5 46Q50 50 49 54" stroke="#FFFBF2" stroke-width="2.4"/>
</g>
<g fill="#FFFBF2" stroke="#2B2530" stroke-width="1.5"><use href="#ng-a-feet"/><use href="#ng-a-rice" transform="translate(0 1.5)"/></g>
<path d="M23 51q1.5-1 3 0M38 51.5q1.5-1 3 0" fill="none" stroke="#B9AE9C" stroke-width="1" stroke-linecap="round"/>
<g transform="translate(0 4) rotate(5 32 34)">
<g fill="#D9434F" stroke="#2B2530" stroke-width="1.5" stroke-linejoin="round"><use href="#ng-a-fish"/></g>
<path d="M20 35L23 30.5M42 34.5L44.5 30.5" stroke="#F28A92" stroke-width="2.2" stroke-linecap="round"/>
</g>
<path d="M24 43.2L28 42M40 43.2L36 42" fill="none" stroke="#2B2530" stroke-width="1.3" stroke-linecap="round"/>
<ellipse cx="27" cy="46.4" rx="1.6" ry="1.8" fill="#2B2530"/><ellipse cx="37" cy="46.4" rx="1.6" ry="1.8" fill="#2B2530"/>
<path d="M30 50.6q2-1.6 4 0" fill="none" stroke="#2B2530" stroke-width="1.4" stroke-linecap="round"/>
<path d="M41.8 47.5q1.4 2.2 0 3.2q-1.4-1 0-3.2Z" fill="#9FD2F5" stroke="#2B2530" stroke-width=".8"/>
</symbol>
<symbol id="ng-a-sleepy" viewBox="0 0 64 64">
<ellipse cx="32" cy="58.5" rx="14" ry="2.2" fill="#2B2530" opacity=".14"/>
<g fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round"><use href="#ng-a-feet"/><use href="#ng-a-rice"/><use href="#ng-a-fish" transform="translate(0 2)"/></g>
<g fill="#FFFBF2" stroke="#2B2530" stroke-width="1.5"><use href="#ng-a-feet"/><use href="#ng-a-rice"/></g>
<path d="M22.5 51.5q1.5-1 3 0M38.5 52q1.5-1 3 0" fill="none" stroke="#B9AE9C" stroke-width="1" stroke-linecap="round"/>
<g transform="translate(0 2)">
<g fill="#D9434F" stroke="#2B2530" stroke-width="1.5" stroke-linejoin="round"><use href="#ng-a-fish"/></g>
<path d="M20 35L23 30.5M42 34.5L44.5 30.5" stroke="#F28A92" stroke-width="2.2" stroke-linecap="round"/>
</g>
<path d="M25 43.5q2 1.6 4 0M35 43.5q2 1.6 4 0" fill="none" stroke="#2B2530" stroke-width="1.4" stroke-linecap="round"/>
<circle cx="32" cy="47" r="1.1" fill="none" stroke="#2B2530" stroke-width="1.2"/>
<ellipse cx="23.5" cy="46" rx="2.2" ry="1.2" fill="#FF9BB0" opacity=".8"/><ellipse cx="40.5" cy="46" rx="2.2" ry="1.2" fill="#FF9BB0" opacity=".8"/>
<g fill="none" stroke-linecap="round">
<path d="M18 49Q24 52.5 30 51M46 49Q40 52.5 34 51" stroke="#fff" stroke-width="8.5"/>
<path d="M18 49Q24 52.5 30 51M46 49Q40 52.5 34 51" stroke="#2B2530" stroke-width="5.2"/>
<path d="M18 49Q24 52.5 30 51M46 49Q40 52.5 34 51" stroke="#FFFBF2" stroke-width="2.4"/>
</g>
<g fill="none" stroke-linecap="round" stroke-linejoin="round"><use href="#ng-z" stroke="#fff" stroke-width="3.5"/><use href="#ng-z" stroke="#2B2530" stroke-width="1.4"/></g>
</symbol>
<symbol id="ng-spark-y" viewBox="-10 -10 20 20"><path d="M0-8Q0 0 8 0Q0 0 0 8Q0 0-8 0Q0 0 0-8Z" fill="#fff" stroke="#fff" stroke-width="4" stroke-linejoin="round"/><path d="M0-8Q0 0 8 0Q0 0 0 8Q0 0-8 0Q0 0 0-8Z" fill="#FFD45C" stroke="#2B2530" stroke-width="1.2" stroke-linejoin="round"/></symbol>
<symbol id="ng-spark-p" viewBox="-10 -10 20 20"><path d="M0-8Q0 0 8 0Q0 0 0 8Q0 0-8 0Q0 0 0-8Z" fill="#fff" stroke="#fff" stroke-width="4" stroke-linejoin="round"/><path d="M0-8Q0 0 8 0Q0 0 0 8Q0 0-8 0Q0 0 0-8Z" fill="#F28A92" stroke="#2B2530" stroke-width="1.2" stroke-linejoin="round"/></symbol>
<symbol id="ng-cloud" viewBox="0 0 108 64" overflow="visible">
<path d="M24 40a14 14 0 0 1 4-27a20 20 0 0 1 36-4a16 16 0 0 1 22 15a12 12 0 0 1-2 24H28a12 12 0 0 1-4-8Z" fill="#fff" stroke="#fff" stroke-width="6" stroke-linejoin="round"/>
<path d="M24 40a14 14 0 0 1 4-27a20 20 0 0 1 36-4a16 16 0 0 1 22 15a12 12 0 0 1-2 24H28a12 12 0 0 1-4-8Z" fill="#D5D9E2" stroke="#2B2530" stroke-width="2" stroke-linejoin="round"/>
<path d="M40 30q6-4 12 0" fill="none" stroke="#AEB5C2" stroke-width="2" stroke-linecap="round"/>
</symbol>
<symbol id="ng-drop" viewBox="0 0 8 12"><path d="M4 1Q8 7 4 11Q0 7 4 1Z" fill="#9FD2F5" stroke="#2B2530" stroke-width="1"/></symbol>
<symbol id="ng-a-idea" viewBox="0 0 64 64">
<ellipse cx="32" cy="58.5" rx="14" ry="2.2" fill="#2B2530" opacity=".14"/>
<g fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round"><use href="#ng-a-feet"/><use href="#ng-a-rice"/><use href="#ng-a-fish"/></g>
<g fill="none" stroke-linecap="round">
<path d="M48 42Q55 36 54 25M16 44Q11 46 11 50" stroke="#fff" stroke-width="8.5"/>
<path d="M48 42Q55 36 54 25M16 44Q11 46 11 50" stroke="#2B2530" stroke-width="5.2"/>
<path d="M48 42Q55 36 54 25M16 44Q11 46 11 50" stroke="#FFFBF2" stroke-width="2.4"/>
</g>
<g fill="#FFFBF2" stroke="#2B2530" stroke-width="1.5"><use href="#ng-a-feet"/><use href="#ng-a-rice"/></g>
<path d="M23 49q1.5-1 3 0M38 50q1.5-1 3 0" fill="none" stroke="#B9AE9C" stroke-width="1" stroke-linecap="round"/>
<g fill="#D9434F" stroke="#2B2530" stroke-width="1.5" stroke-linejoin="round"><use href="#ng-a-fish"/></g>
<path d="M20 35L23 30.5M42 34.5L44.5 30.5" stroke="#F28A92" stroke-width="2.2" stroke-linecap="round"/>
<circle cx="27" cy="42.6" r="2.5" fill="#2B2530"/><circle cx="27.9" cy="41.7" r=".9" fill="#fff"/>
<circle cx="37" cy="42.6" r="2.5" fill="#2B2530"/><circle cx="37.9" cy="41.7" r=".9" fill="#fff"/>
<ellipse cx="32" cy="47.8" rx="1.6" ry="1.9" fill="#2B2530"/>
<ellipse cx="23.5" cy="46.5" rx="2.2" ry="1.2" fill="#FF9BB0" opacity=".8"/><ellipse cx="40.5" cy="46.5" rx="2.2" ry="1.2" fill="#FF9BB0" opacity=".8"/>
</symbol>
<symbol id="ng-a-lookup" viewBox="0 0 64 64">
<ellipse cx="32" cy="58.5" rx="14" ry="2.2" fill="#2B2530" opacity=".14"/>
<g fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><use href="#ng-a-feet"/><use href="#ng-a-rice"/><use href="#ng-a-fish"/></g>
<g fill="none" stroke-linecap="round">
<path d="M16 44Q11 46 11 50M48 44Q53 46 53 50" stroke="#fff" stroke-width="8.5"/><path d="M16 44Q11 46 11 50M48 44Q53 46 53 50" stroke="#2B2530" stroke-width="5.2"/><path d="M16 44Q11 46 11 50M48 44Q53 46 53 50" stroke="#FFFBF2" stroke-width="2.4"/>
</g>
<g fill="#FFFBF2" stroke="#2B2530" stroke-width="1.5"><use href="#ng-a-feet"/><use href="#ng-a-rice"/></g>
<g fill="#D9434F" stroke="#2B2530" stroke-width="1.5" stroke-linejoin="round"><use href="#ng-a-fish"/></g>
<path d="M20 35L23 30.5M42 34.5L44.5 30.5" stroke="#F28A92" stroke-width="2.2" stroke-linecap="round"/>
<ellipse cx="27.4" cy="42" rx="1.8" ry="2.2" fill="#2B2530"/><circle cx="28" cy="41.2" r=".7" fill="#fff"/>
<ellipse cx="37.4" cy="42" rx="1.8" ry="2.2" fill="#2B2530"/><circle cx="38" cy="41.2" r=".7" fill="#fff"/>
<path d="M31 47h2.4" fill="none" stroke="#2B2530" stroke-width="1.4" stroke-linecap="round"/><ellipse cx="23.5" cy="46" rx="2.2" ry="1.2" fill="#FF9BB0" opacity=".8"/><ellipse cx="40.5" cy="46" rx="2.2" ry="1.2" fill="#FF9BB0" opacity=".8"/><path d="M23 49q1.5-1 3 0M38 50q1.5-1 3 0" fill="none" stroke="#B9AE9C" stroke-width="1" stroke-linecap="round"/>
</symbol>
<symbol id="ng-bulb" viewBox="-32 -36 64 72">
<g stroke="#fff" stroke-width="7" stroke-linecap="round" fill="#fff"><path d="M-21-20l-4-4M21-20l4-4M-25 -2h-1M25-2h1M0-29v-1"/><circle cx="0" cy="-6" r="13"/><rect x="-7" y="7" width="14" height="11" rx="2"/></g>
<g stroke="#2B2530" stroke-width="2.4" stroke-linecap="round"><path d="M-21-20l-4-4M21-20l4-4M-25 -2h-1M25-2h1M0-27v-2"/></g>
<circle cx="0" cy="-6" r="13" fill="#FFD45C" stroke="#2B2530" stroke-width="2"/>
<path d="M-5-10q2-5 7-5" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>
<rect x="-7" y="7" width="14" height="11" rx="2" fill="#C9C2B4" stroke="#2B2530" stroke-width="2"/>
<path d="M-7 11.5h14M-7 15h14" stroke="#2B2530" stroke-width="1.4"/>
</symbol>
<symbol id="ng-card-plain" viewBox="0 0 34 24"><rect x="2" y="2" width="30" height="20" rx="3.5" fill="#fff" stroke="#fff" stroke-width="4"/><rect x="2" y="2" width="30" height="20" rx="3.5" fill="#FFFFFF" stroke="#2B2530" stroke-width="1.6"/></symbol>
`;

/** The symbols, once per page (App renders it). Hidden from everyone. */
export function NigiDefs() {
  return <svg className="ng-defs" width="0" height="0" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: `<defs>${DEFS}</defs>` }} />;
}

export type Pose = 'calm' | 'wave' | 'cheer' | 'cheer-plain' | 'sad' | 'sleepy' | 'idea' | 'lookup';

/** One pose of Nigi as a sticker. Decorative: the words around it carry the meaning. */
export function NigiPose({ pose, className, style, crop = false }: { pose: Pose; className?: string; style?: CSSProperties; crop?: boolean }) {
  // `crop` trims the empty sky above Nigi, so a small Nigi (Today's 56px ring) fills its space.
  return (
    <svg className={className ? `mascot ${className}` : 'mascot'} viewBox={crop ? '7 22 50 40' : '0 0 64 64'} aria-hidden="true" focusable="false" style={style}>
      <use href={`#ng-a-${pose}`} x="0" y="0" width="64" height="64" />
    </svg>
  );
}

/** A sparkle in Nigi's yellow or pink, with the sticker line and white die-cut (never emoji, never the accent). */
export function Sparkle({ colour, className, style }: { colour: 'y' | 'p'; className?: string; style?: CSSProperties }) {
  return (
    <svg className={className ? `spark ${className}` : 'spark'} viewBox="-10 -10 20 20" aria-hidden="true" focusable="false" style={style}>
      <use href={`#ng-spark-${colour}`} />
    </svg>
  );
}
