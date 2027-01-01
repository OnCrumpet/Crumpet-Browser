import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { forgetBroken, readJson, writeJson } from '../src/main/store';
import { changeSetting, unreadableWords } from '../src/shared/settings';

const file = (name = 'x.json'): string => join(mkdtempSync(join(tmpdir(), 'longboard-store-')), name);

describe('a small file of settings', () => {
  it('is written whole and read back, and says when it was', () => {
    const at = file();
    expect(writeJson(at, { a: 1 })).toBe(true);
    expect(readJson(at)).toEqual({ a: 1 });
    expect(existsSync(`${at}.tmp`)).toBe(false);
  });
  it('that could not be read is kept beside the new one, never written over', () => {
    const at = file('config.json');
    const mine = '{ "search": "https://a.example/?q=%s", "buttons": { "3": "menu" }, }';
    writeFileSync(at, mine);
    // As Settings does it: the file was taken for empty when it was read.
    expect(writeJson(at, changeSetting(readJson(at), 'theme', 'dark'), { irreplaceable: true })).toBe(true);
    expect(readJson(at)).toEqual({ theme: 'dark' });
    expect(readFileSync(`${at}.broken`, 'utf8')).toBe(mine);
    // Another mistake later does not take the first one's place.
    writeFileSync(at, 'again');
    writeJson(at, {}, { irreplaceable: true });
    expect([readFileSync(`${at}.broken`, 'utf8'), readFileSync(`${at}.broken-2`, 'utf8')]).toEqual([mine, 'again']);
    forgetBroken(at);
    expect([existsSync(`${at}.broken`), existsSync(`${at}.broken-2`), existsSync(at)]).toEqual([false, false, true]);
  });
  it('that could be read leaves nothing beside it', () => {
    const at = file();
    writeJson(at, { a: 1 }, { irreplaceable: true });
    writeJson(at, { a: 2 }, { irreplaceable: true });
    expect([readJson(at), existsSync(`${at}.broken`)]).toEqual([{ a: 2 }, false]);
  });
  it('is only for the person to read when asked, whatever was left from before', () => {
    const at = file();
    writeFileSync(`${at}.tmp`, 'x', { mode: 0o644 });
    writeJson(at, {}, { mode: 0o600 });
    if (process.platform !== 'win32') expect(statSync(at).mode & 0o777).toBe(0o600);
  });
  it.runIf(process.platform !== 'win32')('that cannot be written leaves the old one as it was, and says so', () => {
    const at = file();
    writeJson(at, { a: 1 }, { irreplaceable: true });
    // Something in the way of the temporary file stands for a disk that takes nothing.
    mkdirSync(`${at}.tmp`);
    writeFileSync(join(`${at}.tmp`, 'x'), '');
    expect(writeJson(at, { a: 2 }, { irreplaceable: true })).toBe(false);
    expect(readJson(at)).toEqual({ a: 1 });
  });
});

describe('what is said about files that could not be read', () => {
  it('is nothing when all could, and names them otherwise, short enough for a notice', () => {
    expect(unreadableWords([])).toBeNull();
    expect(unreadableWords(['home.json', 'config.json'])).toMatch(/^config\.json has a mistake.*config\.json\.broken/);
    expect(unreadableWords(['home.json', 'apps.json'])).toMatch(/^home\.json and apps\.json could not be read/);
    expect(unreadableWords(['home.json', 'sites.json', 'apps.json', 'passwords.json'])!.length).toBeLessThan(200);
  });
});
