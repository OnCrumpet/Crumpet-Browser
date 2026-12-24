// Panels about one site: adding it as an app, and the profile editor's controls.
import { type ChromeState, type EditAction } from '../../shared/chrome';
import { el, heading, note, row, stepButton } from '../parts';
import { render } from './render';
import { tell, ui } from './ui';
import { sure } from './settings/rows';
import { l, ln } from '../../shared/i18n';

/** "Add as an app": a name, two choices, and Add. The choices are kept here until Add is pressed. */
export function addAppPanel(s: ChromeState): Node[] {
  const name = el('input', { id: 'app-name' });
  name.type = 'text';
  name.value = ui.draft.name;
  name.setAttribute('aria-label', l('Name'));
  name.setAttribute('enterkeyhint', 'done');
  name.addEventListener('input', () => (ui.draft.name = name.value));
  const flip = (change: () => void) => (): void => {
    change();
    render();
  };
  const items: Node[] = [
    heading(l('Add as an app'), 'apps'),
    note(l('{site} will get a tile on Home that opens it directly.', { site: s.page?.site ?? l('This site') })),
    name,
    row(
      'app-session',
      l('Its own sign-ins'),
      flip(() => (ui.draft.ownSession = !ui.draft.ownSession)),
      {
        on: ui.draft.ownSession,
        sub: ui.draft.ownSession ? l('Kept apart from the rest') : l('Shared with the rest of {app}'),
        say: ui.draft.ownSession
          ? l('Sign-ins: its own, apart from the rest')
          : l('Sign-ins: shared with the rest of {app}'),
      },
    ),
  ];
  if (s.page?.canAddToAppList) {
    items.push(
      row(
        'app-launcher',
        l('Also in {where}', { where: s.page.appListName }),
        flip(() => (ui.draft.launcher = !ui.draft.launcher)),
        {
          on: ui.draft.launcher,
          say: `${l('Also in {where}', { where: s.page.appListName })}: ${ui.draft.launcher ? l('yes') : l('no')}`,
        },
      ),
    );
  }
  items.push(
    row(
      'app-add',
      l('Add'),
      () =>
        tell({
          kind: 'addApp',
          name: ui.draft.name,
          ownSession: ui.draft.ownSession,
          launcher: ui.draft.launcher && s.page?.canAddToAppList === true,
        }),
      { icon: 'plus' },
    ),
    row('app-cancel', l('Cancel'), () => tell({ kind: 'menu', action: 'close' }), { cls: 'quiet' }),
  );
  return items;
}

/** The profile editor: what was pointed at, what it can be marked as, and Save. */
export function editPanel(s: ChromeState): Node[] {
  const edit = s.edit;
  const press = (action: EditAction) => (): void => tell({ kind: 'edit', action });
  const items: Node[] = [heading(l('Profile editor'), 'layers')];
  if (!edit) return items;
  const picked = edit.picked;
  if (!picked) {
    items.push(
      el('p', {
        cls: 'lead',
        text: l('Making a profile for {site}. Move the pointer onto something and press OK to mark it.', {
          site: edit.site,
        }),
      }),
    );
    items.push(row('edit-pick', l('Point at something'), press('pickAgain'), { icon: 'pointer' }));
  } else {
    const mark = (id: string, label: string, on: boolean, action: EditAction): HTMLButtonElement =>
      row(id, label, press(action), { on, say: `${label}: ${on ? l('yes') : l('no')}` });
    items.push(
      note(
        l('{selector}: {matches} on this page, shown with a dashed box', {
          selector: picked.selector,
          matches: picked.matches,
        }),
      ),
      mark('edit-include', l('Can be selected'), picked.marks.include, 'include'),
      mark('edit-exclude', l('Never select'), picked.marks.exclude, 'exclude'),
      mark('edit-row', l('This is a row'), picked.marks.row, 'row'),
      mark('edit-player', l('This is the player'), picked.marks.player, 'player'),
      el('div', { cls: 'pair' }, [
        stepButton(
          'edit-narrower',
          l('Narrower'),
          press('narrower'),
          picked.canNarrow ? null : l('nothing smaller here'),
        ),
        stepButton('edit-wider', l('Wider'), press('wider'), picked.canWiden ? null : l('nothing larger here')),
      ]),
      row('edit-pick', l('Point at something else'), press('pickAgain'), { icon: 'pointer' }),
    );
  }
  items.push(
    note(ln(edit.marked, '{n} thing marked so far.', '{n} things marked so far.')),
    row('edit-save', l('Save and finish'), press('save'), { icon: 'check', disabled: edit.marked === 0 }),
    sure(
      'edit-discard',
      l('Finish without saving'),
      l('Press again to throw the marks away'),
      press('discard'),
      'close',
    ),
  );
  return items;
}
