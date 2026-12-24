// Whether a game controller is plugged in, on Linux, without asking the engine.
// The engine reads controllers 250 times a second on a thread of its own for as
// long as any page in view has asked about them, whether or not there is one
// (measured 2026-12-24: 1.2 % of a processor, for good). So the views ask only
// while the system has a controller: /dev/input has a `js` entry for each, and
// the engine numbers the ones it reads by that same entry (DECISIONS, 2026-12-24).
import { readdirSync, statSync, watch } from 'node:fs';

/** True when these names, from /dev/input, have a controller's among them. */
export const hasPad = (names: readonly string[]): boolean => names.some((name) => /^js\d+$/.test(name));

/** True or false: the system has a controller or has none. Null: it cannot be said, and the views look for themselves. */
export type PadsHere = boolean | null;

/** A watch kept on the system's controllers. */
export interface PadWatch {
  /** What was so when the watch began. */
  readonly here: PadsHere;
  stop: () => void;
}

/**
 * Calls `tell` when the first controller comes, when the last one goes, and
 * with null when the system can no longer say (the folder has gone, or cannot
 * be read or watched), which is the last call there is.
 */
export function watchPads(
  tell: (here: PadsHere) => void,
  folder = '/dev/input',
  platform: string = process.platform,
): PadWatch {
  if (platform !== 'linux') return { here: null, stop: () => undefined };
  let here: PadsHere = null;
  let stop = (): void => undefined;
  try {
    // Which folder it is: one taken away and made again has the same name, and this watch does not see into it.
    const which = statSync(folder).ino;
    const look = (): PadsHere => {
      try {
        const names = readdirSync(folder);
        return statSync(folder).ino === which ? hasPad(names) : null;
      } catch {
        return null;
      }
    };
    const heard = (now: PadsHere): void => {
      if (now === null) stop();
      if (now === here) return;
      here = now;
      tell(now);
    };
    // Watched first and read after, so that one plugged in between the two is not missed.
    const watcher = watch(folder, { persistent: false }, () => heard(look()));
    stop = () => watcher.close();
    watcher.on('error', () => heard(null));
    here = look();
    if (here === null) stop();
  } catch {
    // No such folder (a machine or a sandbox without one), or it may not be read or watched.
    stop();
    here = null;
  }
  return { here, stop: () => stop() };
}
