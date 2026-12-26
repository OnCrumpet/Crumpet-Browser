// "Ask sites not to track" and YouTube's Restricted Mode (shared/privacy.ts).
// The only module that may add to what Crumpet Browser sends a site. The two
// fixed signals, and with the parental lock the one YouTube has for this, are
// all it adds of its own; it also carries main/useragent.ts's word on what a TV page's
// requests call themselves. It never sees a reply.
import { isYoutube, withRestrictedMode, withSignals } from '../shared/privacy';

type Details = {
  url: string;
  resourceType: string;
  webContents?: Electron.WebContents | undefined;
  requestHeaders: Record<string, string>;
};

/**
 * Sends the signals with every web request of a session, or stops sending
 * them. `identity`, when given, is main/useragent.ts's say on what a request
 * for a TV page calls itself; a session has one such hook, so it passes through here.
 * `restricted` is asked at each request: whether YouTube is to leave out what
 * it takes for unsuitable, which ends when the PIN is given.
 */
export function privacySignals(
  ses: Electron.Session,
  on: boolean,
  identity?: (details: Details) => Record<string, string>,
  restricted?: () => boolean,
): void {
  if (!on && !identity && !restricted) {
    ses.webRequest.onBeforeSendHeaders(null);
    return;
  }
  ses.webRequest.onBeforeSendHeaders({ urls: ['http://*/*', 'https://*/*'] }, (details, callback) => {
    const own = identity ? identity(details) : details.requestHeaders;
    const headers = restricted?.() && isYoutube(details.url) ? withRestrictedMode(own) : own;
    callback({ requestHeaders: on ? withSignals(headers) : headers });
  });
}
