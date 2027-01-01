// Seeking with the remote while a video is watched: the arrows, fast
// forward and rewind, and whatever else stands for a skip. The indicator
// shows where the video is being taken at once; the site is asked to go
// there with its own key at once for a press, and for the rest when the
// person stops (shared/scrub.ts decides when and how far): by one ordinary
// click on the player's progress bar, or, where there is none to trust, by
// its keys one after another, each only once the last has landed, until
// the video is there. (Sent all at once, most of them were lost: on a film
// service's player two of five counted, and a video site's stopped playing;
// DECISIONS, 2026-12-23.) The site's player
// decides whether a seek is allowed, during an advertisement for example
// (Hard rule 5), so the video's place is not set here, but read: its
// place, its length and how far one of its keys goes. The one exception is
// a site whose profile says its player answers no key and its video holds
// no advertising (`player.seek: "video"`, DECISIONS 2026-12-19).
import { Scrub, clock, distance } from '../../shared/scrub';
import { barPoint, isSeekBar, playerScope, tracksPlayback } from '../player';
import { deepContains, deepElementFromPoint } from '../spatial/deep';
import type { LayerCore } from './core';
import { l } from '../../shared/i18n';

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
  /**
   * Has the site take a video to `to` seconds, as for a skip nobody pressed
   * (carry-on.ts). True when it got there; a skip of the person's ends it.
   */
  goTo: (v: HTMLVideoElement, to: number) => Promise<boolean>;
  /** True while a seek is under way: its keys are the layer's. */
  scrubbing: () => boolean;
  /** Where a seek under way is taking the video, in seconds; null when none is. */
  seekingTo: () => number | null;
}

/** How long the site has to answer its own key before it is taken not to have. */
const ANSWER_MS = 800;
/** How long a bar that was clicked has to take the video there: a film may have to fetch that part first. */
const BAR_MS = 1500;
/** How long the player's bar has to show once the pointer has moved. */
const BAR_SHOWS_MS = 700;
/** While a key is held the bar is asked for this often, so that it is there when the key is let go. */
const BAR_AGAIN_MS = 1500;
/** Keys sent for one seek at most, and how many in a row may do nothing before the player is taken to refuse. */
const MOST_KEYS = 60;
const MOST_UNANSWERED = 2;
/** The most presses of the site's key for a place nobody is holding a key for: more would be watched going by. */
const MOST_UNASKED = 20;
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
  /** Where the newest seek goes, kept when its indicator has gone. */
  let lastTarget: number | undefined;
  /** Where the video was last set for this seek (`player.seek: "video"`). */
  let setTo: number | undefined;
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
  /** The newest wait for an answer. Each press has the whole time to itself: an older wait's end says nothing about it. */
  let wait = 0;
  const watchAnswer = (v: HTMLVideoElement): void => {
    const mine = ++wait;
    moved = 'waiting';
    const heard = (): void => {
      moved = true;
    };
    v.addEventListener('seeking', heard, { once: true });
    v.addEventListener('seeking', core.playerAnswered, { once: true });
    // Its bar is tried before it is given up on: brought up halfway, so that it shows by then.
    core.view.setTimeout(() => {
      if (mine === wait && moved === 'waiting' && !journey && !barFor(v, v.currentTime)) showBar();
    }, ANSWER_MS / 2);
    core.view.setTimeout(() => {
      v.removeEventListener('seeking', heard);
      v.removeEventListener('seeking', core.playerAnswered);
      if (mine !== wait || moved !== 'waiting') return;
      // (The indicator may have gone by now: a player asked in two ways has had twice the time.)
      const to = scrub.view()?.target ?? lastTarget;
      if (!journey && to !== undefined && barFor(v, to)) {
        moved = true;
        void travel(v, to).then(() => {
          if (Math.abs(v.currentTime - to) > siteStep && !journey) say();
        });
        return;
      }
      say();
    }, ANSWER_MS);
    const say = (): void => {
      moved = false;
      draw();
      core.overlay.toast(l('The video did not move: its player did not answer the remote here'));
      // (A live stream that does not skip is not a player that does not answer.)
      if (Number.isFinite(v.duration)) core.playerMissed();
    };
  };

  const pause = (ms: number): Promise<void> => new Promise((done) => core.view.setTimeout(done, ms));
  /** Waits until `met` is true; false when the time is up first. */
  const until = async (met: () => boolean, ms: number): Promise<boolean> => {
    for (const end = Date.now() + ms; !met();) {
      if (Date.now() >= end) return false;
      await pause(15);
    }
    return true;
  };
  /** The journey under way, if any. A new one, a new press, or leaving the video ends the one before. */
  let journey: { to: number } | null = null;
  /** A press came while the video was still on its way: it goes on from where it was going, once the presses stop. */
  let goOn = false;
  const barFor = (v: HTMLVideoElement, to: number): ReturnType<typeof barPoint> =>
    barPoint(playerScope(v, core.rules.selectors.playerRoot), v, to);
  /** When the bar was last asked to show. */
  let barAskedAt = 0;
  const showBar = (): void => {
    barAskedAt = Date.now();
    core.ignorePointerUntil = Date.now() + 500;
    core.send({ kind: 'revealControls' });
  };
  // How near `to` counts as there. Never more than half the way from here: for a
  // skip of ten seconds, a video that only plays on would seem to have got there.
  const closeTo = (v: HTMLVideoElement, to: number): number =>
    Math.min(Math.max(siteStep * 0.75, 4), Math.abs(to - v.currentTime) / 2);
  // One ordinary click on the player's progress bar, where it stands for
  // `to` seconds. True when the video got there.
  const byBar = async (v: HTMLVideoElement, to: number, on: () => boolean): Promise<boolean> => {
    if (!Number.isFinite(v.duration)) return false;
    let spot = barFor(v, to);
    if (!spot) {
      // Asked for already, while the key was held: only what is left of the wait.
      if (Date.now() - barAskedAt > BAR_AGAIN_MS) showBar();
      await until(() => !on() || (spot = barFor(v, to)) !== null, barAskedAt + BAR_SHOWS_MS - Date.now());
    }
    if (!spot || !on()) return false;
    // Only where the bar is what a click there would reach.
    const top = deepElementFromPoint(core.doc, spot.x, spot.y);
    if (!top) return false;
    const strip = deepContains(top, spot.bar) && top.getBoundingClientRect().height <= 60;
    if (!deepContains(spot.bar, top) && !strip) return false;
    const close = closeTo(v, to);
    core.ignorePointerUntil = Date.now() + 500;
    core.send({ kind: 'pictureClick', x: spot.x, y: spot.y });
    // On a long film a pixel of the bar is several seconds.
    const pixel = v.duration / Math.max(1, spot.bar.getBoundingClientRect().width);
    const near = Math.max(close, pixel * 3);
    const there = (): boolean => !v.seeking && Math.abs(v.currentTime - to) <= near;
    if (await until(() => !on() || there(), BAR_MS)) return true;
    // Still fetching that part: it is on its way.
    return v.seeking && Math.abs(v.currentTime - to) <= near;
  };
  // The site's player, asked to go to a place by what it told the browser it can do. True when it did.
  const byAsking = async (v: HTMLVideoElement, to: number, on: () => boolean): Promise<boolean> => {
    if (!Number.isFinite(v.duration)) return false;
    // (Measured before it is asked: most go there in the same moment.)
    const close = closeTo(v, to);
    if (!core.askPlayer('seekto', Math.min(to, v.duration))) return false;
    const near = (): boolean => Math.abs(v.currentTime - to) <= close;
    const there = (): boolean => !v.seeking && near();
    if (await until(() => !on() || there(), BAR_MS)) return true;
    if (v.seeking && near()) return true;
    // Not waited for again on this video: every held skip would begin with it.
    if (on()) core.deafToAsking('seekto');
    return false;
  };
  // Takes the video to `to` seconds and sees that it gets there.
  const travel = async (
    v: HTMLVideoElement,
    to: number,
    most = MOST_KEYS,
    watched = (): boolean => core.inPlayer() && core.mainVideo() === v,
  ): Promise<void> => {
    const mine = { to };
    journey = mine;
    const on = (): boolean => journey === mine && v.isConnected && watched();
    const from = v.currentTime;
    if (!(await byAsking(v, to, on)) && !(await byBar(v, to, on))) {
      let unanswered = 0;
      for (let sent = 0; sent < most && unanswered < MOST_UNANSWERED && on(); sent++) {
        const left = to - v.currentTime;
        if (Math.abs(left) < siteStep / 2 || Math.sign(left) !== Math.sign(to - from)) break;
        const before = v.currentTime;
        // From a key only: how far a click on the bar went says nothing about it.
        if (stepFor !== v) learn(v);
        core.seekAtPlayer(left < 0 ? 'seekBack' : 'seekForward');
        // Playing on is not an answer; a jump is.
        const jumped = (): boolean => !v.seeking && Math.abs(v.currentTime - before) >= Math.min(2, siteStep / 2);
        unanswered = (await until(() => !on() || jumped(), ANSWER_MS)) ? 0 : unanswered + 1;
      }
    }
    if (journey === mine) journey = null;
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
      askOnce(key);
      return;
    }
    core.pressPlayerKey(key, true);
    const v = core.mainVideo();
    if (!v || !tracksPlayback(f, v)) return;
    let heard = false;
    const before = v.currentTime;
    // A seek to where the video already was is no answer: a film service's
    // bar makes one when it is left (measured 2026-12-23).
    const hear = (): void => {
      if (Math.abs(v.currentTime - before) >= 2) heard = true;
    };
    v.addEventListener('seeking', hear);
    core.view.setTimeout(() => {
      v.removeEventListener('seeking', hear);
      if (heard || core.nav.focused !== f) return;
      const misses = (deafMisses.get(f) ?? 0) + 1;
      deafMisses.set(f, misses);
      if (misses >= 2) core.deafBars.add(f);
      core.seekAtPlayer(key);
    }, 500);
  };

  /**
   * A skip the site's player was asked for and has not answered. `rest`: the
   * presses since, each way counted against the other. They wait for it: asked
   * for at once, they would take its answer for their own, or be lost with it.
   */
  let asked: { v: HTMLVideoElement; rest: number } | null = null;
  const askOften = (presses: number): void => {
    for (let i = 0; i < Math.abs(presses); i++) askOnce(presses < 0 ? 'seekBack' : 'seekForward');
  };
  // One skip, by what the site told the browser its player can do; by its key
  // where it told of nothing, and after a moment where it did not do it.
  const askOnce = (key: 'seekBack' | 'seekForward'): void => {
    const v = core.mainVideo();
    if (asked && asked.v === v) {
      asked.rest += key === 'seekBack' ? -1 : 1;
      return;
    }
    const action = key === 'seekBack' ? 'seekbackward' : 'seekforward';
    if (!v || !core.askPlayer(action, 10)) {
      core.pressPlayerKey(key);
      return;
    }
    const mine = { v, rest: 0 };
    asked = mine;
    const still = (): boolean => asked === mine && !journey && core.inPlayer() && core.mainVideo() === v;
    let late: number | undefined;
    const end = (): void => {
      const go = still();
      core.view.clearTimeout(late);
      v.removeEventListener('seeking', heard);
      if (asked === mine) asked = null;
      if (go) askOften(mine.rest);
    };
    const heard = (): void => end();
    v.addEventListener('seeking', heard);
    late = core.view.setTimeout(() => {
      if (!still()) return end();
      core.deafToAsking(action);
      // The key has the whole time to be answered, from now. Not answered either, the
      // way to where all the presses go is the bar (watchAnswer).
      watchAnswer(v);
      if (stepFor !== v) learn(v);
      late = core.view.setTimeout(() => {
        mine.rest = 0;
        end();
      }, ANSWER_MS);
      core.pressPlayerKey(key);
    }, ANSWER_MS - 50);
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
    lastTarget = scrub.view()?.target ?? lastTarget;
    // A site's own preview says where it goes (`player.seek: "preview"`): one indicator is enough.
    const view = moved === false || core.rules.seekByPreview ? null : scrub.view();
    // Crumpet Browser's own controls have a line that says it.
    if (!view || core.barOpen()) {
      core.overlay.seekHint(null);
      core.drawBar();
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
      journey = null;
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
        // Once for each place: the press and what is left of it when the presses stop come to the same one.
        const to = scrub.view()?.target;
        if (to !== undefined && to !== setTo) v.currentTime = to;
        setTo = to;
      }
    } else {
      const by = scrub.take(Date.now(), siteStep);
      const presses = Math.round(Math.abs(by) / siteStep);
      const shown = scrub.view();
      const to = shown?.target;
      if (shown?.holding && Date.now() - barAskedAt > BAR_AGAIN_MS && !barFor(v, v.currentTime)) showBar();
      if (presses === 1 && !goOn) {
        if (moved === null) watchAnswer(v);
        pressOnce(by < 0 ? 'seekBack' : 'seekForward');
      } else if (to !== undefined && (presses > 1 || (goOn && scrub.asked))) {
        goOn = false;
        void travel(v, to);
      }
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
    // (Asked for and not answered yet, it goes on from where that goes.)
    const at = journey ? journey.to : ((asked?.v === v ? lastTarget : undefined) ?? v.currentTime);
    const began = scrub.press(dir, Date.now(), at, v.duration, scrub.busy ? repeat : undefined);
    if (began) {
      goOn = journey !== null;
      journey = null;
      bar = onBar ?? null;
      moved = null;
      setTo = undefined;
      if (stepFor !== v) {
        siteStep = 10;
        learn(v);
      }
    }
    step();
    if (timer === undefined) timer = core.view.setInterval(step, TICK_MS);
  };

  const goTo = async (v: HTMLVideoElement, to: number): Promise<boolean> => {
    const mine = (): boolean => !scrub.busy && v.isConnected;
    // On a long film a click on the bar lands less exactly. But never so far off that not having moved would count.
    const near = Math.min(v.duration / 100, Math.abs(to - v.currentTime) / 4);
    const there = (): boolean => !v.seeking && Math.abs(v.currentTime - to) <= Math.max(siteStep / 2 + 1, near);
    if (core.rules.seekByVideo) v.currentTime = to;
    else if (core.rules.seekByPreview) {
      const presses = Math.round((to - v.currentTime) / PREVIEW_STEP);
      if (presses < 1 || presses > MOST_KEYS || !core.inPlayer()) return false;
      // One more than that: the first only opens the preview.
      for (let i = 0; i <= presses; i++) core.pressKey(core.siteKey('seekForward'));
      previewOpen = true;
      lastSkipAt = Date.now();
      playPreviewSoon();
    } else {
      const presses = (): number => Math.round((to - v.currentTime) / siteStep);
      let done = false;
      if (stepFor !== v) {
        siteStep = 10;
        // Where there is no bar, one press tells how far the site's key goes, and so how many it would take.
        await travel(v, to, presses() > MOST_UNASKED ? 0 : 1, mine);
        // By its bar, by no key at all, or too far for its keys.
        done = stepFor !== v || presses() > MOST_UNASKED;
      }
      if (!done && mine() && !there()) await travel(v, to, presses() > MOST_UNASKED ? 0 : MOST_UNASKED, mine);
    }
    await until(() => !mine() || there(), PREVIEW_PLAY_DELAY_MS + BAR_MS);
    return mine() && there();
  };

  const scrubRelease = (): void => {
    if (!scrub.busy) return;
    scrub.release(Date.now());
    step();
  };

  const seekingTo = (): number | null => (moved === false ? null : (scrub.view()?.target ?? null));

  return { scrubPress, scrubRelease, goTo, scrubbing: () => scrub.busy, seekingTo };
}

/** True when `el` is the player's progress bar, where left and right seek. */
export function onProgressBar(el: Element | null, view: Window, video: HTMLVideoElement | null): el is Element {
  return !!el && (isSeekBar(el, view) || (!!video && tracksPlayback(el, video)));
}
