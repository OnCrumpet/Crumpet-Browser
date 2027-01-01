// Per-site settings the person has chosen: answers to permission questions
// and a zoom adjustment. Pure; the shell reads and writes the file.
import { ASKABLE_NAMES, type SitePermissions } from './permissions';

export interface SiteSettings extends SitePermissions {
  /** Zoom relative to the automatic TV scale: 1 is unchanged. */
  zoom?: number;
  /** The person's own choice for the ad-blocking switch on this site. Absent until they make one. */
  adBlocking?: boolean;
  /** True when the person asked for this site at the width of a desk screen (main/zoom.ts, DESKTOP_VIEWPORT). */
  desktop?: boolean;
  /** False when the person switched this site's profile off: the site is then driven in generic mode, as if there were none. */
  profile?: false;
  /** The person's own choice between Crumpet Browser's controls over this site's videos and the site's (shared/player-bar.ts). Absent until they make one. */
  playerBar?: boolean;
}

/** The sizes "bigger" and "smaller" in a site's menu step through. */
export const ZOOM_STEPS = [0.5, 0.67, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2] as const;

/** The next step up or down from `current`; stays put at either end. */
export function zoomStep(current: number, direction: 1 | -1): number {
  const at = ZOOM_STEPS.reduce(
    (best, step, i) => (Math.abs(step - current) < Math.abs(ZOOM_STEPS[best]! - current) ? i : best),
    0,
  );
  return ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, Math.max(0, at + direction))]!;
}

/**
 * A change to one site's settings. In a private tab (`privately`) it is made
 * to a copy that is the tab's own and is never written down: `kept`, what is
 * saved for every other tab, stays as it was. The first change there starts
 * from what is saved, without the answers to questions, which a private tab
 * neither changes nor needs a copy of. True when `kept` changed and is to be saved.
 */
export function changeSettings(
  kept: Record<string, SiteSettings>,
  privately: Record<string, SiteSettings> | null,
  key: string,
  change: (site: SiteSettings) => void,
): boolean {
  if (privately) {
    const { answers: _saved, ...rest } = kept[key] ?? {};
    const site = privately[key] ?? rest;
    change(site);
    // Kept even when it is empty: put back to the usual here, whatever is saved.
    privately[key] = site;
    return false;
  }
  const site = { ...kept[key] };
  change(site);
  if (Object.keys(site).length) kept[key] = site;
  else delete kept[key];
  return true;
}

const HOST = /^[a-z0-9.[\]:-]{1,253}$/;

/** Validates the saved file. Anything unusable is dropped. */
export function parseSites(raw: unknown): Record<string, SiteSettings> {
  const out: Record<string, SiteSettings> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [host, value] of Object.entries(raw as Record<string, unknown>).slice(0, 5000)) {
    if (!HOST.test(host) || !value || typeof value !== 'object') continue;
    const v = value as Record<string, unknown>;
    const site: SiteSettings = {};
    const answers: NonNullable<SitePermissions['answers']> = {};
    if (v['answers'] && typeof v['answers'] === 'object') {
      for (const name of ASKABLE_NAMES) {
        const answer = (v['answers'] as Record<string, unknown>)[name];
        if (answer === 'granted' || answer === 'denied') answers[name] = answer;
      }
    }
    if (Object.keys(answers).length) site.answers = answers;
    if (typeof v['zoom'] === 'number' && v['zoom'] >= ZOOM_STEPS[0] && v['zoom'] <= ZOOM_STEPS[ZOOM_STEPS.length - 1]!)
      site.zoom = v['zoom'];
    if (typeof v['adBlocking'] === 'boolean') site.adBlocking = v['adBlocking'];
    if (v['desktop'] === true) site.desktop = true;
    if (v['profile'] === false) site.profile = false;
    if (typeof v['playerBar'] === 'boolean') site.playerBar = v['playerBar'];
    if (Object.keys(site).length) out[host] = site;
  }
  return out;
}

/** The sites where the person chose between Crumpet Browser's video controls and the site's own, by name, for Settings. */
export function sitesWithControls(sites: Record<string, SiteSettings>): Array<{ site: string; ours: boolean }> {
  return Object.entries(sites)
    .flatMap(([site, { playerBar }]) => (playerBar === undefined ? [] : [{ site, ours: playerBar }]))
    .sort((a, b) => (a.site < b.site ? -1 : 1));
}
