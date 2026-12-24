// The person's language on Android, for the screens and for the layer on
// websites. There is no shell to read a table and hand it over, so the build
// puts them in (scripts/build-android.mjs): the screens' script carries every
// text, the layer's only its own few.
import { pickLanguage, type Table, type Translated, type Words } from '../shared/i18n';

declare const CRUMPET_WORDS: Record<Translated, Table> | undefined;

/** The words for the first of the system's languages that there is a table for; undefined in English. */
export function androidWords(): Words | undefined {
  const language = pickLanguage(navigator.languages);
  if (language === 'en' || typeof CRUMPET_WORDS === 'undefined') return undefined;
  return { language, table: CRUMPET_WORDS[language] };
}
