import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  appListName,
  dataFolder,
  flatpakId,
  launchCommand,
  launcherFolder,
  ownAppImage,
  shortcutFileName,
  startMenuFolder,
  tvShell,
  windowsArg,
} from '../src/platform';
import {
  addApp,
  appAnswer,
  appFor,
  appRequestFrom,
  appsFileContent,
  applyAppRequest,
  APPS_FORMAT,
  appPartition,
  launcherEntry,
  launcherFileName,
  MAX_APPS,
  newAppId,
  parseApps,
  removeApp,
  windowIdentity,
  type WebApp,
} from '../src/shared/apps';

const app = (extra: Partial<WebApp> = {}): WebApp => ({
  id: 'example-com',
  url: 'https://example.com/',
  name: 'Example',
  ownSession: false,
  launcher: false,
  ...extra,
});

describe('web apps', () => {
  it('makes an id from the site that is unlike the others', () => {
    expect(newAppId('https://www.example.com/watch', [])).toBe('example-com');
    expect(newAppId('https://example.com/', ['example-com'])).toBe('example-com-2');
    expect(newAppId('https://example.com/', ['example-com', 'example-com-2'])).toBe('example-com-3');
    expect(newAppId('http://127.0.0.1:8080/', [])).toBe('127-0-0-1');
  });

  it('adds an app, with a tidy name', () => {
    const added = addApp([], {
      url: 'https://example.com/tv',
      name: '  My\nExample   Site ',
      ownSession: true,
      launcher: true,
    });
    expect(added?.app).toEqual({
      id: 'example-com',
      url: 'https://example.com/tv',
      name: 'My Example Site',
      ownSession: true,
      launcher: true,
    });
    expect(addApp([], { url: 'https://example.com/', name: '', ownSession: false, launcher: false })?.app.name).toBe(
      'example.com',
    );
  });

  it('refuses what is not a web address, and stops at the limit', () => {
    expect(addApp([], { url: 'file:///etc/passwd', name: 'x', ownSession: false, launcher: false })).toBeNull();
    const full = Array.from({ length: MAX_APPS }, (_, i) => app({ id: `a${i}`, url: `https://s${i}.example/` }));
    expect(addApp(full, { url: 'https://new.example/', name: 'x', ownSession: false, launcher: false })).toBeNull();
  });

  it('finds the app a page belongs to by its site, and removes by id', () => {
    const list = [app(), app({ id: 'other', url: 'https://other.test/' })];
    expect(appFor(list, 'https://www.example.com/deep/page')?.id).toBe('example-com');
    expect(appFor(list, 'https://unknown.test/')).toBeNull();
    expect(removeApp(list, 'example-com').map((a) => a.id)).toEqual(['other']);
  });

  it('gives an app its own session only when asked, and a different one for each app', () => {
    expect(appPartition(app())).toBe('');
    expect(appPartition(app({ ownSession: true }))).toBe('persist:app-example-com');
    expect(appPartition(app({ id: 'other', ownSession: true }))).not.toBe(appPartition(app({ ownSession: true })));
  });

  it('reads a saved file and drops what it cannot use', () => {
    expect(
      parseApps({
        apps: [
          app(),
          app(),
          { id: 'Bad Id', url: 'https://x.test/' },
          { id: 'script', url: 'javascript:alert(1)' },
          { id: 'named', url: 'https://named.test/', name: 7, ownSession: 'yes' },
          'text',
        ],
      }),
    ).toEqual([
      app(),
      { id: 'named', url: 'https://named.test/', name: 'named.test', ownSession: false, launcher: false },
    ]);
    expect(parseApps(null)).toEqual([]);
  });
});

describe('what the window is called', () => {
  const apps = [{ id: 'tv-one', name: 'TV One', url: 'https://www.tvone.example/', ownSession: false, launcher: true }];
  it("is the app's name, with its id for the icon, while one of its pages is in front", () => {
    expect(windowIdentity(apps, 'https://tvone.example/watch/5')).toEqual({ title: 'TV One', appId: 'tv-one' });
  });
  it("is Crumpet Browser's on any other site, on Home and on its own screens", () => {
    expect(windowIdentity(apps, 'https://elsewhere.example/')).toEqual({ title: 'Crumpet Browser', appId: null });
    expect(windowIdentity(apps, null)).toEqual({ title: 'Crumpet Browser', appId: null });
    expect(windowIdentity([], 'https://tvone.example/')).toEqual({ title: 'Crumpet Browser', appId: null });
  });
});

describe('the entry in the app list', () => {
  it('is a desktop entry that starts this copy of Crumpet Browser with the app', () => {
    const text = launcherEntry(
      app({ name: 'Example TV' }),
      ['/opt/crumpet-browser/crumpet-browser'],
      '/home/me/.config/crumpet-browser/icons/example-com.png',
    );
    expect(text.split('\n')).toEqual([
      '[Desktop Entry]',
      'Type=Application',
      'Version=1.0',
      'Name=Example TV',
      'Comment=Opens example.com in Crumpet Browser',
      'Exec=/opt/crumpet-browser/crumpet-browser --app=example-com',
      'Icon=/home/me/.config/crumpet-browser/icons/example-com.png',
      'Categories=Network;',
      'Terminal=false',
      'StartupWMClass=io.github.oncrumpet.browser',
      '',
    ]);
    expect(launcherFileName('example-com')).toBe('io.github.oncrumpet.browser.app-example-com.desktop');
  });

  it('quotes the command so that nothing in a path or a name can become a second command', () => {
    const text = launcherEntry(
      app({ name: 'Evil\nExec=rm -rf ~' }),
      ['/home/a b/Long board', '/srv/$HOME/`x`/100%'],
      'icon',
    );
    const lines = text.split('\n');
    expect(lines.filter((l) => l.startsWith('Exec='))).toEqual([
      'Exec="/home/a b/Long board" "/srv/\\$HOME/\\`x\\`/100%%" --app=example-com',
    ]);
    expect(lines.filter((l) => l.startsWith('Name='))).toEqual(['Name=Evil Exec=rm -rf ~']);
  });
});

describe("where an app's entry goes, and how it starts Crumpet Browser", () => {
  it("is the desktop's own folder", () => {
    expect(launcherFolder({ HOME: '/home/me' }, 'linux')).toBe('/home/me/.local/share/applications');
    expect(launcherFolder({ HOME: '/home/me', XDG_DATA_HOME: '/data' }, 'linux')).toBe('/data/applications');
    expect(launcherFolder({ HOME: '/home/me' }, 'darwin')).toBeNull();
    expect(launcherFolder({}, 'linux')).toBeNull();
  });

  // Seen on an atomic desktop with a TV shell: the app was added and never showed in the app list.
  it("as a Flatpak, is still the desktop's folder and not the box's own", () => {
    const boxed = {
      HOME: '/home/me',
      FLATPAK_ID: 'io.example.Browser',
      XDG_DATA_HOME: '/home/me/.var/app/io.example.Browser/data',
    };
    expect(launcherFolder(boxed, 'linux')).toBe('/home/me/.local/share/applications');
    expect(launcherFolder({ ...boxed, HOST_XDG_DATA_HOME: '/elsewhere/share' }, 'linux')).toBe(
      '/elsewhere/share/applications',
    );
  });

  it("knows a TV's desktop by what Plasma Bigscreen tells the programs it starts", () => {
    expect(tvShell({ PLASMA_PLATFORM: 'mediacenter' })).toBe(true);
    expect(tvShell({ PLASMA_PLATFORM: 'phone:mediacenter' })).toBe(true);
    expect(tvShell({ PLASMA_PLATFORM: 'phone' })).toBe(false);
    expect(tvShell({ PLASMA_PLATFORM: 'mediacenterx' })).toBe(false);
    expect(tvShell({ XDG_CURRENT_DESKTOP: 'KDE' })).toBe(false);
    expect(tvShell({})).toBe(false);
  });

  it('is started the way its kind of package is started', () => {
    expect(launchCommand('/opt/x/longboard', '/opt/x/resources/app.asar', true, {})).toEqual(['/opt/x/longboard']);
    expect(launchCommand('/usr/bin/electron', '/src/longboard', false, {})).toEqual([
      '/usr/bin/electron',
      '/src/longboard',
    ]);
    expect(
      launchCommand('/tmp/.mount_abc/longboard', '/tmp/.mount_abc/resources/app.asar', true, {
        APPIMAGE: '/home/me/Apps/Crumpet-Browser.AppImage',
        APPDIR: '/tmp/.mount_abc',
      }),
    ).toEqual(['/home/me/Apps/Crumpet-Browser.AppImage']);
    expect(
      launchCommand('/app/lib/longboard/longboard', '/app/lib/longboard/resources/app.asar', true, {
        FLATPAK_ID: 'io.example.Browser',
      }),
    ).toEqual(['flatpak', 'run', 'io.example.Browser']);
    expect(
      launcherEntry(
        app({ id: 'video' }),
        launchCommand('/app/x', '/app/y', true, { FLATPAK_ID: 'io.example.Browser' }),
        '/icons/video.png',
      ),
    ).toContain('Exec=flatpak run io.example.Browser --app=video\n');
  });

  // AppImages are Linux's, and so are these paths.
  it.runIf(process.platform === 'linux')('does not take the AppImage it was started from for its own', () => {
    // An editor that is an AppImage names itself to everything started in its terminal.
    const inherited = { APPIMAGE: '/home/me/Editor.AppImage', APPDIR: '/tmp/.mount_Editor' };
    expect(ownAppImage('/opt/crumpet/crumpet-browser', inherited)).toBeNull();
    expect(ownAppImage('/tmp/.mount_Editor2/crumpet-browser', inherited)).toBeNull();
    expect(launchCommand('/opt/crumpet/crumpet-browser', '/opt/crumpet/app.asar', true, inherited)).toEqual([
      '/opt/crumpet/crumpet-browser',
    ]);
    expect(ownAppImage('/tmp/.mount_Editor/usr/bin/x', inherited)).toBe('/home/me/Editor.AppImage');
    expect(ownAppImage('/tmp/.mount_Editor/x', { ...inherited, FLATPAK_ID: 'io.example.Browser' })).toBeNull();
    expect(ownAppImage('/tmp/.mount_Editor/x', { APPDIR: '/tmp/.mount_Editor' })).toBeNull();
  });
  it.runIf(process.platform === 'linux')('knows its AppImage by AppRun beside it when no folder is named', () => {
    const folder = mkdtempSync(join(tmpdir(), 'longboard-appdir-'));
    const env = { APPIMAGE: '/home/me/B.AppImage' };
    expect(ownAppImage(join(folder, 'crumpet-browser'), env)).toBeNull();
    writeFileSync(join(folder, 'AppRun'), '');
    expect(ownAppImage(join(folder, 'crumpet-browser'), env)).toBe('/home/me/B.AppImage');
  });

  it('takes no name for a Flatpak that is not a plain one', () => {
    expect(flatpakId({ FLATPAK_ID: 'io.example.Browser' })).toBe('io.example.Browser');
    expect(flatpakId({ FLATPAK_ID: 'x; rm -rf ~' })).toBeNull();
    expect(flatpakId({})).toBeNull();
  });
});

describe('web apps another program asks for (Crumpet Market, once Crumpet Store)', () => {
  const youtube = app({ id: 'youtube-com', url: 'https://www.youtube.com/', name: 'YouTube', launcher: true });

  it('answers Crumpet Market as it answered Crumpet Store: nothing asks which program is asking', () => {
    // Their folders, as each would name them: on the desktop and in a Flatpak, before the rename and after it.
    for (const folder of [
      '/home/me/.cache/crumpet/icons',
      '/home/me/.cache/crumpet/market/icons',
      '/home/me/.var/app/io.github.oncrumpet.store/cache/crumpet',
      '/home/me/.var/app/io.github.oncrumpet.market/cache/crumpet',
    ])
      expect(
        appRequestFrom([
          '/x/crumpet-browser',
          '--add-app=https://www.youtube.com/',
          `--app-icon=${folder}/web-youtube.png`,
          `--app-answer-to=${folder}/answer.json`,
        ]),
        folder,
      ).toMatchObject({ op: 'add', icon: `${folder}/web-youtube.png`, answerTo: `${folder}/answer.json` });
  });

  it('reads a request to add or remove, and nothing else', () => {
    expect(
      appRequestFrom([
        '/x/crumpet-browser',
        '--add-app=https://www.youtube.com/tv',
        '--app-name=YouTube\nTV',
        '--app-icon=/home/me/.cache/crumpet/icons/web-youtube.png',
        '--app-answer-to=/tmp/answer.json',
      ]),
    ).toEqual({
      op: 'add',
      url: 'https://www.youtube.com/tv',
      // A new line in a name would start a new key in the entry.
      name: 'YouTube TV',
      ownSession: false,
      icon: '/home/me/.cache/crumpet/icons/web-youtube.png',
      answerTo: '/tmp/answer.json',
    });
    expect(appRequestFrom(['--add-app=https://a.example/', '--app-own-session'])).toMatchObject({
      ownSession: true,
      icon: null,
      answerTo: null,
    });
    expect(appRequestFrom(['--remove-app=youtube-com'])).toEqual({
      op: 'remove',
      which: 'youtube-com',
      answerTo: null,
    });
    // Not a web address, a picture that is not a path to a PNG, an answer that is not a JSON file.
    expect(appRequestFrom(['--add-app=file:///etc/passwd'])).toBeNull();
    expect(appRequestFrom(['--add-app=https://a.example/', '--app-icon=icon.png'])).toMatchObject({ icon: null });
    expect(appRequestFrom(['--add-app=https://a.example/', '--app-icon=/x/icon.svg'])).toMatchObject({ icon: null });
    expect(appRequestFrom(['--add-app=https://a.example/', '--app-answer-to=answer.json'])).toMatchObject({
      answerTo: null,
    });
    expect(appRequestFrom(['--remove-app='])).toBeNull();
    expect(appRequestFrom(['--app=youtube-com'])).toBeNull();
  });

  it('adds a new site as an app in the app list, and gives the one there for a site it has', () => {
    const added = applyAppRequest([], {
      op: 'add',
      url: 'https://www.netflix.com/',
      name: 'Netflix',
      ownSession: false,
      icon: null,
      answerTo: null,
    });
    expect(added).toMatchObject({ changed: true, problem: null, app: { id: 'netflix-com', launcher: true } });
    // The person's own name and sign-ins stay; any page of the site is the same app.
    const again = applyAppRequest([youtube], {
      op: 'add',
      url: 'https://youtube.com/tv',
      name: 'YouTube on TV',
      ownSession: true,
      icon: null,
      answerTo: null,
    });
    expect(again).toMatchObject({ changed: false, app: youtube });
    expect(again.list).toEqual([youtube]);
    // On Home but not in the app list: it is put there.
    const homeOnly = applyAppRequest([{ ...youtube, launcher: false }], {
      op: 'add',
      url: 'https://www.youtube.com/',
      name: '',
      ownSession: false,
      icon: null,
      answerTo: null,
    });
    expect(homeOnly).toMatchObject({ changed: true, app: { id: 'youtube-com', launcher: true } });
  });

  it('removes by id or by any address of the site, and removing what is not there is no change', () => {
    const answerTo = null;
    expect(applyAppRequest([youtube], { op: 'remove', which: 'youtube-com', answerTo })).toMatchObject({
      list: [],
      app: youtube,
      changed: true,
    });
    expect(
      applyAppRequest([youtube], { op: 'remove', which: 'https://youtube.com/watch?v=1', answerTo }),
    ).toMatchObject({ list: [], changed: true });
    expect(applyAppRequest([youtube], { op: 'remove', which: 'netflix-com', answerTo })).toMatchObject({
      list: [youtube],
      app: null,
      changed: false,
      problem: null,
    });
  });

  it('says when the list is full', () => {
    const full = Array.from({ length: MAX_APPS }, (_, i) => app({ id: `a${i}`, url: `https://a${i}.example/` }));
    const req = {
      op: 'add',
      url: 'https://new.example/',
      name: 'New',
      ownSession: false,
      icon: null,
      answerTo: null,
    } as const;
    const result = applyAppRequest(full, req);
    expect(result).toMatchObject({ changed: false, app: null });
    expect(appAnswer(req, result)).toEqual({
      format: APPS_FORMAT,
      op: 'add',
      ok: false,
      app: null,
      problem: `There are already ${MAX_APPS} apps`,
    });
  });

  it('writes the file with its format, and where each picture and entry is', () => {
    const plain = app({ id: 'example-com', launcher: false });
    const file = appsFileContent([youtube, plain], (id) =>
      id === 'youtube-com' ? '/data/icons/youtube-com.png' : null,
    );
    expect(file).toEqual({
      format: APPS_FORMAT,
      apps: [
        {
          ...youtube,
          icon: '/data/icons/youtube-com.png',
          launcherFile: 'io.github.oncrumpet.browser.app-youtube-com.desktop',
        },
        plain,
      ],
    });
    // Read back as the list it was.
    expect(parseApps(JSON.parse(JSON.stringify(file)))).toEqual([youtube, plain]);
  });
});

describe('Windows', () => {
  it('keeps everything in the local settings folder, never the roaming one', () => {
    expect(
      dataFolder('C:\\Users\\me\\AppData\\Roaming', { LOCALAPPDATA: 'C:\\Users\\me\\AppData\\Local' }, 'win32'),
    ).toMatch(/^C:\\Users\\me\\AppData\\Local[\\/]crumpet-browser$/);
    // Linux keeps to the desktop's settings folder, whatever is set.
    expect(dataFolder('/home/me/.config', { LOCALAPPDATA: '/x' }, 'linux')).toBe('/home/me/.config/crumpet-browser');
    // A Windows without the variable falls back to the engine's choice rather than to nothing.
    expect(dataFolder('C:\\Roaming', {}, 'win32')).toBe('C:\\Roaming\\crumpet-browser');
  });

  it('puts web apps in a Start menu folder of their own, and nowhere elsewhere', () => {
    expect(startMenuFolder({ APPDATA: 'C:\\R' }, 'win32')).toBe(
      'C:\\R\\Microsoft\\Windows\\Start Menu\\Programs\\Crumpet Browser apps',
    );
    expect(startMenuFolder({}, 'win32')).toBeNull();
    expect(startMenuFolder({ APPDATA: '/x' }, 'linux')).toBeNull();
    expect(launcherFolder({ HOME: 'C:\\Users\\me' }, 'win32')).toBeNull();
    expect(appListName('win32')).toBe('the Start menu');
    expect(appListName('linux')).toBe("the TV's app list");
  });

  it('names a shortcut after its app, with what Windows refuses in a name left out', () => {
    expect(shortcutFileName('Video')).toBe('Video.lnk');
    expect(shortcutFileName('News: the "best" <bits>?')).toBe('News the best bits.lnk');
    expect(shortcutFileName('a/b\\c|d*e')).toBe('abcde.lnk');
    expect(shortcutFileName('Ends with dots...')).toBe('Ends with dots.lnk');
    expect(shortcutFileName('CON')).toBe('CON_.lnk');
    expect(shortcutFileName('com1')).toBe('com1_.lnk');
    expect(shortcutFileName('Console')).toBe('Console.lnk');
    expect(shortcutFileName('???')).toBe('Web app.lnk');
    expect(shortcutFileName('x'.repeat(200))).toBe(`${'x'.repeat(80)}.lnk`);
  });

  it('quotes a command line argument so that the program reads it back as it was', () => {
    expect(windowsArg('--app=video')).toBe('--app=video');
    expect(windowsArg('C:\\Program Files\\x\\app.asar')).toBe('"C:\\Program Files\\x\\app.asar"');
    expect(windowsArg('')).toBe('""');
    expect(windowsArg('say "hi"')).toBe('"say \\"hi\\""');
    // A backslash before a quote, or at the end inside quotes, is doubled.
    expect(windowsArg('a b\\')).toBe('"a b\\\\"');
    expect(windowsArg('a\\"b')).toBe('"a\\\\\\"b"');
  });
});
