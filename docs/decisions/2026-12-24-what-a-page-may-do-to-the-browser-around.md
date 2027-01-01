# 2026-12-24: what a page may do to the browser around it, and what clearing clears

Chosen by Andrew for fixing, with three answers of Andrew's: a page is always left
when the person leaves it, and "Lock again" never asks; "Open this site?" is
asked when no press led to a new page; the browser must stop disappearing
behind a page's message box, and drawing such boxes itself is left for later.
The rest are **the agent's choices (assumptions)**.

**Corrected.** The entry of 2026-12-01 says who asked for a window is known
only by the referrer, and one without is taken as the page's own. Now it is
taken so only when the page holds no other site's frame; otherwise the
person is asked. The harmful-site lists are now also asked where a frame is
sent on to, not only where it first goes.

| Question | Choice | Why |
|---|---|---|
| A page that asks "Leave site?" (`beforeunload`) | Never asked, always left | Electron shows nothing and stays: Reload, an address and "Lock again" did nothing |
| What counts as a press | OK, a letter key, a click, a touch or a controller's button, on this page, in the last 5 seconds. Arrows and Back do not count | 5 seconds is the engine's own measure for pages |
| A new page with no press | Opened when it stays on the same site; asked about otherwise, once, with "Stay here" ready. Not asked while a menu is open | Without an address bar a look-alike in the site's place cannot be told |
| How a new page is opened | The page goes there itself, so the site gets the cookies and the referrer it would get in any browser, and a form arrives as it was sent | Opened by the shell it counted as an address typed by the person |
| A form with a chosen file, to another site | Not sent, and said so. To the same site it is sent | The file cannot be handed back to the page |
| A page that crashes | A notice with "Try again"; Menu, Back and Home work. In a tab behind, it loads again when come back to. Crumpet Browser's own screens load again by themselves | The view was dead and took the keys with it |
| A certificate that names the person | Asked, with "send none" ready; none is sent when it cannot be asked (a tab behind, a menu open) | The engine sent the first it found. It holds the answer until the browser closes |
| The web's plain sign-in (routers, printers) | A screen of its own, only for the address the page itself is on or going to. The name and password go to the engine: not kept, not logged, not offered to be kept. Proxies are left as they were | It was refused without a word. It is a sign-in that has no page (compare rule 10) |
| A no to that sign-in | Holds for that site in that tab until the person goes on: a press on the page, an address, Reload. A question a page asks for in the background never comes up over an open menu | A page can ask again as soon as it is refused, and the menu, the way out, stayed covered |
| Message boxes | Electron's internal event `-run-dialog` says one is up, and the window then stays. A page that puts up box after box can be stopped (`safeDialogs`) | There is no public event. If a later engine drops it, the old behaviour returns and an end-to-end test fails |
| Choices made for a site in a private tab (size, ad blocking, permissions) | Held in memory, gone with the tab | They were written down with the site's name |
| "Clear what sites stored when Crumpet Browser closes" | Owed from the start of each run (`clear-owed.json`); if the run ended before it could, done at the next start before a page opens, for at most 10 seconds, and still owed if it did not finish | A pulled plug, or Windows shutting down, left everything |
| Clearing | Also saved copies of pages, plain sign-ins, and tabs that could be opened again; and in every app's own session | They brought back what had been cleared |
