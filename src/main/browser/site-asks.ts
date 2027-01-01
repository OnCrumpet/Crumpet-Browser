// What a site asks for beside its page: another window (shared/site-windows.ts
// decides), a certificate that says who the person is, and a name and
// password for the web's plain sign-in, which has no page of its own. Each
// is asked about on Crumpet Browser's own screen, and answered with no when
// the page goes before the person has said.
import { app, type WebContents } from 'electron';
import { siteKey, siteName } from '../../shared/address';
import type { ChromeState } from '../../shared/chrome';
import { readForm, windowAnswer, type GoThere } from '../../shared/site-windows';
import { blockReason } from '../navigation';
import type { Core } from './core';
import { framesIn, isNotice } from './core';
import { l } from '../../shared/i18n';

/** What this part adds to the browser for the other parts to use. */
export interface SiteAsksPart {
  /** The person has pressed something on this page: what it now opens is taken to be what they asked for. */
  pressed: (wc: WebContents) => void;
  /** The person does not want what this page wants to open: it is not asked about again until another page comes. */
  windowRefused: (wc: WebContents) => void;
  /** The person said no to signing in here: this page does not ask again by itself. */
  signInRefused: (wc: WebContents) => void;
}

/** The questions of this part, by what they are about. */
type Asked = Extract<NonNullable<Core['pending']>, { what: 'window' | 'certificate' | 'login' }>;

/** Such a question as Crumpet Browser's own screen draws it. */
export function askedBySite(asked: Asked): ChromeState['prompt'] {
  if (asked.what === 'window')
    return { what: 'window', site: siteName(asked.url) || asked.url, from: siteName(asked.from.getURL()) };
  if (asked.what === 'certificate')
    return {
      what: 'certificate',
      site: asked.site,
      choices: asked.choices.map((c) => ({ name: c.subjectName, issuer: c.issuerName })),
    };
  return { what: 'login', site: asked.site, secure: asked.secure, again: asked.again };
}

/** True for a question that belongs to the page in front, and goes when that page does. */
export const goesWithPage = (asked: Core['pending']): boolean =>
  asked !== null && ['permission', 'window', 'certificate', 'login'].includes(asked.what);

/** Keys that move about or leave: pressing one asks a page for nothing. */
const MOVING = /^(Arrow|ContextMenu|Page|Browser|Escape|Tab|Home|End|Shift|Control|Alt|Meta|Dead|Unidentified)/;

/** More than this many certificates would not fit the screen; a person has one or two. */
const MOST_CERTIFICATES = 6;

export function createSiteAsks(core: Core): SiteAsksPart {
  /** When the person last pressed something on the page each view shows. */
  const pressedAt = new WeakMap<WebContents, number>();
  /** Pages whose wish to open something was turned down. */
  const refused = new WeakSet<WebContents>();
  const pressed = (wc: WebContents): void => void pressedAt.set(wc, Date.now());
  core.eachPage((wc) => {
    wc.on('before-input-event', (_e, input) => {
      if (input.type === 'keyDown' && !MOVING.test(input.key)) pressed(wc);
    });
    // A mouse and a finger. (A game controller is read in the page: its layer says so, layer-messages.ts.)
    wc.on('input-event', (_e, input) => {
      if (input.type === 'mouseDown' || input.type === 'touchStart' || input.type === 'gestureTap') pressed(wc);
    });
    // What was pressed on the page before asked for this page, not for what it opens.
    wc.on('did-navigate', () => {
      pressedAt.delete(wc);
      refused.delete(wc);
    });
  });

  /** True when the page holds a frame that is not plainly the site's own. */
  const strangersIn = (wc: WebContents, here: string | null): boolean =>
    framesIn(wc).some((frame) => {
      try {
        return siteKey(frame.origin) !== here;
      } catch {
        return true;
      }
    });

  /**
   * Opens what the page asked a window for in its place. The page goes there
   * itself (preload/go-there.ts), so that the site knows who sent the person
   * and is given the cookies that go with that, and a form is sent whole.
   */
  const go = (wc: WebContents, details: Electron.HandlerDetails): void => {
    const { url, referrer, postBody } = details;
    if (wc !== core.page || wc.isDestroyed()) return;
    const from = wc.getURL();
    const website = siteKey(from) !== null;
    let form: GoThere['form'] = null;
    if (postBody) {
      const bytes = postBody.data.every((part) => part.type === 'rawData')
        ? Buffer.concat(postBody.data.map((part) => part.bytes)).toString('latin1')
        : null;
      form = bytes === null ? null : readForm(postBody.contentType, bytes, postBody.boundary);
      if (!form || !website) {
        // A file chosen on the page cannot be handed back to it. The shell
        // sends the form then, but only where it stays on the site it is on:
        // to another site it would count as the person's own doing there.
        if (website && new URL(from).origin !== new URL(url).origin) {
          core.notify(
            l('That form holds a file and goes to {site}, another site. It was not sent', { site: siteName(url) }),
          );
          return;
        }
        const type =
          postBody.boundary && !postBody.contentType.includes('boundary=')
            ? `${postBody.contentType}; boundary=${postBody.boundary}`
            : postBody.contentType;
        void wc
          .loadURL(url, {
            ...(referrer?.url ? { httpReferrer: referrer } : {}),
            postData: postBody.data,
            extraHeaders: `content-type: ${type}`,
          })
          .catch(() => undefined);
        return;
      }
    }
    if (!website) void wc.loadURL(url).catch(() => undefined);
    else wc.send('longboard:go', { url, quiet: !referrer?.url, form } satisfies GoThere);
  };

  // No pop-up windows: what asks for one opens in the same view.
  core.eachPage((wc) =>
    wc.setWindowOpenHandler((details) => {
      const { url, referrer } = details;
      // An empty window a script means to fill in later is refused outright:
      // opened in this view it would put a blank page in place of the site.
      if (wc !== core.page || isNotice(url)) return { action: 'deny' };
      const here = siteKey(wc.getURL());
      const at = pressedAt.get(wc);
      const sincePress = at === undefined ? null : Date.now() - at;
      const answer = windowAnswer({
        asker: referrer?.url ? siteKey(referrer.url) : null,
        here,
        target: siteKey(url),
        sincePress,
        strangers: strangersIn(wc, here),
      });
      if (answer === 'refuse') {
        console.error(
          `[longboard] a window another site's frame asked for was refused: ${siteKey(referrer?.url ?? '')}`,
        );
        return { action: 'deny' };
      }
      if (answer === 'open' || blockReason(url, core.navRules())) {
        // (One that may not open at all is said so, or asked about for that reason, and nothing more.)
        if (core.allowed(url)) go(wc, details);
        return { action: 'deny' };
      }
      // One question at a time, over nothing the person is busy with; and a no
      // holds until they press something here or another page comes.
      if (core.pending || core.panel || core.surface !== 'page' || (refused.has(wc) && sincePress === null)) {
        console.error(`[longboard] a page wanted to open ${siteName(url)} with no press; not asked about now`);
        return { action: 'deny' };
      }
      core.pending = { what: 'window', from: wc, url, open: () => go(wc, details) };
      core.panel = 'prompt';
      setImmediate(core.layout);
      return { action: 'deny' };
    }),
  );
  const windowRefused = (wc: WebContents): void => {
    refused.add(wc);
    pressedAt.delete(wc);
  };

  /** Whether a question from this view can be put on screen now. */
  const canAsk = (wc: WebContents | null): wc is WebContents =>
    !core.win.isDestroyed() && wc === core.page && core.surface === 'page' && !core.pending;

  // A certificate of the person's own says who they are, often by their full
  // name. The engine would send the first one it finds; here none goes
  // anywhere without a yes. The engine holds on to the answer for that site
  // until the browser closes.
  app.on('select-client-certificate', (event, wc, where, list, callback) => {
    event.preventDefault();
    const answer = (chosen: Electron.Certificate | null): void => callback(chosen as Electron.Certificate);
    if (!canAsk(wc) || !list.length) {
      answer(null);
      return;
    }
    core.pending = {
      what: 'certificate',
      // What comes is a host and port, though the documentation says an address.
      site: siteName(where) || siteName(`https://${where}`) || where,
      from: wc,
      choices: list.slice(0, MOST_CERTIFICATES),
      answer,
    };
    core.panel = 'prompt';
    core.layout();
  });

  // The web's plain sign-in, which routers, printers and home servers use: the
  // server answers "who are you?" and the browser is to ask. Only for the
  // site the page in front is on or is going to: a picture or a frame from
  // elsewhere could otherwise ask in its name. The name and password go to
  // the engine and nowhere else: not logged, not kept, not offered to be kept.
  const goingTo = new WeakMap<WebContents, string>();
  core.eachPage((wc) => {
    wc.on('did-start-navigation', (details) => {
      if (details.isMainFrame && !details.isSameDocument) goingTo.set(wc, details.url);
    });
    wc.on('did-redirect-navigation', (details) => {
      if (details.isMainFrame) goingTo.set(wc, details.url);
    });
    wc.on('did-navigate', () => goingTo.delete(wc));
    wc.on('did-fail-load', (_e, _code, _why, _url, isMainFrame) => {
      if (isMainFrame) goingTo.delete(wc);
    });
  });
  // A no holds for the site until the person goes on to a page, by something
  // they press on this one or from Crumpet Browser's own screens. What a page
  // fetches by itself, or loading itself again, does not put the question
  // back: it would otherwise stay up for as long as the page liked.
  const turnedDown = new WeakMap<WebContents, string>();
  const signInRefused = (wc: WebContents): void => {
    if (core.pending?.what === 'login' && core.pending.from === wc) turnedDown.set(wc, core.pending.site);
    pressedAt.delete(wc);
  };
  core.eachPage((wc) =>
    wc.on('did-start-navigation', (details) => {
      // `initiator` is the page that started it, and is not there when the shell did.
      if (details.isMainFrame && !details.isSameDocument && (!details.initiator || pressedAt.has(wc)))
        turnedDown.delete(wc);
    }),
  );
  app.on('login', (event, wc, details, server, callback) => {
    if (server.isProxy || !canAsk(wc)) return;
    let at: URL;
    try {
      at = new URL(details.url);
      if (at.origin !== new URL(goingTo.get(wc) ?? wc.getURL()).origin) return;
    } catch {
      return;
    }
    if (turnedDown.get(wc) === at.host) return;
    // Something the page fetches meanwhile does not come over the menu; the page the person is going to does.
    const going = goingTo.get(wc);
    if (core.panel && (going === undefined || new URL(going).href.split('#')[0] !== at.href)) return;
    event.preventDefault();
    core.pending = {
      what: 'login',
      site: at.host,
      from: wc,
      secure: at.protocol === 'https:' || at.hostname === 'localhost' || at.hostname === '127.0.0.1',
      again: !details.firstAuthAttempt,
      answer: (login) => (login ? callback(login.user, login.password) : callback()),
    };
    core.panel = 'prompt';
    core.layout();
  });
  return { pressed, windowRefused, signInRefused };
}
