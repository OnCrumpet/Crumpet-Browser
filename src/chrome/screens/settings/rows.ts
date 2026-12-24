// What the pages of Settings are built from: rows that change a setting, lead
// to another page, or ask twice before clearing something. Every change is
// sent to the shell; nothing is decided here.
import { type ChromeState, type SettingsAction } from '../../../shared/chrome';
import { row, type IconName } from '../../parts';
import { render } from '../render';
import { settingsParent, tell, ui, type SettingsPage } from '../ui';
import { l } from '../../../shared/i18n';

/** What the shell says about the settings, once it has sent them. */
export type Settings = NonNullable<ChromeState['settings']>;

/** A press that asks the shell to change one setting. Null puts it back to the usual. */
export const set = (name: string, value: unknown) => (): void => tell({ kind: 'setting', name, value });

/** The control the highlight is on, by its id. */
const highlighted = (): string | null => document.querySelector('[data-longboard-focus]')?.id || null;

/**
 * A press that leads to another page of Settings. Going down, the row it was
 * pressed on is kept; going back up, the highlight lands on that row again
 * rather than at the top of the page.
 */
export const go = (page: SettingsPage) => (): void => {
  const from = ui.settingsPage;
  if (settingsParent(page) === from) {
    const id = highlighted();
    ui.cameFrom = { ...ui.cameFrom, [page]: id ?? undefined };
  } else if (settingsParent(from) === page) ui.focusNext = ui.cameFrom[from] ?? null;
  ui.settingsPage = page;
  ui.confirming = null;
  render();
};

/** A press that opens one of the lists to choose one thing from. */
export const pick = (what: NonNullable<typeof ui.choosing>) => (): void => {
  ui.choosingFrom = highlighted();
  ui.choosing = what;
  ui.confirming = null;
  render();
};

/** The way back, at the foot of a page. */
export const backTo = (text: string, page: SettingsPage): HTMLButtonElement =>
  row('settings-back', text, go(page), { icon: 'back', cls: 'quiet' });
export const back = (): HTMLButtonElement => backTo(l('Back to Settings'), 'main');

/** A switch. Its accessible name answers the label with yes or no, where a plain row's would say on or off. */
export const flip = (id: string, label: string, on: boolean, press: () => void, sub?: string): HTMLButtonElement =>
  row(id, label, press, { on, ...(sub ? { sub } : {}), say: `${label}: ${on ? l('yes') : l('no')}` });

/** A row that clears or removes something: the first press asks, the second does it. */
export const sure = (
  id: string,
  text: string,
  again: string,
  press: () => void,
  pic: IconName = 'trash',
  sub?: string,
): HTMLButtonElement =>
  row(
    id,
    ui.confirming === id ? again : text,
    () => {
      if (ui.confirming === id) {
        ui.confirming = null;
        press();
      } else {
        ui.confirming = id;
        render();
      }
    },
    {
      icon: ui.confirming === id ? 'warn' : pic,
      cls: 'danger',
      ...(sub ? { sub, say: `${ui.confirming === id ? again : text}: ${sub}` } : {}),
    },
  );

/** The row that removes an app. An app with sign-ins of its own loses them with it, and that is said; one that shares them does not. */
export const sureApp = (id: string, app: { name: string; ownSession: boolean }, press: () => void): HTMLButtonElement =>
  sure(
    id,
    l('Remove the app "{name}"', { name: app.name }),
    app.ownSession
      ? l('Press again to remove "{name}" and its sign-ins', { name: app.name })
      : l('Press again to remove "{name}"', { name: app.name }),
    press,
  );

/**
 * Before the row with this id goes from its list: the highlight goes to the
 * next row whose id starts the same way, or the one before when it was the last.
 */
export const onToNext = (start: string, id: string): void => {
  const all = [...document.querySelectorAll<HTMLElement>('#panel button')].filter((b) => b.id.startsWith(start));
  const at = all.findIndex((b) => b.id === id);
  ui.focusNext = (all[at + 1] ?? all[at - 1])?.id ?? null;
};

/** A row that asks twice, then has the shell do one of its named actions. */
export const twice = (id: string, text: string, again: string, action: SettingsAction): HTMLButtonElement =>
  sure(id, text, again, () => tell({ kind: 'settingsAction', action }));

/** A row that has the shell do one of its named actions at the first press. */
export const once = (id: string, text: string, action: SettingsAction, pic?: IconName): HTMLButtonElement =>
  row(id, text, () => tell({ kind: 'settingsAction', action }), pic ? { icon: pic } : {});
