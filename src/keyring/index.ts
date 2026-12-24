// The screen that asks for the desktop keyring's password, before Crumpet Browser's
// main window exists (main/keyring-ask.ts). It is the preload of a view that
// only ever shows chrome.html, drawn from the isolated world like Crumpet Browser's
// other screens and moved through by the same layer: a remote's arrows, a
// controller, the on-screen keyboard. The page itself has no script and no
// API (Hard rule 13).
//
// What is typed here goes to the shell in one message and is not kept: the
// field is emptied as it is sent.
import { ipcRenderer } from 'electron';

import { button, el, heading, note } from '../chrome/parts';
import { startLayer, type Layer } from '../layer/index';
import { genericRules } from '../layer/profile/rules';
import { type BootData, type BridgeMessage } from '../shared/actions';
import { KEYRING_PASSWORD_MAX, keyringName, type KeyringAnswer, type KeyringAsk } from '../shared/keyrings';
import { PRODUCT } from '../shared/product';
import { direction, l, uiLanguage, useWords } from '../shared/i18n';

const boot = ipcRenderer.sendSync('longboard:boot') as (BootData & { ask?: KeyringAsk }) | null;
const send = (msg: BridgeMessage): void => ipcRenderer.send('longboard:msg', msg);
const tell = (msg: KeyringAnswer): void => ipcRenderer.send('longboard:keyring', msg);

useWords(boot?.options.words);
/** Shown on the button, and said, while the keyring is asked. */
const BUSY = l('One moment');

let ask: KeyringAsk | undefined = boot?.ask;
let layer: Layer | undefined;
/** Whether the letters are shown as they are typed. Typing blind with a remote is hard; the person chooses. */
let shown = false;
/** What is in the field, kept across a redraw and no longer. */
let typed = '';

/** What went wrong the last time, said by a screen reader as it comes up. */
function problem(text: string): HTMLElement {
  const said = note(text, 'warn');
  said.setAttribute('role', 'alert');
  return said;
}

function draw(): void {
  if (!ask) return;
  const name = keyringName(ask.kind);
  const had = document.activeElement?.id;
  const field = el('input', { id: 'keyring-password' });
  field.type = shown ? 'text' : 'password';
  field.autocomplete = 'off';
  field.spellcheck = false;
  field.maxLength = KEYRING_PASSWORD_MAX;
  field.placeholder = ask.making ? l('A password for it, or nothing') : l("{name}'s password", { name });
  field.setAttribute('aria-label', field.placeholder);
  field.value = typed;
  field.disabled = ask.busy;
  field.addEventListener('input', () => (typed = field.value));
  const go = (): void => {
    if (!ask || ask.busy) return;
    const password = typed;
    typed = '';
    field.value = '';
    tell({ kind: 'password', password });
  };
  field.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    field.blur();
    go();
  });
  const panel = ask.waiting
    ? el('div', { id: 'panel', cls: 'still' }, [
        heading(l('Waiting for {name}', { name }), 'lock'),
        el('p', {
          cls: 'lead',
          text: l(
            '{name} has not answered, and {app} cannot answer for it from here. It may be asking in a window of its own, for its password or to make a new keyring, and that window needs a keyboard. Websites cannot open until it has an answer; this screen goes by itself when it does.',
            { name: name === l("the desktop's keyring") ? l('It') : name },
          ),
        }),
        button(
          'keyring-without',
          l('Close, and start without the keyring next time'),
          () => tell({ kind: 'without' }),
          false,
          'unlock',
        ),
        button('keyring-quit', l('Close {app}'), () => tell({ kind: 'quit' })),
        note(
          l(
            "Open {app} again after that and it starts without the keyring, that once. Started so, it cannot read the sign-ins and kept passwords that were locked with the keyring: sites may ask you to sign in again. With a keyboard, the keyring's own window is behind this one (Alt+Tab). To not see this again, have the desktop unlock its keyring when you sign in to it, or turn the keyring off in {app}'s Settings, under Privacy and site data.",
          ),
        ),
      ])
    : el('div', { id: 'panel', cls: 'still' }, [
        heading(ask.making ? l('This desktop has no keyring yet') : l('{name} is locked', { name }), 'lock'),
        el('p', {
          cls: 'lead',
          text: ask.making
            ? l(
                "{app} locks your sign-ins and kept passwords with the desktop's keyring. There is none yet, so one is made now. Choose a password for it, or leave the field empty for a keyring that never asks.",
              )
            : l('{app} locks your sign-ins and kept passwords with it. Enter its password to carry on.'),
        }),
        field,
        ...(ask.problem ? [problem(ask.problem)] : []),
        button(
          'keyring-open',
          ask.busy ? BUSY : ask.making ? l('Make the keyring') : l('Unlock'),
          go,
          ask.busy,
          ask.making ? 'plus' : 'unlock',
        ),
        button(
          'keyring-show',
          shown ? l('Hide what is typed') : l('Show what is typed'),
          () => {
            shown = !shown;
            draw();
          },
          ask.busy,
        ),
        button('keyring-quit', l('Close {app}'), () => tell({ kind: 'quit' }), ask.busy),
        note(
          [
            l('The password goes to {name} on this machine and nowhere else. {app} does not keep it.', { name }),
            ...(ask.making
              ? []
              : [
                  l(
                    "To not be asked each time, have the desktop unlock its keyring when you sign in to it, or turn the keyring off in {app}'s Settings, under Privacy and site data.",
                  ),
                ]),
          ].join(' '),
        ),
      ]);
  // The panel is the whole screen here: in the middle, not down one side.
  panel.style.cssText = 'left: 0; right: 0; width: 56vw; margin: 0 auto; box-shadow: none; justify-content: center;';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  // Named by its heading and described by what it asks for, as the browser's own panels are.
  for (const [what, id, part] of [
    ['aria-labelledby', 'keyring-title', panel.querySelector('h1')],
    ['aria-describedby', 'keyring-why', panel.querySelector('.lead')],
  ] as const) {
    if (!part) continue;
    part.id = id;
    panel.setAttribute(what, id);
  }
  document.body.replaceChildren(panel);
  // While the keyring is asked nothing here can have the highlight, so nothing would be read out.
  layer?.say(ask.busy ? BUSY : '');
  if (ask.waiting) {
    const to = document.getElementById(had ?? '') ?? document.getElementById('keyring-without');
    if (to) layer?.focus(to);
    return;
  }
  const to = document.getElementById(had && had !== 'keyring-password' ? had : 'keyring-open');
  if (ask.busy) return;
  // The first time, the highlight is on the field: OK there brings the keyboard up.
  layer?.focus((had ? to : null) ?? field);
}

ipcRenderer.on('longboard:keyring-ask', (_event, next: KeyringAsk) => {
  ask = next;
  draw();
});
ipcRenderer.on('longboard:front', (_event, on: unknown) => layer?.front(on === null ? null : on === true));

const start = (): void => {
  if (!boot) return;
  document.title = PRODUCT.name;
  document.documentElement.lang = uiLanguage();
  document.documentElement.dir = direction(uiLanguage());
  layer = startLayer({
    doc: document,
    // The on-screen keyboard stays out of password fields in a scripted run
    // (Hard rule 10). Not on this screen: it is Crumpet Browser's own, never a
    // website's sign-in, and it has nothing on it that spends money (Andrew,
    // 2026-12-04, rule 10's last sentence on the keyring).
    options: { ...boot.options, automation: false },
    rules: { ...genericRules(), generic: false },
    send,
    hooks: {
      edge: (dir) => {
        const all = [
          ...document.querySelectorAll<HTMLElement>('#panel button:not(:disabled), #panel input:not(:disabled)'),
        ];
        if ((dir !== 'up' && dir !== 'down') || all.length < 2) return false;
        const to = dir === 'up' ? all[all.length - 1] : all[0];
        if (to) layer?.focus(to);
        return true;
      },
      // There is nowhere to go back to: the way out is the button that says so.
      back: () => true,
    },
  });
  draw();
};

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
else start();
