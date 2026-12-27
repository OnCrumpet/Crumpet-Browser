// Small JSON files in the user data folder. Written whole, to a temporary
// name first, so a power cut leaves the old file rather than half a new one.
import {
  chmodSync,
  closeSync,
  existsSync,
  fsyncSync,
  linkSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname } from 'node:path';

/** Undefined when the file is missing or cannot be parsed. Only the second is a problem, and is passed to `onProblem`. */
export function readJson(file: string, onProblem: (why: string) => void = () => undefined): unknown {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') onProblem(String(err).slice(0, 200));
    return undefined;
  }
}

export interface WriteOptions {
  /**
   * For a file that holds what the person made or chose, which nothing can
   * bring back. When the one there cannot be read (a comma too many, a
   * damaged disk) it is kept under a name of its own first: it was taken for
   * empty when it was read, so what is written now has nothing of it. And
   * the new one is on the disk before it takes the old one's name, where a
   * power cut could otherwise leave the name with nothing in it. (Not done
   * for every file: waiting for a slow disk holds up the whole browser, and
   * some are written at every page.)
   */
  irreplaceable?: boolean;
  /** The file's mode, for one only the person may read. */
  mode?: number;
}

/** How many unreadable files of one name are kept; past that, the newest takes the last name. */
const MOST_BROKEN = 9;
/** The names unreadable files are kept under: "x.json.broken", then "x.json.broken-2"... */
const brokenNames = (file: string): string[] =>
  Array.from({ length: MOST_BROKEN }, (_, i) => `${file}.broken${i ? `-${i + 1}` : ''}`);

/**
 * Keeps the file under another name when it is there and cannot be read. Throws when that fails: then it must not be
 * written over. It gets a second name and keeps its own until the new file takes that: with the file gone for a
 * moment, a power cut right then would take a parental lock off (main/lock.ts). Where a file can have
 * only one name (a folder, some disks) it is moved.
 */
function setAside(file: string): void {
  let problem = false;
  readJson(file, () => (problem = true));
  if (!problem) return;
  const names = brokenNames(file);
  const to = names.find((name) => !existsSync(name)) ?? names.at(-1)!;
  try {
    if (existsSync(to)) rmSync(to, { force: true });
    linkSync(file, to);
  } catch {
    renameSync(file, to);
  }
  console.error(`[longboard] ${file} could not be read; it is kept as ${to}`);
}

/**
 * Removes the unreadable files kept beside `file`, and one a power cut left half way: they may hold what the person
 * has just asked to have cleared. Never throws, and one that will not go does not keep the others: then the answer
 * is false.
 */
export function forgetBroken(file: string): boolean {
  let gone = true;
  for (const name of [`${file}.tmp`, ...brokenNames(file)])
    try {
      // What was set aside may be a folder.
      rmSync(name, { force: true, recursive: !name.endsWith('.tmp') });
    } catch (err) {
      gone = false;
      console.error(`[longboard] could not remove ${name}: ${String(err).slice(0, 200)}`);
    }
  return gone;
}

/** Never throws: a failure is logged, the old file stays, and the answer is false. */
export function writeJson(file: string, value: unknown, { irreplaceable = false, mode }: WriteOptions = {}): boolean {
  const tmp = `${file}.tmp`;
  try {
    mkdirSync(dirname(file), { recursive: true });
    // One left from before would keep the mode it had.
    if (mode !== undefined) rmSync(tmp, { force: true });
    const fd = openSync(tmp, 'w', mode);
    try {
      writeFileSync(fd, `${JSON.stringify(value, null, 2)}\n`);
      if (irreplaceable) fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    if (mode !== undefined)
      try {
        chmodSync(tmp, mode);
      } catch {
        // a filesystem without permissions
      }
    if (irreplaceable) setAside(file);
    renameSync(tmp, file);
    return true;
  } catch (err) {
    console.error(`[longboard] could not save ${file}: ${String(err).slice(0, 200)}`);
    // Half a file is of no use, and on a full disk it is in the way.
    try {
      rmSync(tmp, { force: true });
    } catch {
      // it is written over the next time
    }
    return false;
  }
}
