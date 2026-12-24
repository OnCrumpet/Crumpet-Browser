// Clearing what websites have stored: used by Settings, as Crumpet Browser
// closes when the person asked for that, and at the next start when it was
// ended before it could (main/index.ts).
import { existsSync, rmSync } from 'node:fs';
import { session } from 'electron';
import { appPartition, type WebApp } from '../shared/apps';
import { writeJson } from './store';

/** The sessions sites can have stored something in on this machine: the one the tabs share, and each app's that keeps its own sign-ins. */
export function keptSessions(apps: readonly WebApp[]): Electron.Session[] {
  return [
    session.defaultSession,
    ...apps.filter((a) => a.ownSession).map((a) => session.fromPartition(appPartition(a))),
  ];
}

/** Signs out of every site: cookies and all sites stored, and names and passwords given for the web's plain sign-in. True when all of it went. */
export async function clearStored(sessions: Iterable<Electron.Session>): Promise<boolean> {
  const done = await Promise.allSettled(
    [...new Set(sessions)].flatMap((s) => [s.clearStorageData(), s.clearAuthCache()]),
  );
  return done.every((one) => one.status === 'fulfilled');
}

/** Removes the saved copies of pages and pictures. True when all of them went. */
export async function clearCopies(sessions: Iterable<Electron.Session>): Promise<boolean> {
  const done = await Promise.allSettled([...new Set(sessions)].map((s) => s.clearCache()));
  return done.every((one) => one.status === 'fulfilled');
}

/** A file that is there while what sites stored is still to be cleared. */
export interface OwedClearing {
  owed: () => boolean;
  /** Says whether a clearing is owed from now on. */
  owe: (yes: boolean) => void;
}
export function owedClearing(file: string): OwedClearing {
  const owed = (): boolean => existsSync(file);
  return {
    owed,
    owe: (yes) => {
      if (!yes) rmSync(file, { force: true });
      else if (!owed()) writeJson(file, { why: 'What sites stored is to be cleared, and has not been yet.' });
    },
  };
}
