// Whether the component that plays protected video (Widevine, Google's) may be
// downloaded, and what the person is told about it. The engine would fetch it
// by itself at the first start; here nothing is fetched before the person has
// said yes. Pure, so the rule is unit-tested; main/index.ts tells the engine.
import { PRODUCT } from './product';

export type ProtectedVideo = 'yes' | 'no' | 'ask';

/**
 * What this start does about the component. `setting` is the person's answer
 * in config.json. Without one, a copy that was already used with the engine
 * fetching it (every copy from before the question existed) goes on as it
 * was: asking there would stop films that play today until the answer.
 *
 * `engineFetches` is the engine's own switch as the last run left it. It is
 * on in a data folder nobody has used, so that alone says nothing: a fresh
 * folder is asked about.
 */
export function protectedVideoAt(at: {
  setting: boolean | undefined;
  usedBefore: boolean;
  engineFetches: boolean;
}): ProtectedVideo {
  if (at.setting !== undefined) return at.setting ? 'yes' : 'no';
  return at.usedBefore && at.engineFetches ? 'yes' : 'ask';
}

/** The question's words, and what is said after an answer. */
export const PROTECTED_VIDEO_WORDS = {
  title: 'Play protected films and series?',
  lead: `Most streaming services protect their video. To play it, ${PRODUCT.name} needs Widevine, a component made by Google.`,
  more: (restarts: boolean): string =>
    `If you say yes, it is downloaded from Google and kept up to date, under Google's own licence. ` +
    (restarts
      ? `${PRODUCT.name} closes and opens again to do it.`
      : `That happens the next time ${PRODUCT.name} starts.`),
  without: 'Everything else works without it. Settings, under Privacy and site data, changes your answer.',
  yes: 'Yes, download it',
  no: 'No, do without it',
  saidNo: 'Without it, most streaming services will not play. Settings, under Privacy and site data, changes that',
  nextTime: `Close ${PRODUCT.name} and open it again to play protected films and series`,
} as const;
