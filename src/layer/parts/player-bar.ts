// Crumpet Browser's own controls over a site's video (docs/PLAYERS.md): when
// they are there, what an arrow and OK do on them, and the ways back to the
// site's own controls. What a button does is always asked of the site's
// player (site-player.ts, scrub.ts) or is a press of the site's own button.
import type { Action } from '../../shared/actions';
import {
  BAR_STAYS_MS,
  HAND_OVERS,
  MOST_MISSES,
  QUESTION_STAYS_MS,
  barButtons,
  barMove,
  barPlace,
  sameLength,
  type BarButton,
  type BarPlace,
  type HandOver,
} from '../../shared/player-bar';
import { l } from '../../shared/i18n';
import { hearsMedia } from '../../shared/media-handlers';
import { clock } from '../../shared/scrub';
import { playerScope } from '../player';
import { isSkipName, nameOf, nextButton, subtitlesButton } from '../player-buttons';
import { press } from '../spatial/controls';
import { deepContains } from '../spatial/deep';
import { openDialog } from '../spatial/dialogs';
import type { BarView } from '../ui/player-bar';
import type { LayerCore } from './core';

/** What this part adds for the other parts to use. */
export interface PlayerBarPart {
  /** The bar is what the keys are for, on the screen or not: nothing of the site's is open or has the highlight. */
  barsTurn: () => boolean;
  /** The bar is on the screen. */
  barOpen: () => boolean;
  /** An action while a video is watched: true when the bar has dealt with it. */
  barTakes: (a: Action) => boolean;
  /** Back: puts the question or the bar away. False when neither is there. */
  barBack: () => boolean;
  /** Takes the bar away, whatever is on it. */
  closeBar: () => void;
  /** Draws the bar again, with where the video is now. */
  drawBar: () => void;
  /** Whether the person wants the bar on this site, as the shell knows it. */
  useBar: (on: boolean) => void;
  /** The player did what it was asked. */
  playerAnswered: () => void;
  /** It did not, whichever way it was asked. */
  playerMissed: () => void;
}

/** How often the bar on the screen is drawn again. */
const DRAW_MS = 250;
/** How often the site's own buttons are looked for while the bar is up, and for how long a press waits for one to show. */
const LOOK_MS = 1000;
const SHOWS_MS = 1500;
/** How long the next video has to begin to come. */
const NEXT_MS = 4000;

export function createPlayerBar(core: LayerCore): PlayerBarPart {
  let wanted = core.options.playerBar === true;
  /** The person, or a player that did not answer, has the site's own controls for what plays now. `length`: only while it is that long. */
  let handed: { href: string; video: HTMLVideoElement | null; length: number | null } | null = null;
  let misses = 0;
  let open = false;
  let at: BarPlace = 'play';
  /** Where the highlight was when the video could no longer be skipped through, until a key is pressed. */
  let left: BarPlace | null = null;
  /** The question's answer the highlight is on, while it is open. */
  let asking: number | null = null;
  let lastKeyAt = 0;
  let timer: number | undefined;
  /** The site's own buttons, as last seen. */
  let found: { at: number; next: boolean; subtitles: boolean; skip: HTMLElement | null } = {
    at: -Infinity,
    next: false,
    subtitles: false,
    skip: null,
  };

  const isHanded = (): boolean => {
    if (!handed) return false;
    const v = core.mainVideo();
    if (
      handed.href !== core.view.location.href ||
      (handed.length !== null && v !== null && (v !== handed.video || !sameLength(handed.length, v.duration)))
    ) {
      handed = null;
      core.send({ kind: 'siteControls', for: null });
    }
    return handed !== null;
  };
  /** Something the site opened in front of the video, and not the pop-up the video itself is in (a trailer's). */
  const inFront = (): boolean => {
    const dialog = openDialog(core.doc);
    const v = core.mainVideo();
    return !!dialog && !(v && deepContains(dialog, v));
  };
  /** The bar is what the keys are for: a video fills the screen, and nothing of the site's is open or has the highlight. */
  const applies = (): boolean =>
    wanted &&
    !core.rules.ownRemote &&
    !core.pointerOn &&
    core.inPlayer() &&
    !core.playerInPage() &&
    !isHanded() &&
    !inFront() &&
    !core.onPlayerControl();

  const player = (): Element | null => {
    const v = core.mainVideo();
    return v && playerScope(v, core.playerRoots);
  };
  const seekable = (): boolean => {
    const v = core.mainVideo();
    return !!v && Number.isFinite(v.duration) && v.duration > 0;
  };
  /** The site's own Skip, while it can be pressed: one that is on the screen. */
  const skipButton = (): HTMLElement | null =>
    (core.nav.candidates().find((el) => el instanceof HTMLElement && isSkipName(nameOf(el))) as
      HTMLElement | undefined) ?? null;
  const look = (): void => {
    const now = Date.now();
    if (now - found.at < LOOK_MS) return;
    const within = player();
    found = {
      at: now,
      next: hearsMedia(core.view, 'nexttrack') || (!!within && nextButton(within) !== null),
      subtitles: !!within && subtitlesButton(within) !== null,
      skip: skipButton(),
    };
  };
  const buttons = (): BarButton[] =>
    barButtons({ seekable: seekable(), skip: found.skip !== null, next: found.next, subtitles: found.subtitles });
  const labelOf = (id: BarButton): string => {
    switch (id) {
      case 'back':
        return l('Back 10 seconds');
      case 'forward':
        return l('Forward 10 seconds');
      case 'play':
        return core.mainVideo()?.paused === false ? l('Pause') : l('Play');
      case 'skip':
        return found.skip ? nameOf(found.skip).slice(0, 40) : '';
      case 'next':
        return l('Next video');
      case 'subtitles':
        return l('Subtitles');
      case 'site':
        return l("Site's controls");
    }
  };
  const answers = (): Array<{ label: string; note?: string }> => [
    { label: l('Just for this video') },
    { label: l('Always on this site') },
    { label: l('On every site'), note: l("The menu and Settings bring {app}'s back") },
  ];
  const title = (): string =>
    (core.view.navigator.mediaSession?.metadata?.title || core.doc.title || '').trim().slice(0, 200);

  /** What a screen reader is told: what the highlight is on. Said only when it changes, as the line of a video that plays changes all the time. */
  const sayWhere = (): void => {
    const v = core.mainVideo();
    core.overlay.say(
      asking !== null
        ? (answers()[asking]?.label ?? '')
        : at === 'progress'
          ? `${l('Place in the video')}: ${v ? `${clock(v.currentTime)} / ${clock(v.duration)}` : ''}`
          : labelOf(at),
    );
  };

  const drawBar = (): void => {
    if (!open) return;
    const v = core.mainVideo();
    if (!v) return;
    look();
    const row = buttons();
    // A page that puts a new video in place has none for a moment. The highlight is
    // on Play meanwhile, and then back where it was.
    if (seekable() && left) {
      at = left;
      left = null;
      if (asking === null) sayWhere();
    }
    const was = at;
    at = barPlace(at, row, seekable());
    if (!seekable() && (was === 'back' || was === 'forward' || was === 'progress')) left = was;
    // While skipping, where the video is being taken rather than where it still is.
    const now = core.seekingTo() ?? v.currentTime;
    const view: BarView = {
      title: title(),
      place: seekable() ? { at: clock(now), length: clock(v.duration), share: now / v.duration } : null,
      buttons: row.map((id) => ({ id, label: labelOf(id) })),
      playing: !v.paused,
      at,
      question: asking === null ? null : { title: l("Use the site's own controls"), answers: answers(), at: asking },
    };
    core.overlay.playerBar(view);
  };
  /** The wait for a button of the site's to show (showSites). A new key ends it: what was asked for is no longer wanted. */
  let showing: number | undefined;
  const stopShowing = (): void => {
    core.view.clearInterval(showing);
    showing = undefined;
  };
  const closeBar = (): void => {
    stopShowing();
    if (!open) return;
    open = false;
    asking = null;
    core.view.clearInterval(timer);
    core.overlay.playerBar(null);
    core.overlay.say('');
  };
  const tick = (): void => {
    if (!applies()) return closeBar();
    const stays = asking === null ? BAR_STAYS_MS : QUESTION_STAYS_MS;
    if (core.mainVideo()?.paused === false && Date.now() - lastKeyAt > stays) return closeBar();
    drawBar();
  };
  const openBar = (): void => {
    open = true;
    at = 'play';
    left = null;
    asking = null;
    lastKeyAt = Date.now();
    found.at = -Infinity;
    core.overlay.track(null);
    drawBar();
    sayWhere();
    core.view.clearInterval(timer);
    timer = core.view.setInterval(tick, DRAW_MS);
    // Some players make their buttons only once the pointer has moved: asked
    // for when none was found, so that Next and Subtitles can be offered.
    if (!found.next && !found.subtitles) {
      core.ignorePointerUntil = Date.now() + 500;
      core.send({ kind: 'revealControls' });
    }
  };

  /** Shows the site's controls with the highlight on one of them: the one `find` gives, or else the site's play button. */
  const showSites = (find?: () => HTMLElement | null, then?: () => void): void => {
    closeBar();
    if (!find) {
      core.moveInPlayer('up');
      return;
    }
    core.lastControlKeyAt = Date.now();
    core.ignorePointerUntil = Date.now() + 500;
    core.send({ kind: 'revealControls' });
    const until = Date.now() + SHOWS_MS;
    showing = core.view.setInterval(() => {
      const el = core.inPlayer() ? find() : null;
      const shown = !!el && core.nav.candidates().includes(el);
      if (shown) core.nav.focus(el);
      else if (core.inPlayer() && Date.now() < until) return;
      stopShowing();
      if (shown) then?.();
      else if (el) press(el);
    }, 100);
  };
  const handOver = (how: HandOver): void => {
    handed = { href: core.view.location.href, video: core.mainVideo(), length: null };
    core.send({ kind: 'siteControls', for: how });
    showSites();
  };

  /** Whether the next video came: another address, or something else in the video. Said when not (docs/PLAYERS.md, rule 4). */
  const seeNext = (v: HTMLVideoElement | null): void => {
    if (!v) return;
    const { href } = core.view.location;
    const { currentSrc, duration } = v;
    let changed = false;
    const hear = (): void => {
      changed = true;
    };
    const kinds = ['emptied', 'loadstart', 'durationchange'];
    for (const kind of kinds) v.addEventListener(kind, hear);
    core.view.setTimeout(() => {
      for (const kind of kinds) v.removeEventListener(kind, hear);
      const same = v.isConnected && v === core.mainVideo() && v.currentSrc === currentSrc && v.duration === duration;
      if (!changed && same && core.view.location.href === href)
        core.overlay.toast(l('The next video did not come: this player did not answer'));
    }, NEXT_MS);
  };

  const act = (id: BarButton): void => {
    switch (id) {
      case 'play':
        core.playPause();
        break;
      case 'back':
      case 'forward':
        core.scrubPress(id === 'back' ? -1 : 1, false);
        break;
      case 'skip':
        // The site's own button, which it shows when it lets something be skipped (Hard rule 5).
        {
          // Looked for again now: one the site has taken away since is not pressed.
          const now = skipButton();
          if (now && found.skip && nameOf(now) === nameOf(found.skip)) press(now);
        }
        found.at = -Infinity;
        at = 'play';
        break;
      case 'next': {
        const v = core.mainVideo();
        const within = player();
        const own = within && nextButton(within);
        // Its button first: a press of that is what the site expects most.
        if (own) press(own);
        else core.askPlayer('nexttrack');
        seeNext(v);
        break;
      }
      case 'subtitles':
        // The site's own list, with the highlight in it: what each site offers there differs too much to be drawn again here.
        showSites(
          () => {
            const within = player();
            return within && subtitlesButton(within);
          },
          () => core.dispatch({ type: 'select' }),
        );
        break;
      case 'site':
        asking = 0;
        break;
    }
  };

  const move = (dir: 'up' | 'down' | 'left' | 'right'): void => {
    if (asking !== null) {
      const to = asking + (dir === 'down' ? 1 : dir === 'up' ? -1 : 0);
      asking = Math.min(HAND_OVERS.length - 1, Math.max(0, to));
      return;
    }
    const to = barMove(at, dir, buttons(), seekable());
    if (to === 'seek') core.scrubPress(dir === 'left' ? -1 : 1, core.keyRepeat);
    else if (to) at = to;
  };

  const barTakes = (a: Action): boolean => {
    const waited = showing !== undefined;
    stopShowing();
    // Back while the site's button is waited for takes that back, and nothing more.
    if (waited && a.type === 'back') return true;
    if (!applies()) {
      closeBar();
      return false;
    }
    if (!open) {
      if (a.type !== 'move') return false;
      if (a.dir === 'left' || a.dir === 'right') core.scrubPress(a.dir === 'left' ? -1 : 1, core.keyRepeat);
      // (Held, the key that opened the bar would go on along it.)
      else if (!core.keyRepeat) openBar();
      return true;
    }
    lastKeyAt = Date.now();
    left = null;
    const was = `${at} ${asking}`;
    switch (a.type) {
      case 'move':
        if (core.keyRepeat && (a.dir === 'up' || a.dir === 'down')) return true;
        move(a.dir);
        break;
      case 'select':
        if (core.keyRepeat) return true;
        core.overlay.feedback('press');
        if (asking !== null) {
          handOver(HAND_OVERS[asking]!);
          return true;
        }
        if (at === 'progress') core.playPause();
        else act(at);
        break;
      case 'playPause':
      case 'seek':
      case 'back':
        return false;
      default:
        // The menu, search, the pointer: what they open is in front now.
        closeBar();
        return false;
    }
    drawBar();
    if (open && `${at} ${asking}` !== was) sayWhere();
    return true;
  };
  const barBack = (): boolean => {
    if (!open) return false;
    if (asking !== null) {
      asking = null;
      lastKeyAt = Date.now();
      drawBar();
      sayWhere();
    } else closeBar();
    return true;
  };
  // The engine ends full screen on a keyboard's Escape by itself, and the page
  // never hears that key: the bar goes with it, as one press would leave it.
  core.doc.addEventListener('fullscreenchange', closeBar);
  // What plays or stops shows on the bar at once, not at its next look round.
  for (const type of ['play', 'pause', 'seeked', 'durationchange'])
    core.doc.addEventListener(
      type,
      () => {
        if (!open) return;
        drawBar();
        if (at === 'play' && asking === null) sayWhere();
      },
      true,
    );

  return {
    barsTurn: applies,
    barOpen: () => open,
    barTakes,
    barBack,
    closeBar,
    drawBar,
    useBar: (on) => {
      wanted = on;
      // Chosen again in the menu, it is for this video too.
      if (on) handed = null;
      misses = 0;
      if (!on) closeBar();
    },
    playerAnswered: () => {
      misses = 0;
    },
    playerMissed: () => {
      if (!applies()) return;
      if (++misses < MOST_MISSES) return;
      misses = 0;
      handed = {
        href: core.view.location.href,
        video: core.mainVideo(),
        length: core.mainVideo()?.duration ?? NaN,
      };
      core.send({ kind: 'siteControls', for: 'video' });
      core.overlay.toast(l("This player does not answer {app}'s controls: here are the site's own"), 6000);
      showSites();
    },
  };
}
