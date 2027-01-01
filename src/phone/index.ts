// The page a phone shows to type on the TV (shared/phone.ts has the page
// itself and says how what is sent is sealed). This is its script, served
// by Crumpet Browser from this machine. It runs in the phone's own browser and has
// nothing to do with Crumpet Browser's own screens.
import { InTurn, newPhoneId, PHONE_TEXTS, sealPhoneMessage, type PhoneKey, type PhoneMessage } from '../shared/phone';

const key = location.hash.slice(1);
const state = document.getElementById('state') as HTMLElement;
const field = document.getElementById('text') as HTMLTextAreaElement;
// A number that only goes up, across reloads too, and whose it is: another phone may be in use beside this one.
let n = Date.now() * 1000;
const phone = newPhoneId();
const turns = new InTurn();
/** How long the TV is given to answer. What waits behind a message that is never answered waits as long. */
const ANSWER_MS = 6000;

/** The words in the TV's language, in the order of PHONE_TEXTS. */
const words = JSON.parse(document.getElementById('words')?.textContent ?? '[]') as string[];
const said = (text: (typeof PHONE_TEXTS)[number]): string => words[PHONE_TEXTS.indexOf(text)] ?? text;

const say = (text: string, bad = false): void => {
  state.textContent = text;
  state.className = bad ? 'bad' : '';
};

const send = (message: PhoneMessage): Promise<boolean> => turns.run(() => sendNow(message));

async function sendNow(message: PhoneMessage): Promise<boolean> {
  const sealed = sealPhoneMessage(key, ++n, message, phone);
  if (!sealed) {
    say(said('This address has no key. Scan the code on the TV again.'), true);
    return false;
  }
  const stop = new AbortController();
  const timer = window.setTimeout(() => stop.abort(), ANSWER_MS);
  try {
    const answer = await fetch('/send', {
      method: 'POST',
      body: sealed,
      headers: { 'content-type': 'text/plain' },
      cache: 'no-store',
      signal: stop.signal,
    });
    if (answer.status === 204) {
      say(said('Connected to the TV'));
      return true;
    }
    say(
      answer.status === 403
        ? said('The TV did not accept that. Scan the code on the TV again.')
        : said('The TV did not answer.'),
      true,
    );
  } catch {
    say(said('Cannot reach the TV. Is typing from a phone still on, and is this phone on the same network?'), true);
  } finally {
    window.clearTimeout(timer);
  }
  return false;
}

document.getElementById('send')?.addEventListener('click', () => {
  const text = field.value;
  if (!text) return;
  void send({ t: 'text', v: text.slice(0, 2000) }).then((ok) => {
    if (ok) field.value = '';
  });
});
for (const button of document.querySelectorAll<HTMLElement>('[data-key]')) {
  button.addEventListener('click', () => void send({ t: 'key', v: button.dataset['key'] as PhoneKey }));
}
void send({ t: 'hello' });
