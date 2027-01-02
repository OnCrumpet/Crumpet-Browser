// Messages from Crumpet Browser's own screens (the chrome view). Each is checked
// against what is on screen and what is known before it is acted on: the
// shell does not take a renderer's word for an address, an id or a folder.
import { accessSync, constants as fsConstants, rmSync } from 'node:fs';
import { join } from 'node:path';
import { writeJson } from '../store';
import { app, ipcMain } from 'electron';
import { offeredAt } from '../../shared/passwords';
import { searchUrl, siteKey, siteName, DEFAULT_SEARCH } from '../../shared/address';
import { EDIT_ACTIONS, MENU_ACTIONS, SETTINGS_ACTIONS, type ChromeMessage } from '../../shared/chrome';
import { removeRecent, removeSaved } from '../../shared/home';
import { STARTERS } from '../../shared/starters';

import { isPin, waitAfter, mustWait, wrongPin } from '../../shared/lock';
import { checkPin, makeLock } from '../lock';
import { cleanDomain, editStartsOff } from '../../shared/adblock';
import { BUTTON_ACTIONS, unmapButtons } from '../../shared/settings';
import { suggest, type Known } from '../../shared/suggest';
import { pngFromDataUrl } from '../../shared/icons';
import type { Core } from './core';
import { PROMPT_SETTLE_MS } from './core';
import { l } from '../../shared/i18n';

/** What this part adds to the browser for the other parts to use. */
export interface ChromeMessagesPart {
  /** Acts on what Crumpet Browser's own screens ask for. */
  onChrome: (event: Electron.IpcMainEvent, msg: ChromeMessage) => void;
}

export function createChromeMessages(core: Core): ChromeMessagesPart {
  /** The places the person already knows, most their own first: for the suggestions under an address field. */
  const knownPlaces = (): Known[] => [
    ...core.saved,
    ...core.apps.map((a) => ({ url: a.url, title: a.name })),
    ...core.recents.map((r) => ({ url: r.url, title: r.title })),
    ...core.visits.map((v) => ({ url: v.url, title: v.title })),
  ];
  /** The words last looked for on the page, so that pressing again goes to the next place. */
  let lastFound = '';
  core.eachPage((wc) =>
    wc.on('found-in-page', (_e, result) => {
      if (wc !== core.page || core.panel !== 'find' || !result.finalUpdate) return;
      core.notify(
        result.matches > 0
          ? l('{at} of {all}', {
              at: result.activeMatchOrdinal,
              all: result.matches,
            })
          : l('Not found on this page'),
      );
    }),
  );
  /** True while a change to Home that the PIN was just given for is being made. */
  let pinGiven = false;
  const noWrongTries = (): void => {
    core.pinFailures = 0;
    core.pinNotBefore = 0;
    rmSync(join(core.dataDir, 'pin-wait.json'), { force: true });
  };
  /** The half a minute Settings waits for a button. */
  let captureTimer: NodeJS.Timeout | undefined;
  const CAPTURE_MS = 30_000;
  const onChrome = (event: Electron.IpcMainEvent, msg: ChromeMessage): void => {
    // Only Crumpet Browser's own screen, and only its top frame.
    if (event.sender !== core.chrome || event.senderFrame !== core.chrome.mainFrame) return;
    if (!msg || typeof msg !== 'object') return;
    // Taking a tile off Home is a change to Home; from Settings the PIN has been given already.
    if (
      (msg.kind === 'removeRecent' ||
        msg.kind === 'removeSaved' ||
        (msg.kind === 'removeApp' && core.panel !== 'settings')) &&
      core.lock?.homeOnly &&
      !core.unlocked &&
      !pinGiven
    ) {
      core.withPin(l('Enter the PIN to change what is on Home'), () => {
        pinGiven = true;
        try {
          onChrome(event, msg);
        } finally {
          pinGiven = false;
        }
      });
      return;
    }
    switch (msg.kind) {
      case 'pin': {
        if (core.panel !== 'pin' || !core.pinFor || !isPin(msg.digits)) break;
        if ('set' in core.pinFor) {
          if (core.pinFor.first === null) {
            core.pinFor = { set: true, first: msg.digits };
            core.layout();
          } else if (core.pinFor.first !== msg.digits) {
            core.pinFor = { set: true, first: null };
            core.layout();
            core.notify(l('Those two were not the same. Choose again'));
          } else {
            core.lock = makeLock(msg.digits, core.lock?.homeOnly ?? false, core.lock?.youtube);
            const saved = core.saveLock();
            // Wrong tries at the PIN before this one say nothing about it: the right new one is taken at once. (A
            // PIN is set only where there is none, or after the one there is was given.)
            noWrongTries();
            core.panel = 'settings';
            core.layout();
            if (saved) core.notify(l('The PIN is set'));
          }
          break;
        }
        if (Date.now() < core.pinNotBefore) {
          core.layout();
          core.notify(mustWait(core.pinNotBefore - Date.now()));
          break;
        }
        if (!core.lock || !checkPin(core.lock, msg.digits)) {
          core.pinFailures += 1;
          core.pinNotBefore = Date.now() + waitAfter(core.pinFailures);
          writeJson(join(core.dataDir, 'pin-wait.json'), { failures: core.pinFailures, notBefore: core.pinNotBefore });
          core.layout();
          core.notify(core.pinNotBefore > Date.now() ? wrongPin(waitAfter(core.pinFailures)) : l('Wrong PIN'));
          break;
        }
        noWrongTries();
        const then = core.pinFor.then;
        core.panel = null;
        core.pinFor = null;
        then();
        break;
      }
      case 'extension': {
        // From the Settings screen: open an extension's own page, or remove it.
        const item =
          core.panel === 'settings' && typeof msg.id === 'string'
            ? core.extensions.list().find((e) => e.id === msg.id)
            : undefined;
        if (!item) break;
        if (msg.op === 'remove') {
          void core.extensions.remove(item.id).then(() => {
            core.layout();
            core.notify(l('"{name}" is removed', { name: item.name }));
          });
        } else if (msg.op === 'open' && (item.options ?? item.popup))
          core.openInSharedTab(`chrome-extension://${item.id}/${item.options ?? item.popup}`);
        break;
      }
      case 'lock':
        // The lock's own settings, on the Settings screen: the PIN was given to get there.
        if (core.panel !== 'settings') break;
        if (msg.op === 'set') {
          core.pinFor = { set: true, first: null };
          core.panel = 'pin';
        } else if (msg.op === 'remove') {
          core.lock = null;
          core.unlocked = false;
          core.saveLock();
          core.matchYoutube();
          void core.refreshStarterIcons();
        } else if (msg.op === 'homeOnly' && core.lock) {
          core.lock = { ...core.lock, homeOnly: !core.lock.homeOnly };
          core.unlocked = false;
          core.saveLock();
          core.lockViews();
          core.matchYoutube();
          // The sites to try may be on Home again, with their pictures where those were asked for.
          void core.refreshStarterIcons();
        } else if (msg.op === 'youtube' && core.lock) {
          core.lock = { ...core.lock, youtube: !(core.lock.youtube ?? core.lock.homeOnly) };
          core.saveLock();
          core.matchYoutube();
        }
        core.layout();
        break;
      case 'open':
        if (typeof msg.input === 'string') core.openTyped(msg.input);
        break;
      case 'openRecent':
        if (typeof msg.url === 'string' && core.recents.some((r) => r.url === msg.url)) core.open(msg.url, true);
        break;
      case 'openStarter':
        if (STARTERS.some((x) => x.url === msg.url)) core.open(msg.url, true);
        break;
      case 'starterPictures':
        // A setting like the others, so behind the PIN like them; and a change to Home.
        if (core.surface !== 'home') break;
        core.withPin(l('Enter the PIN to change what is on Home'), () => {
          core.deps.settings.set('starterIcons', true);
          core.layout();
          core.askForPictures();
        });
        break;
      case 'openApp':
        if (typeof msg.id === 'string') core.openApp(msg.id);
        break;
      case 'icon':
        // A picture Crumpet Browser's own screen drew from a site's icon.
        if (typeof msg.id === 'number') core.drawing.get(msg.id)?.(pngFromDataUrl(msg.png));
        break;
      case 'tab':
        if (core.panel === 'tabs') core.tabAction(msg.op, msg.id);
        break;
      case 'openSaved':
        if (typeof msg.url === 'string' && core.saved.some((p) => p.url === msg.url)) core.open(msg.url, false);
        break;
      case 'removeSaved':
        if (core.surface === 'home' && typeof msg.url === 'string' && core.saved.some((p) => p.url === msg.url)) {
          core.saved = removeSaved(core.saved, msg.url);
          core.saveRecents();
          core.panel = null;
          core.layout();
          core.notify(l('That page is no longer on Home'));
        }
        break;
      case 'suggest':
        // Looked for in what is kept here, and nowhere else.
        if (typeof msg.text === 'string') {
          const text = msg.text.slice(0, 200);
          const local = suggest(text, knownPlaces());
          core.chrome.send('longboard:suggestions', { text, list: local });
          void core.searchSuggestions(text).then((words) => {
            if (!words.length || core.chrome.isDestroyed()) return;
            const template = core.config.search ?? DEFAULT_SEARCH;
            const more = words.map((w) => ({ url: searchUrl(w, template), text: w, search: true }));
            core.offeredSearches = new Set(more.map((m) => m.url));
            // Fewer of the places already known, so the list stays short enough to walk with a remote.
            core.chrome.send('longboard:suggestions', { text, list: [...local.slice(0, 3), ...more] });
          });
        }
        break;
      case 'openSuggestion':
        if (
          typeof msg.url === 'string' &&
          (knownPlaces().some((k) => k.url === msg.url) || core.offeredSearches.has(msg.url))
        )
          core.open(msg.url, true);
        break;
      case 'find':
        if (core.panel === 'find' && core.surface === 'page' && typeof msg.text === 'string' && msg.text.trim()) {
          const text = msg.text.trim().slice(0, 200);
          core.page.findInPage(text, { forward: msg.forward !== false, findNext: text === lastFound });
          lastFound = text;
        }
        break;
      case 'openVisit':
        if (core.panel === 'history' && typeof msg.url === 'string' && core.visits.some((v) => v.url === msg.url))
          core.open(msg.url, true);
        break;
      case 'forgetVisit':
        if (core.panel === 'history' && typeof msg.url === 'string' && core.visits.some((v) => v.url === msg.url)) {
          core.visits = core.visits.filter((v) => v.url !== msg.url);
          core.saveHistory();
          core.layout();
        }
        break;
      case 'folder':
        if (core.panel !== 'settings') break;
        if (core.pickAt === null && msg.path !== null) core.lookForDrives();
        if (msg.path === null) core.pickAt = null;
        else if (core.isFolder(msg.path)) core.pickAt = msg.path;
        // The chooser opens on the folder in use; when that is not there yet, on the home folder.
        else if (core.pickAt === null) core.pickAt = app.getPath('home');
        else core.notify(l('That folder cannot be opened'));
        core.layout();
        break;
      case 'captureButton': {
        if (core.panel !== 'settings') break;
        core.capturing =
          typeof msg.action === 'string' && BUTTON_ACTIONS.some((a) => a.action === msg.action) ? msg.action : null;
        clearTimeout(captureTimer);
        // Given up on after half a minute (ten seconds was short for someone finding a button by feel), so nothing is left waiting for a press nobody makes.
        const asked = core.capturing;
        if (asked)
          captureTimer = setTimeout(() => {
            if (core.capturing !== asked) return;
            core.capturing = null;
            core.notify(l('No button was set'));
            core.layout();
          }, CAPTURE_MS);
        core.layout();
        break;
      }
      case 'clearButtons':
        if (core.panel !== 'settings' || typeof msg.action !== 'string') break;
        if (core.deps.settings.set('keys', unmapButtons(core.config.keys, msg.action))) core.sendKeys();
        core.layout();
        break;
      case 'setting':
        if (core.panel !== 'settings' || typeof msg.name !== 'string') break;
        // Button mappings are set by pressing the button, not by a message naming it.
        if (msg.name === 'keys') break;
        if (msg.name === 'downloads' && msg.value !== null) {
          // A folder that is there and can be written to, or nothing changes.
          let usable = core.isFolder(msg.value);
          try {
            if (usable) accessSync(msg.value as string, fsConstants.W_OK);
          } catch {
            usable = false;
          }
          if (!usable) {
            core.notify(l('Files cannot be saved in that folder'));
            break;
          }
          core.pickAt = null;
        }
        if (!core.deps.settings.set(msg.name, msg.value)) {
          core.notify(l('That setting could not be changed'));
          break;
        }
        if (msg.name === 'pageSize') core.applyZoom();
        if (msg.name === 'playerBar') core.tellBars();
        // One that came up by itself stops being answered at once.
        if (msg.name === 'phoneAtSignIn' && msg.value === false) core.endPhoneOffer();
        // Switched on again, the row has every site, the ones taken off before too.
        if (msg.name === 'siteSuggestions' && msg.value !== false) {
          core.notOffered = [];
          core.saveRecents();
        }
        if (msg.name === 'starterIcons' || msg.name === 'siteIcons' || msg.name === 'siteSuggestions') {
          // Off again, the pictures go.
          core.saveRecents();
          core.askForPictures();
        }
        core.applyPrivacy();
        core.layout();
        break;
      case 'startsOff': {
        const domain = cleanDomain(msg.domain);
        if (core.panel !== 'settings' || (msg.op !== 'add' && msg.op !== 'toggle')) break;
        if (!domain) {
          core.notify(l('That is not a site name. Try something like example.com'));
          break;
        }
        const next = editStartsOff(
          core.deps.adBlock.reviewed(),
          core.config.adBlockingStartsOff ?? [],
          core.config.adBlockingStartsOn ?? [],
          msg.op,
          domain,
        );
        core.deps.settings.set('adBlockingStartsOff', next.added.length ? next.added : null);
        core.deps.settings.set('adBlockingStartsOn', next.removed.length ? next.removed : null);
        core.layout();
        break;
      }
      case 'settingsAction':
        if (core.panel === 'settings' && SETTINGS_ACTIONS.includes(msg.action)) core.settingsAction(msg.action);
        break;
      case 'forgetPlayerBar':
        if (core.panel === 'settings' && typeof msg.site === 'string') core.forgetBar(msg.site);
        break;
      case 'forgetAnswers':
        if (core.panel === 'settings' && typeof msg.site === 'string') core.forgetAnswersOf(msg.site);
        break;
      case 'cancelDownload': {
        const d = core.downloads.find((x) => x.id === msg.id);
        if (core.panel !== 'downloads') break;
        if (d?.state === 'going') d.item.cancel();
        else if (d?.state === 'saving') d.stop?.abort();
        break;
      }
      case 'saveDownload': {
        const d = core.downloads.find((x) => x.id === msg.id);
        if (core.panel === 'downloads' && d?.state === 'unsaved') void core.keep(d);
        break;
      }
      case 'removeRecent':
        if (core.surface === 'home' && typeof msg.url === 'string' && core.recents.some((r) => r.url === msg.url)) {
          const name = siteName(msg.url);
          core.recents = removeRecent(core.recents, msg.url);
          core.saveRecents();
          core.panel = null;
          core.layout();
          core.notify(l('Removed {name} from Home', { name }));
        }
        break;
      case 'removeStarter': {
        const site = STARTERS.find((x) => x.url === msg.url);
        const key = site && siteKey(site.url);
        if (core.surface !== 'home' || !site || !key) break;
        core.notOffered = [...new Set([...core.notOffered, key])];
        core.saveRecents();
        core.panel = null;
        core.layout();
        core.notify(l('Removed {name} from Home', { name: site.name }));
        break;
      }
      case 'removeApp':
        if (
          (core.surface === 'home' || core.panel === 'settings') &&
          typeof msg.id === 'string' &&
          core.apps.some((a) => a.id === msg.id)
        ) {
          // From Settings the screen stays open; from a Home tile the menu closes.
          if (core.panel !== 'settings') core.panel = null;
          core.removeAppById(msg.id);
          core.layout();
        }
        break;
      case 'edit':
        if (EDIT_ACTIONS.includes(msg.action)) core.editAction(msg.action);
        break;
      case 'addApp':
        if (core.panel === 'addApp' && core.surface === 'page') {
          void core.addCurrentAsApp({
            name: typeof msg.name === 'string' ? msg.name : '',
            ownSession: msg.ownSession === true,
            launcher: msg.launcher === true,
          });
        }
        break;
      case 'menu':
        if (MENU_ACTIONS.includes(msg.action)) core.menu(msg.action);
        break;
      case 'extensionButton':
        if (core.panel !== 'menu') break;
        if (typeof msg.id === 'string') core.pressExtensionButton(msg.id);
        else if (msg.id === null) core.closeExtensionPanel();
        break;
      case 'extensionEntry':
        if (core.panel !== 'menu' || typeof msg.key !== 'string' || core.surface !== 'page') break;
        if (!core.isTab(core.partition) || core.isPrivate(core.partition)) break;
        if (core.extensions.chooseEntry(msg.key, core.page)) {
          core.panel = null;
          core.layout();
        }
        break;
      case 'fillLogin': {
        const user = msg.user;
        const to = core.page;
        const offered = (): string | null => offeredAt(core.loginForms.get(to), to.getURL());
        const place = core.surface === 'page' ? offered() : null;
        if (!core.loginsOn() || typeof user !== 'string' || !place) break;
        core.panel = null;
        core.layout();
        void core.passwords.reveal(place, user).then((password) => {
          // Only into the site it was asked for, while a page of it with a form is still the one there.
          if (password === null || to.isDestroyed() || offered() !== place) return;
          core.notify(l("Filled in. Press the site's own button to sign in"));
          // After those words: the page says so in their place when its form has gone meanwhile.
          to.send('longboard:fill', { user, password, place });
        });
        break;
      }
      case 'password': {
        if (core.panel !== 'settings') break;
        let done = true;
        if (msg.op === 'removeAll') done = core.passwords.removeAll();
        else if (msg.op === 'remove' && typeof msg.place === 'string' && typeof msg.user === 'string')
          done = core.passwords.remove(msg.place, msg.user);
        else if (msg.op === 'offerAgain' && typeof msg.place === 'string')
          done = core.passwords.setNever(
            core.passwords.never().find((n) => n.replace(/^https?:\/\//, '') === msg.place) ?? msg.place,
            false,
          );
        core.layout();
        if (!done) core.notify(l('That could not be written down. Is the disk full?'));
        break;
      }
      case 'answer':
        // "Never for this site", said to keeping a password.
        if (
          msg.allow !== true &&
          msg.never === true &&
          core.pending?.what === 'password' &&
          !core.passwords.setNever(core.pending.place, true)
        )
          core.notify(l('That could not be written down. Is the disk full?'));
        // A yes in the first moments of a question is not counted: a page can
        // time its request for when OK is about to be pressed for something else.
        if (msg.allow === true && Date.now() - core.promptShownAt < PROMPT_SETTLE_MS) break;
        // Back on the question is "not now": asked again another time.
        if (core.pending?.what === 'login' && msg.allow !== true) core.signInRefused(core.pending.from);
        core.answerPrompt(msg.allow === true, msg.remember !== false, typeof msg.choice === 'number' ? msg.choice : 0);
        break;
      case 'login': {
        // A name and password for the site's plain sign-in: handed to the engine for the request that waits, and kept nowhere.
        const asked = core.pending;
        if (core.panel !== 'prompt' || asked?.what !== 'login') break;
        if (typeof msg.user !== 'string' || typeof msg.password !== 'string') break;
        core.pending = null;
        core.panel = null;
        asked.answer({ user: msg.user.slice(0, 1000), password: msg.password.slice(0, 1000) });
        core.layout();
        break;
      }
      default:
        break;
    }
  };
  ipcMain.on('longboard:chrome', onChrome);
  return { onChrome };
}
