// The one-line messages over the bottom of the screen: how long they stay,
// and what is left out of one that is too long.

/** The most letters a message shows. */
export const NOTICE_LETTERS = 200;

/** Letters a slow reader takes in per second, on a screen across the room. */
const LETTERS_A_SECOND = 12;

/** How long a message stays: `least` milliseconds, or longer when it has more words than can be read in that time. */
export const noticeMs = (text: string, least: number): number =>
  Math.max(least, Math.ceil(text.length / LETTERS_A_SECOND) * 1000);

/** A text of at most `most` letters: one that is longer ends after a whole word, with an ellipsis. */
export function cutAtWord(text: string, most = NOTICE_LETTERS): string {
  if (text.length <= most) return text;
  const kept = text.slice(0, most - 1);
  // The last word is whole when a space follows it. A text with no space near the end is cut where it is.
  const space = text[most - 1] === ' ' ? kept.length : kept.lastIndexOf(' ');
  return `${(space > most / 2 ? kept.slice(0, space) : kept).trimEnd()}…`;
}

/**
 * A file's name inside a message: a long one loses its middle, so that its
 * beginning, its ending (".pdf") and the message's own advice all stay.
 */
export function shortName(name: string, most = 60): string {
  if (name.length <= most) return name;
  const end = Math.floor((most - 1) / 3);
  return `${name.slice(0, most - 1 - end)}…${name.slice(-end)}`;
}
