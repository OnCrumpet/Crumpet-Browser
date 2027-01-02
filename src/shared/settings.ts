// The Settings screen's rules: what can be changed from the TV, and what a
// change does to config.json. Pure, so it is unit-tested; the shell reads and
// writes the file. Everything set here can also be set by editing the file.
import { parseConfig } from './config';
import { DEFAULT_SEARCH } from './address';
import { l, list, msg } from './i18n';

/** Search engines offered by name. Each is an ordinary link; there is no arrangement with any of them. */
export const SEARCH_CHOICES: readonly { name: string; template: string }[] = [
  { name: 'Google', template: DEFAULT_SEARCH },
  { name: 'DuckDuckGo', template: 'https://duckduckgo.com/?q=%s' },
  { name: 'Bing', template: 'https://www.bing.com/search?q=%s' },
  { name: 'Brave Search', template: 'https://search.brave.com/search?q=%s' },
];

/** What the search setting is called on screen: a known engine's name, or the site of one the person put in config.json. */
export function searchName(template: string | undefined): string {
  const known = SEARCH_CHOICES.find((c) => c.template === (template ?? DEFAULT_SEARCH));
  if (known) return known.name;
  try {
    return new URL(template ?? '').hostname.replace(/^www\./, '');
  } catch {
    return 'Custom';
  }
}

/** The sizes "everything bigger or smaller" steps through. */
export const PAGE_SIZES = [0.8, 0.9, 1, 1.1, 1.25, 1.5] as const;

/** The settings the screen may change, and nothing else in the file. */
export const SETTING_NAMES = [
  'search',
  'startWith',
  'pageSize',
  'adBlocking',
  'adBlockingStartsOff',
  'adBlockingStartsOn',
  'catalogue',
  'hardwareDecode',
  'neverAsk',
  'history',
  'keepTabs',
  'harmfulSites',
  'siteIcons',
  'siteSuggestions',
  'starterIcons',
  'downloads',
  'language',
  'httpsOnly',
  'theme',
  'autoplay',
  'playerBar',
  'openAtLogin',
  'clearOnExit',
  'doNotTrack',
  'blockTrackers',
  'hideLocalAddress',
  'phoneAtSignIn',
  'updates',
  'extensionUpdates',
  'passwords',
  'keyring',
  'protectedVideo',
  'searchSuggestions',
  'keys',
] as const;
export type SettingName = (typeof SETTING_NAMES)[number];

/**
 * config.json after one setting is changed, or null when the name is not a
 * setting or the value is not one it can take. Everything else in the file
 * (key mappings, anything a newer version understands) is kept as it was.
 * A value of null puts the setting back to what Crumpet Browser does by itself.
 */
export function changeSetting(raw: unknown, name: unknown, value: unknown): Record<string, unknown> | null {
  if (typeof name !== 'string' || !(SETTING_NAMES as readonly string[]).includes(name)) return null;
  const next: Record<string, unknown> =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...(raw as Record<string, unknown>) } : {};
  if (value === null || value === undefined) delete next[name];
  else next[name] = value;
  // Judged by the same rules as the file itself.
  const problems = parseConfig(next).problems;
  if (problems.some((p) => p.startsWith(`"${name}"`) || (name === 'keys' && p.startsWith('key ')))) return null;
  return next;
}

/**
 * What is said once at start about files of the person's that are there and
 * could not be read, or null when all could. config.json is meant to be
 * edited by hand, and a TV shows no terminal: without this, one comma too
 * many looks like every setting gone.
 */
export function unreadableWords(files: readonly string[]): string | null {
  // The sites that no longer open need saying before any setting does.
  if (files.includes('lock.json'))
    return l(
      'The parental lock is damaged and its PIN is lost. Until you choose a new PIN in Settings, only the sites on Home open',
    );
  if (files.includes('config.json'))
    return l(
      'config.json has a mistake in it, so your settings are not in use. Your file is kept as config.json.broken when you change one',
    );
  if (!files.length) return null;
  return l(
    '{files} could not be read, so what was in there is missing. The old file is kept, with .broken after its name',
    { files: list([...files]) },
  );
}

/**
 * config.json with every setting the screen can change taken out, the
 * buttons given jobs on the screen among them: "Put every setting back" is
 * also the way out for someone whose remote has lost a button to a job.
 * What only the file can change (controller buttons and the rest) stays.
 */
export function resetSettings(raw: unknown): Record<string, unknown> {
  const next: Record<string, unknown> =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...(raw as Record<string, unknown>) } : {};
  for (const name of SETTING_NAMES) delete next[name];
  return next;
}

/**
 * The languages offered by name, each in its own words so that whoever reads
 * it can find it; any other code can be put in config.json. The first is
 * "whatever the system uses". The twelve Crumpet Browser itself speaks come
 * first; with any other its own screens are in English.
 */
export const LANGUAGE_CHOICES: readonly { code: string | null; name: string }[] = [
  { code: null, name: '' },
  { code: 'en-US', name: 'English (United States)' },
  { code: 'en-GB', name: 'English (United Kingdom)' },
  { code: 'ar', name: 'العربية' },
  { code: 'de', name: 'Deutsch' },
  { code: 'es', name: 'Español' },
  { code: 'fr', name: 'Français' },
  { code: 'hi', name: 'हिन्दी' },
  { code: 'it', name: 'Italiano' },
  { code: 'ja', name: '日本語' },
  { code: 'ko', name: '한국어' },
  { code: 'pt-BR', name: 'Português (Brasil)' },
  { code: 'ru', name: 'Русский' },
  { code: 'zh-CN', name: '简体中文' },
  { code: 'nl', name: 'Nederlands' },
  { code: 'sv', name: 'Svenska' },
  { code: 'pl', name: 'Polski' },
];

/** The actions a remote's button can be given, in the words Settings uses. */
export const BUTTON_ACTIONS: readonly { action: string; words: string }[] = [
  { action: 'back', words: msg('Back') },
  { action: 'menu', words: msg('Menu') },
  { action: 'pointer', words: msg('Pointer mode on and off') },
  { action: 'playPause', words: msg('Play or pause') },
  { action: 'seekBack', words: msg('Skip back') },
  { action: 'seekForward', words: msg('Skip forward') },
  { action: 'search', words: msg('Go to search') },
  { action: 'voice', words: msg('Speak') },
  { action: 'select', words: 'OK' },
];

/**
 * Keys that cancel the wait for a button: every key a remote, controller or
 * keyboard sends for Back. (Many remotes send BrowserBack or GoBack; taken
 * as the button being given, they took Back away from a remote with no
 * other way back.)
 */
export const CANCEL_KEYS: readonly string[] = ['Escape', 'Backspace', 'BrowserBack', 'GoBack'];

/**
 * Keys that are never given another job from the screen: without them the
 * screen itself could not be used. Every name a remote's OK and Back arrive by.
 */
const KEPT_KEYS = [
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Enter',
  'Select',
  'Accept',
  'Tab',
  ...CANCEL_KEYS,
];

/**
 * The button mappings after `key` (as the keyboard reports it, with whether
 * Ctrl was held) is given to `action`, or null when that key cannot be
 * reassigned or is no real key.
 */
export function mapButton(
  keys: Readonly<Record<string, string>>,
  key: string,
  ctrl: boolean,
  action: string,
): Record<string, string> | null {
  if (
    !key ||
    key.length > 40 ||
    KEPT_KEYS.includes(key) ||
    ['Control', 'Shift', 'Alt', 'Meta', 'Unidentified', 'Dead'].includes(key)
  )
    return null;
  if (!BUTTON_ACTIONS.some((a) => a.action === action)) return null;
  // A plain letter or digit is for typing; with Ctrl it can be a button.
  if (key.length === 1 && !ctrl) return null;
  const spec = ctrl ? `Ctrl+${key.length === 1 ? key.toLowerCase() : key}` : key;
  return { ...keys, [spec]: action };
}

/** The mappings with every button given to `action` taken away. */
export function unmapButtons(keys: Readonly<Record<string, string>>, action: string): Record<string, string> {
  return Object.fromEntries(Object.entries(keys).filter(([, a]) => a !== action));
}
