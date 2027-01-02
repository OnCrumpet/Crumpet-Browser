// Permissions: a site gets nothing until the person says yes for that site
// (Hard rule 13). Also answerPrompt, which carries out the answer to every
// kind of question on screen: a permission, a profile, an extension, a
// download, a password, the speech model, protected video, an account to
// hand back.
import { rmSync } from 'node:fs';
import { voiceModelSize } from '../../shared/voice';
import { DECLINED, HAND_BACKS, signInAnswer, steamAnswer } from '../handback';
import { siteKey } from '../../shared/address';
import { hasPermission, mayAsk, permissionDecision, withAnswers } from '../../shared/permissions';
import { type Profile } from '../../shared/profile';
import { PROTECTED_VIDEO_WORDS } from '../../shared/protected-video';
import { harmKey } from '../../shared/harmful';
import type { Core } from './core';
import { goesWithPage } from './site-asks';
import { l } from '../../shared/i18n';

/** How long the system may take to say what it has to hear with, before the site's question is put as it is. */
const DEVICES_WAIT_MS = 2000;
/** How long a notice on a page stays (layer/index.ts). */
const NOTICE_MS = 6000;

/** What this part adds to the browser for the other parts to use. */
export interface PermissionsPart {
  /** Carries out the answer to the question on screen. `remember` keeps the answer, for the kinds of question that can be remembered; `choice` is which of the things offered was chosen. */
  answerPrompt: (allow: boolean, remember: boolean, choice?: number) => void;
  /** Asks, once, whether to use a profile someone gave the person (docs/PROFILES.md section 3). */
  askAboutProfile: (profile: Profile) => void;
}

export function createPermissions(core: Core): PermissionsPart {
  /** Whether this machine has a microphone. Crumpet Browser's own screen looks, not the page. True when it cannot be told. */
  const hasMicrophone = async (): Promise<boolean> => {
    try {
      const look = core.chrome.executeJavaScript(
        "navigator.mediaDevices.enumerateDevices().then((all) => all.some((d) => d.kind === 'audioinput'))",
      ) as Promise<unknown>;
      const late = new Promise<null>((done) => setTimeout(() => done(null), DEVICES_WAIT_MS));
      return (await Promise.race([look, late])) !== false;
    } catch {
      return true;
    }
  };
  core.eachSession((web) =>
    web.setPermissionRequestHandler((wc, permission, callback, details) => {
      const url = details.requestingUrl || wc.getURL();
      const key = siteKey(url);
      const mediaTypes = 'mediaTypes' in details && Array.isArray(details.mediaTypes) ? details.mediaTypes : [];
      // An answer given to a site counts only for its pages loaded securely.
      const decision = permissionDecision(
        permission,
        key && mayAsk(url) ? core.sites[key] : undefined,
        mediaTypes,
        core.config.neverAsk,
      );
      const answered = (): void => {
        if (decision.kind !== 'ask') {
          callback(decision.kind === 'grant');
          return;
        }
        // Only the page in front is asked about, only when it was loaded securely,
        // and one question at a time: anything else is refused for now, unremembered.
        const same =
          core.pending?.what === 'permission' &&
          core.pending.site === key &&
          core.pending.names.join() === decision.names.join();
        if (wc !== core.page || core.surface !== 'page' || !key || !mayAsk(url) || (core.pending && !same)) {
          callback(false);
          return;
        }
        if (core.pending?.what === 'permission') core.pending.answer.push(callback);
        else {
          core.pending = { what: 'permission', site: key, names: decision.names, answer: [callback] };
          core.panel = 'prompt';
          core.layout();
        }
      };
      // Sound alone, on a machine that has no microphone: many sites give up without a word then,
      // and a question about something that is not there would only mislead.
      const forSound = permission === 'media' && mediaTypes.includes('audio') && !mediaTypes.includes('video');
      if (!forSound || decision.kind === 'deny' || wc !== core.page || core.surface !== 'page') {
        answered();
        return;
      }
      // A question belongs to the page that asked it: one left meanwhile gets no answer but no.
      let left = false;
      const leaves = (_e: unknown, _url: string, isInPlace: boolean, isMainFrame: boolean): void => {
        if (isMainFrame && !isInPlace) left = true;
      };
      wc.on('did-start-navigation', leaves);
      void hasMicrophone().then((has) => {
        if (core.win.isDestroyed()) return;
        if (!wc.isDestroyed()) wc.off('did-start-navigation', leaves);
        if (left || wc.isDestroyed()) callback(false);
        else if (has) answered();
        else {
          callback(false);
          if (wc === core.page && core.surface === 'page')
            core.notify(l('No microphone could be used on this machine'));
        }
      });
    }),
  );
  core.eachSession((web) =>
    web.setPermissionCheckHandler((_wc, permission, origin, details) => {
      const key = siteKey(origin);
      const mediaType = details.mediaType === 'video' || details.mediaType === 'audio' ? [details.mediaType] : [];
      return hasPermission(
        permission,
        key && mayAsk(origin) ? core.sites[key] : undefined,
        mediaType,
        core.config.neverAsk,
      );
    }),
  );
  const answerPrompt = (allow: boolean, remember: boolean, choice = 0): void => {
    const asked = core.pending;
    if (!asked) return;
    core.pending = null;
    core.panel = null;
    if (asked.what === 'extension') {
      core.layout();
      if (!allow) {
        core.extensions.discard(asked.extension);
        return;
      }
      void core.extensions.enable(asked.extension).then(
        () => {
          core.layout();
          core.notify(
            l('"{name}" is added. Settings, under Extensions, opens or removes it', { name: asked.extension.name }),
          );
        },
        (err) => {
          console.error(`[longboard] extension could not be switched on: ${String(err).slice(0, 200)}`);
          core.extensions.discard(asked.extension);
          core.notify(l('"{name}" could not be added: this browser cannot run it', { name: asked.extension.name }));
        },
      );
      return;
    }
    if (asked.what === 'handBack') {
      core.layout();
      if (!allow) {
        core.writeHandBack(asked.ask, DECLINED);
        core.backToAsker(asked.ask);
        return;
      }
      // A sign-in: the one-time code the site gave, and nothing else. It was held
      // in memory since the site handed it over, and is written only now.
      if (HAND_BACKS[asked.ask.what].kind === 'signIn') {
        const line = asked.code ? signInAnswer(asked.code, asked.ask.made) : null;
        core.writeHandBack(asked.ask, line ?? DECLINED);
        core.notify(
          line
            ? l('That program is signed in to {site}. Going back to it', { site: HAND_BACKS[asked.ask.what].site })
            : l('{site} gave no sign-in to share, so nothing was shared', { site: HAND_BACKS[asked.ask.what].site }),
        );
        if (line) core.backToAsker(asked.ask);
        return;
      }
      void asked.from
        .fetch(`${asked.ask.at.owned}?t=${Date.now()}`, { credentials: 'include', cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : null))
        .then((said: unknown) => {
          const line = steamAnswer(asked.steamid, said);
          if (!line) throw new Error('not a list');
          core.writeHandBack(asked.ask, line);
          core.notify(l('The list was shared. Going back to the program that asked for it'));
          core.backToAsker(asked.ask);
        })
        .catch(() => {
          core.writeHandBack(asked.ask, DECLINED);
          core.notify(
            l('The list could not be fetched from {site}, so nothing was shared', {
              site: HAND_BACKS[asked.ask.what].site,
            }),
          );
        });
      return;
    }
    if (asked.what === 'window') {
      core.layout();
      if (allow) asked.open();
      else core.windowRefused(asked.from);
      return;
    }
    if (asked.what === 'certificate') {
      asked.answer(allow ? (asked.choices[choice] ?? null) : null);
      core.layout();
      return;
    }
    if (asked.what === 'login') {
      // Yes comes with a name and password, as a message of its own (chrome-messages.ts); this is a no.
      asked.answer(null);
      core.layout();
      return;
    }
    if (asked.what === 'harmful') {
      core.layout();
      if (!allow) return;
      // For this site, until Crumpet Browser is closed: the question is not put again on every page of it.
      const key = harmKey(asked.url);
      if (key) core.openedAnyway.add(key);
      core.open(asked.url, asked.remember);
      return;
    }
    if (asked.what === 'voiceModel') {
      core.layout();
      if (!allow) return;
      core.notify(l('Fetching the speech model, {size}. This is done once', { size: voiceModelSize() }));
      void core.voice
        .fetchModel(() => undefined)
        .then((ok) => {
          if (core.win.isDestroyed()) return;
          if (ok) core.speak();
          else core.notify(l('The speech model could not be fetched. Is this machine online?'));
        });
      return;
    }
    if (asked.what === 'protectedVideo') {
      core.layout();
      // The site this start was for, if any, opens at the answer: what is said has to be said there, not on the page
      // it takes the place of.
      const say = (text: string): void => {
        setTimeout(() => {
          const front = core.active();
          if (front.isDestroyed()) return;
          if (!front.isLoading()) return core.notify(text);
          // As soon as there is a page to say it on, or the loading has come to nothing: not when its last picture is
          // in. Said again on a page that the first one sends on to while it would still be read.
          let said = false;
          const now = (): void => {
            if (!said) setTimeout(() => front.off('dom-ready', now), NOTICE_MS);
            said = true;
            core.notify(text);
          };
          front.on('dom-ready', now);
          front.once('did-stop-loading', () => {
            if (!said) now();
          });
        }, 0);
      };
      // "Not now" says nothing, so the tip about the menu need not wait.
      if (!allow && !remember) core.tipWaits = false;
      const kept = core.deps.protectedVideo.answer(allow ? true : remember ? false : null);
      if (!kept) {
        say(l('That could not be written down. Is the disk full?'));
        return;
      }
      if (allow) {
        if (!core.deps.protectedVideo.restarts) say(l(PROTECTED_VIDEO_WORDS.nextTime));
        return;
      }
      // Back and "Not now" are the same: the next start asks again. A no is kept.
      if (remember) say(l(PROTECTED_VIDEO_WORDS.saidNo));
      return;
    }
    if (asked.what === 'password') {
      // Back is "not now" and leaves it to be asked for again from the menu; an answer settles it.
      if (remember) core.typed.delete(core.page);
      core.layout();
      if (allow)
        void core.passwords
          .save(asked.place, asked.user, asked.password, Date.now())
          .then((kept) =>
            core.notify(
              kept
                ? l('That password is kept. Settings, under Passwords, lists and removes them')
                : l('That password could not be kept: the keyring did not take it, or the disk is full'),
            ),
          );
      return;
    }
    if (asked.what === 'profile') {
      core.deps.profiles.answer(asked.profile, allow, remember);
      core.layout();
      // The page starts again so the profile applies from its first moment.
      if (allow && core.surface === 'page') core.page.reload();
      return;
    }
    if (asked.what === 'download') {
      const d = asked.download;
      core.layout();
      if (!allow) {
        // What arrived while the question was up is thrown away.
        if (!d.arrived) d.item.cancel();
        rmSync(d.temp, { force: true });
        return;
      }
      d.agreed = true;
      core.downloads.unshift(d);
      // The list is of this run only, and not endless: the oldest finished ones go first.
      while (core.downloads.length > core.MAX_LISTED) {
        let old = core.downloads.length - 1;
        while (old >= 0 && ['going', 'saving'].includes(core.downloads[old]!.state)) old -= 1;
        if (old < 0) break;
        // One that could not be saved is let go with its line in the list.
        for (const gone of core.downloads.splice(old, 1))
          if (gone.state === 'unsaved') rmSync(gone.temp, { force: true });
      }
      if (d.arrived) void core.keep(d);
      else {
        d.state = 'going';
        core.showDownloads(true);
      }
      return;
    }
    if (remember && !core.isPrivate(core.partition)) {
      core.sites[asked.site] = {
        ...core.sites[asked.site],
        ...withAnswers(core.sites[asked.site], asked.names, allow),
      };
      core.saveSites();
    }
    for (const answer of asked.answer) answer(allow);
    core.layout();
  };
  const askAboutProfile = (profile: Profile): void => {
    if (core.pending || core.surface !== 'page') return;
    core.pending = { what: 'profile', profile };
    core.panel = 'prompt';
    core.layout();
  };
  // A question belongs to the page that asked it.
  core.eachPage((wc) =>
    wc.on('did-start-navigation', (_e, _url, isInPlace, isMainFrame) => {
      if (wc === core.page && isMainFrame && !isInPlace && goesWithPage(core.pending)) answerPrompt(false, false);
    }),
  );
  return { answerPrompt, askAboutProfile };
}
