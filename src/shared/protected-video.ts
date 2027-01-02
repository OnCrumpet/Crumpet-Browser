// Whether the component that plays protected video (Widevine, Google's) may be
// downloaded, and what the person is told about it. The engine would fetch it
// by itself at the first start; here nothing is fetched before the person has
// said yes. Pure, so the rule is unit-tested; main/index.ts tells the engine.
import { l, msg } from './i18n';

export type ProtectedVideo = 'yes' | 'no' | 'ask';

/**
 * What this start does about the component. `setting` is what config.json says:
 * the person's answer, or "ask" from the moment the question is due until it is
 * answered. Without either, a copy that was already used with the engine
 * fetching it (every copy from before the question existed) goes on as it
 * was: asking there would stop films that play today until the answer.
 *
 * `engineFetches` is the engine's own switch as the last run left it. It is
 * on in a data folder nobody has used, so that alone says nothing: a fresh
 * folder is asked about. The engine writes it down only seconds after it is
 * changed, which is why "ask" is kept in config.json as well: a device switched
 * off at the question would otherwise pass for a copy from before it.
 */
export function protectedVideoAt(at: {
  setting: boolean | 'ask' | undefined;
  usedBefore: boolean;
  engineFetches: boolean;
}): ProtectedVideo {
  if (at.setting === 'ask') return 'ask';
  if (at.setting !== undefined) return at.setting ? 'yes' : 'no';
  return at.usedBefore && at.engineFetches ? 'yes' : 'ask';
}

/**
 * The question's words, and what is said after an answer. They say whose the
 * component is, where it comes from, and that it is the person who has it
 * installed (docs/decisions, 2027-01-02). They do not say that the person
 * agrees to anything: no terms of Google's for someone who installs it were found.
 */
export const PROTECTED_VIDEO_WORDS = {
  title: msg('Install Google Widevine?'),
  lead: msg('Netflix and most other streaming services need it to play.'),
  whose: msg("Widevine is Google's own software. It is not part of {app}, and we do not supply or check it."),
  install: msg(
    "If you choose Install, {app} downloads it for you straight from Google and keeps it up to date. Google's own terms apply to it.",
  ),
  when: (restarts: boolean): string =>
    restarts ? l('{app} closes and opens again to do this.') : l('The download starts the next time you open {app}.'),
  without: msg('Everything else works without it, and Settings can change your answer.'),
  yes: msg('Install from Google'),
  later: msg('Not now'),
  laterSub: msg('Asks again at the next start'),
  no: msg('No thanks'),
  saidNo: msg(
    'Without Widevine, most streaming services will not play. Settings, under Privacy and site data, changes that',
  ),
  nextTime: msg('Close {app} and open it again to install Widevine from Google'),
} as const;
