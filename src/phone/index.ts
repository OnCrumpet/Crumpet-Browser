// The page a phone shows to type on the TV (shared/phone.ts has the page
// itself and says how what is sent is sealed). This is its script, served
// by Crumpet Browser from this machine. It runs in the phone's own browser and has
// nothing to do with Crumpet Browser's own screens.
//
// The page follows the TV: it asks what is selected there, and shows a box, a
// sign-in or only the remote. What is typed here is never thrown away because
// the TV did not take it.
import {
  InTurn,
  newPhoneId,
  openPhoneAnswer,
  PHONE_TEXTS,
  sealPhoneMessage,
  type PhoneKey,
  type PhoneMessage,
  type PhoneView,
} from '../shared/phone';

const key = location.hash.slice(1);
const at = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const state = at('state');
const text = at<HTMLInputElement>('text');
const user = at<HTMLInputElement>('user');
const password = at<HTMLInputElement>('password');
const warn = at('warn');
const loginWarn = at('login-warn');
// A number that only goes up, across reloads too, and whose it is: another phone may be in use beside this one.
let n = Date.now() * 1000;
const phone = newPhoneId();
const turns = new InTurn();
/** How long the TV is given to answer. What waits behind a message that is never answered waits as long. */
const ANSWER_MS = 6000;
/** How often the TV is asked what is selected, while this page is in front. */
const LOOK_MS = 900;
/** How long a password may stay in a field that is not showing. */
const FORGET_MS = 60_000;

/** The words in the TV's language, in the order of PHONE_TEXTS. */
const words = JSON.parse(at('words').textContent ?? '[]') as string[];
const said = (words_: (typeof PHONE_TEXTS)[number]): string => words[PHONE_TEXTS.indexOf(words_)] ?? words_;

let sentUntil = 0;
/** Says how things stand. Written only when it changes, so that a screen reader is not told again and again. */
const say = (line: string, kind: '' | 'bad' = ''): void => {
  if (state.textContent !== line) state.textContent = line;
  state.className = kind;
};

/** What the TV last said is selected. */
let view: PhoneView = { kind: 'none' };

const sendNow = async (message: PhoneMessage): Promise<boolean> => {
  const mine = ++n;
  const sealed = sealPhoneMessage(key, mine, message, phone);
  if (!sealed) {
    say(said('This address has no key. Scan the code on the TV again.'), 'bad');
    return false;
  }
  const stop = new AbortController();
  const timer = window.setTimeout(() => stop.abort(), ANSWER_MS);
  try {
    const reply = await fetch('/send', {
      method: 'POST',
      body: sealed,
      headers: { 'content-type': 'text/plain' },
      cache: 'no-store',
      signal: stop.signal,
    });
    const answer = reply.ok ? openPhoneAnswer(key, await reply.text(), mine, phone) : null;
    if (answer) {
      if (Date.now() > sentUntil || state.className) say(said('Connected to the TV'));
      if (answer.view) show(answer.view);
      took = answer.ok;
      return true;
    }
    say(
      reply.status === 403
        ? said('The TV did not accept that. Scan the code on the TV again.')
        : said('The TV did not answer.'),
      'bad',
    );
  } catch {
    say(said('Cannot reach the TV. Is typing from a phone still on, and is this phone on the same network?'), 'bad');
  } finally {
    window.clearTimeout(timer);
  }
  return false;
};
/** Whether the TV did what the message just answered asked for. */
let took = false;
/** Sends one message after those before it. True when the TV got it and did it. */
const send = (message: PhoneMessage): Promise<boolean> => turns.run(() => sendNow(message)).then((ok) => ok && took);

const KINDS = { text: 'Text', user: 'Email or username', password: 'Password', code: 'Code' } as const;

const forget = (): void => {
  password.value = '';
  hidePassword();
};
/** Empties a field that has not been showing for a while. By the clock too: a phone stops a page's timers while it is away. */
const fading = (empty: () => void): { start: () => void; stop: () => void; check: () => void } => {
  let due = 0;
  let timer = 0;
  const check = (): void => {
    if (!due || Date.now() < due) return;
    due = 0;
    empty();
  };
  return {
    start: () => {
      due = Date.now() + FORGET_MS;
      window.clearTimeout(timer);
      timer = window.setTimeout(check, FORGET_MS);
    },
    stop: () => {
      due = 0;
      window.clearTimeout(timer);
    },
    check,
  };
};
// One for each place a password can be typed: that one shows says nothing of the other.
const loginFades = fading(() => {
  user.value = '';
  forget();
});
const textFades = fading(() => {
  if (view.kind !== 'password' && lostKind !== 'password') return;
  text.value = '';
  show(view);
});

function show(next: PhoneView): void {
  const before = view;
  view = next;
  const typing = next.kind !== 'none' && next.kind !== 'login';
  // A password typed for one field is never offered to another.
  if (lostKind === 'password' && (next.kind === 'login' || (typing && next.field !== lostField))) text.value = '';
  if (typing) lostField = next.field;
  if (next.kind === 'login' && (before.kind !== 'login' || before.place !== next.place)) {
    if (next.place !== loginAt) {
      user.value = '';
      forget();
    }
    loginAt = next.place;
    loginSite = next.site;
    loginWarn.hidden = true;
  }
  // At another site now: what was typed for the one before goes at once.
  if (typing && next.site !== loginSite) {
    user.value = '';
    forget();
  }
  if (next.kind === 'login') loginFades.stop();
  else if (before.kind === 'login') loginFades.start();
  if (next.kind === 'password') textFades.stop();
  else if (before.kind === 'password') textFades.start();

  // An empty box belongs to nothing any more: with nothing selected it is for searching.
  if (!text.value) lostKind = null;
  const waiting = next.kind === 'none' && lost();
  at('typing').hidden = next.kind === 'login';
  at('login').hidden = next.kind !== 'login';
  at('edit').hidden = !typing;
  at('send').hidden = next.kind === 'none' && (waiting || !text.value);
  document.querySelector('main')!.classList.toggle('alone', next.kind === 'none');

  at('where').hidden = false;
  at('what').textContent = said(
    next.kind === 'none'
      ? 'Nothing is selected on the TV'
      : next.kind === 'login' || next.kind === 'password'
        ? 'Signing in to'
        : 'You are typing into',
  );
  at('box').textContent = heading(next);
  if (next.kind === 'login') {
    at('user-row').hidden = !next.user;
    return;
  }
  const was = next.kind === 'none' ? (waiting ? lostKind : null) : next.kind;
  at('text-label').textContent = said(was ? KINDS[was] : 'Search or open a website');
  const type = was === 'password' ? 'password' : 'text';
  if (text.type !== type) text.type = type;
  text.inputMode = typing && next.digits ? 'numeric' : was === 'user' ? 'email' : 'text';
  text.autocomplete =
    was === 'user' ? 'username' : was === 'password' ? 'current-password' : was === 'code' ? 'one-time-code' : 'off';
  if (typing) lostKind = next.kind;
  if (waiting)
    complain(
      warn,
      said('The box on the TV is no longer selected. Your text is still here. Select the box again, then send.'),
    );
  else if (
    next.kind !== before.kind ||
    (typing && before.kind !== 'none' && 'field' in before && before.field !== next.field)
  )
    warn.hidden = true;
}
/** The site whose sign-in the two fields were last filled for. */
let loginAt = '';
let loginSite = '';
/** What kind of box the text here was typed for, while that box is not selected any more. */
let lostKind: 'text' | 'user' | 'password' | 'code' | null = null;
/** The number of that box. */
let lostField = 0;
/** True while there is text here for a box that is no longer selected. */
const lost = (): boolean => lostKind !== null && text.value !== '';

function heading(v: PhoneView): string {
  if (v.kind === 'none') return said('Use the remote');
  if (v.kind === 'login') return v.site;
  const label =
    v.label || said(v.kind === 'code' ? 'A one-time code' : v.kind === 'password' ? 'Password' : 'A text box');
  if (!v.site) return label;
  return v.kind === 'password'
    ? v.site
    : said('{label} on {site}').replace(/\{(label|site)\}/g, (_all, name: string) =>
        name === 'site' ? v.site : label,
      );
}

const complain = (where: HTMLElement, line: string): void => {
  if (where.textContent !== line) where.textContent = line;
  where.hidden = false;
};
const arrived = (): void => {
  sentUntil = Date.now() + 2500;
  say(`\u2713 ${said('Sent to the TV')}`);
};
const REFUSED =
  'The TV did not take it. Nothing was typed, and it is still here. Select the box on the TV again, then send.';

const NOT_OPENED = 'The TV did not open it. Close what is open on the TV, then send again.';

/** One sending at a time: a second press while the first is on its way would type it twice. */
let busy = false;
const once = (job: () => Promise<void>): void => {
  if (busy) return;
  busy = true;
  void job().finally(() => (busy = false));
};

at('typing').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = text.value.slice(0, 2000);
  const to = view;
  if (!v || to.kind === 'login' || (to.kind === 'none' && lost())) return;
  once(async () => {
    const ok = await send(to.kind === 'none' ? { t: 'open', v } : { t: 'text', v, field: to.field });
    if (!ok) {
      // Without an answer the line at the top says why.
      if (!state.className) complain(warn, said(to.kind === 'none' ? NOT_OPENED : REFUSED));
      return;
    }
    // Only what was sent goes: more may have been typed since.
    if (text.value.startsWith(v)) text.value = text.value.slice(v.length);
    warn.hidden = true;
    arrived();
    show(view);
  });
});
text.addEventListener('input', () => {
  // Emptied, or typed with nothing selected: it is for searching now.
  if (view.kind === 'none' && !text.value) lostKind = null;
  if (view.kind === 'none') show(view);
});

at('login').addEventListener('submit', (e) => {
  e.preventDefault();
  const to = view;
  if (to.kind !== 'login') return;
  // The name may go alone: some sites send a link to it instead.
  if (!password.value && !(to.user && user.value.trim())) {
    password.focus();
    return;
  }
  once(async () => {
    const ok = await send({
      t: 'login',
      user: to.user ? user.value.trim() : '',
      password: password.value,
      field: to.field,
      place: to.place,
    });
    if (!ok) {
      if (!state.className) {
        complain(loginWarn, said(REFUSED));
        // On a small phone the line pushes the button under the remote.
        at('login-send').scrollIntoView({ block: 'end' });
      }
      return;
    }
    user.value = '';
    forget();
    loginWarn.hidden = true;
    arrived();
  });
});
function hidePassword(): void {
  password.type = 'password';
  at('show').textContent = said('Show');
}
at('show').addEventListener('click', () => {
  if (password.type === 'text') return hidePassword();
  password.type = 'text';
  at('show').textContent = said('Hide');
});

let lookTimer = 0;
const lookIn = (ms: number): void => {
  window.clearTimeout(lookTimer);
  lookTimer = window.setTimeout(() => {
    // Not while this page is behind another: the phone's own clock slows it there anyway.
    if (document.hidden) return;
    void send({ t: 'look' }).finally(() => lookIn(LOOK_MS));
  }, ms);
};
for (const button of document.querySelectorAll<HTMLElement>('[data-key]')) {
  button.addEventListener('click', () => {
    void send({ t: 'key', v: button.dataset['key'] as PhoneKey });
    lookIn(250);
  });
}
document.addEventListener('visibilitychange', () => {
  // Put away with a password in it, the page lets go of that as well.
  if (document.hidden) {
    if (view.kind === 'login') loginFades.start();
    if (view.kind === 'password') textFades.start();
    return;
  }
  loginFades.check();
  textFades.check();
  // Still selected: the next look at the TV stops them.
  lookIn(0);
});
// Left, the page may be kept whole by the phone for going back to it: not with a password in it.
window.addEventListener('pagehide', () => {
  forget();
  user.value = '';
  if (view.kind === 'password' || lostKind === 'password') text.value = '';
});
void send({ t: 'hello' }).finally(() => lookIn(500));
