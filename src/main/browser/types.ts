// Shapes used by more than one part of the browser.

/** A file on its way, or that was. `temp` is where it is held until it is whole and agreed to. */
export interface Download {
  id: number;
  name: string;
  site: string;
  /** Asked for in a private tab: never written down. */
  private: boolean;
  item: Electron.DownloadItem;
  temp: string;
  /** `unsaved`: all of it came, but the downloads folder would not take it. It is held in `temp` until the browser closes. */
  state: 'asking' | 'going' | 'saving' | 'saved' | 'unsaved' | 'cancelled' | 'failed';
  agreed: boolean;
  /** All of it came while the question was still up. */
  arrived: boolean;
  /** While it is being saved: its size, how much is in the folder so far, the unfinished copy, and what stops it. */
  size: number;
  copied: number;
  part: string | null;
  stop: AbortController | null;
}
/** What pointer mode sends a page: a move, the button going down or up, or a wheel turn (`dy` positive scrolls down). */
export type Mouse = { type: 'move' } | { type: 'down' | 'up' } | { type: 'wheel'; dx: number; dy: number };
