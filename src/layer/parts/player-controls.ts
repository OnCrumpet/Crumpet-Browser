// A playing video: showing the player's controls and moving among them.
import type { Direction } from '../../shared/actions';
import { pageVideo, panelAt, playControl, restingPoint } from '../player';
import { isPlayName, nameOf } from '../player-buttons';
import { isSidewaysSlider } from '../spatial/controls';
import { deepActiveElement } from '../spatial/deep';
import { openDialog } from '../spatial/dialogs';
import type { LayerCore } from './core';
import { isTextEntry } from './core';
import { onProgressBar } from './scrub';

/** What this part adds for the other parts to use. */
export interface PlayerControlsPart {
  /** Until this time (milliseconds), a mouse movement is the shell's own nudge and not a person reaching for a mouse. */
  ignorePointerUntil: number;
  /** The watch for the player's controls to appear, after they were asked for. */
  controlsTimer: number | undefined;
  /** When a key was last pressed on the player's controls, in milliseconds. */
  lastControlKeyAt: number;
  /** The timer that keeps the controls up while the highlight is on one. */
  keepAlive: number;
  /** The player control OK was last pressed on: a panel that opens from it is its own, and stays open while the highlight is on it. */
  pressedControl: Element | null;
  /** When that was, in milliseconds. */
  pressedControlAt: number;
  /** An arrow while a video is being watched: brings the controls up and moves among them. */
  moveInPlayer: (dir: Direction) => void;
}

export function createPlayerControls(
  core: LayerCore,
): Omit<
  PlayerControlsPart,
  'ignorePointerUntil' | 'controlsTimer' | 'lastControlKeyAt' | 'pressedControl' | 'pressedControlAt'
> {
  // Up or down in the player: show the site's controls (they appear when the
  // pointer moves) and put focus on the nearest one in that direction.
  core.ignorePointerUntil = 0;
  core.controlsTimer = undefined;
  core.pressedControl = null;
  core.pressedControlAt = 0;
  // The pointer is moved in the middle of the screen, where nothing usually
  // is. A panel the player opens there (its list of audio and subtitle
  // languages) stays open while the pointer is over it, as it would for a
  // mouse resting on it. So the pointer goes there only while the highlight
  // is in that panel or on the control that opened it; anywhere else it
  // rests on the picture, clear of the panel, which can then close. (A
  // film service's panel stayed open with the highlight gone to the other
  // controls, Andrew, 2026-12-08: the pointer was put back on it each
  // second.) In the panel, the pointer follows the highlight.
  const revealControls = (): void => {
    core.ignorePointerUntil = Date.now() + 500;
    const w = core.view.innerWidth;
    const h = core.view.innerHeight;
    const panel = panelAt(core.doc, core.view, w / 2, h / 2);
    const f = core.nav.focused;
    if (!panel || (f && f === core.pressedControl)) {
      core.send({ kind: 'revealControls' });
      return;
    }
    if (f && panel.contains(f)) {
      const r = f.getBoundingClientRect();
      core.send({ kind: 'revealControls', at: { x: r.left + Math.min(r.width / 3, 40), y: (r.top + r.bottom) / 2 } });
      return;
    }
    const rest = restingPoint(w, h, (x, y) => panelAt(core.doc, core.view, x, y) !== null);
    core.send({ kind: 'revealControls', ...(rest ? { at: rest } : {}) });
  };
  // The site hides its controls soon after the pointer stops (under two
  // seconds on the live site; a movement every second holds them). While the
  // user is on one, keep them up, so focus does not vanish mid-thought; give
  // up after a while without a key so the picture is not covered forever.
  const CONTROLS_LINGER_MS = 20_000;
  core.lastControlKeyAt = 0;
  /**
   * True for what lies over the picture. What is beside it may count as the
   * player's too (a chat, in a box with no size of its own round both), but
   * covers nothing, and the highlight stays on it.
   */
  const overPicture = (el: Element): boolean => {
    const p = core.mainVideo()?.getBoundingClientRect();
    if (!p) return false;
    const r = el.getBoundingClientRect();
    const x = (r.left + r.right) / 2;
    const y = (r.top + r.bottom) / 2;
    return x >= p.left && x <= p.right && y >= p.top && y <= p.bottom;
  };
  /** The control the highlight was last seen on, until its cursor has been let go. */
  let lastOn: Element | null = null;
  /** When the highlight was first seen there. It may have come from the page beside the player, by a key that was none of the player's. */
  let cameAt = 0;
  const keepAlive = core.view.setInterval(() => {
    if (core.doc.hidden) return;
    const on = core.onPlayerControl();
    if (on && core.nav.focused !== lastOn) {
      lastOn = core.nav.focused;
      cameAt = Date.now();
    }
    if (on && Date.now() - Math.max(core.lastControlKeyAt, cameAt) < CONTROLS_LINGER_MS) {
      revealControls();
      return;
    }
    // Long enough without a key while the video plays: the highlight goes as
    // well, since a player may keep its controls up for as long as one has
    // the page's cursor. An open list, menu, panel or question keeps it:
    // there is something to choose.
    if (core.mainVideo()?.paused !== false || core.listOpen() || openDialog(core.doc)) return;
    const f = core.nav.focused;
    if (on && f) {
      if (core.inOpenPanel(f) || isTextEntry(f) || core.oskOpen || !overPicture(f)) return;
      core.nav.clear();
    }
    core.leaveControl(lastOn);
    lastOn = null;
  }, 1000);
  // A control that filled the screen has done what it was pressed for: what
  // is wanted now is the picture, with nothing over it. The player may have
  // put another button in its place by now; the highlight does not go to that.
  let filledBy: Element | null = null;
  core.doc.addEventListener('fullscreenchange', () => {
    if (!core.doc.fullscreenElement) {
      // Back to where it was, unless the picture has the ring (page.ts).
      const back = filledBy;
      filledBy = null;
      // (In a frame, leaving full screen may be leaving the frame: the page round it has the highlight then.)
      if (core.frame || !back?.isConnected || core.nav.focused || core.pointerOn || core.playerInPage()) return;
      // The controls have to come up first: a hidden one does not keep the highlight.
      const since = Date.now();
      core.lastControlKeyAt = since;
      revealControls();
      let tries = 0;
      core.view.clearInterval(core.controlsTimer);
      core.controlsTimer = core.view.setInterval(() => {
        // (A key meanwhile: whoever pressed it has gone on.)
        const over = ++tries >= 15 || !!core.nav.focused || core.lastControlKeyAt !== since || !back.isConnected;
        if (over || !!core.doc.fullscreenElement || (core.nav.shows(back, core.view) && core.nav.focus(back)))
          core.view.clearInterval(core.controlsTimer);
      }, 100);
      return;
    }
    const pressed = core.pressedControl;
    const sincePress = Date.now() - core.pressedControlAt;
    // (An arrow since the press: the highlight is wanted where it is.)
    if (!pressed || sincePress > 3000 || core.lastControlKeyAt > core.pressedControlAt + 5 || !core.inPlayer()) return;
    filledBy = pressed;
    core.view.clearTimeout(core.refocusTimer);
    const left = core.nav.focused ?? pressed;
    core.nav.clear();
    core.expectCursor();
    core.leaveControl(left);
  });
  const moveInPlayer = (dir: Direction): void => {
    core.lastControlKeyAt = Date.now();
    revealControls();
    if (core.onPlayerControl()) {
      // On the progress bar, left and right seek, as on the picture: with
      // the indicator, and the site asked once the person stops. Nothing
      // lies beside a bar that spans the screen.
      const f = core.nav.focused;
      if ((dir === 'left' || dir === 'right') && onProgressBar(f, core.view, core.mainVideo())) {
        core.scrubPress(dir === 'left' ? -1 : 1, core.keyRepeat, f);
        return;
      }
      // Any other slider that lies sideways (a volume track) takes them as the keys they are.
      if (f && (dir === 'left' || dir === 'right') && isSidewaysSlider(f) && deepActiveElement(core.doc) === f) {
        core.pressKey(dir === 'left' ? 'seekBack' : 'seekForward');
        return;
      }
      if (core.nav.move(dir)) return;
      // At the top or bottom of a player that is part of a longer page, up
      // and down go on into the page: for this one move everything is in reach.
      if ((dir === 'up' || dir === 'down') && core.playerInPage()) {
        // What comes next may be more than a screen away. A page being read
        // is scrolled toward something that far, a step at a time; out of a
        // player the highlight goes straight to it.
        const from = core.nav.focused;
        core.leavingPlayer = true;
        let out: boolean;
        try {
          out = core.nav.move(dir, true);
        } finally {
          core.leavingPlayer = false;
        }
        if (out && core.nav.focused !== from) return;
      }
      core.overlay.feedback(dir);
      return;
    }
    // The controls are created and faded in after the pointer moves; wait for them.
    let tries = 0;
    core.view.clearInterval(core.controlsTimer);
    core.controlsTimer = core.view.setInterval(() => {
      // Up brings the controls up with the highlight on the play button;
      // the nearest thing above the middle is the player's Close. Down goes
      // to what is below the middle, the progress bar first where there is one.
      // A player in a longer page is measured by its picture, not the window.
      const all = core.inPlayer() ? core.nav.candidates() : [];
      const inPage = core.playerInPage() ? pageVideo(core.doc)?.getBoundingClientRect() : undefined;
      const picture = inPage ?? { left: 0, top: 0, right: core.view.innerWidth, bottom: core.view.innerHeight };
      const play = dir === 'up' ? playControl(all, core.view, picture) : null;
      // The play button may fade in after what is always shown (a streaming
      // site's row of add-on icons beside its picture): Up waits for it a
      // little before going to whatever is nearest.
      // (Or what stands lowest at the left. On a video site that is a link to
      // another video, until its controls have faded in.)
      const waitForPlay = dir === 'up' && !(play && isPlayName(nameOf(play))) && tries < 6;
      const done =
        !core.inPlayer() ||
        (all.length > 0 &&
          !waitForPlay &&
          (play
            ? core.nav.focus(play)
            : core.nav.moveFrom(
                { x: (picture.left + picture.right) / 2, y: (picture.top + picture.bottom) / 2 },
                dir,
              )));
      if (done || ++tries >= 15) core.view.clearInterval(core.controlsTimer);
    }, 100);
  };
  return { keepAlive, moveInPlayer };
}
