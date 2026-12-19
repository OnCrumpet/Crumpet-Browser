// Seeking with the remote while a video is watched: the arrows, fast
// forward and rewind, and whatever else stands for a skip. The indicator
// shows where the video is being taken at once; the site is asked to go
// there with its own keys, a press at once and the rest when the person
// stops (shared/scrub.ts decides when and how far). The site's player
// decides whether a seek is allowed, during an advertisement for example
// (Hard rule 5), so the video's place is not set here, but read: its
// place, its length and how far one of its keys goes. The one exception is
// a site whose profile says its player answers no key and its video holds
// no advertising (`player.seek: "video"`, DECISIONS 2026-12-19).
import { Scrub, clock, distance } from '../../shared/scrub';
import { isSeekBar, tracksPlayback } from '../player';
import type { LayerCore } from './core';

/** What this part adds for the other parts to use. */
export interface ScrubPart {
  /**
   * A skip forward (1) or back (-1) while a video is watched. `repeat`:
   * whether this is the key's own repeat, when the key says so. `onBar`:
   * the highlight is on the player's progress bar, which may take the
   * site's keys itself.
   */
  scrubPress: (dir: 1 | -1, repeat?: boolean, onBar?: Element) => void;
  /** A key that was skipping was let go. */
  scrubRelease: () => void;
  /** True while a seek is under way: its keys are the layer's. */
  scrubbing: () => boolean;
}

/** How long the site has to answer its own key before it is taken not to have. */
const ANSWER_MS = 800;
/** How often a seek under way is looked at. */
const TICK_MS = 50;

export function createScrub(core: LayerCore): ScrubPart {
  const scrub = new Scrub();
  /** How far one of the site's own presses goes, once seen; until then the usual ten seconds. */
  let siteStep = 10;
  let stepFor: HTMLVideoElement | null = null;
  let bar: Element | null = null;
  let timer: number | undefined;

  /** How many presses a progress bar has taken without the video moving. */
  const deafMisses = new WeakMap<Element, number>();
  // One press of the site's own key, where it will be heard: the progress
  // bar when it takes the keys itself (on Steamboat's site the focused bar
  // answers them), the player otherwise. A bar known to stand for the
  // video's place that takes the key and moves nothing (on a film service
  // the knob slides along and the film stays where it was) is not asked
  // again: twice, since a player can be slow to answer once.
  const pressOnce = (key: 'seekBack' | 'seekForward'): void => {
    const f = bar && core.nav.focused === bar ? bar : null;
    if (!f || core.deafBars.has(f)) {
      core.pressPlayerKey(key);
      return;
    }
    core.pressPlayerKey(key, true);
    const v = core.mainVideo();
    if (!v || !tracksPlayback(f, v)) return;
    let heard = false;
    const hear = (): void => {
      heard = true;
    };
    v.addEventListener('seeking', hear, { once: true });
    core.view.setTimeout(() => {
      v.removeEventListener('seeking', hear);
      if (heard || core.nav.focused !== f) return;
      const misses = (deafMisses.get(f) ?? 0) + 1;
      deafMisses.set(f, misses);
      if (misses >= 2) core.deafBars.add(f);
      core.seekAtPlayer(key);
    }, 500);
  };

  // The first press tells how far the site's key goes: what the video is
  // asked to seek to, against where it was.
  const learn = (v: HTMLVideoElement): void => {
    const before = v.currentTime;
    const heard = (): void => {
      const step = Math.round(Math.abs(v.currentTime - before));
      if (step >= 2 && step <= 60) siteStep = step;
      stepFor = v;
    };
    v.addEventListener('seeking', heard, { once: true });
    core.view.setTimeout(() => v.removeEventListener('seeking', heard), ANSWER_MS);
  };

  const draw = (): void => {
    const view = scrub.view();
    if (!view) {
      core.overlay.seekHint(null);
      return;
    }
    const by = view.target - view.from;
    core.overlay.seekHint({
      by: distance(by),
      dir: by < 0 ? -1 : 1,
      at: view.duration === null ? null : `${clock(view.target)} / ${clock(view.duration)}`,
      share: view.duration === null ? null : view.target / view.duration,
    });
  };

  const step = (): void => {
    const v = core.mainVideo();
    if (!v || !core.inPlayer()) {
      scrub.cancel();
    } else if (core.rules.seekByVideo) {
      if (scrub.take(Date.now(), 1) !== 0) {
        const to = scrub.view()?.target;
        if (to !== undefined) v.currentTime = to;
      }
    } else {
      const by = scrub.take(Date.now(), siteStep);
      const presses = Math.round(Math.abs(by) / siteStep);
      for (let i = 0; i < presses; i++) pressOnce(by < 0 ? 'seekBack' : 'seekForward');
    }
    draw();
    if (!scrub.busy) {
      core.view.clearInterval(timer);
      timer = undefined;
      bar = null;
    }
  };

  const scrubPress = (dir: 1 | -1, repeat?: boolean, onBar?: Element): void => {
    const v = core.mainVideo();
    if (!v) {
      // No video to read: the site's key, as it always was.
      core.pressPlayerKey(dir < 0 ? 'seekBack' : 'seekForward');
      return;
    }
    const starting = !scrub.busy;
    if (starting) {
      bar = onBar ?? null;
      if (stepFor !== v) {
        siteStep = 10;
        learn(v);
      }
    }
    // A key's own repeats arrive before the seek has begun only when the
    // key was already down: they start it as a press.
    scrub.press(dir, Date.now(), v.currentTime, v.duration, starting ? undefined : repeat);
    step();
    if (timer === undefined) timer = core.view.setInterval(step, TICK_MS);
  };

  const scrubRelease = (): void => {
    if (!scrub.busy) return;
    scrub.release(Date.now());
    step();
  };

  return { scrubPress, scrubRelease, scrubbing: () => scrub.busy };
}

/** True when `el` is the player's progress bar, where left and right seek. */
export function onProgressBar(el: Element | null, view: Window, video: HTMLVideoElement | null): el is Element {
  return !!el && (isSeekBar(el, view) || (!!video && tracksPlayback(el, video)));
}
