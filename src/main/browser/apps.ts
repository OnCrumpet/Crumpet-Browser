// Web apps: a site added to Home and to the desktop's app list.
import { app, nativeImage, session } from 'electron';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { appListName, flatpakId, readLauncher, removeLauncher, removeShortcut } from '../../platform';
import {
  addApp,
  appFor,
  applyAppRequest,
  type AppRequest,
  appPartition,
  launcherFileName,
  removeApp,
  windowIdentity,
  type WebApp,
} from '../../shared/apps';
import { formerLauncherFileName, staleFormerLauncher } from '../../shared/takeover';
import { answer, takeIcon, writeAppLauncherIn } from '../app-requests';
import type { Core } from './core';
import { l } from '../../shared/i18n';

/** What this part adds to the browser for the other parts to use. */
export interface AppsPart {
  /** Writes the app's entry in the desktop's app list. False when it could not be written. */
  writeAppLauncher: (item: WebApp) => boolean;
  /** Adds the site in front as an app (DESIGN.md 4.2). */
  addCurrentAsApp: (wanted: { name: string; ownSession: boolean; launcher: boolean }) => Promise<void>;
  /** Removes an app with its entry in the app list, its icon and, if it kept its own sign-ins, what it stored. */
  removeAppById: (id: string) => void;
  /** Opens an app by its id; false when there is none. */
  openApp: (id: string) => boolean;
  /** Names the window, and gives it its icon, after the app in front; Crumpet Browser's own anywhere else. */
  showIdentity: () => void;
  /** Carries out what another program asked for on the command line (Crumpet Market adding or removing a web app). */
  appRequest: (req: AppRequest) => void;
}

export function createApps(core: Core): AppsPart {
  const writeAppLauncher = (item: WebApp): boolean => writeAppLauncherIn(core.iconsDir, item);
  // What Longboard, as this browser was called, wrote for the same app: its
  // folder is this browser's now, so its entry opens nothing and would sit
  // beside the new one (shared/takeover.ts). A Flatpak took no folder over
  // and leaves every such entry alone.
  const removeFormerLauncher = (id: string): void => {
    if (flatpakId()) return;
    const former = formerLauncherFileName(id);
    if (staleFormerLauncher(readLauncher(former))) removeLauncher(former);
  };
  for (const item of core.apps) removeFormerLauncher(item.id);
  // Entries are written again at every start: how this copy is started can
  // change (an AppImage moved, a different kind of package), and an entry
  // an older version wrote where no desktop looked is put right.
  for (const item of core.apps) if (item.launcher) writeAppLauncher(item);

  const addCurrentAsApp = async (wanted: { name: string; ownSession: boolean; launcher: boolean }): Promise<void> => {
    const url = core.page.getURL();
    const added = addApp(core.apps, { url, ...wanted });
    core.panel = null;
    if (!added) {
      core.layout();
      core.notify(l('This page cannot be added as an app'));
      return;
    }
    core.apps = added.list;
    core.saveApps();
    const item = added.app;
    // The panel goes at once; the icon may take a moment to come.
    core.layout();
    const from = core.page;
    if (core.config.siteIcons !== false) await core.saveIcon(item.id, await core.iconsFor(from), from.session);
    if (!core.apps.some((a) => a.id === item.id)) {
      // Removed again while its icon was on the way.
      rmSync(join(core.iconsDir, `${item.id}.png`), { force: true });
      core.iconData.delete(item.id);
      return;
    }
    // The apps file says where the picture is, for Crumpet Market.
    core.saveApps();
    const { name } = item;
    const where = appListName();
    const said = [
      !item.launcher
        ? l('Added "{name}" to Home', { name })
        : writeAppLauncher(item)
          ? l('Added "{name}" to Home and to {where}', { name, where })
          : l('Added "{name}" to Home. It could not be put in {where}', { name, where }),
      ...(item.ownSession ? [l('Open it from Home to use its own sign-ins')] : []),
    ].join('. ');
    core.layout();
    core.notify(said);
  };
  const removeAppById = (id: string): void => {
    const item = core.apps.find((a) => a.id === id);
    if (!item) return;
    core.apps = removeApp(core.apps, id);
    core.saveApps();
    removeLauncher(launcherFileName(id));
    removeShortcut(id);
    removeFormerLauncher(id);
    rmSync(join(core.iconsDir, `${id}.png`), { force: true });
    rmSync(join(core.iconsDir, `${id}.ico`), { force: true });
    core.iconData.delete(id);
    // What the app kept for itself goes with it.
    if (item.ownSession) {
      if (core.partition === appPartition(item)) {
        // Its view goes with it, so there is nothing left to show but Home.
        core.usePartition(core.lastTab);
        core.surface = 'home';
        core.panel = null;
        core.layout();
      }
      void session
        .fromPartition(appPartition(item))
        .clearStorageData()
        .catch(() => undefined);
    }
    core.notify(l('Removed the app "{name}"', { name: item.name }));
  };
  // Another program's request, made while Crumpet Browser runs: the same as
  // when it is started for it alone (main/app-requests.ts), on the list in
  // memory. The window is not brought forward for it.
  const appRequest = (req: AppRequest): void => {
    const result = applyAppRequest(core.apps, req);
    if (result.app && req.op === 'add') {
      const item = result.app;
      core.apps = result.list;
      if (req.icon && takeIcon(core.iconsDir, item.id, req.icon)) core.iconData.delete(item.id);
      writeAppLauncher(item);
      core.saveApps();
      core.layout();
    } else if (result.app) {
      removeAppById(result.app.id);
      // Home is drawn again without it: removed from Home itself, Home redraws on its own.
      core.layout();
    }
    answer(req, result);
  };
  const openApp = (id: string): boolean => {
    const item = core.apps.find((a) => a.id === id);
    if (!item) return false;
    // An app with a session of its own has a view of its own. Any other is a tab's page, and has one tab.
    if (item.ownSession) {
      // Still open behind Home (its view stays until another place is in
      // front): it carries on where it was, as an app in a tab does.
      const place = appPartition(item);
      const left = core.views.get(place)?.webContents;
      if (core.partition === place && left && !left.isDestroyed() && appFor(core.apps, left.getURL())?.id === item.id)
        core.showPage();
      else core.open(item.url, false, place);
    } else core.openAppInTab(item.url, (url) => appFor(core.apps, url)?.id === item.id);
    return true;
  };
  // The window takes the name and icon of the app in front, so the TV's
  // list of open windows and task switcher say which app it is. The icon is
  // the one kept for the app's entry in the app list; until it has come,
  // and away from apps, it is Crumpet Browser's own.
  let shown = '';
  const showIdentity = (): void => {
    if (core.win.isDestroyed()) return;
    const url = core.surface === 'page' && !core.page.isDestroyed() ? core.page.getURL() : null;
    const { title, appId } = windowIdentity(core.apps, url);
    const icon =
      appId && core.iconOf(appId) ? join(core.iconsDir, `${appId}.png`) : join(app.getAppPath(), 'assets', 'icon.png');
    if (`${title}\n${icon}` === shown) return;
    shown = `${title}\n${icon}`;
    core.win.setTitle(title);
    const image = nativeImage.createFromPath(icon);
    if (!image.isEmpty()) core.win.setIcon(image);
  };
  core.eachPage((wc) => wc.on('did-navigate', () => wc === core.page && showIdentity()));

  return { writeAppLauncher, addCurrentAsApp, removeAppById, openApp, showIdentity, appRequest };
}
