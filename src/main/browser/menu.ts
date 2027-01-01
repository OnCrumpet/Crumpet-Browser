// What the menu's entries and the Settings screen's buttons do. Also
// clearSiteData, which the shell calls for "clear when Crumpet Browser closes".
import { app, type WebContents } from 'electron';
import { join } from 'node:path';
import { type MenuAction, type SettingsAction } from '../../shared/chrome';
import { addSaved, removeSaved } from '../../shared/home';
import { removableFolders } from '../../platform';
import { appFor } from '../../shared/apps';
import { storeExtensionId } from '../../shared/extensions';
import { forgetBroken } from '../store';
import { clearCopies, clearStored, keptSessions } from '../clear-sites';
import { filterListsAnswer } from '../../shared/privacy';
import { PROFILE_FILE } from '../../shared/profile';
import type { Core } from './core';
import { isNotice } from './core';
import { l } from '../../shared/i18n';

/** What this part adds to the browser for the other parts to use. */
export interface MenuPart {
  /** Does a menu entry. One that changes what is on Home asks for the PIN first while Home decides which sites open. */
  menu: (action: MenuAction) => void;
  /** Clears what every site has stored (cookies and the rest) and the saved copies of pages, in every session kept on this machine. False when some of it would not go. */
  clearSiteData: () => Promise<boolean>;
  /** Forgets what one site was allowed and refused. False when nothing was kept for it. */
  forgetAnswersOf: (site: string) => boolean;
  /** The buttons on the Settings screen that do something once, as against changing a setting. */
  settingsAction: (action: SettingsAction) => void;
}

export function createMenu(core: Core): MenuPart {
  /** Menu entries that change what is on Home, which the parental lock asks the PIN for while Home decides which sites open. */
  const HOME_CHANGES: readonly MenuAction[] = ['addApp', 'removeApp', 'savePage', 'unsavePage'];
  const menu = (action: MenuAction): void =>
    HOME_CHANGES.includes(action) ? core.withPinForHome(() => menuNow(action)) : menuNow(action);
  const menuNow = (action: MenuAction): void => {
    // A list or About opened from the menu or Settings: Back returns there,
    // not all the way out. Opened any other way (a shortcut), Back closes it.
    if (action === 'about' || action === 'tabs' || action === 'history' || action === 'downloads')
      core.panelBack = core.panel === 'menu' || core.panel === 'settings' ? core.panel : null;
    switch (action) {
      case 'open':
        // Home's own Menu button, for a remote without a menu key.
        if (!core.panel) core.toggleMenu();
        break;
      case 'close':
        core.capturing = null;
        if (core.panel === 'phone') {
          core.closePhone();
          break;
        }
        if (
          core.panelBack &&
          (core.panel === 'about' || core.panel === 'tabs' || core.panel === 'history' || core.panel === 'downloads')
        ) {
          core.panel = core.panelBack;
          core.panelBack = null;
          core.layout();
          break;
        }
        core.panelBack = null;
        // Leaving the choosing of a new PIN goes back to Settings, where it was started.
        core.panel =
          core.panel === 'pin' && core.pinFor && ('set' in core.pinFor || core.pinFor.back === 'settings')
            ? 'settings'
            : null;
        core.layout();
        break;
      case 'home':
        core.showHome();
        break;
      case 'resume':
        if (core.pageLoaded()) core.showPage();
        else {
          // Nothing opened yet in this run: the tab that was in front when Crumpet Browser was last closed.
          const left = core.leftTab();
          if (left) core.tabAction('switch', left.place);
        }
        break;
      case 'back':
        core.panel = null;
        core.layout();
        if (core.surface === 'page') core.goBack();
        break;
      case 'forward':
        core.panel = null;
        core.layout();
        if (core.surface === 'page') core.goForward();
        break;
      case 'stop':
        if (core.surface === 'page') core.page.stop();
        core.panel = null;
        core.layout();
        break;
      case 'reload':
        core.panel = null;
        core.layout();
        if (core.surface === 'page') core.page.reload();
        break;
      case 'zoomIn':
      case 'zoomOut':
      case 'zoomReset':
        if (core.surface === 'page') core.changeZoom(action === 'zoomIn' ? 1 : action === 'zoomOut' ? -1 : 0);
        core.layout();
        break;
      case 'pointer':
        core.panel = null;
        if (core.surface === 'page') core.setPointer(!core.pointerOn);
        core.layout();
        break;
      case 'outline':
        core.panel = null;
        core.layout();
        if (core.surface === 'page') core.page.send('longboard:action', 'diagnostics');
        break;
      case 'exportProfile': {
        core.panel = null;
        core.layout();
        const current = core.surface === 'page' ? core.profileFor(core.page.getURL()) : null;
        const file = current ? core.deps.profiles.exportProfile(current.profile) : null;
        core.notify(file ? l('Profile saved as {file}', { file }) : l('There is no profile to export here'));
        break;
      }
      case 'addExtension': {
        const id = core.surface === 'page' ? storeExtensionId(core.page.getURL()) : null;
        if (!id || core.extensions.ids().includes(id) || core.pending) break;
        // An extension can see everything that is browsed: with a parental lock, adding one needs the PIN.
        core.withPin(l('Enter the PIN to add an extension'), () => {
          core.panel = null;
          core.layout();
          core.notify(l('Fetching the extension from the Chrome Web Store'));
          core.extensions.download(id).then(
            (extension) => {
              if (core.pending) return core.extensions.discard(extension);
              core.pending = { what: 'extension', extension };
              core.panel = 'prompt';
              core.layout();
            },
            (err) => {
              console.error(`[longboard] extension could not be fetched: ${String(err).slice(0, 200)}`);
              core.notify(l('That extension could not be fetched from the store'));
            },
          );
        });
        break;
      }
      case 'importProfiles': {
        core.panel = null;
        core.layout();
        const taken = core.deps.profiles.importFrom([join(core.dataDir, 'import'), ...removableFolders()]);
        core.notify(
          taken.length
            ? l('Imported: {names}. You will be asked before each is used.', { names: taken.join(', ') })
            : l('No profile files (*{ending}) were found', { ending: PROFILE_FILE }),
        );
        break;
      }
      case 'editProfile':
        if (core.surface === 'page') core.startEdit();
        break;
      case 'addApp':
        if (core.surface === 'page' && !isNotice(core.page.getURL()) && !appFor(core.apps, core.page.getURL()))
          core.panel = 'addApp';
        core.layout();
        break;
      case 'removeApp': {
        core.panel = null;
        const item = core.surface === 'page' ? appFor(core.apps, core.page.getURL()) : null;
        if (item) core.removeAppById(item.id);
        core.layout();
        break;
      }
      case 'adBlocking': {
        // The switch is the person's: this is the only place it is ever changed.
        const key = core.surface === 'page' ? core.pageSite() : null;
        if (!key || core.deps.adBlock.mode() === 'off') break;
        const on = !core.blockingAt(core.page.getURL());
        core.changeSite(key, (site) => (site.adBlocking = on));
        // The page is loaded again so what it shows matches the switch.
        core.page.reload();
        core.layout();
        break;
      }
      case 'desktop': {
        const key = core.surface === 'page' ? core.pageSite() : null;
        if (!key) break;
        core.changeSite(key, (site) => {
          if (site.desktop) delete site.desktop;
          else site.desktop = true;
        });
        core.applyZoom();
        core.layout();
        break;
      }
      case 'playerBar':
        core.switchBar();
        core.layout();
        break;
      case 'siteProfile': {
        // The site's profile, off or on again for this site. Off, the site is
        // what any browser gets: no interface for TVs, no other way in.
        const key = core.surface === 'page' ? core.pageSite() : null;
        if (!key) break;
        const at = core.page.getURL();
        const was = core.profileFor(at)?.profile ?? null;
        const off = !core.profileOffAt(at);
        core.changeSite(key, (site) => {
          if (off) site.profile = false;
          else delete site.profile;
        });
        core.panel = null;
        core.layout();
        // Leaving a profile's own way in: that address is nothing without the profile, so the site's front page instead.
        const inside = off && was?.view?.entry !== undefined;
        core.open(inside ? new URL('/', at).href : at, false);
        break;
      }
      case 'reader':
        core.panel = null;
        core.layout();
        if (core.surface === 'page' && !isNotice(core.page.getURL())) core.page.send('longboard:action', 'reader');
        break;
      case 'forgetAnswers': {
        core.panel = null;
        const key = core.surface === 'page' ? core.pageSite() : null;
        if (!key || !forgetAnswersOf(key)) core.layout();
        break;
      }
      case 'downloads':
        core.panel = 'downloads';
        core.layout();
        break;
      case 'about':
        core.panel = 'about';
        core.layout();
        break;
      case 'settings':
        core.withPin(l('Enter the PIN to open Settings'), () => {
          core.panel = 'settings';
          core.pickAt = null;
          core.capturing = null;
          core.layout();
        });
        break;
      case 'lock':
        // "Lock again", or "Unlock every site" with the PIN.
        if (!core.lock?.homeOnly) break;
        if (core.unlocked) {
          core.unlocked = false;
          core.lockViews();
          core.matchYoutube();
          core.panel = null;
          core.layout();
          core.notify(l('Locked: only the sites on Home open now'));
        } else {
          core.withPin(l('Enter the PIN to unlock every site'), () => {
            core.unlocked = true;
            core.matchYoutube();
            // The sites to try are on Home again, with their pictures where those were asked for.
            void core.refreshStarterIcons();
            core.layout();
            core.notify(l('Unlocked until you lock again or {app} closes'));
          });
        }
        break;
      case 'history':
        core.panel = 'history';
        core.layout();
        break;
      case 'tabs':
        core.panel = 'tabs';
        core.layout();
        break;
      case 'find':
        if (core.surface === 'page') core.panel = 'find';
        core.layout();
        break;
      case 'voice':
        core.speak();
        break;
      case 'phone':
        core.showPhone(null);
        break;
      case 'phoneOff':
        core.phone.stop();
        core.closePhone();
        core.notify(l('Typing from a phone is off'));
        break;
      case 'savePassword': {
        const held = core.surface === 'page' ? core.typedNow(core.page) : null;
        if (!held || !core.loginsOn()) break;
        core.pending = { what: 'password', ...held };
        core.panel = 'prompt';
        core.layout();
        break;
      }
      case 'savePage':
      case 'unsavePage': {
        const url = core.surface === 'page' ? core.page.getURL() : '';
        if (isNotice(url)) break;
        core.saved =
          action === 'savePage' ? addSaved(core.saved, url, core.page.getTitle()) : removeSaved(core.saved, url);
        core.saveRecents();
        // Its site's own icon is fetched for the tile.
        if (action === 'savePage') core.refreshIcons(core.page);
        core.layout();
        core.notify(action === 'savePage' ? l('This page is kept on Home') : l('This page is no longer on Home'));
        break;
      }
      case 'smallSwap':
        core.panel = null;
        core.swapSmall();
        break;
      case 'smallHear':
        core.hearSmall();
        break;
      case 'smallMove':
        core.moveSmall();
        break;
      case 'smallClose':
        core.panel = null;
        core.closeSmall();
        break;
      case 'quit':
        app.quit();
        break;
    }
  };
  const forgetAnswersOf = (key: string): boolean => {
    if (!Object.hasOwn(core.sites, key) || !core.sites[key]?.answers) return false;
    const { answers: _gone, ...rest } = core.sites[key];
    if (Object.keys(rest).length) core.sites[key] = rest;
    else delete core.sites[key];
    core.saveSites();
    core.layout();
    core.notify(l('Forgotten. This site will ask again; load the page again for it to take effect'));
    return true;
  };
  const clearSiteData = async (): Promise<boolean> => {
    // By name, not through the views: this also runs as the program closes, when the views are gone.
    const all = keptSessions(core.apps);
    const [stored, copies] = await Promise.all([clearStored(all), clearCopies(all)]);
    return stored && copies;
  };
  const settingsAction = (action: SettingsAction): void => {
    // Every session a site can have stored something in: the tabs' (a private tab has its own), and each app's.
    const webSessions = (): Electron.Session[] => [
      ...keptSessions(core.apps),
      ...[...core.views.values()].map((view) => view.webContents.session),
    ];
    switch (action) {
      case 'clearSiteData':
        // Cookies and everything sites have stored: signs out of every site, apps with their own sign-ins included.
        void clearStored(webSessions()).then(() => {
          if (core.surface === 'page' && !core.page.isDestroyed()) core.page.reload();
          core.notify(l('Cleared. You are signed out of every site'));
        });
        break;
      case 'clearCache':
        void clearCopies(webSessions()).then(() => core.notify(l('Cleared the saved copies of pages and pictures')));
        break;
      case 'clearAll':
        // Everything Crumpet Browser and sites have kept about what was opened. Saved pages, apps and settings stay.
        core.visits = [];
        core.saveHistory();
        core.recents = [];
        core.saveRecents();
        // One that could not be read, and was kept beside it, names such sites too.
        forgetBroken(core.homeFile);
        core.forgetPastDownloads();
        core.closedTabs.length = 0;
        core.forgetVideos();
        void Promise.all([clearStored(webSessions()), clearCopies(webSessions())]).then(() => {
          if (core.surface === 'page' && !core.page.isDestroyed()) {
            core.forgetVisitTo(core.page);
            core.page.reload();
          }
          core.layout();
          core.notify(l('Cleared: history, recent sites, and what sites had stored'));
        });
        break;
      case 'clearHistory':
        core.visits = [];
        core.saveHistory();
        core.forgetPastDownloads();
        // Those closed lately could be opened again from Tabs.
        core.closedTabs.length = 0;
        core.forgetVideos();
        core.layout();
        core.notify(l('Cleared the history'));
        break;
      case 'clearHome':
        core.recents = [];
        core.saveRecents();
        // One that could not be read, and was kept beside it, names such sites too.
        forgetBroken(core.homeFile);
        core.layout();
        core.notify(l('Cleared the recently opened sites'));
        break;
      case 'forgetSites':
        for (const key of Object.keys(core.sites)) delete core.sites[key];
        core.privateSites.clear();
        core.saveSites();
        core.applyZoom();
        core.tellBars();
        core.layout();
        core.notify(l("Forgotten: every site's answers, size and ad-blocking switch"));
        break;
      case 'updateFilters':
        core.notify(l('Downloading the filter list'));
        void core.deps.adBlock.refresh().then((ok) => {
          if (core.panel === 'settings') core.layout();
          core.notify(filterListsAnswer(ok, core.deps.adBlock.someMissing()));
        });
        break;
      case 'updateCatalogue':
        core.notify(l('Looking for reviewed profiles'));
        void core.deps.settings.refreshCatalogue().then((ok) => {
          if (core.panel === 'settings') core.layout();
          core.notify(ok ? l('Reviewed profiles are up to date') : l('Reviewed profiles could not be downloaded'));
        });
        break;
      case 'removeVoiceModel':
        core.voice.removeModel();
        core.layout();
        core.notify(l('The speech model is removed'));
        break;
      case 'checkUpdate':
        core.notify(l('Looking for a new version'));
        void core.deps.settings.lookForUpdate().then(() => {
          if (core.panel === 'settings') core.layout();
          core.notify(core.deps.settings.update().words);
        });
        break;
      case 'reset':
        core.deps.settings.reset();
        // The jobs given to buttons are gone too, and every view has to hear of it.
        core.sendKeys();
        core.applyZoom();
        core.applyPrivacy();
        core.tellBars();
        core.layout();
        core.notify(l('Settings are back to the usual'));
        break;
    }
  };
  // The store's own button says to switch browsers and cannot be pressed
  // here; the way to add an extension is on Crumpet Browser's menu. Said once on
  // arriving at an extension's page, and not again for the same one in a row.
  let toldAbout: string | null = null;
  const sayHowToAdd = (wc: WebContents, url: string): void => {
    if (wc !== core.page) return;
    const id = storeExtensionId(url);
    if (!id) {
      toldAbout = null;
      return;
    }
    if (id === toldAbout || core.extensions.ids().includes(id)) return;
    toldAbout = id;
    core.notify(l('To add this extension, open the menu and choose "Add this extension"'));
  };
  core.eachPage((wc) => {
    // A page just arrived at has no layer to show a notice yet: once it is built, and a moment for the layer to start.
    wc.on('did-navigate', () =>
      wc.once('dom-ready', () =>
        setTimeout(() => {
          if (!wc.isDestroyed()) sayHowToAdd(wc, wc.getURL());
        }, 600),
      ),
    );
    wc.on('did-navigate-in-page', (_e, url, isMainFrame) => isMainFrame && sayHowToAdd(wc, url));
  });
  return { menu, forgetAnswersOf, clearSiteData, settingsAction };
}
