// Which versions of Crumpet Browser an entry in the catalogue's index is for
// (docs/VERSIONING.md). A range is written as npm writes one, in the small
// part of that syntax the catalogue needs: comparisons joined by spaces (all
// must hold) and alternatives joined by "||". Pure, so every case is tested.

/** A version's three numbers. Pre-release names are not versions here. */
export type Version = readonly [number, number, number];

const VERSION = /^(\d{1,5})\.(\d{1,5})\.(\d{1,5})$/;
const COMPARISON = /^(>=|<=|>|<|=)?(\d{1,5}\.\d{1,5}\.\d{1,5})$/;
const MAX_RANGE = 200;

type Operator = '>=' | '<=' | '>' | '<' | '=';
interface Comparison {
  op: Operator;
  version: Version;
}
/** Alternatives, each a list of comparisons that must all hold. */
export type Range = Comparison[][];

/** The numbers of a version such as "0.5.1"; null for anything else. */
export function parseVersion(text: unknown): Version | null {
  const m = typeof text === 'string' ? VERSION.exec(text.trim()) : null;
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** Below zero when `a` comes before `b`, zero when they are the same, above zero after. */
export function compareVersions(a: Version, b: Version): number {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
  return 0;
}

/**
 * Reads a range such as ">=0.5.1", ">=0.5.1 <0.6.0" or "<0.5.1 || >=0.7.0".
 * Null when it is not one this version can read: an entry with such a range
 * is not for this version, rather than for every version.
 */
export function parseRange(text: unknown): Range | null {
  if (typeof text !== 'string' || text.length > MAX_RANGE) return null;
  const alternatives = text.split('||').map((part) => part.trim());
  const range: Range = [];
  for (const part of alternatives) {
    if (!part) return null;
    const set: Comparison[] = [];
    // ">= 0.5.1" is read as ">=0.5.1", as npm does.
    for (const word of part.replace(/(>=|<=|>|<|=)\s+/g, '$1').split(/\s+/)) {
      const m = COMPARISON.exec(word);
      if (!m) return null;
      set.push({ op: (m[1] ?? '=') as Operator, version: parseVersion(m[2])! });
    }
    range.push(set);
  }
  return range;
}

function holds(c: Comparison, v: Version): boolean {
  const d = compareVersions(v, c.version);
  switch (c.op) {
    case '>=':
      return d >= 0;
    case '>':
      return d > 0;
    case '<=':
      return d <= 0;
    case '<':
      return d < 0;
    default:
      return d === 0;
  }
}

/** True when `version` is in the range. */
export function inRange(range: Range, version: Version): boolean {
  return range.some((set) => set.every((c) => holds(c, version)));
}

/**
 * True when the range leaves `version` out only for being too old: in one of
 * its alternatives every comparison that fails asks for a later version.
 * That is the case Settings tells the person about ("a newer version of
 * Crumpet Browser supports this site better"); a range that has left this
 * version behind says nothing.
 */
export function wantsNewer(range: Range, version: Version): boolean {
  if (inRange(range, version)) return false;
  return range.some((set) => {
    const failing = set.filter((c) => !holds(c, version));
    if (!failing.every((c) => c.op === '>=' || c.op === '>' || c.op === '=')) return false;
    // Something later must also satisfy the whole alternative, or nothing is.
    const needed = failing.reduce((a, c) => (compareVersions(c.version, a.version) > 0 ? c : a));
    const later: Version =
      needed.op === '>' ? [needed.version[0], needed.version[1], needed.version[2] + 1] : needed.version;
    return set.every((c) => holds(c, later));
  });
}
