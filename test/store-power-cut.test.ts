// What is on the disk at each step while a damaged file gives way to a new one: a power cut can come at any of them.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { writeJson } from '../src/main/store';

const { steps, links } = vi.hoisted(() => ({ steps: [] as (() => void)[], links: { work: true } }));
vi.mock('node:fs', async (original) => {
  const fs = await original<typeof import('node:fs')>();
  const seen =
    <A extends unknown[], R>(does: (...args: A) => R) =>
    (...args: A): R => {
      const answer = does(...args);
      for (const look of steps) look();
      return answer;
    };
  return {
    ...fs,
    renameSync: seen(fs.renameSync),
    rmSync: seen(fs.rmSync),
    linkSync: seen((from: string, to: string) => {
      if (!links.work) throw new Error('not on this disk');
      fs.linkSync(from, to);
    }),
  };
});
afterEach(() => {
  steps.length = 0;
  links.work = true;
});
const damaged = (): string => {
  const at = join(mkdtempSync(join(tmpdir(), 'longboard-cut-')), 'lock.json');
  writeFileSync(at, '{"salt": "ab');
  return at;
};

it('a damaged file is there under its own name until the new one is', () => {
  const at = damaged();
  // All the names for damaged ones are taken, too.
  for (const n of ['', ...Array.from({ length: 8 }, (_, i) => `-${i + 2}`)]) writeFileSync(`${at}.broken${n}`, 'old');
  const there: boolean[] = [];
  steps.push(() => there.push(existsSync(at)));
  expect(writeJson(at, { a: 1 }, { irreplaceable: true })).toBe(true);
  expect(there.length).toBeGreaterThan(1);
  expect(there).not.toContain(false);
  expect(readFileSync(`${at}.broken-9`, 'utf8')).toBe('{"salt": "ab');
});
it('where a file can have one name only, it is moved, and still kept', () => {
  links.work = false;
  const at = damaged();
  expect(writeJson(at, { a: 1 }, { irreplaceable: true })).toBe(true);
  expect([readFileSync(`${at}.broken`, 'utf8'), JSON.parse(readFileSync(at, 'utf8'))]).toEqual([
    '{"salt": "ab',
    { a: 1 },
  ]);
});
it('a folder in its place is moved too', () => {
  const at = join(mkdtempSync(join(tmpdir(), 'longboard-cut-')), 'lock.json');
  mkdirSync(at);
  expect(writeJson(at, { a: 1 }, { irreplaceable: true })).toBe(true);
  expect(existsSync(`${at}.broken`)).toBe(true);
});
