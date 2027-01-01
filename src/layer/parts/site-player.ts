// Asking the site's player for something, and seeing whether it did it. The
// video itself is never touched (shared/player-keys.ts says why): the site is
// asked, one way after another, in the order that has gone wrong least on
// live sites (docs/PLAYERS.md): what its player told the browser it can do,
// its own keys, its own button, a click on its picture.
import { askMedia, hearsMedia, type MediaAction } from '../../shared/media-handlers';
import { l } from '../../shared/i18n';
import { sameLength } from '../../shared/player-bar';
import { playerScope } from '../player';
import { playButton } from '../player-buttons';
import { press } from '../spatial/controls';
import type { LayerCore } from './core';

/** What this part adds for the other parts to use. */
export interface SitePlayerPart {
  /** Plays or pauses the video being watched. */
  playPause: () => void;
  /** Asks by what the site told the browser its player can do. False when it told of no such thing, or has been seen not to do it. */
  askPlayer: (action: MediaAction, seconds?: number) => boolean;
  /** The player took no notice of `askPlayer`: it is not asked for that again, for as long as what plays is as long as it is now. */
  deafToAsking: (action: MediaAction) => void;
}

/** How long each way of asking has to be answered before the next is tried. */
const ANSWER_MS = 600;
/** The same for what the site told the browser: some take a while, and a key after it would undo it. */
const ASKED_MS = 1000;

export function createSitePlayer(core: LayerCore): SitePlayerPart {
  let deaf: { video: HTMLVideoElement | null; length: number; to: Set<MediaAction> } | null = null;
  const isDeaf = (action: MediaAction): boolean => {
    const v = core.mainVideo();
    if (deaf && (deaf.video !== v || !sameLength(deaf.length, v?.duration ?? NaN))) deaf = null;
    return deaf?.to.has(action) === true;
  };
  const askPlayer = (action: MediaAction, seconds?: number): boolean =>
    !isDeaf(action) && askMedia(core.view, action, seconds);
  const deafToAsking = (action: MediaAction): void => {
    isDeaf(action);
    const v = core.mainVideo();
    deaf ??= { video: v, length: v?.duration ?? NaN, to: new Set() };
    deaf.to.add(action);
  };

  /**
   * A press that has not been answered yet. Another one meanwhile is for the
   * same thing, and starts nothing: whoever keeps pressing at a player that does
   * not answer must still get to the end of the ways, and to the site's controls.
   */
  let waiting = false;
  const playPause = (): void => {
    if (waiting) return;
    const v = core.mainVideo();
    if (!v) {
      core.pressPlayerKey('playPause');
      return;
    }
    const was = v.paused;
    waiting = true;
    let heard = false;
    const hear = (): void => {
      heard = true;
      // From here on a press is a new one.
      waiting = false;
    };
    for (const type of ['play', 'pause'] as const) v.addEventListener(type, hear);
    const done = (): void => {
      if (!heard) waiting = false;
      for (const type of ['play', 'pause'] as const) v.removeEventListener(type, hear);
    };
    const action = was ? 'play' : 'pause';
    const ways: Array<() => void> = [];
    const asks = !isDeaf(action) && hearsMedia(core.view, action);
    if (asks) ways.push(() => void askMedia(core.view, action));
    ways.push(() => core.pressPlayerKey('playPause'));
    // Its own button, which most players keep in the page while it is out of sight.
    // (Seen on a live channel's site, which answers no key with nothing highlighted.)
    const own = playButton(playerScope(v, core.playerRoots));
    if (own) ways.push(() => press(own));
    // A player may not answer its keys until it has been clicked (seen on an
    // open-source player a video site embeds, and on a sports network's live
    // player: their shortcuts work only once the player has "focus", which a
    // click gives). So what nothing else changed is followed by one ordinary
    // click on the picture, which every player takes as play or pause. Not
    // on a site with a profile, which names its player's own key.
    if (core.frame || core.rules.generic)
      ways.push(() => {
        if (core.onPlayerControl()) return;
        const box = v.getBoundingClientRect();
        core.ignorePointerUntil = Date.now() + 500;
        core.send({
          kind: 'pictureClick',
          x: (Math.max(box.left, 0) + Math.min(box.right, core.view.innerWidth)) / 2,
          y: (Math.max(box.top, 0) + Math.min(box.bottom, core.view.innerHeight)) / 2,
        });
      });
    const go = (way: number): void => {
      // (Some put the page's cursor on their own button for that, and keep their controls up with it.)
      core.expectCursor();
      ways[way]!();
      core.view.setTimeout(
        () => {
          // Whether it changed is only looked at; the video is not touched.
          if (heard || !v.isConnected || v.paused !== was) {
            done();
            // Another way did it: not asked the first way again, which would cost a moment each time.
            if (asks && way > 0) core.deafToAsking(action);
            core.playerAnswered();
          }
          // (Another video has taken its place, an advertisement's film: the press was not for that.)
          else if (!core.inPlayer() || core.mainVideo() !== v) done();
          else if (way + 1 < ways.length) go(way + 1);
          else {
            done();
            core.overlay.toast(l('This player did not answer the remote'));
            core.playerMissed();
          }
        },
        way === 0 && asks ? ASKED_MS : ANSWER_MS,
      );
    };
    go(0);
  };
  return { playPause, askPlayer, deafToAsking };
}
