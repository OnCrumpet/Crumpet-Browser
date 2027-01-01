// Web apps asked for by another program on the command line (Crumpet Market),
// and the writing an app's picture and entry need, whether Crumpet Browser
// is running or was started for this alone (DECISIONS, 2026-12-13).
import { app, nativeImage, session } from 'electron';
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launchCommand, removeLauncher, removeShortcut, writeLauncher, writeShortcut } from '../platform';
import { siteKey } from '../shared/address';
import { icoFromPng } from '../shared/ico';
import {
  appAnswer,
  appPartition,
  appsFileContent,
  applyAppRequest,
  launcherEntry,
  launcherFileName,
  parseApps,
  type AppRequest,
  type AppRequestResult,
  type WebApp,
} from '../shared/apps';
import { readJson, writeJson } from './store';

/** Where an app's picture is kept, when it has one. */
export function iconPathIn(iconsDir: string): (id: string) => string | null {
  return (id) => {
    const path = join(iconsDir, `${id}.png`);
    return existsSync(path) ? path : null;
  };
}

/**
 * The app's picture as a Windows icon file beside its PNG, for its
 * shortcut; null when it has no picture or it could not be written (the
 * shortcut then has Crumpet Browser's own).
 */
function iconFileFor(iconsDir: string, id: string): string | null {
  const png = iconPathIn(iconsDir)(id);
  if (!png) return null;
  const image = nativeImage.createFromPath(png);
  if (image.isEmpty()) return null;
  const ico = icoFromPng(
    (image.getSize().width > 256 || image.getSize().height > 256
      ? image.resize({ width: 256, height: 256 })
      : image
    ).toPNG(),
  );
  if (!ico) return null;
  const path = join(iconsDir, `${id}.ico`);
  try {
    writeFileSync(path, ico);
    return path;
  } catch {
    return null;
  }
}

/** Writes the app's entry in the desktop's app list. False when it could not be written. */
export function writeAppLauncherIn(iconsDir: string, item: WebApp): boolean {
  const command = launchCommand(process.execPath, app.getAppPath(), app.isPackaged);
  if (process.platform === 'win32')
    return writeShortcut(
      { id: item.id, name: item.name, site: siteKey(item.url) ?? 'a website' },
      command,
      iconFileFor(iconsDir, item.id),
    );
  // With no picture of the site, Crumpet Browser's own. A copy of it is kept in
  // the data folder: the one inside the package is at a path the desktop
  // cannot see (a Flatpak) or one that changes at every start (an AppImage).
  const fallbackIcon = join(iconsDir, 'longboard.png');
  const own = iconPathIn(iconsDir)(item.id);
  if (!own) {
    try {
      mkdirSync(iconsDir, { recursive: true });
      copyFileSync(join(app.getAppPath(), 'assets', 'icon.png'), fallbackIcon);
    } catch {
      // The entry is written all the same; it will have no picture.
    }
  }
  return writeLauncher(launcherFileName(item.id), launcherEntry(item, command, own ?? fallbackIcon));
}

/**
 * Takes the asking program's picture of the site as the app's, when the app
 * has none yet: read as an image and written again as PNG, so that what is
 * kept is a picture whatever the file held. False when it is not one.
 */
export function takeIcon(iconsDir: string, id: string, from: string): boolean {
  if (iconPathIn(iconsDir)(id)) return false;
  const image = nativeImage.createFromPath(from);
  if (image.isEmpty()) return false;
  const { width } = image.getSize();
  try {
    mkdirSync(iconsDir, { recursive: true });
    writeFileSync(join(iconsDir, `${id}.png`), (width > 256 ? image.resize({ width: 256 }) : image).toPNG());
    return true;
  } catch {
    return false;
  }
}

/** Removes what an app left behind: its entry, its picture, and, if it kept its own sign-ins, what it stored. */
export function clearAfter(iconsDir: string, item: WebApp): Promise<void> {
  removeLauncher(launcherFileName(item.id));
  removeShortcut(item.id);
  rmSync(join(iconsDir, `${item.id}.png`), { force: true });
  rmSync(join(iconsDir, `${item.id}.ico`), { force: true });
  if (!item.ownSession) return Promise.resolve();
  return session
    .fromPartition(appPartition(item))
    .clearStorageData()
    .catch(() => undefined);
}

/** Writes the answer, when one was asked for. */
export function answer(req: AppRequest, result: AppRequestResult): void {
  if (req.answerTo) writeJson(req.answerTo, appAnswer(req, result));
}

/**
 * Started for a request and nothing else: no window. The apps file is read,
 * changed, written back, the entry and picture follow, the answer is
 * written, and Crumpet Browser quits.
 */
export async function appRequestAlone(req: AppRequest): Promise<void> {
  await app.whenReady();
  const dataDir = app.getPath('userData');
  const appsFile = join(dataDir, 'apps.json');
  const iconsDir = join(dataDir, 'icons');
  const result = applyAppRequest(parseApps(readJson(appsFile)), req);
  if (result.app && req.op === 'add') {
    // Asked again for an app that is there: its picture and entry are put right all the same.
    if (req.icon) takeIcon(iconsDir, result.app.id, req.icon);
    writeAppLauncherIn(iconsDir, result.app);
    writeJson(appsFile, appsFileContent(result.list, iconPathIn(iconsDir)), { irreplaceable: true });
  } else if (result.app) {
    await clearAfter(iconsDir, result.app);
    writeJson(appsFile, appsFileContent(result.list, iconPathIn(iconsDir)), { irreplaceable: true });
  }
  answer(req, result);
  console.log(`[longboard] app ${req.op}: ${result.problem ?? (result.app ? result.app.id : 'none')}`);
}
