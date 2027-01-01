// Crumpet Browser's own controls over a site's video: which buttons the bar
// has, where the arrows go on it, when it goes away by itself, and whether a
// site has it at all. Pure; the layer draws it and does what a button says
// (layer/parts/player-bar.ts). The rules it follows are docs/PLAYERS.md.
import type { Direction } from './actions';

/** What can be pressed on the bar. `skip` is the site's own "Skip" button, in the site's words. */
export type BarButton = 'back' | 'play' | 'forward' | 'skip' | 'next' | 'subtitles' | 'site';
/** Where the highlight is on the bar. */
export type BarPlace = BarButton | 'progress';

/** What is known of the player the bar is for. */
export interface BarFacts {
  /** The video has a place and a length, so it can be skipped through. A live stream has not. */
  seekable: boolean;
  /** The site shows a button of its own that skips something (an advertisement it lets be skipped, an intro). */
  skip: boolean;
  /** The site has a way to the next video. */
  next: boolean;
  /** The site has a button for subtitles. */
  subtitles: boolean;
}

/** The buttons, from left to right: only those that do something on this player. */
export function barButtons(facts: BarFacts): BarButton[] {
  const all: Array<[BarButton, boolean]> = [
    ['back', facts.seekable],
    ['play', true],
    ['forward', facts.seekable],
    ['skip', facts.skip],
    ['next', facts.next],
    ['subtitles', facts.subtitles],
    ['site', true],
  ];
  return all.filter(([, here]) => here).map(([id]) => id);
}

/** Where the highlight is when what it was on has gone (the site's "Skip", once pressed): on Play, as at the start. */
export function barPlace(at: BarPlace, buttons: readonly BarButton[], seekable: boolean): BarPlace {
  if (at === 'progress') return seekable ? at : 'play';
  return buttons.includes(at) ? at : 'play';
}

/**
 * Where an arrow takes the highlight on the bar. `null`: nowhere further that
 * way. 'seek': on the progress line left and right skip, as they do with
 * nothing showing. The row does not go round at its ends.
 */
export function barMove(
  at: BarPlace,
  dir: Direction,
  buttons: readonly BarButton[],
  seekable: boolean,
): BarPlace | 'seek' | null {
  if (at === 'progress') return dir === 'down' ? 'play' : dir === 'up' ? null : 'seek';
  if (dir === 'up') return seekable ? 'progress' : null;
  if (dir === 'down') return null;
  const next = buttons.indexOf(at) + (dir === 'right' ? 1 : -1);
  return buttons[next] ?? null;
}

/** For how much the site's own controls are asked for: the video being watched, the site, or every site. */
export type HandOver = 'video' | 'site' | 'all';
export const HAND_OVERS: readonly HandOver[] = ['video', 'site', 'all'];

/** The bar goes this long after the last key, while the video plays. Paused, it stays. */
export const BAR_STAYS_MS = 5000;
/** The same while the question is open that the site's own controls are asked for with: it has to be read. */
export const QUESTION_STAYS_MS = 20_000;
/** So many presses in a row that the player does not answer, and the bar makes way for the site's own controls. */
export const MOST_MISSES = 2;

/**
 * Whether the person wants the bar on a site: what they chose for that site,
 * or else for every site. On until they say otherwise (Andrew, 2026-12-31:
 * "we should default to ours on desktop sites").
 */
export function wantsBar(everywhere: boolean | undefined, site: { playerBar?: boolean } | undefined): boolean {
  return site?.playerBar ?? everywhere !== false;
}

/**
 * Whether what is playing is still what it was when the player did not
 * answer, by its length. A player answers nothing during an advertisement,
 * and that says nothing about the film after it. A live stream's length
 * grows a little all the time, so only a real change counts.
 */
export function sameLength(was: number, now: number): boolean {
  if (!Number.isFinite(was) || !Number.isFinite(now)) return Number.isFinite(was) === Number.isFinite(now);
  return Math.abs(now - was) <= Math.max(5, was * 0.1);
}
