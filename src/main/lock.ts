// Hashing for the parental lock (shared/lock.ts). The PIN is never written
// down or logged; what is kept is a salted scrypt hash. And the lock's file,
// which is kept twice: one damaged file must not leave a child's browser open.
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { LOST_PIN, hasPin, isPin, parseLock, type Lock } from '../shared/lock';
import { forgetBroken, readJson, writeJson } from './store';

const digest = (pin: string, salt: string): Buffer => scryptSync(pin, Buffer.from(salt, 'hex'), 32);

/** A new lock for a PIN. */
export function makeLock(pin: string, homeOnly: boolean, youtube?: boolean): Lock {
  const salt = randomBytes(16).toString('hex');
  return { salt, hash: digest(pin, salt).toString('hex'), homeOnly, ...(youtube === undefined ? {} : { youtube }) };
}

/** True when `pin` is the lock's PIN. */
export function checkPin(lock: Lock, pin: unknown): boolean {
  if (!isPin(pin)) return false;
  const want = Buffer.from(lock.hash, 'hex');
  const got = digest(pin, lock.salt);
  return want.length === got.length && timingSafeEqual(want, got);
}

const fileIn = (folder: string): string => join(folder, 'lock.json');
const copyIn = (folder: string): string => join(folder, 'lock-copy.json');

/** Once the lock is off: damaged files kept beside it may hold its PIN, which is quickly worked out from the hash. */
const forgetDamaged = (folder: string): void => {
  forgetBroken(fileIn(folder));
  forgetBroken(copyIn(folder));
};

/**
 * The lock kept in `folder`, or null when none is set. Only a missing
 * lock.json says that: deleting it is the way out for whoever forgot the PIN
 * (its copy goes with it). One that is there and holds no lock is damaged:
 * then the copy counts and is put back in its place, and without one
 * `onLost` is told and LOST_PIN stands in.
 */
export function readLock(folder: string, onLost: (why: string) => void = () => undefined): Lock | null {
  let why = 'it holds no lock';
  let missing = true;
  const raw = readJson(fileIn(folder), (problem) => {
    why = problem;
    missing = false;
  });
  if (raw === undefined && missing) {
    try {
      rmSync(copyIn(folder), { force: true });
    } catch {
      // it is not looked at while there is no lock.json, and written over with the next lock
    }
    forgetDamaged(folder);
    return null;
  }
  const lock = parseLock(raw);
  if (lock) {
    // lock.json is written first, so it is the newer one. A lock set by 0.6.0 or before has no copy,
    // and one whose copy could not be saved has an old one, which must not bring an old PIN back.
    if (JSON.stringify(parseLock(readJson(copyIn(folder)))) !== JSON.stringify(lock))
      writeJson(copyIn(folder), lock, { irreplaceable: true });
    return lock;
  }
  const copy = parseLock(readJson(copyIn(folder)));
  if (!copy) {
    onLost(why);
    return LOST_PIN;
  }
  console.error(`[longboard] lock.json could not be read (${why}); its copy is used`);
  writeLock(folder, copy);
  return copy;
}

/** Keeps the lock, or takes it off with null. Never throws; false when the next start will not find it so. */
export function writeLock(folder: string, lock: Lock | null): boolean {
  if (hasPin(lock)) {
    // The copy is never ahead of a lock.json that can be read, since that one counts.
    // Where it cannot be read, nor replaced, the copy counts and takes the change alone.
    // Where there is none, there is no lock, whatever the copy says.
    const at = fileIn(folder);
    const saved = writeJson(at, lock, { irreplaceable: true });
    if (!saved && (!existsSync(at) || parseLock(readJson(at)))) return false;
    return writeJson(copyIn(folder), lock, { irreplaceable: true }) || saved;
  }
  // The one that stands in for a lost PIN is nothing to keep.
  if (lock) return false;
  try {
    rmSync(fileIn(folder), { force: true });
    rmSync(copyIn(folder), { force: true });
  } catch (err) {
    console.error(`[longboard] could not remove the lock: ${String(err).slice(0, 200)}`);
  }
  forgetDamaged(folder);
  return !existsSync(fileIn(folder));
}
