// Game controllers work on every site: a page's word that switches them off
// is taken out as it arrives (shared/controller-policy.ts says why). The only
// module that may change what a site answers, and that one word is all it
// ever changes. Pages and the frames in them only; no other answer comes here.
import { withControllers } from '../shared/controller-policy';

/** Lets controllers be read on the pages of a session. */
export function allowControllers(ses: Electron.Session): void {
  ses.webRequest.onHeadersReceived(
    { urls: ['http://*/*', 'https://*/*'], types: ['mainFrame', 'subFrame'] },
    (details, callback) => {
      const headers = details.responseHeaders ? withControllers(details.responseHeaders) : null;
      callback(headers ? { responseHeaders: headers } : {});
    },
  );
}
