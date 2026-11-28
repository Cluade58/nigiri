// R-C2 (D144, LS-19G; mockups/r-c2-plan.md §2, §5 T1–T9): compareTyped and expectedOf. Pure, no storage.
import { describe, expect, it } from 'vitest';
import { TYPED_STATUS, acceptForSave, acceptLines, compareTyped, expectedOf, isBlankAttempt, isOneLine, normaliseTyped, type CompareResult } from '../src/lib/answerCheck';

const level = (attempt: string, expected: string, accept: string[] = []) => compareTyped(attempt, expected, accept)?.level ?? null;

describe('T1 match: the same text once both sides are normalised', () => {
  it.each([
    ['Paris', 'Paris'],
    ['  Paris ', 'Paris'],
    ['New  York', 'New York'],
    ['New\nYork', 'New York'],
    ['New\r\nYork', 'New York'],
    ['New\tYork', 'New York'],
    ['New York', 'New York'],
    // NFC: a precomposed é and e + a combining acute are the same letter.
    ['sé', 'sé'],
    ['sé', 'sé'],
    ['Paris', '**Paris**'],
    ['**Paris**', 'Paris'],
  ])('%j against %j', (attempt, expected) => {
    expect(compareTyped(attempt, expected, [])).toEqual({ level: 'match', via: null });
  });
});

describe('T2 case', () => {
  it('paris against Paris: same words, different capitals', () => {
    expect(compareTyped('paris', 'Paris', [])).toEqual({ level: 'case', via: null });
  });
});

describe('T3 accents (lower case, NFD, marks removed)', () => {
  it.each([
    ['si', 'sí'],
    ['sí', 'si'],
    ['Si', 'sí'],
  ])('%j against %j', (attempt, expected) => {
    expect(compareTyped(attempt, expected, [])).toEqual({ level: 'accents', via: null });
  });
});

describe('T4, T5 Also accept entries', () => {
  it('T4 si against sí with accept ["si"]: match, via the entry', () => {
    expect(compareTyped('si', 'sí', ['si'])).toEqual({ level: 'match', via: 'si' });
  });
  it('T5 paris against Lyon with accept ["Paris"]: case, via the entry', () => {
    expect(compareTyped('paris', 'Lyon', ['Paris'])).toEqual({ level: 'case', via: 'Paris' });
  });
  it('T5 Paris against paris with accept ["Paris"]: match via the entry beats case against the answer', () => {
    expect(compareTyped('Paris', 'paris', ['Paris'])).toEqual({ level: 'match', via: 'Paris' });
  });
  it('the answer wins a tie at the same level: via is null', () => {
    expect(compareTyped('Paris', 'Paris', ['Paris'])).toEqual({ level: 'match', via: null });
  });
  it('an entry is normalised like the answer, and reported as stored', () => {
    expect(compareTyped('2(x + 1)', '2(x+1)', ['**2(x + 1)**'])).toEqual({ level: 'match', via: '**2(x + 1)**' });
  });
});

describe('T6 compare: punctuation, signs, units, digits and letters stay significant', () => {
  it.each([
    ['Paris.', 'Paris'],
    ['5kg', '5 kg'],
    ['-5', '5'],
    ['2x+2', '2(x+1)'],
    ['H2O', 'H₂O'],
    ['m2', 'm²'],
    ['0,5', '0.5'],
    ['Lodz', 'Łódź'],
    ['5 m', '5 km'],
  ])('%j against %j', (attempt, expected) => {
    expect(compareTyped(attempt, expected, [])).toEqual({ level: 'compare', via: null });
  });
});

describe('T7 folds: curly apostrophes and quotes, dash variants', () => {
  it.each([
    ['don’t', "don't"],
    ["don't", 'don’t'],
    ['donʼt', "don't"],
    ['“yes”', '"yes"'],
    ['1914-1918', '1914–1918'],
    ['1914—1918', '1914-1918'],
    ['−5', '-5'],
  ])('%j against %j', (attempt, expected) => {
    expect(level(attempt, expected)).toBe('match');
  });
});

describe('T8 no status (side by side only)', () => {
  it('an expected list, even typed identically', () => {
    expect(compareTyped('- a\n- b', '- a\n- b', [])).toBeNull();
    expect(compareTyped('a b', '- a\n- b', [])).toBeNull();
  });
  it('an expected answer of 81 plain characters (80 still gets one)', () => {
    const long = 'x'.repeat(81);
    expect(compareTyped(long, long, [])).toBeNull();
    expect(compareTyped('x'.repeat(80), 'x'.repeat(80), [])).toEqual({ level: 'match', via: null });
  });
  it('an expected answer of several lines', () => {
    expect(compareTyped('a b', 'a\nb', [])).toBeNull();
  });
  it('an empty attempt, or one of spaces only', () => {
    expect(compareTyped('', 'Paris', [])).toBeNull();
    expect(compareTyped('   \n ', 'Paris', [])).toBeNull();
  });
  it('an expected answer that is empty once normalised (only bold marks around a space)', () => {
    expect(compareTyped('x', '** **', [])).toBeNull();
  });
  it('LS-19G lists a lone ** here; under §2 an unclosed ** stays, so it is compared as text (reported, not bent)', () => {
    expect(normaliseTyped('**')).toBe('**');
    expect(compareTyped('**', '**', [])).toEqual({ level: 'match', via: null });
    expect(compareTyped('x', '**', [])).toEqual({ level: 'compare', via: null });
  });
});

describe('T9 every result has exactly one of the four status lines, and none says right or wrong', () => {
  const cases: [string, string, string[]][] = [
    ['Paris', 'Paris', []],
    ['paris', 'Paris', []],
    ['si', 'sí', []],
    ['Lyon', 'Paris', []],
    ['si', 'sí', ['si']],
    ['paris', 'Lyon', ['Paris']],
  ];
  it('maps each level to its line', () => {
    const seen = new Set<string>();
    for (const [a, e, acc] of cases) {
      const r = compareTyped(a, e, acc) as CompareResult;
      expect(r).not.toBeNull();
      const line = TYPED_STATUS[r.level];
      expect(['Matches.', 'Same words, different capitals.', 'Check the accents.', 'Compare your answer.']).toContain(line);
      seen.add(line);
    }
    expect(seen.size).toBe(4);
  });
  it('no line uses right, correct, wrong or perfect, or names a rating', () => {
    for (const line of Object.values(TYPED_STATUS)) {
      expect(line).not.toMatch(/\b(right|correct|wrong|perfect|again|hard|good|easy)\b/i);
      expect(line.endsWith('.')).toBe(true);
    }
  });
});

describe('expectedOf', () => {
  const note = { front: 'la manzana', back: 'the apple', acceptFront: ['manzana'], acceptBack: ['apple'] };
  it('the forward card expects the back with Also accept for Back', () => {
    expect(expectedOf(note, 'fwd')).toEqual({ answer: 'the apple', accept: ['apple'] });
  });
  it('the reverse card expects the front with Also accept for Front', () => {
    expect(expectedOf(note, 'rev')).toEqual({ answer: 'la manzana', accept: ['manzana'] });
    expect(compareTyped('manzana', ...(Object.values(expectedOf(note, 'rev')) as [string, string[]]))).toEqual({ level: 'match', via: 'manzana' });
  });
  it('a note without lists expects no entries', () => {
    expect(expectedOf({ front: 'a', back: 'b' }, 'fwd')).toEqual({ answer: 'b', accept: [] });
  });
});

describe('the field and the Also accept lines', () => {
  it('one line or several', () => {
    expect(isOneLine('2(x+1)')).toBe(true);
    expect(isOneLine('- a\n- b')).toBe(false);
    expect(isOneLine('a\r\nb')).toBe(false);
  });
  it('Nothing typed: empty or spaces only', () => {
    expect(isBlankAttempt('')).toBe(true);
    expect(isBlankAttempt(' \n\t')).toBe(true);
    expect(isBlankAttempt(' a ')).toBe(false);
  });
  it('lines are trimmed, blank ones dropped', () => {
    expect(acceptLines('  si \n\n yes please\r\n ')).toEqual(['si', 'yes please']);
  });
  it('a field on screen with 11 lines stops the save; a hidden one is kept when it fits', () => {
    const eleven = Array.from({ length: 11 }, (_, i) => `a${i}`).join('\n');
    expect(acceptForSave({ back: eleven, front: '' }, { back: true, front: false })).toEqual({ lists: { back: undefined, front: [] }, error: { side: 'back', count: 11 } });
    expect(acceptForSave({ back: 'x\ny', front: 'z' }, { back: false, front: false })).toEqual({ lists: { back: ['x', 'y'], front: ['z'] }, error: null });
    expect(acceptForSave({ back: eleven, front: eleven }, { back: true, front: true }).error).toEqual({ side: 'back', count: 11 });
  });
  it('D146(4), (6): a list an unticked box hides with more than 10 lines stops the save too, with its real count', () => {
    const lines = (n: number) => Array.from({ length: n }, (_, i) => `a${i}`).join('\n');
    // Box unticked (nothing shown): Back first, then Front; the error is marked hidden and nothing over 10 is sent.
    expect(acceptForSave({ back: 'x\ny', front: lines(12) }, { back: false, front: false })).toEqual({
      lists: { back: ['x', 'y'], front: undefined },
      error: { side: 'front', count: 12, hidden: 'type' },
    });
    expect(acceptForSave({ back: lines(11), front: lines(13) }, { back: false, front: false }).error).toEqual({ side: 'back', count: 11, hidden: 'type' });
    // Blank lines don't count: 10 lines and two blank ones is fine.
    expect(acceptForSave({ back: `${lines(10)}\n\n `, front: '' }, { back: false, front: false })).toEqual({ lists: { back: lines(10).split('\n'), front: [] }, error: null });
    // D146(6): box ticked, Front hidden only by Both directions: it stops the save too, its line under Both directions.
    expect(acceptForSave({ back: 'x', front: lines(12) }, { back: true, front: false })).toEqual({
      lists: { back: ['x'], front: undefined },
      error: { side: 'front', count: 12, hidden: 'both' },
    });
    // Back on screen and over goes first; Front hidden by Both directions with 10 lines is kept.
    expect(acceptForSave({ back: lines(11), front: lines(12) }, { back: true, front: false }).error).toEqual({ side: 'back', count: 11 });
    expect(acceptForSave({ back: 'x', front: lines(10) }, { back: true, front: false })).toEqual({ lists: { back: ['x'], front: lines(10).split('\n') }, error: null });
  });
});
