// The ad-blocking request filter (Hard rule 5). This is the only
// module that may touch a website's requests, and all it ever does is refuse
// one: it never redirects a request, changes a header, puts anything into a
// page or hides anything on one. The shell asks, before each refusal, whether
// blocking is on for the site in front (shared/adblock.ts).
//
// The filter lists are public ones, fetched at run time and never part of
// the repository or a package (Hard rule 1). Fetching them is the second of
// Crumpet Browser's two background requests (Hard rule 12): the whole list, from
// its publisher, with no cookies and nothing about the sites visited.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { FiltersEngine, Request } from '@ghostery/adblocker';
import { LISTS_KEPT_MS, listsDue, looksLikeFilterList, MATCHED_LENGTH, withoutReasons } from '../shared/adblock';
import { readJson, writeJson } from './store';

/** The most one fetched list may weigh; a bigger answer is not taken. */
const MAX_LIST_BYTES = 30_000_000;

/**
 * Network filters only. Everything that would change a page or a response
 * is left out when the lists are read: cosmetic (hiding) filters, scriptlets,
 * HTML filtering, and filters that add security-policy headers.
 */
const ENGINE_OPTIONS = {
  loadNetworkFilters: true,
  loadExceptionFilters: true,
  loadCosmeticFilters: false,
  loadGenericCosmeticsFilters: false,
  loadExtendedSelectors: false,
  loadCSPFilters: false,
  loadPreprocessors: false,
  enableHtmlFiltering: false,
  enableMutationObserver: false,
  enablePushInjectionsOnNavigationEvents: false,
} as const;

/** The kinds of request the shell reports. */
export type RequestKind =
  | 'mainFrame'
  | 'subFrame'
  | 'stylesheet'
  | 'script'
  | 'image'
  | 'font'
  | 'object'
  | 'xhr'
  | 'ping'
  | 'cspReport'
  | 'media'
  | 'webSocket'
  | 'other';

/** Written before each list in lists.txt, with its address: what a list had is found again when it cannot be fetched. */
const LIST_FROM = '! Crumpet Browser took this from ';

/** The lists of a lists.txt by their addresses. Empty for one written by 0.6.1 or before, which does not say. */
function listsIn(all: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const part of `\n${all}`.split(`\n${LIST_FROM}`).slice(1)) {
    const end = part.indexOf('\n');
    if (end > 0) found.set(part.slice(0, end), part.slice(end + 1));
  }
  return found;
}

/** A set of filters read from list text. */
export class FilterSet {
  private constructor(private readonly engine: FiltersEngine) {}

  static parse(text: string): FilterSet {
    return new FilterSet(FiltersEngine.parse(withoutReasons(text), ENGINE_OPTIONS));
  }

  /** From `save()`. Throws when the bytes are from another version of the engine. */
  static load(bytes: Uint8Array): FilterSet {
    return new FilterSet(FiltersEngine.deserialize(bytes));
  }

  save(): Uint8Array {
    return this.engine.serialize();
  }

  /**
   * True when the lists say this request should be refused. `pageUrl` is the
   * page in front, which the request is for. The page the person asked for
   * is never refused. A filter that would swap the response for a stand-in
   * is treated as a plain refusal: nothing is ever served in a site's place.
   */
  refuses(url: string, pageUrl: string, kind: RequestKind): boolean {
    if (kind === 'mainFrame') return false;
    return this.names(url, pageUrl, kind);
  }

  private names(url: string, sourceUrl: string, type: RequestKind): boolean {
    try {
      // Only the start of a long address is looked at (MATCHED_LENGTH says why).
      const request = Request.fromRawDetails({
        url: url.slice(0, MATCHED_LENGTH),
        sourceUrl: sourceUrl.slice(0, MATCHED_LENGTH),
        type,
      });
      return this.engine.match(request).match === true;
    } catch {
      return false;
    }
  }

  /**
   * True when the lists name this address as a page: used for the warning
   * before a site on a list of harmful sites (shared/harmful.ts), which is
   * asked about the page the person is opening and nothing else.
   */
  listsPage(url: string): boolean {
    return this.names(url, url, 'mainFrame');
  }
}

/**
 * Reads list text on a thread of its own (filter-worker.ts) and gives back
 * what `save()` would. A long list takes seconds, and the shell has every
 * press of the remote to pass on meanwhile.
 */
export function readAside(text: string, program = join(__dirname, 'filter-worker.js')): Promise<Uint8Array> {
  return new Promise((done, failed) => {
    const worker = new Worker(program, { workerData: text });
    worker.once('message', done);
    worker.once('error', failed);
    worker.once('exit', () => failed(new Error('it ended without an answer')));
  });
}

/** To a temporary name first: the program may be closed part way, and half a file must not take the old one's place. */
async function writeWhole(file: string, what: string | Uint8Array): Promise<void> {
  await writeFile(`${file}.tmp`, what);
  await rename(`${file}.tmp`, file);
}

/** What the store needs from outside, so the unit tests can stand in for the clock and the network. */
export interface FilterStoreDeps {
  /** Where the lists and the prepared filters are kept. */
  folder: string;
  lists: readonly string[];
  /** Fetches an address and returns its bytes, or throws. */
  fetchBytes: (url: string, maxBytes: number) => Promise<Buffer>;
  now: () => number;
  note: (line: string) => void;
  /** What the lists are for, in the lines written to the terminal. "ad blocking" without it. */
  label?: string;
  /** How long a fetched copy is used before it is fetched again. Four days without it. */
  keptMs?: number;
  /** Turns list text into prepared filters, as `save()` gives them. On a thread of its own without it. */
  read?: (text: string) => Promise<Uint8Array>;
}

/** The filters on this machine: read from disk at start, fetched again when old. */
export class FilterStore {
  private set: FilterSet | null = null;
  /** How many refreshes have been asked for, and which of them the filters in use are from. */
  private asked = 0;
  private from = 0;
  /** The reading and writing of lists now going on. One at a time. */
  private busy: Promise<unknown> = Promise.resolve();

  constructor(private readonly deps: FilterStoreDeps) {}

  /** The filters, or null when none have been downloaded yet. */
  get filters(): FilterSet | null {
    return this.set;
  }

  /** When the lists were last fetched, or null when they never were. */
  get fetchedAt(): number | null {
    const at = (readJson(join(this.deps.folder, 'state.json')) as { fetchedAt?: unknown } | undefined)?.fetchedAt;
    return typeof at === 'number' && Number.isFinite(at) ? at : null;
  }

  /** Reads what an earlier run left. Never throws. */
  load(): void {
    const { folder, note, label = 'ad blocking' } = this.deps;
    try {
      this.set = FilterSet.load(readFileSync(join(folder, 'filters.bin')));
      return;
    } catch {
      // none yet, or written by another version of the engine: read the lists again
    }
    try {
      this.set = FilterSet.parse(readFileSync(join(folder, 'lists.txt'), 'utf8'));
      writeFileSync(join(folder, 'filters.bin'), this.set.save());
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT')
        note(`${label}: the saved lists could not be read (${String(err).slice(0, 120)})`);
    }
  }

  /**
   * Fetches the lists if the copy on disk is old (or `force`). Returns true
   * when new filters are in use. A list that fails keeps what it had, and the
   * others are taken: one that grew too big once left a new copy without any.
   * Then all are asked for again after a quarter of the time.
   *
   * Nothing waits for the reading and writing any more, so another refresh
   * can be asked for meanwhile (the person changes the lists). They fetch side
   * by side, and read and write one after the other, so that their files are
   * never mixed; what was asked for last is what is kept, whichever list
   * arrives first.
   */
  async refresh(force = false): Promise<boolean> {
    const { folder, lists, fetchBytes, now, note, label = 'ad blocking', keptMs = LISTS_KEPT_MS } = this.deps;
    const state = readJson(join(folder, 'state.json')) as
      { fetchedAt?: unknown; lists?: unknown; missing?: unknown } | undefined;
    const sameLists = JSON.stringify(state?.lists) === JSON.stringify(lists);
    if (!force && this.set && sameLists && !listsDue(state?.fetchedAt, now(), state?.missing ? keptMs / 4 : keptMs))
      return false;
    const turn = ++this.asked;
    try {
      const texts = new Map<string, string>();
      let problem: unknown;
      for (const url of lists)
        try {
          const text = (await fetchBytes(url, MAX_LIST_BYTES)).toString('utf8');
          if (!looksLikeFilterList(text)) throw new Error(`${new URL(url).host} did not send a filter list`);
          texts.set(url, text);
        } catch (err) {
          problem = err;
          if (lists.length > 1) note(`${label}: ${url} not fetched (${String(err).slice(0, 160)})`);
        }
      if (texts.size === 0) throw problem;
      const missing = lists.filter((url) => !texts.has(url));
      const before = this.busy;
      const mine = (async (): Promise<boolean> => {
        await before.catch(() => undefined);
        if (this.from > turn) return false;
        if (missing.length > 0) this.fillIn(texts, missing);
        const all = lists.flatMap((url) => {
          const text = texts.get(url);
          // A list has no say in where another one begins.
          return text === undefined ? [] : [`${LIST_FROM}${url}\n${text.replaceAll(LIST_FROM, '! ')}`];
        });
        await this.take(all.join('\n'), lists, missing.length);
        this.from = turn;
        return true;
      })();
      this.busy = mine;
      if (!(await mine)) return false;
      const got = missing.length > 0 ? `${lists.length - missing.length} of ${lists.length}` : lists.length;
      note(`${label}: ${got} filter list(s) fetched`);
      return true;
    } catch (err) {
      note(`${label}: lists not updated (${String(err).slice(0, 160)}); keeping what is on disk`);
      return false;
    }
  }

  /** Adds what the lists that could not be fetched had before. Throws when they had something that cannot be told apart. */
  private fillIn(texts: Map<string, string>, missing: readonly string[]): void {
    const { folder } = this.deps;
    const before = (readJson(join(folder, 'state.json')) as { lists?: unknown } | undefined)?.lists;
    if (!Array.isArray(before)) return;
    let kept: Map<string, string>;
    try {
      kept = listsIn(readFileSync(join(folder, 'lists.txt'), 'utf8'));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return;
      throw err;
    }
    for (const url of missing) {
      const text = kept.get(url);
      if (text !== undefined) texts.set(url, text);
      else if (kept.size === 0 && before.includes(url)) throw new Error('some could not be fetched');
    }
  }

  /** Reads the text of the lists, keeps it on disk and puts it in use. */
  private async take(all: string, lists: readonly string[], missing: number): Promise<void> {
    const { folder, now, note, label = 'ad blocking', read = readAside } = this.deps;
    let bytes: Uint8Array;
    let next: FilterSet;
    try {
      bytes = await read(all);
      next = FilterSet.load(bytes);
    } catch (err) {
      // A thread that cannot be had (its file missing, no memory for it) costs a wait, not the filters.
      const why = String(err).slice(0, 120);
      note(`${label}: the lists could not be read on a thread of their own (${why}); reading them on the main one`);
      next = FilterSet.parse(all);
      bytes = next.save();
    }
    mkdirSync(folder, { recursive: true });
    await writeWhole(join(folder, 'lists.txt'), all);
    await writeWhole(join(folder, 'filters.bin'), bytes);
    writeJson(join(folder, 'state.json'), { fetchedAt: now(), lists, ...(missing > 0 ? { missing } : {}) });
    this.set = next;
  }
}

/**
 * Puts the filter on a session. `refuse` is asked about every web request
 * and answers true to refuse it. This is the one place a request handler is
 * installed. For Crumpet Browser's own blocking "refuse" is the only thing it can
 * say. An extension the person added may also have a request sent to
 * another address by its own rules (Andrew, 2026-12-03; shared/dnr.ts):
 * then `refuse` answers with that address.
 */
export function filterSession(
  ses: Electron.Session,
  refuse: (
    url: string,
    kind: RequestKind,
    contents: Electron.WebContents | undefined,
    from: {
      topDocument: boolean;
      referrer: string;
      method: string;
      document: string | null;
      origin: string | null;
      id: number;
    },
  ) => boolean | { redirect: string },
): void {
  ses.webRequest.onBeforeRequest(
    { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
    (details, callback) => {
      let answer: boolean | { redirect: string };
      try {
        const frame = details.frame;
        answer = refuse(details.url, details.resourceType, details.webContents, {
          topDocument: !!frame && frame.parent === null,
          referrer: details.referrer,
          method: details.method,
          // The document that asked: what an extension's rules call the initiator.
          document: frame ? frame.url : null,
          // Whose document it is: for an empty frame a page made, the page's; "null" for one that is nobody's.
          origin: frame ? frame.origin : null,
          id: details.id,
        });
      } catch {
        answer = false;
      }
      if (typeof answer === 'object') callback({ redirectURL: answer.redirect });
      else callback({ cancel: answer });
    },
  );
}
