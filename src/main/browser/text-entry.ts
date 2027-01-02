// Ways text gets into a page other than the on-screen keyboard: saved
// sign-ins, typing from a phone, speech. A password is kept only when the
// person asks, encrypted by the system's keyring, and never in a scripted
// run (Hard rule 10).
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { ipcMain, net, safeStorage, type WebContents } from 'electron';
import qrcode from 'qrcode-generator';
import { Passwords } from '../passwords';
import { PhoneTyping } from '../phone';
import {
  onHomeNetwork,
  phoneMayOpen,
  phoneView,
  readPhoneField,
  siteName,
  type PhoneAnswer,
  type PhoneMessage,
  type PhoneView,
} from '../../shared/phone';
import { loginPlace } from '../../shared/passwords';
import { Voice } from '../voice';
import { resolveAddress } from '../../shared/address';
import { cdpKey, playerKeyInfo } from '../../shared/player-keys';
import type { Core } from './core';
import { l } from '../../shared/i18n';

/** What this part adds to the browser for the other parts to use. */
export interface TextEntryPart {
  passwords: Passwords;
  /** True when saved sign-ins are offered: the setting is on, a keyring is there, and this is not a scripted run. */
  loginsOn: () => boolean;
  /** The place (shared/passwords.ts) of the page whose sign-in form was seen, for each view with such a page. */
  loginForms: WeakMap<Electron.WebContents, string>;
  /** A sign-in just typed that the person may ask to keep; held in memory for a few minutes and then dropped. */
  typed: WeakMap<Electron.WebContents, { place: string; user: string; password: string; at: number }>;
  /** The sign-in just typed in a view, or null when there is none or it has been held too long. */
  typedNow: (wc: WebContents) => { place: string; user: string; password: string } | null;
  /** Text from a phone or from speech, held until the layer in front says whether a text field has the cursor. */
  phoneHeld: {
    id: number;
    text: string;
    to: WebContents;
    /** The frame that was asked: the one with the cursor, which may be inside the page. */
    frame: Electron.WebFrameMain;
    at: number;
    from: 'phone' | 'voice';
    /** Told once whether it was typed. */
    done: (typed: boolean) => void;
  } | null;
  /** A layer says whether a text field there has the cursor for the text held: it is typed, or the person is told. */
  heldAnswer: (wc: WebContents, frame: Electron.WebFrameMain, id: number, takes: boolean) => void;
  /** Turns typing from a phone on and shows the code to scan. `from`: the view whose on-screen keyboard asked, or null for the menu. `again`: bring that keyboard up again afterwards, for a field in a frame that a click went to. */
  showPhone: (from: WebContents | null, again?: boolean) => void;
  /**
   * The same by itself, for a sign-in that another program asked for: a password is easier
   * typed on a phone. Only while `wanted` still says so once it is ready, and nothing is
   * said where there is no home network.
   */
  offerPhone: (wanted: () => boolean) => void;
  /** That sign-in is over: a phone is listened for no more, unless the person asked for it themselves. */
  endPhoneOffer: () => void;
  /** The code is off the screen, by whichever way: one that came by itself and no phone used is listened for no more. */
  phoneCodeGone: () => void;
  /** The code came up by itself, for a sign-in that is not over yet. */
  phoneOffered: () => boolean;
  /** Hears what a frame answers about its field, for the phone. */
  onPhone: (event: Electron.IpcMainEvent, said: Record<string, unknown> | null) => void;
  /** Puts that panel away, and goes back to the field when the keyboard asked for it. */
  closePhone: () => void;
  /** Typing from a phone (main/phone.ts): off until the person turns it on, or a sign-in asked for by another program offers it (offerPhone). */
  phone: PhoneTyping;
  /** Speech, recognised on this machine (main/voice.ts). */
  voice: Voice;
  /** Opens what was typed or said: an address, or words to search for. */
  openTyped: (input: string) => void;
  /** Starts listening, or stops when already listening. Asks first when the speech model has not been fetched. */
  speak: () => void;
  /** An address as a square code for a phone's camera: rows of 0 and 1. */
  codeFor: (text: string) => string[];
}

export function createTextEntry(core: Core): Omit<TextEntryPart, 'phoneHeld'> {
  // Kept only when the person says so, encrypted by the system's keyring;
  // without a keyring nothing is kept. Never in a scripted run.
  const passwords = new Passwords(
    join(core.dataDir, 'passwords.json'),
    {
      // "basic_text" is Chromium's fallback when the system has no keyring: a fixed key, which keeps nothing safe.
      available: async () =>
        (process.platform !== 'linux' ||
          !['basic_text', 'unknown'].includes(safeStorage.getSelectedStorageBackend())) &&
        (await safeStorage.isAsyncEncryptionAvailable()),
      encrypt: async (text) => {
        const secret = await safeStorage.encryptStringAsync(text);
        // On Linux what the keyring protected starts "v11"; "v10" is the fixed key again, used when the keyring could not be reached after all.
        if (process.platform === 'linux' && secret.subarray(0, 3).toString('latin1') === 'v10')
          throw new Error('the keyring did not protect it');
        return secret;
      },
      decrypt: async (secret) => (await safeStorage.decryptStringAsync(secret)).result,
    },
    (why) => {
      core.complain('passwords.json')(why);
      core.unreadable.push('passwords.json');
    },
  );
  // The screens are drawn again once the keyring has answered.
  void passwords.ready.then(() => setImmediate(() => !core.win.isDestroyed() && core.refreshChrome()));
  const loginsOn = (): boolean => core.config.passwords !== false && !core.options.automation && passwords.available();
  const loginForms = new WeakMap<WebContents, string>();
  // A form belongs to its page: another page, at the same site too, has to show one of its own.
  core.eachPage((wc) => wc.on('did-navigate', () => loginForms.delete(wc)));
  const typed = new WeakMap<WebContents, { place: string; user: string; password: string; at: number }>();
  const TYPED_KEPT_MS = 5 * 60_000;
  const typedNow = (wc: WebContents): { place: string; user: string; password: string } | null => {
    const held = typed.get(wc);
    if (held && Date.now() - held.at > TYPED_KEPT_MS) typed.delete(wc);
    return typed.get(wc) ?? null;
  };

  // Typing from a phone: off until the person turns it on, and off
  // again when Crumpet Browser closes; offered by itself for a sign-in (offerPhone). What a phone sends is typed where the
  // cursor is, or pressed as a button of the remote would be.
  let phoneCount = 0;
  core.phoneHeld = null;
  /** The frame inside the page that has the cursor, when one has: a sign-in form is often a frame. Null for the page itself. */
  const innerFrame = (wc: WebContents): Electron.WebFrameMain | null => {
    const frame = wc === core.page ? wc.focusedFrame : null;
    return frame && !frame.isDestroyed() && frame.parent ? frame : null;
  };
  // Neither insertText nor Electron's key events reach a frame from another
  // site; the DevTools input channel does (layer-messages.ts, typeText). One
  // thing at a time: the channel is let go after each.
  let sending: Promise<unknown> = Promise.resolve();
  /** True when the channel took it. */
  const throughChannel = (send: (command: Electron.Debugger['sendCommand']) => Promise<unknown>): Promise<boolean> => {
    const mine = sending.then(async () => {
      if (core.page.isDestroyed()) return false;
      core.attach();
      if (!core.attached) return false;
      const { debugger: channel } = core.page;
      const sent = await send(channel.sendCommand.bind(channel)).then(
        () => true,
        () => false,
      );
      if (!core.pointerOn) core.detach();
      return sent;
    });
    sending = mine;
    return mine;
  };
  const heldAnswer = (wc: WebContents, frame: Electron.WebFrameMain, id: number, takes: boolean): void => {
    const held = core.phoneHeld;
    if (!held || held.id !== id || held.to !== wc) return;
    // By its numbers: the engine may hand out another object for the same frame.
    if (held.frame.processId !== frame.processId || held.frame.routingId !== frame.routingId) return;
    core.phoneHeld = null;
    if (!takes) {
      held.done(false);
      // Said with no text field selected: it is where to go, or what to search for.
      if (held.from === 'voice') openTyped(held.text);
      else core.notify(l('Choose a text field on the TV first, then send again'));
      return;
    }
    if (Date.now() - held.at > 3000) return held.done(false);
    // Said to be typed only once it is: the phone empties its box then.
    if (!frame.parent) {
      void wc.insertText(held.text).then(
        () => held.done(true),
        () => held.done(false),
      );
      return;
    }
    void throughChannel((command) => command('Input.insertText', { text: held.text })).then((typed) => {
      held.done(typed);
      // The phone is the keyboard now, so the on-screen one goes away, as it does for a field of the page's own.
      if (core.frameField && !core.page.isDestroyed()) core.page.send('longboard:frame-field', null);
    });
  };
  /** The view whose on-screen keyboard opened the panel with the code, the panel it was over, and the frame whose field is to have the keyboard again. */
  let phoneFor: {
    wc: WebContents;
    panel: Core['panel'];
    field: { frame: Electron.WebFrameMain; pointer: boolean } | null;
  } | null = null;
  /** Listening for a phone was begun for a sign-in and not asked for by the person: it ends with that. */
  let listensForSignIn = false;
  /** How often the person asked for it themselves, and whether that is still starting. */
  let asked = 0;
  let askedStarting = false;
  const offerPhone = (wanted: () => boolean): void => {
    if (core.config.phoneAtSignIn === false || phone.on || askedStarting) return;
    // By itself on a home network only. In a scripted run only where it is told to listen.
    if (!core.deps.phoneAt && (core.options.automation || !onHomeNetwork(networkInterfaces()))) return;
    const before = asked;
    void phone.start(core.deps.phoneAt, core.deps.phoneKey).then((ok) => {
      // (The person asked for it while it started: it is theirs.)
      if (!ok || core.win.isDestroyed() || asked !== before) return;
      // Something else has come up meanwhile, or the person has gone elsewhere.
      if (!wanted() || core.panel) {
        phone.stop();
        return;
      }
      listensForSignIn = true;
      phoneFor = { wc: core.page, panel: null, field: null };
      core.panel = 'phone';
      core.layout();
    });
  };
  const endPhoneOffer = (): void => {
    if (!listensForSignIn || core.win.isDestroyed()) return;
    listensForSignIn = false;
    if (core.panel === 'phone') closePhone();
    phone.stop();
    core.refreshChrome();
  };
  const showPhone = (from: WebContents | null, again = false): void => {
    // Asked for by the person now: it goes on until they stop it.
    listensForSignIn = false;
    asked += 1;
    askedStarting = true;
    const over = core.panel;
    // Looked at now: once the panel is in front the page's frames no longer have the cursor.
    const frame = from && again ? innerFrame(from) : null;
    const field = frame ? { frame, pointer: core.frameField?.pointer === true } : null;
    // `--phone-at=` is for a scripted run on a machine with no network: this machine's own address.
    void phone.start(core.deps.phoneAt, core.deps.phoneKey).then((ok) => {
      askedStarting = false;
      if (core.win.isDestroyed()) return;
      if (!ok) {
        core.notify(l('Typing from a phone needs this machine to be on your home network'));
        return;
      }
      phoneFor = from ? { wc: from, panel: over, field } : null;
      core.panel = 'phone';
      core.layout();
    });
  };
  const phoneCodeGone = (): void => {
    if (!listensForSignIn || phone.connected) return;
    listensForSignIn = false;
    phone.stop();
  };
  const closePhone = (): void => {
    const back = phoneFor;
    phoneFor = null;
    core.panel = back?.panel ?? null;
    core.layout();
    // A website's field still has the cursor. Crumpet Browser's own address field was drawn over, and is opened again.
    if (back && back.wc === core.chrome && !core.chrome.isDestroyed()) core.chrome.send('longboard:type-address');
    if (back?.field && !back.field.frame.isDestroyed()) {
      core.pointerAfter = back.field.pointer;
      back.field.frame.send('longboard:field-again');
    }
  };
  /** Holds text from a phone or from speech, and asks the layer in front whether a text field has the cursor for it. */
  const typeHeld = (text: string, from: 'phone' | 'voice', done: (typed: boolean) => void = () => undefined): void => {
    const front = core.active();
    if (front.isDestroyed()) return done(false);
    core.phoneHeld?.done(false);
    const id = ++phoneCount;
    const frame = innerFrame(front) ?? front.mainFrame;
    core.phoneHeld = {
      id,
      text: text.replace(/[\u0000-\u001f\u007f]+/g, ' '),
      to: front,
      frame,
      at: Date.now(),
      from,
      done,
    };
    frame.send('longboard:phone-text', id);
  };
  const PHONE_BUTTONS = {
    up: 'Up',
    down: 'Down',
    left: 'Left',
    right: 'Right',
    ok: 'Return',
    enter: 'Return',
    back: 'Escape',
    delete: 'Backspace',
    playPause: 'MediaPlayPause',
  } as const;
  /** A phone's button while a frame inside the page has the cursor. */
  const pressInFrame = (button: keyof typeof PHONE_BUTTONS): void => {
    const name = button === 'ok' ? 'enter' : button === 'delete' ? 'backspace' : button === 'back' ? 'close' : button;
    const key = cdpKey(playerKeyInfo(name));
    if (!key) return;
    // Enter and Delete are for the field, whatever the keyboard or the pointer would do with such a key.
    if (button === 'enter' || button === 'delete') {
      if (core.pointerOn) core.ownKeys.push({ to: core.page, key: key.key, until: Date.now() + 1000 });
      else if (core.frameField) core.sentKeys.push({ key: key.key, until: Date.now() + 1000 });
    }
    void throughChannel(async (command) => {
      await command('Input.dispatchKeyEvent', { type: key.text ? 'keyDown' : 'rawKeyDown', ...key });
      await command('Input.dispatchKeyEvent', { type: 'keyUp', ...key, text: undefined });
    });
  };
  // What is selected, for the phone's page. The one frame with the cursor is
  // asked and answers by number; the site's name and where a sign-in may go
  // are the shell's own knowledge of that frame, never the page's word.
  let askCount = 0;
  const asks = new Map<
    number,
    { frame: Electron.WebFrameMain; answer: (said: Record<string, unknown> | null) => void }
  >();
  const askFrame = (
    frame: Electron.WebFrameMain,
    channel: 'longboard:phone-look' | 'longboard:phone-fill',
    wait: number,
    ...what: unknown[]
  ): Promise<Record<string, unknown> | null> =>
    new Promise((resolve) => {
      const id = ++askCount;
      const answer = (said: Record<string, unknown> | null): void => {
        if (!asks.delete(id)) return;
        clearTimeout(timer);
        resolve(said);
      };
      // A page that is busy or stuck is not one with nothing selected: the phone is told that it is not known.
      const timer = setTimeout(() => answer(null), wait);
      asks.set(id, { frame, answer });
      frame.send(channel, id, ...what);
    });
  const onPhone = (event: Electron.IpcMainEvent, said: Record<string, unknown> | null): void => {
    const ask = said && typeof said === 'object' && typeof said['id'] === 'number' ? asks.get(said['id']) : undefined;
    const from = event.senderFrame;
    // By its numbers, as above.
    if (ask && from && ask.frame.processId === from.processId && ask.frame.routingId === from.routingId)
      ask.answer(said);
  };
  ipcMain.on('longboard:phone', onPhone);
  /** `wait`: how long the page has to answer. Short where the phone's next press waits behind it. */
  const look = async (wait = 1000): Promise<{ frame: Electron.WebFrameMain; view: PhoneView } | null> => {
    const front = core.active();
    if (front.isDestroyed()) return null;
    const frame = innerFrame(front) ?? front.mainFrame;
    const url = frame.url;
    const said = await askFrame(frame, 'longboard:phone-look', wait);
    if (!said || frame.isDestroyed() || frame.url !== url) return null;
    const own = front === core.chrome;
    const view = phoneView(
      readPhoneField(said['field']),
      own ? '' : siteOf(frame) || l('Unknown site'),
      own ? null : loginPlace(url),
    );
    return { frame, view };
  };
  const siteOf = (frame: Electron.WebFrameMain): string => {
    const addresses: string[] = [];
    for (let f: Electron.WebFrameMain | null = frame; f; f = f.parent) addresses.push(f.url);
    return siteName(frame.origin, addresses);
  };
  const textFromPhone = async (text: string, field: number | undefined): Promise<boolean> => {
    // Only into the field the phone showed: another may have been selected since.
    if (field !== undefined) {
      const now = (await look())?.view;
      if (!now || now.kind === 'none' || now.kind === 'login' || now.field !== field) return false;
    }
    return new Promise((resolve) => {
      // A page that never answers, and a scripted run at a password, which says nothing.
      // What was told to have failed must not be typed after all: the person sends it again.
      typeHeld(text, 'phone', resolve);
      const mine = core.phoneHeld;
      setTimeout(() => {
        // Already on its way into the field: the answer comes when it is there.
        if (!mine || core.phoneHeld !== mine) return;
        core.phoneHeld = null;
        resolve(false);
      }, 1500);
    });
  };
  const loginFromPhone = async (login: Extract<PhoneMessage, { t: 'login' }>): Promise<boolean> => {
    const now = await look();
    if (now?.view.kind !== 'login' || now.view.field !== login.field || now.view.place !== login.place) return false;
    // The page asks itself the same once more: it may be on its way to another.
    const said = await askFrame(now.frame, 'longboard:phone-fill', 1000, {
      place: login.place,
      id: login.field,
      user: login.user,
      password: login.password,
      // A busy page reads this later: not after the phone has been told that nothing was filled in.
      until: Date.now() + 700,
    });
    if (said?.['done'] !== true) return false;
    // The phone was the keyboard: the on-screen one goes, off the site's own button.
    if (!now.frame.isDestroyed() && !now.frame.parent) now.frame.send('longboard:phone-filled');
    else if (core.frameField && !core.page.isDestroyed()) core.page.send('longboard:frame-field', null);
    core.notify(l("Filled in. Press the site's own button to sign in"));
    return true;
  };
  const pressFromPhone = (button: string): void => {
    const front = core.active();
    if (front.isDestroyed()) return;
    if (button === 'menu') return core.toggleMenu();
    // The name came over the network: one that is not on the list is no key at all.
    if (!Object.hasOwn(PHONE_BUTTONS, button)) return;
    const name = button as keyof typeof PHONE_BUTTONS;
    if (innerFrame(front)) return pressInFrame(name);
    const keyCode = PHONE_BUTTONS[name];
    front.sendInputEvent({ type: 'keyDown', keyCode });
    if (keyCode === 'Return') front.sendInputEvent({ type: 'char', keyCode: '\r' });
    front.sendInputEvent({ type: 'keyUp', keyCode });
  };
  const fromPhone = async (message: PhoneMessage): Promise<PhoneAnswer> => {
    if (core.win.isDestroyed()) return { ok: false, view: null };
    // A button is answered at once, so that quick presses are not held up by a slow page.
    if (message.t === 'key') {
      pressFromPhone(message.v);
      return { ok: true, view: null };
    }
    // Sent with the code still showing: the panel goes, and the rest follows once the field has the keys again.
    if (core.panel === 'phone' && message.t !== 'hello' && message.t !== 'look') {
      closePhone();
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
    let ok = true;
    if (message.t === 'text') ok = await textFromPhone(message.v, message.field);
    else if (message.t === 'login') ok = await loginFromPhone(message);
    else if (message.t === 'open') {
      ok = phoneMayOpen(core.panel, !!core.edit);
      // A page that does not answer is no reason to stay on it.
      const view = ok ? (await look())?.view : null;
      ok &&= !view || view.kind === 'none';
      if (ok) {
        if (core.panel) {
          core.panel = null;
          core.layout();
        }
        openTyped(message.v);
      }
    }
    if (core.win.isDestroyed()) return { ok, view: null };
    return { ok, view: (await look(120))?.view ?? null };
  };
  const phone = new PhoneTyping(join(__dirname, 'phone.js'), fromPhone, (first) => {
    if (core.win.isDestroyed()) return;
    // The code has done its work, wherever it was opened from: back to what was there, with nothing to press on the TV.
    if (core.panel === 'phone') closePhone();
    else if (first) core.refreshChrome();
    else return;
    core.notify(l('A phone is connected'));
  });
  // Recognised on this machine. The model is fetched once, when the person
  // agrees. What is heard is typed where the cursor is; with no text field
  // selected it is opened as an address or searched for.
  const voice = new Voice({
    modelDir: core.deps.voiceModel ?? join(core.dataDir, 'voice-model'),
    distDir: __dirname,
    engineDir: join(__dirname, '..', 'node_modules', '@moonshine-ai', 'moonshine-wasm', 'dist'),
    fetch: (url) => net.fetch(url, { credentials: 'omit', cache: 'no-store' }),
    event: (e) => {
      if (core.win.isDestroyed()) return;
      if (e.kind === 'listening') core.notify(l('Listening. Speak now'));
      else if (e.kind === 'working') core.notify(l('Working out what you said'));
      else if (e.kind === 'stopped') core.notify(l('Stopped listening'));
      else if (e.kind === 'heard') {
        if (e.text) typeHeld(e.text, 'voice');
        else core.notify(l('Nothing could be made out'));
      } else
        core.notify(
          e.why === 'microphone'
            ? l('No microphone could be used on this machine')
            : e.why === 'nothing'
              ? l('Nothing was heard')
              : l('The speech engine could not start'),
        );
    },
  });
  const openTyped = (input: string): void => {
    const url = resolveAddress(input, core.config.search);
    // A search is not a site the person asked for by name; it is not put on Home.
    if (url) core.open(url, resolveAddress(input, 'https://search.invalid/?q=%s') === url);
  };
  const speak = (): void => {
    if (core.panel === 'prompt' || core.panel === 'pin') return;
    if (voice.busy) {
      voice.stop();
      return;
    }
    if (!voice.modelReady()) {
      core.pending = { what: 'voiceModel' };
      core.panel = 'prompt';
      core.layout();
      return;
    }
    if (core.panel === 'menu') {
      core.panel = null;
      core.layout();
    }
    voice.listen();
  };

  const codeFor = (text: string): string[] => {
    const code = qrcode(0, 'M');
    code.addData(text);
    code.make();
    const size = code.getModuleCount();
    return Array.from({ length: size }, (_r, row) =>
      Array.from({ length: size }, (_c, col) => (code.isDark(row, col) ? '1' : '0')).join(''),
    );
  };
  return {
    passwords,
    loginsOn,
    loginForms,
    typed,
    typedNow,
    phone,
    heldAnswer,
    onPhone,
    showPhone,
    offerPhone,
    endPhoneOffer,
    phoneCodeGone,
    phoneOffered: () => listensForSignIn,
    closePhone,
    voice,
    openTyped,
    speak,
    codeFor,
  };
}
