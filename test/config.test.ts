import { describe, expect, it } from 'vitest';
import {
  actionFor,
  ACTION_NAMES,
  normaliseKey,
  panelWidth,
  parseConfig,
  screenSize,
  sizeOf,
  systemSize,
} from '../src/shared/config';
import { keyToAction } from '../src/layer/input/keys';
import { Btn, buttonToAction } from '../src/layer/input/gamepad';
import { driveRoots } from '../src/platform';
import { changeSetting } from '../src/shared/settings';

describe('the folder for downloads', () => {
  it('is a full path as any of the systems writes one, from Settings as from the file', () => {
    for (const path of [
      '/home/x/Films',
      'C:\\Users\\x\\Music',
      'C:\\Users\\x/Music',
      'D:\\',
      'D:/Films',
      '\\\\nas\\films',
    ]) {
      expect(parseConfig({ downloads: path })).toEqual({ config: { keys: {}, downloads: path }, problems: [] });
      expect(changeSetting({}, 'downloads', path)).toEqual({ downloads: path });
    }
  });
  it('is nothing else', () => {
    for (const path of [
      '',
      'Films',
      '../x',
      'C:',
      'C:Films',
      '\\Films',
      '~/Films',
      '/a\u0000b',
      `/${'x'.repeat(1000)}`,
      5,
    ])
      expect(changeSetting({}, 'downloads', path), String(path)).toBeNull();
  });
  it("can be on another of Windows' drives, those that answer in a moment", async () => {
    const there = (path: string): Promise<unknown> =>
      path === 'C:\\' || path === 'D:\\'
        ? Promise.resolve()
        : path === 'N:\\'
          ? new Promise(() => undefined)
          : Promise.reject(new Error('ENOENT'));
    expect(await driveRoots('win32', there, 20)).toEqual(['C:\\', 'D:\\']);
    expect(await driveRoots('linux', there, 20)).toEqual([]);
  });
});

describe('parseConfig', () => {
  it('treats a missing file as empty', () => {
    expect(parseConfig(undefined)).toEqual({ config: { keys: {} }, problems: [] });
  });

  it('reads zoom and key mappings', () => {
    const { config, problems } = parseConfig({
      zoom: 1.5,
      keys: { F1: 'search', 'ctrl + H': 'none', Space: 'playPause' },
    });
    expect(problems).toEqual([]);
    expect(config).toEqual({ zoom: 1.5, keys: { F1: 'search', 'Ctrl+h': 'none', ' ': 'playPause' } });
  });

  it('drops what it cannot use and says why, keeping the rest', () => {
    const { config, problems } = parseConfig({
      zoom: 'big',
      keys: { F2: 'explode', 'Alt+x': 'back', F3: 'back', '': 'back' },
      telemetry: true,
    });
    expect(config).toEqual({ keys: { F3: 'back' } });
    expect(problems).toHaveLength(5);
    expect(problems.join('\n')).toMatch(/zoom/);
    expect(problems.join('\n')).toMatch(/unknown setting "telemetry"/);
  });

  it('rejects files that are not an object', () => {
    expect(parseConfig([1, 2]).problems).toHaveLength(1);
    expect(parseConfig('x').problems).toHaveLength(1);
    expect(parseConfig({ keys: [] }).problems).toHaveLength(1);
  });

  it('does not treat inherited names as mappings', () => {
    const { config } = parseConfig(JSON.parse('{"keys": {"__proto__": "back", "constructor": "back"}}'));
    expect(Object.hasOwn(config.keys, 'constructor')).toBe(true);
    expect(keyToAction({ key: 'toString' }, 'browse', config.keys)).toBeNull();
  });
});

describe('normaliseKey', () => {
  it('keeps the case of plain keys and lowers single letters after Ctrl', () => {
    expect(normaliseKey('MediaStop')).toBe('MediaStop');
    expect(normaliseKey('A')).toBe('A');
    expect(normaliseKey('Ctrl+H')).toBe('Ctrl+h');
    expect(normaliseKey('CTRL+F5')).toBe('Ctrl+F5');
    expect(normaliseKey('Shift+x')).toBeNull();
  });
});

describe('actionFor', () => {
  it('covers every action name', () => {
    for (const name of ACTION_NAMES) {
      const action = actionFor(name);
      if (name === 'none') expect(action).toBeNull();
      else expect(action).toHaveProperty('type');
    }
  });
});

describe('key overrides', () => {
  const keys = { F1: 'search', MediaStop: 'back', 'Ctrl+o': 'none', a: 'select', Enter: 'back' } as const;

  it('win over the built-in table', () => {
    expect(keyToAction({ key: 'F1' }, 'browse', keys)).toEqual({ type: 'search' });
    expect(keyToAction({ key: 'MediaStop' }, 'player', keys)).toEqual({ type: 'back' });
    expect(keyToAction({ key: 'Enter' }, 'browse', keys)).toEqual({ type: 'back' });
  });

  it('can switch a built-in key off', () => {
    expect(keyToAction({ key: 'o', ctrlKey: true }, 'browse')).toEqual({ type: 'menu' });
    expect(keyToAction({ key: 'o', ctrlKey: true }, 'browse', keys)).toBeNull();
  });

  it('never take a letter away from a text field', () => {
    expect(keyToAction({ key: 'a' }, 'browse', keys)).toEqual({ type: 'select' });
    expect(keyToAction({ key: 'a' }, 'text', keys)).toBeNull();
    expect(keyToAction({ key: 'MediaStop' }, 'text', keys)).toEqual({ type: 'back' });
  });

  it('leave unmapped keys as they were', () => {
    expect(keyToAction({ key: 'ArrowLeft' }, 'browse', keys)).toEqual({ type: 'move', dir: 'left' });
  });
});

describe('gamepad button overrides', () => {
  it('are read from the config and validated', () => {
    const { config, problems } = parseConfig({
      buttons: { '8': 'menu', '09': 'playPause', '40': 'back', x: 'back', '3': 'fly' },
    });
    expect(config.buttons).toEqual({ '8': 'menu', '9': 'playPause' });
    expect(problems).toHaveLength(3);
  });

  it('win over the built-in table and can switch a button off', () => {
    const buttons = { [String(Btn.Y)]: 'menu', [String(Btn.X)]: 'none' } as const;
    expect(buttonToAction(Btn.Y, 'browse')).toEqual({ type: 'search' });
    expect(buttonToAction(Btn.Y, 'browse', buttons)).toEqual({ type: 'menu' });
    expect(buttonToAction(Btn.X, 'browse', buttons)).toBeNull();
    expect(buttonToAction(Btn.A, 'browse', buttons)).toEqual({ type: 'select' });
  });

  it('reads hardwareDecode as a plain switch', () => {
    expect(parseConfig({ hardwareDecode: true }).config.hardwareDecode).toBe(true);
    const bad = parseConfig({ hardwareDecode: 'yes' });
    expect(bad.config.hardwareDecode).toBeUndefined();
    expect(bad.problems.join()).toMatch(/hardwareDecode/);
  });
});

describe("the TV's own text size", () => {
  it('is what CRUMPET_SIZE says, within its range', () => {
    expect(systemSize('1.3')).toBe(1.3);
    expect(systemSize('0.8')).toBe(0.8);
    expect(systemSize('0.2')).toBe(0.8);
    expect(systemSize('12')).toBe(1.6);
  });

  it('is the usual one when it is not set or makes no sense', () => {
    for (const raw of [undefined, '', 'large', '-1', '1e3', '1.3x', 'NaN']) expect(systemSize(raw)).toBe(1);
  });

  it("gives way to the person's own choice", () => {
    expect(sizeOf({}, 1.6)).toBe(1.6);
    expect(sizeOf({ pageSize: 1 }, 1.6)).toBe(1);
    expect(sizeOf({ pageSize: 2 }, 1)).toBe(2);
    expect(screenSize(2)).toBe(1.6);
  });

  it('never gives the menu most of the screen', () => {
    for (const size of [0.5, 1, 1.6, 3]) expect(panelWidth(size)).toBeLessThanOrEqual(0.6);
  });
});
