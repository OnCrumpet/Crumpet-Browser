// Everything that differs between operating systems goes through here, so the
// rest of the app has no Linux-only assumptions (ARCHITECTURE.md section 8).
// Linux and Windows so far.
import { shell } from 'electron';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { access } from 'node:fs/promises';
import { userInfo } from 'node:os';
import { dirname, isAbsolute, join, posix, relative, win32 } from 'node:path';
import { PRODUCT } from '../shared/product';
import { l } from '../shared/i18n';

/**
 * The folder everything of Crumpet Browser's is kept in: settings, sign-ins,
 * kept passwords, the engine's cache. On Linux the desktop's settings folder
 * (`appData`). On Windows the local one, not the roaming one the engine
 * would pick: a roaming folder is copied to other computers on a network
 * that roams profiles, and kept passwords stay on this machine (Hard rule
 * 10); the engine's cache, hundreds of megabytes, has no business roaming
 * either, which is why Chrome keeps its own there too.
 */
export function dataFolder(
  appData: string,
  env: NodeJS.ProcessEnv = process.env,
  platform: string = process.platform,
): string {
  // The given system's own way of joining, so the answer is the same on whichever system it is worked out.
  if (platform === 'win32') return win32.join(env['LOCALAPPDATA'] || appData, PRODUCT.packageName);
  return posix.join(appData, PRODUCT.packageName);
}

/** Folders where a USB stick or card shows up when it is plugged in. Missing ones are skipped. */
export function removableFolders(): string[] {
  if (process.platform !== 'linux') return [];
  let user = '';
  try {
    user = userInfo().username;
  } catch {
    // no user name: only the shared mount points are looked at
  }
  const parents = [user && join('/run/media', user), user && join('/media', user), '/media', '/mnt'].filter(
    (folder): folder is string => Boolean(folder),
  );
  const out: string[] = [];
  for (const parent of parents) {
    try {
      for (const name of readdirSync(parent)) {
        const dir = join(parent, name);
        if (statSync(dir).isDirectory()) out.push(dir);
      }
    } catch {
      // not there, or not readable
    }
  }
  return out;
}

/**
 * Windows' drives ("C:\", "D:\"), for choosing a folder: each is a tree of
 * its own, and going up from a folder never leads to another. Nothing
 * elsewhere. A network drive that is away can take long to say so; one that
 * has not answered in a moment is left out. [The question itself was not
 * tried on Windows.]
 */
export async function driveRoots(
  platform: string = process.platform,
  there: (path: string) => Promise<unknown> = (path) => access(path),
  waitMs = 1500,
): Promise<string[]> {
  if (platform !== 'win32') return [];
  const roots = [...'CDEFGHIJKLMNOPQRSTUVWXYZ'].map((letter) => `${letter}:\\`);
  const found = await Promise.all(
    roots.map((root) => {
      const late = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), waitMs).unref());
      const answer = there(root).then(
        () => true,
        () => false,
      );
      return Promise.race([answer, late]);
    }),
  );
  return roots.filter((_, i) => found[i]);
}

/**
 * Whether the desktop is a TV's: Plasma Bigscreen, which says so to every
 * program it starts (its session script sets PLASMA_PLATFORM=mediacenter).
 * There, leaving a program minimises every window, and choosing a program
 * whose window is still there only brings that window back as it was
 * (plasma-bigscreen's AppDelegate.qml, read 2026-12-13). [No other TV
 * desktop has been looked at.]
 */
export function tvShell(env: NodeJS.ProcessEnv = process.env): boolean {
  return (env['PLASMA_PLATFORM'] ?? '').split(':').includes('mediacenter');
}

/** Whether this is the home screen of a TV with Crumpet OS, which can show one app small over another. */
export function crumpetTv(env: NodeJS.ProcessEnv = process.env): boolean {
  return env['XDG_SESSION_DESKTOP'] === 'crumpet-bigscreen';
}

/** The name this copy runs under as a Flatpak, or null when it is not one. */
export function flatpakId(env: NodeJS.ProcessEnv = process.env): string | null {
  const id = env['FLATPAK_ID'];
  return id && /^[A-Za-z0-9_.-]+$/.test(id) ? id : null;
}

/**
 * Where the desktop looks for entries in its app list that belong to this
 * user, or null where there is no such place. On Linux this is the
 * "applications" folder of the XDG data folder; Plasma Bigscreen and other
 * desktops read it.
 *
 * A Flatpak is given a data folder of its own, which no desktop reads: an
 * entry written there shows up nowhere. So there the desktop's real folder
 * is used, which Flatpak names in HOST_XDG_DATA_HOME and which the package
 * asks to be let into (`--filesystem=xdg-data/applications:create`).
 */
export function launcherFolder(
  env: NodeJS.ProcessEnv = process.env,
  platform: string = process.platform,
): string | null {
  if (platform !== 'linux') return null;
  const home = env['HOME'] ? posix.join(env['HOME'], '.local', 'share') : '';
  const data = flatpakId(env) ? env['HOST_XDG_DATA_HOME'] || home : env['XDG_DATA_HOME'] || home;
  return data ? posix.join(data, 'applications') : null;
}

/**
 * Where Windows' Start menu keeps this user's entries for Crumpet Browser's
 * web apps: a folder of their own in the Start menu's programs, so they
 * are found by searching for the app's name, are listed together under
 * "All", and are never mixed up with another program's. Null elsewhere.
 */
export function startMenuFolder(
  env: NodeJS.ProcessEnv = process.env,
  platform: string = process.platform,
): string | null {
  if (platform !== 'win32' || !env['APPDATA']) return null;
  return win32.join(env['APPDATA'], 'Microsoft', 'Windows', 'Start Menu', 'Programs', `${PRODUCT.name} apps`);
}

/** Whether this system has an app list Crumpet Browser can add a web app to. */
export function hasAppList(): boolean {
  return launcherFolder() !== null || startMenuFolder() !== null;
}

/** What the system's app list is called, on screen. */
export function appListName(platform: string = process.platform): string {
  return platform === 'win32' ? l('the Start menu') : l("the TV's app list");
}

/**
 * A file name Windows takes for a shortcut called `name`: what it shows in
 * the Start menu. Characters Windows refuses in a name are left out, and
 * the few names it keeps for devices get a mark after them.
 */
export function shortcutFileName(name: string): string {
  const plain =
    name
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
      .replace(/[. ]+$/, '')
      .trim()
      .slice(0, 80) || l('Web app');
  return `${/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(plain) ? `${plain}_` : plain}.lnk`;
}

/** One argument of a Windows command line, quoted the way programs started from it read it back. */
export function windowsArg(arg: string): string {
  if (arg && !/[\s"]/.test(arg)) return arg;
  return `"${arg.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1')}"`;
}

/** The shortcuts in the Start menu's folder that open the app `id`, by their paths. */
function shortcutsOf(folder: string, id: string): string[] {
  const out: string[] = [];
  try {
    for (const name of readdirSync(folder)) {
      if (!name.toLowerCase().endsWith('.lnk')) continue;
      const path = join(folder, name);
      try {
        if (shell.readShortcutLink(path).args?.split(' ').includes(`--app=${id}`)) out.push(path);
      } catch {
        // not a shortcut Windows can read
      }
    }
  } catch {
    // no folder yet
  }
  return out;
}

/**
 * Puts a web app in Windows' Start menu: a shortcut that starts this copy
 * of Crumpet Browser with `--app=<id>`, under the app's name, with its
 * picture (an .ico file) or Crumpet Browser's own. A shortcut the app had
 * under another name goes first. False when it could not be written.
 */
export function writeShortcut(
  item: { id: string; name: string; site: string },
  command: readonly string[],
  icon: string | null,
): boolean {
  const folder = startMenuFolder();
  if (!folder || !command[0]) return false;
  try {
    mkdirSync(folder, { recursive: true });
    const path = join(folder, shortcutFileName(item.name));
    for (const old of shortcutsOf(folder, item.id)) if (old !== path) unlinkSync(old);
    // "create" makes the shortcut or writes over it; "replace" only writes over one that is there, and fails otherwise.
    return shell.writeShortcutLink(path, 'create', {
      target: command[0],
      args: [...command.slice(1), `--app=${item.id}`].map(windowsArg).join(' '),
      description: l('Opens {site} in {app}', { site: item.site }),
      icon: icon ?? command[0],
      iconIndex: 0,
      // The same as the program's own, so the app's window is the one its shortcut started.
      appUserModelId: PRODUCT.appId,
    });
  } catch {
    return false;
  }
}

/** Takes a web app out of the Start menu. One that is not there is not an error. */
export function removeShortcut(id: string): void {
  const folder = startMenuFolder();
  if (!folder) return;
  for (const path of shortcutsOf(folder, id)) {
    try {
      unlinkSync(path);
    } catch {
      // gone already
    }
  }
}

/** Puts an entry in the app list. Returns false when it could not be written. */
export function writeLauncher(fileName: string, text: string): boolean {
  const folder = launcherFolder();
  if (!folder) return false;
  try {
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, fileName), text, { mode: 0o644 });
    return true;
  } catch {
    return false;
  }
}

/** The text of an entry in the app list, or null when there is none by that name. */
export function readLauncher(fileName: string): string | null {
  const folder = launcherFolder();
  if (!folder) return null;
  try {
    return readFileSync(join(folder, fileName), 'utf8');
  } catch {
    return null;
  }
}

/** Takes an entry out of the app list. One that is not there is not an error. */
export function removeLauncher(fileName: string): void {
  const folder = launcherFolder();
  if (!folder) return;
  try {
    unlinkSync(join(folder, fileName));
  } catch {
    // it was not there
  }
}

/** A path with its links followed; as it is when it cannot be looked up. */
const real = (path: string): string => {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
};

/**
 * The AppImage this copy is running from, or null when it runs from none. An
 * AppImage names its file and the folder it is unpacked in to the program it
 * starts (APPIMAGE and APPDIR), and everything that program starts inherits
 * both names. Started from an editor that is an AppImage, a copy unpacked
 * from the tar.gz sees the editor's. So the name counts only when this
 * program really lies in that folder. (Without a folder named, as when an
 * AppImage unpacks itself to run, AppRun beside the program tells.)
 */
export function ownAppImage(execPath: string, env: NodeJS.ProcessEnv = process.env): string | null {
  const file = env['APPIMAGE'];
  if (!file || env['FLATPAK_ID']) return null;
  const folder = env['APPDIR'];
  if (!folder) return existsSync(join(dirname(execPath), 'AppRun')) ? file : null;
  const inside = relative(real(folder), real(execPath));
  return inside && !inside.startsWith('..') && !isAbsolute(inside) ? file : null;
}

/**
 * How this copy of Crumpet Browser is started, as a command line. A Flatpak is
 * started by Flatpak, by name; an AppImage by its own file, not by the
 * program unpacked from it; a copy run from source needs the folder it is
 * run from.
 */
export function launchCommand(
  execPath: string,
  appPath: string,
  packaged: boolean,
  env: NodeJS.ProcessEnv = process.env,
): string[] {
  // A Flatpak's own program is a path inside its box that the desktop cannot run; Flatpak starts it by name.
  const flatpak = flatpakId(env);
  if (flatpak) return ['flatpak', 'run', flatpak];
  const appImage = ownAppImage(execPath, env);
  if (appImage) return [appImage];
  return packaged ? [execPath] : [execPath, appPath];
}

/** What a Linux system says it is (os-release), or nothing where there is no such file. */
export function osRelease(file = '/etc/os-release'): string {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return '';
  }
}
