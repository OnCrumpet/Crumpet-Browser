// Going on with a video where it was when Crumpet Browser was closed. A tab
// kept from the last run remembers how far its video had got (shared/tabs.ts);
// a site that knows nobody, because nobody is signed in, starts it from the
// beginning. The site is asked to go there as it is for a skip (scrub.ts): by
// its own bar or keys, so that it still decides, during an advertisement for
// example. Only when the same video is there, by its length, only when
// the site has not gone there itself, and not once the person has skipped.
import { clock } from '../../shared/scrub';
import { isSameVideo, type VideoPlace } from '../../shared/tabs';
import { l } from '../../shared/i18n';
import { pageVideo } from '../player';
import type { LayerCore } from './core';

/** How long the video is waited for: a page to arrive, and advertisements before it. */
const WAIT_MS = 3 * 60_000;
const LOOK_MS = 500;
/** How many looks a video has to have been running for: a site that goes there itself has done so by then. */
const SETTLED = 4;
/** Closer than this to where it was, the site has gone there itself. */
const NEAR_SECONDS = 15;

/** The video whose place is kept: the one being watched, or the big one of a longer page. */
export const placedVideo = (core: LayerCore): HTMLVideoElement | null => core.mainVideo() ?? pageVideo(core.doc);

/** Waits for the video a place was kept for, and has the site go there. `done` is called once, however it ends. */
export function carryOn(core: LayerCore, place: VideoPlace, done: () => void): void {
  const until = Date.now() + WAIT_MS;
  let runs = 0;
  const end = (): void => {
    core.view.clearInterval(timer);
    done();
  };
  const timer = core.view.setInterval(() => {
    // Out of sight, nothing runs down.
    if (core.doc.hidden) return;
    const v = placedVideo(core);
    if (core.scrubbing() || Date.now() > until) return end();
    const there = v && v.readyState > 0 && !v.seeking && isSameVideo(place, v.duration);
    runs = there && !v.paused ? runs + 1 : 0;
    if (!there || runs < SETTLED) return;
    core.view.clearInterval(timer);
    if (v.currentTime > place.at - NEAR_SECONDS) return done();
    void core.goTo(v, place.at).then((got) => {
      done();
      if (got) core.overlay.toast(l('Carrying on at {time}', { time: clock(place.at) }));
    });
  }, LOOK_MS);
}
