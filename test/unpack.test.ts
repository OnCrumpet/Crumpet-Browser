import { describe, expect, it } from 'vitest';
import { join, resolve } from 'node:path';
import { entryPath } from '../src/main/unpack';

describe("an archive's files stay in its own folder", () => {
  const home = '/data/Extensions/abc/.new-1';
  it('puts ordinary names inside it', () => {
    // (Written with the system's own separator: on Windows the same folder is C:\\data\\Extensions\\...)
    const inside = (...parts: string[]): string => join(resolve(home), ...parts);
    expect(entryPath(home, 'manifest.json')).toBe(inside('manifest.json'));
    expect(entryPath(home, 'js/a/b.js')).toBe(inside('js', 'a', 'b.js'));
    expect(entryPath(home, './icons/x.png')).toBe(inside('icons', 'x.png'));
    expect(entryPath(home, 'a/../b.js')).toBe(inside('b.js'));
  });
  it('refuses a name that leaves it, however written', () => {
    for (const name of ['../x.js', '../../.bashrc', '/etc/passwd', 'a/../../x', '..', '.', '', 'a\0b'])
      expect(entryPath(home, name), name).toBeNull();
  });
  it('refuses a neighbouring folder whose name starts the same', () => {
    expect(entryPath(home, '../.new-1-evil/x.js')).toBeNull();
  });
});
