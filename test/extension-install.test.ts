import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { generateKeyPairSync } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import AdmZip from 'adm-zip';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeCrx } from './crx-file';

// The engine and the library that loads extensions are stood in for: what is looked at is which folders there are.
vi.mock('electron', () => ({ webContents: { fromId: () => undefined } }));
vi.mock('electron-chrome-extensions', () => ({
  ElectronChromeExtensions: class {
    ctx = {
      router: {
        handlers: new Map(),
        listeners: new Map(),
        delegate: { onAddListener: () => undefined, onRemoveListener: () => undefined },
        sendEvent: () => undefined,
        onExtensionMessage: () => undefined,
        addListener: () => undefined,
        removeListener: () => undefined,
      },
    };
  },
}));
vi.mock('electron-chrome-web-store', () => ({ loadAllExtensions: async () => {}, uninstallExtension: async () => {} }));
const { Extensions } = await import('../src/main/extensions');

const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
const extensionFile = (manifest: Record<string, unknown>): { file: Buffer; id: string } => {
  // The declarations here cover only the reading that Crumpet Browser does.
  const zip = new (AdmZip as unknown as new () => { addFile(name: string, data: Buffer): void; toBuffer(): Buffer })();
  zip.addFile('manifest.json', Buffer.from(JSON.stringify({ manifest_version: 3, name: 'Made up', ...manifest })));
  return makeCrx(zip.toBuffer(), { pair });
};

describe('where an extension is kept', () => {
  let data: string;
  let file: Buffer;
  let updates: string;
  let loaded: Array<{ id: string; path: string; version: string; name: string; manifest: Record<string, unknown> }>;
  let refuse: boolean;
  const { id } = extensionFile({ version: '1.0' });

  const start = (): InstanceType<typeof Extensions> => {
    loaded = [];
    const session = {
      fetch: async (url: string) =>
        url.includes('/json') ? new Response(updates) : new Response(new Uint8Array(file)),
      registerPreloadScript: () => undefined,
      serviceWorkers: { startWorkerForScope: async () => undefined },
      extensions: {
        on: () => undefined,
        getAllExtensions: () => loaded,
        getExtension: (which: string) => loaded.find((e) => e.id === which) ?? null,
        removeExtension: (which: string) => (loaded = loaded.filter((e) => e.id !== which)),
        loadExtension: async (path: string) => {
          if (refuse) throw new Error('this browser cannot run it');
          const manifest = JSON.parse(readFileSync(join(path, 'manifest.json'), 'utf8')) as Record<string, string>;
          const extension = { id, path, version: manifest['version']!, name: manifest['name']!, manifest };
          loaded.push(extension);
          return extension;
        },
      },
    };
    return new Extensions(session as unknown as Electron.Session, join(data, 'Extensions'), {
      open: () => ({}) as Electron.WebContents,
      window: () => ({}) as Electron.BaseWindow,
      allowed: () => true,
      note: () => undefined,
      say: () => undefined,
      closeTab: () => undefined,
      openPanel: () => false,
      closePanel: () => undefined,
    });
  };
  /** What the start would load: every folder with a manifest under the folder of installed extensions. */
  const installed = (): string[] =>
    existsSync(join(data, 'Extensions'))
      ? (readdirSync(join(data, 'Extensions'), { recursive: true }) as string[])
          .filter((f) => f.endsWith('manifest.json'))
          .sort()
      : [];
  const waiting = (): string[] =>
    existsSync(join(data, 'Extensions-waiting')) ? readdirSync(join(data, 'Extensions-waiting')) : [];

  beforeEach(() => {
    data = mkdtempSync(join(tmpdir(), 'crumpet-extensions-'));
    file = extensionFile({ version: '1.0' }).file;
    refuse = false;
  });
  afterEach(() => rmSync(data, { recursive: true, force: true }));

  it('is not among the installed ones until the person has said yes', async () => {
    const extensions = start();
    const fetched = await extensions.download(id);
    expect([installed(), waiting().length]).toEqual([[], 1]);
    await extensions.enable(fetched);
    expect([installed(), waiting()]).toEqual([[join(id, '1.0_0', 'manifest.json')], []]);
    expect(loaded.map((e) => e.path)).toEqual([join(data, 'Extensions', id, '1.0_0')]);
  });
  it('is gone after a no, and after a run that ended with the question open', async () => {
    const extensions = start();
    extensions.discard(await extensions.download(id));
    expect([installed(), waiting()]).toEqual([[], []]);
    await extensions.download(id);
    await start().load();
    expect([installed(), waiting()]).toEqual([[], []]);
  });
  it('leaves nothing behind when it cannot be switched on', async () => {
    const extensions = start();
    const fetched = await extensions.download(id);
    refuse = true;
    await expect(extensions.enable(fetched)).rejects.toThrow('cannot run it');
    expect([installed(), waiting()]).toEqual([[], []]);
  });
  it('clears what an earlier version left half unpacked, and keeps what is installed', async () => {
    for (const folder of ['1.0_0', '.new-abc']) {
      mkdirSync(join(data, 'Extensions', id, folder), { recursive: true });
      writeFileSync(join(data, 'Extensions', id, folder, 'manifest.json'), '{}');
    }
    await start().load();
    expect(installed()).toEqual([join(id, '1.0_0', 'manifest.json')]);
  });
  it('a newer version takes the place of the old one; one that can do more is not put there at all', async () => {
    const extensions = start();
    await extensions.enable(await extensions.download(id));
    const newer = async (manifest: Record<string, unknown>): Promise<void> => {
      file = extensionFile(manifest).file;
      updates = JSON.stringify({
        response: { app: [{ appid: id, updatecheck: { status: 'ok', manifest: { version: manifest['version'] } } }] },
      });
      await extensions.update();
    };
    await newer({ version: '2.0', permissions: ['cookies'] });
    expect([installed(), waiting(), extensions.heldUpdate(id)?.version]).toEqual([
      [join(id, '1.0_0', 'manifest.json')],
      [],
      '2.0',
    ]);
    await newer({ version: '3.0' });
    expect([installed(), waiting(), extensions.heldUpdate(id)]).toEqual([
      [join(id, '3.0_0', 'manifest.json')],
      [],
      null,
    ]);
  });
});
