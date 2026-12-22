// Puts a finished download in the folder the person chose, without holding up
// the browser. The file waits in a folder of Crumpet Browser's own; often that
// is on another disk, and in a Flatpak it always counts as one, so the file
// has to be copied. Copied in one go on the main thread, a 3 GB file stopped
// the whole browser for 11 to 26 seconds (measured, 2026-12-22).
import { constants, statfsSync } from 'node:fs';
import { copyFile, mkdir, open, rename, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { NOT_KEPT } from '../shared/downloads';

const CHUNK = 4 * 1024 * 1024;
/** What statfs calls a folder that is kept in memory (linux/magic.h, TMPFS_MAGIC). */
const TMPFS = 0x01021994;

export interface Saving {
  from: string;
  folder: string;
  /** The name to save under, asked for at the last moment: it must be free then. */
  name: () => string;
  /** True in a Flatpak, where a folder it was not given is one in memory, gone when it closes. */
  flatpak: boolean;
  /** Stops the copy. The file it was copied from is left. */
  signal: AbortSignal;
  /** The unfinished copy's path, so it can be removed if the browser closes meanwhile. */
  onPart?: (path: string) => void;
  onProgress?: (copied: number) => void;
}

/** Moves the file and returns the name it was saved under. On failure nothing is left in the folder, and `from` is kept. */
export async function saveFile(s: Saving): Promise<string> {
  await mkdir(s.folder, { recursive: true });
  if (s.flatpak && statfsSync(s.folder).type === TMPFS)
    throw Object.assign(new Error('the folder is in memory only'), { code: NOT_KEPT });
  const put = async (path: string): Promise<string> => {
    s.signal.throwIfAborted();
    const name = s.name();
    await rename(path, join(s.folder, name));
    return name;
  };
  try {
    return await put(s.from);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EXDEV') throw err;
  }
  // Under a hidden name until it is whole: half a file must not look like the file.
  const part = join(s.folder, `.${randomUUID()}.part`);
  s.onPart?.(part);
  try {
    await copy(s, part);
    const name = await put(part);
    await rm(s.from, { force: true });
    return name;
  } catch (err) {
    await rm(part, { force: true });
    throw err;
  }
}

async function copy(s: Saving, to: string): Promise<void> {
  // On a file system that can share the data between two files (btrfs, as
  // Fedora sets up) this takes no time and no room. Elsewhere it refuses at once.
  try {
    await copyFile(s.from, to, constants.COPYFILE_FICLONE_FORCE);
    return;
  } catch {
    await rm(to, { force: true });
  }
  const source = await open(s.from, 'r');
  try {
    const target = await open(to, 'wx');
    try {
      const buffer = Buffer.allocUnsafe(CHUNK);
      let copied = 0;
      for (;;) {
        s.signal.throwIfAborted();
        const { bytesRead } = await source.read(buffer, 0, CHUNK, null);
        if (bytesRead === 0) break;
        // A write may take less than it was given.
        for (let at = 0; at < bytesRead;) at += (await target.write(buffer, at, bytesRead - at)).bytesWritten;
        copied += bytesRead;
        s.onProgress?.(copied);
      }
      // Some disks only say there is no room when the data is really written.
      await target.sync();
    } finally {
      await target.close();
    }
  } finally {
    await source.close();
  }
}
