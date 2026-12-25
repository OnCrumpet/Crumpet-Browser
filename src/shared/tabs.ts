// The tabs that were open when Crumpet Browser closed, so they can be offered again
// at the next start. Kept on this machine only, in tabs.json, and only while
// the "keep tabs" setting is on. A private tab is never written down. Pure,
// so the rules are unit-tested; the shell reads and writes the file.

/** One tab as it is written down: where it was, and what the page called itself. */
export interface KeptTab {
  url: string;
  title: string;
  /** Where its video was, when it was part-way through one (`worthKeeping`). */
  video?: VideoPlace;
  /** The tab that was in front: Home offers it first at the next start. */
  front?: true;
}

/** How far a video had got, in seconds, and how long it is: the length is how the same video is known again. */
export interface VideoPlace {
  at: number;
  length: number;
}

/** Closer to either end than this, a video has not been begun or is over: nothing is lost by starting it again. */
const EDGE_SECONDS = 10;
/**
 * Shorter than this, a video is begun again without loss, and many of them are
 * advertisements: a place in one is never kept, so that none is ever skipped in.
 */
const SHORTEST = 120;
/** The longest a video can say it is and be believed: a week. */
const LONGEST = 7 * 24 * 60 * 60;

/** The place in a video, whole seconds, or null when there is none worth coming back to. */
export function worthKeeping(at: unknown, length: unknown): VideoPlace | null {
  if (typeof at !== 'number' || typeof length !== 'number' || !Number.isFinite(at) || !Number.isFinite(length))
    return null;
  if (length < SHORTEST || length > LONGEST || at < EDGE_SECONDS || at > length - EDGE_SECONDS) return null;
  return { at: Math.floor(at), length: Math.round(length) };
}

/** Whether a video that is `length` seconds long is the one a place was kept for. An advertisement before it is not. */
export const isSameVideo = (kept: VideoPlace, length: number): boolean => Math.abs(length - kept.length) <= 2;

/**
 * The place to keep after a page has said where a video of its is, given the
 * one kept for that page till now. A shorter video than the one a place is
 * kept for is an advertisement in it, or a trailer: it changes nothing.
 */
export function nextPlace(had: VideoPlace | undefined, at: unknown, length: unknown): VideoPlace | null {
  if (had && (typeof length !== 'number' || !Number.isFinite(length))) return had;
  if (had && !isSameVideo(had, length as number) && (length as number) < had.length) return had;
  return worthKeeping(at, length);
}

/** A tab from the last run goes behind the one Crumpet Browser starts in, so one fewer than the most that can be open. */
export const MAX_KEPT_TABS = 7;

const clean = (text: unknown, max: number): string =>
  typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, max) : '';
const isWeb = (url: unknown): url is string =>
  typeof url === 'string' && url.length <= 2000 && /^https?:\/\//i.test(url);

/** What to write down for the tabs that are open: web pages only, in order, no more than can be offered again. */
export function tabsToKeep(open: readonly KeptTab[]): { tabs: KeptTab[] } {
  const web = open.filter((tab) => isWeb(tab.url));
  const kept = web.slice(0, MAX_KEPT_TABS);
  // The one that was in front is always among them.
  const front = web.find((tab) => tab.front);
  if (front && !kept.includes(front)) kept[kept.length - 1] = front;
  return {
    tabs: kept.map((tab) => ({
      url: tab.url,
      title: clean(tab.title, 120),
      ...(tab.video ? { video: tab.video } : {}),
      ...(tab === front ? { front: true as const } : {}),
    })),
  };
}

/** Validates the saved file. Anything unusable is dropped, never thrown on. */
export function parseTabs(raw: unknown): KeptTab[] {
  const list = raw && typeof raw === 'object' ? (raw as Record<string, unknown>)['tabs'] : null;
  if (!Array.isArray(list)) return [];
  const out: KeptTab[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const tab = item as Record<string, unknown>;
    if (!isWeb(tab['url'])) continue;
    const at = tab['video'] as Record<string, unknown> | null | undefined;
    const video = at && typeof at === 'object' ? worthKeeping(at['at'], at['length']) : null;
    out.push({
      url: tab['url'],
      title: clean(tab['title'], 120),
      ...(video ? { video } : {}),
      ...(tab['front'] === true && !out.some((o) => o.front) ? { front: true as const } : {}),
    });
    if (out.length >= MAX_KEPT_TABS) break;
  }
  return out;
}

/** Whether tabs are kept at all: not when the person turned it off, nor when everything is cleared at closing. */
export function keepsTabs(config: { keepTabs?: boolean; clearOnExit?: boolean }): boolean {
  return config.keepTabs !== false && config.clearOnExit !== true;
}

/** A tab as the shell knows it when an app is opened: its place, its address, and whether it is one kept from the last run and not yet loaded. */
export interface TabSeen {
  place: string;
  url: string;
  waiting: boolean;
}

/**
 * Where an app opens, given the tabs there are: an app has one tab, not
 * one more each time it is started. `use` is a loaded tab that already
 * shows the app (the one in front if it does, else the first), or null
 * when none does and the app loads afresh. `drop` is every tab of the
 * app's kept from the last run and not loaded: each was the app as it was
 * left, and opening the app is what takes its place. Loaded tabs are never
 * dropped: what is in them is the person's.
 */
export function tabForApp(
  tabs: readonly TabSeen[],
  isApps: (url: string) => boolean,
  front: string,
): { use: string | null; drop: string[] } {
  const mine = tabs.filter((t) => isApps(t.url));
  const loaded = mine.filter((t) => !t.waiting);
  return {
    use: (loaded.find((t) => t.place === front) ?? loaded[0])?.place ?? null,
    drop: mine.filter((t) => t.waiting).map((t) => t.place),
  };
}
