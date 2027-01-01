// Crumpet Browser's own controls over videos, as the shell sees them
// (docs/PLAYERS.md): whether a page gets them, and what the person chose
// against them, for a video, a site or every site.
import type { WebContents } from 'electron';
import { wantsBar, type HandOver } from '../../shared/player-bar';
import { siteKey, siteName } from '../../shared/address';
import { l } from '../../shared/i18n';
import { wantsTv } from '../../shared/profile';
import type { Core } from './core';
import { framesIn } from './core';

/** What this part adds to the browser for the other parts to use. */
export interface PlayerControlsPart {
  /** Whether a page at this address, in this tab, gets Crumpet Browser's controls over its videos. */
  barAt: (url: string, place?: string) => boolean;
  /** For the menu: whether the page in front has them now, and whether it has played a video. Null where they are never offered. */
  barHere: () => { on: boolean; video: boolean } | null;
  /** The menu's switch: the site's own controls on the site in front, or Crumpet Browser's again. */
  switchBar: () => void;
  /** A site's choice is forgotten (Settings). */
  forgetBar: (site: string) => void;
  /** Every page and frame is told again what it gets, where that has changed. */
  tellBars: () => void;
  /** A layer says the person chose the site's own controls on the bar, or that its player answered nothing. */
  siteControls: (wc: WebContents, how: HandOver | null) => void;
  /** A page has played a video. */
  playedVideo: (wc: WebContents) => void;
}

export function createPlayerControls(core: Core): PlayerControlsPart {
  /** What each page was last told. */
  const told = new WeakMap<WebContents, boolean>();
  /** Pages whose video has the site's own controls, for that video only. */
  const handed = new WeakSet<WebContents>();
  const played = new WeakSet<WebContents>();

  const barAt = (url: string, place?: string): boolean =>
    wantsBar(core.config.playerBar, core.siteSettings(siteKey(url), place));
  const tell = (wc: WebContents, on: boolean): void => {
    told.set(wc, on);
    // Crumpet Browser's again: for the video that has the site's own as well.
    if (on) handed.delete(wc);
    for (const frame of [wc.mainFrame, ...framesIn(wc)]) frame.send('longboard:player-bar', on);
  };
  const tellBars = (): void => {
    for (const [place, view] of core.views) {
      const wc = view.webContents;
      if (!wc || wc.isDestroyed()) continue;
      const on = barAt(wc.getURL(), place);
      if (told.get(wc) !== on) tell(wc, on);
    }
    core.refreshChrome();
  };
  core.eachPage((wc) => {
    wc.on('did-navigate', () => {
      handed.delete(wc);
      played.delete(wc);
      // The page is told as it starts (layer-messages.ts, onBoot).
      told.set(wc, barAt(wc.getURL(), core.placeOf(wc)));
    });
    wc.on('did-navigate-in-page', (_e, _url, isMainFrame) => {
      if (isMainFrame) handed.delete(wc);
    });
  });

  const choose = (on: boolean): void => {
    const key = core.pageSite();
    if (!key) return;
    core.changeSite(key, (site) => {
      // Only a choice that differs from what every site gets is worth keeping.
      if (on === wantsBar(core.config.playerBar, undefined)) delete site.playerBar;
      else site.playerBar = on;
    });
  };
  return {
    barAt,
    barHere: () => {
      const url = core.page.getURL();
      if (!core.pageSite() || wantsTv(core.profileFor(url)?.profile ?? null)) return null;
      return { on: barAt(url, core.partition) && !handed.has(core.page), video: played.has(core.page) };
    },
    switchBar: () => {
      const here = core.surface === 'page' ? core.pageSite() : null;
      if (!here) return;
      const on = barAt(core.page.getURL(), core.partition) && !handed.has(core.page);
      handed.delete(core.page);
      choose(!on);
      tell(core.page, !on);
      tellBars();
    },
    forgetBar: (site) => {
      const kept = core.sites[site];
      if (!Object.hasOwn(core.sites, site) || kept?.playerBar === undefined) return;
      const { playerBar: _gone, ...rest } = kept;
      if (Object.keys(rest).length) core.sites[site] = rest;
      else delete core.sites[site];
      core.saveSites();
      tellBars();
    },
    tellBars,
    siteControls: (wc, how) => {
      if (how === null) {
        handed.delete(wc);
        return;
      }
      handed.add(wc);
      if (wc !== core.page) return;
      if (how === 'site') {
        choose(false);
        const site = siteName(core.page.getURL());
        core.notify(l("{site} keeps its own video controls. The menu brings {app}'s back", { site }));
      } else if (how === 'all') {
        // It is one of the Settings, which the lock keeps shut. This video has the site's own meanwhile.
        core.withPin(l('Enter the PIN to change this on every site'), () => {
          if (!core.deps.settings.set('playerBar', false)) return;
          // A choice for this site that says otherwise would stand in the way of "every site".
          const key = core.pageSite();
          if (key) core.changeSite(key, (s) => delete s.playerBar);
          core.notify(l("Every site keeps its own video controls. Settings brings {app}'s back"));
          tellBars();
        });
      }
      tellBars();
    },
    playedVideo: (wc) => played.add(wc),
  };
}
