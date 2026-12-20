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
/** How far one key moves a site's preview (`player.seek: "preview"`): ten seconds on the one site that has one. */
const PREVIEW_STEP = 10;
/**
 * How long after the last skip the site's preview is played. Longer than a
 * key's wait before it repeats (Plasma's media keys: 640 ms between the
 * first call and the second, measured 2026-12-20): played sooner, a held key
 * had its first press played, its repeats then went to a site still
 * seeking, and the play key that followed paused the video instead.
 */
const PREVIEW_PLAY_DELAY_MS = 900;

export function createScrub(core: LayerCore): ScrubPart {
  const scrub = new Scrub();
  /** How far one of the site's own presses goes, once seen; until then the usual ten seconds. */
  let siteStep = 10;
  let stepFor: HTMLVideoElement | null = null;
  let bar: Element | null = null;
  let timer: number | undefined;
  /**
   * Whether the site has been seen to move the video for this seek: null
   * until it is asked, 'waiting' until it does or the time is up, then
   * true or false. A site that does not
   * answer its first press in time is taken not to have moved, and the
   * indicator no longer says that it is going anywhere: a player in a page
   * whose keys went elsewhere showed "+4:10" for a seek that never came
   * (seen on a PeerTube site, 2026-12-19).
   */
  let moved: boolean | 'waiting' | null = null;
  /** The site's own preview is open (`player.seek: "preview"`): its play key has yet to be pressed. */
  let previewOpen = false;
  let lastSkipAt = 0;
  let playTimer: number | undefined;
  /** Plays the site's preview once the skips have stopped; only a video the preview holds still, never one playing. */
  const playPreviewSoon = (): void => {
    core.view.clearTimeout(playTimer);
    playTimer = core.view.setTimeout(
      () => {
        if (!previewOpen) return;
        if (Date.now() - lastSkipAt < PREVIEW_PLAY_DELAY_MS) return playPreviewSoon();
        previewOpen = false;
        if (core.mainVideo()?.paused) core.pressKey(core.siteKey('playPause'));
      },
      Math.max(50, PREVIEW_PLAY_DELAY_MS - (Date.now() - lastSkipAt)),
    );
  };
  const watchAnswer = (v: HTMLVideoElement): void => {
    moved = 'waiting';
    const heard = (): void => {
      moved = true;
    };
    v.addEventListener('seeking', heard, { once: true });
    core.view.setTimeout(() => {
      v.removeEventListener('seeking', heard);
      if (moved !== 'waiting') return;
      moved = false;
      draw();
      core.overlay.toast('The video did not move: its player did not answer the remote here');
    }, ANSWER_MS);
  };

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
    // A site's own preview says where it goes (`player.seek: "preview"`): one indicator is enough.
    const view = moved === false || core.rules.seekByPreview ? null : scrub.view();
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
      if (previewOpen) playPreviewSoon();
    } else if (core.rules.seekByPreview) {
      // The site's keys move a preview of its own and the video waits;
      // its play key goes there. The first key only opens the preview, so
      // a seek begins with one more; play once everything is asked, or the
      // video is left waiting (YouTube's TV interface, 2026-12-20).
      const by = scrub.take(Date.now(), PREVIEW_STEP);
      const presses = Math.round(Math.abs(by) / PREVIEW_STEP);
      const key = by < 0 ? 'seekBack' : 'seekForward';
      if (presses > 0 && !previewOpen) {
        previewOpen = true;
        core.pressKey(core.siteKey(key));
      }
      for (let i = 0; i < presses; i++) core.pressKey(core.siteKey(key));
      if (previewOpen && scrub.asked) playPreviewSoon();
    } else if (core.rules.seekByVideo) {
      if (scrub.take(Date.now(), 1) !== 0) {
        const to = scrub.view()?.target;
        if (to !== undefined) v.currentTime = to;
      }
    } else {
      const by = scrub.take(Date.now(), siteStep);
      const presses = Math.round(Math.abs(by) / siteStep);
      if (presses > 0 && moved === null) watchAnswer(v);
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
    // A key's own repeats arrive before the seek has begun only when the
    // key was already down: they start it as a press.
    lastSkipAt = Date.now();
    const began = scrub.press(dir, Date.now(), v.currentTime, v.duration, scrub.busy ? repeat : undefined);
    if (began) {
      bar = onBar ?? null;
      moved = null;
      if (stepFor !== v) {
        siteStep = 10;
        learn(v);
      }
    }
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
