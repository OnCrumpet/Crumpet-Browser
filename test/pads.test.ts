import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hasPad, watchPads, type PadsHere, type PadWatch } from '../src/platform/pads';

describe('whether the system has a game controller', () => {
  it('goes by the joystick entries, and by nothing that only looks like one', () => {
    expect(hasPad([])).toBe(false);
    expect(hasPad(['by-id', 'by-path', 'event0', 'event12', 'mice', 'mouse0'])).toBe(false);
    expect(hasPad(['js', 'js0x', 'xjs0', 'jsx'])).toBe(false);
    expect(hasPad(['event3', 'js0'])).toBe(true);
    expect(hasPad(['js12'])).toBe(true);
  });
});

describe('the watch on /dev/input', () => {
  const made: string[] = [];
  const watches: PadWatch[] = [];
  /** A folder standing for /dev/input, inside one of its own so that it can be taken away. */
  const input = (...names: string[]): string => {
    const around = mkdtempSync(join(tmpdir(), 'pads-'));
    made.push(around);
    const folder = join(around, 'input');
    mkdirSync(folder);
    for (const name of names) writeFileSync(join(folder, name), '');
    return folder;
  };
  const begin = (folder: string, told: PadsHere[], platform = 'linux'): PadWatch => {
    const watch = watchPads((here) => told.push(here), folder, platform);
    watches.push(watch);
    return watch;
  };
  afterEach(() => {
    for (const w of watches.splice(0)) w.stop();
    for (const folder of made.splice(0)) rmSync(folder, { recursive: true, force: true });
  });

  it('cannot say where there is no such folder, and on another system', () => {
    const told: PadsHere[] = [];
    expect(begin('/nowhere/at/all', told).here).toBeNull();
    expect(begin(input('js0'), told, 'win32').here).toBeNull();
    expect(begin(input(), told, 'darwin').here).toBeNull();
    expect(told).toEqual([]);
  });

  // The watching itself is the Linux kernel's; other systems never get this far.
  const onLinux = it.runIf(process.platform === 'linux');

  onLinux('cannot say when what is there is not a folder', () => {
    const file = join(input(), 'file');
    writeFileSync(file, '');
    expect(begin(file, []).here).toBeNull();
  });

  onLinux('says what is there at the start, and tells of the first to come and the last to go', async () => {
    const folder = input('event0', 'mice');
    const told: PadsHere[] = [];
    expect(begin(folder, told).here).toBe(false);
    // A keyboard is not a controller.
    writeFileSync(join(folder, 'event1'), '');
    writeFileSync(join(folder, 'js0'), '');
    await vi.waitFor(() => expect(told).toEqual([true]));
    writeFileSync(join(folder, 'js1'), '');
    rmSync(join(folder, 'js0'));
    await new Promise((done) => setTimeout(done, 100));
    expect(told).toEqual([true]);
    rmSync(join(folder, 'js1'));
    await vi.waitFor(() => expect(told).toEqual([true, false]));
  });

  onLinux('says so when it can no longer say: the folder is taken away', async () => {
    const folder = input('event0');
    const told: PadsHere[] = [];
    begin(folder, told);
    rmSync(folder, { recursive: true });
    await vi.waitFor(() => expect(told).toEqual([null]));
  });

  onLinux('and does not go by a new folder of the same name, which it does not see into', async () => {
    const folder = input('event0');
    const told: PadsHere[] = [];
    begin(folder, told);
    renameSync(folder, `${folder}-old`);
    mkdirSync(folder);
    await vi.waitFor(() => expect(told).toEqual([null]));
  });

  onLinux('tells nothing once it is stopped', async () => {
    const folder = input();
    const told: PadsHere[] = [];
    begin(folder, told).stop();
    writeFileSync(join(folder, 'js0'), '');
    await new Promise((done) => setTimeout(done, 100));
    expect(told).toEqual([]);
  });
});
