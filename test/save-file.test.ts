import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { saveFile, type Saving } from '../src/main/save-file';
import { NOT_KEPT } from '../src/shared/downloads';

// A second file system to copy to: Linux keeps one in memory at /dev/shm.
const SHM = '/dev/shm';
const twoDisks = process.platform === 'linux' && existsSync(SHM) && statSync(SHM).dev !== statSync(tmpdir()).dev;

let here: string;
let there: string;
beforeEach(() => {
  here = mkdtempSync(join(tmpdir(), 'save-'));
  there = twoDisks ? mkdtempSync(join(SHM, 'save-')) : here;
  writeFileSync(join(here, 'x.part'), Buffer.alloc(9_000_000, 7));
});
afterEach(() => {
  rmSync(here, { recursive: true, force: true });
  rmSync(there, { recursive: true, force: true });
});
const saving = (folder: string, more: Partial<Saving> = {}): Saving => ({
  from: join(here, 'x.part'),
  folder,
  name: () => 'x.tar.gz',
  flatpak: false,
  signal: new AbortController().signal,
  ...more,
});

describe('saveFile', () => {
  it('moves the file on the same disk, making the folder', async () => {
    const folder = join(here, 'Downloads');
    expect(await saveFile(saving(folder))).toBe('x.tar.gz');
    expect(readdirSync(folder)).toEqual(['x.tar.gz']);
    expect(existsSync(join(here, 'x.part'))).toBe(false);
  });

  it('keeps the file when the folder cannot be used', async () => {
    writeFileSync(join(here, 'file'), '');
    await expect(saveFile(saving(join(here, 'file', 'Downloads')))).rejects.toThrow();
    expect(statSync(join(here, 'x.part')).size).toBe(9_000_000);
  });

  it.runIf(twoDisks)('copies to another disk, says how far, and lets other work go on', async () => {
    const seen: number[] = [];
    const listed: string[][] = [];
    let turns = 0;
    const tick = setInterval(() => (turns += 1), 0);
    const name = await saveFile(
      saving(there, {
        onProgress: (n) => {
          seen.push(n);
          listed.push(readdirSync(there));
        },
      }),
    );
    clearInterval(tick);
    expect(name).toBe('x.tar.gz');
    expect(seen.at(-1)).toBe(9_000_000);
    expect(seen.length).toBeGreaterThan(1);
    expect(turns).toBeGreaterThan(0);
    // Half a file never has the file's name.
    expect(listed.flat().every((n) => /^\..*\.part$/.test(n))).toBe(true);
    expect(readdirSync(there)).toEqual(['x.tar.gz']);
    expect(readFileSync(join(there, 'x.tar.gz')).equals(Buffer.alloc(9_000_000, 7))).toBe(true);
    expect(existsSync(join(here, 'x.part'))).toBe(false);
  });

  it.runIf(twoDisks)('stopped half way, leaves nothing in the folder and the file where it was', async () => {
    const stop = new AbortController();
    await expect(saveFile(saving(there, { signal: stop.signal, onProgress: () => stop.abort() }))).rejects.toThrow();
    expect(readdirSync(there)).toEqual([]);
    expect(existsSync(join(here, 'x.part'))).toBe(true);
  });

  it.runIf(twoDisks)('refuses a folder in memory in a Flatpak, where it would be gone at the end', async () => {
    mkdirSync(join(there, 'Downloads'));
    await expect(saveFile(saving(join(there, 'Downloads'), { flatpak: true }))).rejects.toMatchObject({
      code: NOT_KEPT,
    });
    expect(existsSync(join(here, 'x.part'))).toBe(true);
  });
});
