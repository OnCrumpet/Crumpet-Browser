# 2026-12-24: an extension is kept to the sites it asked for

Chosen by Andrew for fixing. The shapes below are **the agent's choices
(assumptions)** unless a source is given.

**Corrected.** The entries of 2026-12-01 and 2026-12-03 say that an extension
that asked for access to sites may have its redirect rules acted on, and be
told which pages are open, "as in Chrome". That was wrong: here "some site"
counted as every site, and Chrome counts only the sites asked for. What was
decided there stands ("what an extension may do is what its manifest asked
for"); the code now does it, site by site.

| What | Now | Source |
|---|---|---|
| Which sites | The match patterns in `host_permissions`, `permissions` and their optional kin, by scheme, host and port. The path is ignored for access. Optional ones count from the start, as before, because the question before adding names them and there is no second question. Pages an extension only has a script for are not access | [Match patterns](https://developer.chrome.com/docs/extensions/develop/concepts/match-patterns) |
| Rules that send a request elsewhere | The extension must have asked for the site the request is to and, for anything but a page or a frame's page, the site of the document that asks. A document of no site (a sandboxed frame) is not counted; when it is not known who asks, only an extension that asked for every site may | [Rules that redirect need host permission](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest); the asking side is in Chromium's own check, [web_request_permissions](https://chromium.googlesource.com/chromium/src/+/main/extensions/browser/api/web_request/web_request_permissions.h) (`REQUIRE_HOST_PERMISSION_FOR_URL_AND_INITIATOR`) and [ruleset_manager.cc](https://chromium.googlesource.com/chromium/src/+/ca82da4b11/extensions/browser/api/declarative_net_request/ruleset_manager.cc) |
| Rules that block, allow or upgrade to https | On every site with `declarativeNetRequest`, as before. With `declarativeNetRequestWithHostAccess` alone, only where the extension has access | ruleset_manager.cc, above |
| Rules that change headers | Still not acted on at all, so there is nothing to keep to a site | 2026-12-03 |
| A tab's address, title and icon | With "tabs" for every tab; otherwise for a tab showing a site asked for, and for the tab its button was pressed for (`activeTab`), until that tab shows another page. Change notices and presses of a button or menu entry are held to the same. `tabs.query` by address or title finds only such tabs | [tabs](https://developer.chrome.com/docs/extensions/reference/api/tabs), [activeTab](https://developer.chrome.com/activeTab) |
| Its own pages | A rule may send a page to the extension's own page; a website still may not lead there. `tabs.query` for one of its own addresses finds it with nothing asked for; other questions still leave its address out | Its own rule and its own page: it is told nothing new. Extensions that keep the person off a site work this way |
| `tabs.insertCSS` | Only on a page of a site asked for, or the pressed tab. "tabs" alone is not enough. Scripts (`scripting`, `tabs.executeScript`) go through the engine, which has kept to the sites all along; it knows nothing of `activeTab` here | tabs, above |
| Cookies | Read, set and removed only for the sites asked for; `getAll` and the change notices leave the rest out, by the cookie's own domain. A cookie not marked "secure" counts for http and https alike | [cookies](https://developer.chrome.com/docs/extensions/reference/api/cookies) |
| Navigation notices (`webNavigation`) | As before: with addresses for an extension that asked for "tabs" or any site. Chrome gives them with the "webNavigation" permission alone, so this is no wider than Chrome | [webNavigation](https://developer.chrome.com/docs/extensions/reference/api/webNavigation) |

An extension that asked for every site, as most that block or restyle do,
loses nothing. One that worked on sites it had not asked for stops doing so.
Nobody is asked anything anew, and nothing kept on disk changes.

**Who is speaking.** Every interface, and every request to hear of something,
is now answered only when it comes from a page, frame or worker of the
extension it names; it was so for cookies, tabs, windows and navigation
since 2026-12-01, and for asking, not for listening. If a later version of
the library keeps these elsewhere, no extension is loaded, as with the guard.

The matching is `shared/extension-sites.ts`, with unit tests; the end-to-end
scenario "an extension is kept to the sites it asked for" runs three made-up
extensions on two made-up sites.
